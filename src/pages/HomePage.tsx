import { useState } from 'react';
import { ArrowRight, Folder } from 'lucide-react';
import { CourseFolder } from '../types';
import { World } from '../data/worlds';
import { Hero } from '../components/Hero';
import { CourseFolderCard } from '../components/CourseFolderCard';
import { playOpenSound } from '../utils/audioFeedback';
import { navigate } from '../router';

interface HomePageProps {
  courses: CourseFolder[];
  worlds: World[];
  searchQuery: string;
  bookmarkedIds: string[];
  onToggleBookmark: (id: string) => void;
}

export const HomePage = ({ courses, worlds, searchQuery, bookmarkedIds, onToggleBookmark }: HomePageProps) => {
  const [showWorlds, setShowWorlds] = useState(false);
  const q = searchQuery.trim().toLowerCase();
  const results = q
    ? courses.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.faculty.toLowerCase().includes(q) ||
          c.tag.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.chapters.some((ch) => ch.name.toLowerCase().includes(q) || ch.lectures.some((l) => l.title.toLowerCase().includes(q)))
      )
    : [];

  // Searching shows matching batches instead of the folder list.
  if (q) {
    return (
      <div className="page-in space-y-6 pt-8">
        <h2 className="font-cinzel text-2xl font-bold text-white">
          {results.length} result{results.length === 1 ? '' : 's'} for “{searchQuery}”
        </h2>
        {results.length === 0 ? (
          <p className="text-sm font-mono text-zinc-400">No batch matches. Try another word.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {results.map((f) => (
              <CourseFolderCard
                key={f.id}
                folder={f}
                onOpen={(x) => navigate(`/batch/${x.id}`)}
                isBookmarked={bookmarkedIds.includes(f.id)}
                onToggleBookmark={onToggleBookmark}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="page-in space-y-10 pt-6">
      <Hero
        totalCourses={courses.length}
        onScrollToFolders={() => {
          const next = !showWorlds;
          setShowWorlds(next);
          if (next) setTimeout(() => document.getElementById('worlds')?.scrollIntoView({ behavior: 'smooth' }), 60);
        }}
      />

      {showWorlds && (
      <section id="worlds" className="page-in space-y-4 scroll-mt-24">
        <h2 className="font-cinzel text-2xl sm:text-3xl font-black text-white tracking-wider">
          CHOOSE YOUR <span className="sunset-text">WORLD</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {worlds.map((w) => {
            const count = courses.filter((c) => c.category === w.id).length;
            return (
              <button
                key={w.id}
                onClick={() => {
                  playOpenSound();
                  navigate(`/world/${w.id}`);
                }}
                className="group text-left relative rounded-2xl border border-orange-900/70 bg-[#1f0d06]/80 p-6 backdrop-blur-md transition-all duration-300 hover:-translate-y-1.5 hover:border-orange-500/80 hover:shadow-[0_0_35px_rgba(249,115,22,0.35)] cursor-pointer overflow-hidden"
              >
                <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />
                <Folder className="w-8 h-8 text-amber-400 mb-4 group-hover:scale-110 transition-transform" />
                <h3 className="font-cinzel text-xl font-black text-white group-hover:text-amber-300 transition-colors">{w.name}</h3>
                <p className="mt-1 text-[10px] font-mono tracking-wider text-amber-400/90">{w.subjects || 'COURSE COLLECTION'}</p>
                <p className="mt-3 text-xs text-zinc-300 leading-relaxed">{w.blurb || 'Explore the batches in this course folder.'}</p>
                <div className="mt-5 flex items-center justify-between text-xs font-mono">
                  <span className="text-zinc-300">{count} {count === 1 ? 'folder' : 'folders'}</span>
                  <span className="flex items-center gap-1 text-amber-400 font-semibold group-hover:translate-x-1 transition-transform">
                    Open <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
      )}
    </div>
  );
};
