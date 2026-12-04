import { CourseFolder } from '../types';
import { X, Bookmark, PlayCircle, FileText, ArrowRight, Trash2 } from 'lucide-react';
import { playClickSound, playOpenSound } from '../utils/audioFeedback';

interface BookmarksDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  bookmarkedFolders: CourseFolder[];
  onOpenFolder: (folder: CourseFolder) => void;
  onRemoveBookmark: (folderId: string) => void;
}

export const BookmarksDrawer = ({
  isOpen,
  onClose,
  bookmarkedFolders,
  onOpenFolder,
  onRemoveBookmark,
}: BookmarksDrawerProps) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md h-full bg-[var(--leo-surface)] border-l border-orange-950 flex flex-col shadow-2xl">
        
        {/* Header */}
        <div className="p-4 border-b border-orange-950 bg-[var(--leo-deep)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-amber-400 fill-amber-400" />
            <h3 className="font-cinzel text-base font-bold text-white">
              Saved Batches ({bookmarkedFolders.length})
            </h3>
          </div>
          <button
            onClick={() => {
              playClickSound();
              onClose();
            }}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {bookmarkedFolders.length === 0 ? (
            <div className="text-center py-16 space-y-3">
              <Bookmark className="w-10 h-10 text-zinc-700 mx-auto" />
              <p className="text-xs text-zinc-400 font-mono">
                No bookmarked courses yet.
              </p>
              <p className="text-[11px] text-zinc-600">
                Click the bookmark icon on any course card to pin it here for fast daily access.
              </p>
            </div>
          ) : (
            bookmarkedFolders.map((folder) => (
              <div
                key={folder.id}
                className="p-3.5 rounded-xl border border-zinc-800/80 bg-zinc-950/80 hover:border-orange-500/40 hover:bg-zinc-900/40 transition-all flex flex-col justify-between gap-3 group"
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-orange-950 border border-orange-600/30 text-amber-400">
                      {folder.code}
                    </span>
                    <button
                      onClick={() => {
                        playClickSound(500, 'sine', 0.04);
                        onRemoveBookmark(folder.id);
                      }}
                      className="text-zinc-600 hover:text-red-400 p-1"
                      title="Remove Bookmark"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <h4 className="font-cinzel text-sm font-bold text-white group-hover:text-amber-400 transition-colors">
                    {folder.title}
                  </h4>
                  <p className="text-[11px] font-mono text-zinc-400 mt-0.5">
                    {folder.faculty}
                  </p>
                </div>

                <div className="pt-2 border-t border-zinc-900 flex items-center justify-between text-xs font-mono">
                  <div className="flex items-center gap-3 text-zinc-400 text-[11px]">
                    <span className="flex items-center gap-1">
                      <PlayCircle className="w-3 h-3 text-amber-400" />
                      {folder.totalLectures}
                    </span>
                    <span className="flex items-center gap-1">
                      <FileText className="w-3 h-3 text-amber-400" />
                      {folder.totalNotes}
                    </span>
                  </div>

                  <button
                    onClick={() => {
                      playOpenSound();
                      onOpenFolder(folder);
                      onClose();
                    }}
                    className="flex items-center gap-1 text-amber-400 font-bold hover:translate-x-1 transition-transform"
                  >
                    <span>Open</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

      </div>
    </div>
  );
};
