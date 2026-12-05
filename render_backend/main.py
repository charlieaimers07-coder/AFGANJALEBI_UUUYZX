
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
        raise HTTPException(400, "Invalid security event")

    user, profile, _headers = await identity(
        authorization,
        enforce_security=False,
    )

    # Never count browser signals against administrators. They may use
    # developer tools or alternate browsers while maintaining the site.
    if profile.get("role") == "admin":
        return {
            "ok": True,
            "blocked": False,
            "exempt": True,
            "message": "Administrator account is exempt from browser security strikes.",
        }

    user_id = user["id"]

    rows = await service_db_request(
        "GET",
        "leo_security_status",
        {
            "user_id": f"eq.{user_id}",
            "select": "user_id,strikes,blocked_until",
            "limit": "1",
        },
    )

    now = datetime.now(timezone.utc)
    blocked_until = None
    if rows:
        current_strikes = int(rows[0].get("strikes") or 0)
        if current_strikes >= 1:
            blocked_until = (now + timedelta(hours=24)).isoformat()
            await service_db_request(
                "PATCH",
                "leo_security_status",
                {"user_id": f"eq.{user_id}"},
                {
                    "strikes": current_strikes + 1,
                    "last_reason": payload.reason,
                    "last_detected_at": now.isoformat(),
                    "blocked_until": blocked_until,
                },
            )
            return {
                "ok": False,
                "blocked": True,
                "message": "Repeated security detection. Your account is blocked for 24 hours.",
            }

        await service_db_request(
            "PATCH",
            "leo_security_status",
            {"user_id": f"eq.{user_id}"},
            {
                "strikes": 1,
                "last_reason": payload.reason,
                "last_detected_at": now.isoformat(),
            },
        )
    else:
        await service_db_request(
            "POST",
            "leo_security_status",
            body={
                "user_id": user_id,
                "strikes": 1,
                "last_reason": payload.reason,
                "last_detected_at": now.isoformat(),
            },
        )

    return {
        "ok": True,
        "blocked": False,
        "message": "Security warning recorded. A repeated detection will temporarily block this account.",
    }


# =========================================================
# TEMPORARY SECURITY BLOCK STATUS (student-facing countdown)
# =========================================================

@app.get("/security/status")
async def security_status(authorization: str = Header(default="")):
    user, profile, _headers = await identity(
        authorization,
        enforce_security=False,
    )
    if profile.get("role") == "admin":
        return {"blocked": False, "blocked_until": None, "role": "admin"}

    rows = await service_db_request(
        "GET",
        "leo_security_status",
        {
            "user_id": f"eq.{user['id']}",
            "select": "blocked_until",
            "limit": "1",
        },
    )
    blocked_until = rows[0].get("blocked_until") if rows else None
    if not blocked_until:
        return {"blocked": False, "blocked_until": None}
    try:
        expiry = datetime.fromisoformat(blocked_until.replace("Z", "+00:00"))
        active = expiry > datetime.now(timezone.utc)
    except ValueError:
        active = False
    return {
        "blocked": active,
        "blocked_until": blocked_until if active else None,
    }


# =========================================================
# DELETE AUTH USER
# =========================================================

@app.delete("/admin/users/{user_id}")
async def delete_auth_user(
    user_id: str,
    authorization: str = Header(default=""),
):
    admin_user, _ = await admin(authorization)

    if user_id == admin_user.get("id"):
        raise HTTPException(
            400,
            "You cannot delete the account you are currently using",
        )

    if not SUPABASE_SERVICE_ROLE_KEY:
        raise HTTPException(
            500,
            "Supabase server-side key is not configured on the LEO backend",
        )

    key = SUPABASE_SERVICE_ROLE_KEY.strip()

    headers = {
        "apikey": key,
        "Content-Type": "application/json",
    }

    # Only legacy JWT service_role keys use this Bearer header.
    if not key.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {key}"

    async with httpx.AsyncClient(timeout=30) as h:
        response = await h.delete(
            f"{SUPABASE_URL}/auth/v1/admin/users/{user_id}",
            headers=headers,
        )

    if response.status_code not in (200, 204):
        try:
            data = response.json()

            detail = (
                data.get("msg")
                or data.get("message")
                or data.get("error_description")
                or "Supabase rejected the deletion"
            )

        except Exception:
            detail = "Supabase rejected the deletion"

        print(
            "LEO user deletion failed:",
            response.status_code,
            response.text[:500],
        )

        raise HTTPException(
            response.status_code,
            detail,
        )

    return {
        "ok": True,
        "deleted_user_id": user_id,
    }


