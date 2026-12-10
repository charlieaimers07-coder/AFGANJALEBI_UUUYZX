import { useState, useEffect } from 'react';
import { CourseFolder } from './types';
import { getLeoGateway } from './lib/gateway';
import { World } from './data/worlds';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { Embers } from './components/Embers';
import SnowFall from './components/SnowFall';
import { FairyLights, FestiveBar, FestiveFooter } from './components/Festive';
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
import WelcomePopup from './components/WelcomePopup';
import { PaymentPortal } from './components/PaymentPortal';
import { SecurityBlockNotice } from './components/SecurityBlockNotice';
import { MyPurchasedBatches } from './components/MyPurchasedBatches';

const AUTO_REFRESH_INTERVAL = 2 * 60 * 1000;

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

    // Welcome popup (login ke baad ek baar dikhega)
  const [showWelcome, setShowWelcome] = useState(false);

  useEffect(() => {
    if (loading) return; // auth abhi load ho raha hai, kuch mat karo

    if (!user) {
      // logout ho gaya, agle login par popup phir dikhega
      sessionStorage.removeItem('leo_welcome_seen');
      setShowWelcome(false);
      return;
    }

    if (!recoveryMode && !sessionStorage.getItem('leo_welcome_seen')) {
      setShowWelcome(true);
    }
  }, [loading, user?.id, recoveryMode]);

  const closeWelcome = () => {
    sessionStorage.setItem('leo_welcome_seen', '1');
    setShowWelcome(false);
  };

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
  const [purchasedBatchRows, setPurchasedBatchRows] = useState<Array<{ batch_id: string; expires_at: string | null; granted_at: string | null }>>([]);
  const [showPurchasedBatches, setShowPurchasedBatches] = useState(false);
  const [batchContent, setBatchContent] = useState<
    Record<string, { chapters: any[]; notes: any[] }>
  >({});
  const [contentLoading, setContentLoading] = useState(false);
  const [contentError, setContentError] = useState('');
  const [securityBlockedUntil, setSecurityBlockedUntil] = useState<string | null>(null);

  // Route parsing
  const [, section, a, b] = path.split('/');

  const isBatchRoute =
    section === 'batch' ||
    section === 'watch' ||
    section === 'notes';

  const isProtectedScreen =
    section === 'watch' ||
    section === 'notes' ||
    section === 'admin';

  // Automatic refresh.
  // Never reload while a lecture, PDF or admin screen is open.
  useEffect(() => {
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    let pendingRefresh = false;

    const safeToRefresh = () => {
      return (
        !isProtectedScreen &&
        document.visibilityState === 'visible'
      );
    };

    const refreshWhenSafe = () => {
      if (safeToRefresh()) {
        window.location.reload();
      } else {
        pendingRefresh = true;
      }
    };

    const scheduleRefresh = () => {
      refreshTimer = setTimeout(
        refreshWhenSafe,
        AUTO_REFRESH_INTERVAL
      );
    };

    const handleRouteChange = () => {
      if (pendingRefresh && safeToRefresh()) {
        window.location.reload();
      }
    };

    const handleVisibilityChange = () => {
      if (
        pendingRefresh &&
        document.visibilityState === 'visible' &&
        safeToRefresh()
      ) {
        window.location.reload();
      }
    };

    scheduleRefresh();

    window.addEventListener('hashchange', handleRouteChange);
    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange
    );

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);

      window.removeEventListener(
        'hashchange',
        handleRouteChange
      );

      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange
      );
    };
  }, [isProtectedScreen]);

  // Load courses and folders from Supabase
  useEffect(() => {
    if (!user || !profile) {
      setCatalogue([]);
      setWorlds([]);
      setBatchAccessIds([]);
      setPurchasedBatchRows([]);
      setBatchContent({});
      return;
    }

    let alive = true;
    setCatalogue(null);

    (async () => {
      const [folderResult, batchResult, accessResult] =
        await Promise.all([
          supabase
            .from('course_folders')
            .select('*')
            .order('name'),

          supabase
            .from('leo_batch_catalogue')
            .select(
              'id,folder_id,code,title,faculty,category,category_name,description,tag,badge,accent_color,image_url,delivery_type,access_type,total_lectures,total_notes,rating,students_enrolled,telegram_group,is_active'
            )
            .order('code'),

          profile.role === 'admin'
            ? Promise.resolve({
                data: [],
                error: null,
              } as any)
            : supabase
                .from('student_batch_access')
                .select('batch_id,expires_at,granted_at'),
        ]);

      if (!alive) return;

      if (
        folderResult.error ||
        batchResult.error ||
        accessResult.error
      ) {
        const technicalError =
          folderResult.error?.message ||
          batchResult.error?.message ||
          accessResult.error?.message ||
          'Unknown catalogue loading error';

        console.error(
          'LEO catalogue loading failed:',
          technicalError
        );

        setCatalogue([]);
        setWorlds([]);
        setBatchAccessIds([]);
        return;
      }

      const folderRows = folderResult.data || [];

      const mappedWorlds: World[] = folderRows.map(
        (f: any) => ({
          id: f.slug,
          name: f.name,
          subjects: '',
          blurb: f.description || '',
        })
      );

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
          streamingGatewayUrl: parent?.streaming_gateway_url || null,
          code: b.code || '',
          title: b.title || '',
          faculty: b.faculty || '',
          category:
            parent?.slug ||
            b.category ||
            'uncategorized',
          categoryName:
            parent?.name ||
            b.category_name ||
            'COURSES',
          description: b.description || '',
          tag: b.tag || '',
          badge: b.badge || undefined,
          accentColor: b.accent_color || 'emerald',
          imageUrl: b.image_url || undefined,
          deliveryType: b.delivery_type === 'Live' ? 'Live' : 'Recorded',
          accessType: b.access_type === 'Free' ? 'Free' : 'Paid',
          totalLectures: Number(b.total_lectures || 0),
          totalNotes: Number(b.total_notes || 0),
          rating: Number(b.rating || 0),
          studentsEnrolled: b.students_enrolled || '0',
          telegramGroup: b.telegram_group || undefined,

          // Private lecture/PDF payloads are fetched separately.
          chapters: [],
          notes: [],
        };
      });

      setWorlds(mappedWorlds);

      const accessRows = profile.role === 'admin' ? [] : (accessResult.data || []);
      setPurchasedBatchRows(accessRows.map((row: any) => ({
        batch_id: row.batch_id,
        expires_at: row.expires_at || null,
        granted_at: row.granted_at || null,
      })));
      const freeBatchIds = mappedCourses
        .filter((course) => course.accessType === 'Free')
        .map((course) => course.id);
      const approvedPaidBatchIds = accessRows
        .filter((row: any) => !row.expires_at || new Date(row.expires_at).getTime() > Date.now())
        .map((row: any) => row.batch_id);

      setBatchAccessIds(
        profile.role === 'admin'
          ? mappedCourses.map((course) => course.id)
          : [...new Set([...freeBatchIds, ...approvedPaidBatchIds])]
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

  const folder =
    section === 'batch' ||
    section === 'watch' ||
    section === 'notes'
      ? availableCourses.find((c) => c.id === a) ?? null
      : null;

  const hasBatchAccess = Boolean(
    folder &&
      (profile?.role === 'admin' ||
        batchAccessIds.includes(folder.id))
  );

  const checkSecurityBlock = async (): Promise<boolean> => {
    if (profile?.role === 'admin') return false;
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const api = getLeoGateway(folder?.folderId || folder?.id, folder?.streamingGatewayUrl);
      if (!token || !api) return false;
      const response = await fetch(`${api}/security/status`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) return false;
      const result = await response.json();
      if (result.blocked && result.blocked_until) {
        setSecurityBlockedUntil(result.blocked_until);
        return true;
      }
      setSecurityBlockedUntil(null);
      return false;
    } catch (error) {
      console.error('Could not check temporary security block:', error);
      return false;
    }
  };

  useEffect(() => {
    if (!user || profile?.role === 'admin' || !['watch', 'notes'].includes(section || '')) {
      setSecurityBlockedUntil(null);
      return;
    }
    let alive = true;
    void (async () => {
      const blocked = await checkSecurityBlock();
      if (!alive || !blocked) return;
    })();
    return () => { alive = false; };
  }, [user?.id, profile?.role, section, a, b]);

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
        {
          p_batch_id: folder.id,
        }
      );

      if (!alive) return;

      if (error || !data) {
        const technicalError =
          error?.message || 'No batch content returned';

        console.error(
          'LEO batch content loading failed:',
          technicalError
        );

        setContentError(technicalError);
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
  }, [
    isBatchRoute,
    folder?.id,
    hasBatchAccess,
    batchContent,
  ]);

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

  // Search handling
  const handleSearch = (q: string) => {
    setSearchQuery(q);

    if (q && !(section === '' || section === 'world' || section === 'courses')) {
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
      <div className="flex min-h-screen items-center justify-center gap-3 bg-[var(--leo-bg)] text-amber-300">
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
      <main className="flex min-h-screen items-center justify-center bg-[var(--leo-bg)] px-5 text-orange-50">
        <section className="w-full max-w-xl space-y-5 rounded-2xl border border-orange-900 bg-[var(--leo-panel-alt)] p-7 shadow-2xl">
          <h1 className="font-cinzel text-xl font-bold text-amber-300">
            ACCOUNT SETUP ISSUE
          </h1>

          <p className="text-sm leading-7 text-orange-100/80">
            We couldn't load your account right now.
            Please try again. If the problem continues,
            contact support.
          </p>

          {profile?.role === 'admin' && (
            <details className="rounded-lg border border-red-900/50 p-3">
              <summary className="cursor-pointer text-xs text-amber-400">
                Technical error (Admin only)
              </summary>

              <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-xs text-red-300">
                {profileError}
              </pre>
            </details>
          )}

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
        </section>
      </main>
    );
  }

  if (!user || recoveryMode) return <AuthPage />;

  if (section === 'admin') return <AdminPage />;

  return (
    <div className="min-h-screen text-zinc-100 flex flex-col font-sans selection:bg-orange-500 selection:text-black relative">
      <Embers />
      <SnowFall count={40} />
      {!isProtectedScreen && <FairyLights />}

      <div className="relative z-10 flex flex-col min-h-screen">
        <Navbar
          searchQuery={searchQuery}
          onSearchChange={handleSearch}
          bookmarksCount={bookmarkedIds.length}
          onOpenBookmarks={() => setIsBookmarksOpen(true)}
          isMuted={isMuted}
          onToggleMute={() =>
            setIsMuted(toggleAudioMute())
          }
          showSearch={showFolderSearch}
          onCloseSearch={closeFolderSearch}
          purchasedBatchesCount={purchasedBatchRows.length}
          onOpenPurchasedBatches={() => setShowPurchasedBatches(true)}
        />

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pb-6">
          <FestiveBar />

          {/* Home and Courses catalogue */}
          {(section === '' || section === undefined || section === 'courses') && (
            <HomePage
              courses={availableCourses}
              worlds={worlds}
              searchQuery={searchQuery}
              bookmarkedIds={bookmarkedIds}
              onToggleBookmark={toggleBookmark}
              userId={user.id}
              onExploreFolders={setShowFolderSearch}
              initialShowWorlds={section === 'courses'}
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

          {/* Locked batch: show the purchase portal with plans matching this batch only. */}
          {isBatchRoute && folder && !hasBatchAccess && (
            <PaymentPortal
              folder={folder}
              userId={user.id}
              onClose={() => navigate(`/world/${folder.category}`)}
            />
          )}

          {/* Content loading */}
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

          {/* Friendly error with admin diagnostics */}
          {isBatchRoute &&
            folder &&
            hasBatchAccess &&
            contentError && (
              <div className="page-in mx-auto max-w-2xl py-16 text-center">
                <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-6">
                  <p className="font-semibold text-red-300">
                    Failed to load batch content.
                  </p>

                  <p className="mt-2 text-sm text-zinc-400">
                    Please try again later. If the problem
                    continues, contact support.
                  </p>

                  {profile?.role === 'admin' && (
                    <details className="mt-5 text-left">
                      <summary className="cursor-pointer text-xs text-amber-400">
                        Technical error (Admin only)
                      </summary>

                      <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-lg bg-black/40 p-3 text-xs text-red-300">
                        {contentError}
                      </pre>
                    </details>
                  )}

                  <button
                    onClick={() => {
                      if (folder) {
                        setBatchContent((previous) => {
                          const updated = { ...previous };
                          delete updated[folder.id];
                          return updated;
                        });
                      }
                    }}
                    className="mt-5 rounded-lg border border-red-500/30 px-4 py-2 text-sm text-red-200 hover:bg-red-500/10"
                  >
                    Try again
                  </button>
                </div>
              </div>
            )}

          {/* Batch content */}
          {isBatchRoute &&
            activeFolder &&
            hasBatchAccess &&
            !contentLoading &&
            !contentError &&
            batchContent[folder!.id] && (
              <div className="pt-8">
                <BatchPage
                  folder={activeFolder}
                  onClose={() =>
                    navigate(
                      `/world/${activeFolder.category}`
                    )
                  }
                  onPlayLecture={async (lec, f) => {
                    if (await checkSecurityBlock()) return;
                    navigate(`/watch/${f.id}/${lec.id}`);
                  }}
                  onOpenPdf={async (n, f) => {
                    if (await checkSecurityBlock()) return;
                    navigate(`/notes/${f.id}/${n.id}`);
                  }}
                  completedLectureIds={completedLectureIds}
                  onToggleCompleteLecture={toggleComplete}
                />
              </div>
            )}
        </main>

        <FestiveFooter>
          <Footer />
        </FestiveFooter>
      </div>

      {securityBlockedUntil && (
        <SecurityBlockNotice
          blockedUntil={securityBlockedUntil}
          onClose={() => {
            setSecurityBlockedUntil(null);
            if (folder) navigate(`/batch/${folder.id}`);
          }}
        />
      )}

      {/* Video Player */}
      <VideoPlayerModal
        lecture={lecture}
        folder={hasBatchAccess && !securityBlockedUntil ? activeFolder : null}
        onClose={() =>
          folder && navigate(`/batch/${folder.id}`)
        }
        onSelectLecture={(l) =>
          folder &&
          navigate(`/watch/${folder.id}/${l.id}`)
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
          navigate(
            `/notes/${folder.id}/${activeFolder.notes[0].id}`
          )
        }
      />

      {/* PDF Viewer */}
      <PdfViewerModal
        note={note}
        folder={hasBatchAccess && !securityBlockedUntil ? activeFolder : null}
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

      {/* Purchased batch details */}
      {showPurchasedBatches && (
        <MyPurchasedBatches
          rows={purchasedBatchRows}
          courses={availableCourses}
          onClose={() => setShowPurchasedBatches(false)}
        />
      )}

      {/* Welcome popup */}
      {showWelcome && <WelcomePopup onClose={closeWelcome} />}
    </div>
  );
}
