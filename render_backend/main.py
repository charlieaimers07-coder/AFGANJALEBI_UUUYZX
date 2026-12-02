import os, json, time, hmac, hashlib, base64, re
from typing import Optional
from fastapi import FastAPI, HTTPException, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import httpx
from telethon import TelegramClient
from telethon.sessions import StringSession
from telethon.tl.types import DocumentAttributeVideo, DocumentAttributeFilename
import os
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title='LEO Telegram Media Gateway', version='1.0.0')
WEB_ORIGIN = os.getenv("WEB_ORIGIN", "").rstrip("/")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[WEB_ORIGIN] if WEB_ORIGIN else [],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
@app.get("/")
@app.head("/")
def home():
    return {
        "status": "online",
        "service": "LEO Backend",
        "message": "LEO API is running successfully"
    }



TG_API_ID = int(os.getenv('TELEGRAM_API_ID', '0'))
TG_API_HASH = os.getenv('TELEGRAM_API_HASH', '')
TG_SESSION = os.getenv('TELEGRAM_SESSION', '')
SUPABASE_URL = os.getenv('SUPABASE_URL', '').rstrip('/')
SUPABASE_ANON_KEY = os.getenv('SUPABASE_ANON_KEY', '')
MEDIA_SIGNING_SECRET = os.getenv('MEDIA_SIGNING_SECRET', '')
client: Optional[TelegramClient] = None

@app.on_event('startup')
async def startup():
    global client
    if TG_API_ID and TG_API_HASH and TG_SESSION:
        client = TelegramClient(StringSession(TG_SESSION), TG_API_ID, TG_API_HASH)
        await client.connect()

@app.on_event('shutdown')
async def shutdown():
    if client and client.is_connected(): await client.disconnect()

async def identity(authorization: str):
    if not authorization or not authorization.lower().startswith('bearer '): raise HTTPException(401, 'Sign in required')
    token = authorization.split(' ', 1)[1]
    headers = {'apikey': SUPABASE_ANON_KEY, 'Authorization': f'Bearer {token}'}
    async with httpx.AsyncClient(timeout=20) as h:
        u = await h.get(f'{SUPABASE_URL}/auth/v1/user', headers=headers)
        if u.status_code != 200: raise HTTPException(401, 'Invalid LEO session')
        user = u.json()
        p = await h.get(f'{SUPABASE_URL}/rest/v1/profiles', params={'id': f'eq.{user["id"]}', 'select': 'role,is_active'}, headers=headers)
        rows = p.json() if p.status_code == 200 else []
        if not rows or not rows[0].get('is_active'): raise HTTPException(403, 'Active LEO account required')
        return user, rows[0], headers

async def admin(authorization: str):
    user, profile, headers = await identity(authorization)
    if profile.get('role') != 'admin': raise HTTPException(403, 'LEO admin access required')
    return user, headers

async def db_request(method, table, token_headers, params=None, body=None):
    headers = dict(token_headers); headers['Content-Type'] = 'application/json'
    async with httpx.AsyncClient(timeout=60) as h:
        r = await h.request(method, f'{SUPABASE_URL}/rest/v1/{table}', headers=headers, params=params, json=body)
    if r.status_code >= 400: raise HTTPException(r.status_code, r.text[:800])
    return r.json() if r.content else []

def require_telegram():
    if not client or not client.is_connected(): raise HTTPException(503, 'Telegram account is not connected. Configure TELEGRAM_SESSION on Render.')

def file_meta(msg):
    media = msg.media
    if not media: return None
    doc = getattr(media, 'document', None)
    mime = getattr(doc, 'mime_type', '') if doc else ''
    name = ''
    duration = ''
    if doc:
        for a in doc.attributes:
            if isinstance(a, DocumentAttributeFilename): name = a.file_name
            if isinstance(a, DocumentAttributeVideo): duration = str(a.duration)
    if not name: name = 'Telegram media'
    is_pdf = mime == 'application/pdf' or name.lower().endswith('.pdf')
    is_video = mime.startswith('video/') or bool(getattr(doc, 'attributes', None) and any(isinstance(a, DocumentAttributeVideo) for a in doc.attributes))
    if not is_pdf and not is_video: return None
    return {'kind': 'pdf' if is_pdf else 'video', 'file_name': name, 'mime_type': mime or ('application/pdf' if is_pdf else 'video/mp4'), 'duration': duration, 'size': getattr(doc, 'size', 0)}

