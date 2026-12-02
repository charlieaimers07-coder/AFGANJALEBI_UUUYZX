"""Run locally once: python generate_session.py. Keep the printed session secret."""
import asyncio, os
from telethon import TelegramClient
from telethon.sessions import StringSession

async def main():
    api_id = int(input('Telegram API ID: ').strip())
    api_hash = input('Telegram API HASH: ').strip()
    async with TelegramClient(StringSession(), api_id, api_hash) as client:
        phone = input('Phone number with country code: ').strip()
        await client.send_code_request(phone)
        code = input('Telegram login code: ').strip()
        try:
            await client.sign_in(phone, code)
        except Exception as e:
            if 'Password' in type(e).__name__ or 'password' in str(e).lower():
                await client.sign_in(password=input('Telegram two-step verification password: '))
            else: raise
        print('\nTELEGRAM_SESSION (store ONLY in Render secret env var):\n')
        print(client.session.save())
        print('\nNever share this value or commit it to GitHub.\n')

asyncio.run(main())
