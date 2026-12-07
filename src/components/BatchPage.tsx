
import { useState } from 'react';
import { CourseFolder, Lecture, NoteItem } from '../types';
import {
  ArrowLeft, Play, FileText, CheckCircle2, Search, Send,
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

const formatLectureDuration = (
  raw: string | number | undefined
): string => {
  if (raw === undefined || raw === null || raw === '') {
    return 'Duration unavailable';
  }

  const value = Number(raw);

  if (!Number.isFinite(value) || value < 0) {
    return String(raw);
  }

  const total = Math.floor(value);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  const pad = (n: number) => String(n).padStart(2, '0');

  return hours > 0
    ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`;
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
  const [openLectureTopics, setOpenLectureTopics] = useState<string[]>([]);
  const [openPdfTopics, setOpenPdfTopics] = useState<string[]>([]);

  const query = searchFilter.trim().toLowerCase();

  const toggleTopic = (
    name: string,
    type: 'lectures' | 'notes'
  ) => {
    playClickSound(800, 'sine', 0.03);

    if (type === 'lectures') {
      setOpenLectureTopics(previous =>
        previous.includes(name)
          ? previous.filter(item => item !== name)
          : [...previous, name]
      );
    } else {
      setOpenPdfTopics(previous =>
        previous.includes(name)
          ? previous.filter(item => item !== name)
          : [...previous, name]
      );
    }
  };

  // Organize videos independently by their Telegram topic.
  const lectureGroups = folder.chapters
    .map(chapter => ({
      ...chapter,
      lectures: chapter.lectures.filter(lecture =>
        `${lecture.title} ${chapter.name}`.toLowerCase().includes(query)
      ),
    }))
    .filter(chapter => chapter.lectures.length > 0);

  // Organize PDFs independently by their Telegram topic.
  const pdfMap = new Map<string, NoteItem[]>();

  folder.notes.forEach(note => {
    const topic = note.topic || note.chapter || 'Other PDFs';

    if (!pdfMap.has(topic)) {
      pdfMap.set(topic, []);
    }

    pdfMap.get(topic)!.push(note);
  });

  const pdfGroups = Array.from(pdfMap.entries())
    .map(([name, notes]) => ({
      name,
      notes: notes.filter(note =>
        `${note.title} ${name}`.toLowerCase().includes(query)
      ),
    }))
    .filter(group => group.notes.length > 0);

  const totalLectures = folder.chapters.reduce(
    (total, chapter) => total + chapter.lectures.length,
    0
  );

  const filteredLectureCount = lectureGroups.reduce(
    (total, chapter) => total + chapter.lectures.length,
    0
  );

  const filteredPdfCount = pdfGroups.reduce(
    (total, group) => total + group.notes.length,
    0
  );

  return (
    <div className="page-in">
      <div className="relative w-full flex flex-col rounded-2xl border border-orange-500/40 bg-[var(--leo-surface)] shadow-2xl overflow-hidden">

        {/* HEADER */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-orange-950 bg-[var(--leo-deep)]">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md border border-orange-500/40 bg-orange-950 text-amber-300">
              {folder.code}
            </span>

            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
                <a href="#/" className="hover:text-amber-400">
                  LEO
                </a>
                <span>/</span>
                <span className="text-amber-400 font-semibold">
                  {folder.categoryName}
                </span>
              </div>

              <h2 className="font-cinzel text-xl sm:text-2xl font-bold text-white line-clamp-1">
                {folder.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playClickSound();
              onClose();
            }}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-xs sm:text-sm font-semibold transition-colors hover:bg-[var(--leo-panel)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--leo-accent)]"
            style={{
              color: 'var(--leo-accent-soft)',
              backgroundColor: 'var(--leo-surface-alt)',
              borderColor: 'color-mix(in srgb, var(--leo-accent) 45%, transparent)',
            }}
            aria-label="Back to batches"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Batches</span>
          </button>
        </div>

        {/* BATCH INFORMATION */}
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

            <a
              href="https://t.me/LeoEra_03"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => playClickSound(1000, 'triangle', 0.05)}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-300 text-xs font-mono"
            >
              <Send className="w-4 h-4 text-cyan-400" />
              Join LEO ERA Telegram
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1 font-mono text-xs text-zinc-400">
            <span className="flex items-center gap-1.5 text-zinc-300">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              {totalLectures} Video Lectures
            </span>

            <span>•</span>

            <span className="flex items-center gap-1.5 text-zinc-300">
              <FileText className="w-3.5 h-3.5 text-amber-400" />
              {folder.notes.length} PDFs
            </span>

            <span>•</span>

            <span className="flex items-center gap-1.5 text-zinc-300">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
              {folder.studentsEnrolled} Active Aspirants
            </span>
          </div>
        </div>

        {/* SEPARATE TABS */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b border-zinc-900 bg-[var(--leo-surface)]">
          <div className="flex items-center gap-2 font-mono text-xs">
            <button
              onClick={() => {
                playClickSound();
                setActiveTab('lectures');
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
                activeTab === 'lectures'
                  ? 'bg-orange-500 text-black font-bold'
                  : 'bg-zinc-900 text-zinc-400 hover:text-white'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              Lectures ({totalLectures})
            </button>

            <button
              onClick={() => {
                playClickSound();
                setActiveTab('notes');
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
                activeTab === 'notes'
                  ? 'bg-orange-500 text-black font-bold'
                  : 'bg-zinc-900 text-zinc-400 hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Documents & HTML Quizzes ({folder.notes.length})
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500" />

            <input
              type="text"
              placeholder={`Search ${activeTab}...`}
              value={searchFilter}
              onChange={event => setSearchFilter(event.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500 font-mono"
            />
          </div>
        </div>

        {/* CONTENT */}
        <div className="p-6 space-y-4 min-h-[40vh]">

          {/* LECTURES TAB */}
          {activeTab === 'lectures' && (
            <div className="space-y-4">
              {lectureGroups.length === 0 ? (
                <div className="text-center py-12 text-zinc-500 font-mono text-xs">
                  No lectures match "{searchFilter}"
                </div>
              ) : (
                lectureGroups.map((chapter, index) => {
                  const isOpen =
                    query.length > 0 ||
                    openLectureTopics.includes(chapter.name);

                  return (
                    <div
                      key={chapter.name}
                      className="rounded-xl border border-zinc-800/80 bg-zinc-950/70 overflow-hidden"
                    >
                      <button
                        onClick={() => toggleTopic(chapter.name, 'lectures')}
                        className="w-full flex items-center justify-between p-4 bg-zinc-900/60 hover:bg-zinc-900 text-left"
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs text-amber-400 font-bold px-2 py-0.5 rounded bg-orange-950/80 border border-orange-600/30">
                            TOPIC {String(index + 1).padStart(2, '0')}
                          </span>

                          <span className="font-cinzel text-base font-bold text-white">
                            {chapter.name}
                          </span>

                          <span className="text-xs font-mono text-zinc-500">
                            ({chapter.lectures.length} lessons)
                          </span>
                        </div>

                        {isOpen
                          ? <ChevronUp className="w-4 h-4 text-zinc-400" />
                          : <ChevronDown className="w-4 h-4 text-zinc-400" />
                        }
                      </button>

                      {isOpen && (
                        <div className="p-3 space-y-2 border-t border-zinc-900 bg-black/40">
                          {chapter.lectures.map((lecture, lectureIndex) => {
                            const completed = completedLectureIds.includes(lecture.id);

                            return (
                              <div
                                key={lecture.id}
                                className="group flex items-center justify-between p-3 rounded-lg border border-zinc-900 bg-zinc-950/90 hover:border-orange-500/40 transition-all"
                              >
                                <div className="flex items-center gap-3 flex-1 min-w-0 pr-4">
                                  <button
                                    onClick={() => {
                                      playClickSound(1200, 'sine', 0.03);
                                      onToggleCompleteLecture(lecture.id);
                                    }}
                                    className={`p-1 rounded ${
                                      completed
                                        ? 'text-amber-400'
                                        : 'text-zinc-600 hover:text-zinc-400'
                                    }`}
                                    title={completed ? 'Mark unwatched' : 'Mark completed'}
                                  >
                                    <CheckCircle2 className="w-4 h-4" />
                                  </button>

                                  <span className="font-mono text-xs text-zinc-500 w-5 shrink-0">
                                    {String(lectureIndex + 1).padStart(2, '0')}
                                  </span>

                                  <div className="flex-1 min-w-0">
                                    <h4 className={`text-xs sm:text-sm font-medium line-clamp-1 ${
                                      completed
                                        ? 'text-zinc-400 line-through'
                                        : 'text-zinc-100 group-hover:text-amber-300'
                                    }`}>
                                      {lecture.title}
                                    </h4>

                                    <div className="flex items-center gap-2 mt-0.5 text-[11px] font-mono text-zinc-500">
                                      <span>
                                        Duration: {formatLectureDuration(lecture.duration)}
                                      </span>

                                      {completed && (
                                        <span className="text-amber-400 font-semibold">
                                          • Completed
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <button
                                  onClick={() => {
                                    playOpenSound();
                                    onPlayLecture(lecture, folder);
                                  }}
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/20 hover:bg-orange-500 text-amber-300 hover:text-black border border-orange-500/40 font-mono text-xs font-semibold"
                                >
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                  Watch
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

          {/* PDF TAB - INDEPENDENT TOPIC GROUPS */}
          {activeTab === 'notes' && (
            <div className="space-y-4">
              {pdfGroups.length === 0 ? (
                <div className="text-center py-12 text-zinc-500 font-mono text-xs">
                  No documents match "{searchFilter}"
                </div>
              ) : (
                pdfGroups.map((group, index) => {
                  const isOpen =
                    query.length > 0 ||
                    openPdfTopics.includes(group.name);

                  return (
                    <div
                      key={group.name}
                      className="rounded-xl border border-zinc-800/80 bg-zinc-950/70 overflow-hidden"
                    >
                      <button
                        onClick={() => toggleTopic(group.name, 'notes')}
                        className="w-full flex items-center justify-between p-4 bg-zinc-900/60 hover:bg-zinc-900 text-left"
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs text-amber-400 font-bold px-2 py-0.5 rounded bg-orange-950/80 border border-orange-600/30">
                            TOPIC {String(index + 1).padStart(2, '0')}
                          </span>

                          <span className="font-cinzel text-base font-bold text-white">
                            {group.name}
                          </span>

                          <span className="text-xs font-mono text-zinc-500">
                            ({group.notes.length} PDFs)
                          </span>
                        </div>

                        {isOpen
                          ? <ChevronUp className="w-4 h-4 text-zinc-400" />
                          : <ChevronDown className="w-4 h-4 text-zinc-400" />
                        }
                      </button>

                      {isOpen && (
                        <div className="p-3 space-y-3 border-t border-zinc-900 bg-black/40">
                          {group.notes.map(note => (
                            <div
                              key={note.id}
                              className="p-4 rounded-xl border border-zinc-800 bg-zinc-950/80 hover:border-orange-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                            >
                              <div className="space-y-1.5 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-orange-950 border border-orange-600/30 text-amber-400 font-bold uppercase">
                                    {note.badge || (note.fileType === 'html' ? 'HTML QUIZ' : 'PDF NOTES')}
                                  </span>

                                  <span className="font-mono text-xs text-zinc-500">
                                    {note.fileType === 'html' ? 'Interactive HTML' : `${note.pages || '—'} Pages`} • {note.fileSize || 'Size unavailable'}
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
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500 text-black font-semibold text-xs font-mono hover:bg-amber-400"
                                >
                                  <BookOpen className="w-3.5 h-3.5" />
                                  Read Online
                                </button>

                                <button
                                  onClick={() => {
                                    playClickSound(1000, 'sine', 0.05);
                                    onOpenPdf(note, folder);
                                  }}
                                  className="p-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"
                                  title="Open document"
                                >
                                  <Download className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="px-6 py-3 border-t border-orange-950 bg-[var(--leo-deep)] flex items-center justify-between text-xs font-mono text-zinc-400">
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
