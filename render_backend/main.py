import os
import re
import time
import hmac
import hashlib
import base64
import uuid
from datetime import datetime, timezone, timedelta
from typing import List, Optional

import httpx
from fastapi import FastAPI, HTTPException, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from telethon import TelegramClient
from telethon.sessions import StringSession
from telethon.tl.types import (
    DocumentAttributeVideo,
    DocumentAttributeFilename,
)


app = FastAPI(
    title="LEO Telegram Media Gateway",
    version="2.2.0",
)


# =========================================================
# ENVIRONMENT VARIABLES
# =========================================================

WEB_ORIGIN = os.getenv("WEB_ORIGIN", "").rstrip("/")

TG_API_ID = int(os.getenv("TELEGRAM_API_ID", "0"))
TG_API_HASH = os.getenv("TELEGRAM_API_HASH", "")
TG_SESSION = os.getenv("TELEGRAM_SESSION", "")

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "")

SUPABASE_SERVICE_ROLE_KEY = (
    os.getenv("SUPABASE_SECRET_KEY")
    or os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
).strip()

MEDIA_SIGNING_SECRET = os.getenv("MEDIA_SIGNING_SECRET", "")


# =========================================================
# TELEGRAM CLIENT
# =========================================================

client: Optional[TelegramClient] = None


# =========================================================
# CORS
# =========================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[WEB_ORIGIN] if WEB_ORIGIN else [],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# =========================================================
# BASIC ROUTES
# =========================================================

@app.get("/")
@app.head("/")
async def home():
    return {
        "status": "online",
        "service": "LEO Backend",
        "message": "LEO API is running successfully",
    }


@app.on_event("startup")
async def startup():
    global client

    if TG_API_ID and TG_API_HASH and TG_SESSION:
        client = TelegramClient(
            StringSession(TG_SESSION),
            TG_API_ID,
            TG_API_HASH,
        )

        await client.connect()

        print("LEO Telegram client connection initialized.")

        if await client.is_user_authorized():
            print("LEO Telegram session is authorized.")
        else:
            print("WARNING: Telegram session is not authorized.")

    else:
        print(
            "WARNING: Telegram is not configured. "
            "Check TELEGRAM_API_ID, TELEGRAM_API_HASH and TELEGRAM_SESSION."
        )


@app.on_event("shutdown")
async def shutdown():
    if client and client.is_connected():
        await client.disconnect()


@app.get("/health")
@app.head("/health")
async def health():
    connected = False

    if client and client.is_connected():
        try:
            connected = await client.is_user_authorized()
        except Exception as exc:
            print(
                "Telegram authorization check:",
                type(exc).__name__,
            )

    return {
        "ok": True,
        "service": "LEO Backend",
        "telegram_connected": connected,
    }


# =========================================================
# SUPABASE USER IDENTITY
# =========================================================

async def identity(authorization: str, enforce_security: bool = True):
    if not SUPABASE_URL or not SUPABASE_ANON_KEY:
        raise HTTPException(
            503,
            "Supabase authentication is not configured.",
        )

    if (
        not authorization
        or not authorization.lower().startswith("bearer ")
    ):
        raise HTTPException(
            401,
            "Sign in required",
        )

    token = authorization.split(" ", 1)[1].strip()

    if not token:
        raise HTTPException(
            401,
            "Invalid LEO session",
        )

    headers = {
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": f"Bearer {token}",
    }

    async with httpx.AsyncClient(timeout=20) as h:
        response = await h.get(
            f"{SUPABASE_URL}/auth/v1/user",
            headers=headers,
        )

        if response.status_code != 200:
            raise HTTPException(
                401,
                "Invalid LEO session",
            )

        user = response.json()

        profile_response = await h.get(
            f"{SUPABASE_URL}/rest/v1/profiles",
            params={
                "id": f'eq.{user["id"]}',
                "select": "role,is_active",
            },
            headers=headers,
        )

        if profile_response.status_code >= 400:
            print(
                "LEO profile lookup failed:",
                profile_response.status_code,
                profile_response.text[:500],
            )

            raise HTTPException(
                503,
                "Could not verify your LEO account.",
            )

        profiles = profile_response.json()

        if (
            not profiles
            or not profiles[0].get("is_active")
        ):
            raise HTTPException(
                403,
                "Active LEO account required",
            )

        # Admin accounts are exempt from browser-detection strikes and blocks.
        # Apply the server-side block only to student accounts.
        if enforce_security and profiles[0].get("role") != "admin":
            security_rows = await service_db_request(
                "GET",
                "leo_security_status",
                {
                    "user_id": f'eq.{user["id"]}',
                    "select": "strikes,blocked_until",
                    "limit": "1",
                },
            )
            if security_rows and security_rows[0].get("blocked_until"):
                blocked_value = security_rows[0]["blocked_until"]
                try:
                    blocked_at = datetime.fromisoformat(
                        blocked_value.replace("Z", "+00:00")
                    )
                    if blocked_at > datetime.now(timezone.utc):
                        raise HTTPException(
                            403,
                            "Your LEO account is temporarily blocked after repeated security warnings.",
                        )
                except ValueError:
                    pass

        return user, profiles[0], headers


