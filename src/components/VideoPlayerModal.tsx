import React, { useCallback, useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  FastForward,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  Rewind,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PlaybackSession } from '../types/cinema';
import {
  formatPlaybackTime,
  isDirectDownloadableUrl,
  isHlsStream,
  resolveBunnyEmbedUrl,
  resolveDrivePreviewUrl,
} from '../lib/mediaUtils';
import { useResolvedMediaUrl } from '../hooks/useResolvedMediaUrl';
import { saveViewingHistory } from '../lib/cinemaService';

interface VideoPlayerModalProps {
  session: PlaybackSession | null;
  uid: string | null;
  onClose: () => void;
  onSelectSession: (session: PlaybackSession) => void;
  onDownloadItem: (
    itemId: string,
    itemLabel: string,
    downloadUrl: string,
    streamUrl: string
  ) => void;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export const VideoPlayerModal: React.FC<VideoPlayerModalProps> = ({
  session,
  uid,
  onClose,
  onSelectSession,
  onDownloadItem,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [useDriveEmbed, setUseDriveEmbed] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [upNextCountdown, setUpNextCountdown] = useState<number | null>(null);

  const hideTimerRef = useRef<number | null>(null);
  const resumeAppliedRef = useRef(false);

  const { url: playableUrl, resolving: resolvingStream } = useResolvedMediaUrl(
    session?.streamUrl,
    'stream'
  );
  const { url: directDownload } = useResolvedMediaUrl(
    session?.downloadUrl,
    'download',
    session?.streamUrl
  );
  const bunnyEmbedUrl = session ? resolveBunnyEmbedUrl(session.streamUrl) : null;
  const driveEmbedUrl = session ? resolveDrivePreviewUrl(session.streamUrl) : null;
  const isEmbedMode = Boolean(bunnyEmbedUrl) || useDriveEmbed;
  const canDirectDownload = Boolean(
    directDownload &&
      session &&
      isDirectDownloadableUrl(session.downloadUrl, session.streamUrl)
  );
  const pipSupported =
    typeof document !== 'undefined' && Boolean(document.pictureInPictureEnabled);

  const persistProgress = useCallback(
    async (force = false) => {
      if (!uid || !session || !videoRef.current) return;
      const posMs = Math.floor(videoRef.current.currentTime * 1000);
      const durMs = Math.floor((videoRef.current.duration || 0) * 1000);
      if (!force && posMs < 2000) return;

      await saveViewingHistory(uid, {
        movieId: session.movie.id,
        movieTitle: session.movie.title,
        itemId: session.itemId,
        itemLabel: session.itemLabel,
        posterUrl: session.movie.posterUrl,
        positionMs: posMs,
        durationMs: durMs,
        watchedAt: Date.now(),
      });
    },
    [uid, session]
  );

  const handlePlayNext = useCallback(async () => {
    if (!session?.nextItem) return;
    setUpNextCountdown(null);
    await persistProgress(true);

    const list = session.playlist || [];
    const nextIdx = list.findIndex((p) => p.itemId === session.nextItem?.itemId);
    const followingItem =
      nextIdx >= 0 && nextIdx + 1 < list.length ? list[nextIdx + 1] : null;

    onSelectSession({
      movie: session.movie,
      itemId: session.nextItem.itemId,
      itemLabel: session.nextItem.itemLabel,
      streamUrl: session.nextItem.streamUrl,
      downloadUrl: session.nextItem.downloadUrl,
      initialPositionMs: 0,
      nextItem: followingItem,
      playlist: list,
    });
  }, [session, persistProgress, onSelectSession]);

  const handleClosePlayer = useCallback(async () => {
    setUpNextCountdown(null);
    await persistProgress(true);
    onClose();
  }, [persistProgress, onClose]);

  useEffect(() => {
    if (!session) return;
    setStreamError(null);
    setUseDriveEmbed(false);
    setCurrentTime(0);
    setDuration(0);
    setIsBuffering(true);
    setUpNextCountdown(null);
    resumeAppliedRef.current = false;

    if (bunnyEmbedUrl) {
      setIsBuffering(false);
      return;
    }

    if (resolvingStream) return;

    const video = videoRef.current;
    if (!video || !playableUrl) {
      setIsBuffering(false);
      if (!playableUrl) {
        setStreamError('No stream URL is configured for this title.');
      }
      return;
    }

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (isHlsStream(playableUrl) && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true });
      hlsRef.current = hls;
      hls.loadSource(playableUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        video.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          setIsBuffering(false);
          setStreamError(
            'Unable to load HLS stream. Try switching source or downloading.'
          );
        }
      });
    } else {
      video.src = playableUrl;
      video.load();
      video.play().catch(() => {});
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [session, playableUrl, resolvingStream, bunnyEmbedUrl]);

  // Save watch progress every 8s
  useEffect(() => {
    if (!session || !uid || isEmbedMode) return;
    const interval = window.setInterval(() => {
      if (videoRef.current && !videoRef.current.paused) {
        persistProgress(false);
      }
    }, 8000);
    return () => window.clearInterval(interval);
  }, [session, uid, isEmbedMode, persistProgress]);

