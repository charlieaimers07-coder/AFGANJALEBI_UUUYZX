
import os
import re
import time
import asyncio
import hmac
import hashlib
import base64
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional, List

import httpx
from fastapi import FastAPI, HTTPException, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from telethon import TelegramClient
from telethon.sessions import StringSession
from telethon.tl.functions.channels import GetForumTopicsRequest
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

# Secure media ticket settings. Keep the lifetime short; permissions are
# rechecked by the media stream endpoint for every request.
MEDIA_TOKEN_TTL_SECONDS = max(
    60,
    min(int(os.getenv("MEDIA_TOKEN_TTL_SECONDS", "300")), 1800),
)
MEDIA_TOKEN_TABLE = "leo_media_tokens"

# Optional Render self-ping. Leave KEEP_ALIVE_URL unset on the first deploy;
# after Render assigns the public URL, set it to that service URL.
KEEP_ALIVE_URL = os.getenv("KEEP_ALIVE_URL", "").strip().rstrip("/")
KEEP_ALIVE_INTERVAL_SECONDS = 5 * 60
keep_alive_task: Optional[asyncio.Task] = None

# Telegram outage notifications. These values are configured in Render
# Environment; never hard-code bot tokens or chat IDs in source control.
ADMIN_TELEGRAM_BOT_TOKEN = os.getenv("ADMIN_TELEGRAM_BOT_TOKEN", "").strip()
ADMIN_TELEGRAM_CHAT_ID = os.getenv("ADMIN_TELEGRAM_CHAT_ID", "").strip()
RENDER_ACCOUNT_EMAIL = os.getenv("RENDER_ACCOUNT_EMAIL", "Not configured").strip()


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


async def send_admin_telegram_alert(message: str) -> None:
    """Best-effort Telegram notification; never prevent service shutdown."""
    if not ADMIN_TELEGRAM_BOT_TOKEN or not ADMIN_TELEGRAM_CHAT_ID:
        print("Admin Telegram alert skipped: bot token/chat ID not configured.", flush=True)
        return
    url = f"https://api.telegram.org/bot{ADMIN_TELEGRAM_BOT_TOKEN}/sendMessage"
    try:
        async with httpx.AsyncClient(timeout=8) as http:
            response = await http.post(
                url,
                json={"chat_id": ADMIN_TELEGRAM_CHAT_ID, "text": message},
            )
            response.raise_for_status()
    except Exception as exc:
        print("Admin Telegram alert failed:", type(exc).__name__, flush=True)


async def keep_render_service_awake() -> None:
    """Best-effort five-minute GET ping when KEEP_ALIVE_URL is configured."""
    health_url = KEEP_ALIVE_URL if KEEP_ALIVE_URL.endswith("/health") else f"{KEEP_ALIVE_URL}/health"
    async with httpx.AsyncClient(timeout=15) as http:
        while True:
            await asyncio.sleep(KEEP_ALIVE_INTERVAL_SECONDS)
            try:
                response = await http.get(health_url)
                print(f"Render keep-alive ping: {response.status_code}", flush=True)
            except Exception as exc:
                print("Render keep-alive ping failed:", type(exc).__name__, flush=True)


@app.on_event("startup")
async def startup():
    global client, keep_alive_task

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

    if KEEP_ALIVE_URL:
        keep_alive_task = asyncio.create_task(keep_render_service_awake())
        print("Render keep-alive enabled (5-minute interval).", flush=True)
    else:
        print("Render keep-alive disabled; set KEEP_ALIVE_URL after first deploy.", flush=True)


@app.on_event("shutdown")
async def shutdown():
    global keep_alive_task

    # This notification is best-effort and only runs for graceful shutdowns
    # (for example deploy/restart/manual stop), not hard crashes or power loss.
    ping_url = KEEP_ALIVE_URL or "Not configured"
    stopped_at = datetime.now(timezone.utc).isoformat()
    alert = (
        "LEO RENDER SERVICE STOPPED\n"
        "Reason: Graceful shutdown signal received; exact cause is not provided by Render. "
        "Could be deploy, restart, or manual stop.\n"
        f"Render account email: {RENDER_ACCOUNT_EMAIL}\n"
        f"Render ping URL: {ping_url}\n"
        f"Time (UTC): {stopped_at}"
    )
    await send_admin_telegram_alert(alert)

    if keep_alive_task:
        keep_alive_task.cancel()
        try:
            await keep_alive_task
        except asyncio.CancelledError:
            pass
        keep_alive_task = None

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
    """Return the Telegram forum topic root ID for a message reply."""
    reply = getattr(msg, "reply_to", None)
    if not reply:
        return None

    # Telegram sets reply_to_top_id for replies inside forum topics.
    top_id = getattr(reply, "reply_to_top_id", None)
    if top_id:
        return int(top_id)

    # A direct reply to the topic's root message may only expose reply_to_msg_id.
    reply_id = getattr(reply, "reply_to_msg_id", None)
    if reply_id and getattr(reply, "forum_topic", False):
        return int(reply_id)

    return None


async def get_forum_topic_titles(entity):
    """Fetch Telegram's actual forum topic titles, keyed by topic root message ID."""
    titles = {}
    if not getattr(entity, "forum", False):
        return titles

    offset_topic = 0
    # Telegram returns up to 100 topics per request. Continue until exhausted.
    for _ in range(100):
        result = await client(GetForumTopicsRequest(
            channel=entity,
            offset_date=None,
            offset_id=0,
            offset_topic=offset_topic,
            limit=100,
        ))
        topics = getattr(result, "topics", None) or []
        if not topics:
            break

        for topic in topics:
            topic_id = getattr(topic, "id", None)
            topic_title = getattr(topic, "title", None)
            if topic_id is not None and topic_title:
                titles[int(topic_id)] = clean_title(topic_title)

        next_offset = getattr(topics[-1], "id", None)
        if not next_offset or int(next_offset) == offset_topic or len(topics) < 100:
            break
        offset_topic = int(next_offset)

    return titles