async def admin(authorization: str):
    user, profile, headers = await identity(authorization)

    if profile.get("role") != "admin":
        raise HTTPException(
            403,
            "LEO admin access required",
        )

    return user, headers


# =========================================================
# SUPABASE SERVER-SIDE HEADERS
# =========================================================

def _service_headers():
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise HTTPException(
            503,
            "LEO media authorization is not configured on the backend.",
        )

    key = SUPABASE_SERVICE_ROLE_KEY.strip()

    headers = {
        "apikey": key,
        "Content-Type": "application/json",
        "Accept": "application/json",
    }

    # New Supabase secret keys are not JWTs.
    # Legacy service_role keys are JWTs.
    if not key.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {key}"

    return headers


# =========================================================
# SUPABASE DATABASE REQUESTS
# =========================================================

async def db_request(
    method,
    table,
    token_headers,
    params=None,
    body=None,
):
    headers = dict(token_headers)

    headers["Content-Type"] = "application/json"

    async with httpx.AsyncClient(timeout=60) as h:
        response = await h.request(
            method,
            f"{SUPABASE_URL}/rest/v1/{table}",
            headers=headers,
            params=params,
            json=body,
        )

    if response.status_code >= 400:
        print(
            f"LEO user database request failed: "
            f"{method} {table} "
            f"HTTP {response.status_code}: "
            f"{response.text[:1000]}"
        )

        raise HTTPException(
            response.status_code,
            response.text[:800],
        )

    return response.json() if response.content else []


async def service_db_request(
    method,
    table,
    params=None,
    body=None,
):
    headers = _service_headers()

    if method.upper() == "POST":
        headers["Prefer"] = "return=minimal"

    async with httpx.AsyncClient(timeout=25) as h:
        response = await h.request(
            method,
            f"{SUPABASE_URL}/rest/v1/{table}",
            headers=headers,
            params=params,
            json=body,
        )

    if response.status_code >= 400:
        print(
            f"LEO service database request failed: "
            f"{method} {table} "
            f"HTTP {response.status_code}: "
            f"{response.text[:1000]}"
        )

        raise HTTPException(
            status_code=503,
            detail="Could not verify LEO media access. Please try again.",
        )

    if not response.content:
        return []

    try:
        return response.json()
    except Exception:
        return []


# =========================================================
# CLIENT SECURITY REPORTING (DETERRENCE ONLY)
# =========================================================

class SecurityReportRequest(BaseModel):
    reason: str


