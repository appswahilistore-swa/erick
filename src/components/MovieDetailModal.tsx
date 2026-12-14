import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  Film,
  Lock,
  Play,
  Plus,
  Share2,
  Star,
  X,
} from 'lucide-react';
import {
  Episode,
  Movie,
  MoviePart,
  PlaybackSession,
  PlaylistItem,
  SubscriptionRecord,
  UserProfile,
  ViewingHistoryItem,
} from '../types/cinema';
import {
  fetchMovieEpisodes,
  fetchMovieParts,
} from '../lib/cinemaService';
import {
  getDjBadgeColor,
  hasActiveCinemaPass,
  HERO_FALLBACK_IMAGE,
  isDirectDownloadableUrl,
  normalizeQualityLabel,
  resolveAsyncMediaUrl,
  triggerDeviceDownload,
} from '../lib/mediaUtils';
import { PosterCard } from './PosterCard';
import { ResolvedImage } from './ResolvedImage';

interface MovieDetailModalProps {
  movie: Movie | null;
  allMovies: Movie[];
  userProfile: UserProfile | null;
  subscriptions: SubscriptionRecord[];
  isSignedIn: boolean;
  isFavorite: boolean;
  viewingHistory: ViewingHistoryItem[];
  onClose: () => void;
  onSelectMovie: (movie: Movie) => void;
  onToggleFavorite: (movie: Movie) => void;
  onPlay: (session: PlaybackSession) => void;
  onRecordDownload: (
    movie: Movie,
    itemId: string,
    itemLabel: string
  ) => Promise<void>;
  onRequireAuth: () => void;
  onOpenSubscriptions: () => void;
}