# =========================================================
# TELEGRAM HELPERS
# =========================================================

def require_telegram():
    if not client or not client.is_connected():
        raise HTTPException(
            503,
            "Telegram is not connected. Configure TELEGRAM_SESSION on Render.",
        )


def file_meta(msg):
    """
    Recognise PDF, HTML/HTM and video Telegram documents.
    Returns None for unsupported Telegram media.
    """

    media = getattr(msg, "media", None)

    if not media:
        return None

    doc = getattr(media, "document", None)

    if not doc:
        return None

    mime = (
        getattr(doc, "mime_type", "") or ""
    ).lower().split(";")[0].strip()

    name = ""
    duration = None

    for attribute in getattr(doc, "attributes", []):
        if isinstance(attribute, DocumentAttributeFilename):
            name = attribute.file_name or ""

        elif isinstance(attribute, DocumentAttributeVideo):
            duration = attribute.duration

    if not name:
        name = "Telegram media"

    extension = os.path.splitext(name.lower())[1]

    is_pdf = (
        mime == "application/pdf"
        or extension == ".pdf"
    )

    is_html = (
        mime in (
            "text/html",
            "application/xhtml+xml",
        )
        or extension in (".html", ".htm")
    )

    is_video = (
        mime.startswith("video/")
        or duration is not None
    )

    if is_pdf:
        kind = "pdf"
        final_mime = "application/pdf"

    elif is_html:
        kind = "html"
        final_mime = "text/html; charset=utf-8"

    elif is_video:
        kind = "video"
        final_mime = mime or "video/mp4"

    else:
        return None

    return {
        "kind": kind,
        "file_name": name,
        "mime_type": final_mime,
        "duration": duration,
        "size": getattr(doc, "size", 0) or 0,
    }


def get_topic_id(msg):
    reply = getattr(msg, "reply_to", None)

    if not reply:
        return None

    return (
        getattr(reply, "reply_to_top_id", None)
        or (
            getattr(reply, "reply_to_msg_id", None)
            if getattr(reply, "forum_topic", False)
            else None
        )
    )


def clean_title(value):
    return str(value or "").strip()


def format_import_caption(raw_caption, fallback_name, mode="custom", display_fields=None):
    """Format Telegram captions using administrator-selected, dynamically named fields."""
    raw = clean_title(raw_caption)
    lines = [line.strip() for line in raw.splitlines() if line.strip()]
    parsed = {}
    for line in lines:
        # Accept any non-empty label before a colon, not just a fixed set of labels.
        match = re.match(r"^\s*([^:\n]{1,80}?)\s*:\s*(.*?)\s*$", line)
        if match:
            parsed[match.group(1).strip().casefold()] = match.group(2).strip()

    # Keep legacy modes working for older clients/configurations.
    title = parsed.get("title") or (lines[0][:160] if lines else fallback_name)
    if mode == "full":
        return raw[:500] or fallback_name
    if mode == "index_title" and parsed.get("index"):
        return f"Index: {parsed['index']}\nTitle: {title}"
    if mode == "topic_title" and parsed.get("topic"):
        return f"Topic: {parsed['topic']}\nTitle: {title}"
    if mode == "batch_title" and parsed.get("batch"):
        return f"Batch: {parsed['batch']}\nTitle: {title}"

    selected = display_fields or ["Title"]
    output = []
    seen = set()
    for field_name in selected:
        label = str(field_name or "").strip().rstrip(":")
        key = label.casefold()
        if not label or key in seen:
            continue
        seen.add(key)
        value = parsed.get(key)
        if key == "title" and not value:
            value = title
        if value:
            output.append(f"{label}: {value}")
    return "\n".join(output)[:500] or title or fallback_name