@app.post("/security/report")
async def report_security_event(
    payload: SecurityReportRequest,
    authorization: str = Header(default=""),
):
    allowed_reasons = {"developer_tools", "unsupported_browser"}
    if payload.reason not in allowed_reasons:
        raise HTTPException(400, "Invalid security report")

    user, profile, _headers = await identity(
        authorization,
        enforce_security=False,
    )

    if profile.get("role") == "admin":
        return {"ok": True, "admin_exempt": True}

    rows = await service_db_request(
        "GET",
        "leo_security_status",
        {
            "user_id": f'eq.{user["id"]}',
            "select": "user_id,strikes,blocked_until",
            "limit": "1",
        },
    )

    current_strikes = int(rows[0].get("strikes") or 0) if rows else 0
    next_strikes = current_strikes + 1
    blocked_until = None

    if next_strikes >= 2:
        blocked_until = (
            datetime.now(timezone.utc) + timedelta(hours=24)
        ).isoformat()

    update_body = {
        "user_id": user["id"],
        "strikes": next_strikes,
        "last_reason": payload.reason,
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "blocked_until": blocked_until,
    }

    if rows:
        await service_db_request(
            "PATCH",
            "leo_security_status",
            {"user_id": f'eq.{user["id"]}'},
            update_body,
        )
    else:
        await service_db_request(
            "POST",
            "leo_security_status",
            body=update_body,
        )

    return {
        "ok": True,
        "strikes": next_strikes,
        "blocked": bool(blocked_until),
    }


# =========================================================
# TELEGRAM HELPERS
# =========================================================

def require_telegram():
    if not client or not client.is_connected():
        raise HTTPException(
            503,
            "Telegram is not connected on the LEO backend.",
        )


def clean_title(value):
    value = str(value or "").strip()
    value = re.sub(r"\s+", " ", value)
    return value[:180] or "Untitled"


def parse_caption_fields(caption, fields):
    result = {}

    if not caption:
        return result

    lines = str(caption).splitlines()

    normalized_fields = [
        str(field).strip().rstrip(":")
        for field in (fields or [])
        if str(field).strip()
    ]

    for index, line in enumerate(lines):
        line = line.strip()

        if not line:
            continue

        for field in normalized_fields:
            match = re.match(
                rf"^\s*{re.escape(field)}\s*:\s*(.*?)\s*$",
                line,
                re.IGNORECASE,
            )

            if match:
                result[field] = match.group(1).strip()
                break

    return result


def file_meta(msg):
    media = getattr(msg, "media", None)
    doc = getattr(media, "document", None)

    if not doc:
        return None

    mime = (getattr(doc, "mime_type", None) or "").lower()
    filename = ""

    for attribute in getattr(doc, "attributes", []) or []:
        if isinstance(attribute, DocumentAttributeFilename):
            filename = attribute.file_name or ""
            break

    extension = os.path.splitext(filename)[1].lower()

    if mime == "application/pdf" or extension == ".pdf":
        return {
            "kind": "pdf",
            "mime_type": "application/pdf",
            "filename": filename or "document.pdf",
        }

    if mime.startswith("video/") or any(
        isinstance(attribute, DocumentAttributeVideo)
        for attribute in getattr(doc, "attributes", []) or []
    ):
        return {
            "kind": "video",
            "mime_type": mime or "video/mp4",
            "filename": filename or "video.mp4",
        }

    if mime in ("text/html", "application/xhtml+xml") or extension in (".html", ".htm"):
        return {
            "kind": "html",
            "mime_type": "text/html",
            "filename": filename or "document.html",
        }

    return {
        "kind": "document",
        "mime_type": mime or "application/octet-stream",
        "filename": filename or "document",
    }


def message_text(msg):
    return (
        getattr(msg, "message", None)
        or getattr(msg, "text", None)
        or ""
    ).strip()


def is_broadcast(entity):
    return bool(
        getattr(entity, "broadcast", False)
        and not getattr(entity, "megagroup", False)
    )


def get_message_thread_id(msg):
    reply = getattr(msg, "reply_to", None)
    if not reply:
        return None

    top_id = getattr(reply, "reply_to_top_id", None)
    if top_id:
        return top_id

    reply_id = getattr(reply, "reply_to_msg_id", None)
    if reply_id:
        return reply_id

    return None


