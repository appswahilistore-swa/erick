import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  Crown,
  Film,
  Layers,
  ListVideo,
  Plus,
  Search,
  Settings,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AppSettings,
  Category,
  ContentType,
  Episode,
  Movie,
  MoviePart,
  NotificationItem,
  QualityLabel,
  SubscriptionRecord,
  UserProfile,
} from '../types/cinema';
import {
  activateSubscriptionAdmin,
  broadcastNotificationAdmin,
  deleteCategoryAdmin,
  deleteEpisodeAdmin,
  deleteMovieAdmin,
  deleteNotificationAdmin,
  deletePartAdmin,
  fetchAllSubscriptionsAdmin,
  fetchAllUsersAdmin,
  fetchMovieEpisodes,
  fetchMovieParts,
  purgeOrphanedNotificationsAdmin,
  revokeUserSubscriptionAdmin,
  saveAppSettingsAdmin,
  saveCategoryAdmin,
  saveEpisodeAdmin,
  saveMovieAdmin,
  savePartAdmin,
  toggleUserAccountStatusAdmin,
} from '../lib/cinemaService';
import {
  detectStreamSourceLabel,
  formatTzs,
  getEffectivePassDetails,
  TZS_SUBSCRIPTION_PLANS,
} from '../lib/mediaUtils';
import { ResolvedImage } from './ResolvedImage';

interface AdminDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  movies: Movie[];
  categories: Category[];
  notifications: NotificationItem[];
  settings: AppSettings;
}

type AdminTab = 'movies' | 'categories' | 'users' | 'notifications' | 'settings';

const EMPTY_MOVIE_FORM = {
  title: '',
  description: '',
  posterUrl: '',
  backdropUrl: '',
  streamUrl: '',
  downloadUrl: '',
  releaseYear: new Date().getFullYear(),
  categoriesText: '',
  duration: '',
  rating: 8.5,
  castText: '',
  isPublished: true,
  isFeatured: false,
  isPopular: false,
  isRecommended: false,
  requiresSubscription: false,
  contentType: 'movie' as ContentType,
  partCount: 1,
  seasonCount: 1,
  djName: 'DJ World',
  qualityLabel: 'FHD' as QualityLabel,
};

