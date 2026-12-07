import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowUp, ArrowDown, RefreshCw, FolderPlus, Plus, Trash2, UserRound, BookOpen, ShieldCheck, UserRoundCheck, UserRoundX, Ban, Search, Palette } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth, type LeoProfile } from '../context/AuthContext';
import { navigate } from '../router';
import { TelegramImportPanel } from './TelegramImportPanel';
import { AdminPaymentPanel } from './AdminPaymentPanel';
import { AdminThemePanel } from './AdminThemePanel';
import { getLeoGateway } from '../lib/gateway';

type FolderRow = { id: string; name: string; slug: string; description: string; is_active: boolean; streaming_gateway_url?: string | null };
type BatchRow = { id: string; folder_id: string | null; title: string; code: string; faculty: string; category_name: string; total_lectures: number; total_notes: number; is_active: boolean };
type GrantRow = { id: number; student_id: string; batch_id: string };
type Tab = 'overview' | 'students' | 'catalogue' | 'telegram' | 'access' | 'suspended' | 'payments' | 'theme';
const friendlyError = (m: string) => m.includes('row-level security') ? 'Permission denied. Confirm this account has the admin role and rerun the LEO SQL setup.' : m;
const defaultChapters = '[]';
const defaultNotes = '[]';

export function AdminPage() {
  const { user, profile } = useAuth();
  const [tab, setTab] = useState<Tab>('overview');
  const [students, setStudents] = useState<LeoProfile[]>([]);
  const [folders, setFolders] = useState<FolderRow[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [grants, setGrants] = useState<GrantRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [folderName, setFolderName] = useState('');
  const [folderDescription, setFolderDescription] = useState('');
  const [folderGatewayDrafts, setFolderGatewayDrafts] = useState<Record<string, string>>({});
  const [showDeployedDetails, setShowDeployedDetails] = useState<Record<string, boolean>>({});
  const [batchFolder, setBatchFolder] = useState('');
  const [batchId, setBatchId] = useState('');
  const [batchTitle, setBatchTitle] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [batchFaculty, setBatchFaculty] = useState('');
  const [batchDescription, setBatchDescription] = useState('');
  const [batchImageUrl, setBatchImageUrl] = useState('');
  const [batchDeliveryType, setBatchDeliveryType] = useState<'Live' | 'Recorded'>('Recorded');
  const [batchAccessType, setBatchAccessType] = useState<'Paid' | 'Free'>('Paid');
  const [batchChapters, setBatchChapters] = useState(defaultChapters);
  const [batchNotes, setBatchNotes] = useState(defaultNotes);
  const [subjectDraft, setSubjectDraft] = useState('');
  const [lectureDraftTitle, setLectureDraftTitle] = useState('');
  const [lectureDraftDuration, setLectureDraftDuration] = useState('');
  const [lectureDraftUrl, setLectureDraftUrl] = useState('');
  const [noteDraftTitle, setNoteDraftTitle] = useState('');
  const [noteDraftUrl, setNoteDraftUrl] = useState('');
  const [editingBatchId, setEditingBatchId] = useState<string | null>(null);
  const [selectedStudent, setSelectedStudent] = useState('');
  const [selectedBatch, setSelectedBatch] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState('');
  const [selectedCatalogueBatchId, setSelectedCatalogueBatchId] = useState('');

  const loadData = useCallback(async () => {
    setBusy(true); setError('');
    const [s, f, b, g] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('course_folders').select('*').order('name'),
      supabase.from('batches').select('*').order('title'),
      supabase.from('student_batch_access').select('id,student_id,batch_id'),
    ]);
    setBusy(false);
    const e = s.error || f.error || b.error || g.error;
    if (e) { setError(friendlyError(e.message)); return; }
    setStudents((s.data || []) as LeoProfile[]); setFolders((f.data || []) as FolderRow[]);
    setBatches((b.data || []) as BatchRow[]); setGrants((g.data || []) as GrantRow[]);
  }, []);
  useEffect(() => { void loadData(); }, [loadData]);

  const logAction = async (action: string, targetUser?: string, targetBatch?: string, details: Record<string, unknown> = {}) => {
    if (user) await supabase.from('admin_audit_logs').insert({ admin_id: user.id, action, target_user_id: targetUser || null, target_batch_id: targetBatch || null, details });
  };
  const run = async (action: () => Promise<void>) => { setBusy(true); setError(''); setMessage(''); try { await action(); } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); } finally { setBusy(false); } };

  const createFolder = async () => {
    const name = folderName.trim(); if (!name) { setError('Enter a course folder name.'); return; }
    const slug = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Math.random().toString(36).slice(2, 6);
    await run(async () => {
      const { data: created, error: e } = await supabase.from('course_folders').insert({ name, slug, description: folderDescription.trim() }).select('id').single();
      if (e) throw new Error(friendlyError(e.message));
      if (created?.id) setSelectedFolderId(created.id);
      await logAction('course_folder_created', undefined, undefined, { name, slug });
      setFolderName(''); setFolderDescription(''); setMessage('Course folder created.'); await loadData();
    });
  };
  const saveFolderGateway = async (folder: FolderRow) => {
    const raw = folderGatewayDrafts[folder.id] ?? folder.streaming_gateway_url ?? '';
    const url = raw.trim().replace(/\/+$/, '');
    if (url && !/^https?:\/\//i.test(url)) { setError('Enter a valid Render URL beginning with https://'); return; }
    await run(async () => {
      const { error: updateError } = await supabase.from('course_folders').update({ streaming_gateway_url: url || null }).eq('id', folder.id);
      if (updateError) throw new Error(friendlyError(updateError.message));
      setMessage(url ? `Streaming gateway saved for ${folder.name}.` : `Default main Render gateway restored for ${folder.name}.`);
      await loadData();
    });
  };

  const addLectureDraft = () => {
    if (!subjectDraft.trim() || !lectureDraftTitle.trim() || !lectureDraftUrl.trim()) { setError('Enter a subject, lecture title and Telegram/imported media URL.'); return; }
    try {
      const chapters = JSON.parse(batchChapters) as any[];
      let chapter = chapters.find(c => String(c.name).toLowerCase() === subjectDraft.trim().toLowerCase());
      if (!chapter) { chapter = { name: subjectDraft.trim(), lectures: [] }; chapters.push(chapter); }
      chapter.lectures = Array.isArray(chapter.lectures) ? chapter.lectures : [];
      chapter.lectures.push({ id: `lecture-${Date.now()}`, title: lectureDraftTitle.trim(), duration: lectureDraftDuration.trim(), chapter: subjectDraft.trim(), videoUrl: lectureDraftUrl.trim() });
      setBatchChapters(JSON.stringify(chapters)); setLectureDraftTitle(''); setLectureDraftDuration(''); setLectureDraftUrl(''); setMessage('Lecture added to the visual course builder.');
    } catch { setError('Could not update the draft catalogue.'); }
  };
  const addNoteDraft = () => {
    if (!noteDraftTitle.trim() || !noteDraftUrl.trim()) { setError('Enter a document title and URL.'); return; }
    try {
      const notes = JSON.parse(batchNotes) as any[];
      const url = noteDraftUrl.trim();
      const isHtml = /\\.(html?)(?:[?#]|$)/i.test(url);
      notes.push({
        id: `note-${Date.now()}`,
        title: noteDraftTitle.trim(),
        pages: 0,
        fileSize: '',
        badge: isHtml ? 'HTML QUIZ' : 'PDF NOTES',
        downloadUrl: url,
        fileType: isHtml ? 'html' : 'pdf',
        mimeType: isHtml ? 'text/html' : 'application/pdf',
        fileName: isHtml ? 'document.html' : 'document.pdf',
      });
      setBatchNotes(JSON.stringify(notes));
      setNoteDraftTitle('');
      setNoteDraftUrl('');
      setMessage(isHtml ? 'HTML document added to the course draft.' : 'PDF added to the course draft.');
    }
    catch { setError('Could not update the notes draft.'); }
  };

  const createBatch = async () => {
    if (!batchFolder || !batchTitle.trim() || !batchCode.trim()) { setError('Choose a course folder and enter the batch title and code.'); return; }
    let chapters: any[]; let notes: any[];
    try { chapters = JSON.parse(batchChapters); notes = JSON.parse(batchNotes); if (!Array.isArray(chapters) || !Array.isArray(notes)) throw new Error('Chapters and notes must be JSON arrays.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Invalid JSON.'); return; }
    const id = (batchId.trim() || batchCode.trim()).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const parent = folders.find(f => f.id === batchFolder); if (!parent) { setError('Choose a valid folder.'); return; }
    const totalLectures = chapters.reduce((n, ch) => n + (Array.isArray(ch?.lectures) ? ch.lectures.length : 0), 0);
    await run(async () => {
      const payload = { id, folder_id: parent.id, code: batchCode.trim(), title: batchTitle.trim(), faculty: batchFaculty.trim() || parent.name, category: parent.slug, category_name: parent.name, description: batchDescription.trim(), image_url: batchImageUrl.trim() || null, delivery_type: batchDeliveryType, access_type: batchAccessType, tag: batchCode.trim(), total_lectures: totalLectures, total_notes: notes.length, chapters, notes };
      const result = editingBatchId
        ? await supabase.from('batches').update(payload).eq('id', editingBatchId)
        : await supabase.from('batches').insert({ ...payload, is_active: true });
      if (result.error) throw new Error(friendlyError(result.error.message));
      await logAction(editingBatchId ? 'batch_updated' : 'batch_created', undefined, id, { title: batchTitle.trim(), folder: parent.name });
      setSelectedCatalogueBatchId(id); setEditingBatchId(null); setBatchId(''); setBatchTitle(''); setBatchCode(''); setBatchFaculty(''); setBatchDescription(''); setBatchImageUrl(''); setBatchDeliveryType('Recorded'); setBatchAccessType('Paid'); setBatchChapters(defaultChapters); setBatchNotes(defaultNotes); setMessage(editingBatchId ? 'Batch updated.' : 'Batch created with chapters, lectures and notes.'); await loadData();
    });
  };
  const editBatch = async (b: any) => {
    const { data, error: e } = await supabase.from('batches').select('*').eq('id', b.id).single();
    if (e || !data) { setError(friendlyError(e?.message || 'Could not load this batch.')); return; }
    setSelectedFolderId(data.folder_id || ''); setSelectedCatalogueBatchId(data.id); setEditingBatchId(data.id); setBatchFolder(data.folder_id || ''); setBatchId(data.id); setBatchTitle(data.title || ''); setBatchCode(data.code || ''); setBatchFaculty(data.faculty || ''); setBatchDescription(data.description || ''); setBatchImageUrl(data.image_url || ''); setBatchDeliveryType(data.delivery_type === 'Live' ? 'Live' : 'Recorded'); setBatchAccessType(data.access_type === 'Free' ? 'Free' : 'Paid');
    setBatchChapters(JSON.stringify(data.chapters || [], null, 2)); setBatchNotes(JSON.stringify(data.notes || [], null, 2));
    setMessage(`Editing ${data.title}. Update the form and save changes.`);
    document.getElementById('batch-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const cloneBatch = async (b: BatchRow) => {
    const title = window.prompt('Name for the copied batch:', `${b.title} (Copy)`);
    if (!title?.trim()) return;
    const folder = window.prompt('Destination course folder name (leave blank to keep current):', folders.find(f => f.id === b.folder_id)?.name || '');
    const destination = folder?.trim() ? folders.find(f => f.name.toLowerCase() === folder.trim().toLowerCase()) : folders.find(f => f.id === b.folder_id);
    if (!destination) { setError('Destination folder not found. Create it first or enter its exact name.'); return; }
    const id = `${b.id}-copy-${Date.now().toString(36)}`;
    await run(async () => {
      const { data: original, error: readError } = await supabase.from('batches').select('*').eq('id', b.id).single();
      if (readError || !original) throw new Error(friendlyError(readError?.message || 'Could not read source batch.'));
      const payload = { ...original, id, title: title.trim(), code: `${original.code}-COPY`, folder_id: destination.id, is_active: false, created_at: undefined, synced_at: new Date().toISOString() };
      const { error: insertError } = await supabase.from('batches').insert(payload);
      if (insertError) throw new Error(friendlyError(insertError.message));
      await logAction('batch_cloned', undefined, id, { source_batch_id: b.id, title: title.trim() });
      setMessage(`Copied ${b.title}. The new batch is inactive until you activate it.`); await loadData();
    });
  };

  const deleteBatch = async (b: BatchRow) => {
    if (!window.confirm(`Permanently delete “${b.title}”? Student access grants will also be removed.`)) return;
    await run(async () => { const { error: e } = await supabase.from('batches').delete().eq('id', b.id); if (e) throw new Error(friendlyError(e.message)); await logAction('batch_deleted', undefined, undefined, { id: b.id, title: b.title }); setMessage(`${b.title} deleted.`); await loadData(); });
  };
  const deleteAllBatches = async () => {
    if (window.prompt('This permanently deletes ALL batches and their student access grants. Type DELETE ALL to confirm.') !== 'DELETE ALL') return;
    await run(async () => { const { error: e } = await supabase.from('batches').delete().not('id', 'is', null); if (e) throw new Error(friendlyError(e.message)); await logAction('all_batches_deleted', undefined, undefined, { count: batches.length }); setMessage('All existing batches deleted. Course folders were kept.'); await loadData(); });
  };
  const deleteFolder = async (f: FolderRow) => {
    if (!window.confirm(`Delete “${f.name}” and every batch inside it?`)) return;
    await run(async () => { const { error: e } = await supabase.from('course_folders').delete().eq('id', f.id); if (e) throw new Error(friendlyError(e.message)); await logAction('course_folder_deleted', undefined, undefined, { name: f.name }); setMessage(`${f.name} deleted.`); await loadData(); });
  };
  const toggleStudent = async (s: LeoProfile) => {
    if (s.id === user?.id) { setError('Use a separate admin account to change your own status.'); return; }
    await run(async () => { const next = !s.is_active; const { error: e } = await supabase.from('profiles').update({ is_active: next }).eq('id', s.id); if (e) throw new Error(friendlyError(e.message)); await logAction(next ? 'student_reactivated' : 'student_suspended', s.id, undefined, { email: s.email }); setMessage(`${s.full_name || s.email} ${next ? 'reactivated' : 'suspended'}.`); await loadData(); });
  };
  const deleteStudent = async (s: LeoProfile) => {
    if (s.id === user?.id) { setError('You cannot delete the account you are currently using.'); return; }
    const confirmation = window.prompt(`Permanently delete ${s.email} and all account access? This cannot be undone. Type DELETE to confirm.`);
    if (confirmation !== 'DELETE') return;
    await run(async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const api = getLeoGateway();
      if (!token || !api) throw new Error('Session or LEO backend URL is missing.');
      const response = await fetch(`${api}/admin/users/${encodeURIComponent(s.id)}`, {
        method: 'DELETE', headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.detail || 'Could not delete this user.');
      await logAction('student_deleted', s.id, undefined, { email: s.email });
      setMessage(`${s.email} was permanently deleted.`);
      await loadData();
    });
  };

  const toggleBatch = async (b: BatchRow) => {
    await run(async () => { const { error: e } = await supabase.from('batches').update({ is_active: !b.is_active }).eq('id', b.id); if (e) throw new Error(friendlyError(e.message)); await logAction(b.is_active ? 'batch_deactivated' : 'batch_activated', undefined, b.id); setMessage(`${b.title} updated.`); await loadData(); });
  };
  const grantAccess = async () => {
    if (!selectedStudent || !selectedBatch) { setError('Select a student and batch.'); return; }
    await run(async () => { const { error: e } = await supabase.from('student_batch_access').upsert({ student_id: selectedStudent, batch_id: selectedBatch, granted_by: user?.id }, { onConflict: 'student_id,batch_id', ignoreDuplicates: true }); if (e) throw new Error(friendlyError(e.message)); await logAction('batch_access_granted', selectedStudent, selectedBatch); setMessage('Batch access granted.'); await loadData(); });
  };
  const revokeAccess = async (g: GrantRow) => {
    await run(async () => { const { error: e } = await supabase.from('student_batch_access').delete().eq('id', g.id); if (e) throw new Error(friendlyError(e.message)); await logAction('batch_access_revoked', g.student_id, g.batch_id); setMessage('Batch access revoked.'); await loadData(); });
  };

  const updateDraft = (kind: 'chapters' | 'notes', updater: (items: any[]) => any[]) => {
    try {
      const current = JSON.parse(kind === 'chapters' ? batchChapters : batchNotes);
      const next = updater(Array.isArray(current) ? current : []);
      if (kind === 'chapters') setBatchChapters(JSON.stringify(next)); else setBatchNotes(JSON.stringify(next));
    } catch { setError('Draft data is invalid.'); }
  };
  // Existing batches are updated immediately in Supabase. New, unsaved batches
  // remain local drafts until the admin creates the batch.
  const persistContentChange = async (
    kind: 'chapters' | 'notes',
    updater: (items: any[]) => any[],
    action: string,
    description: string,
  ) => {
    if (!editingBatchId) {
      updateDraft(kind, updater);
      setMessage(`${description} removed from the draft. Save the batch to apply it.`);
      return;
    }
    await run(async () => {
      const { data, error: readError } = await supabase
        .from('batches').select('chapters,notes').eq('id', editingBatchId).single();
      if (readError || !data) throw new Error(friendlyError(readError?.message || 'Could not load batch content.'));
      const current = kind === 'chapters' ? (data.chapters || []) : (data.notes || []);
      const next = updater(Array.isArray(current) ? current : []);
      const chapters = kind === 'chapters' ? next : (data.chapters || []);
      const notes = kind === 'notes' ? next : (data.notes || []);
      const totalLectures = (chapters || []).reduce((n: number, ch: any) => n + (Array.isArray(ch?.lectures) ? ch.lectures.length : 0), 0);
      const { error: saveError } = await supabase.from('batches').update({
        [kind]: next,
        total_lectures: totalLectures,
        total_notes: (notes || []).length,
      }).eq('id', editingBatchId);
      if (saveError) throw new Error(friendlyError(saveError.message));
      if (kind === 'chapters') setBatchChapters(JSON.stringify(next, null, 2));
      else setBatchNotes(JSON.stringify(next, null, 2));
      await logAction(action, undefined, editingBatchId, { description });
      setMessage(`${description} deleted successfully.`);
      await loadData();
    });
  };

  const moveItem = <T,>(items: T[], from: number, to: number): T[] => {
    if (to < 0 || to >= items.length || from < 0 || from >= items.length) return items;
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
  };

  const moveSubject = (index: number, direction: -1 | 1) => {
    void persistContentChange(
      'chapters',
      items => moveItem(items, index, index + direction),
      'subject_reordered',
      'Subject order updated',
    );
  };

  const moveLecture = (chapterIndex: number, lectureIndex: number, direction: -1 | 1) => {
    void persistContentChange(
      'chapters',
      items => items.map((chapter, index) =>
        index === chapterIndex
          ? { ...chapter, lectures: moveItem(chapter.lectures || [], lectureIndex, lectureIndex + direction) }
          : chapter
      ),
      'lecture_reordered',
      'Lecture order updated',
    );
  };

  const removeSubject = (index: number) => {
    let name = 'Subject';
    try { name = JSON.parse(batchChapters)[index]?.name || name; } catch { /* keep fallback */ }
    if (!window.confirm(`Delete subject “${name}” and all lectures inside it? This cannot be undone.`)) return;
    void persistContentChange('chapters', items => items.filter((_, i) => i !== index), 'subject_deleted', name);
  };
  const removeLecture = (chapterIndex: number, lectureIndex: number) => {
    let title = 'Lecture';
    try { title = JSON.parse(batchChapters)[chapterIndex]?.lectures?.[lectureIndex]?.title || title; } catch { /* keep fallback */ }
    if (!window.confirm(`Delete lecture “${title}”? This cannot be undone.`)) return;
    void persistContentChange('chapters', items => items.map((c, i) => i === chapterIndex ? { ...c, lectures: (c.lectures || []).filter((_: any, j: number) => j !== lectureIndex) } : c), 'lecture_deleted', title);
  };
  const removePdf = (index: number) => {
    let title = 'PDF';
    try { title = JSON.parse(batchNotes)[index]?.title || title; } catch { /* keep fallback */ }
    if (!window.confirm(`Delete PDF “${title}”? This cannot be undone.`)) return;
    void persistContentChange('notes', items => items.filter((_, i) => i !== index), 'pdf_deleted', title);
  };

  if (profile?.role !== 'admin') return <div className="min-h-screen bg-[var(--leo-bg)] p-8 text-center text-orange-100">You do not have permission to view this page. <button onClick={() => navigate('/')} className="ml-2 underline">Return home</button></div>;
  const activeStudents = students.filter(s => s.role === 'student' && s.is_active).length;
  const suspended = students.filter(s => s.role === 'student' && !s.is_active);
  const filteredStudents = students.filter(s => s.role === 'student' && `${s.full_name} ${s.email}`.toLowerCase().includes(query.toLowerCase()));
  const tabs: { id: Tab; label: string; icon: any }[] = [
    { id: 'overview', label: 'Overview', icon: ShieldCheck }, { id: 'students', label: 'Students', icon: UserRound },
    { id: 'catalogue', label: 'Course Catalogue', icon: FolderPlus },
    { id: 'telegram', label: 'Telegram Import', icon: BookOpen }, { id: 'access', label: 'Batch access', icon: UserRoundCheck }, { id: 'payments', label: 'Plans & Requests', icon: ShieldCheck }, { id: 'theme', label: 'Event Theme', icon: Palette }, { id: 'suspended', label: 'Suspended', icon: UserRoundX },
  ];
  const panel = 'rounded-2xl border border-orange-950 bg-[var(--leo-panel)] p-4 sm:p-6';
  const field = 'w-full rounded-xl border border-orange-900 bg-[var(--leo-input)] p-3 text-sm text-orange-50 outline-none focus:border-amber-500';

  return <main className="min-h-screen bg-[var(--leo-input)] px-4 py-7 text-orange-50 sm:px-6"><div className="mx-auto max-w-7xl space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><button onClick={() => navigate('/')} className="mb-3 flex items-center gap-2 text-xs text-amber-300"><ArrowLeft size={15}/> Back to LEO</button><p className="font-mono text-[10px] tracking-[.3em] text-amber-400">LEO CONTROL CENTER</p><h1 className="font-cinzel text-3xl font-black">Admin Panel</h1><p className="mt-1 text-sm text-orange-100/50">Manage students, course folders, batches, lectures and access.</p></div><button disabled={busy} onClick={() => void loadData()} className="flex items-center gap-2 rounded-xl border border-orange-900 px-4 py-2 text-sm"><RefreshCw size={15} className={busy ? 'animate-spin' : ''}/> Refresh</button></header>
    <nav className="flex gap-2 overflow-x-auto pb-1">{tabs.map(t => { const I = t.icon; return <button key={t.id} onClick={() => { setTab(t.id); setMessage(''); setError(''); }} className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${tab === t.id ? 'border-amber-500/60 bg-orange-500/15 text-amber-300' : 'border-orange-950 bg-[var(--leo-panel)] text-orange-100/60'}`}><I size={15}/>{t.label}</button>; })}</nav>
    {message && <p className="rounded-xl border border-emerald-800 bg-emerald-950/40 p-3 text-sm text-emerald-300">{message}</p>}{error && <p role="alert" className="rounded-xl border border-red-800 bg-red-950/40 p-3 text-sm text-red-300">{error}</p>}
    {tab === 'overview' && <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[['Students', students.filter(s => s.role === 'student').length, UserRound], ['Active', activeStudents, UserRoundCheck], ['Suspended', suspended.length, Ban], ['Batches', batches.length, BookOpen], ['Course folders', folders.length, FolderPlus]].map(([label, value, Icon]: any) => <div key={label} className={panel}><Icon className="mb-3 text-amber-400" size={22}/><p className="font-cinzel text-3xl font-bold">{value}</p><p className="mt-1 text-xs text-orange-100/50">{label}</p></div>)}<div className={`${panel} sm:col-span-2 lg:col-span-4`}><h2 className="font-cinzel text-lg font-bold">Build your course catalogue</h2><p className="mt-1 text-sm text-orange-100/50">Create folders first, then add batches with chapters, video links and PDF notes. Everything is saved in Supabase.</p><div className="mt-4 flex flex-wrap gap-2"><button onClick={() => setTab('catalogue')} className="rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-[var(--leo-on-accent)]">Create course folder</button><button onClick={() => setTab('catalogue')} className="rounded-xl border border-amber-700 px-4 py-2.5 text-sm text-amber-300">Manage batches</button></div></div></section>}
    {tab === 'catalogue' && <section className={`${panel} space-y-5`}>
      <div><h2 className="font-cinzel text-xl font-bold">Course Catalogue</h2><p className="mt-1 text-sm text-orange-100/50">One workspace. Select a course folder, then a batch, then manage its subjects, lectures and PDFs.</p></div>
      <div className="grid gap-3 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="space-y-3 rounded-xl border border-orange-900/60 p-4">
          <h3 className="font-semibold text-amber-300">1. Course folders</h3>
          <input value={folderName} onChange={e => setFolderName(e.target.value)} placeholder="New course folder name" className={field}/>
          <input value={folderDescription} onChange={e => setFolderDescription(e.target.value)} placeholder="Description (optional)" className={field}/>
          <button disabled={busy} onClick={() => void createFolder()} className="rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-[var(--leo-on-accent)]"><Plus size={14} className="inline"/> Create folder</button>
          <div className="space-y-3 pt-2">{folders.map(f => <div key={f.id} className={`rounded-lg border p-3 ${selectedFolderId === f.id ? 'border-amber-500 bg-amber-500/10' : 'border-orange-950'}`}>
            <div className="flex items-center gap-2"><button onClick={() => { setSelectedFolderId(f.id); setSelectedCatalogueBatchId(''); setEditingBatchId(null); }} className="min-w-0 flex-1 text-left"><p className="truncate text-sm font-semibold">{f.name}</p><p className="text-[11px] text-orange-100/45">{batches.filter(b => b.folder_id === f.id).length} batches</p></button><button title="Delete folder" onClick={() => void deleteFolder(f)} className="rounded p-2 text-red-300 hover:bg-red-950/40"><Trash2 size={14}/></button></div>
            <div className="mt-2">
              <button
                type="button"
                aria-expanded={!!showDeployedDetails[f.id]}
                onClick={() => setShowDeployedDetails(v => ({ ...v, [f.id]: !v[f.id] }))}
                className="flex w-full items-center justify-between rounded-lg border border-sky-800/60 bg-sky-950/20 px-3 py-2 text-left text-[11px] font-semibold text-sky-300 transition hover:bg-sky-900/30"
              >
                <span>Show deployed details</span>
                <span aria-hidden="true">{showDeployedDetails[f.id] ? '−' : '+'}</span>
              </button>
              {showDeployedDetails[f.id] && <div className="mt-2 rounded-lg border border-orange-900/60 bg-black/20 p-3">
                <div className="rounded-md bg-black/20 p-2"><p className="text-[10px] uppercase tracking-wider text-orange-100/45">course_folders.id</p><div className="flex items-center gap-2"><code className="min-w-0 flex-1 break-all text-[11px] text-amber-200">{f.id}</code><button type="button" onClick={() => { void navigator.clipboard?.writeText(f.id); setMessage('Course folder ID copied.'); }} className="shrink-0 rounded border border-orange-900 px-2 py-1 text-[10px]">Copy ID</button></div></div>
                <label className="mt-2 block text-[11px] text-orange-100/65">Course-specific Render URL (optional)<input value={folderGatewayDrafts[f.id] ?? f.streaming_gateway_url ?? ''} onChange={e => setFolderGatewayDrafts(v => ({ ...v, [f.id]: e.target.value }))} placeholder="https://your-course-service.onrender.com" className={field + ' mt-1 text-xs'}/></label>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><span className="text-[10px] text-orange-100/50">{f.streaming_gateway_url ? 'Course-specific service configured' : 'No URL set · Uses main Render service'}</span><button type="button" disabled={busy} onClick={() => void saveFolderGateway(f)} className="rounded-lg border border-amber-800 px-3 py-1.5 text-[10px] font-semibold text-amber-300">Save gateway</button></div>
              </div>}
            </div>
          </div>)}</div>
        </div>
        <div className="space-y-3 rounded-xl border border-orange-900/60 p-4">
          <h3 className="font-semibold text-amber-300">2. Batches</h3>
          {!selectedFolderId ? <p className="text-sm text-orange-100/45">Select a course folder to view its batches.</p> : <>
            <p className="text-xs text-orange-100/55">Selected: {folders.find(f => f.id === selectedFolderId)?.name}</p>
            <div className="space-y-2">{batches.filter(b => b.folder_id === selectedFolderId).map(b => <div key={b.id} className={`flex flex-wrap items-center gap-2 rounded-lg border p-2 ${selectedCatalogueBatchId === b.id ? 'border-amber-500 bg-amber-500/10' : 'border-orange-950'}`}>
              <button onClick={() => { setSelectedCatalogueBatchId(b.id); void editBatch(b); }} className="min-w-0 flex-1 text-left"><p className="truncate text-sm font-semibold">{b.title}</p><p className="text-[11px] text-orange-100/45">{b.total_lectures} lectures · {b.total_notes} PDFs</p></button>
              <button onClick={() => void toggleBatch(b)} className="rounded border border-amber-900 px-2 py-1 text-[10px] text-amber-300">{b.is_active ? 'Active' : 'Inactive'}</button>
              <button onClick={() => void deleteBatch(b)} className="rounded p-2 text-red-300"><Trash2 size={14}/></button>
            </div>)}</div>
            <button onClick={() => { setEditingBatchId(null); setSelectedCatalogueBatchId(''); setBatchFolder(selectedFolderId); setBatchId(''); setBatchTitle(''); setBatchCode(''); setBatchFaculty(''); setBatchDescription(''); setBatchImageUrl(''); setBatchDeliveryType('Recorded'); setBatchAccessType('Paid'); setBatchChapters('[]'); setBatchNotes('[]'); }} className="rounded-lg border border-amber-800 px-3 py-2 text-xs text-amber-300"><Plus size={13} className="inline"/> Add batch to this folder</button>
          </>}
        </div>
      </div>
      {selectedFolderId && (!selectedCatalogueBatchId || editingBatchId) && <div id="batch-editor" className="space-y-4 rounded-xl border border-orange-900/60 p-4">
        <h3 className="font-semibold text-amber-300">3. {editingBatchId ? 'Edit selected batch' : 'Create batch'}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <input value={batchTitle} onChange={e => setBatchTitle(e.target.value)} placeholder="Batch title" className={field}/>
          <input value={batchCode} onChange={e => setBatchCode(e.target.value)} placeholder="Batch code" className={field}/>
          <input value={batchId} onChange={e => setBatchId(e.target.value)} placeholder="Batch ID (optional)" className={field}/>
          <input value={batchFaculty} onChange={e => setBatchFaculty(e.target.value)} placeholder="Faculty / teacher (optional)" className={field}/>
          <textarea value={batchDescription} onChange={e => setBatchDescription(e.target.value)} placeholder="Batch description" rows={2} className={field}/>
          <input value={batchImageUrl} onChange={e => setBatchImageUrl(e.target.value)} placeholder="Batch background image URL (optional)" className={field}/>
          <p className="text-[11px] text-orange-100/40">Paste a public image URL. The image appears softly behind the batch card.</p>
          <label className="text-xs text-amber-300">Batch format<select value={batchDeliveryType} onChange={e => setBatchDeliveryType(e.target.value as 'Live' | 'Recorded')} className={field + ' mt-2'}><option value="Live">Live</option><option value="Recorded">Recorded</option></select></label>
          <label className="text-xs text-amber-300">Access type<select value={batchAccessType} onChange={e => setBatchAccessType(e.target.value as 'Paid' | 'Free')} className={field + ' mt-2'}><option value="Paid">Paid</option><option value="Free">Free</option></select></label>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-orange-900/50 p-3">
            <h4 className="font-semibold text-amber-300">Subjects and lectures</h4>
            <input value={subjectDraft} onChange={e => setSubjectDraft(e.target.value)} placeholder="Subject / topic name" className={field}/>
            <input value={lectureDraftTitle} onChange={e => setLectureDraftTitle(e.target.value)} placeholder="Lecture title" className={field}/>
            <div className="grid grid-cols-2 gap-2"><input value={lectureDraftDuration} onChange={e => setLectureDraftDuration(e.target.value)} placeholder="Duration (e.g. 01:12:06)" className={field}/><input value={lectureDraftUrl} onChange={e => setLectureDraftUrl(e.target.value)} placeholder="Video URL" className={field}/></div>
            <button onClick={addLectureDraft} className="rounded-lg border border-amber-800 px-3 py-2 text-xs text-amber-300">+ Add lecture</button>
            <div className="max-h-64 space-y-2 overflow-y-auto">{(() => { try { return JSON.parse(batchChapters).map((ch: any, ci: number) => <div key={ch.name + ci} className="rounded-lg border border-orange-950 p-2"><div className="flex items-center justify-between gap-2"><p className="min-w-0 truncate text-sm font-semibold">{ch.name}</p><div className="flex shrink-0 items-center gap-2"><button title="Move subject up" disabled={busy || ci === 0} onClick={() => moveSubject(ci, -1)} className="text-amber-300 disabled:opacity-25"><ArrowUp size={14}/></button><button title="Move subject down" disabled={busy || ci === JSON.parse(batchChapters).length - 1} onClick={() => moveSubject(ci, 1)} className="text-amber-300 disabled:opacity-25"><ArrowDown size={14}/></button><button disabled={busy} onClick={() => removeSubject(ci)} className="text-xs text-red-300 disabled:opacity-40">Delete subject</button></div></div>{(ch.lectures || []).map((lec: any, li: number) => <div key={lec.id || li} className="flex items-center justify-between gap-2 py-1 pl-3 text-xs text-orange-100/65"><span className="truncate">{lec.title}</span><div className="flex shrink-0 items-center gap-2"><button title="Move lecture up" disabled={busy || li === 0} onClick={() => moveLecture(ci, li, -1)} className="text-amber-300 disabled:opacity-25"><ArrowUp size={13}/></button><button title="Move lecture down" disabled={busy || li === ch.lectures.length - 1} onClick={() => moveLecture(ci, li, 1)} className="text-amber-300 disabled:opacity-25"><ArrowDown size={13}/></button><button disabled={busy} onClick={() => removeLecture(ci, li)} className="text-red-300 disabled:opacity-40">Delete</button></div></div>)}</div>); } catch { return <p className="text-xs text-red-300">Invalid draft</p>; } })()}</div>
          </div>
          <div className="space-y-3 rounded-xl border border-orange-900/50 p-3">
            <h4 className="font-semibold text-amber-300">PDFs / notes</h4>
            <input value={noteDraftTitle} onChange={e => setNoteDraftTitle(e.target.value)} placeholder="PDF title" className={field}/>
            <input value={noteDraftUrl} onChange={e => setNoteDraftUrl(e.target.value)} placeholder="PDF URL" className={field}/>
            <button onClick={addNoteDraft} className="rounded-lg border border-amber-800 px-3 py-2 text-xs text-amber-300">+ Add PDF</button>
            <div className="space-y-2">{(() => { try { return JSON.parse(batchNotes).map((note: any, ni: number) => <div key={note.id || ni} className="flex items-center justify-between gap-2 rounded-lg border border-orange-950 p-2 text-xs"><span className="truncate">{note.title}</span><button disabled={busy} onClick={() => removePdf(ni)} className="shrink-0 text-red-300 disabled:opacity-40">Delete document</button></div>); } catch { return null; } })()}</div>
          </div>
        </div>
        <p className="text-[11px] text-orange-100/40">Empty drafts stay empty. No sample subject, chapter or PDF is inserted automatically.</p>
        <button disabled={busy} onClick={() => void createBatch()} className="rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-3 text-sm font-bold text-[var(--leo-on-accent)]">{editingBatchId ? 'Save batch and content' : 'Create batch'}</button>
        {editingBatchId && <button onClick={() => { setEditingBatchId(null); setSelectedCatalogueBatchId(''); setBatchChapters('[]'); setBatchNotes('[]'); }} className="ml-2 rounded-xl border border-orange-900 px-4 py-3 text-sm">Close editor</button>}
      </div>}
    </section>}
    {tab === 'telegram' && <TelegramImportPanel batches={batches.map(b => ({ id: b.id, title: b.title, folderId: b.folder_id, gatewayUrl: folders.find(f => f.id === b.folder_id)?.streaming_gateway_url || null }))} onImported={() => void loadData()} />}
    {tab === 'payments' && <AdminPaymentPanel batches={batches} />}
    {tab === 'theme' && <AdminThemePanel logAction={logAction} />}
    {tab === 'students' && <section className={panel}><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="font-cinzel text-xl font-bold">Registered students</h2><div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-orange-100/40" size={15}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name or email" className="rounded-xl border border-orange-900 bg-[var(--leo-input)] py-2 pl-9 pr-3 text-sm"/></div></div><div className="space-y-2">{filteredStudents.map(s => <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-950 p-3"><div><p className="font-semibold">{s.full_name || 'Unnamed student'}</p><p className="text-xs text-orange-100/50">{s.email} · {s.is_active ? 'Active' : 'Suspended'} · {grants.filter(g => g.student_id === s.id).length} grants</p></div><div className="flex gap-2"><button disabled={busy || s.id === user?.id} onClick={() => void toggleStudent(s)} className="rounded-lg border border-orange-900 px-3 py-2 text-xs">{s.is_active ? 'Suspend' : 'Reactivate'}</button><button disabled={busy || s.id === user?.id} onClick={() => void deleteStudent(s)} className="flex items-center gap-1 rounded-lg border border-red-900 px-3 py-2 text-xs text-red-300 hover:bg-red-950/40"><Trash2 size={13}/> Delete user</button></div></div>)}</div></section>}
    {tab === 'suspended' && <section className={panel}><h2 className="mb-4 font-cinzel text-xl font-bold">Suspended accounts</h2>{suspended.map(s => <div key={s.id} className="mb-2 flex items-center justify-between rounded-xl border border-orange-950 p-3"><div><p>{s.full_name || s.email}</p><p className="text-xs text-orange-100/50">{s.email}</p></div><button disabled={busy} onClick={() => void toggleStudent(s)} className="rounded-lg border border-emerald-900 px-3 py-2 text-xs text-emerald-300">Reactivate</button></div>)}</section>}
    {tab === 'access' && <section className={panel}><h2 className="font-cinzel text-xl font-bold">Assign batch access</h2><p className="mb-4 mt-1 text-sm text-orange-100/50">New students receive no batch access until an admin assigns it.</p><div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"><select value={selectedStudent} onChange={e => setSelectedStudent(e.target.value)} className={field}><option value="">Choose student</option>{students.filter(s => s.role === 'student' && s.is_active).map(s => <option key={s.id} value={s.id}>{s.full_name || s.email} — {s.email}</option>)}</select><select value={selectedBatch} onChange={e => setSelectedBatch(e.target.value)} className={field}><option value="">Choose batch</option>{batches.filter(b => b.is_active).map(b => <option key={b.id} value={b.id}>{b.title}</option>)}</select><button disabled={busy} onClick={() => void grantAccess()} className="rounded-xl bg-amber-400 px-4 py-3 text-sm font-bold text-[var(--leo-on-accent)]">Grant access</button></div><h3 className="mb-3 mt-7 font-semibold">Current permissions</h3><div className="space-y-2">{grants.map(g => { const st = students.find(s => s.id === g.student_id); const ba = batches.find(b => b.id === g.batch_id); return <div key={g.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-950 p-3"><div><p className="text-sm font-semibold">{st?.full_name || st?.email || 'Unknown student'}</p><p className="text-xs text-orange-100/50">{ba?.title || g.batch_id} · {st?.email || ''}</p></div><button disabled={busy} onClick={() => void revokeAccess(g)} className="rounded-lg border border-red-900 px-3 py-2 text-xs text-red-300">Revoke</button></div>; })}</div></section>}
    <footer className="text-center text-[10px] tracking-wider text-orange-100/30">LEO ADMIN · Admin-only catalogue management</footer>
  </div></main>;
}