class ImportRequest(BaseModel):
    chat_id: str
    batch_id: str
    limit: int = 500
    subject_keyword: Optional[str] = None

@app.get("/health")
@app.head("/health")
async def health():
    connected = False

    if client and client.is_connected():
        try:
            connected = await client.is_user_authorized()
        except Exception as e:
            print(f"Telegram authorization check failed: {type(e).__name__}")

    return {
        "ok": True,
        "service": "LEO Backend",
        "telegram_connected": connected
    }

@app.get('/telegram/chats')
async def chats(authorization: str = Header(default='')):
    await admin(authorization); require_telegram()
    result = []
    async for d in client.iter_dialogs(limit=500):
        if d.is_group or d.is_channel:
            result.append({'id': str(d.id), 'title': d.name, 'username': getattr(d.entity, 'username', None), 'unread_count': d.unread_count})
    return result

@app.post('/telegram/import')
async def import_group(payload: ImportRequest, authorization: str = Header(default='')):
    user, headers = await admin(authorization); require_telegram()
    rows = await db_request('GET', 'batches', headers, {'id': f'eq.{payload.batch_id}', 'select': 'id,title,chapters,notes'})
    if not rows: raise HTTPException(404, 'Target batch not found or not visible')
    batch = rows[0]; chapters = batch.get('chapters') or []; notes = batch.get('notes') or []
    # Never invent a default "General" subject. Prefer real Telegram forum topic names.
    chapter_map = {c.get('name', ''): c for c in chapters if c.get('name')}
    subject = None
    topic_names = {}
    imported = 0; updated_count = 0; skipped = 0
    try: entity = await client.get_entity(int(payload.chat_id))
    except Exception: entity = await client.get_entity(payload.chat_id)
    messages = []
    async for msg in client.iter_messages(entity, limit=max(1, min(payload.limit, 2000)), reverse=True): messages.append(msg)
    for msg in messages:
        text = (msg.message or '').strip()
        # Resolve media metadata for every message before checking whether it is importable.
        # Without this assignment, the importer raises NameError at `if not meta`.
        meta = file_meta(msg)
        # Telegram forum topics are represented by service messages. Their title is the subject name.
        action = getattr(msg, 'action', None)
        topic_title = getattr(action, 'title', None)
        if topic_title:
            topic_names[msg.id] = str(topic_title).strip()
            if topic_title not in chapter_map:
                chapter_map[topic_title] = {'name': topic_title, 'lectures': []}
            continue
        reply = getattr(msg, 'reply_to', None)
        topic_id = (getattr(reply, 'reply_to_top_id', None) or
                    (getattr(reply, 'reply_to_msg_id', None) if getattr(reply, 'forum_topic', False) else None))
        if topic_id and topic_id in topic_names:
            subject = topic_names[topic_id]
        if not meta:
            # For non-forum groups, short standalone posts can act as subject headings.
            # Do not treat captions, links or Telegram service messages as headings.
            if not action and text and len(text) <= 100 and not text.startswith('http') and not getattr(msg, 'media', None):
                heading = re.sub(r'^[\W_\d]+', '', text).strip()
                if heading:
                    subject = heading
                    if subject not in chapter_map:
                        chapter_map[subject] = {'name': subject, 'lectures': []}
            continue
        if payload.subject_keyword and payload.subject_keyword.lower() not in (((subject or '') + ' ' + text).lower()):
            skipped += 1; continue
        if not subject:
            # If the batch already has exactly one named subject, keep its media together.
            existing_subjects = list(chapter_map.keys())
            if len(existing_subjects) == 1:
                subject = existing_subjects[0]
            else:
                # Unthreaded media without a heading/topic is not assigned a fabricated chapter.
                skipped += 1
                continue
        item_id = f'tg-{abs(int(payload.chat_id))}-{msg.id}'
        media_ref = {'provider': 'telegram_mtproto', 'chat_id': str(payload.chat_id), 'message_id': int(msg.id), 'batch_id': payload.batch_id}
        stream_url = f'/media/{payload.batch_id}/{payload.chat_id}/{msg.id}'
        title = text.splitlines()[0][:160] if text else meta['file_name']
        # Stable Telegram identity: re-importing the same post updates its catalogue
        # entry instead of appending a duplicate. Existing entries are refreshed, not skipped.
        entry_id = item_id
        if meta['kind'] == 'pdf':
            entry = {'id': entry_id, 'title': title or meta['file_name'], 'pages': 0,
                     'fileSize': str(meta['size']), 'downloadUrl': stream_url,
                     'telegram': media_ref, 'mimeType': meta['mime_type']}
            existing_index = next((i for i, old in enumerate(notes)
                if old.get('id') == entry_id or
                (old.get('telegram', {}).get('chat_id') == str(payload.chat_id) and
                 str(old.get('telegram', {}).get('message_id')) == str(msg.id))), None)
            if existing_index is None:
                notes.append(entry); imported += 1
            else:
                # Preserve any admin-added fields while refreshing Telegram-derived fields.
                notes[existing_index] = {**notes[existing_index], **entry}; updated_count += 1
        else:
            chapter_map.setdefault(subject, {'name': subject, 'lectures': []})
            lectures = chapter_map[subject].setdefault('lectures', [])
            entry = {'id': entry_id, 'title': title or meta['file_name'],
                     'duration': meta['duration'], 'chapter': subject,
                     'videoUrl': stream_url, 'telegram': media_ref, 'mimeType': meta['mime_type']}
            existing_location = None
            for old_chapter in chapter_map.values():
                old_lectures = old_chapter.setdefault('lectures', [])
                for i, old in enumerate(old_lectures):
                    if old.get('id') == entry_id or (
                        old.get('telegram', {}).get('chat_id') == str(payload.chat_id) and
                        str(old.get('telegram', {}).get('message_id')) == str(msg.id)):
                        existing_location = (old_lectures, i); break
                if existing_location: break
            if existing_location:
                source_list, i = existing_location
                if source_list is lectures:
                    source_list[i] = {**source_list[i], **entry}
                else:
                    # Move posts imported under an old fallback subject into the real topic.
                    source_list.pop(i)
                    lectures.append(entry)
                updated_count += 1
            else:
                lectures.append(entry); imported += 1
    # Remove empty synthetic fallbacks left by older importer versions.
    real_topic_names = set(topic_names.values())
    def is_old_sample_chapter(chapter):
        # Remove only the exact placeholder shipped by the old admin form.
        if chapter.get('name', '').strip().lower() != 'chapter 1':
            return False
        items = chapter.get('lectures') or []
        return bool(items) and all(
            str(item.get('title', '')).strip().lower() == 'introduction'
            and not item.get('videoUrl') and not item.get('telegram')
            for item in items
        )

    new_chapters = [
        c for c in chapter_map.values()
        if not (
            (c.get('name', '').strip().lower() == 'general' and not c.get('lectures') and c.get('name') not in real_topic_names)
            or is_old_sample_chapter(c)
        )
    ]
    total_lectures = sum(len(c.get('lectures', [])) for c in new_chapters)
    updated = await db_request('PATCH', 'batches', headers, {'id': f'eq.{payload.batch_id}'}, {'chapters': new_chapters, 'notes': notes, 'total_lectures': total_lectures, 'total_notes': len(notes), 'telegram_group': str(payload.chat_id)})
    return {'ok': True, 'batch': batch['title'], 'imported': imported, 'updated': updated_count, 'skipped': skipped, 'subjects': len(new_chapters), 'lectures': total_lectures, 'notes': len(notes), 'message': 'Existing Telegram posts were refreshed; new posts were added without duplicates.'}