def get_message_subject(msg, entity, is_broadcast_channel, create_channel_topics):
    """
    Resolve the website subject/topic for a Telegram message.

    For forum groups, Telegram's topic title is used.
    For broadcast channels, standalone text posts can optionally begin
    new website topics.
    """
    thread_id = get_message_thread_id(msg)

    if thread_id:
        return None, thread_id

    text = message_text(msg)

    if (
        is_broadcast_channel
        and create_channel_topics
        and text
        and not getattr(msg, "media", None)
    ):
        return clean_title(text), None

    return None, None


# =========================================================
# TELEGRAM CHAT LIST
# =========================================================

@app.get("/telegram/chats")
async def telegram_chats(
    authorization: str = Header(default=""),
):
    await admin(authorization)
    require_telegram()

    results = []

    async for dialog in client.iter_dialogs():
        entity = dialog.entity

        if not getattr(entity, "title", None):
            continue

        is_channel = bool(
            getattr(entity, "broadcast", False)
            or getattr(entity, "megagroup", False)
        )

        results.append({
            "id": str(entity.id if str(entity.id).startswith("-") else (
                f"-100{entity.id}" if is_channel else f"-{entity.id}"
            )),
            "title": entity.title,
            "username": getattr(entity, "username", None),
            "is_channel": is_channel,
        })

    return results


# =========================================================
# TELEGRAM IMPORT MODELS
# =========================================================

class TelegramImportRequest(BaseModel):
    chat_id: str
    batch_id: str
    limit: int = 500
    subject_keyword: Optional[str] = None
    caption_mode: str = "custom"
    caption_fields: List[str] = []
    display_fields: List[str] = ["Title"]
    create_channel_topics: bool = False


# =========================================================
# TELEGRAM IMPORT
# =========================================================