export const AdminDashboardModal: React.FC<AdminDashboardModalProps> = ({
  isOpen,
  onClose,
  movies,
  categories,
  notifications,
  settings,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('movies');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [movieSearch, setMovieSearch] = useState('');
  const [movieVisibilityFilter, setMovieVisibilityFilter] = useState<
    'all' | 'live' | 'hidden'
  >('all');
  const [confirmDeleteMovieId, setConfirmDeleteMovieId] = useState<string | null>(
    null
  );

  // Movie Editor
  const [editingMovieId, setEditingMovieId] = useState<string | null>(null);
  const [showMovieForm, setShowMovieForm] = useState(false);
  const [movieForm, setMovieForm] = useState(EMPTY_MOVIE_FORM);
  const [savingMovie, setSavingMovie] = useState(false);

  // Episodes & Parts Manager
  const [managingMovie, setManagingMovie] = useState<Movie | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [parts, setParts] = useState<MoviePart[]>([]);
  const [epForm, setEpForm] = useState({
    id: '' as string | null,
    seasonNumber: 1,
    episodeNumber: 1,
    title: '',
    description: '',
    duration: '',
    thumbnailUrl: '',
    streamUrl: '',
    downloadUrl: '',
    isPublished: true,
  });
  const [partForm, setPartForm] = useState({
    id: '' as string | null,
    partNumber: 1,
    title: '',
    duration: '',
    streamUrl: '',
    downloadUrl: '',
    isPublished: true,
  });

  // Categories
  const [catName, setCatName] = useState('');
  const [catOrder, setCatOrder] = useState(1);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);

  // Users & Subscriptions
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [subsList, setSubsList] = useState<SubscriptionRecord[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Notifications
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMsg, setNotifMsg] = useState('');
  const [notifType, setNotifType] = useState('new_release');
  const [notifTargetUid, setNotifTargetUid] = useState('');
  const [notifMovieId, setNotifMovieId] = useState('');

  // Settings
  const [settingsForm, setSettingsForm] = useState<AppSettings>({
    ...settings,
    subscriptionPlans:
      settings.subscriptionPlans && settings.subscriptionPlans.length > 0
        ? settings.subscriptionPlans
        : TZS_SUBSCRIPTION_PLANS,
  });

  useEffect(() => {
    setSettingsForm({
      ...settings,
      subscriptionPlans:
        settings.subscriptionPlans && settings.subscriptionPlans.length > 0
          ? settings.subscriptionPlans
          : TZS_SUBSCRIPTION_PLANS,
    });
  }, [settings]);

  const notifyStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 3200);
  };

  const loadUsersAndSubs = async () => {
    setLoadingUsers(true);
    try {
      const [u, s] = await Promise.all([
        fetchAllUsersAdmin(),
        fetchAllSubscriptionsAdmin(),
      ]);
      setUsersList(u);
      setSubsList(s);
    } catch {
      notifyStatus('Failed to load users or subscriptions.');
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    if (isOpen && activeTab === 'users') {
      loadUsersAndSubs();
    }
  }, [isOpen, activeTab]);

  if (!isOpen) return null;

  const openNewMovieForm = () => {
    setEditingMovieId(null);
    setMovieForm(EMPTY_MOVIE_FORM);
    setShowMovieForm(true);
  };

  const openEditMovieForm = (m: Movie) => {
    setEditingMovieId(m.id);
    setMovieForm({
      title: m.title,
      description: m.description,
      posterUrl: m.posterUrl,
      backdropUrl: m.backdropUrl,
      streamUrl: m.streamUrl,
      downloadUrl: m.downloadUrl,
      releaseYear: m.releaseYear,
      categoriesText: m.categories.join(', '),
      duration: m.duration,
      rating: m.rating,
      castText: m.cast.join(', '),
      isPublished: m.isPublished,
      isFeatured: m.isFeatured,
      isPopular: m.isPopular,
      isRecommended: m.isRecommended,
      requiresSubscription: m.requiresSubscription,
      contentType: m.contentType,
      partCount: m.partCount,
      seasonCount: m.seasonCount,
      djName: m.djName || 'DJ World',
      qualityLabel: m.qualityLabel || 'FHD',
    });
    setShowMovieForm(true);
  };

  const handleSaveMovie = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movieForm.title.trim()) return;
    setSavingMovie(true);
    try {
      const existing = editingMovieId
        ? movies.find((m) => m.id === editingMovieId)
        : null;
      await saveMovieAdmin(editingMovieId, {
        title: movieForm.title.trim(),
        description: movieForm.description.trim(),
        posterUrl: movieForm.posterUrl.trim(),
        backdropUrl: movieForm.backdropUrl.trim(),
        streamUrl: movieForm.streamUrl.trim(),
        downloadUrl: movieForm.downloadUrl.trim(),
        releaseYear: Number(movieForm.releaseYear) || new Date().getFullYear(),
        categories: movieForm.categoriesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        duration: movieForm.duration.trim(),
        rating: Number(movieForm.rating) || 0,
        cast: movieForm.castText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        isPublished: movieForm.isPublished,
        isFeatured: movieForm.isFeatured,
        isPopular: movieForm.isPopular,
        isRecommended: movieForm.isRecommended,
        requiresSubscription: movieForm.requiresSubscription,
        downloadCount: existing?.downloadCount || 0,
        contentType: movieForm.contentType,
        partCount: Number(movieForm.partCount) || 0,
        seasonCount: Number(movieForm.seasonCount) || 1,
        djName: movieForm.djName.trim() || 'DJ World',
        qualityLabel: movieForm.qualityLabel,
        bunnyVideoId: existing?.bunnyVideoId,
        bunnyLibraryId: existing?.bunnyLibraryId,
        bunnyVideoStatus: existing?.bunnyVideoStatus,
      });
      setShowMovieForm(false);
      notifyStatus(editingMovieId ? 'Title updated.' : 'Title added to catalog.');
    } finally {
      setSavingMovie(false);
    }
  };

  const openManageSubItems = async (m: Movie) => {
    setManagingMovie(m);
    const [eps, pts] = await Promise.all([
      fetchMovieEpisodes(m.id, true),
      fetchMovieParts(m.id, true),
    ]);
    setEpisodes(eps);
    setParts(pts);
    setEpForm({
      id: null,
      seasonNumber: 1,
      episodeNumber: eps.length + 1,
      title: '',
      description: '',
      duration: '',
      thumbnailUrl: '',
      streamUrl: '',
      downloadUrl: '',
      isPublished: true,
    });
    setPartForm({
      id: null,
      partNumber: pts.length + 1,
      title: '',
      duration: '',
      streamUrl: '',
      downloadUrl: '',
      isPublished: true,
    });
  };

  const reloadSubItems = async (movieId: string) => {
    const [eps, pts] = await Promise.all([
      fetchMovieEpisodes(movieId, true),
      fetchMovieParts(movieId, true),
    ]);
    setEpisodes(eps);
    setParts(pts);
  };

  const handleSaveEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingMovie || !epForm.title.trim()) return;
    await saveEpisodeAdmin(managingMovie.id, epForm.id || null, {
      seasonNumber: Number(epForm.seasonNumber) || 1,
      episodeNumber: Number(epForm.episodeNumber) || 1,
      title: epForm.title.trim(),
      description: epForm.description.trim(),
      duration: epForm.duration.trim(),
      thumbnailUrl: epForm.thumbnailUrl.trim(),
      streamUrl: epForm.streamUrl.trim(),
      downloadUrl: epForm.downloadUrl.trim(),
      isPublished: epForm.isPublished,
    });
    await reloadSubItems(managingMovie.id);
    setEpForm({
      id: null,
      seasonNumber: epForm.seasonNumber,
      episodeNumber: episodes.length + 2,
      title: '',
      description: '',
      duration: '',
      thumbnailUrl: '',
      streamUrl: '',
      downloadUrl: '',
      isPublished: true,
    });
    notifyStatus('Episode saved.');
  };

  const handleSavePart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingMovie || !partForm.title.trim()) return;
    await savePartAdmin(managingMovie.id, partForm.id || null, {
      partNumber: Number(partForm.partNumber) || 1,
      title: partForm.title.trim(),
      duration: partForm.duration.trim(),
      streamUrl: partForm.streamUrl.trim(),
      downloadUrl: partForm.downloadUrl.trim(),
      isPublished: partForm.isPublished,
    });
    await reloadSubItems(managingMovie.id);
    setPartForm({
      id: null,
      partNumber: parts.length + 2,
      title: '',
      duration: '',
      streamUrl: '',
      downloadUrl: '',
      isPublished: true,
    });
    notifyStatus('Part saved.');
  };

  const liveMoviesCount = movies.filter((m) => m.isPublished).length;
  const hiddenMoviesCount = movies.length - liveMoviesCount;

  const filteredMovies = movies.filter((m) => {
    if (movieVisibilityFilter === 'live' && !m.isPublished) return false;
    if (movieVisibilityFilter === 'hidden' && m.isPublished) return false;
    const q = movieSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.title.toLowerCase().includes(q) ||
      m.djName.toLowerCase().includes(q)
    );
  });

  const filteredUsers = usersList.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      u.displayName.toLowerCase().includes(q) ||
      u.userId.toLowerCase().includes(q)
    );
  });

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0A0A0E]"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Dashboard"
    >
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-4 border-b border-white/10 bg-[#13141A] px-4 sm:px-6 py-3.5 pt-safe">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white hover:bg-white/10"
            aria-label="Exit Admin Dashboard"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-white">
              WORLD MOVIE Studio
            </h1>
            <p className="text-xs text-[#E5B84B]">
              Catalog, Passes &amp; Platform Controls
            </p>
          </div>
        </div>

        {statusMsg && (
          <div className="hidden sm:flex items-center gap-2 rounded-xl bg-[#E5B84B]/15 border border-[#E5B84B]/30 px-3.5 py-1.5 text-xs font-semibold text-[#E5B84B]">
            <Check className="w-3.5 h-3.5" />
            <span>{statusMsg}</span>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-white/60 hover:bg-white/10 hover:text-white"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      {/* Tab Bar */}
      <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-white/10 bg-[#13141A]/60 px-4 sm:px-6 py-2">
        {(
          [
            { id: 'movies', label: 'Movies & Series', icon: Film },
            { id: 'categories', label: 'Categories', icon: Layers },
            { id: 'users', label: 'Users & TZS Passes', icon: Users },
            { id: 'notifications', label: 'Notifications', icon: Bell },
            { id: 'settings', label: 'App Settings', icon: Settings },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#E5B84B] text-[#0A0A0E]'
                  : 'text-white/70 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-6xl space-y-6">
          {statusMsg && (
            <div className="sm:hidden rounded-xl bg-[#E5B84B]/15 border border-[#E5B84B]/30 px-4 py-2.5 text-xs font-semibold text-[#E5B84B]">
              {statusMsg}
            </div>
          )}

          {/* TAB 1: MOVIES & SERIES */}
          {activeTab === 'movies' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                  <input
                    type="search"
                    value={movieSearch}
                    onChange={(e) => setMovieSearch(e.target.value)}
                    placeholder="Filter catalog by title or DJ..."
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#13141A] pl-10 pr-4 text-sm text-white placeholder:text-white/40 focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={openNewMovieForm}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5B84B] px-5 py-2 text-sm font-bold text-[#0A0A0E] hover:bg-[#d4a537] whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Movie / Series</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    ['all', `All (${movies.length})`],
                    ['live', `Live (${liveMoviesCount})`],
                    ['hidden', `Hidden / Drafts (${hiddenMoviesCount})`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMovieVisibilityFilter(id)}
                    className={`min-h-[36px] rounded-lg px-3.5 py-1 text-xs font-semibold transition-colors ${
                      movieVisibilityFilter === id
                        ? 'bg-[#E5B84B] text-[#0A0A0E]'
                        : 'border border-white/10 bg-[#13141A] text-white/70 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredMovies.map((m) => {
                  const sourceLabel = detectStreamSourceLabel(m.streamUrl);
                  return (
                    <div
                      key={m.id}
                      className={`flex items-start gap-3.5 rounded-2xl border p-3.5 ${
                        m.isPublished
                          ? 'border-white/10 bg-[#13141A]'
                          : 'border-amber-500/25 bg-[#13141A]/75'
                      }`}
                    >
                      <div className="h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-white/5 border border-white/10">
                        <ResolvedImage
                          src={m.posterUrl}
                          alt={m.title}
                          className="h-full w-full object-cover"
                          fallback={
                            <div className="flex h-full w-full items-center justify-center">
                              <Film className="w-5 h-5 text-white/30" />
                            </div>
                          }
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-bold text-white truncate max-w-[210px]">
                            {m.title}
                          </h3>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              m.isDeleted
                                ? 'bg-red-500/20 text-red-300'
                                : m.isPublished
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {m.isDeleted
                              ? 'Deleted'
                              : m.isPublished
                                ? 'Live'
                                : 'Draft'}
                          </span>
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-white/75">
                            {sourceLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-white/60 truncate">
                          {m.contentType.toUpperCase()} · {m.djName} ·{' '}
                          {m.qualityLabel} · {m.releaseYear}
                          {m.requiresSubscription ? ' · VIP Pass' : ' · Free'}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditMovieForm(m)}
                            className="min-h-[36px] rounded-lg border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-white hover:bg-white/10"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await saveMovieAdmin(m.id, {
                                ...m,
                                isPublished: !m.isPublished,
                              });
                              notifyStatus(
                                m.isPublished
                                  ? `Unpublished "${m.title}".`
                                  : `Published "${m.title}".`
                              );
                            }}
                            className="min-h-[36px] rounded-lg border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-white/85 hover:bg-white/10"
                          >
                            {m.isPublished ? 'Unpublish' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openManageSubItems(m)}
                            className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-[#E5B84B]/30 bg-[#E5B84B]/10 px-3 py-1 text-xs font-semibold text-[#E5B84B] hover:bg-[#E5B84B]/20"
                          >
                            <ListVideo className="w-3.5 h-3.5" />
                            <span>Episodes / Parts</span>
                          </button>
                          {confirmDeleteMovieId === m.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteMovieAdmin(m.id);
                                  setConfirmDeleteMovieId(null);
                                  notifyStatus(`Deleted "${m.title}".`);
                                }}
                                className="min-h-[36px] rounded-lg bg-red-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-red-500"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMovieId(null)}
                                className="min-h-[36px] rounded-lg border border-white/15 px-2.5 py-1 text-xs font-semibold text-white/75"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteMovieId(m.id)}
                              className="min-h-[36px] rounded-lg border border-red-500/20 px-2.5 py-1 text-xs font-semibold text-red-400 hover:bg-red-500/15"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: CATEGORIES */}
          {activeTab === 'categories' && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!catName.trim()) return;
                  await saveCategoryAdmin(editingCatId, {
                    name: catName.trim(),
                    displayOrder: Number(catOrder) || 1,
                    isActive: true,
                  });
                  setCatName('');
                  setCatOrder(categories.length + 2);
                  setEditingCatId(null);
                  notifyStatus('Category saved.');
                }}
                className="flex flex-col sm:flex-row gap-3 rounded-2xl border border-white/10 bg-[#13141A] p-4"
              >
                <input
                  type="text"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Category name (e.g. Action, Bongo, Romance)"
                  className="h-11 flex-1 rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                />
                <input
                  type="number"
                  value={catOrder}
                  onChange={(e) => setCatOrder(Number(e.target.value))}
                  placeholder="Order"
                  className="h-11 w-full sm:w-28 rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-[#E5B84B] px-5 py-2 text-sm font-bold text-[#0A0A0E] hover:bg-[#d4a537] whitespace-nowrap"
                >
                  {editingCatId ? 'Update Category' : 'Add Category'}
                </button>
              </form>

              <div className="divide-y divide-white/[0.08] rounded-2xl border border-white/10 bg-[#13141A] overflow-hidden">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-4 px-4 py-3.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {cat.name}
                      </p>
                      <p className="text-xs text-white/55 tabular-nums">
                        Order: {cat.displayOrder} ·{' '}
                        {cat.isActive ? 'Active' : 'Hidden'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await saveCategoryAdmin(cat.id, {
                            name: cat.name,
                            displayOrder: cat.displayOrder,
                            isActive: !cat.isActive,
                          });
                          notifyStatus('Category visibility updated.');
                        }}
                        className="min-h-[38px] rounded-lg border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-white"
                      >
                        {cat.isActive ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(cat.id);
                          setCatName(cat.name);
                          setCatOrder(cat.displayOrder);
                        }}
                        className="min-h-[38px] rounded-lg border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-white"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteCategoryAdmin(cat.id);
                          notifyStatus('Category deleted.');
                        }}
                        className="min-h-[38px] rounded-lg border border-red-500/20 px-2.5 py-1 text-xs text-red-400 hover:bg-red-500/15"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: USERS & TZS PASSES */}
          {activeTab === 'users' && (
            <div className="space-y-6">
              {/* Pending Subscription Requests */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Crown className="w-4 h-4 text-[#E5B84B]" />
                    <span>TZS Subscription Requests</span>
                  </h2>
                  <button
                    type="button"
                    onClick={loadUsersAndSubs}
                    className="text-xs font-semibold text-[#E5B84B] hover:underline"
                  >
                    Refresh
                  </button>
                </div>

                {subsList.filter(
                  (s) =>
                    !s.paymentVerified &&
                    !['active', 'approved', 'paid', 'completed'].includes(
                      s.status.toLowerCase()
                    )
                ).length === 0 ? (
                  <p className="text-xs text-white/55 rounded-2xl border border-white/10 bg-[#13141A] p-4">
                    No pending subscription requests right now.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {subsList
                      .filter(
                        (s) =>
                          !s.paymentVerified &&
                          !['active', 'approved', 'paid', 'completed'].includes(
                            s.status.toLowerCase()
                          )
                      )
                      .map((sub) => (
                        <div
                          key={sub.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#E5B84B]/25 bg-[#13141A] p-4"
                        >
                          <div>
                            <p className="text-sm font-bold text-white">
                              {sub.userEmail || sub.userId}
                            </p>
                            <p className="text-xs text-white/65 mt-0.5">
                              {sub.planName} ·{' '}
                              <span className="font-mono text-[#E5B84B]">
                                {formatTzs(sub.priceUgx)}
                              </span>{' '}
                              · Ref:{' '}
                              <span className="font-mono">
                                {sub.paymentReference || 'N/A'}
                              </span>
                              {sub.paymentMethod ? ` · ${sub.paymentMethod}` : ''}
                              {sub.phoneNumber ? ` · ${sub.phoneNumber}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await activateSubscriptionAdmin(
                                sub,
                                { userId: sub.userId, email: sub.userEmail },
                                {
                                  planId: sub.planId,
                                  planName: sub.planName,
                                  priceTzs: sub.priceUgx,
                                  durationDays: sub.durationDays || 30,
                                },
                                sub.paymentReference
                              );
                              await loadUsersAndSubs();
                              notifyStatus(`Activated pass for ${sub.userEmail}.`);
                            }}
                            className="min-h-[42px] rounded-xl bg-[#E5B84B] px-4 py-2 text-xs font-bold text-[#0A0A0E] hover:bg-[#d4a537] whitespace-nowrap"
                          >
                            Approve &amp; Activate TZS Pass
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* All Users Directory */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="text-base font-bold text-white">
                    Registered Users ({usersList.length})
                  </h2>
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search email, name, or UID..."
                    className="h-10 w-full sm:w-72 rounded-xl border border-white/10 bg-[#13141A] px-3.5 text-xs sm:text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                {loadingUsers ? (
                  <p className="text-sm text-white/55">Loading users...</p>
                ) : (
                  <div className="space-y-3">
                    {filteredUsers.map((u) => {
                      const userSubs = subsList.filter(
                        (s) => s.userId === u.userId
                      );
                      const passInfo = getEffectivePassDetails(u, userSubs);
                      const activePlans =
                        settingsForm.subscriptionPlans &&
                        settingsForm.subscriptionPlans.length > 0
                          ? settingsForm.subscriptionPlans
                          : TZS_SUBSCRIPTION_PLANS;

                      return (
                        <div
                          key={u.userId}
                          className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#13141A] p-4"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">
                              {u.displayName || 'Unnamed User'}{' '}
                              <span className="font-normal text-white/55">
                                ({u.email})
                              </span>
                            </p>
                            <p className="mt-0.5 text-xs text-white/55 font-mono truncate">
                              UID: {u.userId} · Pass:{' '}
                              {passInfo.isActive
                                ? `ACTIVE (${passInfo.planName})`
                                : u.subscriptionStatus}{' '}
                              · Account: {u.accountStatus}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {activePlans.map((plan) => (
                              <button
                                key={plan.planId}
                                type="button"
                                onClick={async () => {
                                  await activateSubscriptionAdmin(
                                    null,
                                    { userId: u.userId, email: u.email },
                                    plan
                                  );
                                  await loadUsersAndSubs();
                                  notifyStatus(
                                    `Activated ${plan.planName} for ${u.email}`
                                  );
                                }}
                                className="min-h-[38px] rounded-lg border border-[#E5B84B]/30 bg-[#E5B84B]/10 px-3 py-1 text-xs font-semibold text-[#E5B84B] hover:bg-[#E5B84B]/20 whitespace-nowrap"
                              >
                                + {plan.durationDays}d ({formatTzs(plan.priceTzs)})
                              </button>
                            ))}

                            {passInfo.isActive && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await revokeUserSubscriptionAdmin(u.userId);
                                  await loadUsersAndSubs();
                                  notifyStatus(`Revoked pass for ${u.email}`);
                                }}
                                className="min-h-[38px] rounded-lg border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-white/80 hover:bg-white/10"
                              >
                                Revoke Pass
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={async () => {
                                const next =
                                  u.accountStatus === 'suspended'
                                    ? 'active'
                                    : 'suspended';
                                await toggleUserAccountStatusAdmin(u.userId, next);
                                await loadUsersAndSubs();
                                notifyStatus(`Account set to ${next}`);
                              }}
                              className="min-h-[38px] rounded-lg border border-red-500/20 px-3 py-1 text-xs font-semibold text-red-400 hover:bg-red-500/15"
                            >
                              {u.accountStatus === 'suspended'
                                ? 'Unsuspend'
                                : 'Suspend'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: NOTIFICATIONS */}
          {activeTab === 'notifications' && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!notifTitle.trim() || !notifMsg.trim()) return;
                  const linkedMovie = movies.find((m) => m.id === notifMovieId);
                  await broadcastNotificationAdmin({
                    title: notifTitle.trim(),
                    message: notifMsg.trim(),
                    type: notifType,
                    targetUserId: notifTargetUid.trim(),
                    movieId: linkedMovie?.id || '',
                    movieTitle: linkedMovie?.title || '',
                    posterUrl: linkedMovie?.posterUrl || '',
                  });
                  setNotifTitle('');
                  setNotifMsg('');
                  setNotifTargetUid('');
                  setNotifMovieId('');
                  notifyStatus('Notification broadcast sent.');
                }}
                className="rounded-2xl border border-white/10 bg-[#13141A] p-5 space-y-4"
              >
                <h2 className="text-base font-bold text-white">
                  Broadcast Notification
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={notifTitle}
                    onChange={(e) => setNotifTitle(e.target.value)}
                    placeholder="Notification title"
                    className="h-11 rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                  <select
                    value={notifMovieId}
                    onChange={(e) => setNotifMovieId(e.target.value)}
                    className="h-11 rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  >
                    <option value="">Optional: Link a Movie / Series</option>
                    {movies.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </div>

                <textarea
                  rows={3}
                  required
                  value={notifMsg}
                  onChange={(e) => setNotifMsg(e.target.value)}
                  placeholder="Notification message..."
                  className="w-full rounded-xl border border-white/10 bg-[#0A0A0E] p-3.5 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={notifTargetUid}
                    onChange={(e) => setNotifTargetUid(e.target.value)}
                    placeholder="Target User UID (leave blank for ALL users)"
                    className="h-11 rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                  <select
                    value={notifType}
                    onChange={(e) => setNotifType(e.target.value)}
                    className="h-11 rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  >
                    <option value="new_release">New Release</option>
                    <option value="announcement">Announcement</option>
                    <option value="subscription">Subscription Update</option>
                  </select>
                </div>

                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-[#E5B84B] px-6 py-2 text-sm font-bold text-[#0A0A0E] hover:bg-[#d4a537]"
                >
                  Send Notification
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/10 p-4">
                <div>
                  <p className="text-xs sm:text-sm font-bold text-white">
                    Safisha Notifications za Movie Zilizofutwa
                  </p>
                  <p className="text-xs text-white/65 mt-0.5">
                    Huondoa notification zote za zamani zinazoelekeza kwenye movie au series ambazo zimeshafutwa.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const validIds = new Set(
                      movies.filter((m) => m.isPublished).map((m) => m.id)
                    );
                    const removed = await purgeOrphanedNotificationsAdmin(validIds);
                    notifyStatus(
                      removed > 0
                        ? `Removed ${removed} orphaned notifications.`
                        : 'No orphaned notifications found.'
                    );
                  }}
                  className="min-h-[40px] rounded-xl border border-[#E5B84B]/40 bg-[#E5B84B] px-4 py-2 text-xs font-bold text-[#0A0A0E] hover:bg-[#d4a537] whitespace-nowrap"
                >
                  Purge Orphaned Notifications
                </button>
              </div>

              <div className="space-y-2.5">
                {notifications.map((n) => {
                  const isMissingMovie = Boolean(
                    n.movieId && !movies.some((m) => m.id === n.movieId && m.isPublished)
                  );
                  return (
                  <div
                    key={n.id}
                    className={`flex items-start justify-between gap-4 rounded-2xl border p-4 ${
                      isMissingMovie
                        ? 'border-red-500/20 bg-[#13141A]/70'
                        : 'border-white/10 bg-[#13141A]'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-white">{n.title}</p>
                        {isMissingMovie && (
                          <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-red-300">
                            Deleted Movie
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-white/65">{n.message}</p>
                      <p className="mt-1 text-[11px] text-white/45">
                        Target: {n.targetUserId || 'All Users'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteNotificationAdmin(n.id);
                        notifyStatus('Notification removed.');
                      }}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-red-400 hover:bg-red-500/15"
                      aria-label="Delete notification"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 5: APP SETTINGS */}
          {activeTab === 'settings' && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await saveAppSettingsAdmin(settingsForm);
                notifyStatus('App settings saved.');
              }}
              className="rounded-2xl border border-white/10 bg-[#13141A] p-5 sm:p-6 space-y-5"
            >
              <h2 className="text-base font-bold text-white">
                Platform Settings (app_settings/main)
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-white/65 mb-1.5">
                    App Name
                  </label>
                  <input
                    type="text"
                    value={settingsForm.appName}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, appName: e.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-white/65 mb-1.5">
                    Logo Text
                  </label>
                  <input
                    type="text"
                    value={settingsForm.logoText}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, logoText: e.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-white/65 mb-1.5">
                    Featured Hero Movie
                  </label>
                  <select
                    value={settingsForm.featuredMovieId}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        featuredMovieId: e.target.value,
                      })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  >
                    <option value="">Auto (First isFeatured title)</option>
                    {settingsForm.featuredMovieId &&
                      !movies.some((m) => m.id === settingsForm.featuredMovieId) && (
                        <option value={settingsForm.featuredMovieId}>
                          Missing / Deleted ({settingsForm.featuredMovieId})
                        </option>
                      )}
                    {movies.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                        {!m.isPublished ? ' (Draft)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-white/65 mb-1.5">
                    Featured Badge Text
                  </label>
                  <input
                    type="text"
                    value={settingsForm.featuredBadge}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        featuredBadge: e.target.value,
                      })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-white/65 mb-1.5">
                    Announcement Banner
                  </label>
                  <input
                    type="text"
                    value={settingsForm.announcementBanner}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        announcementBanner: e.target.value,
                      })
                    }
                    placeholder="Optional top banner announcement..."
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-white/65 mb-1.5">
                    Support Email
                  </label>
                  <input
                    type="email"
                    value={settingsForm.supportEmail}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        supportEmail: e.target.value,
                      })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>
              </div>

              {/* Payment Code / Lipa Namba & TZS Plans */}
              <div className="border-t border-white/10 pt-5 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-[#E5B84B]">
                    Malipo &amp; Vifurushi (Lipa Namba &amp; Bei za TZS)
                  </h3>
                  <p className="text-xs text-white/55 mt-0.5">
                    Weka namba ya malipo (Lipa Namba / Namba ya Simu) na bei za vifurushi kama zilivyo kwenye Android app.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-white/65 mb-1.5">
                      Lipa Namba / Payment Code
                    </label>
                    <input
                      type="text"
                      value={settingsForm.lipaNamba || ''}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          lipaNamba: e.target.value,
                        })
                      }
                      placeholder="e.g. 55667788 au 07XX XXX XXX"
                      className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-white/65 mb-1.5">
                      Jina la Akaunti ya Malipo
                    </label>
                    <input
                      type="text"
                      value={settingsForm.paymentAccountName || ''}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          paymentAccountName: e.target.value,
                        })
                      }
                      placeholder="e.g. WORLD MOVIE"
                      className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-white/65 mb-1.5">
                      Mitandao / Njia ya Malipo
                    </label>
                    <input
                      type="text"
                      value={settingsForm.paymentNetwork || ''}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          paymentNetwork: e.target.value,
                        })
                      }
                      placeholder="M-Pesa / Mixx by Yas / Airtel Money / HaloPesa"
                      className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-white/65 mb-1.5">
                      WhatsApp Support Number
                    </label>
                    <input
                      type="text"
                      value={settingsForm.whatsappNumber || ''}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          whatsappNumber: e.target.value,
                        })
                      }
                      placeholder="+2557XXXXXXXX"
                      className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-white/65 mb-1.5">
                      Maelekezo ya Malipo (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={settingsForm.paymentInstructions || ''}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          paymentInstructions: e.target.value,
                        })
                      }
                      placeholder="Mfano: Piga *150*00# -> Lipa kwa M-Pesa -> Weka Lipa Namba..."
                      className="w-full rounded-xl border border-white/10 bg-[#0A0A0E] p-3 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Editable Plans */}
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-white/75">
                    Bei za Vifurushi (TZS Plans)
                  </p>
                  <div className="space-y-2">
                    {(
                      settingsForm.subscriptionPlans || TZS_SUBSCRIPTION_PLANS
                    ).map((plan, idx) => (
                      <div
                        key={plan.planId}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 rounded-xl border border-white/10 bg-[#0A0A0E] p-3"
                      >
                        <input
                          type="text"
                          value={plan.planName}
                          onChange={(e) => {
                            const next = [
                              ...(settingsForm.subscriptionPlans ||
                                TZS_SUBSCRIPTION_PLANS),
                            ];
                            next[idx] = { ...plan, planName: e.target.value };
                            setSettingsForm({
                              ...settingsForm,
                              subscriptionPlans: next,
                            });
                          }}
                          placeholder="Plan Name"
                          className="sm:col-span-5 h-10 rounded-lg border border-white/10 bg-[#13141A] px-3 text-xs text-white"
                        />
                        <input
                          type="number"
                          value={plan.priceTzs}
                          onChange={(e) => {
                            const next = [
                              ...(settingsForm.subscriptionPlans ||
                                TZS_SUBSCRIPTION_PLANS),
                            ];
                            next[idx] = {
                              ...plan,
                              priceTzs: Number(e.target.value) || 0,
                            };
                            setSettingsForm({
                              ...settingsForm,
                              subscriptionPlans: next,
                            });
                          }}
                          placeholder="Price TZS"
                          className="sm:col-span-3 h-10 rounded-lg border border-white/10 bg-[#13141A] px-3 text-xs text-white"
                        />
                        <input
                          type="number"
                          value={plan.durationDays}
                          onChange={(e) => {
                            const next = [
                              ...(settingsForm.subscriptionPlans ||
                                TZS_SUBSCRIPTION_PLANS),
                            ];
                            next[idx] = {
                              ...plan,
                              durationDays: Number(e.target.value) || 1,
                            };
                            setSettingsForm({
                              ...settingsForm,
                              subscriptionPlans: next,
                            });
                          }}
                          placeholder="Days"
                          className="sm:col-span-2 h-10 rounded-lg border border-white/10 bg-[#13141A] px-3 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={plan.badge || ''}
                          onChange={(e) => {
                            const next = [
                              ...(settingsForm.subscriptionPlans ||
                                TZS_SUBSCRIPTION_PLANS),
                            ];
                            next[idx] = { ...plan, badge: e.target.value };
                            setSettingsForm({
                              ...settingsForm,
                              subscriptionPlans: next,
                            });
                          }}
                          placeholder="Badge"
                          className="sm:col-span-2 h-10 rounded-lg border border-white/10 bg-[#13141A] px-3 text-xs text-white"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-2">
                {(
                  [
                    ['showPopularSection', 'Show Popular Section'],
                    ['showSeriesSection', 'Show Series Section'],
                    ['showRomanceSection', 'Show Romance Section'],
                    ['showRecentSection', 'Show Recent Section'],
                    ['showRecommendedSection', 'Show Recommended Section'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#0A0A0E] px-3.5 py-2.5 text-xs font-medium text-white cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={settingsForm[key]}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          [key]: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#E5B84B]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              <button
                type="submit"
                className="min-h-[46px] rounded-xl bg-[#E5B84B] px-6 py-2.5 text-sm font-bold text-[#0A0A0E] hover:bg-[#d4a537]"
              >
                Save Settings
              </button>
            </form>
          )}
        </div>
      </div>

      {/* ADD / EDIT MOVIE MODAL */}
      {showMovieForm && (
        <div className="fixed inset-0 z-[70] overflow-y-auto bg-black/80 backdrop-blur-sm p-4">
          <div className="mx-auto max-w-2xl rounded-3xl border border-white/15 bg-[#13141A] p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <h2 className="text-lg font-bold text-white">
                {editingMovieId ? 'Edit Movie / Series' : 'Add Movie / Series'}
              </h2>
              <button
                type="button"
                onClick={() => setShowMovieForm(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMovie} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs text-white/65 mb-1">
                    Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={movieForm.title}
                    onChange={(e) =>
                      setMovieForm({ ...movieForm, title: e.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-3.5 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs text-white/65 mb-1">
                    Content Type
                  </label>
                  <select
                    value={movieForm.contentType}
                    onChange={(e) =>
                      setMovieForm({
                        ...movieForm,
                        contentType: e.target.value as ContentType,
                      })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-3.5 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  >
                    <option value="movie">Movie</option>
                    <option value="series">Series</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-white/65 mb-1">
                    DJ / VJ Name
                  </label>
                  <input
                    type="text"
                    value={movieForm.djName}
                    onChange={(e) =>
                      setMovieForm({ ...movieForm, djName: e.target.value })
                    }
                    placeholder="DJ Afro / DJ Mack / DJ World"
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-3.5 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs text-white/65 mb-1">
                    Quality Label
                  </label>
                  <select
                    value={movieForm.qualityLabel}
                    onChange={(e) =>
                      setMovieForm({
                        ...movieForm,
                        qualityLabel: e.target.value as QualityLabel,
                      })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-3.5 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  >
                    <option value="FHD">FHD</option>
                    <option value="HD">HD</option>
                    <option value="4K">4K</option>
                    <option value="SD">SD</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-white/65 mb-1">
                    Release Year
                  </label>
                  <input
                    type="number"
                    value={movieForm.releaseYear}
                    onChange={(e) =>
                      setMovieForm({
                        ...movieForm,
                        releaseYear: Number(e.target.value),
                      })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-3.5 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs text-white/65 mb-1">
                    Duration (e.g. 1h 52m)
                  </label>
                  <input
                    type="text"
                    value={movieForm.duration}
                    onChange={(e) =>
                      setMovieForm({ ...movieForm, duration: e.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-3.5 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs text-white/65 mb-1">
                    Rating (0 - 10)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="10"
                    value={movieForm.rating}
                    onChange={(e) =>
                      setMovieForm({
                        ...movieForm,
                        rating: Number(e.target.value),
                      })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-3.5 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs text-white/65 mb-1">
                    Poster URL (supports Google Drive link)
                  </label>
                  <input
                    type="text"
                    value={movieForm.posterUrl}
                    onChange={(e) =>
                      setMovieForm({ ...movieForm, posterUrl: e.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-3.5 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs text-white/65 mb-1">
                    Backdrop URL (supports Google Drive link)
                  </label>
                  <input
                    type="text"
                    value={movieForm.backdropUrl}
                    onChange={(e) =>
                      setMovieForm({
                        ...movieForm,
                        backdropUrl: e.target.value,
                      })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-3.5 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs text-white/65 mb-1">
                    Stream URL (MP4, HLS .m3u8, or Google Drive share link)
                  </label>
                  <input
                    type="text"
                    value={movieForm.streamUrl}
                    onChange={(e) =>
                      setMovieForm({ ...movieForm, streamUrl: e.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-3.5 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs text-white/65 mb-1">
                    Download URL (optional override)
                  </label>
                  <input
                    type="text"
                    value={movieForm.downloadUrl}
                    onChange={(e) =>
                      setMovieForm({
                        ...movieForm,
                        downloadUrl: e.target.value,
                      })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-3.5 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs text-white/65 mb-1">
                    Categories (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={movieForm.categoriesText}
                    onChange={(e) =>
                      setMovieForm({
                        ...movieForm,
                        categoriesText: e.target.value,
                      })
                    }
                    placeholder="Action, Thriller, Drama"
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-3.5 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs text-white/65 mb-1">
                    Cast (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={movieForm.castText}
                    onChange={(e) =>
                      setMovieForm({ ...movieForm, castText: e.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-3.5 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs text-white/65 mb-1">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={movieForm.description}
                    onChange={(e) =>
                      setMovieForm({
                        ...movieForm,
                        description: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0A0A0E] p-3 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    ['isPublished', 'Published'],
                    ['isFeatured', 'Featured'],
                    ['isPopular', 'Popular'],
                    ['isRecommended', 'Recommended'],
                    ['requiresSubscription', 'Requires Pass'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0A0A0E] px-3 py-2 text-xs text-white cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={movieForm[key]}
                      onChange={(e) =>
                        setMovieForm({
                          ...movieForm,
                          [key]: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#E5B84B]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMovieForm(false)}
                  className="min-h-[44px] rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-white/80 hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMovie}
                  className="min-h-[44px] rounded-xl bg-[#E5B84B] px-6 py-2 text-sm font-bold text-[#0A0A0E] hover:bg-[#d4a537]"
                >
                  {savingMovie ? 'Saving...' : 'Save Title'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MANAGE EPISODES & PARTS MODAL */}
      {managingMovie && (
        <div className="fixed inset-0 z-[70] overflow-y-auto bg-black/85 backdrop-blur-sm p-4">
          <div className="mx-auto max-w-3xl rounded-3xl border border-white/15 bg-[#13141A] p-6 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <h2 className="text-lg font-bold text-white">
                  Episodes &amp; Parts — {managingMovie.title}
                </h2>
                <p className="text-xs text-white/55">
                  Manage subcollections for {managingMovie.contentType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManagingMovie(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Episodes Manager */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#E5B84B]">
                Episodes ({episodes.length})
              </h3>
              <form
                onSubmit={handleSaveEpisode}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-2xl border border-white/10 bg-[#0A0A0E] p-4"
              >
                <input
                  type="number"
                  placeholder="Season #"
                  value={epForm.seasonNumber}
                  onChange={(e) =>
                    setEpForm({
                      ...epForm,
                      seasonNumber: Number(e.target.value),
                    })
                  }
                  className="h-10 rounded-lg border border-white/10 bg-[#13141A] px-3 text-xs text-white"
                />
                <input
                  type="number"
                  placeholder="Episode #"
                  value={epForm.episodeNumber}
                  onChange={(e) =>
                    setEpForm({
                      ...epForm,
                      episodeNumber: Number(e.target.value),
                    })
                  }
                  className="h-10 rounded-lg border border-white/10 bg-[#13141A] px-3 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Duration (45m)"
                  value={epForm.duration}
                  onChange={(e) =>
                    setEpForm({ ...epForm, duration: e.target.value })
                  }
                  className="h-10 rounded-lg border border-white/10 bg-[#13141A] px-3 text-xs text-white"
                />
                <input
                  type="text"
                  required
                  placeholder="Episode Title *"
                  value={epForm.title}
                  onChange={(e) =>
                    setEpForm({ ...epForm, title: e.target.value })
                  }
                  className="h-10 sm:col-span-3 rounded-lg border border-white/10 bg-[#13141A] px-3 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Stream URL (MP4 / HLS / Drive)"
                  value={epForm.streamUrl}
                  onChange={(e) =>
                    setEpForm({ ...epForm, streamUrl: e.target.value })
                  }
                  className="h-10 sm:col-span-3 rounded-lg border border-white/10 bg-[#13141A] px-3 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Download URL (optional)"
                  value={epForm.downloadUrl}
                  onChange={(e) =>
                    setEpForm({ ...epForm, downloadUrl: e.target.value })
                  }
                  className="h-10 sm:col-span-2 rounded-lg border border-white/10 bg-[#13141A] px-3 text-xs text-white"
                />
                <button
                  type="submit"
                  className="h-10 rounded-lg bg-[#E5B84B] px-4 text-xs font-bold text-[#0A0A0E]"
                >
                  {epForm.id ? 'Update Episode' : 'Add Episode'}
                </button>
              </form>

              <div className="space-y-2 max-h-48 overflow-y-auto">
                {episodes.map((ep) => (
                  <div
                    key={ep.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-black/40 px-3.5 py-2.5 text-xs"
                  >
                    <span className="text-white truncate">
                      S{ep.seasonNumber} E{ep.episodeNumber} · {ep.title}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setEpForm({
                            id: ep.id,
                            seasonNumber: ep.seasonNumber,
                            episodeNumber: ep.episodeNumber,
                            title: ep.title,
                            description: ep.description,
                            duration: ep.duration,
                            thumbnailUrl: ep.thumbnailUrl,
                            streamUrl: ep.streamUrl,
                            downloadUrl: ep.downloadUrl,
                            isPublished: ep.isPublished,
                          })
                        }
                        className="text-[#E5B84B] hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteEpisodeAdmin(managingMovie.id, ep.id);
                          await reloadSubItems(managingMovie.id);
                        }}
                        className="text-red-400 hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Parts Manager */}
            <div className="space-y-3 border-t border-white/10 pt-5">
              <h3 className="text-sm font-bold text-[#E5B84B]">
                Movie Parts ({parts.length})
              </h3>
              <form
                onSubmit={handleSavePart}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-2xl border border-white/10 bg-[#0A0A0E] p-4"
              >
                <input
                  type="number"
                  placeholder="Part #"
                  value={partForm.partNumber}
                  onChange={(e) =>
                    setPartForm({
                      ...partForm,
                      partNumber: Number(e.target.value),
                    })
                  }
                  className="h-10 rounded-lg border border-white/10 bg-[#13141A] px-3 text-xs text-white"
                />
                <input
                  type="text"
                  required
                  placeholder="Part Title *"
                  value={partForm.title}
                  onChange={(e) =>
                    setPartForm({ ...partForm, title: e.target.value })
                  }
                  className="h-10 rounded-lg border border-white/10 bg-[#13141A] px-3 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Duration (55m)"
                  value={partForm.duration}
                  onChange={(e) =>
                    setPartForm({ ...partForm, duration: e.target.value })
                  }
                  className="h-10 rounded-lg border border-white/10 bg-[#13141A] px-3 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Stream URL"
                  value={partForm.streamUrl}
                  onChange={(e) =>
                    setPartForm({ ...partForm, streamUrl: e.target.value })
                  }
                  className="h-10 sm:col-span-2 rounded-lg border border-white/10 bg-[#13141A] px-3 text-xs text-white"
                />
                <button
                  type="submit"
                  className="h-10 rounded-lg bg-[#E5B84B] px-4 text-xs font-bold text-[#0A0A0E]"
                >
                  {partForm.id ? 'Update Part' : 'Add Part'}
                </button>
              </form>

              <div className="space-y-2 max-h-40 overflow-y-auto">
                {parts.map((pt) => (
                  <div
                    key={pt.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-black/40 px-3.5 py-2.5 text-xs"
                  >
                    <span className="text-white truncate">
                      Part {pt.partNumber} · {pt.title}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setPartForm({
                            id: pt.id,
                            partNumber: pt.partNumber,
                            title: pt.title,
                            duration: pt.duration,
                            streamUrl: pt.streamUrl,
                            downloadUrl: pt.downloadUrl,
                            isPublished: pt.isPublished,
                          })
                        }
                        className="text-[#E5B84B] hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deletePartAdmin(managingMovie.id, pt.id);
                          await reloadSubItems(managingMovie.id);
                        }}
                        className="text-red-400 hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
