import { Send, Sparkles } from 'lucide-react';
import { playClickSound } from '../utils/audioFeedback';

export const Footer = () => {
  return (
    <footer className="mt-20 border-t border-orange-950/80 bg-[#150703] text-zinc-400 font-mono text-xs">
      {/* Top Banner */}
      <div className="border-b border-zinc-900 py-8 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <img src="/logo.jpg" alt="LEO logo" className="w-10 h-10 rounded-lg border border-orange-500/50 object-cover" />
          <div>
            <h3 className="font-cinzel text-base font-bold text-white tracking-widest">
              LEO ERA
            </h3>
            <p className="text-[11px] text-zinc-500">
              “Sabka Saath Sabka Vikas”
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <a
            href="https://t.me/LeoEra_03"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => playClickSound()}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-950/60 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-300 text-xs transition-all shadow-sm"
          >
            <Send className="w-3.5 h-3.5 text-cyan-400" />
            <span>Join Official Telegram Channel</span>
          </a>

        </div>
      </div>

      {/* Main Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="space-y-2">
          <h4 className="font-cinzel text-sm font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            About The Era
          </h4>
          <p className="text-zinc-500 leading-relaxed text-[11px] font-sans">
            LEO ERA is a study library built for competitive exam aspirants. Aggregating top faculties and independent educators under one ultra-fast interface.
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="font-cinzel text-sm font-bold text-white uppercase tracking-wider">
            Curated Faculties
          </h4>
          <ul className="space-y-1.5 text-[11px] text-zinc-400">
            <li>
              <a href="#/world/parmar" className="hover:text-amber-400 transition-colors">
                • Parmar Academy (GK & Maths)
              </a>
            </li>
            <li>
              <a href="#/world/careerwill" className="hover:text-amber-400 transition-colors">
                • Career Will (Abhinay & Piyush Sir)
              </a>
            </li>
            <li>
              <a href="#/world/other" className="hover:text-amber-400 transition-colors">
                • Aditya Ranjan & Abhas Saini
              </a>
            </li>
            <li>
              <a href="#/world/banking" className="hover:text-amber-400 transition-colors">
                • Banking & UPSC GS Foundation
              </a>
            </li>
          </ul>
        </div>

        <div className="space-y-2">
          <h4 className="font-cinzel text-sm font-bold text-white uppercase tracking-wider">
            Study Resources
          </h4>
          <ul className="space-y-1.5 text-[11px] text-zinc-400">
            <li>• Parmar 4.0 GK Master Flashcards</li>
            <li>• Aditya Ranjan Brahmastra Formulas</li>
            <li>• Abhinay Sir Ultra Calculation Sheet</li>
            <li>• Jaideep Sir 1500 Root Words Digest</li>
          </ul>
        </div>

      </div>

      {/* Copyright */}
      <div className="border-t border-zinc-900/80 py-4 px-4 text-center text-[10px] text-zinc-600 font-mono">
        © {new Date().getFullYear()} LEO ERA • ALL RIGHTS RESERVED • DESIGNED FOR STUDENTS & ASPIRANTS
      </div>
    </footer>
  );
};
