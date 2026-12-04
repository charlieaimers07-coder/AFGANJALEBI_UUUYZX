import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

type BatchOption = { id: string; title: string };
type Chat = { id: string; title: string; username?: string | null };
const API = (import.meta.env.VITE_LEO_GATEWAY_URL || '').replace(/\/$/, '');

export function TelegramImportPanel({ batches, onImported }: { batches: BatchOption[]; onImported: () => void }) {
  const [chats, setChats] = useState<Chat[]>([]);
  const [chatId, setChatId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [limit, setLimit] = useState('500');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [connected, setConnected] = useState<boolean | null>(null);
  const [keyword, setKeyword] = useState('');

  const request = async (path: string, init: RequestInit = {}) => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('Your LEO login has expired. Sign in again.');
    const response = await fetch(`${API}${path}`, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(init.headers || {}) } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.detail || `Gateway error ${response.status}`);
    return body;
  };
  const load = async () => {
    if (!API) { setError('Set VITE_LEO_GATEWAY_URL in the website environment to your Render service URL.'); return; }
    setLoading(true); setError('');
    try {
      const health = await fetch(`${API}/health`).then(r => r.json()); setConnected(!!health.telegram_connected);
      const rows = await request('/telegram/chats'); setChats(rows);
      if (rows.length && !chatId) setChatId(rows[0].id);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load Telegram groups.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const runImport = async () => {
    if (!chatId || !batchId) { setError('Select a Telegram group and target batch.'); return; }
    setLoading(true); setError(''); setMessage('');
    try {
      const result = await request('/telegram/import', { method: 'POST', body: JSON.stringify({ chat_id: chatId, batch_id: batchId, limit: Number(limit) || 500, subject_keyword: keyword.trim() || null }) });
      setMessage(`Import complete: ${result.imported} media items, ${result.subjects} subjects, ${result.lectures} lectures and ${result.notes} PDFs. ${result.skipped} skipped.`);
      onImported();
    } catch (e) { setError(e instanceof Error ? e.message : 'Import failed.'); }
    finally { setLoading(false); }
  };
  const field = 'w-full rounded-xl border border-orange-900 bg-[var(--leo-input)] p-3 text-sm text-orange-50 outline-none focus:border-amber-500';
  return <section className="rounded-2xl border border-orange-950 bg-[var(--leo-panel)] p-4 space-y-5 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-cinzel text-xl font-bold">Telegram library importer</h2><p className="mt-1 text-sm text-orange-100/55">Import your group posts into a selected LEO batch. Media stays in Telegram.</p></div><button onClick={() => void load()} disabled={loading} className="rounded-lg border border-orange-900 px-3 py-2 text-xs">{loading ? 'Working…' : 'Refresh groups'}</button></div>
    <div className="rounded-xl border border-orange-900/60 bg-black/20 p-3 text-xs text-orange-100/65">Gateway: {API || 'Not configured'} · Telegram account: {connected === null ? 'Checking…' : connected ? 'Connected' : 'Not connected'} · Only groups accessible to the configured Telegram account appear.</div>
    {error && <p role="alert" className="rounded-lg border border-red-800 bg-red-950/30 p-3 text-sm text-red-300">{error}</p>}{message && <p className="rounded-lg border border-emerald-800 bg-emerald-950/30 p-3 text-sm text-emerald-300">{message}</p>}
    <div className="grid gap-3 md:grid-cols-2"><label className="text-xs text-amber-300">Telegram group<select className={`${field} mt-2`} value={chatId} onChange={e => setChatId(e.target.value)}><option value="">Select group</option>{chats.map(c => <option key={c.id} value={c.id}>{c.title} ({c.id})</option>)}</select></label><label className="text-xs text-amber-300">Import into LEO batch<select className={`${field} mt-2`} value={batchId} onChange={e => setBatchId(e.target.value)}><option value="">Select batch</option>{batches.map(b => <option key={b.id} value={b.id}>{b.title}</option>)}</select></label><label className="text-xs text-amber-300">Maximum recent messages<input className={`${field} mt-2`} type="number" min="1" max="2000" value={limit} onChange={e => setLimit(e.target.value)} /></label><label className="text-xs text-amber-300">Optional subject filter<input className={`${field} mt-2`} placeholder="Leave blank to import all" value={keyword} onChange={e => setKeyword(e.target.value)} /></label></div>
    <div className="rounded-xl border border-orange-900/50 p-3 text-xs leading-6 text-orange-100/60">Automatic organisation: short text-only posts are treated as subject headings; video files become lectures; PDFs become notes. Captions are used as titles. Review the imported catalogue before granting student access. Re-importing the same group may create duplicate entries, so import each range once.</div>
    <button disabled={loading || !chatId || !batchId} onClick={() => void runImport()} className="rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 py-3 text-sm font-bold text-[var(--leo-on-accent)]">{loading ? 'Importing…' : 'Import Telegram group'}</button>
  </section>;
}
