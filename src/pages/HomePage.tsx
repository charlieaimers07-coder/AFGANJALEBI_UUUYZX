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
  userId?: string;
  onExploreFolders: (visible: boolean) => void;
}

export const HomePage = ({
  courses,
  worlds,
  searchQuery,
  bookmarkedIds,
  onToggleBookmark,
  userId,
  onExploreFolders,
}: HomePageProps) => {
  const [showWorlds, setShowWorlds] = useState(false);

  // Calculate the statistics from the catalogue data supplied to this page.
  // These values recalculate automatically whenever the courses prop changes.
  const totalCourses = courses.length;

  const totalVideoLectures = courses.reduce(
    (batchTotal, course) =>
      batchTotal +
      (course.chapters || []).reduce(
        (chapterTotal, chapter) =>
          chapterTotal + (chapter.lectures || []).length,
        0
      ),
    0
  );

  // In this project, CourseFolder.notes contains the PDF dossier records.
  const totalPdfDossiers = courses.reduce(
    (batchTotal, course) => batchTotal + (course.notes || []).length,
    0
  );

  const q = searchQuery.trim().toLowerCase();

  const results = q
    ? courses.filter((course) => {
        const courseMatches =
          course.title.toLowerCase().includes(q) ||
          course.faculty.toLowerCase().includes(q) ||
          course.tag.toLowerCase().includes(q) ||
          course.code.toLowerCase().includes(q) ||
          course.description.toLowerCase().includes(q);

        const lectureMatches = course.chapters.some((chapter) =>
          chapter.name.toLowerCase().includes(q) ||
          chapter.lectures.some((lecture) =>
            lecture.title.toLowerCase().includes(q)
          )
        );

        const pdfMatches = course.notes.some((note) =>
          note.title.toLowerCase().includes(q) ||
          (note.topic || note.chapter || '').toLowerCase().includes(q)
        );

        return courseMatches || lectureMatches || pdfMatches;
      })
    : [];

  const handleExplore = () => {
    const next = !showWorlds;

    setShowWorlds(next);
    onExploreFolders(next);

    if (next) {
      setTimeout(() => {
        document
          .getElementById('worlds')
          ?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }
  };

  if (q) {
    return (
      <div className="page-in space-y-6 pt-8">
        <h2 className="font-cinzel text-2xl font-bold text-white">
          {results.length} result
          {results.length === 1 ? '' : 's'} for “{searchQuery}”
        </h2>

        {results.length === 0 ? (
          <p className="text-sm font-mono text-zinc-400">
            No batch matches. Try another word.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {results.map((folder) => (
              <CourseFolderCard
                key={folder.id}
                folder={folder}
                onOpen={(item) => navigate(`/batch/${item.id}`)}
                isBookmarked={bookmarkedIds.includes(folder.id)}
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
        totalCourses={totalCourses}
        totalVideoLectures={totalVideoLectures}
        totalPdfDossiers={totalPdfDossiers}
        userId={userId}
        onScrollToFolders={handleExplore}
      />

      {showWorlds && (
        <section
          id="worlds"
          className="page-in space-y-4 scroll-mt-24"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-cinzel text-2xl sm:text-3xl font-black text-white tracking-wider">
              CHOOSE YOUR{' '}
              <span className="sunset-text">WORLD</span>
            </h2>

            <button
              onClick={() => {
                setShowWorlds(false);
                onExploreFolders(false);
              }}
              className="text-xs font-mono text-zinc-400 hover:text-amber-400 transition-colors"
            >
              CLOSE FOLDERS
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {worlds.map((world) => {
              const count = courses.filter(
                (course) => course.category === world.id
              ).length;

              return (
                <button
                  key={world.id}
                  onClick={() => {
                    playOpenSound();
                    navigate(`/world/${world.id}`);
                  }}
                  className="group text-left relative rounded-2xl border border-orange-900/70 bg-[#1f0d06]/80 p-6 backdrop-blur-md transition-all duration-300 hover:-translate-y-1.5 hover:border-orange-500/80 hover:shadow-[0_0_35px_rgba(249,115,22,0.35)] cursor-pointer overflow-hidden"
                >
                  <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />

                  <Folder className="w-8 h-8 text-amber-400 mb-4 group-hover:scale-110 transition-transform" />

                  <h3 className="font-cinzel text-xl font-black text-white group-hover:text-amber-300 transition-colors">
                    {world.name}
                  </h3>

                  <p className="mt-1 text-[10px] font-mono tracking-wider text-amber-400/90">
                    {world.subjects || 'COURSE COLLECTION'}
                  </p>

                  <p className="mt-3 text-xs text-zinc-300 leading-relaxed">
                    {world.blurb || 'Explore the batches in this course folder.'}
                  </p>

                  <div className="mt-5 flex items-center justify-between text-xs font-mono">
                    <span className="text-zinc-300">
                      {count} {count === 1 ? 'folder' : 'folders'}
                    </span>

                    <span className="flex items-center gap-1 text-amber-400 font-semibold group-hover:translate-x-1 transition-transform">
                      Open
                      <ArrowRight className="w-3.5 h-3.5" />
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