# =========================================================
# TELEGRAM IMPORT REQUEST
# =========================================================

class ImportRequest(BaseModel):
    chat_id: str
    batch_id: str
    limit: int = 500
    subject_keyword: Optional[str] = None
    caption_mode: str = "custom"
    caption_fields: List[str] = ["Index", "Title", "Topic", "Batch"]
    display_fields: List[str] = ["Title"]
    create_channel_topics: bool = False


# =========================================================
# TELEGRAM GROUP LIST
# =========================================================

@app.get("/telegram/chats")
async def chats(
    authorization: str = Header(default=""),
):
    await admin(authorization)

    require_telegram()

    result = []

    async for dialog in client.iter_dialogs(limit=500):
        if dialog.is_group or dialog.is_channel:
            result.append({
                "id": str(dialog.id),
                "title": dialog.name,
                "username": getattr(
                    dialog.entity,
                    "username",
                    None,
                ),
                "unread_count": dialog.unread_count,
                "is_channel": bool(getattr(dialog.entity, "broadcast", False) and not getattr(dialog.entity, "megagroup", False)),
            })

    return result


# =========================================================
# TELEGRAM IMPORT
# =========================================================

@app.post("/telegram/import")
async def import_group(
    payload: ImportRequest,
    authorization: str = Header(default=""),
):
    user, headers = await admin(authorization)

    require_telegram()

    rows = await db_request(
        "GET",
        "batches",
        headers,
        {
            "id": f"eq.{payload.batch_id}",
            "select": "id,title,chapters,notes",
        },
    )

    if not rows:
        raise HTTPException(
            404,
            "Target batch not found or not visible",
        )

    batch = rows[0]

    chapters = batch.get("chapters") or []
    notes = batch.get("notes") or []

    chapter_map = {}

    for chapter in chapters:
        name = clean_title(chapter.get("name"))

        if name:
            chapter_map[name] = {
                **chapter,
                "name": name,
                "lectures": list(
                    chapter.get("lectures") or []
                ),
            }

    imported = 0
    updated_count = 0
    skipped = 0

    try:
        entity = await client.get_entity(
            int(payload.chat_id)
        )
    except Exception:
        entity = await client.get_entity(
            payload.chat_id
        )

    # Telethon returns newest messages first by default. Fetch the newest N,
    # then reverse the in-memory list so headings/topics are applied chronologically.
    messages = []
    async for msg in client.iter_messages(
        entity,
        limit=max(1, min(payload.limit, 2000)),
    ):
        messages.append(msg)
    messages.reverse()

    is_broadcast_channel = bool(
        getattr(entity, "broadcast", False)
        and not getattr(entity, "megagroup", False)
    )

    # Telegram forum topic root ID -> topic name.
    topic_names = {}

    for msg in messages:
        action = getattr(msg, "action", None)

        topic_title = clean_title(
            getattr(action, "title", None)
        )

        if topic_title:
            topic_names[int(msg.id)] = topic_title

    referenced_topic_ids = {
        int(topic_id)
        for msg in messages
        if (
            topic_id := get_topic_id(msg)
        ) is not None
    }

    missing_topic_ids = referenced_topic_ids.difference(
        topic_names
    )

    for topic_id in missing_topic_ids:
        try:
            root_message = await client.get_messages(
                entity,
                ids=topic_id,
            )

            action = getattr(
                root_message,
                "action",
                None,
            )

            topic_title = clean_title(
                getattr(action, "title", None)
            )

            if topic_title:
                topic_names[topic_id] = topic_title

        except Exception as exc:
            print(
                f"Could not resolve Telegram topic {topic_id}: "
                f"{type(exc).__name__}"
            )

    # Associate media with forum topics or text headings.
    message_topics = {}
    heading_topics = {}
    current_subject = None

    for msg in messages:
        topic_id = get_topic_id(msg)

        reply = getattr(msg, "reply_to", None)

        reply_to_id = (
            getattr(reply, "reply_to_msg_id", None)
            if reply else None
        )

        subject = (
            topic_names.get(topic_id)
            if topic_id
            else None
        )

        if not subject and int(msg.id) in topic_names:
            subject = topic_names[int(msg.id)]

        if not subject and reply_to_id is not None:
            subject = heading_topics.get(
                int(reply_to_id)
            )

        if subject:
            current_subject = subject

        # Standalone text posts can act as website topics. The new toggle is
        # deliberately channel-only; group heading behaviour remains unchanged.
        if (
            not subject
            and not topic_id
            and not getattr(msg, "action", None)
            and not getattr(msg, "media", None)
        ):
            text = clean_title(getattr(msg, "message", ""))
            make_channel_topic = is_broadcast_channel and payload.create_channel_topics
            is_legacy_group_heading = (not is_broadcast_channel and len(text) <= 100)
            if text and not text.startswith("http") and (make_channel_topic or is_legacy_group_heading):
                heading = re.sub(r"^[\W_\d]+", "", text).strip()
                if heading:
                    heading = heading[:180]
                    subject = heading
                    current_subject = heading
                    heading_topics[int(msg.id)] = heading

        if subject:
            message_topics[int(msg.id)] = subject

        elif topic_id and topic_names.get(topic_id):
            message_topics[int(msg.id)] = topic_names[
                topic_id
            ]

        elif (
            reply_to_id is not None
            and int(reply_to_id) in heading_topics
        ):
            message_topics[int(msg.id)] = heading_topics[
                int(reply_to_id)
            ]

        elif current_subject:
            message_topics[int(msg.id)] = current_subject

    # Add real Telegram topics.
    for topic_name in set(topic_names.values()):
        chapter_map.setdefault(
            topic_name,
            {
                "name": topic_name,
                "lectures": [],
            },
        )

    # Import supported files.
    for msg in messages:
        meta = file_meta(msg)

        if not meta:
            continue

        subject = message_topics.get(int(msg.id))

        if not subject:
            skipped += 1
            continue

        if payload.subject_keyword:
            search_text = (
                subject + " " + clean_title(msg.message)
            ).lower()

            if (
                payload.subject_keyword.lower()
                not in search_text
            ):
                skipped += 1
                continue

        if subject not in chapter_map:
            chapter_map[subject] = {
                "name": subject,
                "lectures": [],
            }

        item_id = (
            f"tg-{abs(int(payload.chat_id))}-{msg.id}"
        )

        media_ref = {
            "provider": "telegram_mtproto",
            "chat_id": str(payload.chat_id),
            "message_id": int(msg.id),
            "batch_id": payload.batch_id,
        }

        stream_url = (
            f"/media/{payload.batch_id}/"
            f"{payload.chat_id}/{msg.id}"
        )

        caption = clean_title(msg.message)

        title = format_import_caption(
            caption,
            meta["file_name"],
            payload.caption_mode,
            payload.display_fields,
        )

        # PDFs and HTML documents go into batch.notes.
        if meta["kind"] in ("pdf", "html"):
            entry = {
                "id": item_id,
                "title": title,
                "topic": subject,
                "chapter": subject,
                "pages": 0,
                "fileSize": str(meta["size"]),
                "downloadUrl": stream_url,
                "telegram": media_ref,
                "mimeType": meta["mime_type"],
                "fileType": meta["kind"],
                "fileName": meta["file_name"],
            }

            existing_index = next(
                (
                    i
                    for i, old in enumerate(notes)
                    if (
                        old.get("id") == item_id
                        or (
                            old.get("telegram", {}).get(
                                "chat_id"
                            ) == str(payload.chat_id)
                            and str(
                                old.get("telegram", {}).get(
                                    "message_id"
                                )
                            ) == str(msg.id)
                        )
                    )
                ),
                None,
            )

            if existing_index is None:
                notes.append(entry)
                imported += 1

            else:
                notes[existing_index] = {
                    **notes[existing_index],
                    **entry,
                }

                updated_count += 1

        # Videos go into chapter lectures.
        elif meta["kind"] == "video":
            entry = {
                "id": item_id,
                "title": title,
                "duration": meta["duration"],
                "chapter": subject,
                "topic": subject,
                "videoUrl": stream_url,
                "telegram": media_ref,
                "mimeType": meta["mime_type"],
                "fileName": meta["file_name"],
                "fileType": "video",
            }

            existing_location = None

            for old_chapter in chapter_map.values():
                lectures = old_chapter.setdefault(
                    "lectures",
                    [],
                )

                for index, old in enumerate(lectures):
                    if (
                        old.get("id") == item_id
                        or (
                            old.get("telegram", {}).get(
                                "chat_id"
                            ) == str(payload.chat_id)
                            and str(
                                old.get("telegram", {}).get(
                                    "message_id"
                                )
                            ) == str(msg.id)
                        )
                    ):
                        existing_location = (
                            lectures,
                            index,
                        )
                        break

                if existing_location:
                    break

            target_lectures = chapter_map[subject][
                "lectures"
            ]

            if existing_location:
                source_list, index = existing_location

                old_entry = source_list[index]

                if source_list is target_lectures:
                    source_list[index] = {
                        **old_entry,
                        **entry,
                    }

                else:
                    source_list.pop(index)
                    target_lectures.append(entry)

                updated_count += 1

            else:
                target_lectures.append(entry)
                imported += 1

    new_chapters = list(chapter_map.values())

    total_lectures = sum(
        len(chapter.get("lectures") or [])
        for chapter in new_chapters
    )

    await db_request(
        "PATCH",
        "batches",
        headers,
        {
            "id": f"eq.{payload.batch_id}",
        },
        {
            "chapters": new_chapters,
            "notes": notes,
            "total_lectures": total_lectures,
            "total_notes": len(notes),
            "telegram_group": str(payload.chat_id),
        },
    )

    return {
        "ok": True,
        "batch": batch["title"],
        "imported": imported,
        "updated": updated_count,
        "skipped": skipped,
        "subjects": len(new_chapters),
        "lectures": total_lectures,
        "notes": len(notes),
        "message": (
            "Telegram PDFs, HTML documents and videos imported "
            "with topic-wise organisation."
        ),
    }


