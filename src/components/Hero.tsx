import { useState, useEffect } from 'react';
import { EMPIRE_QUOTES } from '../data/empireQuotes';
import { Sparkles, ChevronRight, Layers, FileText, Video } from 'lucide-react';
import { playClickSound } from '../utils/audioFeedback';

interface HeroProps {
  onScrollToFolders: () => void;
  totalCourses: number;
}

export const Hero = ({ onScrollToFolders, totalCourses }: HeroProps) => {
  const [quoteIndex, setQuoteIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setQuoteIndex((prev) => (prev + 1) % EMPIRE_QUOTES.length);
    }, 8000);
    return () => clearInterval(timer);
  }, []);

  const handleNextQuote = () => {
    playClickSound(900, 'sine', 0.04);
    setQuoteIndex((prev) => (prev + 1) % EMPIRE_QUOTES.length);
  };

  return (
    <div className="relative pt-8 pb-12 sm:pt-12 sm:pb-16 overflow-hidden rounded-3xl hero-photo border border-orange-500/30 shadow-[0_0_60px_-10px_rgba(249,115,22,0.5)]">
      {/* Background radial glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-4xl h-96 bg-radial-gradient pointer-events-none -z-10" />
      
      <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center space-y-6">
        
        {/* Subtle Welcome Badge */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-orange-500/30 bg-orange-950/40 backdrop-blur-sm text-xs font-mono text-amber-400">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
          <span>WELCOME TO LEO's PLATFORM</span>
          <span className="text-zinc-400">•</span>
          <span className="text-zinc-300">ONE PATH • DIFFERENT DESTINATIONS</span>
        </div>

        {/* The Iconic Headline */}
        <div className="space-y-2">
          <h1 className="font-cinzel text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-wider text-white">
            LEO <span className="text-amber-400 drop-shadow-[0_0_25px_rgba(249, 115, 22,0.5)]">WAR BEGINS</span>
          </h1>
          <p className="font-mono text-xs sm:text-sm tracking-widest text-amber-400/90 font-medium">
            SELECT YOUR LEARNING WORLD • CHOOSE YOUR FOLDER
          </p>
        </div>

        {/* LEO Quote Card with interactive cycle */}
        <div className="max-w-3xl mx-auto p-4 sm:p-5 rounded-2xl border border-orange-900/50 bg-[#1f0d06]/90 backdrop-blur-md shadow-xl text-left relative group">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 shrink-0 rounded-lg bg-orange-950 border border-orange-500/30 flex items-center justify-center text-amber-400 font-mono text-xs">
              "
            </div>
            <div className="space-y-1.5 flex-1">
              <p className="font-cinzel text-sm sm:text-base text-zinc-200 italic leading-relaxed">
                {EMPIRE_QUOTES[quoteIndex]}
              </p>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] font-mono text-amber-400 font-semibold tracking-wider">
                  LEO COMMAND PROTOCOL
                </span>
                <button
                  onClick={handleNextQuote}
                  className="text-[11px] font-mono text-zinc-400 hover:text-amber-300 transition-colors flex items-center gap-1"
                >
                  Next quote <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* CTA Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
          <button
            onClick={() => {
              playClickSound();
              onScrollToFolders();
            }}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-orange-500 text-black font-bold font-sans text-sm hover:bg-amber-400 transition-all shadow-[0_0_20px_rgba(249, 115, 22,0.35)] cursor-pointer group"
          >
            <span>Explore All Folders</span>
            <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </button>

        </div>

        {/* Quick Numbers Bar */}
        <div className="pt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-3xl mx-auto font-mono text-xs">
          <div className="p-3 rounded-xl border border-orange-950 bg-zinc-950/60 flex flex-col items-center">
            <span className="text-xl sm:text-2xl font-bold font-cinzel text-amber-400">{totalCourses}</span>
            <span className="text-[11px] text-zinc-300 flex items-center gap-1 mt-1">
              <Layers className="w-3 h-3 text-amber-400" /> Curated Batches
            </span>
          </div>

          <div className="p-3 rounded-xl border border-orange-950 bg-zinc-950/60 flex flex-col items-center">
            <span className="text-xl sm:text-2xl font-bold font-cinzel text-amber-400">800+</span>
            <span className="text-[11px] text-zinc-300 flex items-center gap-1 mt-1">
              <Video className="w-3 h-3 text-amber-400" /> Video Lectures
            </span>
          </div>

          <div className="p-3 rounded-xl border border-orange-950 bg-zinc-950/60 flex flex-col items-center">
            <span className="text-xl sm:text-2xl font-bold font-cinzel text-amber-400">450+</span>
            <span className="text-[11px] text-zinc-300 flex items-center gap-1 mt-1">
              <FileText className="w-3 h-3 text-amber-400" /> PDF Dossiers
            </span>
          </div>

          <div className="p-3 rounded-xl border border-orange-950 bg-zinc-950/60 flex flex-col items-center">
            <span className="text-xl sm:text-2xl font-bold font-cinzel text-amber-400">99.8%</span>
            <span className="text-[11px] text-zinc-300 flex items-center gap-1 mt-1">
              <Sparkles className="w-3 h-3 text-amber-400" /> Syllabus Coverage
            </span>
          </div>
        </div>

      </div>
    </div>
  );
};
