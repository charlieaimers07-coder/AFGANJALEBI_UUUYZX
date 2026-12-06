import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { getLeoGateway } from '../lib/gateway';

type BatchOption = { id: string; title: string; folderId?: string | null };
type Chat = { id: string; title: string; username?: string | null; is_channel?: boolean; is_group?: boolean; is_forum?: boolean };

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
  const [captionFields, setCaptionFields] = useState<string[]>(['Index', 'Title', 'Topic', 'Batch']);
  const [displayFields, setDisplayFields] = useState<string[]>(['Title']);
  const [newCaptionField, setNewCaptionField] = useState('');
  const [chatSearch, setChatSearch] = useState('');
  const [createChannelTopics, setCreateChannelTopics] = useState(false);
  const selectedChat = chats.find(chat => chat.id === chatId);
  const API = getLeoGateway(batches.find(batch => batch.id === batchId)?.folderId);
  const filteredChats = chats.filter(chat => `${chat.title} ${chat.id} ${chat.username || ''}`.toLowerCase().includes(chatSearch.trim().toLowerCase()));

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
    if (!API) { setError('Set VITE_LEO_GATEWAY_URL or VITE_LEO_COURSE_GATEWAYS in the website environment.'); return; }
    setLoading(true); setError('');
    try {
      const health = await fetch(`${API}/health`).then(r => r.json()); setConnected(!!health.telegram_connected);
      const rows = await request('/telegram/chats'); setChats(rows);
      if (rows.length && !chatId) setChatId(rows[0].id);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load Telegram groups.'); }
    finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, [batchId]);

  const runImport = async () => {
    if (!chatId || !batchId) { setError('Select a Telegram group and target batch.'); return; }
    setLoading(true); setError(''); setMessage('');
    try {
      const result = await request('/telegram/import', { method: 'POST', body: JSON.stringify({ chat_id: chatId, batch_id: batchId, limit: Number(limit) || 500, subject_keyword: keyword.trim() || null, caption_mode: 'custom', caption_fields: captionFields, display_fields: displayFields, create_channel_topics: createChannelTopics }) });
      setMessage(`Import complete: ${result.imported} media items, ${result.subjects} subjects, ${result.lectures} lectures and ${result.notes} PDFs. ${result.skipped} skipped.`);
      onImported();
    } catch (e) { setError(e instanceof Error ? e.message : 'Import failed.'); }
    finally { setLoading(false); }
  };

  const field = 'w-full rounded-xl border border-orange-900 bg-[var(--leo-input)] p-3 text-sm text-orange-50 outline-none focus:border-amber-500';

  return <section className="rounded-2xl border border-orange-950 bg-[var(--leo-panel)] p-4 space-y-5 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="font-cinzel text-xl font-bold">Telegram library importer</h2>
        <p className="mt-1 text-sm text-orange-100/55">Import your group posts into a selected LEO batch. Media stays in Telegram.</p>
      </div>
      <button onClick={() => void load()} disabled={loading} className="rounded-lg border border-orange-900 px-3 py-2 text-xs">{loading ? 'Working…' : 'Refresh groups'}</button>
    </div>

    <div className="rounded-xl border border-orange-900/60 bg-black/20 p-3 text-xs text-orange-100/65">
      Gateway: {API || 'Not configured'} · Telegram account: {connected === null ? 'Checking…' : connected ? 'Connected' : 'Not connected'} · Only groups accessible to the configured Telegram account appear.
    </div>

    {error && <p role="alert" className="rounded-lg border border-red-800 bg-red-950/30 p-3 text-sm text-red-300">{error}</p>}
    {message && <p className="rounded-lg border border-emerald-800 bg-emerald-950/30 p-3 text-sm text-emerald-300">{message}</p>}

    <div className="grid gap-3 md:grid-cols-2">
      <label className="text-xs text-amber-300">
        Search Telegram groups/channels
        <input className={`${field} mt-2`} value={chatSearch} onChange={e => setChatSearch(e.target.value)} placeholder="Search by name, username or ID" />
      </label>

      <label className="text-xs text-amber-300">
        Telegram group / channel
        <select className={`${field} mt-2`} value={chatId} onChange={e => setChatId(e.target.value)}>
          <option value="">Select group or channel</option>
          {filteredChats.map(c => <option key={c.id} value={c.id}>{c.title} ({c.id}){c.is_channel ? ' · Broadcast channel' : c.is_forum ? ' · Forum group' : ' · Group'}</option>)}
        </select>
        <span className="mt-1 block text-[11px] text-orange-100/45">{filteredChats.length} matching chats</span>
      </label>

      <label className="text-xs text-amber-300">
        Import into LEO batch
        <select className={`${field} mt-2`} value={batchId} onChange={e => setBatchId(e.target.value)}>
          <option value="">Select batch</option>
          {batches.map(b => <option key={b.id} value={b.id}>{b.title}</option>)}
        </select>
      </label>

      <label className="text-xs text-amber-300">
        Maximum recent messages
        <input className={`${field} mt-2`} type="number" min="1" max="2000" value={limit} onChange={e => setLimit(e.target.value)} />
      </label>

      <label className="text-xs text-amber-300">
        Optional subject filter
        <input className={`${field} mt-2`} placeholder="Leave blank to import all" value={keyword} onChange={e => setKeyword(e.target.value)} />
      </label>
    </div>

    {selectedChat?.is_channel && (
      <label className="flex items-start gap-3 rounded-xl border border-cyan-800/50 bg-cyan-950/15 p-3 text-sm text-[var(--leo-text)]">
        <input type="checkbox" className="mt-1" checked={createChannelTopics} onChange={e => setCreateChannelTopics(e.target.checked)} />
        <span>
          <strong className="block">Create a new website topic for each standalone channel text post</strong>
          <span className="mt-1 block text-xs opacity-70">
            When enabled, each standalone text post starts a new website topic and following media is placed under it. When disabled, standalone text posts are ignored and all channel videos/PDFs are placed in one topic named after the Telegram channel. This option applies only to channels, not groups.
          </span>
        </span>
      </label>
    )}

    <div className="space-y-3 rounded-xl border border-orange-900/60 bg-black/15 p-4">
      <div>
        <h3 className="text-sm font-bold text-amber-300">Caption fields to recognize</h3>
        <p className="mt-1 text-xs text-orange-100/55">Add the labels that may appear in Telegram captions. The importer reads their values dynamically for every message.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {captionFields.map((name, index) => (
          <span key={`${name}-${index}`} className="inline-flex items-center gap-2 rounded-lg border border-orange-900 bg-black/25 px-3 py-2 text-xs text-orange-100">
            {name}
            {!['Index', 'Title', 'Topic', 'Batch'].includes(name) && (
              <button
                type="button"
                aria-label={`Remove ${name}`}
                onClick={() => {
                  setCaptionFields(items => items.filter((_, i) => i !== index));
                  setDisplayFields(items => items.filter(item => item.toLowerCase() !== name.toLowerCase()));
                }}
                className="text-red-300"
              >×</button>
            )}
          </span>
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          className={`${field} flex-1`}
          value={newCaptionField}
          onChange={e => setNewCaptionField(e.target.value)}
          placeholder="New field name, e.g. Teacher"
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              const name = newCaptionField.trim().replace(/:$/, '');
              if (name && !captionFields.some(item => item.toLowerCase() === name.toLowerCase())) setCaptionFields(items => [...items, name]);
              setNewCaptionField('');
            }
          }}
        />
        <button
          type="button"
          onClick={() => {
            const name = newCaptionField.trim().replace(/:$/, '');
            if (name && !captionFields.some(item => item.toLowerCase() === name.toLowerCase())) setCaptionFields(items => [...items, name]);
            setNewCaptionField('');
          }}
          className="rounded-xl border border-amber-600 px-4 py-2 text-sm font-semibold text-amber-300"
        >+ Add field</button>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-bold text-amber-300">Fields visible to students</h3>
        <p className="mb-3 text-xs text-orange-100/55">Select the fields and their display order. Unselected fields will not appear in the website caption.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {captionFields.map(name => (
            <label key={name} className="flex items-center gap-2 rounded-lg border border-orange-900/60 px-3 py-2 text-sm text-orange-100">
              <input
                type="checkbox"
                checked={displayFields.some(item => item.toLowerCase() === name.toLowerCase())}
                onChange={e => setDisplayFields(items => e.target.checked ? [...items, name] : items.filter(item => item.toLowerCase() !== name.toLowerCase()))}
              />
              {name}
            </label>
          ))}
        </div>
      </div>

      <p className="text-xs text-orange-100/50">Example: if you select only Title and Teacher, the website will show only those two caption lines.</p>
    </div>

    <div className="rounded-xl border border-orange-900/50 p-3 text-xs leading-6 text-orange-100/60">
      Automatic organisation: short text-only posts are treated as subject headings; video files become lectures; PDFs become notes. Caption labels are configurable for each import. Review the imported catalogue before granting student access. Re-importing the same group may create duplicate entries, so import each range once.
    </div>

    <button disabled={loading || !chatId || !batchId} onClick={() => void runImport()} className="rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 py-3 text-sm font-bold text-[var(--leo-on-accent)]">
      {loading ? 'Importing…' : 'Import Telegram group'}
    </button>
  </section>;
}