# =========================================================
# MEDIA TICKET CONFIGURATION
# =========================================================

MEDIA_TOKEN_TTL_SECONDS = 600
MEDIA_TOKEN_TABLE = "leo_media_tokens"


# =========================================================
# CHECK IMPORTED MEDIA
# =========================================================

def media_reference_exists(
    batch,
    chat_id,
    msg_id,
):
    """
    Only issue tickets for Telegram files
    actually imported into this batch.
    """

    target_chat = str(chat_id)
    target_message = str(msg_id)

    for chapter in batch.get("chapters") or []:
        for lecture in chapter.get("lectures") or []:
            telegram = lecture.get("telegram") or {}

            if (
                str(telegram.get("chat_id")) == target_chat
                and str(
                    telegram.get("message_id")
                ) == target_message
            ):
                return True

    for note in batch.get("notes") or []:
        telegram = note.get("telegram") or {}

        if (
            str(telegram.get("chat_id")) == target_chat
            and str(
                telegram.get("message_id")
            ) == target_message
        ):
            return True

    return False


# =========================================================
# VERIFY BATCH PERMISSION
# =========================================================

async def verify_batch_permission(
    user_id,
    batch_id,
    chat_id,
    msg_id,
):
    """
    Recheck active account, active batch, grant,
    and imported media on every request.
    """

    profiles = await service_db_request(
        "GET",
        "profiles",
        {
            "id": f"eq.{user_id}",
            "select": "id,role,is_active",
            "limit": "1",
        },
    )

    if (
        not profiles
        or not profiles[0].get("is_active")
    ):
        raise HTTPException(
            403,
            "Active LEO account required",
        )

    profile = profiles[0]

    batches = await service_db_request(
        "GET",
        "batches",
        {
            "id": f"eq.{batch_id}",
            "select": "id,is_active,chapters,notes",
            "limit": "1",
        },
    )

    if (
        not batches
        or not batches[0].get("is_active")
    ):
        raise HTTPException(
            403,
            "Batch access denied",
        )

    if profile.get("role") != "admin":
        grants = await service_db_request(
            "GET",
            "student_batch_access",
            {
                "batch_id": f"eq.{batch_id}",
                "student_id": f"eq.{user_id}",
                "select": "id,expires_at",
                "limit": "1",
            },
        )

        if not grants:
            raise HTTPException(
                403,
                "You no longer have access to this batch",
            )
        expiry_value = grants[0].get("expires_at")
        if expiry_value:
            try:
                expiry = datetime.fromisoformat(expiry_value.replace("Z", "+00:00"))
                if expiry <= datetime.now(timezone.utc):
                    raise HTTPException(403, "Your access to this batch has expired.")
            except ValueError:
                raise HTTPException(403, "Could not verify this batch access expiry.")

    if not media_reference_exists(
        batches[0],
        chat_id,
        msg_id,
    ):
        raise HTTPException(
            403,
            "This media is not part of the requested batch",
        )


