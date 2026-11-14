import React, { useRef, useState, useEffect, useCallback } from 'react';
import { X, Play, Pause, Volume2, VolumeX, MoreVertical, Check, Maximize } from 'lucide-react';

export interface QualityOption {
  key: string;
  label: string;
}

export interface CustomVideoPlayerProps {
  youtubeUrl?: string;
  fallbackVideoUrl: string;
  posterUrl?: string;
  title?: string;
  accentColor?: string;
  onClose: () => void;
  topHeaderContent?: React.ReactNode;
}

export function extractYouTubeId(url?: string): string | null {
  if (!url) return null;
  const match = url.match(
    /(?:youtu\.be\/|(?:www\.|m\.|music\.)?youtube\.com\/(?:embed\/|v\/|shorts\/|live\/|watch\?v=|watch\?.+&v=))([\w-]{11})/
  );
  return match ? match[1] : null;
}

const YT_QUALITY_MAP: Record<string, string> = {
  hd2160: '2160p 4K',
  hd1440: '1440p HD',
  hd1080: '1080p HD',
  hd720: '720p',
  large: '480p',
  medium: '360p',
  small: '240p',
  tiny: '144p',
  auto: 'Auto',
};

function formatSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const m = Math.floor(totalSeconds / 60);
  const s = Math.floor(totalSeconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// Global YouTube API loader with 5s timeout fallback for offline/ad-blocked clients
let ytApiPromise: Promise<void> | null = null;
function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if ((window as any).YT && (window as any).YT.Player) {
    return Promise.resolve();
  }
  if (!ytApiPromise) {
    ytApiPromise = new Promise<void>((resolve, reject) => {
      const existing = document.getElementById('youtube-iframe-api');
      if (!existing) {
        const tag = document.createElement('script');
        tag.id = 'youtube-iframe-api';
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.onerror = () => {
          ytApiPromise = null;
          reject(new Error('YouTube API script blocked'));
        };
        document.body.appendChild(tag);
      }

      const timeout = setTimeout(() => {
        clearInterval(check);
        ytApiPromise = null;
        reject(new Error('YouTube API load timeout'));
      }, 5000);

      const prev = (window as any).onYouTubeIframeAPIReady;
      (window as any).onYouTubeIframeAPIReady = () => {
        clearTimeout(timeout);
        clearInterval(check);
        if (prev) prev();
        resolve();
      };

      const check = setInterval(() => {
        if ((window as any).YT && (window as any).YT.Player) {
          clearTimeout(timeout);
          clearInterval(check);
          resolve();
        }
      }, 100);
    });
  }
  return ytApiPromise;
}

