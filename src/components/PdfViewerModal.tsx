import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { CourseFolder, NoteItem } from '../types';
import {
  X,
  Download,
  ZoomIn,
  ZoomOut,
  FileText,
  Check,
  Share2,
  ExternalLink,
  Code,
  Maximize,
  Minimize,
} from 'lucide-react';
import { playClickSound } from '../utils/audioFeedback';

interface PdfViewerModalProps {
  note: NoteItem | null;
  folder: CourseFolder | null;
  onClose: () => void;
}

type ExtendedNoteItem = NoteItem & {
  fileType?: 'pdf' | 'html' | string;
  mimeType?: string;
  fileName?: string;
  pages?: number;
  fileSize?: string;
};

export const PdfViewerModal = ({
  note,
  folder,
  onClose,
}: PdfViewerModalProps) => {
  const [zoomLevel, setZoomLevel] = useState(100);
  const [isCopied, setIsCopied] = useState(false);
  const [openSuccess, setOpenSuccess] = useState(false);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaError, setMediaError] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const viewerRef = useRef<HTMLDivElement>(null);

  const extendedNote = note as ExtendedNoteItem | null;
  const fileName = extendedNote?.fileName || '';
  const mimeType = (extendedNote?.mimeType || '').toLowerCase();
  const fileType = (extendedNote?.fileType || '').toLowerCase();

  const isHtml =
    fileType === 'html' ||
    mimeType.includes('text/html') ||
    mimeType.includes('application/xhtml+xml') ||
    fileName.toLowerCase().endsWith('.html') ||
    fileName.toLowerCase().endsWith('.htm');

  useEffect(() => {
    const syncFullscreen = () => {
      setIsFullscreen(document.fullscreenElement === viewerRef.current);
    };

    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  useEffect(() => {
    let live = true;
    setMediaUrl('');
    setMediaError('');

    const rawUrl = note?.downloadUrl || '';
    if (!rawUrl) {
      setMediaError('No document URL is available.');
      return () => { live = false; };
    }

    if (!rawUrl.startsWith('/media/')) {
      setMediaUrl(rawUrl);
      return () => { live = false; };
    }

    const gateway = (import.meta.env.VITE_LEO_GATEWAY_URL || '').replace(/\/$/, '');
    const parts = rawUrl.split('/').filter(Boolean);

    if (!gateway || parts.length !== 4) {
      setMediaError('Telegram streaming gateway is not configured correctly.');
      return () => { live = false; };
    }

    const [, batchId, chatId, messageId] = parts;

    const loadSecureMedia = async () => {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw new Error('Could not verify your LEO session.');

        const accessToken = data.session?.access_token;
        if (!accessToken) throw new Error('Please sign in again to view this document.');

        const response = await fetch(
          `${gateway}/media-ticket/${batchId}/${chatId}/${messageId}`,
          { method: 'GET', headers: { Authorization: `Bearer ${accessToken}` } }
        );

        let result: { url?: string; detail?: string } = {};
        try {
          result = await response.json();
        } catch {
          throw new Error('The media gateway returned an invalid response.');
        }

        if (!response.ok) {
          throw new Error(result.detail || 'Could not authorise this document.');
        }
        if (!result.url) throw new Error('The media gateway did not return a media URL.');

        if (live) setMediaUrl(result.url);
      } catch (error) {
        if (live) {
          setMediaError(
            error instanceof Error ? error.message : 'Document loading failed.'
          );
        }
      }
    };

    loadSecureMedia();
    return () => { live = false; };
  }, [note?.id, note?.downloadUrl]);

  if (!note || !folder) return null;

  const toggleFullscreen = async () => {
    playClickSound();
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await viewerRef.current?.requestFullscreen();
      }
    } catch {
      setMediaError('Fullscreen is not available in this browser or viewing context.');
    }
  };

  const handleOpenFile = () => {
    playClickSound(1200, 'sine', 0.05);
    if (!mediaUrl) return;

    // Open synchronously from the click to avoid popup blockers.
    window.open(mediaUrl, '_blank', 'noopener,noreferrer');
    setOpenSuccess(true);
    window.setTimeout(() => setOpenSuccess(false), 2500);
  };

  const handleShare = async () => {
    playClickSound();
    try {
      await navigator.clipboard.writeText(window.location.href);
      setIsCopied(true);
      window.setTimeout(() => setIsCopied(false), 2000);
    } catch {
      setMediaError('Could not copy the link. Please copy the page URL manually.');
    }
  };

  const zoomIn = () => {
    playClickSound();
    setZoomLevel(previous => Math.min(150, previous + 10));
  };

  const zoomOut = () => {
    playClickSound();
    setZoomLevel(previous => Math.max(75, previous - 10));
  };

  const handleClose = async () => {
    playClickSound();
    if (document.fullscreenElement) {
      try { await document.exitFullscreen(); } catch { /* ignore */ }
    }
    onClose();
  };

  const pdfViewerUrl = mediaUrl ? `${mediaUrl}#zoom=${zoomLevel}` : '';

  return (
    <div
      ref={viewerRef}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md animate-in fade-in duration-200 ${
        isFullscreen ? 'p-0' : 'p-2 sm:p-4'
      }`}
    >
      <div
        className={`relative flex w-full flex-col overflow-hidden border border-orange-500/40 bg-[#1f0d06] shadow-2xl glow-emerald ${
          isFullscreen
            ? 'h-[100dvh] max-h-none rounded-none'
            : 'h-[92dvh] max-h-[92dvh] max-w-6xl rounded-2xl'
        }`}
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-orange-950 bg-[#150703] px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="shrink-0 rounded-lg border border-orange-500/40 bg-orange-950 p-2 text-amber-400">
              {isHtml ? <Code className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <span className="block text-[10px] font-mono uppercase tracking-wider text-amber-400">
                {folder.faculty} • {folder.code}
              </span>
              <h2 className="line-clamp-1 text-sm font-bold text-white font-cinzel sm:text-base">
                {note.title}
              </h2>
              <span className="text-[9px] uppercase tracking-widest text-zinc-500">
                {isHtml ? 'HTML Document' : 'PDF Document'}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-300">
              <button type="button" onClick={zoomOut} className="p-0.5 hover:text-amber-400" title="Zoom Out" aria-label="Zoom Out">
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="px-1 text-[11px] text-zinc-400">{zoomLevel}%</span>
              <button type="button" onClick={zoomIn} className="p-0.5 hover:text-amber-400" title="Zoom In" aria-label="Zoom In">
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            <button type="button" onClick={handleShare} className="rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-zinc-400 hover:text-white" title="Copy Page Link" aria-label="Copy Page Link">
              {isCopied ? <Check className="h-4 w-4 text-amber-400" /> : <Share2 className="h-4 w-4" />}
            </button>

            <button type="button" onClick={toggleFullscreen} className="rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-zinc-400 hover:text-white" title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'} aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}>
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={handleOpenFile}
              disabled={!mediaUrl}
              className="flex items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-1.5 font-mono text-xs font-semibold text-black shadow-[0_0_12px_rgba(249,115,22,0.3)] transition-all hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isHtml ? <ExternalLink className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
              <span>{openSuccess ? 'Opened!' : isHtml ? 'Open HTML' : 'Open PDF'}</span>
            </button>

            <button type="button" onClick={handleClose} className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white" title="Close" aria-label="Close Viewer">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="relative min-h-0 flex-1 overflow-auto bg-[#040605]">
          {mediaError ? (
            <div className="flex min-h-full flex-col items-center justify-center gap-3 p-8 text-center">
              <FileText className="h-10 w-10 text-orange-400" />
              <p className="text-sm text-amber-200">{mediaError}</p>
              <p className="text-xs text-zinc-500">Close this viewer and reopen the document to try again.</p>
            </div>
          ) : !mediaUrl ? (
            <div className="flex min-h-full flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-400 border-t-transparent" />
              <p className="text-sm text-amber-200">Preparing secure Telegram document…</p>
              <p className="text-xs text-zinc-500">Please wait while LEO verifies your access.</p>
            </div>
          ) : isHtml ? (
            <div className="absolute inset-0 overflow-auto bg-white">
              <iframe
                key={mediaUrl}
                title={note.title || 'HTML document'}
                src={mediaUrl}
                className="block min-h-full w-full border-0 bg-white"
                style={{
                  height: '100%',
                  minHeight: '100%',
                  zoom: zoomLevel / 100,
                }}
                sandbox="allow-scripts allow-forms allow-popups allow-modals allow-downloads"
                referrerPolicy="no-referrer"
                allow="fullscreen"
                allowFullScreen
              />
            </div>
          ) : (
            <iframe
              key={pdfViewerUrl}
              title={note.title || 'PDF document'}
              src={pdfViewerUrl}
              className="h-full min-h-full w-full border-0 bg-white"
              allow="fullscreen"
              allowFullScreen
            />
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-orange-950 bg-[#150703] px-5 py-3 font-mono text-xs text-zinc-400">
          <span>
            {isHtml
              ? `HTML Document • File Size: ${extendedNote?.fileSize || 'Unknown'}`
              : `${extendedNote?.pages || 0} pages • File Size: ${extendedNote?.fileSize || 'Unknown'}`}
          </span>
          <span className="flex items-center gap-1 text-amber-400">
            <Check className="h-3.5 w-3.5" />
            {isHtml ? 'HTML Preview Ready' : 'PDF Viewer Ready'}
          </span>
        </div>
      </div>
    </div>
  );
};