# =========================================================
# SIGNED MEDIA TOKENS
# =========================================================

def signed_token(
    batch_id,
    chat_id,
    msg_id,
    user_id,
    exp,
    token_id,
):
    raw = (
        f"{batch_id}|{chat_id}|{msg_id}|{user_id}|"
        f"{exp}|{token_id}"
    ).encode()

    sig = hmac.new(
        MEDIA_SIGNING_SECRET.encode(),
        raw,
        hashlib.sha256,
    ).digest()

    return base64.urlsafe_b64encode(
        raw + b"|" + sig
    ).decode().rstrip("=")


def verify_token(
    token,
    allow_expired=False,
):
    try:
        if not MEDIA_SIGNING_SECRET:
            raise ValueError("Signing secret missing")

        data = base64.urlsafe_b64decode(
            token + "=" * (-len(token) % 4)
        )

        if len(data) < 34:
            raise ValueError("Token too short")

        raw = data[:-33]
        separator = data[-33:-32]
        sig = data[-32:]

        if separator != b"|":
            raise ValueError("Invalid token format")

        expected = hmac.new(
            MEDIA_SIGNING_SECRET.encode(),
            raw,
            hashlib.sha256,
        ).digest()

        if not hmac.compare_digest(
            sig,
            expected,
        ):
            raise ValueError("Invalid signature")

        (
            batch_id,
            chat_id,
            msg_id,
            user_id,
            exp,
            token_id,
        ) = raw.decode().split("|")

        exp = int(exp)

        if (
            not allow_expired
            and exp <= int(time.time())
        ):
            raise ValueError("Expired token")

        return {
            "batch_id": batch_id,
            "chat_id": chat_id,
            "msg_id": int(msg_id),
            "user_id": user_id,
            "exp": exp,
            "token_id": token_id,
        }

    except Exception:
        raise HTTPException(
            401,
            "Media link expired or invalid. Reopen the lecture to refresh it.",
        )


