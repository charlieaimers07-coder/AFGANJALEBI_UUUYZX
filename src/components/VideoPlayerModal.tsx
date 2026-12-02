import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { CourseFolder, Lecture } from '../types';
import { 
  X, Play, Pause, CheckCircle2, 
  ChevronRight, ChevronLeft, Send, FileText 
} from 'lucide-react';
import { playClickSound } from '../utils/audioFeedback';

interface VideoPlayerModalProps {
  lecture: Lecture | null;
  folder: CourseFolder | null;
  onClose: () => void;
  onSelectLecture: (lec: Lecture) => void;
  isCompleted: boolean;
  onToggleComplete: () => void;
  onOpenPdfForBatch: () => void;
}

export const VideoPlayerModal = ({
  lecture,
  folder,
  onClose,
  onSelectLecture,
  isCompleted,
  onToggleComplete,
  onOpenPdfForBatch,
}: VideoPlayerModalProps) => {
  const [isPlaying, setIsPlaying] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [notes, setNotes] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'playlist' | 'notes'>('playlist');
  const [streamUrl, setStreamUrl] = useState('');
  const [streamError, setStreamError] = useState('');
  useEffect(() => {
    let live = true; setStreamUrl(''); setStreamError('');
    const raw = lecture?.videoUrl || '';
    if (!raw.startsWith('/media/')) { setStreamUrl(raw); return; }
    const gateway = (import.meta.env.VITE_LEO_GATEWAY_URL || '').replace(/\/$/, '');
    const parts = raw.split('/').filter(Boolean);
    if (!gateway || parts.length !== 4) { setStreamError('Telegram streaming gateway is not configured.'); return; }
    (async () => { try { const { data } = await supabase.auth.getSession(); const response = await fetch(`${gateway}/media-ticket/${parts[1]}/${parts[2]}/${parts[3]}`, { headers: { Authorization: `Bearer ${data.session?.access_token || ''}` } }); const result = await response.json(); if (!response.ok) throw new Error(result.detail || 'Could not authorise this lecture.'); if (live) setStreamUrl(result.url); } catch (e) { if (live) setStreamError(e instanceof Error ? e.message : 'Stream failed.'); } })();
    return () => { live = false; };
  }, [lecture?.id, lecture?.videoUrl]);

  if (!lecture || !folder) return null;

  // Flatten all lectures in folder to allow Next/Prev
  const allLectures: Lecture[] = folder.chapters.flatMap(c => c.lectures);
  const currentIndex = allLectures.findIndex(l => l.id === lecture.id);
  const prevLecture = currentIndex > 0 ? allLectures[currentIndex - 1] : null;
  const nextLecture = currentIndex < allLectures.length - 1 ? allLectures[currentIndex + 1] : null;

  const speeds = [0.75, 1, 1.25, 1.5, 2];

  const handleSpeedChange = (speed: number) => {
    playClickSound(900, 'sine', 0.04);
    setPlaybackSpeed(speed);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/90 backdrop-blur-lg animate-in fade-in duration-200">
      <div className="relative w-full max-w-6xl max-h-[94vh] flex flex-col rounded-2xl border border-orange-500/40 bg-[#1f0d06] shadow-2xl overflow-hidden glow-emerald">
        
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-orange-950 bg-[#150703]">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-orange-950 text-amber-300 border border-orange-600/30">
              {folder.code}
            </span>
            <div className="truncate max-w-md sm:max-w-xl">
              <span className="text-[11px] font-mono text-amber-400 block">{folder.title}</span>
              <h2 className="text-sm sm:text-base font-bold text-white truncate font-cinzel">
                {lecture.title}
              </h2>
            </div>
          </div>

          <button
            onClick={() => {
              playClickSound();
              onClose();
            }}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Player Layout: Left Video, Right Sidebar */}
        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden min-h-0">
          
          {/* Main Video View */}
          <div className="flex-1 flex flex-col bg-black">
            
            <div className="relative w-full aspect-video bg-black flex items-center justify-center overflow-hidden border-b border-zinc-900">
              {streamUrl ? <video key={streamUrl} src={streamUrl} controls autoPlay playsInline className="h-full w-full object-contain" /> : <div className="p-6 text-center text-sm text-amber-200">{streamError || 'Preparing secure Telegram stream…'}</div>}
            </div>

            {/* Video Controls Bar */}
            <div className="p-4 bg-[#1f0d06] border-t border-orange-950 space-y-3">
              {/* Progress Slider */}
              <div className="flex items-center gap-3 font-mono text-xs text-zinc-400">
                <span className="text-amber-400 font-semibold">LIVE FILE</span>
                <div className="flex-1 text-zinc-500">Native player controls are available above.</div>
                <span>{lecture.duration}</span>
              </div>

              {/* Bottom Control Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                
                {/* Play/Pause & Nav */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      playClickSound();
                      setIsPlaying(!isPlaying);
                    }}
                    className="p-2 rounded-lg bg-orange-950 border border-orange-500/40 text-amber-300 hover:bg-orange-900 transition-colors"
                  >
                    {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                  </button>

                  <button
                    disabled={!prevLecture}
                    onClick={() => {
                      if (prevLecture) {
                        playClickSound();
                        onSelectLecture(prevLecture);
                      }
                    }}
                    className={`p-2 rounded-lg border transition-colors ${
                      prevLecture
                        ? 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-white hover:border-orange-600'
                        : 'border-zinc-900 bg-zinc-950 text-zinc-600 cursor-not-allowed'
                    }`}
                    title="Previous Lecture"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <button
                    disabled={!nextLecture}
                    onClick={() => {
                      if (nextLecture) {
                        playClickSound();
                        onSelectLecture(nextLecture);
                      }
                    }}
                    className={`p-2 rounded-lg border transition-colors ${
                      nextLecture
                        ? 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-white hover:border-orange-600'
                        : 'border-zinc-900 bg-zinc-950 text-zinc-600 cursor-not-allowed'
                    }`}
                    title="Next Lecture"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Speed Selector Buttons */}
                <div className="flex items-center gap-1.5 bg-zinc-950 p-1 rounded-lg border border-zinc-800">
                  <span className="text-[10px] text-zinc-500 px-1 hidden sm:inline">SPEED:</span>
                  {speeds.map((s) => (
                    <button
                      key={s}
                      onClick={() => handleSpeedChange(s)}
                      className={`px-2 py-0.5 rounded text-[11px] transition-all ${
                        playbackSpeed === s
                          ? 'bg-orange-500 text-black font-bold'
                          : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>

                {/* Mark as Completed & PDF Notes */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      playClickSound(1100, 'sine', 0.05);
                      onToggleComplete();
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-all ${
                      isCompleted
                        ? 'bg-orange-950 border-orange-500 text-amber-400'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-orange-500/50'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isCompleted ? 'Completed' : 'Mark Complete'}</span>
                  </button>

                  <button
                    onClick={() => {
                      playClickSound();
                      onOpenPdfForBatch();
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:border-orange-500/50"
                  >
                    <FileText className="w-3.5 h-3.5 text-amber-400" />
                    <span className="hidden sm:inline">Notes</span>
                  </button>
                </div>

              </div>
            </div>
          </div>

          {/* Right Sidebar: Playlist / Scratchpad */}
          <div className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-orange-950 bg-[#1f0d06] flex flex-col max-h-72 lg:max-h-none">
            
            {/* Sidebar Tabs */}
            <div className="flex items-center border-b border-zinc-900 font-mono text-xs">
              <button
                onClick={() => {
                  playClickSound();
                  setActiveTab('playlist');
                }}
                className={`flex-1 py-3 text-center border-b-2 transition-colors ${
                  activeTab === 'playlist'
                    ? 'border-orange-500 text-amber-400 font-bold bg-orange-950/20'
                    : 'border-transparent text-zinc-400 hover:text-white'
                }`}
              >
                Playlist ({allLectures.length})
              </button>

              <button
                onClick={() => {
                  playClickSound();
                  setActiveTab('notes');
                }}
                className={`flex-1 py-3 text-center border-b-2 transition-colors ${
                  activeTab === 'notes'
                    ? 'border-orange-500 text-amber-400 font-bold bg-orange-950/20'
                    : 'border-transparent text-zinc-400 hover:text-white'
                }`}
              >
                Lecture Notes
              </button>
            </div>

            {/* Sidebar Content */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {activeTab === 'playlist' && (
                <div className="space-y-1.5">
                  {allLectures.map((lec, idx) => {
                    const isCurrent = lec.id === lecture.id;
                    return (
                      <div
                        key={lec.id}
                        onClick={() => {
                          playClickSound();
                          onSelectLecture(lec);
                        }}
                        className={`p-2.5 rounded-lg border text-left cursor-pointer transition-all flex items-start gap-2.5 ${
                          isCurrent
                            ? 'border-orange-500/80 bg-orange-950/40 text-amber-300 shadow-[0_0_12px_rgba(249, 115, 22,0.2)]'
                            : 'border-zinc-900 bg-zinc-950/60 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/60 hover:border-zinc-800'
                        }`}
                      >
                        <span className="font-mono text-[11px] text-zinc-500 shrink-0 mt-0.5">
                          {idx + 1 < 10 ? `0${idx + 1}` : idx + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <h4 className="text-xs font-medium line-clamp-2">
                            {lec.title}
                          </h4>
                          <span className="text-[10px] font-mono text-zinc-500 block mt-1">
                            {lec.duration} • {lec.chapter}
                          </span>
                        </div>
                        {isCurrent && (
                          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse mt-1 shrink-0" />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {activeTab === 'notes' && (
                <div className="h-full flex flex-col space-y-2">
                  <div className="text-xs text-zinc-400 font-mono">
                    Personal quick notes for this lecture:
                  </div>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Type key formulas, shortcuts or timestamp notes here..."
                    className="flex-1 w-full bg-black/80 border border-zinc-800 rounded-lg p-3 text-xs text-white placeholder-zinc-600 focus:outline-none focus:border-orange-500 font-mono resize-none min-h-[160px]"
                  />
                  <div className="text-[10px] font-mono text-amber-400/80 text-right">
                    Auto-saved in session
                  </div>
                </div>
              )}
            </div>

            {/* Sidebar Bottom Banner */}
            <div className="p-3 border-t border-zinc-900 bg-[#150703] flex items-center justify-between text-xs font-mono text-zinc-400">
              <span className="flex items-center gap-1.5 text-cyan-400">
                <Send className="w-3.5 h-3.5" />
                LEO STUDY SUPPORT
              </span>
            </div>

          </div>

        </div>

      </div>
    </div>
  );
};