@app.post("/telegram/import")
async def telegram_import(
    payload: TelegramImportRequest,
    authorization: str = Header(default=""),
):
    user, headers = await admin(authorization)
    require_telegram()

    if payload.limit < 1 or payload.limit > 2000:
        raise HTTPException(400, "Import limit must be between 1 and 2000")

    # Load the existing batch. This project stores lectures and PDFs inside
    # batches.chapters and batches.notes, not in separate database tables.
    batch_rows = await db_request(
        "GET",
        "batches",
        headers,
        params={
            "id": f"eq.{payload.batch_id}",
            "select": "id,chapters,notes,total_lectures,total_notes",
            "limit": "1",
        },
    )
    if not batch_rows:
        raise HTTPException(404, "Target batch was not found.")

    batch = batch_rows[0]
    chapters = batch.get("chapters") or []
    notes_list = batch.get("notes") or []
    if not isinstance(chapters, list):
        chapters = []
    if not isinstance(notes_list, list):
        notes_list = []

    try:
        entity = await client.get_entity(int(payload.chat_id))
    except Exception:
        raise HTTPException(404, "Telegram group or channel not found")

    is_broadcast_channel = is_broadcast(entity)
    channel_default_subject = clean_title(
        getattr(entity, "title", None) or "Telegram Channel"
    )

    # Fetch newest messages first, then reverse to import chronologically.
    messages = []
    async for msg in client.iter_messages(entity, limit=payload.limit):
        messages.append(msg)
    messages.reverse()

    current_subject = None
    imported = 0
    skipped = 0
    subjects_created = set()
    lectures_added = 0
    notes_added = 0

    # Build a set of already imported Telegram message IDs to avoid duplicates.
    existing_message_keys = set()
    for chapter in chapters:
        for lecture in (chapter.get("lectures") or []):
            tg = lecture.get("telegram") or {}
            if tg.get("chat_id") and tg.get("message_id") is not None:
                existing_message_keys.add(
                    (str(tg["chat_id"]), int(tg["message_id"]))
                )
    for note in notes_list:
        tg = note.get("telegram") or {}
        if tg.get("chat_id") and tg.get("message_id") is not None:
            existing_message_keys.add(
                (str(tg["chat_id"]), int(tg["message_id"]))
            )

    for msg in messages:
        if not msg:
            skipped += 1
            continue

        text = message_text(msg)
        meta = file_meta(msg)

        # Text-only messages can create subjects only when the channel option
        # is enabled. Otherwise they are ignored completely.
        subject, thread_id = get_message_subject(
            msg,
            entity,
            is_broadcast_channel,
            payload.create_channel_topics,
        )

        if subject:
            current_subject = clean_title(subject)
            subjects_created.add(current_subject)
            if not meta:
                skipped += 1
                continue

        if thread_id:
            current_subject = f"Telegram topic {thread_id}"

        if not meta:
            skipped += 1
            continue

        # With the channel-topic option OFF, all media goes into one topic
        # named after the channel. Text-only posts are not imported.
        if is_broadcast_channel and not payload.create_channel_topics:
            current_subject = channel_default_subject

        if not current_subject:
            current_subject = clean_title(
                getattr(entity, "title", None) or "Telegram Imports"
            )

        if payload.subject_keyword:
            searchable = " ".join(
                [text, current_subject, getattr(entity, "title", "") or ""]
            ).lower()
            if payload.subject_keyword.lower() not in searchable:
                skipped += 1
                continue

        message_key = (str(payload.chat_id), int(msg.id))
        if message_key in existing_message_keys:
            skipped += 1
            continue

        caption_values = parse_caption_fields(text, payload.caption_fields)
        title = (
            caption_values.get("Title")
            or meta.get("filename")
            or f"Telegram message {msg.id}"
        )
        display_caption = []
        for field_name in payload.display_fields:
            value = caption_values.get(field_name)
            if value:
                display_caption.append(f"{field_name}: {value}")
        if not display_caption and text:
            display_caption = [text[:1000]]
        caption = "\n".join(display_caption)

        telegram_ref = {
            "provider": "telegram",
            "chat_id": str(payload.chat_id),
            "message_id": int(msg.id),
            "batch_id": str(payload.batch_id),
        }
        media_path = f"/media/001/{payload.chat_id}/{msg.id}"

        if meta["kind"] == "pdf":
            notes_list.append({
                "id": str(uuid.uuid4()),
                "title": clean_title(title),
                "topic": current_subject,
                "chapter": current_subject,
                "pages": 0,
                "fileSize": "",
                "badge": "PDF NOTES",
                "downloadUrl": media_path,
                "mimeType": "application/pdf",
                "fileType": "pdf",
                "fileName": meta.get("filename") or "document.pdf",
                "telegram": telegram_ref,
                "caption": caption,
            })
            notes_added += 1
        elif meta["kind"] == "video":
            chapter = next(
                (item for item in chapters
                 if clean_title(item.get("name")) == current_subject),
                None,
            )
            if chapter is None:
                chapter = {"name": current_subject, "lectures": []}
                chapters.append(chapter)
                subjects_created.add(current_subject)

            lecture_list = chapter.get("lectures")
            if not isinstance(lecture_list, list):
                lecture_list = []
                chapter["lectures"] = lecture_list

            lecture_list.append({
                "id": str(uuid.uuid4()),
                "title": clean_title(title),
                "duration": "",
                "chapter": current_subject,
                "topic": current_subject,
                "videoUrl": media_path,
                "mimeType": meta.get("mime_type") or "video/mp4",
                "telegram": telegram_ref,
                "caption": caption,
            })
            lectures_added += 1
        else:
            # Unsupported document types are deliberately not inserted into
            # the lecture list as if they were videos or PDFs.
            skipped += 1
            continue

        existing_message_keys.add(message_key)
        imported += 1

    total_lectures = sum(
        len(chapter.get("lectures") or [])
        for chapter in chapters
        if isinstance(chapter, dict)
    )

    update_result = await db_request(
        "PATCH",
        "batches",
        headers,
        params={"id": f"eq.{payload.batch_id}"},
        body={
            "chapters": chapters,
            "notes": notes_list,
            "total_lectures": total_lectures,
            "total_notes": len(notes_list),
        },
    )

    return {
        "ok": True,
        "imported": imported,
        "skipped": skipped,
        "subjects": len(subjects_created),
        "lectures": lectures_added,
        "notes": notes_added,
        "total_lectures": total_lectures,
        "total_notes": len(notes_list),
    }