# =========================================================
# VERIFY ACTIVE MEDIA TICKET
# =========================================================

async def verify_active_media_ticket(ticket):
    profile_rows = await service_db_request(
        "GET",
        "profiles",
        {
            "id": f'eq.{ticket["user_id"]}',
            "select": "role,is_active",
            "limit": "1",
        },
    )
    is_admin = bool(profile_rows and profile_rows[0].get("role") == "admin")

    if not is_admin:
        security_rows = await service_db_request(
            "GET",
            "leo_security_status",
            {
                "user_id": f'eq.{ticket["user_id"]}',
                "select": "blocked_until",
                "limit": "1",
            },
        )
        if security_rows and security_rows[0].get("blocked_until"):
            try:
                blocked_at = datetime.fromisoformat(
                    security_rows[0]["blocked_until"].replace("Z", "+00:00")
                )
                if blocked_at > datetime.now(timezone.utc):
                    raise HTTPException(403, "Media access blocked for this account")
            except ValueError:
                pass

    rows = await service_db_request(
        "GET",
        MEDIA_TOKEN_TABLE,
        {
            "id": f'eq.{ticket["token_id"]}',
            "select": (
                "id,user_id,batch_id,chat_id,"
                "message_id,expires_at,revoked_at"
            ),
            "limit": "1",
        },
    )

    if not rows:
        raise HTTPException(
            401,
            "Media ticket is no longer valid",
        )

    row = rows[0]

    if row.get("revoked_at") is not None:
        raise HTTPException(
            401,
            "Media ticket has been revoked",
        )

    if (
        str(row.get("user_id")) != ticket["user_id"]
        or str(row.get("batch_id")) != ticket["batch_id"]
        or str(row.get("chat_id")) != ticket["chat_id"]
        or str(row.get("message_id")) != str(ticket["msg_id"])
    ):
        raise HTTPException(
            401,
            "Invalid media ticket",
        )

    if ticket["exp"] <= int(time.time()):
        raise HTTPException(
            401,
            "Media ticket expired",
        )

    await verify_batch_permission(
        ticket["user_id"],
        ticket["batch_id"],
        ticket["chat_id"],
        ticket["msg_id"],
    )


