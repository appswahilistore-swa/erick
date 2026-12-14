import React from 'react';
import { Bell, Film, X } from 'lucide-react';
import { NotificationItem } from '../types/cinema';
import { formatRelativeTime } from '../lib/mediaUtils';
import { ResolvedImage } from './ResolvedImage';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  availableMovieIds: Set<string>;
  readIds: string[];
  onMarkAllRead: () => void;
  onSelectMovieId: (movieId: string) => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  isOpen,
  onClose,
  notifications,
  availableMovieIds,
  readIds,
  onMarkAllRead,
  onSelectMovieId,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#13141A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4 pt-safe">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-[#E5B84B]" />
            <h2 className="text-lg font-bold text-white">Notifications</h2>
          </div>
          <div className="flex items-center gap-2">
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="min-h-[40px] px-2.5 text-xs font-medium text-[#E5B84B] hover:underline"
              >
                Mark all read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
              aria-label="Close notifications"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
              <Bell className="w-10 h-10 text-white/25 mb-3" />
              <p className="text-sm font-medium text-white/75">
                You&apos;re all caught up
              </p>
              <p className="mt-1 text-xs text-white/50">
                New releases, episodes, and account updates appear here.
              </p>
            </div>
          ) : (
            notifications.map((item) => {
              const isRead = readIds.includes(item.id);
              const hasLiveMovie = Boolean(
                item.movieId && availableMovieIds.has(item.movieId)
              );
              const isMissingMovie = Boolean(
                item.movieId && !availableMovieIds.has(item.movieId)
              );
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!hasLiveMovie}
                  onClick={() => {
                    if (hasLiveMovie) {
                      onSelectMovieId(item.movieId);
                      onClose();
                    }
                  }}
                  className={`w-full flex items-start gap-3.5 px-5 py-4 text-left transition-colors ${
                    hasLiveMovie ? 'hover:bg-white/[0.04]' : 'cursor-default'
                  } ${!isRead ? 'bg-[#E5B84B]/[0.04]' : ''}`}
                >
                  <div className="h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-white/5 border border-white/10 flex items-center justify-center">
                    <ResolvedImage
                      src={item.posterUrl}
                      alt={item.movieTitle || item.title}
                      className="h-full w-full object-cover"
                      fallback={<Film className="w-4 h-4 text-[#E5B84B]/70" />}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-white">
                        {item.title}
                      </p>
                      <span className="text-[11px] text-white/45 shrink-0">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-white/65 leading-relaxed">
                      {item.message}
                    </p>
                    {item.movieTitle && hasLiveMovie && (
                      <p className="mt-1.5 text-xs font-medium text-[#E5B84B]">
                        Open {item.movieTitle} &rarr;
                      </p>
                    )}
                    {isMissingMovie && (
                      <p className="mt-1.5 text-[11px] font-medium text-white/40">
                        Title no longer in catalog
                      </p>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