def get_message_subject(
    msg,
    entity,
    is_broadcast_channel,
    create_channel_topics,
    forum_topic_titles=None,
):
    """Resolve a subject using Telegram's real forum-topic title metadata."""
    forum_topic_titles = forum_topic_titles or {}
    thread_id = get_message_thread_id(msg)

    # A topic's root message has the same ID as the forum topic ID, and may
    # not have reply_to metadata. Resolve it directly as well as its replies.
    if getattr(entity, "forum", False):
        candidate_ids = [thread_id, getattr(msg, "id", None)]
        for candidate_id in candidate_ids:
            if candidate_id is not None and int(candidate_id) in forum_topic_titles:
                return forum_topic_titles[int(candidate_id)], int(candidate_id)
        if thread_id:
            # Do not fabricate a title from the numeric topic ID. Leave it
            # unresolved so the caller can use a real root-message title.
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

        # Supergroups (including forum groups) use Telegram's -100 ID format,
        # but they are still groups, not broadcast channels.
        is_broadcast_channel = bool(getattr(entity, "broadcast", False))
        is_supergroup = bool(getattr(entity, "megagroup", False))
        uses_channel_id_format = is_broadcast_channel or is_supergroup

        results.append({
            "id": str(entity.id if str(entity.id).startswith("-") else (
                f"-100{entity.id}" if uses_channel_id_format else f"-{entity.id}"
            )),
            "title": entity.title,
            "username": getattr(entity, "username", None),
            "is_channel": is_broadcast_channel,
            "is_group": not is_broadcast_channel,
            "is_forum": bool(getattr(entity, "forum", False)),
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
    is_forum_group = bool(getattr(entity, "forum", False))
    forum_topic_titles = await get_forum_topic_titles(entity) if is_forum_group else {}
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
            forum_topic_titles,
        )

        if subject:
            current_subject = clean_title(subject)
            subjects_created.add(current_subject)
        elif thread_id and is_forum_group:
            # Never expose a synthetic "Telegram topic <id>" label. If
            # Telegram did not return metadata for this topic, try its root
            # message before falling back to the group title.
            current_subject = clean_title(
                getattr(entity, "title", None) or "Telegram Imports"
            )

        if subject and not meta:
            # Keep the resolved topic context for following media messages.
            skipped += 1
            continue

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
            # Repair records imported by older versions that stored the
            # synthetic "Telegram topic <id>" title. A re-import now updates
            # their subject using Telegram's actual forum topic metadata.
            if subject and is_forum_group:
                actual_subject = clean_title(subject)
                for old_chapter in list(chapters):
                    lecture_list = old_chapter.get("lectures") or []
                    for lecture in list(lecture_list):
                        tg = lecture.get("telegram") or {}
                        if (str(tg.get("chat_id")) == str(payload.chat_id)
                                and int(tg.get("message_id", -1)) == int(msg.id)):
                            lecture_list.remove(lecture)
                            lecture["chapter"] = actual_subject
                            lecture["topic"] = actual_subject
                            target = next((item for item in chapters
                                           if clean_title(item.get("name")) == actual_subject), None)
                            if target is None:
                                target = {"name": actual_subject, "lectures": []}
                                chapters.append(target)
                            target.setdefault("lectures", []).append(lecture)
                    old_chapter["lectures"] = lecture_list

                for note in notes_list:
                    tg = note.get("telegram") or {}
                    if (str(tg.get("chat_id")) == str(payload.chat_id)
                            and int(tg.get("message_id", -1)) == int(msg.id)):
                        note["topic"] = actual_subject
                        note["chapter"] = actual_subject

                # Drop now-empty placeholder chapters left by the previous importer.
                chapters[:] = [chapter for chapter in chapters
                               if (chapter.get("lectures") or [])
                               or clean_title(chapter.get("name")) == actual_subject]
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
        media_path = f"/media/{payload.batch_id}/{payload.chat_id}/{msg.id}"

        if meta["kind"] in ("pdf", "html"):
            is_html_document = meta["kind"] == "html"
            notes_list.append({
                "id": str(uuid.uuid4()),
                "title": clean_title(title),
                "topic": current_subject,
                "chapter": current_subject,
                "pages": 0,
                "fileSize": "",
                "badge": "HTML QUIZ" if is_html_document else "PDF NOTES",
                "downloadUrl": media_path,
                "mimeType": "text/html" if is_html_document else "application/pdf",
                "fileType": "html" if is_html_document else "pdf",
                "fileName": meta.get("filename") or ("document.html" if is_html_document else "document.pdf"),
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
            # the lecture list as if they were videos or supported documents.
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
            "select": "id,is_active,access_type,chapters,notes",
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

    # Free batches are available to every active student. Paid batches
    # still require an active admin-approved grant.
    is_free_batch = str(batches[0].get("access_type") or "Paid").strip().lower() == "free"

    if profile.get("role") != "admin" and not is_free_batch:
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
    if fetch_dest not in ("video", "iframe", "document", "empty"):
        raise HTTPException(403, "Media links can only be used inside the LEO viewer")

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
