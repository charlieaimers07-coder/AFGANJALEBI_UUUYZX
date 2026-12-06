import { PlayCircle, FileText, ArrowRight, Bookmark, Star } from 'lucide-react';
import { CourseFolder } from '../types';
import { playClickSound, playOpenSound } from '../utils/audioFeedback';

interface CourseFolderCardProps {
  folder: CourseFolder;
  onOpen: (f: CourseFolder) => void;
  isBookmarked: boolean;
  onToggleBookmark: (id: string) => void;
}

export const CourseFolderCard = ({
  folder,
  onOpen,
  isBookmarked,
  onToggleBookmark,
}: CourseFolderCardProps) => {
  const isLive = (folder.deliveryType || '').toLowerCase() === 'live';

  return (
    <div
      onClick={() => {
        playOpenSound();
        onOpen(folder);
      }}
      className="group relative flex flex-col justify-between rounded-2xl border border-orange-950/80 bg-[var(--leo-surface)]/90 p-5 backdrop-blur-md transition-all duration-300 hover:-translate-y-1.5 hover:border-orange-500/70 hover:shadow-[0_0_30px_color-mix(in_srgb,_var(--leo-accent)_22%,_transparent)] cursor-pointer overflow-hidden"
    >
      {folder.imageUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-[0.58] transition-opacity duration-300 group-hover:opacity-[0.36]"
          style={{ backgroundImage: `linear-gradient(90deg, color-mix(in srgb, var(--leo-bg) 56%, transparent), color-mix(in srgb, var(--leo-bg) 40%, transparent)), url("${folder.imageUrl.replace(/"/g, '%22')}")` }}
        />
      )}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[var(--leo-surface)]/20 via-transparent to-[var(--leo-surface)]/55" />

      {/* Top ambient glow bar */}
      <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-orange-500/40 to-transparent group-hover:via-amber-400 group-hover:h-[3px] transition-all" />

      <div className="relative z-10">
        {/* Header row: Code pill & Faculty category + Bookmark */}
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md border border-orange-500/40 bg-orange-950/60 text-amber-300 shadow-[0_0_8px_color-mix(in_srgb,_var(--leo-accent)_20%,_transparent)]">
              {folder.code}
            </span>
            {folder.badge && (
              <span className="text-[9px] font-mono tracking-wider px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-300 font-medium uppercase">
                {folder.badge}
              </span>
            )}
            <span className="leo-batch-label leo-batch-label--format">
              {isLive && (
                <span className="relative mr-1.5 inline-flex h-2 w-2 shrink-0" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
                </span>
              )}
              {isLive ? 'Live' : (folder.deliveryType || 'Recorded')}
            </span>
            <span className={`leo-batch-label ${folder.accessType === 'Free' ? 'leo-batch-label--free' : 'leo-batch-label--paid'}`}>{folder.accessType || 'Paid'}</span>
          </div>

          <button
            onClick={(e) => {
              e.stopPropagation();
              playClickSound(950, 'sine', 0.05);
              onToggleBookmark(folder.id);
            }}
            className={`p-1.5 rounded-lg border transition-all ${
              isBookmarked
                ? 'border-orange-500/50 bg-orange-950 text-amber-400'
                : 'border-zinc-800/80 bg-zinc-900/50 text-zinc-400 hover:text-amber-400 hover:border-orange-900'
            }`}
            title={isBookmarked ? 'Remove Bookmark' : 'Save to Bookmarks'}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-amber-400' : ''}`} />
          </button>
        </div>

        {/* Faculty subtitle (exact style of original site) */}
        <div className="text-[10px] font-mono uppercase tracking-widest text-amber-400 font-semibold mb-1">
          {folder.categoryName}
        </div>

        {/* Title */}
        <h3 className="font-cinzel text-lg sm:text-xl font-bold text-white group-hover:text-amber-400 transition-colors leading-snug">
          {folder.title}
        </h3>

        {/* Description */}
        <p className="mt-2 text-xs text-zinc-400 line-clamp-2 leading-relaxed">
          {folder.description}
        </p>

        {/* Chapters count preview badge */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {folder.chapters.slice(0, 2).map((chap, idx) => (
            <span
              key={idx}
              className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-zinc-950 border border-orange-950 text-zinc-400 group-hover:border-orange-900/60 group-hover:text-zinc-300 transition-colors"
            >
              • {chap.name}
            </span>
          ))}
          {folder.chapters.length > 2 && (
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-zinc-950 text-amber-400/80">
              +{folder.chapters.length - 2} more
            </span>
          )}
        </div>
      </div>

      {/* Footer bar */}
      <div className="relative z-10 mt-5 pt-3.5 border-t border-zinc-900 flex items-center justify-between text-xs text-zinc-400">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1 font-mono text-[11px] text-zinc-300">
            <PlayCircle className="w-3.5 h-3.5 text-amber-400" />
            {folder.totalLectures}
          </span>
          <span className="flex items-center gap-1 font-mono text-[11px] text-zinc-300">
            <FileText className="w-3.5 h-3.5 text-amber-400" />
            {folder.totalNotes}
          </span>
          <span className="flex items-center gap-1 font-mono text-[11px] text-amber-400/90 hidden sm:flex">
            <Star className="w-3 h-3 fill-amber-400" />
            {folder.rating}
          </span>
        </div>

        <div className="flex items-center gap-1 text-amber-400 font-mono text-xs font-semibold group-hover:translate-x-1 transition-transform">
          <span>Enter portal</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </div>
      </div>
    </div>
  );
};