  // Up Next auto-play countdown
  useEffect(() => {
    if (upNextCountdown === null) return;
    if (upNextCountdown <= 0) {
      handlePlayNext();
      return;
    }
    const timer = window.setTimeout(() => {
      setUpNextCountdown((c) => (c !== null ? c - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [upNextCountdown, handlePlayNext]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const scheduleHideControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (isPlaying) setControlsVisible(false);
    }, 3200);
  }, [isPlaying]);

  const handleTogglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
      persistProgress(true);
    }
    scheduleHideControls();
  }, [persistProgress, scheduleHideControls]);

  const handleSeek = useCallback(
    (deltaSeconds: number) => {
      const video = videoRef.current;
      if (!video) return;
      video.currentTime = Math.max(
        0,
        Math.min(video.duration || Infinity, video.currentTime + deltaSeconds)
      );
      scheduleHideControls();
    },
    [scheduleHideControls]
  );

  const handleFullscreen = useCallback(() => {
    const video = videoRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
      return;
    }
    if (containerRef.current?.requestFullscreen) {
      containerRef.current.requestFullscreen().catch(() => {
        if (video?.webkitEnterFullscreen) video.webkitEnterFullscreen();
      });
    } else if (video?.webkitEnterFullscreen) {
      video.webkitEnterFullscreen();
    }
  }, []);

  // Desktop keyboard shortcuts
  useEffect(() => {
    if (!session) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEmbedMode) {
        if (e.key === 'Escape') handleClosePlayer();
        return;
      }
      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        handleSeek(-10);
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
        e.preventDefault();
        handleSeek(10);
      } else if (e.key.toLowerCase() === 'm') {
        if (videoRef.current) {
          videoRef.current.muted = !videoRef.current.muted;
          setIsMuted(videoRef.current.muted);
        }
      } else if (e.key.toLowerCase() === 'f') {
        handleFullscreen();
      } else if (e.key === 'Escape') {
        handleClosePlayer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    session,
    isEmbedMode,
    handleTogglePlay,
    handleSeek,
    handleFullscreen,
    handleClosePlayer,
  ]);

  if (!session) return null;

  const handleCycleSpeed = () => {
    const idx = SPEEDS.indexOf(playbackRate);
    const next = SPEEDS[(idx + 1) % SPEEDS.length];
    setPlaybackRate(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
    scheduleHideControls();
  };

  const handleTogglePiP = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (video.requestPictureInPicture) {
        await video.requestPictureInPicture();
      }
    } catch {
      // Ignore PiP rejection
    }
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={scheduleHideControls}
      onTouchStart={scheduleHideControls}
      className="fixed inset-0 z-[60] flex flex-col bg-black select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Playing ${session.movie.title}`}
    >
      {/* Top Player Bar */}
      <div
        className={`absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 bg-gradient-to-b from-black/90 via-black/50 to-transparent px-4 py-3 pt-safe transition-opacity duration-200 ${
          controlsVisible || isEmbedMode || streamError
            ? 'opacity-100'
            : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleClosePlayer}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-white truncate">
              {session.movie.title}
            </h2>
            <p className="text-xs text-white/65 truncate">
              {session.itemLabel} · {session.movie.djName || 'DJ World'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!bunnyEmbedUrl && driveEmbedUrl && (
            <button
              type="button"
              onClick={() => {
                setStreamError(null);
                setIsBuffering(false);
                setUseDriveEmbed((v) => !v);
              }}
              className="min-h-[40px] rounded-lg border border-white/20 bg-black/60 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15 transition-colors whitespace-nowrap"
            >
              {useDriveEmbed ? 'HTML5 Player' : 'Drive Player'}
            </button>
          )}
          {canDirectDownload && (
            <button
              type="button"
              onClick={() =>
                onDownloadItem(
                  session.itemId,
                  session.itemLabel,
                  session.downloadUrl,
                  session.streamUrl
                )
              }
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-[#E5B84B] px-3 py-1.5 text-xs font-semibold text-[#0A0A0E] hover:bg-[#d4a537] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Video Viewport */}
      <div className="relative flex-1 flex items-center justify-center bg-black overflow-hidden">
        {bunnyEmbedUrl ? (
          <iframe
            src={bunnyEmbedUrl}
            title={session.movie.title}
            className="h-full w-full border-0"
            allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : useDriveEmbed && driveEmbedUrl ? (
          <iframe
            src={driveEmbedUrl}
            title={session.movie.title}
            className="h-full w-full border-0"
            allow="autoplay; fullscreen"
            allowFullScreen
          />
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              onClick={handleTogglePlay}
              onWaiting={() => setIsBuffering(true)}
              onCanPlay={() => setIsBuffering(false)}
              onLoadedMetadata={() => {
                const v = videoRef.current;
                if (!v) return;
                setDuration(v.duration || 0);
                setIsBuffering(false);
                if (!resumeAppliedRef.current && session.initialPositionMs > 3000) {
                  const targetSec = session.initialPositionMs / 1000;
                  if (!v.duration || targetSec < v.duration - 5) {
                    v.currentTime = targetSec;
                  }
                  resumeAppliedRef.current = true;
                }
                v.playbackRate = playbackRate;
              }}
              onTimeUpdate={() => {
                if (videoRef.current) setCurrentTime(videoRef.current.currentTime);
              }}
              onPlay={() => {
                setIsPlaying(true);
                setIsBuffering(false);
              }}
              onPlaying={() => setIsBuffering(false)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => {
                setIsPlaying(false);
                persistProgress(true);
                if (session.nextItem) {
                  setUpNextCountdown(5);
                }
              }}
              onError={() => {
                setIsBuffering(false);
                if (driveEmbedUrl) {
                  setUseDriveEmbed(true);
                } else {
                  setStreamError(
                    'Playback could not start in this browser. You can try downloading the file or opening the direct stream.'
                  );
                }
              }}
              className="h-full w-full max-h-screen object-contain"
            />

            {isBuffering && !streamError && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-black/65 backdrop-blur-md">
                  <Loader2 className="w-7 h-7 text-[#E5B84B] animate-spin" />
                </div>
              </div>
            )}

            {/* Up Next Countdown Overlay */}
            {upNextCountdown !== null && session.nextItem && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 backdrop-blur-sm p-6">
                <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#13141A] p-6 text-center shadow-2xl">
                  <p className="text-xs font-semibold uppercase tracking-widest text-[#E5B84B]">
                    Up Next in {upNextCountdown}s
                  </p>
                  <h3 className="mt-2 text-base font-bold text-white">
                    {session.nextItem.itemLabel}
                  </h3>
                  <div className="mt-5 flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setUpNextCountdown(null)}
                      className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handlePlayNext}
                      className="min-h-[44px] flex-1 rounded-xl bg-[#E5B84B] px-4 py-2 text-xs font-bold text-[#0A0A0E] hover:bg-[#d4a537]"
                    >
                      Play Now
                    </button>
                  </div>
                </div>
              </div>
            )}

            {streamError && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/85 p-6 text-center">
                <p className="max-w-md text-sm font-medium text-white/90">
                  {streamError}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                  {driveEmbedUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setStreamError(null);
                        setUseDriveEmbed(true);
                      }}
                      className="min-h-[44px] rounded-xl bg-[#E5B84B] px-4 py-2 text-sm font-semibold text-[#0A0A0E]"
                    >
                      Switch to Drive Player
                    </button>
                  )}
                  {directDownload && (
                    <a
                      href={directDownload}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-medium text-white"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Open Stream Directly
                    </a>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom Controls (HTML5 mode) */}
      {!isEmbedMode && !streamError && (
        <div
          className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-4 pb-5 pt-10 pb-safe transition-opacity duration-200 ${
            controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          {/* Scrubber */}
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-white/80 w-14 text-right shrink-0">
              {formatPlaybackTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={Math.min(currentTime, duration || 100)}
              onChange={(e) => {
                const next = Number(e.target.value);
                setCurrentTime(next);
                if (videoRef.current) videoRef.current.currentTime = next;
                scheduleHideControls();
              }}
              aria-label="Seek video timeline"
              className="h-1.5 w-full cursor-pointer accent-[#E5B84B]"
            />
            <span className="font-mono text-xs text-white/60 w-14 shrink-0">
              {formatPlaybackTime(duration)}
            </span>
          </div>

          {/* Control Buttons */}
          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#E5B84B] text-[#0A0A0E] hover:bg-[#d4a537] transition-colors"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSeek(-10)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white/85 hover:bg-white/10"
                aria-label="Rewind 10 seconds"
              >
                <Rewind className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => handleSeek(10)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white/85 hover:bg-white/10"
                aria-label="Forward 10 seconds"
              >
                <FastForward className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (videoRef.current) {
                    videoRef.current.muted = !isMuted;
                    setIsMuted(!isMuted);
                  }
                }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white/85 hover:bg-white/10"
                aria-label={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted ? (
                  <VolumeX className="w-5 h-5" />
                ) : (
                  <Volume2 className="w-5 h-5" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-2">
              {session.nextItem && (
                <button
                  type="button"
                  onClick={handlePlayNext}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 whitespace-nowrap"
                >
                  <SkipForward className="w-4 h-4" />
                  <span>Next</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCycleSpeed}
                className="min-h-[40px] rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 font-mono text-xs font-semibold text-white hover:bg-white/20"
                aria-label="Playback speed"
              >
                {playbackRate}x
              </button>

              {pipSupported && (
                <button
                  type="button"
                  onClick={handleTogglePiP}
                  className="hidden sm:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/85 hover:bg-white/10"
                  aria-label="Picture in Picture"
                >
                  <PictureInPicture2 className="w-5 h-5" />
                </button>
              )}

              <button
                type="button"
                onClick={handleFullscreen}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white/85 hover:bg-white/10"
                aria-label="Toggle fullscreen"
              >
                {isFullscreen ? (
                  <Minimize className="w-5 h-5" />
                ) : (
                  <Maximize className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
