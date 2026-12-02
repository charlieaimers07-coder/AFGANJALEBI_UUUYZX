import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { CourseFolder, NoteItem } from '../types';
import { 
  X, Download, ZoomIn, ZoomOut, FileText, Check, 
  Shield, BookOpen, Share2 
} from 'lucide-react';
import { playClickSound } from '../utils/audioFeedback';

interface PdfViewerModalProps {
  note: NoteItem | null;
  folder: CourseFolder | null;
  onClose: () => void;
}

export const PdfViewerModal = ({ note, folder, onClose }: PdfViewerModalProps) => {
  const [zoomLevel, setZoomLevel] = useState(100);
  const [isCopied, setIsCopied] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [pdfUrl, setPdfUrl] = useState('');
  const [pdfError, setPdfError] = useState('');
  useEffect(() => {
    let live = true; setPdfUrl(''); setPdfError(''); const raw = note?.downloadUrl || '';
    if (!raw.startsWith('/media/')) { setPdfUrl(raw); return; }
    const gateway = (import.meta.env.VITE_LEO_GATEWAY_URL || '').replace(/\/$/, ''); const parts = raw.split('/').filter(Boolean);
    if (!gateway || parts.length !== 4) { setPdfError('Telegram streaming gateway is not configured.'); return; }
    (async () => { try { const { data } = await supabase.auth.getSession(); const response = await fetch(`${gateway}/media-ticket/${parts[1]}/${parts[2]}/${parts[3]}`, { headers: { Authorization: `Bearer ${data.session?.access_token || ''}` } }); const result = await response.json(); if (!response.ok) throw new Error(result.detail || 'Could not authorise this PDF.'); if (live) setPdfUrl(result.url); } catch (e) { if (live) setPdfError(e instanceof Error ? e.message : 'PDF loading failed.'); } })();
    return () => { live = false; };
  }, [note?.id, note?.downloadUrl]);

  if (!note || !folder) return null;

  const handleDownload = () => {
    playClickSound(1200, 'sine', 0.05);
    if (pdfUrl) window.open(pdfUrl, '_blank', 'noopener,noreferrer');
    setDownloadSuccess(true);
    setTimeout(() => setDownloadSuccess(false), 2500);
  };

  const handleShare = () => {
    playClickSound();
    navigator.clipboard.writeText(window.location.href);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl border border-orange-500/40 bg-[#1f0d06] shadow-2xl overflow-hidden glow-emerald">
        
        {/* Header Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-orange-950 bg-[#150703]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-orange-950 border border-orange-500/40 text-amber-400">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-mono text-amber-400 block uppercase tracking-wider">
                {folder.faculty} • {folder.code}
              </span>
              <h2 className="text-sm sm:text-base font-bold text-white font-cinzel line-clamp-1">
                {note.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Zoom Controls */}
            <div className="flex items-center gap-1 bg-zinc-950 px-2 py-1 rounded-lg border border-zinc-800 font-mono text-xs text-zinc-300">
              <button
                onClick={() => {
                  playClickSound();
                  setZoomLevel(prev => Math.max(75, prev - 10));
                }}
                className="hover:text-amber-400 p-0.5"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-1 text-[11px] text-zinc-400">{zoomLevel}%</span>
              <button
                onClick={() => {
                  playClickSound();
                  setZoomLevel(prev => Math.min(150, prev + 10));
                }}
                className="hover:text-amber-400 p-0.5"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Share / Copy */}
            <button
              onClick={handleShare}
              className="p-2 rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white"
              title="Share Link"
            >
              {isCopied ? <Check className="w-4 h-4 text-amber-400" /> : <Share2 className="w-4 h-4" />}
            </button>

            {/* Download Button */}
            <button
              onClick={handleDownload}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500 text-black font-semibold text-xs font-mono hover:bg-amber-400 transition-all shadow-[0_0_12px_rgba(249, 115, 22,0.3)] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloadSuccess ? 'Downloaded!' : 'Download PDF'}</span>
            </button>

            {/* Close */}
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
        </div>

        {/* PDF Reader Area */}
        <div className="flex-1 overflow-hidden bg-[#040605]">
          {pdfUrl ? <iframe title={note.title} src={pdfUrl} className="h-full min-h-[65vh] w-full bg-white" /> : <div className="p-8 text-center text-sm text-amber-200">{pdfError || 'Preparing secure Telegram PDF…'}</div>}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-orange-950 bg-[#150703] flex items-center justify-between text-xs font-mono text-zinc-400">
          <span>{note.pages} pages • File Size: {note.fileSize}</span>
          <span className="text-amber-400 flex items-center gap-1">
            <Check className="w-3.5 h-3.5" /> High-Resolution OCR Text Ready
          </span>
        </div>

      </div>
    </div>
  );
};
