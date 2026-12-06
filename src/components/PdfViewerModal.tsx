import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { getLeoGateway } from '../lib/gateway';
import { CourseFolder, NoteItem } from '../types';
import {
  ArrowLeft, Download, ZoomIn, ZoomOut, FileText, Check, Share2,
  ExternalLink, Code, Maximize, Minimize,
} from 'lucide-react';
import { playClickSound } from '../utils/audioFeedback';

interface PdfViewerModalProps {
  note: NoteItem | null;
  folder: CourseFolder | null;
  onClose: () => void;
}

type MediaTicketResponse = {
  url?: string;
  detail?: string;
  message?: string;
};

export const PdfViewerModal = ({ note, folder, onClose }: PdfViewerModalProps) => {
  const [zoomLevel, setZoomLevel] = useState(100);
  const [isCopied, setIsCopied] = useState(false);
  const [openSuccess, setOpenSuccess] = useState(false);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaError, setMediaError] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const viewerRef = useRef<HTMLDivElement>(null);

  const fileName = (note?.fileName || '').toLowerCase();
  const mimeType = (note?.mimeType || '').toLowerCase();
  const fileType = (note?.fileType || '').toLowerCase();
  const isHtml =
    fileType === 'html' ||
    mimeType.includes('text/html') ||
    mimeType.includes('application/xhtml+xml') ||
    fileName.endsWith('.html') ||
    fileName.endsWith('.htm');

  useEffect(() => {
    const syncFullscreen = () => {
      setIsFullscreen(document.fullscreenElement === viewerRef.current);
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  useEffect(() => {
    let live = true;
    const controller = new AbortController();

    setMediaUrl('');
    setMediaError('');
    setZoomLevel(100);

    const rawUrl = note?.downloadUrl || '';
    if (!rawUrl) {
      setMediaError('No document URL is available.');
      return () => {
        live = false;
        controller.abort();
      };
    }

    // Non-Telegram files continue to open directly.
    if (!rawUrl.startsWith('/media/')) {
      setMediaUrl(rawUrl);
      return () => {
        live = false;
        controller.abort();
      };
    }

    const gateway = getLeoGateway(folder?.folderId || folder?.id, folder?.streamingGatewayUrl);
    const mediaPath = rawUrl.split('?')[0].split('#')[0];
    const parts = mediaPath.split('/').filter(Boolean);

    if (!gateway || parts.length !== 4) {
      setMediaError('Telegram streaming gateway is not configured correctly.');
      return () => {
        live = false;
        controller.abort();
      };
    }

    const [, batchId, chatId, messageId] = parts;

    const getAccessToken = async (forceRefresh = false): Promise<string> => {
      if (forceRefresh) {
        const { data, error } = await supabase.auth.refreshSession();
        if (error) throw new Error('Your LEO login has expired. Please sign in again.');
        const refreshedToken = data.session?.access_token;
        if (!refreshedToken) {
          throw new Error('Could not refresh your LEO login. Please sign in again.');
        }
        return refreshedToken;
      }

      const { data, error } = await supabase.auth.getSession();
      if (error) throw new Error('Could not read your LEO login session.');

      const session = data.session;
      if (!session?.access_token) {
        return getAccessToken(true);
      }

      // Refresh shortly before expiry so the backend does not receive an old token.
      const expiresAt = session.expires_at;
      if (expiresAt && expiresAt * 1000 <= Date.now() + 60_000) {
        return getAccessToken(true);
      }

      return session.access_token;
    };

    const requestMediaTicket = async (token: string): Promise<Response> => {
      return fetch(
        `${gateway}/media-ticket/${encodeURIComponent(batchId)}/${encodeURIComponent(chatId)}/${encodeURIComponent(messageId)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
          cache: 'no-store',
          signal: controller.signal,
        }
      );
    };

    const loadSecureMedia = async () => {
      try {
        let token = await getAccessToken();
        let response = await requestMediaTicket(token);

        // A stale/revoked access token can sometimes remain in the browser session.
        // Refresh it once and retry the ticket request.
        if (response.status === 401) {
          token = await getAccessToken(true);
          response = await requestMediaTicket(token);
        }

        const result = await response.json().catch(() => ({})) as MediaTicketResponse;

        if (!response.ok) {
          const detail = result.detail || result.message;
          if (response.status === 401) {
            throw new Error(
              detail || 'LEO could not verify your login. Please sign out and sign in again.'
            );
          }
          if (response.status === 403) {
            throw new Error(
              detail || 'Your LEO account does not currently have access to this batch.'
            );
          }
          throw new Error(detail || `Could not authorise this document (HTTP ${response.status}).`);
        }

        if (!result.url) {
          throw new Error('The media gateway did not return a media URL.');
        }

        if (live) setMediaUrl(result.url);
      } catch (error) {
        if (!live || (error instanceof DOMException && error.name === 'AbortError')) return;

        setMediaError(
          error instanceof Error ? error.message : 'Document loading failed.'
        );
      }
    };

    loadSecureMedia();

    return () => {
      live = false;
      controller.abort();
    };
  }, [note?.id, note?.downloadUrl]);

  useEffect(() => {
    if (!note) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && document.fullscreenElement) {
        document.exitFullscreen().catch(() => undefined);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [note]);

  if (!note || !folder) return null;

  const toggleFullscreen = async () => {
    playClickSound();
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await viewerRef.current?.requestFullscreen();
    } catch {
      setMediaError('Fullscreen could not start. Try opening the document in a new tab.');
    }
  };

  const handleOpenFile = () => {
    playClickSound(1200, 'sine', 0.05);
    if (!mediaUrl) return;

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

  const close = async () => {
    playClickSound();
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Browser may already have exited fullscreen.
      }
    }
    onClose();
  };

  const pdfUrl = mediaUrl ? `${mediaUrl}#zoom=${zoomLevel}` : '';

  return (
    <div
      ref={viewerRef}
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-black/85 backdrop-blur-md ${
        isFullscreen ? 'p-0' : 'p-2 sm:p-4'
      }`}
    >
      <section
        className={`relative flex min-h-0 w-full flex-col overflow-hidden border border-orange-500/40 bg-[var(--leo-surface)] shadow-2xl ${
          isFullscreen ? 'h-[100dvh] max-h-none rounded-none' : 'h-[94dvh] max-h-[94dvh] max-w-6xl rounded-2xl'
        }`}
      >
        <header className="z-10 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-orange-950 bg-[var(--leo-deep)] px-4 py-3 sm:px-5">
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
              <button
                type="button"
                onClick={() => setZoomLevel(v => Math.max(75, v - 10))}
                className="p-0.5 hover:text-amber-400"
                aria-label="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="px-1 text-[11px] text-zinc-400">{zoomLevel}%</span>
              <button
                type="button"
                onClick={() => setZoomLevel(v => Math.min(150, v + 10))}
                className="p-0.5 hover:text-amber-400"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleShare}
              className="rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-zinc-400 hover:text-white"
              title="Copy page link"
            >
              {isCopied ? <Check className="h-4 w-4 text-amber-400" /> : <Share2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-zinc-400 hover:text-white"
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={handleOpenFile}
              disabled={!mediaUrl}
              className="flex items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-1.5 font-mono text-xs font-semibold text-black hover:bg-amber-400 disabled:opacity-40"
            >
              {isHtml ? <ExternalLink className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
              {openSuccess ? 'Opened!' : isHtml ? 'Open HTML' : 'Open PDF'}
            </button>

            <button
              type="button"
              onClick={close}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors hover:bg-[var(--leo-panel)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--leo-accent)]"
              style={{
                color: 'var(--leo-accent-soft)',
                backgroundColor: 'var(--leo-surface-alt)',
                borderColor: 'color-mix(in srgb, var(--leo-accent) 45%, transparent)',
              }}
              title="Back to subjects"
              aria-label="Back to subjects"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Back to Subjects</span>
              <span className="sm:hidden">Back</span>
            </button>
          </div>
        </header>

        <main className="relative min-h-0 flex-1 overflow-hidden bg-white">
          {mediaError ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
              <FileText className="h-10 w-10 text-orange-400" />
              <p className="text-sm text-amber-200">{mediaError}</p>
              <p className="text-xs text-zinc-500">
                Close the viewer and reopen the document to retry.
              </p>
            </div>
          ) : !mediaUrl ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-400 border-t-transparent" />
              <p className="text-sm text-amber-200">Preparing secure Telegram document…</p>
            </div>
          ) : isHtml ? (
            <iframe
              key={mediaUrl}
              title={note.title || 'HTML document'}
              src={mediaUrl}
              className="absolute inset-0 block h-full w-full border-0 bg-white"
              style={{ width: '100%', height: '100%', zoom: zoomLevel / 100 }}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"
              referrerPolicy="no-referrer"
              allow="fullscreen"
              allowFullScreen
            />
          ) : (
            <iframe
              key={pdfUrl}
              title={note.title || 'PDF document'}
              src={pdfUrl}
              className="absolute inset-0 block h-full w-full border-0 bg-white"
              allow="fullscreen"
              allowFullScreen
            />
          )}
        </main>

        <footer className="z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-orange-950 bg-[var(--leo-deep)] px-5 py-3 font-mono text-xs text-zinc-400">
          <span>
            {isHtml
              ? `HTML Document • File Size: ${note.fileSize || 'Unknown'}`
              : `${note.pages || 0} pages • File Size: ${note.fileSize || 'Unknown'}`}
          </span>
          <span className="flex items-center gap-1 text-amber-400">
            <Check className="h-3.5 w-3.5" />
            {isHtml ? 'Interactive HTML Preview' : 'PDF Viewer Ready'}
          </span>
        </footer>
      </section>
    </div>
  );
};
