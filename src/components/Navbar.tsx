import { useState, useEffect, useRef } from 'react';
import {
  Search,
  Bookmark,
  Volume2,
  VolumeX,
  Clock,
  LogOut,
  ShieldCheck,
  X,
  Headset,
  Send,
  ExternalLink,
  PackageCheck,
  Maximize,
  Minimize,
} from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import { useLiveClock } from '../hooks/useLiveClock';
import { playClickSound } from '../utils/audioFeedback';
import { ThemeSwitcher } from './ThemeSwitcher';

const CONTACT_OPTIONS = [
  {
    label: 'Telegram',
    desc: 'Jitna Mann Baat Karlo',
    href: 'https://t.me/LeooSupportbot',
    icon: Send,
  },
];

interface NavbarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  bookmarksCount: number;
  onOpenBookmarks: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  showSearch: boolean;
  onCloseSearch: () => void;
  purchasedBatchesCount: number;
  onOpenPurchasedBatches: () => void;
}

export const Navbar = ({
  searchQuery,
  onSearchChange,
  bookmarksCount,
  onOpenBookmarks,
  isMuted,
  onToggleMute,
  showSearch,
  onCloseSearch,
  purchasedBatchesCount,
  onOpenPurchasedBatches,
}: NavbarProps) => {
  const { time } = useLiveClock();
  const { signOut, profile } = useAuth();

    const [showContact, setShowContact] = useState(false);
  const contactRef = useRef<HTMLDivElement>(null);

  const [isFullscreen, setIsFullscreen] = useState(false);
const [fsSupported, setFsSupported] = useState(false);

useEffect(() => {
  const el = document.documentElement as any;
  setFsSupported(!!(el.requestFullscreen || el.webkitRequestFullscreen));

  const onChange = () => {
    const d = document as any;
    setIsFullscreen(!!(document.fullscreenElement || d.webkitFullscreenElement));
  };

  document.addEventListener('fullscreenchange', onChange);
  document.addEventListener('webkitfullscreenchange', onChange);
  onChange();

  return () => {
    document.removeEventListener('fullscreenchange', onChange);
    document.removeEventListener('webkitfullscreenchange', onChange);
  };
}, []);

const toggleFullscreen = async () => {
  playClickSound();
  const d = document as any;
  const el = document.documentElement as any;
  try {
    if (document.fullscreenElement || d.webkitFullscreenElement) {
      await (document.exitFullscreen?.() ?? d.webkitExitFullscreen?.());
    } else {
      await (el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.());
    }
  } catch (err) {
    console.error('Fullscreen error:', err);
  }
};

  useEffect(() => {
    if (!showContact) return;

    const onClickOutside = (e: MouseEvent) => {
      if (contactRef.current && !contactRef.current.contains(e.target as Node)) {
        setShowContact(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowContact(false);
    };

    document.addEventListener('mousedown', onClickOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [showContact]);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-orange-950/60 bg-[var(--leo-bg)]/90 backdrop-blur-xl">

      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 sm:py-0 min-h-[56px] sm:min-h-[72px] flex flex-wrap items-center justify-between gap-x-4 gap-y-2">

        {/* LEO Brand */}
        <div className="flex items-center gap-3">
          <a href="#/" className="flex items-center gap-2.5 group">
            <img
              src="/logo.jpg"
              alt="LEO logo"
              className="w-9 h-9 sm:w-11 sm:h-11 rounded-lg border border-orange-500/60 object-cover group-hover:shadow-[0_0_18px_color-mix(in_srgb,_var(--leo-accent)_60%,_transparent)] transition-all"
            />

            <div className="flex flex-col">
              <div className="flex items-center gap-1.5">
                <span className="font-cinzel font-black tracking-[0.2em] text-sm sm:text-base text-white group-hover:text-amber-400 transition-colors">
                  LEO
                </span>

                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-orange-500/15 text-amber-400 border border-orange-500/30">
                  ERA
                </span>
              </div>

              <span className="text-[10px] font-mono tracking-widest text-zinc-300 whitespace-nowrap">
                SABKA SAATH, SABKA VIKAS
              </span>
            </div>
          </a>
        </div>

        {/* Desktop Search - only after Explore All Folders */}
        {showSearch && (
          <div className="hidden md:flex items-center flex-1 max-w-md mx-4 animate-in fade-in duration-300">
            <div className="relative w-full">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />

              <input
                type="text"
                autoFocus
                placeholder="Search batches, subjects, lectures, PDFs..."
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                className="w-full bg-zinc-950/80 border border-orange-900/40 rounded-xl pl-10 pr-10 py-2.5 text-xs text-white placeholder-zinc-400 focus:outline-none focus:border-orange-500/70 focus:ring-1 focus:ring-orange-500/50 transition-all font-mono"
              />

              <button
                onClick={onCloseSearch}
                aria-label="Close search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Right Actions */}
        <div className="flex w-full sm:w-auto items-center justify-between sm:justify-end gap-1 sm:gap-3">

          {/* Live Clock */}
          <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg border border-orange-900/40 bg-zinc-950/80 font-mono text-xs">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-orange-500"></span>
            </span>

            <Clock className="w-3.5 h-3.5 text-amber-400" />

            <span className="text-zinc-200">
              {time || '00:00:00'}
            </span>

            <span className="text-[10px] text-amber-400/80 font-semibold uppercase">
              LIVE
            </span>
          </div>

          <ThemeSwitcher />

          {/* Purchased batches */}
          {profile?.role !== 'admin' && (
            <button
              onClick={() => {
                playClickSound();
                onOpenPurchasedBatches();
              }}
              className="relative flex items-center gap-1.5 rounded-lg border border-orange-900/40 bg-zinc-950/80 p-2 text-zinc-300 transition-colors hover:border-orange-600/50 hover:text-amber-300 sm:px-3"
              title="My Purchased Batches"
              aria-label="My Purchased Batches"
            >
              <PackageCheck className="h-4 w-4" />
              <span className="hidden xl:inline font-mono text-xs"></span>
              {purchasedBatchesCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-orange-500 px-1 font-mono text-[10px] font-bold text-black">
                  {purchasedBatchesCount}
                </span>
              )}
            </button>
          )}

          {/* Bookmarks */}
          <button
            onClick={() => {
              playClickSound();
              onOpenBookmarks();
            }}
            className="relative p-2 rounded-lg border border-orange-900/40 bg-zinc-950/80 text-zinc-400 hover:text-amber-300 hover:border-orange-600/50 transition-colors"
            title="Saved Folders & Notes"
          >
            <Bookmark className="w-4 h-4" />

            {bookmarksCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-orange-500 text-[10px] font-bold text-black font-mono">
                {bookmarksCount}
              </span>
            )}
          </button>

          {/* Admin */}
          {profile?.role === 'admin' && (
            <button
              onClick={() => {
                window.location.hash = '/admin';
              }}
              className="p-2 rounded-lg border border-amber-700/40 bg-amber-950/30 text-amber-300 hover:border-amber-500 transition-colors"
              title="Admin panel"
              aria-label="Admin panel"
            >
              <ShieldCheck className="w-4 h-4" />
            </button>
          )}
          
          {/* Contact Admin */}
          <div className="sm:relative" ref={contactRef}>
            <button
              onClick={() => {
                playClickSound();
                setShowContact((v) => !v);
              }}
              className={`flex items-center gap-1.5 p-2 sm:px-3 rounded-lg border bg-zinc-950/80 transition-colors font-mono text-xs ${
                showContact
                  ? 'border-orange-500/70 text-amber-300'
                  : 'border-orange-900/40 text-zinc-400 hover:text-amber-300 hover:border-orange-600/50'
              }`}
              title="Contact Admin"
              aria-label="Contact Admin"
              aria-expanded={showContact}
            >
              <Headset className="w-4 h-4" />
              <span className="hidden sm:inline">Contact Admin</span>
            </button>

            {showContact && (
              <div className="absolute right-2 sm:right-0 top-full mt-2 w-64 max-w-[85vw] z-50 rounded-xl border border-orange-900/50 bg-zinc-950 p-2 shadow-[0_8px_30px_rgba(0,0,0,0.5)] animate-in fade-in slide-in-from-top-1 duration-150">
                <div className="flex items-center justify-between px-2 pt-1 pb-2">
                  <span className="font-mono text-[10px] tracking-widest text-amber-400">
                    CONTACT ADMIN
                  </span>
                  <button
                    onClick={() => setShowContact(false)}
                    aria-label="Close"
                    className="text-zinc-500 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex flex-col gap-1">
                  {CONTACT_OPTIONS.map(({ label, desc, href, icon: Icon }) => (
                    <a
                      key={label}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        playClickSound();
                        setShowContact(false);
                      }}
                      className="group flex items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-orange-950/40 transition-colors"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-orange-500/15 text-amber-400">
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-xs font-semibold text-white">{label}</span>
                        <span className="block text-[10px] font-mono text-zinc-400 truncate">{desc}</span>
                      </span>
                      <ExternalLink className="w-3 h-3 text-zinc-600 group-hover:text-amber-300" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
          
          {/* Sign Out */}
          <button
            onClick={() => {
              void signOut();
            }}
            className="p-2 rounded-lg border border-orange-900/40 bg-zinc-950/80 text-zinc-400 hover:text-red-300 hover:border-red-700/50 transition-colors"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>

          {/* Fullscreen */}
          {fsSupported && (
          <button
            onClick={() => {
              void toggleFullscreen();
            }}
            className={`p-2 rounded-lg border transition-colors ${
              isFullscreen
                ? 'border-orange-500/70 bg-orange-950/40 text-amber-300'
                : 'border-orange-900/40 bg-zinc-950/80 text-zinc-400 hover:text-amber-300 hover:border-orange-600/50'
            }`}
            title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Enter Fullscreen'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          >
            {isFullscreen ? (
              <Minimize className="w-4 h-4" />
            ) : (
              <Maximize className="w-4 h-4" />
            )}
          </button>
          )}
          
          {/* Audio */}
          <button
            onClick={() => {
              onToggleMute();
              playClickSound();
            }}
            className={`p-2 rounded-lg border transition-colors ${
              isMuted
                ? 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-zinc-300'
                : 'border-orange-900/40 bg-orange-950/40 text-amber-400 hover:text-amber-300 shadow-[0_0_10px_color-mix(in_srgb,_var(--leo-accent)_20%,_transparent)]'
            }`}
            title={
              isMuted
                ? 'Sound SFX Muted (Click to enable)'
                : 'Sound SFX Enabled (Click to mute)'
            }
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>

        </div>
      </div>

      {/* Mobile Search - only after Explore All Folders */}
      {showSearch && (
        <div className="md:hidden px-4 pb-3 animate-in fade-in duration-300">
          <div className="relative w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />

            <input
              type="text"
              autoFocus
              placeholder="Search batches, subjects, lectures, PDFs..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full bg-zinc-950 border border-orange-900/40 rounded-xl pl-10 pr-10 py-3 text-xs text-white placeholder-zinc-400 focus:outline-none focus:border-orange-500 font-mono"
            />

            <button
              onClick={onCloseSearch}
              aria-label="Close search"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
