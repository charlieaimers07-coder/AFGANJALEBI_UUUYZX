import { ArrowLeft } from 'lucide-react';
import { CourseFolder } from '../types';
import { World } from '../data/worlds';
import { CourseFolderCard } from '../components/CourseFolderCard';
import { navigate } from '../router';

interface WorldPageProps {
  worldId: string;
  worlds: World[];
  courses: CourseFolder[];
  searchQuery: string;
  bookmarkedIds: string[];
  onToggleBookmark: (id: string) => void;
}

export const WorldPage = ({ worldId, worlds, courses, searchQuery, bookmarkedIds, onToggleBookmark }: WorldPageProps) => {
  const world = worlds.find((w) => w.id === worldId);
  if (!world) {
    return (
      <div className="page-in py-20 text-center space-y-4">
        <p className="font-mono text-sm text-zinc-300">That world does not exist.</p>
        <button type="button" onClick={() => navigate('/courses')} className="text-amber-400 underline font-mono text-sm">Back to Courses</button>
      </div>
    );
  }

  const q = searchQuery.trim().toLowerCase();
  const list = courses
  .filter((c) => c.category === world.id)
  .filter((c) => !q || c.title.toLowerCase().includes(q) || c.faculty.toLowerCase().includes(q) || c.tag.toLowerCase().includes(q) || c.description.toLowerCase().includes(q))
  .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  
  return (
    <div className="page-in space-y-6 pt-8">
      <button
        type="button"
        onClick={() => navigate('/courses')}
        className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-mono font-semibold transition-colors hover:bg-[var(--leo-panel)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--leo-accent)]"
        style={{
          color: 'var(--leo-accent-soft)',
          backgroundColor: 'var(--leo-surface-alt)',
          borderColor: 'color-mix(in srgb, var(--leo-accent) 45%, transparent)',
        }}
      >
        <ArrowLeft className="h-4 w-4" /> Back to Courses
      </button>
      <div>
        <p className="text-[11px] font-mono tracking-widest text-amber-400">{world.subjects || 'COURSE COLLECTION'}</p>
        <h1 className="font-cinzel text-3xl sm:text-5xl font-black text-white tracking-wider">{world.name}</h1>
        <p className="mt-2 text-sm text-zinc-300">{list.length} folders</p>
      </div>

      {list.length === 0 ? (
        <p className="text-sm font-mono text-zinc-400">No folder matches “{searchQuery}” in this world.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {list.map((f) => (
            <CourseFolderCard
              key={f.id}
              folder={f}
              onOpen={(x) => navigate(`/batch/${x.id}`)}
              isBookmarked={bookmarkedIds.includes(f.id)}
              onToggleBookmark={onToggleBookmark}
            />
          ))}
        </div>
      )}
    </div>
  );
};
