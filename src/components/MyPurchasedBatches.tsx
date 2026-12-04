import { useMemo } from 'react';
import { CalendarDays, CheckCircle2, Clock3, PackageCheck, X } from 'lucide-react';
import type { CourseFolder } from '../types';

type AccessRow = {
  batch_id: string;
  expires_at: string | null;
  granted_at: string | null;
};

function formatDate(value: string | null) {
  if (!value) return 'No expiry date';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not available';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

function validity(expiresAt: string | null, now: number) {
  if (!expiresAt) return 'Lifetime access';
  const remaining = new Date(expiresAt).getTime() - now;
  if (remaining <= 0) return 'Expired';
  const days = Math.ceil(remaining / 86400000);
  if (days === 1) return '1 day left';
  return `${days} days left`;
}

export function MyPurchasedBatches({
  rows,
  courses,
  onClose,
}: {
  rows: AccessRow[];
  courses: CourseFolder[];
  onClose: () => void;
}) {
  const now = Date.now();
  const courseById = useMemo(() => new Map(courses.map(course => [course.id, course])), [courses]);
  const sortedRows = [...rows].sort((a, b) => {
    const aTime = a.expires_at ? new Date(a.expires_at).getTime() : Number.MAX_SAFE_INTEGER;
    const bTime = b.expires_at ? new Date(b.expires_at).getTime() : Number.MAX_SAFE_INTEGER;
    return aTime - bTime;
  });

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="purchased-batches-title" className="max-h-[88vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--leo-accent)]/35 bg-[var(--leo-panel)] shadow-2xl">
        <header className="flex items-center justify-between border-b border-[var(--leo-accent)]/20 p-5">
          <div>
            <p className="font-mono text-[10px] tracking-[.25em] text-[var(--leo-accent)]">LEO STUDENT ACCOUNT</p>
            <h2 id="purchased-batches-title" className="mt-1 flex items-center gap-2 text-xl font-bold text-[var(--leo-text)]"><PackageCheck size={21}/> My Purchased Batches</h2>
            <p className="mt-1 text-xs text-[var(--leo-accent-soft)]">Your approved batch access and expiry details</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-[var(--leo-accent-soft)] hover:bg-[var(--leo-surface)]"><X size={20}/></button>
        </header>

        <div className="max-h-[70vh] space-y-3 overflow-y-auto p-5">
          {sortedRows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--leo-accent)]/30 px-5 py-10 text-center">
              <PackageCheck className="mx-auto mb-3 text-[var(--leo-accent-soft)]" size={32}/>
              <p className="font-semibold text-[var(--leo-text)]">No purchased batches yet</p>
              <p className="mt-1 text-xs text-[var(--leo-accent-soft)]">Batches will appear here after an administrator approves your request.</p>
            </div>
          ) : sortedRows.map(row => {
            const course = courseById.get(row.batch_id);
            const expired = Boolean(row.expires_at && new Date(row.expires_at).getTime() <= now);
            const remaining = validity(row.expires_at, now);
            return (
              <article key={row.batch_id} className="overflow-hidden rounded-xl border border-[var(--leo-accent)]/25 bg-[var(--leo-surface)]">
                <div className="flex items-center gap-3 p-4">
                  {course?.imageUrl ? (
                    <img src={course.imageUrl} alt="" className="h-14 w-14 rounded-lg object-cover" />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-[var(--leo-accent)]/10 text-[var(--leo-accent)]"><PackageCheck size={24}/></div>
                  )}
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-semibold text-[var(--leo-text)]">{course?.title || row.batch_id}</h3>
                    <p className="mt-0.5 text-xs text-[var(--leo-accent-soft)]">{course?.categoryName || 'Purchased batch'}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${expired ? 'bg-red-500/15 text-red-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                    {expired ? 'EXPIRED' : 'ACTIVE'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 border-t border-[var(--leo-accent)]/15 p-4 sm:grid-cols-3">
                  <div>
                    <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[var(--leo-accent-soft)]"><CalendarDays size={12}/> Activated</p>
                    <p className="mt-1 text-xs font-semibold text-[var(--leo-text)]">{formatDate(row.granted_at)}</p>
                  </div>
                  <div>
                    <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[var(--leo-accent-soft)]"><CalendarDays size={12}/> Expires</p>
                    <p className="mt-1 text-xs font-semibold text-[var(--leo-text)]">{formatDate(row.expires_at)}</p>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[var(--leo-accent-soft)]"><Clock3 size={12}/> Validity</p>
                    <p className={`mt-1 flex items-center gap-1 text-xs font-bold ${expired ? 'text-red-300' : 'text-emerald-300'}`}>
                      {!expired && <CheckCircle2 size={12}/>} {remaining}
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        <footer className="border-t border-[var(--leo-accent)]/20 px-5 py-3 text-center text-[10px] text-[var(--leo-accent-soft)]">Combo plans are listed as individual batches with their respective access expiry.</footer>
      </section>
    </div>
  );
}
