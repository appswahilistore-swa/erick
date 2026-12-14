import React, { useState } from 'react';
import { Film, Lock, Play, Star } from 'lucide-react';
import { Movie } from '../types/cinema';
import {
  getDjBadgeColor,
  normalizeQualityLabel,
  resolveMediaImageUrl,
} from '../lib/mediaUtils';

interface PosterCardProps {
  movie: Movie;
  onSelect: (movie: Movie) => void;
  compact?: boolean;
  progressPercent?: number;
}

export const PosterCard: React.FC<PosterCardProps> = ({
  movie,
  onSelect,
  compact = false,
  progressPercent,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const posterSrc = resolveMediaImageUrl(movie.posterUrl);
  const djLabel = movie.djName?.trim() || 'DJ World';
  const djColor = getDjBadgeColor(djLabel);
  const quality = normalizeQualityLabel(movie.qualityLabel);

  return (
    <button
      type="button"
      onClick={() => onSelect(movie)}
      className={`group text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5B84B] rounded-xl transition-transform duration-200 active:scale-[0.98] ${
        compact ? 'w-[144px] sm:w-[168px] shrink-0' : 'w-full'
      }`}
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#13141A] border border-white/[0.08] shadow-md">
        {posterSrc && !imgFailed ? (
          <img
            src={posterSrc}
            alt={movie.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#1B1D26] via-[#13141A] to-[#0A0A0E] p-4 text-center">
            <Film className="w-8 h-8 text-[#E5B84B]/70 mb-2" />
            <span className="text-xs font-medium text-white/60 line-clamp-2">
              {movie.title}
            </span>
          </div>
        )}

        {/* Top gradient scrim for badge contrast */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/75 via-black/30 to-transparent" />

        {/* Top-left DJ/VJ Badge Pill */}
        <span
          style={{ backgroundColor: djColor }}
          className="absolute top-2 left-2 max-w-[65%] truncate rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide text-white shadow-sm"
        >
          {djLabel}
        </span>

        {/* Top-right Quality Badge Pill */}
        <span className="absolute top-2 right-2 rounded-full bg-black/80 border border-white/20 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#E5B84B] backdrop-blur-sm">
          {quality}
        </span>

        {/* Hover Play Overlay on Desktop */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E5B84B] text-[#0A0A0E] shadow-lg">
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </div>
        </div>

        {/* Subscription indicator */}
        {movie.requiresSubscription && (
          <div className="absolute bottom-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 border border-[#E5B84B]/40 text-[#E5B84B]">
            <Lock className="w-3 h-3" />
          </div>
        )}

        {/* Optional Continue Watching progress bar */}
        {typeof progressPercent === 'number' && progressPercent > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
            <div
              className="h-full bg-[#E5B84B]"
              style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
            />
          </div>
        )}
      </div>

      {/* Clean Title + ★ Rating · Year below poster */}
      <div className="mt-2 px-0.5">
        <h3 className="text-sm font-semibold text-white/95 truncate group-hover:text-[#E5B84B] transition-colors">
          {movie.title}
        </h3>
        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-white/60 tabular-nums">
          <Star className="w-3 h-3 fill-[#E5B84B] text-[#E5B84B] shrink-0" />
          <span>{movie.rating ? movie.rating.toFixed(1) : '8.0'}</span>
          <span aria-hidden="true">·</span>
          <span>{movie.releaseYear || '2026'}</span>
        </div>
      </div>
    </button>
  );
};