export const MovieDetailModal: React.FC<MovieDetailModalProps> = ({
  movie,
  allMovies,
  userProfile,
  subscriptions,
  isSignedIn,
  isFavorite,
  viewingHistory,
  onClose,
  onSelectMovie,
  onToggleFavorite,
  onPlay,
  onRecordDownload,
  onRequireAuth,
  onOpenSubscriptions,
}) => {
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [parts, setParts] = useState<MoviePart[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [loadingSubItems, setLoadingSubItems] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!movie) return;
    setLoadingSubItems(true);
    Promise.all([
      fetchMovieEpisodes(movie.id, false),
      fetchMovieParts(movie.id, false),
    ])
      .then(([eps, pts]) => {
        setEpisodes(eps);
        setParts(pts);
        if (eps.length > 0) {
          const minSeason = Math.min(...eps.map((e) => e.seasonNumber));
          setSelectedSeason(minSeason);
        }
      })
      .finally(() => setLoadingSubItems(false));
  }, [movie]);

  const seasons = useMemo(() => {
    const nums = Array.from(new Set(episodes.map((e) => e.seasonNumber))).sort(
      (a, b) => a - b
    );
    return nums;
  }, [episodes]);

  const visibleEpisodes = useMemo(
    () => episodes.filter((e) => e.seasonNumber === selectedSeason),
    [episodes, selectedSeason]
  );

  const episodePlaylist: PlaylistItem[] = useMemo(
    () =>
      movie
        ? episodes.map((e) => ({
            itemId: e.id,
            itemLabel: `S${e.seasonNumber} E${e.episodeNumber} · ${e.title}`,
            streamUrl: e.streamUrl || movie.streamUrl,
            downloadUrl: e.downloadUrl || movie.downloadUrl,
          }))
        : [],
    [episodes, movie]
  );

  const partsPlaylist: PlaylistItem[] = useMemo(
    () =>
      movie
        ? parts.map((p) => ({
            itemId: p.id,
            itemLabel: `Part ${p.partNumber} · ${p.title}`,
            streamUrl: p.streamUrl || movie.streamUrl,
            downloadUrl: p.downloadUrl || movie.downloadUrl,
          }))
        : [],
    [parts, movie]
  );

  const relatedMovies = useMemo(() => {
    if (!movie) return [];
    const catSet = new Set(movie.categories.map((c) => c.toLowerCase()));
    const djLower = (movie.djName || '').toLowerCase();

    return allMovies
      .filter((m) => m.id !== movie.id)
      .map((m) => {
        let score = 0;
        if (m.contentType === movie.contentType) score += 1;
        if (djLower && (m.djName || '').toLowerCase() === djLower) score += 2;
        m.categories.forEach((c) => {
          if (catSet.has(c.toLowerCase())) score += 3;
        });
        return { movie: m, score };
      })
      .filter((x) => x.score > 0)
      .sort(
        (a, b) =>
          b.score - a.score || (b.movie.rating || 0) - (a.movie.rating || 0)
      )
      .slice(0, 6)
      .map((x) => x.movie);
  }, [movie, allMovies]);

  if (!movie) return null;

  const hasActivePass = hasActiveCinemaPass(userProfile, subscriptions);

  const isLocked = movie.requiresSubscription && !hasActivePass;
  const canDownloadMain = isDirectDownloadableUrl(movie.downloadUrl, movie.streamUrl);
  const djLabel = movie.djName?.trim() || 'DJ World';
  const djColor = getDjBadgeColor(djLabel);
  const quality = normalizeQualityLabel(movie.qualityLabel);

  const backdropRaw = movie.backdropUrl || movie.posterUrl || HERO_FALLBACK_IMAGE;

  const latestHistory = viewingHistory.find((h) => h.movieId === movie.id);

  const handlePlayItem = (
    itemId: string,
    itemLabel: string,
    streamUrl: string,
    downloadUrl: string,
    playlist?: PlaylistItem[]
  ) => {
    if (isLocked) {
      if (!isSignedIn) {
        onRequireAuth();
      } else {
        onOpenSubscriptions();
      }
      return;
    }

    const hist = viewingHistory.find(
      (h) => h.movieId === movie.id && h.itemId === itemId
    );

    const activePlaylist = playlist || [];
    const idx = activePlaylist.findIndex((p) => p.itemId === itemId);
    const nextItem =
      idx >= 0 && idx + 1 < activePlaylist.length
        ? activePlaylist[idx + 1]
        : null;

    onPlay({
      movie,
      itemId,
      itemLabel,
      streamUrl,
      downloadUrl,
      initialPositionMs: hist?.positionMs || 0,
      nextItem,
      playlist: activePlaylist,
    });
  };

  const handlePrimaryPlay = () => {
    if (episodes.length > 0) {
      const targetEp =
        (latestHistory &&
          episodes.find((e) => e.id === latestHistory.itemId)) ||
        episodes[0];
      handlePlayItem(
        targetEp.id,
        `S${targetEp.seasonNumber} E${targetEp.episodeNumber} · ${targetEp.title}`,
        targetEp.streamUrl || movie.streamUrl,
        targetEp.downloadUrl || movie.downloadUrl,
        episodePlaylist
      );
      return;
    }

    if (parts.length > 0) {
      const targetPart =
        (latestHistory && parts.find((p) => p.id === latestHistory.itemId)) ||
        parts[0];
      handlePlayItem(
        targetPart.id,
        `Part ${targetPart.partNumber} · ${targetPart.title}`,
        targetPart.streamUrl || movie.streamUrl,
        targetPart.downloadUrl || movie.downloadUrl,
        partsPlaylist
      );
      return;
    }

    handlePlayItem('main', 'Full Movie', movie.streamUrl, movie.downloadUrl);
  };

  const handleDownload = async (
    itemId: string,
    itemLabel: string,
    dlUrl: string,
    streamUrl: string
  ) => {
    if (isLocked) {
      if (!isSignedIn) onRequireAuth();
      else onOpenSubscriptions();
      return;
    }
    const finalUrl = await resolveAsyncMediaUrl(dlUrl, 'download', streamUrl);
    if (!finalUrl) return;
    triggerDeviceDownload(finalUrl, `${movie.title} - ${itemLabel}.mp4`);
    if (isSignedIn) {
      await onRecordDownload(movie, itemId, itemLabel);
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?movie=${movie.id}`;
    const shareData = {
      title: `${movie.title} — WORLD MOVIE`,
      text: `Watch ${movie.title} (${movie.djName || 'DJ World'}) on WORLD MOVIE`,
      url: shareUrl,
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(shareUrl);
        setShareFeedback('Link copied');
        window.setTimeout(() => setShareFeedback(null), 2200);
      }
    } catch {
      // User cancelled native share sheet
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#0A0A0E]/95 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={movie.title}
    >
      <div className="mx-auto min-h-screen max-w-5xl bg-[#0A0A0E] pb-16 sm:my-6 sm:min-h-0 sm:rounded-3xl sm:border sm:border-white/10 sm:overflow-hidden shadow-2xl">
        {/* Top Backdrop Hero */}
        <div className="relative h-64 sm:h-96 w-full overflow-hidden bg-[#13141A]">
          <ResolvedImage
            src={backdropRaw}
            fallbackSrc={HERO_FALLBACK_IMAGE}
            alt={movie.title}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0E] via-[#0A0A0E]/60 to-black/30" />

          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 z-10 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-black/60 border border-white/15 text-white hover:bg-black/80 backdrop-blur-md"
            aria-label="Close details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="relative -mt-20 px-4 sm:px-8">
          <div className="flex flex-col sm:flex-row gap-5 sm:items-end">
            {/* Poster Thumbnail */}
            <div className="relative w-28 sm:w-36 aspect-[2/3] shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#13141A] shadow-xl">
              <ResolvedImage
                src={movie.posterUrl}
                alt={movie.title}
                className="h-full w-full object-cover"
                fallback={
                  <div className="flex h-full w-full items-center justify-center">
                    <Film className="w-8 h-8 text-[#E5B84B]/60" />
                  </div>
                }
              />
              <span
                style={{ backgroundColor: djColor }}
                className="absolute top-1.5 left-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
              >
                {djLabel}
              </span>
              <span className="absolute top-1.5 right-1.5 rounded-full bg-black/80 px-1.5 py-0.5 text-[10px] font-semibold text-[#E5B84B]">
                {quality}
              </span>
            </div>

            {/* Title + Unboxed Metadata */}
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-white/65">
                <span className="text-[#E5B84B] font-semibold">
                  {movie.contentType === 'series' ? 'Series' : 'Movie'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-white/90 tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-[#E5B84B] text-[#E5B84B]" />
                  {movie.rating ? movie.rating.toFixed(1) : '8.0'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{movie.releaseYear}</span>
                {movie.duration && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{movie.duration}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{quality}</span>
                <span aria-hidden="true">·</span>
                <span>{djLabel}</span>
                {movie.downloadCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {movie.downloadCount.toLocaleString()} downloads
                    </span>
                  </>
                )}
              </div>

              <h1 className="mt-2 text-2xl sm:text-4xl font-bold tracking-tight text-white text-balance">
                {movie.title}
              </h1>

              {movie.categories.length > 0 && (
                <p className="mt-1.5 text-xs sm:text-sm text-white/60">
                  {movie.categories.join(' · ')}
                </p>
              )}
            </div>
          </div>

          {/* Subscription Lock Notice */}
          {isLocked && (
            <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#E5B84B]/30 bg-[#E5B84B]/10 p-4">
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-[#E5B84B] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    Cinema Pass Required
                  </p>
                  <p className="text-xs text-white/75 mt-0.5">
                    {isSignedIn
                      ? 'Activate a TZS Cinema Pass to stream and download this title.'
                      : 'Sign in with Google and activate a Cinema Pass to stream this title.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={isSignedIn ? onOpenSubscriptions : onRequireAuth}
                className="min-h-[44px] rounded-xl bg-[#E5B84B] px-4 py-2 text-xs font-bold text-[#0A0A0E] hover:bg-[#d4a537] whitespace-nowrap shrink-0"
              >
                {isSignedIn ? 'View TZS Passes' : 'Sign in with Google'}
              </button>
            </div>
          )}

          {/* Action Buttons */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handlePrimaryPlay}
              className="min-h-[46px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5B84B] px-6 py-2.5 text-sm font-bold text-[#0A0A0E] hover:bg-[#d4a537] transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                {isLocked
                  ? 'Unlock to Play'
                  : latestHistory && latestHistory.positionMs > 5000
                  ? 'Resume'
                  : 'Play Now'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!isSignedIn) onRequireAuth();
                else onToggleFavorite(movie);
              }}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              {isFavorite ? (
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

            {canDownloadMain && (
              <button
                type="button"
                onClick={() =>
                  handleDownload(
                    'main',
                    'Full Movie',
                    movie.downloadUrl,
                    movie.streamUrl
                  )
                }
                className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-[#E5B84B]" />
                <span>Download</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleShare}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <Share2 className="w-4 h-4" />
              <span>{shareFeedback || 'Share'}</span>
            </button>
          </div>

          {/* Synopsis */}
          {movie.description && (
            <div className="mt-7">
              <h2 className="text-sm font-semibold text-white/90">Synopsis</h2>
              <p className="mt-2 text-sm leading-relaxed text-white/75 max-w-3xl">
                {movie.description}
              </p>
            </div>
          )}

          {/* Cast */}
          {movie.cast.length > 0 && (
            <div className="mt-5">
              <h2 className="text-sm font-semibold text-white/90">Cast</h2>
              <p className="mt-1.5 text-sm text-white/65">
                {movie.cast.join(' · ')}
              </p>
            </div>
          )}

          {/* Seasons & Episodes Selector */}
          {loadingSubItems ? (
            <div className="mt-8 py-6 text-sm text-white/50">
              Loading episodes and parts...
            </div>
          ) : null}

          {episodes.length > 0 && (
            <div className="mt-8 border-t border-white/10 pt-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-white">Episodes</h2>
                {seasons.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {seasons.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSelectedSeason(s)}
                        className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          selectedSeason === s
                            ? 'bg-[#E5B84B] text-[#0A0A0E]'
                            : 'bg-white/5 text-white/75 hover:bg-white/10'
                        }`}
                      >
                        Season {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 space-y-3">
                {visibleEpisodes.map((ep) => {
                  const thumbRaw = ep.thumbnailUrl || movie.posterUrl;
                  const label = `S${ep.seasonNumber} E${ep.episodeNumber} · ${ep.title}`;

                  return (
                    <div
                      key={ep.id}
                      className="flex flex-col sm:flex-row sm:items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-[#13141A] p-3.5"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          handlePlayItem(
                            ep.id,
                            label,
                            ep.streamUrl || movie.streamUrl,
                            ep.downloadUrl || movie.downloadUrl,
                            episodePlaylist
                          )
                        }
                        className="relative aspect-video w-full sm:w-40 shrink-0 overflow-hidden rounded-xl bg-black/50 group"
                      >
                        <ResolvedImage
                          src={thumbRaw}
                          alt={ep.title}
                          className="h-full w-full object-cover"
                          fallback={
                            <div className="flex h-full w-full items-center justify-center">
                              <Film className="w-6 h-6 text-white/40" />
                            </div>
                          }
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/40 group-hover:bg-black/20 transition-colors">
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E5B84B] text-[#0A0A0E]">
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </div>
                        </div>
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 text-xs text-white/55">
                          <span className="font-semibold text-[#E5B84B]">
                            Episode {ep.episodeNumber}
                          </span>
                          {ep.duration && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{ep.duration}</span>
                            </>
                          )}
                        </div>
                        <h3 className="mt-0.5 text-sm font-semibold text-white truncate">
                          {ep.title}
                        </h3>
                        {ep.description && (
                          <p className="mt-1 text-xs text-white/60 line-clamp-2">
                            {ep.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handlePlayItem(
                              ep.id,
                              label,
                              ep.streamUrl || movie.streamUrl,
                              ep.downloadUrl || movie.downloadUrl,
                              episodePlaylist
                            )
                          }
                          className="min-h-[44px] rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-[#E5B84B] hover:text-[#0A0A0E] transition-colors"
                        >
                          Play
                        </button>
                        {isDirectDownloadableUrl(
                          ep.downloadUrl || movie.downloadUrl,
                          ep.streamUrl || movie.streamUrl
                        ) && (
                          <button
                            type="button"
                            onClick={() =>
                              handleDownload(
                                ep.id,
                                label,
                                ep.downloadUrl || movie.downloadUrl,
                                ep.streamUrl || movie.streamUrl
                              )
                            }
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/85 hover:bg-white/10"
                            aria-label={`Download ${ep.title}`}
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Movie Parts Selector */}
          {parts.length > 0 && (
            <div className="mt-8 border-t border-white/10 pt-6">
              <h2 className="text-lg font-bold text-white">Parts</h2>
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {parts.map((part) => {
                  const label = `Part ${part.partNumber} · ${part.title}`;
                  return (
                    <div
                      key={part.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#13141A] p-4"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#E5B84B]">
                          Part {part.partNumber}
                          {part.duration ? ` · ${part.duration}` : ''}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-white truncate">
                          {part.title}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handlePlayItem(
                              part.id,
                              label,
                              part.streamUrl || movie.streamUrl,
                              part.downloadUrl || movie.downloadUrl,
                              partsPlaylist
                            )
                          }
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#E5B84B] px-3.5 py-2 text-xs font-bold text-[#0A0A0E] hover:bg-[#d4a537]"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Play</span>
                        </button>
                        {isDirectDownloadableUrl(
                          part.downloadUrl || movie.downloadUrl,
                          part.streamUrl || movie.streamUrl
                        ) && (
                          <button
                            type="button"
                            onClick={() =>
                              handleDownload(
                                part.id,
                                label,
                                part.downloadUrl || movie.downloadUrl,
                                part.streamUrl || movie.streamUrl
                              )
                            }
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/85 hover:bg-white/10"
                            aria-label={`Download ${part.title}`}
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* More Like This (Related Titles) */}
          {relatedMovies.length > 0 && (
            <div className="mt-9 border-t border-white/10 pt-6">
              <h2 className="text-lg font-bold text-white mb-4">
                More Like This
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3.5">
                {relatedMovies.map((rel) => (
                  <PosterCard
                    key={rel.id}
                    movie={rel}
                    onSelect={onSelectMovie}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
