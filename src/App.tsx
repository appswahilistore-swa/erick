import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Bell,
  Compass,
  Download,
  Home,
  Search,
  User as UserIcon,
} from 'lucide-react';
import {
  AppSettings,
  Category,
  DownloadRecord,
  FavoriteItem,
  Movie,
  NotificationItem,
  PlaybackSession,
  SubscriptionRecord,
  UserProfile,
  ViewingHistoryItem,
} from './types/cinema';
import {
  auth,
  completeGoogleRedirectSignIn,
  isAdminEmail,
  isOfflineError,
  isPermissionDeniedError,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './lib/firebase';
import {
  cleanupUserStaleRecords,
  DEFAULT_APP_SETTINGS,
  deleteDownloadRecord,
  ensureUserDocument,
  recordDownloadActivity,
  submitSubscriptionRequest,
  subscribeAppSettings,
  subscribeCategories,
  subscribeFavorites,
  subscribeMovies,
  subscribeNotifications,
  subscribeUserDownloads,
  subscribeUserProfile,
  subscribeUserSubscriptions,
  subscribeViewingHistory,
  toggleFavorite,
  updateUserPhone,
} from './lib/cinemaService';
import {
  hasActiveCinemaPass,
  resolveAsyncMediaUrl,
  triggerDeviceDownload,
} from './lib/mediaUtils';
import { HomeView } from './components/HomeView';
import { BrowseView } from './components/BrowseView';
import { DownloadsView } from './components/DownloadsView';
import { ProfileView } from './components/ProfileView';
import { MovieDetailModal } from './components/MovieDetailModal';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import { NotificationsModal } from './components/NotificationsModal';
import { AdminDashboardModal } from './components/AdminDashboardModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

type TabRoute = 'home' | 'browse' | 'downloads' | 'profile';

const READ_NOTIFS_KEY = 'wm_read_notifications_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabRoute>('home');
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Catalog & Global State
  const [movies, setMovies] = useState<Movie[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<
    'permission-denied' | 'offline' | 'error' | null
  >(null);
  const [catalogRefreshTick, setCatalogRefreshTick] = useState(0);

  // User-scoped State
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [viewingHistory, setViewingHistory] = useState<ViewingHistoryItem[]>([]);
  const [downloads, setDownloads] = useState<DownloadRecord[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);

  // Browse Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [contentTypeFilter, setContentTypeFilter] = useState<
    'all' | 'movie' | 'series'
  >('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [djFilter, setDjFilter] = useState('All');
  const [qualityFilter, setQualityFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'newest' | 'rating' | 'az' | 'downloads'>(
    'newest'
  );
  const [focusSearchTrigger, setFocusSearchTrigger] = useState(false);

  // Overlays & Modals
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [playbackSession, setPlaybackSession] =
    useState<PlaybackSession | null>(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAdminDashboard, setShowAdminDashboard] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [readNotifIds, setReadNotifIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(READ_NOTIFS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 2800);
  };

  // Boot Firestore connection test & Auth listener
  const [userDocReady, setUserDocReady] = useState(false);

  useEffect(() => {
    testFirestoreConnection();
    completeGoogleRedirectSignIn();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setUserDocReady(false);
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        await ensureUserDocument(user);
        setUserDocReady(true);
      } else {
        setMovies([]);
        setUserProfile(null);
        setFavorites([]);
        setViewingHistory([]);
        setDownloads([]);
        setSubscriptions([]);
        setNotifications([]);
        setCategories([]);
        setSettings(DEFAULT_APP_SETTINGS);
        setShowAdminDashboard(false);
        setUserDocReady(true);
      }
    });
    return unsub;
  }, []);

  const isVerifiedAdmin = Boolean(
    userDocReady && authUser?.emailVerified && isAdminEmail(authUser.email)
  );

  // Movies Catalog Listener (re-subscribes whenever authUser changes or user retries)
  useEffect(() => {
    if (!authReady) return;
    if (authUser && !userDocReady) return;
    setLoadingCatalog(true);
    setCatalogError(null);
    const unsubMovies = subscribeMovies(
      isVerifiedAdmin,
      Boolean(authUser),
      (list) => {
        setMovies(list);
        setCatalogError(null);
        setLoadingCatalog(false);
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          setCatalogError('permission-denied');
        } else if (isOfflineError(err)) {
          setCatalogError('offline');
        } else {
          setCatalogError('error');
        }
        setLoadingCatalog(false);
      }
    );
    return () => unsubMovies();
  }, [authReady, authUser?.uid, userDocReady, isVerifiedAdmin, catalogRefreshTick]);

  // Settings, Categories & Notifications Listeners (available on boot & refreshed on auth)
  useEffect(() => {
    if (!authReady) return;
    if (authUser && !userDocReady) return;
    const unsubCategories = subscribeCategories(
      isVerifiedAdmin,
      Boolean(authUser),
      setCategories
    );
    const unsubSettings = subscribeAppSettings(setSettings);
    const unsubNotifications = subscribeNotifications(
      authUser?.uid || null,
      isVerifiedAdmin,
      setNotifications
    );

    return () => {
      unsubCategories();
      unsubSettings();
      unsubNotifications();
    };
  }, [authReady, authUser?.uid, userDocReady, isVerifiedAdmin, catalogRefreshTick]);

  // User-scoped Listeners
  useEffect(() => {
    if (!authUser || !userDocReady) return;
    const uid = authUser.uid;
    const unsubProfile = subscribeUserProfile(uid, setUserProfile);
    const unsubFavs = subscribeFavorites(uid, setFavorites);
    const unsubHist = subscribeViewingHistory(uid, setViewingHistory);
    const unsubDl = subscribeUserDownloads(uid, setDownloads);
    const unsubSubs = subscribeUserSubscriptions(uid, setSubscriptions);

    return () => {
      unsubProfile();
      unsubFavs();
      unsubHist();
      unsubDl();
      unsubSubs();
    };
  }, [authUser?.uid, userDocReady]);

  // Deep link (?movie={id}) support
  useEffect(() => {
    if (movies.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const movieId = params.get('movie');
    if (movieId) {
      const found = movies.find((m) => m.id === movieId);
      if (found) setSelectedMovie(found);
    }
  }, [movies]);

  const publishedMovies = useMemo(
    () => movies.filter((m) => m.isPublished),
    [movies]
  );

  const availableMovieIdSet = useMemo(
    () => new Set(publishedMovies.map((m) => m.id)),
    [publishedMovies]
  );

  // Clear or refresh selectedMovie & playbackSession if deleted/unpublished remotely
  useEffect(() => {
    if (selectedMovie) {
      const fresh = publishedMovies.find((m) => m.id === selectedMovie.id);
      if (!fresh) {
        setSelectedMovie(null);
        showToast('This title was removed from the catalog.');
      } else if (fresh !== selectedMovie) {
        setSelectedMovie(fresh);
      }
    }
    if (playbackSession) {
      const freshPlaying = publishedMovies.find(
        (m) => m.id === playbackSession.movie.id
      );
      if (!freshPlaying) {
        setPlaybackSession(null);
        showToast('Playback stopped because this title was removed.');
      }
    }
  }, [publishedMovies, selectedMovie, playbackSession]);

  // Never surface notifications pointing to deleted/unpublished movies
  const visibleNotifications = useMemo(() => {
    if (loadingCatalog && movies.length === 0) {
      return notifications.filter((n) => !n.movieId);
    }
    return notifications.filter(
      (n) => !n.movieId || availableMovieIdSet.has(n.movieId)
    );
  }, [notifications, availableMovieIdSet, loadingCatalog, movies.length]);

  const unreadCount = useMemo(
    () => visibleNotifications.filter((n) => !readNotifIds.includes(n.id)).length,
    [visibleNotifications, readNotifIds]
  );

  const favoriteIdSet = useMemo(
    () => new Set(favorites.map((f) => f.movieId)),
    [favorites]
  );

  const handleMarkAllNotificationsRead = () => {
    const allIds = Array.from(
      new Set([...readNotifIds, ...visibleNotifications.map((n) => n.id)])
    );
    setReadNotifIds(allIds);
    try {
      localStorage.setItem(READ_NOTIFS_KEY, JSON.stringify(allIds));
    } catch {
      // Ignore storage quota issues
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      const cred = await signInWithGoogle();
      if (cred) {
        showToast('Signed in successfully');
      }
    } catch (err) {
      const code = (err as { code?: string })?.code;
      console.error('Sign in failed:', err);
      if (code === 'auth/unauthorized-domain') {
        showToast(
          `Add "${window.location.hostname}" to Firebase Auth Authorized Domains.`
        );
      } else if (code === 'auth/popup-closed-by-user') {
        showToast('Google Sign-In window was closed.');
      } else {
        showToast('Google Sign-In was cancelled or blocked by popup settings.');
      }
    }
  };

  const handleRetrySync = () => {
    setCatalogRefreshTick((n) => n + 1);
  };

  const handleSignOut = async () => {
    await signOutUser();
    setShowAdminDashboard(false);
    showToast('Signed out');
  };

  const handleToggleFavorite = async (movie: Movie) => {
    if (!authUser) {
      setActiveTab('profile');
      showToast('Please sign in with Google to save to My List');
      return;
    }
    const currentlyFav = favoriteIdSet.has(movie.id);
    await toggleFavorite(authUser.uid, movie, currentlyFav);
    showToast(currentlyFav ? 'Removed from My List' : 'Added to My List');
  };

  const handleQuickPlay = (movie: Movie) => {
    if (movie.contentType === 'series' || movie.partCount > 1) {
      setSelectedMovie(movie);
      return;
    }

    const hasActivePass = hasActiveCinemaPass(userProfile, subscriptions);

    if (movie.requiresSubscription && !hasActivePass) {
      setSelectedMovie(movie);
      return;
    }

    const hist = viewingHistory.find((h) => h.movieId === movie.id);
    setPlaybackSession({
      movie,
      itemId: hist?.itemId || 'main',
      itemLabel: hist?.itemLabel || 'Full Movie',
      streamUrl: movie.streamUrl,
      downloadUrl: movie.downloadUrl,
      initialPositionMs: hist?.positionMs || 0,
      nextItem: null,
    });
  };

  const handleRecordDownload = async (
    movie: Movie,
    itemId: string,
    itemLabel: string
  ) => {
    if (!authUser) return;
    await recordDownloadActivity(authUser.uid, movie, itemId, itemLabel);
    showToast(`Downloading ${movie.title}`);
  };

  const handleSeeAllBrowse = (opts?: {
    type?: 'all' | 'movie' | 'series';
    category?: string;
    dj?: string;
    sort?: 'newest' | 'rating' | 'az' | 'downloads';
  }) => {
    setContentTypeFilter(opts?.type || 'all');
    setCategoryFilter(opts?.category || 'All');
    setDjFilter(opts?.dj || 'All');
    setQualityFilter('All');
    setSortBy(opts?.sort || 'newest');
    setFocusSearchTrigger(false);
    setActiveTab('browse');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeCategories = useMemo(() => {
    const active = categories.filter((c) => c.isActive);
    if (active.length > 0) return active;
    const names = new Set<string>();
    publishedMovies.forEach((m) =>
      m.categories.forEach((cat) => {
        if (cat.trim()) names.add(cat.trim());
      })
    );
    return Array.from(names)
      .sort((a, b) => a.localeCompare(b))
      .map((name, idx) => ({
        id: name.toLowerCase(),
        name,
        displayOrder: idx + 1,
        isActive: true,
      }));
  }, [categories, publishedMovies]);

  return (
    <div className="min-h-screen bg-[#0A0A0E] text-[#F8F9FA] flex flex-col">
      {/* Desktop / Laptop Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#0A0A0E]/90 backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-14 md:h-16 max-w-7xl items-center justify-between gap-4 md:gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <span className="text-[#E5B84B]">WORLD</span>
            <span>MOVIE</span>
          </button>

          {/* Zone 2: Desktop Single-Line Nav Links */}
          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium"
            aria-label="Main navigation"
          >
            {(
              [
                ['home', 'Home'],
                ['browse', 'Browse'],
                ['downloads', 'Downloads'],
                ['profile', 'Profile'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === id
                    ? 'text-[#E5B84B] font-semibold'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {label}
                {activeTab === id && (
                  <span className="absolute inset-x-0 -bottom-1 h-0.5 rounded-full bg-[#E5B84B]" />
                )}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary Action Cluster */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setFocusSearchTrigger(true);
                setActiveTab('browse');
              }}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white/80 hover:bg-white/10"
              aria-label="Search movies and series"
            >
              <Search className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setShowNotifications(true)}
              className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white/80 hover:bg-white/10"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E11D2E] px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <div className="hidden sm:block">
              <PWAInstallButton variant="header" />
            </div>

            {authUser ? (
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="hidden md:inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 min-h-[40px] whitespace-nowrap"
              >
                {authUser.photoURL ? (
                  <img
                    src={authUser.photoURL}
                    alt={authUser.displayName || 'User'}
                    referrerPolicy="no-referrer"
                    className="h-6 w-6 rounded-full object-cover"
                  />
                ) : (
                  <UserIcon className="w-4 h-4 text-[#E5B84B]" />
                )}
                <span className="max-w-[120px] truncate">
                  {authUser.displayName?.split(' ')[0] || 'Profile'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="hidden md:inline-flex items-center rounded-xl bg-[#E5B84B] px-4 py-2 text-xs font-bold text-[#0A0A0E] hover:bg-[#d4a537] transition-colors min-h-[40px] whitespace-nowrap"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 pb-20 md:pb-6">
        {loadingCatalog && movies.length === 0 ? (
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 space-y-6">
            <div className="h-72 sm:h-96 w-full rounded-3xl bg-[#13141A] animate-pulse" />
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="aspect-[2/3] rounded-xl bg-[#13141A] animate-pulse"
                />
              ))}
            </div>
          </div>
        ) : activeTab === 'home' ? (
          <HomeView
            movies={publishedMovies}
            categories={activeCategories}
            settings={settings}
            favorites={favorites}
            viewingHistory={viewingHistory}
            isSignedIn={Boolean(authUser)}
            catalogError={catalogError}
            onSelectMovie={setSelectedMovie}
            onQuickPlay={handleQuickPlay}
            onToggleFavorite={handleToggleFavorite}
            onRequireAuth={handleGoogleSignIn}
            onRetrySync={handleRetrySync}
            onSeeAllBrowse={handleSeeAllBrowse}
          />
        ) : activeTab === 'browse' ? (
          <BrowseView
            movies={publishedMovies}
            categories={activeCategories}
            isSignedIn={Boolean(authUser)}
            catalogError={catalogError}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            contentTypeFilter={contentTypeFilter}
            onContentTypeChange={setContentTypeFilter}
            categoryFilter={categoryFilter}
            onCategoryChange={setCategoryFilter}
            djFilter={djFilter}
            onDjChange={setDjFilter}
            qualityFilter={qualityFilter}
            onQualityChange={setQualityFilter}
            sortBy={sortBy}
            onSortChange={setSortBy}
            onSelectMovie={setSelectedMovie}
            onRequireAuth={handleGoogleSignIn}
            onRetrySync={handleRetrySync}
            autoFocusSearch={focusSearchTrigger}
          />
        ) : activeTab === 'downloads' ? (
          <DownloadsView
            isSignedIn={Boolean(authUser)}
            downloads={downloads}
            movies={publishedMovies}
            onSignIn={handleGoogleSignIn}
            onSelectMovie={setSelectedMovie}
            onDeleteDownload={async (id) => {
              await deleteDownloadRecord(id);
              showToast('Download entry removed');
            }}
            onClearStaleDownloads={async (staleIds) => {
              if (!authUser || staleIds.length === 0) return;
              await cleanupUserStaleRecords(authUser.uid, [], [], staleIds);
              showToast(`Cleared ${staleIds.length} removed download entries`);
            }}
          />
        ) : (
          <ProfileView
            authUser={authUser}
            userProfile={userProfile}
            settings={settings}
            favorites={favorites}
            viewingHistory={viewingHistory}
            subscriptions={subscriptions}
            downloadsCount={
              downloads.filter((d) => availableMovieIdSet.has(d.movieId)).length
            }
            movies={publishedMovies}
            onSignIn={handleGoogleSignIn}
            onSignOut={handleSignOut}
            onSelectMovie={setSelectedMovie}
            onRemoveFavorite={handleToggleFavorite}
            onClearStaleAccountItems={async (favIds, histIds) => {
              if (!authUser) return;
              await cleanupUserStaleRecords(authUser.uid, favIds, histIds, []);
              showToast('Cleaned up removed titles from your account');
            }}
            onUpdatePhone={async (phone) => {
              if (!authUser) return;
              await updateUserPhone(authUser.uid, phone);
            }}
            onSubmitSubscription={async (
              planId,
              planName,
              priceTzs,
              durationDays,
              paymentRef,
              paymentMethod,
              phoneNumber
            ) => {
              if (!authUser) return;
              await submitSubscriptionRequest(
                authUser,
                planId,
                planName,
                priceTzs,
                durationDays,
                paymentRef,
                paymentMethod,
                phoneNumber
              );
            }}
            onOpenAdmin={() => {
              if (isVerifiedAdmin) setShowAdminDashboard(true);
            }}
          />
        )}
      </main>

      {/* Mobile / iPhone 4-Tab Fixed Bottom Bar */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#0A0A0E]/95 backdrop-blur-md pb-safe"
        aria-label="Mobile bottom navigation"
      >
        <div className="grid grid-cols-4 h-16 items-center">
          {(
            [
              { id: 'home', label: 'Home', icon: Home },
              { id: 'browse', label: 'Browse', icon: Compass },
              { id: 'downloads', label: 'Downloads', icon: Download },
              { id: 'profile', label: 'Profile', icon: UserIcon },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-[#E5B84B]' : 'text-white/60'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold tracking-tight">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Movie / Series Detail Modal */}
      <MovieDetailModal
        movie={selectedMovie}
        allMovies={publishedMovies}
        userProfile={userProfile}
        subscriptions={subscriptions}
        isSignedIn={Boolean(authUser)}
        isFavorite={
          selectedMovie ? favoriteIdSet.has(selectedMovie.id) : false
        }
        viewingHistory={viewingHistory}
        onClose={() => setSelectedMovie(null)}
        onSelectMovie={(m) => setSelectedMovie(m)}
        onToggleFavorite={handleToggleFavorite}
        onPlay={(session) => setPlaybackSession(session)}
        onRecordDownload={handleRecordDownload}
        onRequireAuth={handleGoogleSignIn}
        onOpenSubscriptions={() => {
          setSelectedMovie(null);
          setActiveTab('profile');
        }}
      />

      {/* Built-in HTML5 / HLS / Drive Video Player */}
      <VideoPlayerModal
        session={playbackSession}
        uid={authUser?.uid || null}
        onClose={() => setPlaybackSession(null)}
        onSelectSession={(nextSession) => setPlaybackSession(nextSession)}
        onDownloadItem={async (itemId, itemLabel, dlUrl, streamUrl) => {
          if (!playbackSession) return;
          const finalUrl = await resolveAsyncMediaUrl(dlUrl, 'download', streamUrl);
          if (finalUrl) {
            triggerDeviceDownload(
              finalUrl,
              `${playbackSession.movie.title} - ${itemLabel}.mp4`
            );
          }
          if (authUser) {
            await handleRecordDownload(
              playbackSession.movie,
              itemId,
              itemLabel
            );
          }
        }}
      />

      {/* Notifications Drawer */}
      <NotificationsModal
        isOpen={showNotifications}
        onClose={() => setShowNotifications(false)}
        notifications={visibleNotifications}
        availableMovieIds={availableMovieIdSet}
        readIds={readNotifIds}
        onMarkAllRead={handleMarkAllNotificationsRead}
        onSelectMovieId={(movieId) => {
          const found = publishedMovies.find((m) => m.id === movieId);
          if (found) setSelectedMovie(found);
        }}
      />

      {/* Secret Admin Dashboard (strictly appswahilistore@gmail.com only) */}
      {isVerifiedAdmin && (
        <AdminDashboardModal
          isOpen={showAdminDashboard}
          onClose={() => setShowAdminDashboard(false)}
          movies={movies}
          categories={categories}
          notifications={notifications}
          settings={settings}
        />
      )}

      {/* Offline PWA Indicator & Toast */}
      <OfflineIndicator />

      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-[75] rounded-xl border border-[#E5B84B]/30 bg-[#13141A]/95 px-4 py-2.5 text-xs sm:text-sm font-medium text-white shadow-xl backdrop-blur-md">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
