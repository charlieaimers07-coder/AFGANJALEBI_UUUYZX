import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { CourseFolder, Lecture } from '../types';
import {
  ArrowLeft, Play, Pause, CheckCircle2,
  ChevronRight, ChevronLeft, Send, FileText
} from 'lucide-react';
import { playClickSound } from '../utils/audioFeedback';
import { getLeoGateway } from '../lib/gateway';

const formatDuration = (raw: string | number | undefined): string => {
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
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${minutes}:${pad(seconds)}`;
};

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
  const { profile } = useAuth();
  const [isPlaying, setIsPlaying] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [notes, setNotes] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'playlist' | 'notes'>('playlist');
  const [streamUrl, setStreamUrl] = useState('');
  const [streamError, setStreamError] = useState('');
  const [watermarkPosition, setWatermarkPosition] = useState(0);
  const watermarkPositions = [{ top: '8%', left: '7%' }, { top: '68%', left: '67%' }, { top: '18%', left: '74%' }, { top: '70%', left: '14%' }, { top: '42%', left: '45%' },{ top: '64%', left: '76%' },];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setWatermarkPosition(current => (current + 1 + Math.floor(Math.random() * (watermarkPositions.length - 1))) % watermarkPositions.length);
    }, 8000);
    return () => window.clearInterval(timer);
  }, []);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const activeTokenRef = useRef('');
  const restorePlaybackRef = useRef<{ time: number; playing: boolean } | null>(null);
  const securityTriggeredRef = useRef(false);

  useEffect(() => {
    let live = true;
    let refreshTimer: number | undefined;
    let authSubscription: { unsubscribe: () => void } | undefined;

    const gateway = getLeoGateway(folder?.folderId || folder?.id, folder?.streamingGatewayUrl);
    const raw = lecture?.videoUrl || '';

    setStreamUrl('');
    setStreamError('');

    const revokeToken = async (token: string) => {
      if (!gateway || !token) return;
      try {
        await fetch(`${gateway}/media-revoke`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
          keepalive: true,
        });
      } catch {
        // The ticket remains short-lived if the browser is offline.
      }
    };

    if (!raw.startsWith('/media/')) {
      setStreamUrl(raw);
      return () => {
        live = false;
      };
    }

    const parts = raw.split('/').filter(Boolean);
    if (!gateway || parts.length !== 4) {
      setStreamError('Telegram streaming gateway is not configured.');
      return () => {
        live = false;
      };
    }

    const issueTicket = async (preservePlayback = false) => {
      const video = videoRef.current;
      if (preservePlayback && video) {
        restorePlaybackRef.current = {
          time: video.currentTime,
          playing: !video.paused,
        };
      }

      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) {
        throw new Error('Please sign in again to watch this lecture.');
      }

      const response = await fetch(
        `${gateway}/media-ticket/${parts[1]}/${parts[2]}/${parts[3]}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.detail || 'Could not authorise this lecture.');
      }

      if (!live) {
        const unusedToken = new URL(result.url).searchParams.get('token') || '';
        await revokeToken(unusedToken);
        return;
      }

      const newToken = new URL(result.url).searchParams.get('token') || '';
      if (!newToken) {
        throw new Error('The media gateway returned an invalid ticket.');
      }

      const previousToken = activeTokenRef.current;
      activeTokenRef.current = newToken;
      setStreamUrl(result.url);

      if (previousToken && previousToken !== newToken) {
        void revokeToken(previousToken);
      }
    };

    void issueTicket().catch(error => {
      if (live) {
        setStreamError(error instanceof Error ? error.message : 'Stream failed.');
      }
    });

    // Renew before the 10-minute ticket expires and restore playback position.
    refreshTimer = window.setInterval(() => {
      void issueTicket(true).catch(error => {
        if (live) {
          setStreamError(
            error instanceof Error ? error.message : 'Could not refresh media access.'
          );
        }
      });
    }, 8 * 60 * 1000);

    const { data: authListener } = supabase.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') {
        const token = activeTokenRef.current;
        activeTokenRef.current = '';
        setStreamUrl('');
        setStreamError('Your session ended. Please sign in again.');
        void revokeToken(token);
      }
    });
    authSubscription = authListener.subscription;

    return () => {
      live = false;
      if (refreshTimer !== undefined) window.clearInterval(refreshTimer);
      authSubscription?.unsubscribe();
      const token = activeTokenRef.current;
      activeTokenRef.current = '';
      void revokeToken(token);
    };
  }, [lecture?.id, lecture?.videoUrl]);

  // Best-effort deterrence only: browser signals can be spoofed and may
  // occasionally produce false positives. The backend stores strikes.
  useEffect(() => {
    // Admin accounts are fully exempt from browser detection and logout.
    if (!lecture || profile?.role === 'admin') return;

    let active = true;
    const gateway = getLeoGateway(folder?.folderId || folder?.id, folder?.streamingGatewayUrl);
    securityTriggeredRef.current = false;

    const reportAndSignOut = async (reason: 'developer_tools' | 'unsupported_browser') => {
      if (!active || securityTriggeredRef.current || !gateway) return;
      securityTriggeredRef.current = true;
      videoRef.current?.pause();
      setStreamUrl('');
      setStreamError('Security check triggered. Signing out…');

      let message = reason === 'developer_tools'
        ? 'Developer tools detected. You have been signed out. If detected again, your account will be temporarily blocked.'
        : 'Unsupported download browser (1DM) detected. You have been signed out. If detected again, your account will be temporarily blocked.';

      try {
        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (accessToken) {
          const response = await fetch(`${gateway}/security/report`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ reason }),
          });
          const result = await response.json().catch(() => ({}));
          if (result.blocked) {
            message = 'Repeated developer-tools or unsupported-browser detection. Your LEO account has been blocked for 24 hours.';
          } else if (!response.ok) {
            message = 'A security check was triggered. Please sign in again and use a supported browser.';
          }
        }
      } catch {
        // Still sign out locally if the report cannot reach the gateway.
      }

      if (!active) return;
      window.alert(message);
      await supabase.auth.signOut();
      onClose();
    };

    const ua = navigator.userAgent.toLowerCase();
    if (/\b1dm(?:\+)?(?:\b|\s)|1dm browser|idm browser/.test(ua)) {
      void reportAndSignOut('unsupported_browser');
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const devtoolsShortcut =
        key === 'f12' ||
        (event.ctrlKey && event.shiftKey && ['i', 'j', 'c'].includes(key)) ||
        (event.metaKey && event.altKey && ['i', 'j', 'c'].includes(key));
      if (devtoolsShortcut) {
        event.preventDefault();
        event.stopPropagation();
        void reportAndSignOut('developer_tools');
      }
    };

    const onContextMenu = (event: MouseEvent) => event.preventDefault();
    const inspectSize = () => {
      const widthGap = Math.abs(window.outerWidth - window.innerWidth);
      const heightGap = Math.abs(window.outerHeight - window.innerHeight);
      if (widthGap > 280 || heightGap > 280) {
        void reportAndSignOut('developer_tools');
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('contextmenu', onContextMenu);
    const inspectTimer = window.setInterval(inspectSize, 1500);

    return () => {
      active = false;
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('contextmenu', onContextMenu);
      window.clearInterval(inspectTimer);
    };
  }, [lecture?.id, profile?.role]);

  if (!lecture || !folder) return null;

  // Identify the selected Telegram subject/topic.
  const currentTopic = (
    lecture.topic?.trim() ||
    lecture.chapter?.trim() ||
    ''
  );

  // Only show lectures belonging to the selected topic.
  const matchingChapter = folder.chapters.find(
    chapter => chapter.name.trim().toLowerCase() === currentTopic.toLowerCase()
  );

  const topicLectures = matchingChapter
    ? matchingChapter.lectures
    : folder.chapters
        .flatMap(chapter => chapter.lectures)
        .filter(item => {
          const itemTopic = (
            item.topic?.trim() ||
            item.chapter?.trim() ||
            ''
          );

          return itemTopic.toLowerCase() === currentTopic.toLowerCase();
        });

  // Never show unrelated lectures as a fallback.
  const playlistLectures = topicLectures.some(item => item.id === lecture.id)
    ? topicLectures
    : [lecture];

  const currentIndex = playlistLectures.findIndex(
    item => item.id === lecture.id
  );

  const prevLecture =
    currentIndex > 0
      ? playlistLectures[currentIndex - 1]
      : null;

  const nextLecture =
    currentIndex >= 0 && currentIndex < playlistLectures.length - 1
      ? playlistLectures[currentIndex + 1]
      : null;

  const speeds = [0.75, 1, 1.25, 1.5, 2];

  const handleSpeedChange = (speed: number) => {
    playClickSound(900, 'sine', 0.04);
    setPlaybackSpeed(speed);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/90 backdrop-blur-lg animate-in fade-in duration-200">
      <div className="relative w-full max-w-6xl max-h-[94vh] flex flex-col rounded-2xl border border-orange-500/40 bg-[var(--leo-surface)] shadow-2xl overflow-hidden glow-emerald">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-orange-950 bg-[var(--leo-deep)]">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-orange-950 text-amber-300 border border-orange-600/30">
              {folder.code}
            </span>

            <div className="truncate max-w-md sm:max-w-xl">
              <span className="text-[11px] font-mono text-amber-400 block">
                {folder.title}
              </span>

              <h2 className="text-sm sm:text-base font-bold text-white truncate font-cinzel">
                {lecture.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playClickSound();
              onClose();
            }}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors hover:bg-[var(--leo-panel)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--leo-accent)]"
            style={{
              color: 'var(--leo-accent-soft)',
              backgroundColor: 'var(--leo-surface-alt)',
              borderColor: 'color-mix(in srgb, var(--leo-accent) 45%, transparent)',
            }}
            aria-label="Back to subjects"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Back to Subjects</span>
            <span className="sm:hidden">Back</span>
          </button>
        </div>

        {/* Player Layout */}
        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden min-h-0">

          {/* Main Video */}
          <div className="flex-1 flex flex-col bg-black">
            <div className="relative w-full aspect-video bg-black flex items-center justify-center overflow-hidden border-b border-zinc-900">
              <style>{`
                /* Watermark appearance controls: edit these three values to customize it. */
                :root {
                  --leo-watermark-color: #252323;
                  --leo-watermark-opacity: 0.75;
                  --leo-watermark-background: rgba(216, 216, 216, 0.66);
                  --leo-watermark-backgroundopacity: 0.25;
                }
                .leo-video-watermark {
                  position: absolute;
                  z-index: 5;
                  pointer-events: none;
                  display: flex;
                  flex-direction: column;
                  gap: 2px;
                  max-width: 58%;
                  padding: 7px 10px;
                  border: 1px solid rgba(0, 0, 0, 0.22);
                  border-radius: 6px;
                  background: var(--leo-watermark-background);
                  color: var(--leo-watermark-color);
                  opacity: var(--leo-watermark-opacity);
                  backgroundopacity: var(--leo-watermark-backgroundopacity);
                  font: 700 12px/1.35 Arial, sans-serif;
                  letter-spacing: 0.1px;
                  text-shadow: none;
                  box-shadow: 0 1px 5px rgba(0, 0, 0, 0.18);
                  user-select: none;
                }
              `}</style>
              {streamUrl ? (
                <>
                <video
                  key={streamUrl}
                  ref={videoRef}
                  src={streamUrl}
                  controls
                  controlsList="nodownload noremoteplayback"
                  disablePictureInPicture
                  disableRemotePlayback
                  onContextMenu={event => event.preventDefault()}
                  autoPlay
                  playsInline
                  className="h-full w-full object-contain"
                  onLoadedMetadata={event => {
                    const restore = restorePlaybackRef.current;
                    if (restore) {
                      restorePlaybackRef.current = null;
                      try {
                        event.currentTarget.currentTime = restore.time;
                      } catch {
                        // Ignore a seek position outside the refreshed media range.
                      }
                      event.currentTarget.playbackRate = playbackSpeed;
                      if (restore.playing) event.currentTarget.play().catch(() => {});
                    } else {
                      event.currentTarget.playbackRate = playbackSpeed;
                    }
                  }}
                  onPlay={event => {
                    event.currentTarget.playbackRate = playbackSpeed;
                    setIsPlaying(true);
                  }}
                  onPause={() => setIsPlaying(false)}
                />
                <div className="leo-video-watermark" style={watermarkPositions[watermarkPosition]} aria-hidden="true">
                  <span>{profile?.full_name || 'LEO STUDENT'}</span>
                  <span>{profile?.email || ''}</span>
                </div>
                </>
              ) : (
                <div className="p-6 text-center text-sm text-amber-200">
                  {streamError || 'Preparing secure Telegram stream…'}
                </div>
              )}
            </div>

            {/* Video Controls Bar */}
            <div className="p-4 bg-[var(--leo-surface)] border-t border-orange-950 space-y-3">
              <div className="flex items-center gap-3 font-mono text-xs text-zinc-400">
                <span className="text-amber-400 font-semibold">
                  LIVE FILE
                </span>

                <div className="flex-1 text-zinc-500">
                  Native player controls are available above.
                </div>

                <span>{formatDuration(lecture.duration)}</span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono">

                {/* Play/Pause and Navigation */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      const video = document.querySelector(
                        'video'
                      );

                      if (video) {
                        if (video.paused) {
                          video.play().catch(() => {});
                        } else {
                          video.pause();
                        }
                      }

                      playClickSound();
                    }}
                    className="p-2 rounded-lg bg-orange-950 border border-orange-500/40 text-amber-300 hover:bg-orange-900 transition-colors"
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current" />
                    )}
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

                {/* Playback Speed */}
                <div className="flex items-center gap-1.5 bg-zinc-950 p-1 rounded-lg border border-zinc-800">
                  <span className="text-[10px] text-zinc-500 px-1 hidden sm:inline">
                    SPEED:
                  </span>

                  {speeds.map(speed => (
                    <button
                      key={speed}
                      onClick={() => {
                        handleSpeedChange(speed);

                        const video = document.querySelector('video');

                        if (video) {
                          video.playbackRate = speed;
                        }
                      }}
                      className={`px-2 py-0.5 rounded text-[11px] transition-all ${
                        playbackSpeed === speed
                          ? 'bg-orange-500 text-black font-bold'
                          : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                      }`}
                    >
                      {speed}x
                    </button>
                  ))}
                </div>

                {/* Complete and Notes */}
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
                    <span>
                      {isCompleted ? 'Completed' : 'Mark Complete'}
                    </span>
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

          {/* Right Sidebar */}
          <div className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-orange-950 bg-[var(--leo-surface)] flex flex-col max-h-72 lg:max-h-none">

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
                Playlist ({playlistLectures.length})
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
                  {playlistLectures.map((lec, idx) => {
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
                            ? 'border-orange-500/80 bg-orange-950/40 text-amber-300 shadow-[0_0_12px_color-mix(in_srgb,_var(--leo-accent)_20%,_transparent)]'
                            : 'border-zinc-900 bg-zinc-950/60 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/60 hover:border-zinc-800'
                        }`}
                      >
                        <span className="font-mono text-[11px] text-zinc-500 shrink-0 mt-0.5">
                          {String(idx + 1).padStart(2, '0')}
                        </span>

                        <div className="flex-1 min-w-0">
                          <h4 className="text-xs font-medium line-clamp-2">
                            {lec.title}
                          </h4>

                          <span className="text-[10px] font-mono text-zinc-500 block mt-1">
                            {formatDuration(lec.duration)}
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
                    onChange={e => setNotes(e.target.value)}
                    placeholder="Type key formulas, shortcuts or timestamp notes here..."
                    className="flex-1 w-full bg-black/80 border border-zinc-800 rounded-lg p-3 text-xs text-white placeholder-zinc-600 focus:outline-none focus:border-orange-500 font-mono resize-none min-h-[160px]"
                  />

                  <div className="text-[10px] font-mono text-amber-400/80 text-right">
                    Auto-saved in session
                  </div>
                </div>
              )}
            </div>

            {/* Sidebar Bottom */}
            <div className="p-3 border-t border-zinc-900 bg-[var(--leo-deep)] flex items-center justify-between text-xs font-mono text-zinc-400">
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
