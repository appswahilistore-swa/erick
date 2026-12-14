import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Film,
  Info,
  Lock,
  LogIn,
  Play,
  Plus,
  RefreshCw,
  Star,
} from 'lucide-react';
import {
  AppSettings,
  Category,
  FavoriteItem,
  Movie,
  ViewingHistoryItem,
} from '../types/cinema';
import {
  formatPlaybackTime,
  HERO_FALLBACK_IMAGE,
  normalizeQualityLabel,
} from '../lib/mediaUtils';
import { PosterCard } from './PosterCard';
import { ResolvedImage } from './ResolvedImage';

interface HomeViewProps {
  movies: Movie[];
  categories: Category[];
  settings: AppSettings;
  favorites: FavoriteItem[];
  viewingHistory: ViewingHistoryItem[];
  isSignedIn: boolean;
  catalogError: 'permission-denied' | 'offline' | 'error' | null;
  onSelectMovie: (movie: Movie) => void;
  onQuickPlay: (movie: Movie) => void;
  onToggleFavorite: (movie: Movie) => void;
  onRequireAuth: () => void;
  onRetrySync: () => void;
  onSeeAllBrowse: (opts?: {
    type?: 'all' | 'movie' | 'series';
    category?: string;
    dj?: string;
    sort?: 'newest' | 'rating' | 'az' | 'downloads';
  }) => void;
}

interface CarouselRowProps {
  title: string;
  items: Movie[];
  onSelectMovie: (movie: Movie) => void;
  onSeeAll?: () => void;
  historyMap?: Map<string, ViewingHistoryItem>;
}

const CarouselRow: React.FC<CarouselRowProps> = ({
  title,
  items,
  onSelectMovie,
  onSeeAll,
  historyMap,
}) => {
  if (items.length === 0) return null;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between px-4 sm:px-6 lg:px-8">
        <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white">
          {title}
        </h2>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            className="min-h-[40px] inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#E5B84B] hover:underline whitespace-nowrap"
          >
            <span>See all</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-8 pb-1">
        {items.map((movie) => {
          const hist = historyMap?.get(movie.id);
          const pct =
            hist && hist.durationMs > 0
              ? (hist.positionMs / hist.durationMs) * 100
              : undefined;
          return (
            <PosterCard
              key={movie.id}
              movie={movie}
              compact
              progressPercent={pct}
              onSelect={onSelectMovie}
            />
          );
        })}
      </div>
    </section>
  );
};

