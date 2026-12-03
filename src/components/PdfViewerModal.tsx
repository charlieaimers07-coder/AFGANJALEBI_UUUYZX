import { useEffect, useState } from 'react';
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
} from 'lucide-react';
import { playClickSound } from '../utils/audioFeedback';

interface PdfViewerModalProps {
  note: NoteItem | null;
  folder: CourseFolder | null;
  onClose: () => void;
}

// Extra metadata is saved by the Telegram importer.
// The intersection keeps this component compatible with projects
// where these optional properties have not yet been added to NoteItem.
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

  const isPdf = !isHtml;

  useEffect(() => {
    let live = true;

    setMediaUrl('');
    setMediaError('');

    const rawUrl = note?.downloadUrl || '';

    if (!rawUrl) {
      setMediaError('No document URL is available.');
      return;
    }

    // Non-Telegram URLs can be loaded directly.
    if (!rawUrl.startsWith('/media/')) {
      setMediaUrl(rawUrl);
      return;
    }

    const gateway = (
      import.meta.env.VITE_LEO_GATEWAY_URL || ''
    ).replace(/\/$/, '');

    const parts = rawUrl.split('/').filter(Boolean);

    if (!gateway || parts.length !== 4) {
      setMediaError(
        'Telegram streaming gateway is not configured correctly.'
      );
      return;
    }

    const [, batchId, chatId, messageId] = parts;

    const loadSecureMedia = async () => {
      try {
        const { data, error: sessionError } =
          await supabase.auth.getSession();

        if (sessionError) {
          throw new Error('Could not verify your LEO session.');
        }

        const accessToken = data.session?.access_token;

        if (!accessToken) {
          throw new Error('Please sign in again to view this document.');
        }

        const response = await fetch(
          `${gateway}/media-ticket/${batchId}/${chatId}/${messageId}`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          }
        );

        let result: {
          url?: string;
          detail?: string;
        } = {};

        try {
          result = await response.json();
        } catch {
          throw new Error('The media gateway returned an invalid response.');
        }

        if (!response.ok) {
          throw new Error(
            result.detail || 'Could not authorise this document.'
          );
        }

        if (!result.url) {
          throw new Error('The media gateway did not return a media URL.');
        }

        if (live) {
          setMediaUrl(result.url);
        }
      } catch (error) {
        if (live) {
          setMediaError(
            error instanceof Error
              ? error.message
              : 'Document loading failed.'
          );
        }
      }
    };

    loadSecureMedia();

    return () => {
      live = false;
    };
  }, [note?.id, note?.downloadUrl]);

  if (!note || !folder) {
    return null;
  }

  const handleOpenFile = () => {
    playClickSound(1200, 'sine', 0.05);

    if (!mediaUrl) {
      return;
    }

    window.open(
      mediaUrl,
      '_blank',
      'noopener,noreferrer'
    );

    setOpenSuccess(true);

    window.setTimeout(() => {
      setOpenSuccess(false);
    }, 2500);
  };

  const handleShare = async () => {
    playClickSound();

    try {
      await navigator.clipboard.writeText(window.location.href);
      setIsCopied(true);

      window.setTimeout(() => {
        setIsCopied(false);
      }, 2000);
    } catch {
      setMediaError(
        'Could not copy the link. Please copy the page URL manually.'
      );
    }
  };

  const zoomIn = () => {
    playClickSound();
    setZoomLevel((previous) => Math.min(150, previous + 10));
  };

  const zoomOut = () => {
    playClickSound();
    setZoomLevel((previous) => Math.max(75, previous - 10));
  };

  const handleClose = () => {
    playClickSound();
    onClose();
  };

  const pdfViewerUrl = mediaUrl
    ? `${mediaUrl}#zoom=${zoomLevel}`
    : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl border border-orange-500/40 bg-[#1f0d06] shadow-2xl overflow-hidden glow-emerald">

        {/* Header Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-orange-950 bg-[#150703]">

          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-orange-950 border border-orange-500/40 text-amber-400 shrink-0">
              {isHtml ? (
                <Code className="w-4 h-4" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
            </div>

            <div className="min-w-0">
              <span className="text-[10px] font-mono text-amber-400 block uppercase tracking-wider">
                {folder.faculty} • {folder.code}
              </span>

              <h2 className="text-sm sm:text-base font-bold text-white font-cinzel line-clamp-1">
                {note.title}
              </h2>

              <span className="text-[9px] text-zinc-500 uppercase tracking-widest">
                {isHtml ? 'HTML Document' : 'PDF Document'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">

            {/* Zoom Controls */}
            <div className="flex items-center gap-1 bg-zinc-950 px-2 py-1 rounded-lg border border-zinc-800 font-mono text-xs text-zinc-300">

              <button
                type="button"
                onClick={zoomOut}
                className="hover:text-amber-400 p-0.5"
                title="Zoom Out"
                aria-label="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>

              <span className="px-1 text-[11px] text-zinc-400">
                {zoomLevel}%
              </span>

              <button
                type="button"
                onClick={zoomIn}
                className="hover:text-amber-400 p-0.5"
                title="Zoom In"
                aria-label="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>

            </div>

            {/* Share / Copy */}
            <button
              type="button"
              onClick={handleShare}
              className="p-2 rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white"
              title="Copy Page Link"
              aria-label="Copy Page Link"
            >
              {isCopied ? (
                <Check className="w-4 h-4 text-amber-400" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
            </button>

            {/* Open Document */}
            <button
              type="button"
              onClick={handleOpenFile}
              disabled={!mediaUrl}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500 text-black font-semibold text-xs font-mono hover:bg-amber-400 transition-all shadow-[0_0_12px_rgba(249,115,22,0.3)] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isHtml ? (
                <ExternalLink className="w-3.5 h-3.5" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}

              <span>
                {openSuccess
                  ? 'Opened!'
                  : isHtml
                    ? 'Open HTML'
                    : 'Open PDF'}
              </span>
            </button>

            {/* Close */}
            <button
              type="button"
              onClick={handleClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              title="Close"
              aria-label="Close Viewer"
            >
              <X className="w-5 h-5" />
            </button>

          </div>
        </div>

        {/* Document Viewer Area */}
        <div className="flex-1 min-h-[65vh] overflow-auto bg-[#040605] relative">

          {mediaError ? (
            <div className="min-h-[65vh] flex flex-col items-center justify-center gap-3 p-8 text-center">
              <FileText className="w-10 h-10 text-orange-400" />

              <p className="text-sm text-amber-200">
                {mediaError}
              </p>

              <p className="text-xs text-zinc-500">
                Close this viewer and reopen the document to try again.
              </p>
            </div>
          ) : !mediaUrl ? (
            <div className="min-h-[65vh] flex flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="w-8 h-8 border-2 border-orange-400 border-t-transparent rounded-full animate-spin" />

              <p className="text-sm text-amber-200">
                Preparing secure Telegram document…
              </p>

              <p className="text-xs text-zinc-500">
                Please wait while LEO verifies your access.
              </p>
            </div>
          ) : isHtml ? (
            <div className="w-full min-h-[65vh] overflow-auto bg-white">
              <iframe
                key={mediaUrl}
                title={note.title || 'HTML document'}
                src={mediaUrl}
                className="block border-0 bg-white"
                style={{
                  width: `${10000 / zoomLevel}%`,
                  height: `${10000 / zoomLevel}%`,
                  minHeight: '65vh',
                  transform: `scale(${zoomLevel / 100})`,
                  transformOrigin: 'top left',
                }}
                sandbox="allow-scripts"
                referrerPolicy="no-referrer"
                allow="fullscreen"
              />
            </div>
          ) : (
            <iframe
              key={pdfViewerUrl}
              title={note.title || 'PDF document'}
              src={pdfViewerUrl}
              className="h-full min-h-[65vh] w-full bg-white border-0"
              allow="fullscreen"
            />
          )}

        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-orange-950 bg-[#150703] flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-zinc-400">

          <span>
            {isHtml
              ? `HTML Document • File Size: ${note.fileSize || 'Unknown'}`
              : `${note.pages || 0} pages • File Size: ${note.fileSize || 'Unknown'}`}
          </span>

          <span className="text-amber-400 flex items-center gap-1">
            <Check className="w-3.5 h-3.5" />

            {isHtml
              ? 'Sandboxed HTML Preview'
              : 'PDF Viewer Ready'}
          </span>

        </div>

      </div>
    </div>
  );
};