# =========================================================
# CREATE MEDIA TICKET
# =========================================================

@app.get(
    "/media-ticket/{batch_id}/{chat_id}/{msg_id}"
)
async def media_ticket(
    batch_id: str,
    chat_id: str,
    msg_id: int,
    request: Request,
    authorization: str = Header(default=""),
):
    user, _profile, _headers = await identity(
        authorization
    )

    await verify_batch_permission(
        user["id"],
        batch_id,
        chat_id,
        msg_id,
    )

    if not MEDIA_SIGNING_SECRET:
        raise HTTPException(
            503,
            "Media signing secret is not configured on the LEO backend.",
        )

    token_id = str(uuid.uuid4())

    exp = (
        int(time.time())
        + MEDIA_TOKEN_TTL_SECONDS
    )

    token = signed_token(
        batch_id,
        chat_id,
        msg_id,
        user["id"],
        exp,
        token_id,
    )

    await service_db_request(
        "POST",
        MEDIA_TOKEN_TABLE,
        body={
            "id": token_id,
            "user_id": user["id"],
            "batch_id": batch_id,
            "chat_id": str(chat_id),
            "message_id": msg_id,
            "expires_at": time.strftime(
                "%Y-%m-%dT%H:%M:%SZ",
                time.gmtime(exp),
            ),
        },
    )

    return {
        "url": (
            f"{str(request.base_url).rstrip('/')}"
            f"/media/{batch_id}/{chat_id}/{msg_id}"
            f"?token={token}"
        ),
        "expires_at": exp,
        "expires_in": MEDIA_TOKEN_TTL_SECONDS,
    }


# =========================================================
# REVOKE MEDIA TICKET
# =========================================================

class RevokeMediaRequest(BaseModel):
    token: str


@app.post("/media-revoke")
async def revoke_media_ticket(
    payload: RevokeMediaRequest,
):
    ticket = verify_token(
        payload.token,
        allow_expired=True,
    )

    await service_db_request(
        "PATCH",
        MEDIA_TOKEN_TABLE,
        {
            "id": f'eq.{ticket["token_id"]}',
            "revoked_at": "is.null",
        },
        {
            "revoked_at": time.strftime(
                "%Y-%m-%dT%H:%M:%SZ",
                time.gmtime(),
            ),
        },
    )

    return {
        "ok": True,
    }


# =========================================================
# TELEGRAM MEDIA STREAMING
# =========================================================

