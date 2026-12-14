import React from 'react';
import { Download, Film, LogIn, Play, Trash2 } from 'lucide-react';
import { DownloadRecord, Movie } from '../types/cinema';
import {
  isDirectDownloadableUrl,
  resolveAsyncMediaUrl,
  triggerDeviceDownload,
} from '../lib/mediaUtils';
import { ResolvedImage } from './ResolvedImage';

interface DownloadsViewProps {
  isSignedIn: boolean;
  downloads: DownloadRecord[];
  movies: Movie[];
  onSignIn: () => void;
  onSelectMovie: (movie: Movie) => void;
  onDeleteDownload: (downloadId: string) => void;
  onClearStaleDownloads?: (staleIds: string[]) => Promise<void>;
}

export const DownloadsView: React.FC<DownloadsViewProps> = ({
  isSignedIn,
  downloads,
  movies,
  onSignIn,
  onSelectMovie,
  onDeleteDownload,
  onClearStaleDownloads,
}) => {
  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-white/10 bg-[#13141A] p-8 sm:p-10">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E5B84B]/15 text-[#E5B84B]">
            <Download className="w-7 h-7" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-white">
            Your Synced Downloads
          </h1>
          <p className="mt-2 text-sm text-white/65 max-w-md mx-auto">
            Sign in with Google to track and re-download movies and series episodes saved across your Android, iPhone, and desktop devices.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-6 min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#E5B84B] px-6 py-2.5 text-sm font-bold text-[#0A0A0E] hover:bg-[#d4a537] transition-colors"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in with Google</span>
          </button>
        </div>
      </div>
    );
  }

  const liveDownloads = downloads
    .map((dl) => ({
      dl,
      matchedMovie: movies.find((m) => m.id === dl.movieId) || null,
    }))
    .filter((entry): entry is { dl: DownloadRecord; matchedMovie: Movie } =>
      Boolean(entry.matchedMovie)
    );

  const staleDownloadIds = downloads
    .filter((dl) => !movies.some((m) => m.id === dl.movieId))
    .map((dl) => dl.id);

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Downloads
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-white/60">
            Saved downloads synced with your account ({liveDownloads.length})
          </p>
        </div>
        {staleDownloadIds.length > 0 && onClearStaleDownloads && (
          <button
            type="button"
            onClick={() => onClearStaleDownloads(staleDownloadIds)}
            className="text-xs font-medium text-white/55 hover:text-[#E5B84B]"
          >
            Clear {staleDownloadIds.length} removed {staleDownloadIds.length === 1 ? 'entry' : 'entries'}
          </button>
        )}
      </div>

      {liveDownloads.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#13141A] py-16 px-4 text-center">
          <Download className="w-10 h-10 text-white/25 mx-auto mb-3" />
          <h2 className="text-base font-semibold text-white">
            No downloads yet
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-white/55 max-w-sm mx-auto">
            Open any movie or series and tap Download to save the video directly to your iPhone or computer.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {liveDownloads.map(({ dl, matchedMovie }) => {
            const posterRaw = matchedMovie.posterUrl || dl.posterUrl;
            const pct =
              dl.totalBytes > 0
                ? Math.min(100, Math.round((dl.bytesDownloaded / dl.totalBytes) * 100))
                : 100;
            const canDownload = isDirectDownloadableUrl(
              matchedMovie.downloadUrl,
              matchedMovie.streamUrl
            );

            return (
              <div
                key={dl.id}
                className="flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-[#13141A] p-3.5"
              >
                <button
                  type="button"
                  onClick={() => onSelectMovie(matchedMovie)}
                  className="h-20 w-14 shrink-0 overflow-hidden rounded-xl bg-white/5 border border-white/10 flex items-center justify-center"
                >
                  <ResolvedImage
                    src={posterRaw}
                    alt={matchedMovie.title}
                    className="h-full w-full object-cover"
                    fallback={<Film className="w-5 h-5 text-[#E5B84B]/60" />}
                  />
                </button>

                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onSelectMovie(matchedMovie)}
                    className="text-left block w-full"
                  >
                    <h3 className="text-sm sm:text-base font-semibold truncate text-white hover:text-[#E5B84B]">
                      {matchedMovie.title}
                    </h3>
                  </button>
                  <p className="mt-0.5 text-xs text-white/60 truncate">
                    {dl.itemLabel || 'Full Movie'} ·{' '}
                    <span className="capitalize">{dl.status}</span>
                  </p>
                  <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-[#E5B84B]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectMovie(matchedMovie)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#E5B84B] text-[#0A0A0E] hover:bg-[#d4a537]"
                    aria-label={`Open ${matchedMovie.title}`}
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </button>
                  {canDownload && (
                    <button
                      type="button"
                      onClick={async () => {
                        const url = await resolveAsyncMediaUrl(
                          matchedMovie.downloadUrl,
                          'download',
                          matchedMovie.streamUrl
                        );
                        if (url) {
                          triggerDeviceDownload(
                            url,
                            `${matchedMovie.title} - ${dl.itemLabel || 'Video'}.mp4`
                          );
                        }
                      }}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white hover:bg-white/10"
                      aria-label={`Download ${matchedMovie.title} again`}
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteDownload(dl.id)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-white/10 text-white/60 hover:bg-red-500/15 hover:text-red-400"
                    aria-label="Remove download record"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
