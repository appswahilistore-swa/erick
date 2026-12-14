import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Info,
  Play,
  Plus,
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
  HERO_FALLBACK_IMAGE,
  normalizeQualityLabel,
  resolveMediaImageUrl,
} from '../lib/mediaUtils';
import { PosterCard } from './PosterCard';

interface HomeViewProps {
  movies: Movie[];
  categories: Category[];
  settings: AppSettings;
  favorites: FavoriteItem[];
  viewingHistory: ViewingHistoryItem[];
  isSignedIn: boolean;
  onSelectMovie: (movie: Movie) => void;
  onQuickPlay: (movie: Movie) => void;
  onToggleFavorite: (movie: Movie) => void;
  onRequireAuth: () => void;
  onSeeAllBrowse: (opts?: {
    type?: 'all' | 'movie' | 'series';
    category?: string;
    sort?: 'newest' | 'rating' | 'az';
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
  onSelectMovie,
  onQuickPlay,
  onToggleFavorite,
  onRequireAuth,
  onSeeAllBrowse,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [heroImgError, setHeroImgError] = useState(false);

  const heroMovie = useMemo(() => {
    if (settings.featuredMovieId) {
      const explicit = movies.find((m) => m.id === settings.featuredMovieId);
      if (explicit) return explicit;
    }
    return movies.find((m) => m.isFeatured) || movies[0] || null;
  }, [movies, settings.featuredMovieId]);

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

  const continueWatchingMovies = useMemo(() => {
    const list: Movie[] = [];
    const seen = new Set<string>();
    for (const h of viewingHistory) {
      if (seen.has(h.movieId)) continue;
      const found = movies.find((m) => m.id === h.movieId);
      if (found) {
        seen.add(h.movieId);
        list.push(found);
      }
      if (list.length >= 12) break;
    }
    return list;
  }, [viewingHistory, movies]);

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

  const heroImageUrl = heroMovie
    ? resolveMediaImageUrl(heroMovie.backdropUrl) ||
      resolveMediaImageUrl(heroMovie.posterUrl) ||
      HERO_FALLBACK_IMAGE
    : HERO_FALLBACK_IMAGE;

  return (
    <div className="space-y-8 pb-10">
      {/* Optional Announcement Banner */}
      {settings.announcementBanner && (
        <div className="mx-4 sm:mx-6 lg:mx-8 mt-3 rounded-xl border border-[#E5B84B]/25 bg-[#E5B84B]/10 px-4 py-2.5 text-xs sm:text-sm font-medium text-[#F8F9FA]">
          {settings.announcementBanner}
        </div>
      )}

      {/* Full-Bleed Hero Banner */}
      <section className="relative min-h-[430px] sm:min-h-[520px] lg:min-h-[560px] w-full overflow-hidden bg-[#13141A]">
        <img
          src={heroImgError ? HERO_FALLBACK_IMAGE : heroImageUrl}
          alt={heroMovie?.title || 'WORLD MOVIE Featured Cinema'}
          referrerPolicy="no-referrer"
          onError={() => setHeroImgError(true)}
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0E] via-[#0A0A0E]/55 to-black/35" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0A0A0E]/95 via-[#0A0A0E]/45 to-transparent" />

        <div className="relative z-10 mx-auto flex min-h-[430px] sm:min-h-[520px] lg:min-h-[560px] max-w-7xl flex-col justify-end px-4 sm:px-6 lg:px-8 pb-8 sm:pb-12">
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
                Stream movies and series with DJ narration across iPhone and desktop.
              </p>
            </div>
          )}
        </div>
      </section>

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

        {continueWatchingMovies.length > 0 && (
          <CarouselRow
            title="Continue Watching"
            items={continueWatchingMovies}
            onSelectMovie={onSelectMovie}
            historyMap={historyMap}
          />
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
      </div>
    </div>
  );
};
