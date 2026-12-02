import { useState } from 'react';
import { CourseFolder, Lecture, NoteItem } from '../types';
import { 
  X, Play, FileText, CheckCircle2, Search, Send, 
  Sparkles, Clock, BookOpen, Download, ChevronDown, 
  ChevronUp, ShieldCheck 
} from 'lucide-react';
import { playClickSound, playOpenSound } from '../utils/audioFeedback';

interface BatchPageProps {
  folder: CourseFolder;
  onClose: () => void;
  onPlayLecture: (lecture: Lecture, folder: CourseFolder) => void;
  onOpenPdf: (note: NoteItem, folder: CourseFolder) => void;
  completedLectureIds: string[];
  onToggleCompleteLecture: (lectureId: string) => void;
}

const formatLectureDuration = (raw: string | number | undefined) => {
  if (raw === undefined || raw === null || raw === '') return 'Duration unavailable';
  const value = String(raw).trim();
  // Telegram's DocumentAttributeVideo.duration is a number of seconds.
  if (/^\\d+(\\.\\d+)?$/.test(value)) {
    const total = Math.max(0, Math.floor(Number(value)));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    return hours > 0
      ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
      : `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return value;
};

export const BatchPage = ({
  folder,
  onClose,
  onPlayLecture,
  onOpenPdf,
  completedLectureIds,
  onToggleCompleteLecture,
}: BatchPageProps) => {
  const [activeTab, setActiveTab] = useState<'lectures' | 'notes'>('lectures');
  const [searchFilter, setSearchFilter] = useState('');
  const [openChapterIdx, setOpenChapterIdx] = useState<number | null>(0);

  const toggleChapter = (idx: number) => {
    playClickSound(800, 'sine', 0.03);
    setOpenChapterIdx(openChapterIdx === idx ? null : idx);
  };

  const filteredChapters = folder.chapters.map(chap => ({
    ...chap,
    lectures: chap.lectures.filter(lec => 
      lec.title.toLowerCase().includes(searchFilter.toLowerCase()) ||
      chap.name.toLowerCase().includes(searchFilter.toLowerCase())
    )
  })).filter(chap => chap.lectures.length > 0);

  const filteredNotes = folder.notes.filter(note =>
    note.title.toLowerCase().includes(searchFilter.toLowerCase())
  );

  return (
    <div className="page-in">
      <div className="relative w-full flex flex-col rounded-2xl border border-orange-500/40 bg-[#1f0d06] shadow-2xl overflow-hidden glow-emerald">
        
        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-orange-950 bg-[#150703]">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md border border-orange-500/40 bg-orange-950 text-amber-300">
              {folder.code}
            </span>
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
                <a href="#/" className="hover:text-amber-400">LEO</a>
                <span>/</span>
                <span className="text-amber-400 font-semibold">{folder.categoryName}</span>
              </div>
              <h2 className="font-cinzel text-xl sm:text-2xl font-bold text-white line-clamp-1">
                {folder.title}
              </h2>
            </div>
          </div>

          <button
            onClick={() => {
              playClickSound();
              onClose();
            }}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Batch Info Banner */}
        <div className="p-6 border-b border-orange-950 bg-gradient-to-r from-orange-950/40 via-zinc-950/60 to-zinc-950/40 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-amber-400 font-bold uppercase tracking-wider">
                  {folder.tag}
                </span>
                {folder.badge && (
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-orange-500/20 text-amber-300 border border-orange-500/30">
                    {folder.badge}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                {folder.description}
              </p>
            </div>

            {/* Telegram Channel Link */}
            <a
              href="https://t.me/LeoEra_03"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => playClickSound(1000, 'triangle', 0.05)}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-300 text-xs font-mono transition-all shadow-[0_0_12px_rgba(6,182,212,0.2)]"
            >
              <Send className="w-4 h-4 text-cyan-400" />
              <span>Join LEO ERA Telegram</span>
            </a>
          </div>

          {/* Quick Metrics */}
          <div className="flex flex-wrap items-center gap-4 pt-1 font-mono text-xs text-zinc-400">
            <span className="flex items-center gap-1.5 text-zinc-300">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              {folder.totalLectures} Video Lectures
            </span>
            <span>•</span>
            <span className="flex items-center gap-1.5 text-zinc-300">
              <FileText className="w-3.5 h-3.5 text-amber-400" />
              {folder.totalNotes} High-Yield PDFs
            </span>
            <span>•</span>
            <span className="flex items-center gap-1.5 text-zinc-300">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
              {folder.studentsEnrolled} Active Aspirants
            </span>
          </div>
        </div>

        {/* Tab Selector & Lecture Search */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b border-zinc-900 bg-[#1f0d06]">
          <div className="flex items-center gap-2 font-mono text-xs">
            <button
              onClick={() => {
                playClickSound();
                setActiveTab('lectures');
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
                activeTab === 'lectures'
                  ? 'bg-orange-500 text-black font-bold shadow-[0_0_15px_rgba(249, 115, 22,0.3)]'
                  : 'bg-zinc-900 text-zinc-400 hover:text-white'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              <span>Lectures ({folder.chapters.reduce((acc, c) => acc + c.lectures.length, 0)})</span>
            </button>

            <button
              onClick={() => {
                playClickSound();
                setActiveTab('notes');
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
                activeTab === 'notes'
                  ? 'bg-orange-500 text-black font-bold shadow-[0_0_15px_rgba(249, 115, 22,0.3)]'
                  : 'bg-zinc-900 text-zinc-400 hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF Notes & Books ({folder.notes.length})</span>
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500" />
            <input
              type="text"
              placeholder={`Search in ${activeTab}...`}
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500 font-mono"
            />
          </div>
        </div>

        {/* Modal Scroll Content */}
        <div className="p-6 space-y-4 min-h-[40vh]">
          
          {/* LECTURES TAB */}
          {activeTab === 'lectures' && (
            <div className="space-y-4">
              {filteredChapters.length === 0 ? (
                <div className="text-center py-12 text-zinc-500 font-mono text-xs">
                  No lectures match your query "{searchFilter}"
                </div>
              ) : (
                filteredChapters.map((chapter, cIdx) => {
                  const isOpen = openChapterIdx === cIdx;
                  return (
                    <div
                      key={cIdx}
                      className="rounded-xl border border-zinc-800/80 bg-zinc-950/70 overflow-hidden"
                    >
                      {/* Chapter Accordion Header */}
                      <button
                        onClick={() => toggleChapter(cIdx)}
                        className="w-full flex items-center justify-between p-4 bg-zinc-900/60 hover:bg-zinc-900 text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs text-amber-400 font-bold px-2 py-0.5 rounded bg-orange-950/80 border border-orange-600/30">
                            PART {cIdx + 1}
                          </span>
                          <span className="font-cinzel text-base font-bold text-white">
                            {chapter.name}
                          </span>
                          <span className="text-xs font-mono text-zinc-500">
                            ({chapter.lectures.length} lessons)
                          </span>
                        </div>
                        {isOpen ? <ChevronUp className="w-4 h-4 text-zinc-400" /> : <ChevronDown className="w-4 h-4 text-zinc-400" />}
                      </button>

                      {/* Lectures List */}
                      {isOpen && (
                        <div className="p-3 space-y-2 border-t border-zinc-900 bg-black/40">
                          {chapter.lectures.map((lec, lIdx) => {
                            const isCompleted = completedLectureIds.includes(lec.id);
                            return (
                              <div
                                key={lec.id}
                                className="group flex items-center justify-between p-3 rounded-lg border border-zinc-900 bg-zinc-950/90 hover:border-orange-500/40 hover:bg-orange-950/20 transition-all"
                              >
                                <div className="flex items-center gap-3 flex-1 min-w-0 pr-4">
                                  {/* Completion toggle checkbox */}
                                  <button
                                    onClick={() => {
                                      playClickSound(1200, 'sine', 0.03);
                                      onToggleCompleteLecture(lec.id);
                                    }}
                                    className={`p-1 rounded transition-colors ${
                                      isCompleted
                                        ? 'text-amber-400 hover:text-amber-300'
                                        : 'text-zinc-600 hover:text-zinc-400'
                                    }`}
                                    title={isCompleted ? 'Mark as unwatched' : 'Mark as completed'}
                                  >
                                    <CheckCircle2 className="w-4 h-4" />
                                  </button>

                                  <span className="font-mono text-xs text-zinc-500 w-5 shrink-0">
                                    {lIdx + 1 < 10 ? `0${lIdx + 1}` : lIdx + 1}
                                  </span>

                                  <div className="flex-1 min-w-0">
                                    <h4 className={`text-xs sm:text-sm font-medium line-clamp-1 group-hover:text-amber-300 transition-colors ${
                                      isCompleted ? 'text-zinc-400 line-through' : 'text-zinc-100'
                                    }`}>
                                      {lec.title}
                                    </h4>
                                    <div className="flex items-center gap-2 mt-0.5 text-[11px] font-mono text-zinc-500">
                                      <span>Duration: {formatLectureDuration(lec.duration)}</span>
                                      {isCompleted && (
                                        <span className="text-amber-400 font-semibold">• Completed</span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {/* Play Trigger Button */}
                                <button
                                  onClick={() => {
                                    playOpenSound();
                                    onPlayLecture(lec, folder);
                                  }}
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/20 hover:bg-orange-500 text-amber-300 hover:text-black border border-orange-500/40 font-mono text-xs font-semibold transition-all cursor-pointer shadow-[0_0_10px_rgba(249, 115, 22,0.2)]"
                                >
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                  <span>Watch</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* NOTES TAB */}
          {activeTab === 'notes' && (
            <div className="space-y-3">
              {filteredNotes.length === 0 ? (
                <div className="text-center py-12 text-zinc-500 font-mono text-xs">
                  No PDF notes match your query "{searchFilter}"
                </div>
              ) : (
                filteredNotes.map((note) => (
                  <div
                    key={note.id}
                    className="p-4 rounded-xl border border-zinc-800 bg-zinc-950/80 hover:border-orange-500/50 hover:bg-orange-950/15 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-orange-950 border border-orange-600/30 text-amber-400 font-bold uppercase">
                          {note.badge || 'PDF NOTES'}
                        </span>
                        <span className="font-mono text-xs text-zinc-500">
                          {note.pages} Pages • {note.fileSize}
                        </span>
                      </div>
                      <h4 className="text-sm font-semibold text-white">
                        {note.title}
                      </h4>
                      {note.previewContent && (
                        <p className="text-xs text-zinc-400 line-clamp-1 font-mono">
                          {note.previewContent[0]}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                      <button
                        onClick={() => {
                          playOpenSound();
                          onOpenPdf(note, folder);
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500 text-black font-semibold text-xs font-mono hover:bg-amber-400 transition-all cursor-pointer shadow-[0_0_12px_rgba(249, 115, 22,0.3)]"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Read Online</span>
                      </button>

                      <button
                        onClick={() => {
                          playClickSound(1000, 'sine', 0.05);
                          onOpenPdf(note, folder);
                        }}
                        className="p-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white hover:border-zinc-700 transition-colors"
                        title="Download Dossier"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-orange-950 bg-[#150703] flex items-center justify-between text-xs font-mono text-zinc-400">
          <span className="flex items-center gap-1 text-amber-400">
            <Sparkles className="w-3.5 h-3.5" />
            Managed by LEO ERA BACKEND
          </span>
          <button
            onClick={() => {
              playClickSound();
              onClose();
            }}
            className="text-zinc-400 hover:text-white"
          >
            Back to folders
          </button>
        </div>

      </div>
    </div>
  );
};