export const HomeView: React.FC<HomeViewProps> = ({
  movies,
  categories,
  settings,
  favorites,
  viewingHistory,
  isSignedIn,
  catalogError,
  onSelectMovie,
  onQuickPlay,
  onToggleFavorite,
  onRequireAuth,
  onRetrySync,
  onSeeAllBrowse,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  // Rotating Featured Hero Carousel (up to 5 titles)
  const heroSlides = useMemo(() => {
    const list: Movie[] = [];
    const seen = new Set<string>();
    const addUnique = (m?: Movie) => {
      if (m && !seen.has(m.id)) {
        seen.add(m.id);
        list.push(m);
      }
    };

    if (settings.featuredMovieId) {
      addUnique(movies.find((m) => m.id === settings.featuredMovieId));
    }
    movies.filter((m) => m.isFeatured).forEach(addUnique);
    if (list.length === 0) {
      movies.slice(0, 5).forEach(addUnique);
    }
    return list.slice(0, 5);
  }, [movies, settings.featuredMovieId]);

  useEffect(() => {
    if (heroIndex >= heroSlides.length) {
      setHeroIndex(0);
    }
  }, [heroIndex, heroSlides.length]);

  useEffect(() => {
    if (heroSlides.length <= 1 || heroPaused) return;
    const timer = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroSlides.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [heroSlides.length, heroPaused]);

  const heroMovie = heroSlides[heroIndex] || null;

  const favoriteIds = useMemo(
    () => new Set(favorites.map((f) => f.movieId)),
    [favorites]
  );

  const historyMap = useMemo(() => {
    const map = new Map<string, ViewingHistoryItem>();
    viewingHistory.forEach((h) => {
      if (!map.has(h.movieId)) map.set(h.movieId, h);
    });
    return map;
  }, [viewingHistory]);

  const continueWatchingEntries = useMemo(() => {
    const entries: { movie: Movie; history: ViewingHistoryItem }[] = [];
    const seen = new Set<string>();
    for (const h of viewingHistory) {
      if (seen.has(h.movieId)) continue;
      const found = movies.find((m) => m.id === h.movieId);
      if (found) {
        seen.add(h.movieId);
        entries.push({ movie: found, history: h });
      }
      if (entries.length >= 12) break;
    }
    return entries;
  }, [viewingHistory, movies]);

  const djSpotlights = useMemo(() => {
    const counts = new Map<string, number>();
    movies.forEach((m) => {
      const dj = (m.djName || 'DJ World').trim();
      counts.set(dj, (counts.get(dj) || 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, count]) => ({ name, count }));
  }, [movies]);

  const categoryFiltered = useMemo(() => {
    if (selectedCategory === 'All') return [];
    const lower = selectedCategory.toLowerCase();
    return movies.filter((m) =>
      m.categories.some((c) => c.toLowerCase() === lower)
    );
  }, [movies, selectedCategory]);

  const popularMovies = useMemo(
    () => movies.filter((m) => m.isPopular).slice(0, 16),
    [movies]
  );

  const seriesItems = useMemo(
    () => movies.filter((m) => m.contentType === 'series').slice(0, 16),
    [movies]
  );

  const romanceMovies = useMemo(
    () =>
      movies
        .filter((m) =>
          m.categories.some((c) => /romance|love|drama/i.test(c))
        )
        .slice(0, 16),
    [movies]
  );

  const recentMovies = useMemo(
    () => [...movies].sort((a, b) => b.releaseYear - a.releaseYear).slice(0, 16),
    [movies]
  );

  const recommendedMovies = useMemo(
    () => movies.filter((m) => m.isRecommended).slice(0, 16),
    [movies]
  );

  const topRatedMovies = useMemo(
    () =>
      [...movies]
        .sort((a, b) => (b.rating || 0) - (a.rating || 0))
        .slice(0, 16),
    [movies]
  );

  const heroImageRaw = heroMovie
    ? heroMovie.backdropUrl || heroMovie.posterUrl || HERO_FALLBACK_IMAGE
    : HERO_FALLBACK_IMAGE;

  return (
    <div className="space-y-8 pb-10">
      {/* Optional Announcement Banner */}
      {settings.announcementBanner && (
        <div className="mx-4 sm:mx-6 lg:mx-8 mt-3 rounded-xl border border-[#E5B84B]/25 bg-[#E5B84B]/10 px-4 py-2.5 text-xs sm:text-sm font-medium text-[#F8F9FA]">
          {settings.announcementBanner}
        </div>
      )}

      {/* Full-Bleed Rotating Hero Banner */}
      <section
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
        className="relative min-h-[440px] sm:min-h-[520px] lg:min-h-[560px] w-full overflow-hidden bg-[#13141A]"
      >
        <ResolvedImage
          src={heroImageRaw}
          fallbackSrc={HERO_FALLBACK_IMAGE}
          alt={heroMovie?.title || 'WORLD MOVIE Featured Cinema'}
          className="absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0E] via-[#0A0A0E]/55 to-black/35" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0A0A0E]/95 via-[#0A0A0E]/45 to-transparent" />

        {heroSlides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() =>
                setHeroIndex(
                  (prev) => (prev - 1 + heroSlides.length) % heroSlides.length
                )
              }
              aria-label="Previous featured title"
              className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white/80 hover:bg-black/75 hover:text-white backdrop-blur-md transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setHeroIndex((prev) => (prev + 1) % heroSlides.length)
              }
              aria-label="Next featured title"
              className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white/80 hover:bg-black/75 hover:text-white backdrop-blur-md transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        <div className="relative z-10 mx-auto flex min-h-[440px] sm:min-h-[520px] lg:min-h-[560px] max-w-7xl flex-col justify-end px-4 sm:px-6 lg:px-8 pb-8 sm:pb-12">
          {heroMovie ? (
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#E5B84B]">
                {settings.featuredBadge || 'Featured Premiere'}
              </p>

              <h1 className="mt-2 text-3xl sm:text-5xl font-extrabold tracking-tight text-white text-balance leading-[1.08]">
                {heroMovie.title}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-white/80">
                <span className="inline-flex items-center gap-1 font-semibold text-white tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-[#E5B84B] text-[#E5B84B]" />
                  {heroMovie.rating ? heroMovie.rating.toFixed(1) : '8.5'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{heroMovie.releaseYear}</span>
                {heroMovie.duration && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{heroMovie.duration}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#E5B84B]">
                  {normalizeQualityLabel(heroMovie.qualityLabel)}
                </span>
                <span aria-hidden="true">·</span>
                <span>{heroMovie.djName || 'DJ World'}</span>
              </div>

              {heroMovie.description && (
                <p className="mt-3 text-sm sm:text-base text-white/75 line-clamp-2 sm:line-clamp-3 max-w-xl">
                  {heroMovie.description}
                </p>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onQuickPlay(heroMovie)}
                  className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#E5B84B] px-6 py-2.5 text-sm font-bold text-[#0A0A0E] hover:bg-[#d4a537] transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Play</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!isSignedIn) onRequireAuth();
                    else onToggleFavorite(heroMovie);
                  }}
                  className="min-h-[46px] inline-flex items-center gap-2 rounded-xl border border-white/20 bg-black/50 backdrop-blur-md px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/15 transition-colors whitespace-nowrap"
                >
                  {favoriteIds.has(heroMovie.id) ? (
                    <>
                      <Check className="w-4 h-4 text-[#E5B84B]" />
                      <span>In My List</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>My List</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onSelectMovie(heroMovie)}
                  className="min-h-[46px] inline-flex items-center gap-2 rounded-xl border border-white/20 bg-black/50 backdrop-blur-md px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/15 transition-colors whitespace-nowrap"
                >
                  <Info className="w-4 h-4" />
                  <span>Info</span>
                </button>
              </div>

              {heroSlides.length > 1 && (
                <div className="mt-5 flex items-center gap-2" aria-label="Featured titles switcher">
                  {heroSlides.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setHeroIndex(idx)}
                      aria-label={`Show ${slide.title}`}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === heroIndex
                          ? 'w-7 bg-[#E5B84B]'
                          : 'w-2 bg-white/30 hover:bg-white/55'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#E5B84B]">
                WORLD MOVIE
              </p>
              <h1 className="mt-2 text-3xl sm:text-5xl font-extrabold tracking-tight text-white text-balance">
                Cinema without borders
              </h1>
              <p className="mt-3 text-sm sm:text-base text-white/75">
                {catalogError === 'permission-denied' && !isSignedIn
                  ? 'Sign in with Google to sync movies, series, and DJ collections directly from your WORLD MOVIE account.'
                  : catalogError === 'permission-denied'
                    ? 'Database access was denied for this session. Retry or switch Google accounts to sync the catalog.'
                    : catalogError === 'offline'
                      ? 'Unable to reach the catalog server. Check your internet connection and try again.'
                      : 'Stream movies and series with DJ narration across iPhone and desktop.'}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                {!isSignedIn && (
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#E5B84B] px-6 py-2.5 text-sm font-bold text-[#0A0A0E] hover:bg-[#d4a537] transition-colors whitespace-nowrap"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Continue with Google</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onRetrySync}
                  className="min-h-[46px] inline-flex items-center gap-2 rounded-xl border border-white/20 bg-black/50 backdrop-blur-md px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/15 transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Retry Sync</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {movies.length === 0 && (
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-white/10 bg-[#13141A] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E5B84B]/15 text-[#E5B84B]">
                {catalogError === 'permission-denied' ? (
                  <Lock className="w-5 h-5" />
                ) : (
                  <Film className="w-5 h-5" />
                )}
              </div>
              <div>
                <h2 className="text-base font-bold text-white">
                  {catalogError === 'permission-denied' && !isSignedIn
                    ? 'Sign in required to load the app catalog'
                    : catalogError === 'permission-denied'
                      ? 'Unable to read catalog from Firestore'
                      : 'No published titles available yet'}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-white/65">
                  {catalogError === 'permission-denied' && !isSignedIn
                    ? 'Your connected app database requires Google Sign-In before reading movies and series.'
                    : catalogError === 'permission-denied'
                      ? 'Your Firestore rules denied read access for this account. Try refreshing or signing in again.'
                      : 'Published movies and series added in the platform will appear here automatically.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              {!isSignedIn && (
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#E5B84B] px-4 py-2 text-xs sm:text-sm font-bold text-[#0A0A0E] hover:bg-[#d4a537] whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Sign In</span>
                </button>
              )}
              <button
                type="button"
                onClick={onRetrySync}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-white/10 whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Category Filter Bar */}
      {categories.length > 0 && (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className={`min-h-[40px] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === 'All'
                  ? 'bg-[#E5B84B] text-[#0A0A0E]'
                  : 'bg-[#13141A] border border-white/10 text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.name)}
                className={`min-h-[40px] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat.name
                    ? 'bg-[#E5B84B] text-[#0A0A0E]'
                    : 'bg-[#13141A] border border-white/10 text-white/75 hover:text-white hover:bg-white/10'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Carousels */}
      <div className="mx-auto max-w-7xl space-y-8">
        {selectedCategory !== 'All' && (
          <CarouselRow
            title={selectedCategory}
            items={categoryFiltered}
            onSelectMovie={onSelectMovie}
            historyMap={historyMap}
            onSeeAll={() => onSeeAllBrowse({ category: selectedCategory })}
          />
        )}

        {/* Enhanced Continue Watching Wide Cards */}
        {continueWatchingEntries.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between px-4 sm:px-6 lg:px-8">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                Continue Watching
              </h2>
            </div>

            <div className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-8 pb-1">
              {continueWatchingEntries.map(({ movie, history }) => {
                const thumbRaw = movie.backdropUrl || movie.posterUrl;
                const pct =
                  history.durationMs > 0
                    ? Math.min(
                        100,
                        Math.max(4, (history.positionMs / history.durationMs) * 100)
                      )
                    : 15;
                const remainingSec =
                  history.durationMs > history.positionMs
                    ? Math.floor((history.durationMs - history.positionMs) / 1000)
                    : 0;

                return (
                  <button
                    key={history.id}
                    type="button"
                    onClick={() => onSelectMovie(movie)}
                    className="group w-[236px] sm:w-[272px] shrink-0 text-left rounded-2xl border border-white/[0.08] bg-[#13141A] overflow-hidden transition-transform duration-200 active:scale-[0.98] hover:border-[#E5B84B]/40"
                  >
                    <div className="relative aspect-video w-full bg-black/50 overflow-hidden">
                      <ResolvedImage
                        src={thumbRaw}
                        alt={movie.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                        fallback={
                          <div className="flex h-full w-full items-center justify-center">
                            <Film className="w-7 h-7 text-[#E5B84B]/60" />
                          </div>
                        }
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E5B84B]/95 text-[#0A0A0E] shadow-lg group-hover:scale-105 transition-transform">
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </div>
                      </div>
                      <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                        <div
                          className="h-full bg-[#E5B84B]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="p-3">
                      <h3 className="text-sm font-semibold text-white truncate group-hover:text-[#E5B84B] transition-colors">
                        {movie.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-white/60 truncate">
                        {history.itemLabel || 'Resume'}
                        {remainingSec > 60
                          ? ` · ${formatPlaybackTime(remainingSec)} left`
                          : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Quick DJ / VJ Browse Strip */}
        {djSpotlights.length > 1 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between px-4 sm:px-6 lg:px-8">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                Browse by DJ / VJ
              </h2>
              <button
                type="button"
                onClick={() => onSeeAllBrowse({})}
                className="min-h-[40px] inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#E5B84B] hover:underline whitespace-nowrap"
              >
                <span>All DJs</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="flex gap-2.5 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-8">
              {djSpotlights.map((dj) => (
                <button
                  key={dj.name}
                  type="button"
                  onClick={() => onSeeAllBrowse({ dj: dj.name })}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#13141A] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:border-[#E5B84B]/50 hover:text-[#E5B84B] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{dj.name}</span>
                  <span className="font-mono text-[11px] text-white/45">
                    {dj.count}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {settings.showPopularSection && (
          <CarouselRow
            title="Popular Now"
            items={popularMovies}
            onSelectMovie={onSelectMovie}
            historyMap={historyMap}
            onSeeAll={() => onSeeAllBrowse({ sort: 'rating' })}
          />
        )}

        {settings.showSeriesSection && (
          <CarouselRow
            title="Series & Shows"
            items={seriesItems}
            onSelectMovie={onSelectMovie}
            historyMap={historyMap}
            onSeeAll={() => onSeeAllBrowse({ type: 'series' })}
          />
        )}

        {settings.showRomanceSection && (
          <CarouselRow
            title="Romance & Drama"
            items={romanceMovies}
            onSelectMovie={onSelectMovie}
            historyMap={historyMap}
            onSeeAll={() => onSeeAllBrowse({ category: 'Romance' })}
          />
        )}

        {settings.showRecentSection && (
          <CarouselRow
            title="Recently Added"
            items={recentMovies}
            onSelectMovie={onSelectMovie}
            historyMap={historyMap}
            onSeeAll={() => onSeeAllBrowse({ sort: 'newest' })}
          />
        )}

        {settings.showRecommendedSection && (
          <CarouselRow
            title="Recommended For You"
            items={recommendedMovies}
            onSelectMovie={onSelectMovie}
            historyMap={historyMap}
            onSeeAll={() => onSeeAllBrowse({ sort: 'rating' })}
          />
        )}

        <CarouselRow
          title="Top Rated"
          items={topRatedMovies}
          onSelectMovie={onSelectMovie}
          historyMap={historyMap}
          onSeeAll={() => onSeeAllBrowse({ sort: 'rating' })}
        />
      </div>
    </div>
  );
};
