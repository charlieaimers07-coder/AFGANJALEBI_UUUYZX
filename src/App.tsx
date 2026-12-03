
import { useState, useEffect } from 'react';
import { CourseFolder } from './types';
import { World } from './data/worlds';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { Embers } from './components/Embers';
import { BatchPage } from './components/BatchPage';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import { PdfViewerModal } from './components/PdfViewerModal';
import { BookmarksDrawer } from './components/BookmarksDrawer';
import { HomePage } from './pages/HomePage';
import { WorldPage } from './pages/WorldPage';
import { useHashRoute, navigate } from './router';
import { toggleAudioMute, getAudioMuteState } from './utils/audioFeedback';
import { useAuth } from './context/AuthContext';
import { AuthPage } from './pages/AuthPage';
import { Loader2 } from 'lucide-react';
import { AdminPage } from './pages/AdminPage';
import { supabase } from './lib/supabase';

const loadList = (key: string, fallback: string[]): string[] => {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
};

export default function App() {
  const {
    user,
    profile,
    loading,
    profileLoading,
    profileError,
    refreshProfile,
    recoveryMode,
  } = useAuth();

  const path = useHashRoute();

  const [searchQuery, setSearchQuery] = useState('');
  const [showFolderSearch, setShowFolderSearch] = useState(false);

  const [isBookmarksOpen, setIsBookmarksOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(getAudioMuteState());

  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(
    () => loadList('LEO_bookmarks', [])
  );

  const [completedLectureIds, setCompletedLectureIds] = useState<string[]>(
    () => loadList('LEO_completed_lectures', [])
  );

  const [catalogue, setCatalogue] = useState<CourseFolder[] | null>(null);
  const [worlds, setWorlds] = useState<World[]>([]);

  // Load courses and folders from Supabase
  useEffect(() => {
    if (!user || !profile) {
      setCatalogue([]);
      setWorlds([]);
      return;
    }

    let alive = true;
    setCatalogue(null);

    (async () => {
      const [folderResult, batchResult] = await Promise.all([
        supabase.from('course_folders').select('*').order('name'),
        supabase.from('batches').select('*').order('title'),
      ]);

      if (!alive) return;

      if (folderResult.error || batchResult.error) {
        console.error(
          'Could not load LEO catalogue:',
          folderResult.error?.message || batchResult.error?.message
        );

        setCatalogue([]);
        setWorlds([]);
        return;
      }

      const folderRows = folderResult.data || [];

      const mappedWorlds: World[] = folderRows.map((f: any) => ({
        id: f.slug,
        name: f.name,
        subjects: '',
        blurb: f.description || '',
      }));

      const folderById = new Map(
        folderRows.map((f: any) => [f.id, f])
      );

      const mappedCourses: CourseFolder[] = (
        batchResult.data || []
      ).map((b: any) => {
        const parent: any = folderById.get(b.folder_id);

        return {
          id: b.id,
          folderId: b.folder_id,
          code: b.code || '',
          title: b.title || '',
          faculty: b.faculty || '',
          category: parent?.slug || b.category || 'uncategorized',
          categoryName: parent?.name || b.category_name || 'COURSES',
          description: b.description || '',
          tag: b.tag || '',
          badge: b.badge || undefined,
          accentColor: b.accent_color || 'emerald',
          imageUrl: b.image_url || undefined,
          totalLectures: Number(b.total_lectures || 0),
          totalNotes: Number(b.total_notes || 0),
          rating: Number(b.rating || 0),
          studentsEnrolled: b.students_enrolled || '0',
          telegramGroup: b.telegram_group || undefined,
          chapters: Array.isArray(b.chapters) ? b.chapters : [],
          notes: Array.isArray(b.notes) ? b.notes : [],
        };
      });

      setWorlds(mappedWorlds);
      setCatalogue(mappedCourses);
    })();

    return () => {
      alive = false;
    };
  }, [user?.id, profile?.role]);

  const availableCourses = catalogue || [];

  // Save bookmarks
  useEffect(() => {
    try {
      localStorage.setItem(
        'LEO_bookmarks',
        JSON.stringify(bookmarkedIds)
      );
    } catch {
      // Ignore storage errors
    }
  }, [bookmarkedIds]);

  // Save completed lectures
  useEffect(() => {
    try {
      localStorage.setItem(
        'LEO_completed_lectures',
        JSON.stringify(completedLectureIds)
      );
    } catch {
      // Ignore storage errors
    }
  }, [completedLectureIds]);

  const toggleBookmark = (id: string) => {
    setBookmarkedIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id]
    );
  };

  const toggleComplete = (id: string) => {
    setCompletedLectureIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id]
    );
  };

  // Route parsing
  const [, section, a, b] = path.split('/');

  const folder =
    section === 'batch' ||
    section === 'watch' ||
    section === 'notes'
      ? availableCourses.find((c) => c.id === a) ?? null
      : null;

  const lecture =
    section === 'watch' && folder
      ? folder.chapters
          .flatMap((c) => c.lectures)
          .find((l) => l.id === b) ?? null
      : null;

  const note =
    section === 'notes' && folder
      ? folder.notes.find((n) => n.id === b) ?? null
      : null;

  // Search handling
  const handleSearch = (q: string) => {
    setSearchQuery(q);

    if (q && !(section === '' || section === 'world')) {
      navigate('/');
    }
  };

  const closeFolderSearch = () => {
    setShowFolderSearch(false);
    setSearchQuery('');
  };

  // Hide folder search when navigating away from home
  useEffect(() => {
    if (section && section !== 'world') {
      setShowFolderSearch(false);
      setSearchQuery('');
    }
  }, [section]);

  const isBatchRoute =
    section === 'batch' ||
    section === 'watch' ||
    section === 'notes';

  // Loading
  if (
    loading ||
    profileLoading ||
    (user && !profile && !profileError) ||
    (user && catalogue === null)
  ) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-3 bg-[#1a0a05] text-amber-300">
        <Loader2 className="animate-spin" size={30} />
        <span className="font-mono text-xs tracking-wider">
          LOADING YOUR LEO PROFILE…
        </span>
      </div>
    );
  }

  // Profile error
  if (user && profileError) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#1a0a05] px-5 text-orange-50">
        <section className="w-full max-w-xl space-y-5 rounded-2xl border border-orange-900 bg-[#230d05] p-7 shadow-2xl">
          <h1 className="font-cinzel text-xl font-bold text-amber-300">
            ACCOUNT SETUP ISSUE
          </h1>

          <p className="text-sm leading-7 text-orange-100/80">
            {profileError}
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => void refreshProfile()}
              className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-black"
            >
              Retry
            </button>

            <button
              onClick={() => void supabase.auth.signOut()}
              className="rounded-lg border border-orange-700 px-4 py-2 text-sm"
            >
              Sign out
            </button>
          </div>

          <p className="text-xs text-orange-100/50">
            If this continues, open your browser Developer Tools →
            Console and share the red error message (hide any keys or tokens).
          </p>
        </section>
      </main>
    );
  }

  if (!user || recoveryMode) return <AuthPage />;

  if (section === 'admin') return <AdminPage />;

  return (
    <div className="min-h-screen text-zinc-100 flex flex-col font-sans selection:bg-orange-500 selection:text-black relative">

      <Embers />

      <div className="relative z-10 flex flex-col min-h-screen">

        <Navbar
          searchQuery={searchQuery}
          onSearchChange={handleSearch}
          bookmarksCount={bookmarkedIds.length}
          onOpenBookmarks={() => setIsBookmarksOpen(true)}
          isMuted={isMuted}
          onToggleMute={() => setIsMuted(toggleAudioMute())}
          showSearch={showFolderSearch}
          onCloseSearch={closeFolderSearch}
        />

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pb-6">

          {/* Home */}
          {(section === '' || section === undefined) && (
            <HomePage
              courses={availableCourses}
              worlds={worlds}
              searchQuery={searchQuery}
              bookmarkedIds={bookmarkedIds}
              onToggleBookmark={toggleBookmark}
              userId={user.id}
              onExploreFolders={setShowFolderSearch}
            />
          )}

          {/* World */}
          {section === 'world' && (
            <WorldPage
              worldId={a}
              worlds={worlds}
              courses={availableCourses}
              searchQuery={searchQuery}
              bookmarkedIds={bookmarkedIds}
              onToggleBookmark={toggleBookmark}
            />
          )}

          {/* Missing batch */}
          {isBatchRoute && !folder && (
            <div className="page-in py-20 text-center space-y-4">
              <p className="font-mono text-sm text-zinc-300">
                That batch was not found.
              </p>

              <a
                href="#/"
                className="text-amber-400 underline font-mono text-sm"
              >
                Back to home
              </a>
            </div>
          )}

          {/* Batch */}
          {isBatchRoute && folder && (
            <div className="pt-8">
              <BatchPage
                folder={folder}
                onClose={() => navigate(`/world/${folder.category}`)}
                onPlayLecture={(lec, f) =>
                  navigate(`/watch/${f.id}/${lec.id}`)
                }
                onOpenPdf={(n, f) =>
                  navigate(`/notes/${f.id}/${n.id}`)
                }
                completedLectureIds={completedLectureIds}
                onToggleCompleteLecture={toggleComplete}
              />
            </div>
          )}

        </main>

        <Footer />
      </div>

      {/* Video Player */}
      <VideoPlayerModal
        lecture={lecture}
        folder={folder}
        onClose={() => folder && navigate(`/batch/${folder.id}`)}
        onSelectLecture={(l) =>
          folder && navigate(`/watch/${folder.id}/${l.id}`)
        }
        isCompleted={
          lecture
            ? completedLectureIds.includes(lecture.id)
            : false
        }
        onToggleComplete={() =>
          lecture && toggleComplete(lecture.id)
        }
        onOpenPdfForBatch={() =>
          folder &&
          folder.notes.length > 0 &&
          navigate(`/notes/${folder.id}/${folder.notes[0].id}`)
        }
      />

      {/* PDF Viewer */}
      <PdfViewerModal
        note={note}
        folder={folder}
        onClose={() =>
          folder && navigate(`/batch/${folder.id}`)
        }
      />

      {/* Bookmarks */}
      <BookmarksDrawer
        isOpen={isBookmarksOpen}
        onClose={() => setIsBookmarksOpen(false)}
        bookmarkedFolders={availableCourses.filter((c) =>
          bookmarkedIds.includes(c.id)
        )}
        onOpenFolder={(f) => {
          setIsBookmarksOpen(false);
          navigate(`/batch/${f.id}`);
        }}
        onRemoveBookmark={toggleBookmark}
      />

    </div>
  );
}