@app.get(
    "/media/{batch_id}/{chat_id}/{msg_id}"
)
async def stream_media(
    batch_id: str,
    chat_id: str,
    msg_id: int,
    request: Request,
    token: str,
):
    # Basic browser-context restriction: a copied URL opened as a normal
    # document is rejected. These headers are useful deterrents, not DRM.
    fetch_dest = request.headers.get("sec-fetch-dest", "").lower()
    if fetch_dest not in {"video", "iframe"}:
        raise HTTPException(403, "Media links can only be used in the LEO media viewer")

    origin = request.headers.get("origin", "").rstrip("/")
    referer = request.headers.get("referer", "")
    if WEB_ORIGIN and origin and origin != WEB_ORIGIN:
        raise HTTPException(403, "Media links can only be used on the LEO website")
    if WEB_ORIGIN and referer and not referer.startswith(WEB_ORIGIN + "/"):
        raise HTTPException(403, "Media links can only be used on the LEO website")

    require_telegram()

    ticket = verify_token(token)

    if (
        ticket["batch_id"] != batch_id
        or ticket["chat_id"] != chat_id
        or ticket["msg_id"] != msg_id
    ):
        raise HTTPException(
            403,
            "Invalid media ticket",
        )

    # Recheck permissions for every initial, seek and Range request.
    await verify_active_media_ticket(ticket)

    try:
        entity = await client.get_entity(
            int(chat_id)
        )

        msg = await client.get_messages(
            entity,
            ids=msg_id,
        )

        if not msg or not msg.media:
            raise HTTPException(
                404,
                "Telegram media not found",
            )

        doc = getattr(
            msg.media,
            "document",
            None,
        )

        if not doc:
            raise HTTPException(
                404,
                "Telegram document not found",
            )

        meta = file_meta(msg)

        # Documents are allowed only inside the PDF/HTML iframe viewer;
        # videos remain restricted to the native video element.
        if fetch_dest == "iframe" and (not meta or meta.get("kind") not in ("pdf", "html")):
            raise HTTPException(403, "Only PDF and HTML documents can open in the document viewer")
        if fetch_dest == "video" and meta and meta.get("kind") in ("pdf", "html"):
            raise HTTPException(403, "Open this file in the LEO document viewer")

        if meta:
            mime = meta["mime_type"]

        else:
            mime = (
                getattr(doc, "mime_type", None)
                or "application/octet-stream"
            )

        size = getattr(doc, "size", 0) or 0

        if size <= 0:
            raise HTTPException(
                416,
                "Invalid or empty media file",
            )

        start = 0
        end = size - 1
        status = 200

        range_header = request.headers.get("range")

        if range_header:
            match = re.fullmatch(
                r"bytes=(\d*)-(\d*)",
                range_header.strip(),
            )

            if (
                not match
                or (
                    not match.group(1)
                    and not match.group(2)
                )
            ):
                raise HTTPException(
                    416,
                    "Invalid byte range",
                )

            if match.group(1):
                start = int(match.group(1))

            if match.group(2):
                end = min(
                    int(match.group(2)),
                    size - 1,
                )

            # Suffix range, for example bytes=-500.
            if (
                not match.group(1)
                and match.group(2)
            ):
                suffix_length = int(
                    match.group(2)
                )

                if suffix_length <= 0:
                    raise HTTPException(
                        416,
                        "Invalid byte range",
                    )

                start = max(
                    0,
                    size - suffix_length,
                )

                end = size - 1

            if start > end or start >= size:
                raise HTTPException(
                    416,
                    "Range not satisfiable",
                )

            status = 206

        length = end - start + 1

        async def body():
            sent = 0

            async for chunk in client.iter_download(
                msg.media,
                offset=start,
                request_size=512 * 1024,
                chunk_size=512 * 1024,
            ):
                if not chunk:
                    break

                remaining = length - sent

                if remaining <= 0:
                    break

                chunk = chunk[:remaining]

                sent += len(chunk)

                yield chunk

                if sent >= length:
                    break

        response_headers = {
            "Accept-Ranges": "bytes",
            "Content-Length": str(length),
            "Content-Type": mime,
            "Cache-Control": "private, no-store, max-age=0",
            "Pragma": "no-cache",
            "X-Content-Type-Options": "nosniff",
        }

        if status == 206:
            response_headers["Content-Range"] = (
                f"bytes {start}-{end}/{size}"
            )

        return StreamingResponse(
            body(),
            status_code=status,
            headers=response_headers,
            media_type=mime,
        )

    except HTTPException:
        raise

    except Exception as exc:
        print(
            "Telegram media stream failed:",
            type(exc).__name__,
        )

        raise HTTPException(
            502,
            "Telegram media could not be streamed. Please retry.",
        )