def signed_token(batch_id, chat_id, msg_id, user_id, exp):
    raw = f'{batch_id}|{chat_id}|{msg_id}|{user_id}|{exp}'.encode()
    sig = hmac.new(MEDIA_SIGNING_SECRET.encode(), raw, hashlib.sha256).digest()
    return base64.urlsafe_b64encode(raw + b'|' + sig).decode().rstrip('=')

def verify_token(token):
    try:
        data = base64.urlsafe_b64decode(token + '=' * (-len(token) % 4)); raw, separator, sig = data[:-33], data[-33:-32], data[-32:]
        if separator != b'|': raise ValueError()
        expected = hmac.new(MEDIA_SIGNING_SECRET.encode(), raw, hashlib.sha256).digest()
        if not hmac.compare_digest(sig, expected): raise ValueError()
        batch_id, chat_id, msg_id, user_id, exp = raw.decode().split('|')
        if int(exp) < int(time.time()): raise ValueError()
        return batch_id, chat_id, int(msg_id), user_id
    except Exception: raise HTTPException(401, 'Media link expired. Reopen the lecture to refresh it.')

@app.get('/media-ticket/{batch_id}/{chat_id}/{msg_id}')
async def media_ticket(batch_id: str, chat_id: str, msg_id: int, request: Request, authorization: str = Header(default='')):
    user, profile, headers = await identity(authorization)
    # Query through caller's RLS: admins or assigned students can see the batch.
    rows = await db_request('GET', 'batches', headers, {'id': f'eq.{batch_id}', 'select': 'id,is_active'})
    if not rows or not rows[0].get('is_active'): raise HTTPException(403, 'Batch access denied')
    # RLS on student_batch_access verifies assignment for non-admins.
    if profile['role'] != 'admin':
        grants = await db_request('GET', 'student_batch_access', headers, {'batch_id': f'eq.{batch_id}', 'student_id': f'eq.{user["id"]}', 'select': 'id'})
        if not grants: raise HTTPException(403, 'You do not have access to this batch')
    if not MEDIA_SIGNING_SECRET: raise HTTPException(503, 'Media signing secret is not configured')
    exp = int(time.time()) + 900
    token = signed_token(batch_id, chat_id, msg_id, user['id'], exp)
    return {'url': f'{str(request.base_url).rstrip("/")}/media/{batch_id}/{chat_id}/{msg_id}?token={token}', 'expires_at': exp}