export const CustomVideoPlayer: React.FC<CustomVideoPlayerProps> = ({
  youtubeUrl,
  fallbackVideoUrl,
  posterUrl,
  title,
  accentColor = '#E61E32',
  onClose,
  topHeaderContent,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const ytPlayerRef = useRef<any>(null);
  const playerIdRef = useRef<string>(`yt-player-${Math.random().toString(36).substring(2, 9)}`);

  // Direct DOM refs for 60fps scrubber & time updates with ZERO React re-renders
  const progressFillRef = useRef<HTMLDivElement>(null);
  const progressThumbRef = useRef<HTMLDivElement>(null);
  const timeTextRef = useRef<HTMLSpanElement>(null);
  const durationRef = useRef<number>(0);
  const hasStartedRef = useRef<boolean>(false);

  const ytId = extractYouTubeId(youtubeUrl);
  const [useFallback, setUseFallback] = useState(false);
  const isYouTube = Boolean(ytId) && !useFallback;

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);

  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  const volumeTrackRef = useRef<HTMLDivElement>(null);
  const isDraggingVolRef = useRef(false);
  const scrubTrackRef = useRef<HTMLDivElement>(null);
  const isDraggingScrubRef = useRef(false);

  const [qualityOptions, setQualityOptions] = useState<QualityOption[]>([
    { key: 'auto', label: 'Auto' },
  ]);
  const [activeQuality, setActiveQuality] = useState('auto');
  const [isQualityMenuOpen, setIsQualityMenuOpen] = useState(false);

  // Imperative UI sync for timeline & clock (avoids React tree re-renders)
  const syncTimelineUI = useCallback((curSec: number, durSec: number) => {
    durationRef.current = durSec;
    if (curSec > 0 && !hasStartedRef.current) {
      hasStartedRef.current = true;
      setHasStarted(true);
    }
    const pct = durSec > 0 ? Math.min(Math.max((curSec / durSec) * 100, 0), 100) : 0;
    if (progressFillRef.current) {
      progressFillRef.current.style.transform = `scaleX(${pct / 100})`;
    }
    if (progressThumbRef.current) {
      progressThumbRef.current.style.left = `${pct}%`;
    }
    if (timeTextRef.current) {
      timeTextRef.current.textContent = `${formatSeconds(curSec)} / ${formatSeconds(durSec)}`;
    }
  }, []);

  useEffect(() => {
    if (!isQualityMenuOpen) return;
    const handleOutside = () => setIsQualityMenuOpen(false);
    window.addEventListener('click', handleOutside);
    return () => window.removeEventListener('click', handleOutside);
  }, [isQualityMenuOpen]);

  const syncYouTubeQualities = useCallback((player: any) => {
    if (!player || typeof player.getAvailableQualityLevels !== 'function') return;
    try {
      const levels: string[] = player.getAvailableQualityLevels();
      if (Array.isArray(levels) && levels.length > 0) {
        setQualityOptions(
          levels.map((q) => ({
            key: q,
            label: YT_QUALITY_MAP[q] || q,
          }))
        );
      }
      if (typeof player.getPlaybackQuality === 'function') {
        const cur = player.getPlaybackQuality();
        if (cur) setActiveQuality(cur);
      }
    } catch {}
  }, []);

  const isInitializedRef = useRef(false);
  const syncYouTubeQualitiesRef = useRef(syncYouTubeQualities);
  syncYouTubeQualitiesRef.current = syncYouTubeQualities;
  const syncTimelineUIRef = useRef(syncTimelineUI);
  syncTimelineUIRef.current = syncTimelineUI;

  // Initialize YouTube Player API - guarded so it initializes strictly once per ytId
  useEffect(() => {
    if (!ytId || useFallback) return;
    if (isInitializedRef.current && ytPlayerRef.current) return;
    isInitializedRef.current = true;
    let isCancelled = false;

    loadYouTubeIframeApi()
      .then(() => {
        if (isCancelled) return;
        try {
          ytPlayerRef.current = new (window as any).YT.Player(playerIdRef.current, {
            videoId: ytId,
            playerVars: {
              autoplay: 0,
              controls: 0,
              disablekb: 1,
              fs: 0,
              iv_load_policy: 3,
              modestbranding: 1,
              rel: 0,
              playsinline: 1,
              origin: typeof window !== 'undefined' ? window.location.origin : undefined,
            },
            events: {
              onReady: (e: any) => {
                if (isCancelled) return;
                if (isMutedRef.current) {
                  e.target.mute();
                } else {
                  e.target.unMute();
                  e.target.setVolume(volumeRef.current * 100);
                }
                const dur = e.target.getDuration?.() || 0;
                if (dur > 0) syncTimelineUIRef.current(0, dur);
                syncYouTubeQualitiesRef.current(e.target);
              },
              onStateChange: (e: any) => {
                if (isCancelled) return;
                const state = e.data;
                if (state === 1) {
                  setIsPlaying(true);
                  setIsBuffering(false);
                  syncYouTubeQualitiesRef.current(e.target);
                } else if (state === 2) {
                  setIsPlaying(false);
                  setIsBuffering(false);
                } else if (state === 3) {
                  setIsBuffering(true);
                } else if (state === 0) {
                  setIsPlaying(false);
                  e.target.seekTo(0, true);
                  e.target.playVideo();
                }
              },
              onError: () => {
                if (!isCancelled) setUseFallback(true);
              },
            },
          });
        } catch {
          if (!isCancelled) setUseFallback(true);
        }
      })
      .catch(() => {
        if (!isCancelled) setUseFallback(true);
      });

    return () => {
      isCancelled = true;
      isInitializedRef.current = false;
      if (ytPlayerRef.current && typeof ytPlayerRef.current.destroy === 'function') {
        try {
          ytPlayerRef.current.destroy();
        } catch {}
        ytPlayerRef.current = null;
      }
    };
  }, [ytId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Poll YouTube playback progress ONLY while playing and not actively dragging scrubber
  useEffect(() => {
    if (!isYouTube || !isPlaying) return;
    const interval = setInterval(() => {
      if (isDraggingScrubRef.current) return;
      const p = ytPlayerRef.current;
      if (p && typeof p.getCurrentTime === 'function' && typeof p.getDuration === 'function') {
        try {
          const cur = p.getCurrentTime() || 0;
          const dur = p.getDuration() || 0;
          syncTimelineUI(cur, dur);
        } catch {}
      }
    }, 250);
    return () => clearInterval(interval);
  }, [isYouTube, isPlaying, syncTimelineUI]);

  const handleHtml5TimeUpdate = () => {
    if (isDraggingScrubRef.current || !videoRef.current) return;
    syncTimelineUI(videoRef.current.currentTime, videoRef.current.duration || 0);
  };

  const handleHtml5LoadedMetadata = () => {
    if (!videoRef.current) return;
    syncTimelineUI(0, videoRef.current.duration || 0);
    const h = videoRef.current.videoHeight || 1080;
    const options: QualityOption[] = [{ key: 'auto', label: 'Auto' }];
    if (h >= 2160) options.push({ key: '2160', label: '2160p 4K' });
    if (h >= 1440) options.push({ key: '1440', label: '1440p HD' });
    if (h >= 1080) options.push({ key: '1080', label: '1080p HD' });
    if (h >= 720) options.push({ key: '720', label: '720p' });
    if (h >= 480) options.push({ key: '480', label: '480p' });
    setQualityOptions(options);
  };

  const handleTogglePlay = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (isYouTube && ytPlayerRef.current) {
      try {
        if (isPlaying) {
          ytPlayerRef.current.pauseVideo();
          setIsPlaying(false);
        } else {
          ytPlayerRef.current.playVideo();
          setIsPlaying(true);
        }
      } catch {}
    } else if (videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play().catch(() => {});
        setIsPlaying(true);
      } else {
        videoRef.current.pause();
        setIsPlaying(false);
      }
    }
  };

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (isYouTube && ytPlayerRef.current) {
      try {
        if (nextMuted) {
          ytPlayerRef.current.mute();
        } else {
          ytPlayerRef.current.unMute();
          ytPlayerRef.current.setVolume((volumeRef.current || 0.85) * 100);
        }
      } catch {}
    } else if (videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
  };

  const handleVolumeChange = useCallback(
    (val: number) => {
      setVolume(val);
      const muted = val === 0;
      setIsMuted(muted);
      if (isYouTube && ytPlayerRef.current) {
        try {
          ytPlayerRef.current.setVolume(val * 100);
          if (muted) ytPlayerRef.current.mute();
          else ytPlayerRef.current.unMute();
        } catch {}
      } else if (videoRef.current) {
        videoRef.current.volume = val;
        videoRef.current.muted = muted;
      }
    },
    [isYouTube]
  );

  const updateVolFromX = useCallback(
    (clientX: number) => {
      if (!volumeTrackRef.current) return;
      const rect = volumeTrackRef.current.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(rect.width, 1)));
      handleVolumeChange(ratio);
    },
    [handleVolumeChange]
  );

  const updateScrubFromX = useCallback(
    (clientX: number, commitSeek: boolean) => {
      if (!scrubTrackRef.current) return;
      const rect = scrubTrackRef.current.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(rect.width, 1)));
      const dur = durationRef.current;
      const targetSec = ratio * dur;

      syncTimelineUI(targetSec, dur);

      if (isYouTube && ytPlayerRef.current) {
        try {
          // allowSeekAhead = false while dragging prevents YouTube keyframe buffer thrashing
          ytPlayerRef.current.seekTo(targetSec, commitSeek);
        } catch {}
      } else if (videoRef.current && Number.isFinite(targetSec)) {
        videoRef.current.currentTime = targetSec;
      }
    },
    [isYouTube, syncTimelineUI]
  );

  const handleFullscreen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (containerRef.current) {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      } else if (containerRef.current.requestFullscreen) {
        containerRef.current.requestFullscreen().catch(() => {});
      } else if ((videoRef.current as any)?.webkitEnterFullscreen) {
        // Native iPhone Safari video fullscreen fallback
        (videoRef.current as any).webkitEnterFullscreen();
      }
    }
  };

  const handleSelectQuality = (qKey: string) => {
    setActiveQuality(qKey);
    if (isYouTube && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setPlaybackQuality(qKey);
      } catch {}
    }
  };

  const showOverlayShield = !isPlaying || isBuffering;

  return (
    <div
      ref={containerRef}
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      className="relative w-full aspect-video rounded-xl overflow-visible select-none flex-shrink-0 group/player"
    >
      {/* 1. Inner 16:9 Video & Thumbnail Layer (Strictly 100% rounded-xl overflow-hidden) */}
      <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black">
        {isYouTube ? (
          <div className="relative w-full h-full overflow-hidden bg-black">
            <div className="w-full h-[calc(100%+160px)] -mt-[80px] pointer-events-none">
              <div id={playerIdRef.current} className="w-full h-full" />
            </div>
          </div>
        ) : (
          <div onClick={handleTogglePlay} className="relative w-full h-full bg-black cursor-pointer">
            <video
              ref={videoRef}
              preload="metadata"
              muted={isMuted}
              loop
              playsInline
              onTimeUpdate={handleHtml5TimeUpdate}
              onLoadedMetadata={handleHtml5LoadedMetadata}
              onWaiting={() => setIsBuffering(true)}
              onPlaying={() => {
                setIsPlaying(true);
                setIsBuffering(false);
              }}
              onPause={() => setIsPlaying(false)}
              poster={posterUrl}
              className="w-full h-full object-cover transition-transform duration-700 group-hover/player:scale-[1.01] will-change-transform"
            >
              <source src={fallbackVideoUrl} type="video/mp4" />
            </video>
          </div>
        )}

        {/* 2. Pause / Thumbnail Shield (100% solid bg-black & full opacity when !isPlaying so fallback text never bleeds through) */}
        <div
          onClick={handleTogglePlay}
          className="absolute inset-0 bg-black flex items-center justify-center transition-[opacity,visibility] duration-300 z-10 cursor-pointer"
          style={{
            opacity: showOverlayShield ? 1 : 0,
            visibility: showOverlayShield ? 'visible' : 'hidden',
            pointerEvents: showOverlayShield ? 'auto' : 'none',
          }}
        >
          {posterUrl && (
            <img
              src={posterUrl}
              alt={title || 'Poster'}
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-300"
              style={{ opacity: !isPlaying ? 1 : hasStarted ? 0.35 : 0.95 }}
            />
          )}
          <div
            className="video-player-center-play relative z-10 max-lg:w-8 max-lg:h-8 lg:w-16 lg:h-16 rounded-full flex items-center justify-center text-white shadow-[0_0_35px_rgba(230,30,50,0.8)] transform hover:scale-110 active:scale-95 transition-transform cursor-pointer"
            style={{ backgroundColor: accentColor }}
          >
            <Play className="max-lg:w-3.5 max-lg:h-3.5 lg:w-6 lg:h-6 fill-current translate-x-0.5" />
          </div>
        </div>

        {/* Middle Click/Tap-to-Play/Pause Transparent Overlay */}
        <div
          className="absolute inset-x-0 top-0 bottom-12 lg:bottom-16 z-20 cursor-pointer"
          onClick={handleTogglePlay}
        />
      </div>

      {/* Sibling Overlay: Controls & Quality Menu (absolute inset-0 pointer-events-none with overflow-visible) */}
      <div className="absolute inset-0 pointer-events-none overflow-visible z-30">
        {/* 3. Floating Top Bar */}
        <div className="absolute inset-x-0 top-0 flex items-center justify-between max-lg:p-2 lg:p-6 bg-gradient-to-b from-black/85 via-black/35 to-transparent pointer-events-none rounded-t-xl">
          {topHeaderContent ? (
            <div className="pointer-events-auto">{topHeaderContent}</div>
          ) : (
            <div />
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="pointer-events-auto max-lg:w-5 max-lg:h-5 max-lg:top-2 max-lg:right-2 lg:w-9 lg:h-9 rounded-full bg-black/55 hover:bg-[#E61E32] hover:scale-110 text-white flex items-center justify-center transition-all cursor-pointer shadow-lg"
            title="Close"
          >
            <X className="max-lg:w-2.5 max-lg:h-2.5 lg:w-4 lg:h-4" />
          </button>
        </div>

        {/* 4. Embedded Control Bar */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="video-player-bottom-bar absolute bottom-0 inset-x-0 max-lg:px-2.5 max-lg:py-1.5 max-lg:gap-2 lg:px-5 lg:py-3 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex flex-col pointer-events-auto rounded-b-xl overflow-visible"
        >
        {/* Scrubber Progress Bar (Pointer-events only — eliminates double touch+pointer firing) */}
        <div
          ref={scrubTrackRef}
          className="w-full h-5 flex items-center cursor-pointer touch-none select-none group/scrub"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            isDraggingScrubRef.current = true;
            updateScrubFromX(e.clientX, false);
          }}
          onPointerMove={(e) => {
            if (!isDraggingScrubRef.current) return;
            e.stopPropagation();
            updateScrubFromX(e.clientX, false);
          }}
          onPointerUp={(e) => {
            if (!isDraggingScrubRef.current) return;
            e.stopPropagation();
            isDraggingScrubRef.current = false;
            updateScrubFromX(e.clientX, true);
          }}
          onPointerCancel={() => {
            isDraggingScrubRef.current = false;
          }}
          title="Seek"
        >
          <div className="w-full h-[2px] lg:h-1 group-hover/scrub:h-1.5 lg:group-hover/scrub:h-2 bg-white/20 relative transition-all rounded-full">
            <div
              ref={progressFillRef}
              className="h-full w-full origin-left bg-gradient-to-r from-[#8A0814] via-[#E61E32] to-[#FF5500] rounded-full will-change-transform"
              style={{ transform: 'scaleX(0)' }}
            />
            <div
              ref={progressThumbRef}
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-1.5 h-2.5 lg:w-2 lg:h-3.5 bg-white shadow-[0_0_8px_#E61E32] rounded-full pointer-events-none"
              style={{ left: '0%' }}
            />
          </div>
        </div>

        {/* Controls Row */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 lg:gap-4">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="max-lg:w-4 max-lg:h-4 lg:w-8 lg:h-8 text-white/90 hover:text-[#E61E32] hover:scale-110 transition-transform flex items-center justify-center cursor-pointer"
              title={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <Pause className="max-lg:w-3 max-lg:h-3 lg:w-4 lg:h-4 fill-current" />
              ) : (
                <Play className="max-lg:w-3 max-lg:h-3 lg:w-4 lg:h-4 fill-current translate-x-0.5" />
              )}
            </button>

            <div className="flex items-center gap-1.5 lg:gap-2">
              <button
                type="button"
                onClick={handleToggleMute}
                className="text-white/80 hover:text-white hover:scale-110 transition-transform cursor-pointer p-0.5 lg:p-1"
                title={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX
                    className="max-lg:w-3 max-lg:h-3 lg:w-4 lg:h-4"
                    style={{ color: accentColor }}
                  />
                ) : (
                  <Volume2 className="max-lg:w-3 max-lg:h-3 lg:w-4 lg:h-4 text-white" />
                )}
              </button>

              {/* Touch-Draggable Volume Slider */}
              <div
                ref={volumeTrackRef}
                className="relative max-lg:w-10 lg:w-20 max-lg:h-5 lg:h-7 flex items-center cursor-pointer touch-none select-none"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  isDraggingVolRef.current = true;
                  updateVolFromX(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (!isDraggingVolRef.current) return;
                  e.stopPropagation();
                  updateVolFromX(e.clientX);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  isDraggingVolRef.current = false;
                }}
                onPointerCancel={() => {
                  isDraggingVolRef.current = false;
                }}
                title="Volume"
              >
                <div className="w-full h-[2px] lg:h-1 bg-white/25 rounded-full relative">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${(isMuted ? 0 : volume) * 100}%`,
                      backgroundColor: accentColor,
                    }}
                  />
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 lg:w-3.5 lg:h-3.5 rounded-full shadow"
                    style={{
                      left: `${(isMuted ? 0 : volume) * 100}%`,
                      backgroundColor: accentColor,
                    }}
                  />
                </div>
              </div>
            </div>

            <span
              ref={timeTextRef}
              className="max-lg:text-[8px] lg:text-xs whitespace-nowrap font-cabinet font-semibold text-white/90 tracking-wider"
            >
              0:00 / 0:00
            </span>
          </div>

          {/* Quality & Fullscreen */}
          <div className="flex items-center gap-1.5 lg:gap-3 relative">
            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsQualityMenuOpen((prev) => !prev);
                }}
                className="max-lg:w-4 max-lg:h-4 lg:w-8 lg:h-8 text-white/80 hover:text-white hover:scale-110 transition-transform flex items-center justify-center cursor-pointer"
                title="Quality"
              >
                <MoreVertical className="max-lg:w-3 max-lg:h-3 lg:w-4 lg:h-4" />
              </button>

              {isQualityMenuOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-full mb-1.5 right-0 z-50 w-24 lg:w-36 max-h-36 lg:max-h-52 overflow-y-auto bg-[#0B0B14]/95 border border-white/10 rounded-lg lg:rounded-xl shadow-[0_15px_40px_rgba(0,0,0,0.9)] p-1 lg:p-1.5 flex flex-col space-y-0.5 lg:space-y-1"
                >
                  <div className="px-2 py-0.5 lg:px-3 lg:py-1 text-[8px] lg:text-[10px] font-cabinet font-bold uppercase tracking-wider text-white/50 border-b border-white/10 mb-0.5">
                    Quality
                  </div>
                  {qualityOptions.map((opt) => {
                    const isSelected = activeQuality === opt.key;
                    return (
                      <button
                        type="button"
                        key={opt.key}
                        onClick={() => {
                          handleSelectQuality(opt.key);
                          setIsQualityMenuOpen(false);
                        }}
                        style={isSelected ? { backgroundColor: accentColor } : undefined}
                        className={`w-full flex items-center justify-between px-2 py-0.5 lg:px-3 lg:py-1.5 text-[8.5px] lg:text-xs font-sans text-left transition-colors cursor-pointer rounded-md lg:rounded-lg ${
                          isSelected
                            ? 'text-white font-bold'
                            : 'text-white/80 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {isSelected && <Check className="w-2.5 h-2.5 lg:w-3.5 lg:h-3.5" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleFullscreen}
              className="max-lg:w-4 max-lg:h-4 lg:w-8 lg:h-8 text-white/80 hover:text-white hover:scale-110 transition-transform flex items-center justify-center cursor-pointer"
              title="Fullscreen"
            >
              <Maximize className="max-lg:w-3 max-lg:h-3 lg:w-4 lg:h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
  );
};

export default CustomVideoPlayer;
