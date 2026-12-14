import React, { useEffect, useMemo, useRef } from 'react';
import { Film, Lock, LogIn, RefreshCw, Search, SlidersHorizontal, X } from 'lucide-react';
import { Category, Movie } from '../types/cinema';
import { normalizeQualityLabel } from '../lib/mediaUtils';
import { PosterCard } from './PosterCard';

interface BrowseViewProps {
  movies: Movie[];
  categories: Category[];
  isSignedIn: boolean;
  catalogError: 'permission-denied' | 'offline' | 'error' | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  contentTypeFilter: 'all' | 'movie' | 'series';
  onContentTypeChange: (t: 'all' | 'movie' | 'series') => void;
  categoryFilter: string;
  onCategoryChange: (c: string) => void;
  djFilter: string;
  onDjChange: (dj: string) => void;
  qualityFilter: string;
  onQualityChange: (q: string) => void;
  sortBy: 'newest' | 'rating' | 'az' | 'downloads';
  onSortChange: (s: 'newest' | 'rating' | 'az' | 'downloads') => void;
  onSelectMovie: (movie: Movie) => void;
  onRequireAuth: () => void;
  onRetrySync: () => void;
  autoFocusSearch?: boolean;
}

export const BrowseView: React.FC<BrowseViewProps> = ({
  movies,
  categories,
  isSignedIn,
  catalogError,
  searchQuery,
  onSearchChange,
  contentTypeFilter,
  onContentTypeChange,
  categoryFilter,
  onCategoryChange,
  djFilter,
  onDjChange,
  qualityFilter,
  onQualityChange,
  sortBy,
  onSortChange,
  onSelectMovie,
  onRequireAuth,
  onRetrySync,
  autoFocusSearch = false,
}) => {
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocusSearch) {
      searchInputRef.current?.focus();
    }
  }, [autoFocusSearch]);

  const djOptions = useMemo(() => {
    const set = new Set<string>();
    movies.forEach((m) => {
      const name = (m.djName || 'DJ World').trim();
      if (name) set.add(name);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [movies]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(categories.map((c) => c.name));
    movies.forEach((m) => m.categories.forEach((c) => set.add(c)));
    return Array.from(set).filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [categories, movies]);

  const filteredMovies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = movies.filter((m) => {
      if (contentTypeFilter !== 'all' && m.contentType !== contentTypeFilter) {
        return false;
      }
      if (
        categoryFilter !== 'All' &&
        !m.categories.some(
          (c) => c.toLowerCase() === categoryFilter.toLowerCase()
        )
      ) {
        return false;
      }
      if (
        djFilter !== 'All' &&
        (m.djName || 'DJ World').trim().toLowerCase() !==
          djFilter.toLowerCase()
      ) {
        return false;
      }
      if (
        qualityFilter !== 'All' &&
        normalizeQualityLabel(m.qualityLabel) !== qualityFilter
      ) {
        return false;
      }
      if (!q) return true;

      const haystack = [
        m.title,
        m.djName,
        m.description,
        String(m.releaseYear),
        m.qualityLabel,
        ...m.categories,
        ...m.cast,
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });

    list.sort((a, b) => {
      if (sortBy === 'rating') {
        return (b.rating || 0) - (a.rating || 0) || b.releaseYear - a.releaseYear;
      }
      if (sortBy === 'downloads') {
        return (b.downloadCount || 0) - (a.downloadCount || 0) || b.releaseYear - a.releaseYear;
      }
      if (sortBy === 'az') {
        return a.title.localeCompare(b.title);
      }
      return b.releaseYear - a.releaseYear || a.title.localeCompare(b.title);
    });

    return list;
  }, [
    movies,
    searchQuery,
    contentTypeFilter,
    categoryFilter,
    djFilter,
    qualityFilter,
    sortBy,
  ]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    contentTypeFilter !== 'all' ||
    categoryFilter !== 'All' ||
    djFilter !== 'All' ||
    qualityFilter !== 'All';

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-12">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Browse &amp; Search
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-white/60 tabular-nums">
            {filteredMovies.length}{' '}
            {filteredMovies.length === 1 ? 'title' : 'titles'} available
          </p>
        </div>

        {/* Segmented Switch: All | Movies | Series */}
        <div className="inline-flex items-center rounded-xl border border-white/10 bg-[#13141A] p-1 self-start">
          {(['all', 'movie', 'series'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => onContentTypeChange(type)}
              className={`min-h-[40px] rounded-lg px-4 py-1.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                contentTypeFilter === type
                  ? 'bg-[#E5B84B] text-[#0A0A0E]'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              {type === 'all' ? 'All' : type === 'movie' ? 'Movies' : 'Series'}
            </button>
          ))}
        </div>
      </div>

      {/* Search + Filter Controls */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="relative lg:col-span-5">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/45" />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search title, DJ/VJ, cast, genre, year, quality..."
            className="h-12 w-full rounded-xl border border-white/10 bg-[#13141A] pl-10 pr-10 text-sm text-white placeholder:text-white/40 focus:border-[#E5B84B] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-white/50 hover:text-white"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 lg:col-span-7">
          <select
            value={categoryFilter}
            onChange={(e) => onCategoryChange(e.target.value)}
            aria-label="Filter by Category"
            className="h-12 rounded-xl border border-white/10 bg-[#13141A] px-3 text-xs sm:text-sm text-white focus:border-[#E5B84B] focus:outline-none"
          >
            <option value="All">All Categories</option>
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={djFilter}
            onChange={(e) => onDjChange(e.target.value)}
            aria-label="Filter by DJ/VJ"
            className="h-12 rounded-xl border border-white/10 bg-[#13141A] px-3 text-xs sm:text-sm text-white focus:border-[#E5B84B] focus:outline-none"
          >
            <option value="All">All DJs / VJs</option>
            {djOptions.map((dj) => (
              <option key={dj} value={dj}>
                {dj}
              </option>
            ))}
          </select>

          <select
            value={qualityFilter}
            onChange={(e) => onQualityChange(e.target.value)}
            aria-label="Filter by Quality"
            className="h-12 rounded-xl border border-white/10 bg-[#13141A] px-3 text-xs sm:text-sm text-white focus:border-[#E5B84B] focus:outline-none"
          >
            <option value="All">All Quality</option>
            <option value="4K">4K</option>
            <option value="FHD">FHD</option>
            <option value="HD">HD</option>
            <option value="SD">SD</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) =>
              onSortChange(
                e.target.value as 'newest' | 'rating' | 'az' | 'downloads'
              )
            }
            aria-label="Sort movies"
            className="h-12 rounded-xl border border-white/10 bg-[#13141A] px-3 text-xs sm:text-sm text-white focus:border-[#E5B84B] focus:outline-none"
          >
            <option value="newest">Newest</option>
            <option value="rating">Top Rated</option>
            <option value="downloads">Most Downloaded</option>
            <option value="az">A - Z</option>
          </select>
        </div>
      </div>

      {hasActiveFilters && (
        <div className="flex items-center justify-between text-xs text-white/60">
          <span className="inline-flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#E5B84B]" />
            Showing filtered results
          </span>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onContentTypeChange('all');
              onCategoryChange('All');
              onDjChange('All');
              onQualityChange('All');
            }}
            className="font-semibold text-[#E5B84B] hover:underline"
          >
            Reset filters
          </button>
        </div>
      )}

      {/* Responsive Poster Grid */}
      {movies.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#13141A] py-16 px-4 text-center">
          {catalogError === 'permission-denied' ? (
            <Lock className="w-10 h-10 text-[#E5B84B] mb-3" />
          ) : (
            <Film className="w-10 h-10 text-white/25 mb-3" />
          )}
          <h3 className="text-base font-semibold text-white">
            {catalogError === 'permission-denied' && !isSignedIn
              ? 'Sign in with Google to browse titles'
              : catalogError === 'permission-denied'
                ? 'Database permission denied'
                : 'No titles loaded yet'}
          </h3>
          <p className="mt-1 text-xs sm:text-sm text-white/60 max-w-md">
            {catalogError === 'permission-denied' && !isSignedIn
              ? 'Your connected app database requires Google Sign-In to load movies and series.'
              : catalogError === 'permission-denied'
                ? 'Check Firestore read rules or try signing in again.'
                : 'Tap Refresh to check for published titles.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {!isSignedIn && (
              <button
                type="button"
                onClick={onRequireAuth}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#E5B84B] px-5 py-2 text-xs sm:text-sm font-bold text-[#0A0A0E] hover:bg-[#d4a537]"
              >
                <LogIn className="w-4 h-4" />
                <span>Continue with Google</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRetrySync}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-white/10"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      ) : filteredMovies.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#13141A] py-20 px-4 text-center">
          <Film className="w-10 h-10 text-white/25 mb-3" />
          <h3 className="text-base font-semibold text-white">
            No matching titles found
          </h3>
          <p className="mt-1 text-xs sm:text-sm text-white/55 max-w-sm">
            Try clearing your filters or searching by another title, DJ/VJ name, or genre.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
          {filteredMovies.map((movie) => (
            <PosterCard
              key={movie.id}
              movie={movie}
              onSelect={onSelectMovie}
            />
          ))}
        </div>
      )}
    </div>
  );
};