@app.get('/media/{batch_id}/{chat_id}/{msg_id}')
async def stream_media(batch_id: str, chat_id: str, msg_id: int, request: Request, token: str):
    require_telegram()
    tb, tc, tm, _uid = verify_token(token)
    if (tb, tc, tm) != (batch_id, chat_id, msg_id): raise HTTPException(403, 'Invalid media ticket')
    try:
        entity = await client.get_entity(int(chat_id))
        msg = await client.get_messages(entity, ids=msg_id)
        if not msg or not msg.media: raise HTTPException(404, 'Telegram media not found')
        doc = getattr(msg.media, 'document', None)
        size = getattr(doc, 'size', 0)
        mime = getattr(doc, 'mime_type', 'application/octet-stream') or 'application/octet-stream'
        start, end = 0, max(0, size - 1)
        range_header = request.headers.get('range')
        status = 200
        if range_header:
            m = re.match(r'bytes=(\d*)-(\d*)', range_header)
            if not m: raise HTTPException(416, 'Invalid byte range')
            if m.group(1): start = int(m.group(1))
            if m.group(2): end = min(end, int(m.group(2)))
            status = 206
        if start > end or start >= size: raise HTTPException(416, 'Range not satisfiable')
        length = end - start + 1
        async def body():
            sent = 0
            async for chunk in client.iter_download(msg.media, offset=start, request_size=512*1024, chunk_size=512*1024):
                if not chunk: break
                remaining = length - sent
                if remaining <= 0: break
                chunk = chunk[:remaining]
                sent += len(chunk)
                yield chunk
                if sent >= length: break
        headers = {'Accept-Ranges': 'bytes', 'Content-Length': str(length), 'Content-Type': mime, 'Cache-Control': 'private, no-store'}
        if status == 206: headers['Content-Range'] = f'bytes {start}-{end}/{size}'
        return StreamingResponse(body(), status_code=status, headers=headers, media_type=mime)
    except HTTPException: raise
    except Exception as e: raise HTTPException(502, f'Telegram media fetch failed: {str(e)[:250]}')
