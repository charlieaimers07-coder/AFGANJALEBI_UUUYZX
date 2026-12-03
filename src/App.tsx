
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
import { Loader2, ShieldCheck } from 'lucide-react';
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
  const [batchAccessIds, setBatchAccessIds] = useState<string[]>([]);
  const [batchContent, setBatchContent] = useState<
    Record<string, { chapters: any[]; notes: any[] }>
  >({});
  const [contentLoading, setContentLoading] = useState(false);
  const [contentError, setContentError] = useState('');

  // Automatic refresh state
  const [pendingAutoRefresh, setPendingAutoRefresh] = useState(false);

  // Load courses and folders from Supabase
  useEffect(() => {
    if (!user || !profile) {
      setCatalogue([]);
      setWorlds([]);
      setBatchAccessIds([]);
      setBatchContent({});
      return;
    }

    let alive = true;
    setCatalogue(null);

    (async () => {
      const [folderResult, batchResult, accessResult] = await Promise.all([
        supabase.from('course_folders').select('*').order('name'),

        supabase
          .from('batches')
          .select(
            'id,folder_id,code,title,faculty,category,category_name,description,tag,badge,accent_color,image_url,total_lectures,total_notes,rating,students_enrolled,telegram_group,is_active'
          )
          .order('title'),

        profile?.role === 'admin'
          ? Promise.resolve({ data: [], error: null } as any)
          : supabase.from('student_batch_access').select('batch_id'),
      ]);

      if (!alive) return;

      if (folderResult.error || batchResult.error || accessResult.error) {
        console.error(
          'Could not load LEO catalogue:',
          folderResult.error?.message ||
            batchResult.error?.message ||
            accessResult.error?.message
        );

        setCatalogue([]);
        setWorlds([]);
        setBatchAccessIds([]);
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

          // Private lecture/PDF payloads are fetched separately
          // through a protected RPC.
          chapters: [],
          notes: [],
        };
      });

      setWorlds(mappedWorlds);

      setBatchAccessIds(
        profile?.role === 'admin'
          ? mappedCourses.map((c) => c.id)
          : (accessResult.data || []).map((row: any) => row.batch_id)
      );

      setBatchContent({});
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

  const isBatchRoute =
    section === 'batch' ||
    section === 'watch' ||
    section === 'notes';

  const folder =
    section === 'batch' || section === 'watch' || section === 'notes'
      ? availableCourses.find((c) => c.id === a) ?? null
      : null;

  const hasBatchAccess = Boolean(
    folder &&
      (profile?.role === 'admin' || batchAccessIds.includes(folder.id))
  );

  const activeFolder = folder
    ? {
        ...folder,
        ...(batchContent[folder.id] || {
          chapters: [],
          notes: [],
        }),
      }
    : null;

  // Load protected batch content
  useEffect(() => {
    if (
      !isBatchRoute ||
      !folder ||
      !hasBatchAccess ||
      batchContent[folder.id]
    ) {
      return;
    }

    let alive = true;

    setContentLoading(true);
    setContentError('');

    (async () => {
      const { data, error } = await supabase.rpc(
        'leo_get_batch_content',
        { p_batch_id: folder.id }
      );

      if (!alive) return;

      if (error || !data) {
        setContentError(
          error?.message || 'Could not load this batch content.'
        );
      } else {
        setBatchContent((previous) => ({
          ...previous,
          [folder.id]: {
            chapters: Array.isArray(data.chapters)
              ? data.chapters
              : [],
            notes: Array.isArray(data.notes)
              ? data.notes
              : [],
          },
        }));
      }

      setContentLoading(false);
    })();

    return () => {
      alive = false;
    };
  }, [isBatchRoute, folder?.id, hasBatchAccess, batchContent]);

  const lecture =
    section === 'watch' && activeFolder
      ? activeFolder.chapters
          .flatMap((c) => c.lectures || [])
          .find((l) => l.id === b) ?? null
      : null;

  const note =
    section === 'notes' && activeFolder
      ? activeFolder.notes.find((n) => n.id === b) ?? null
      : null;

  // =====================================================
  // LEO AUTOMATIC WEBSITE UPDATE SYSTEM
  // =====================================================

  useEffect(() => {
    if (!user || recoveryMode) return;

    const isProtectedScreen = () => {
      const currentPath = window.location.hash.replace(/^#/, '');
      const currentSection = currentPath.split('/')[1] || '';

      // Never automatically reload while:
      // 1. A video lecture is open
      // 2. A PDF is open
      // 3. Admin panel is open

      return ['watch', 'notes', 'admin'].includes(currentSection);
    };

    const checkForRefresh = () => {
      // Don't refresh while the tab is hidden.
      if (document.visibilityState !== 'visible') return;

      if (isProtectedScreen()) {
        // Keep the update pending until the protected screen is closed.
        setPendingAutoRefresh(true);
        return;
      }

      // Safe screen: refresh the latest deployed website.
      window.location.reload();
    };

    // Check every 5 minutes.
    const refreshTimer = window.setInterval(
      checkForRefresh,
      2 * 60 * 1000
    );

    // Check again when the user returns to the website.
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;

      if (pendingAutoRefresh && !isProtectedScreen()) {
        window.location.reload();
      }
    };

    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange
    );

    return () => {
      window.clearInterval(refreshTimer);

      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange
      );
    };
  }, [user?.id, recoveryMode, pendingAutoRefresh]);

  // Apply a pending update after leaving the lecture, PDF or admin screen.
  useEffect(() => {
    const protectedSections = ['watch', 'notes', 'admin'];

    if (
      pendingAutoRefresh &&
      !protectedSections.includes(section || '')
    ) {
      window.location.reload();
    }
  }, [pendingAutoRefresh, section]);

  // =====================================================
  // END AUTOMATIC WEBSITE UPDATE SYSTEM
  // =====================================================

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

          {/* Batch access restriction */}
          {isBatchRoute && folder && !hasBatchAccess && (
            <div className="page-in mx-auto max-w-2xl py-20 text-center">
              <div className="rounded-2xl border border-amber-500/30 bg-[#1f0d06]/90 p-8 shadow-2xl">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-300">
                  <ShieldCheck className="h-7 w-7" />
                </div>

                <p className="font-mono text-[11px] tracking-[0.25em] text-amber-400">
                  LEO BATCH ACCESS
                </p>

                <h2 className="mt-2 font-cinzel text-2xl font-bold text-white">
                  {folder.title}
                </h2>

                <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-zinc-300">
                  This batch is visible in the catalogue, but its lectures
                  and PDF materials are locked. Contact the LEO administrator
                  to request access.
                </p>

                <div className="mt-6 inline-flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-950/40 px-4 py-2 text-xs font-mono text-amber-300">
                  <ShieldCheck className="h-4 w-4" />
                  ACCESS NOT GRANTED
                </div>

                <div className="mt-7">
                  <button
                    onClick={() => navigate(`/world/${folder.category}`)}
                    className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-200 hover:border-amber-500/50"
                  >
                    Back to batches
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Batch loading */}
          {isBatchRoute &&
            folder &&
            hasBatchAccess &&
            contentLoading && (
              <div className="flex min-h-[45vh] items-center justify-center gap-3 text-amber-300">
                <Loader2 className="animate-spin" size={26} />
                <span className="font-mono text-xs">
                  LOADING AUTHORISED BATCH CONTENT…
                </span>
              </div>
            )}

          {/* Batch error */}
          {isBatchRoute &&
            folder &&
            hasBatchAccess &&
            contentError && (
              <div className="page-in mx-auto max-w-2xl py-16 text-center text-sm text-red-300">
                {contentError}
              </div>
            )}

          {/* Batch content */}
          {isBatchRoute &&
            activeFolder &&
            hasBatchAccess &&
            !contentLoading &&
            !contentError &&
            batchContent[folder.id] && (
              <div className="pt-8">
                <BatchPage
                  folder={activeFolder}
                  onClose={() =>
                    navigate(`/world/${activeFolder.category}`)
                  }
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
        folder={hasBatchAccess ? activeFolder : null}
        onClose={() =>
          folder && navigate(`/batch/${folder.id}`)
        }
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
          activeFolder?.notes.length &&
          navigate(`/notes/${folder.id}/${activeFolder.notes[0].id}`)
        }
      />

      {/* PDF Viewer */}
      <PdfViewerModal
        note={note}
        folder={hasBatchAccess ? activeFolder : null}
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
