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
    /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/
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

// Global YouTube API loader promise
let ytApiPromise: Promise<void> | null = null;
function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if ((window as any).YT && (window as any).YT.Player) {
    return Promise.resolve();
  }
  if (!ytApiPromise) {
    ytApiPromise = new Promise((resolve) => {
      const existing = document.getElementById('youtube-iframe-api');
      if (!existing) {
        const tag = document.createElement('script');
        tag.id = 'youtube-iframe-api';
        tag.src = 'https://www.youtube.com/iframe_api';
        document.body.appendChild(tag);
      }
      const prev = (window as any).onYouTubeIframeAPIReady;
      (window as any).onYouTubeIframeAPIReady = () => {
        if (prev) prev();
        resolve();
      };
      const check = setInterval(() => {
        if ((window as any).YT && (window as any).YT.Player) {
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

  const ytId = extractYouTubeId(youtubeUrl);
  const [useFallback, setUseFallback] = useState(false);
  const isYouTube = !!ytId && !useFallback;

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [currentTimePercent, setCurrentTimePercent] = useState(0);

  // Touch-Draggable Volume & Scrubber tracking refs
  const volumeTrackRef = useRef<HTMLDivElement>(null);
  const isDraggingVolRef = useRef(false);
  const scrubTrackRef = useRef<HTMLDivElement>(null);
  const isDraggingScrubRef = useRef(false);

  const [qualityOptions, setQualityOptions] = useState<QualityOption[]>([
    { key: 'auto', label: 'Auto' },
  ]);
  const [activeQuality, setActiveQuality] = useState('auto');
  const [isQualityMenuOpen, setIsQualityMenuOpen] = useState(false);

  // Close quality dropdown when clicking outside
  useEffect(() => {
    const handleOutside = () => setIsQualityMenuOpen(false);
    window.addEventListener('click', handleOutside);
    return () => window.removeEventListener('click', handleOutside);
  }, []);

  // Update dynamic quality options from YouTube API
  const syncYouTubeQualities = useCallback((player: any) => {
    if (!player || typeof player.getAvailableQualityLevels !== 'function') return;
    try {
      const levels: string[] = player.getAvailableQualityLevels();
      if (Array.isArray(levels) && levels.length > 0) {
        const mapped = levels.map((q) => ({
          key: q,
          label: YT_QUALITY_MAP[q] || q,
        }));
        setQualityOptions(mapped);
      }
      if (typeof player.getPlaybackQuality === 'function') {
        const cur = player.getPlaybackQuality();
        if (cur) setActiveQuality(cur);
      }
    } catch (e) {}
  }, []);

  // Initialize YouTube Player API if youtubeUrl is present
  useEffect(() => {
    if (!ytId || useFallback) return;
    let isCancelled = false;

    loadYouTubeIframeApi().then(() => {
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
              if (isMuted) {
                e.target.mute();
              } else {
                e.target.unMute();
                e.target.setVolume(volume * 100);
              }
              syncYouTubeQualities(e.target);
            },
            onStateChange: (e: any) => {
              if (isCancelled) return;
              const state = e.data;
              // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering
              if (state === 1) {
                setIsPlaying(true);
                setIsBuffering(false);
                syncYouTubeQualities(e.target);
              } else if (state === 2) {
                setIsPlaying(false);
                setIsBuffering(false);
              } else if (state === 3) {
                setIsBuffering(true);
              } else if (state === 0) {
                // Seamless loop on finish
                setIsPlaying(false);
                e.target.seekTo(0, true);
                e.target.playVideo();
              }
            },
            onError: () => {
              if (!isCancelled) {
                setUseFallback(true);
              }
            },
          },
        });
      } catch (err) {
        setUseFallback(true);
      }
    });

    return () => {
      isCancelled = true;
      if (ytPlayerRef.current && typeof ytPlayerRef.current.destroy === 'function') {
        try {
          ytPlayerRef.current.destroy();
        } catch (e) {}
        ytPlayerRef.current = null;
      }
    };
  }, [ytId, useFallback, syncYouTubeQualities]);

  // Polling loop for YouTube playback progress
  useEffect(() => {
    if (!isYouTube) return;
    const interval = setInterval(() => {
      const p = ytPlayerRef.current;
      if (p && typeof p.getCurrentTime === 'function' && typeof p.getDuration === 'function') {
        try {
          const cur = p.getCurrentTime() || 0;
          const dur = p.getDuration() || 0;
          setCurrentSec(cur);
          setDurationSec(dur);
          if (dur > 0) {
            setCurrentTimePercent((cur / dur) * 100);
          }
        } catch (e) {}
      }
    }, 250);
    return () => clearInterval(interval);
  }, [isYouTube]);

  // HTML5 Video Event Handlers
  const handleHtml5TimeUpdate = () => {
    if (videoRef.current) {
      const cur = videoRef.current.currentTime;
      const dur = videoRef.current.duration || 0;
      setCurrentSec(cur);
      setDurationSec(dur);
      if (dur > 0) {
        setCurrentTimePercent((cur / dur) * 100);
      }
    }
  };

  const handleHtml5LoadedMetadata = () => {
    if (videoRef.current) {
      const h = videoRef.current.videoHeight || 1080;
      const options: QualityOption[] = [{ key: 'auto', label: 'Auto' }];
      if (h >= 2160) options.push({ key: '2160', label: '2160p 4K' });
      if (h >= 1440) options.push({ key: '1440', label: '1440p HD' });
      if (h >= 1080) options.push({ key: '1080', label: '1080p HD' });
      if (h >= 720) options.push({ key: '720', label: '720p' });
      if (h >= 480) options.push({ key: '480', label: '480p' });
      setQualityOptions(options);
    }
  };

  // Play / Pause Toggle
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
      } catch (err) {}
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

  // Mute / Unmute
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
          ytPlayerRef.current.setVolume((volume || 0.85) * 100);
        }
      } catch (err) {}
    } else if (videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
  };

  // Volume Change
  const handleVolumeChange = (val: number) => {
    setVolume(val);
    const muted = val === 0;
    setIsMuted(muted);
    if (isYouTube && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setVolume(val * 100);
        if (muted) {
          ytPlayerRef.current.mute();
        } else {
          ytPlayerRef.current.unMute();
        }
      } catch (err) {}
    } else if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = muted;
    }
  };

  // Touch-drag volume updater
  const updateVolFromX = useCallback((clientX: number) => {
    if (!volumeTrackRef.current) return;
    const rect = volumeTrackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    handleVolumeChange(ratio);
  }, []);

  // Touch-drag scrubber updater
  const updateScrubFromX = useCallback(
    (clientX: number) => {
      if (!scrubTrackRef.current) return;
      const rect = scrubTrackRef.current.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const targetSec = ratio * durationSec;

      if (isYouTube && ytPlayerRef.current) {
        try {
          ytPlayerRef.current.seekTo(targetSec, true);
          setCurrentSec(targetSec);
          setCurrentTimePercent(ratio * 100);
        } catch (err) {}
      } else if (videoRef.current) {
        videoRef.current.currentTime = targetSec;
        setCurrentSec(targetSec);
        setCurrentTimePercent(ratio * 100);
      }
    },
    [durationSec, isYouTube]
  );

  // Fullscreen Toggle
  const handleFullscreen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (containerRef.current) {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      } else {
        containerRef.current.requestFullscreen?.().catch(() => {});
      }
    }
  };

  // Quality Selection
  const handleSelectQuality = (qKey: string) => {
    setActiveQuality(qKey);
    if (isYouTube && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setPlaybackQuality(qKey);
      } catch (err) {}
    }
  };

  const formatSeconds = (totalSeconds: number) => {
    if (isNaN(totalSeconds) || totalSeconds < 0) return '0:00';
    const m = Math.floor(totalSeconds / 60);
    const s = Math.floor(totalSeconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full aspect-video bg-black overflow-visible select-none flex-shrink-0 group/player"
    >
      {/* 1. Video Render Area — overflow-hidden lives strictly inside here */}
      <div className="absolute inset-0 overflow-hidden rounded-xl lg:rounded-t-2xl">
        {isYouTube ? (
          <div className="relative w-full h-full overflow-hidden bg-black">
            {/* Overscan crop (-mt-[80px], h-[calc(100%+160px)]) hides YouTube title/avatar & bottom logo */}
            <div className="w-full h-[calc(100%+160px)] -mt-[80px] pointer-events-none">
              <div id={playerIdRef.current} className="w-full h-full" />
            </div>
          </div>
        ) : (
          <div onClick={handleTogglePlay} className="relative w-full h-full bg-black cursor-pointer">
            <video
              ref={videoRef}
              preload="auto"
              muted={isMuted}
              loop
              playsInline
              onTimeUpdate={handleHtml5TimeUpdate}
              onLoadedMetadata={handleHtml5LoadedMetadata}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              poster={posterUrl}
              className="w-full h-full object-cover transition-transform duration-700 group-hover/player:scale-[1.01] will-change-transform"
            >
              <source src={fallbackVideoUrl} type="video/mp4" />
            </video>
          </div>
        )}

        {/* 2. Pause / Initial Thumbnail Shield (100% hides unplayed/paused state, pre-mounted for instant playback) */}
        <div
          onClick={handleTogglePlay}
          className="absolute inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center transition-opacity duration-300 z-10 cursor-pointer"
          style={{
            opacity: !isPlaying || isBuffering ? 1 : 0,
            pointerEvents: !isPlaying || isBuffering ? 'auto' : 'none',
          }}
        >
          {posterUrl && (
            <img
              src={posterUrl}
              alt={title || 'Poster'}
              className="absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-300"
              style={{ opacity: currentSec > 0 ? 0.35 : 0.95 }}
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

      {/* 3. Floating Top Bar with Studio Title & Circular Close Button */}
      <div className="absolute inset-x-0 top-0 z-30 flex items-center justify-between max-lg:p-2 lg:p-6 bg-gradient-to-b from-black/85 via-black/35 to-transparent pointer-events-none">
        {topHeaderContent ? (
          <div className="pointer-events-auto">{topHeaderContent}</div>
        ) : (
          <div />
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="pointer-events-auto max-lg:w-5 max-lg:h-5 max-lg:top-2 max-lg:right-2 lg:w-9 lg:h-9 rounded-full bg-black/40 backdrop-blur-md hover:bg-[#E61E32] hover:scale-110 text-white flex items-center justify-center transition-all cursor-pointer shadow-lg"
          title="Close"
        >
          <X className="max-lg:w-2.5 max-lg:h-2.5 lg:w-4 lg:h-4" />
        </button>
      </div>

      {/* 4. Embedded Control Bar (Overlaid inside bottom of 16:9 Video Frame) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="video-player-bottom-bar absolute bottom-0 inset-x-0 z-30 max-lg:px-2.5 max-lg:py-1.5 max-lg:gap-2 lg:px-5 lg:py-3 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex flex-col pointer-events-auto"
      >
        {/* Scrubber Progress Bar — 100% Touch-Draggable */}
        <div
          ref={scrubTrackRef}
          className="w-full h-5 flex items-center cursor-pointer touch-none select-none group/scrub"
          onPointerDown={(e) => {
            e.stopPropagation();
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            isDraggingScrubRef.current = true;
            updateScrubFromX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!isDraggingScrubRef.current) return;
            e.stopPropagation();
            updateScrubFromX(e.clientX);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            isDraggingScrubRef.current = false;
          }}
          onTouchStart={(e) => {
            e.stopPropagation();
            if (e.touches[0]) updateScrubFromX(e.touches[0].clientX);
          }}
          onTouchMove={(e) => {
            e.stopPropagation();
            if (e.touches[0]) updateScrubFromX(e.touches[0].clientX);
          }}
          title="Seek"
        >
          <div className="w-full h-[2px] lg:h-1 group-hover/scrub:h-1.5 lg:group-hover/scrub:h-2 bg-white/20 relative transition-all rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#8A0814] via-[#E61E32] to-[#FF5500] relative rounded-full"
              style={{ width: `${currentTimePercent}%` }}
            >
              <div className="absolute right-0 top-1/2 -translate-y-1/2 w-1.5 h-2.5 lg:w-2 lg:h-3.5 bg-white shadow-[0_0_8px_#E61E32] rounded-full" />
            </div>
          </div>
        </div>

        {/* Controls Row */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 lg:gap-4">
            <button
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
                onClick={handleToggleMute}
                className="text-white/80 hover:text-white hover:scale-110 transition-transform cursor-pointer p-0.5 lg:p-1"
                title={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="max-lg:w-3 max-lg:h-3 lg:w-4 lg:h-4 text-[#E61E32]" />
                ) : (
                  <Volume2 className="max-lg:w-3 max-lg:h-3 lg:w-4 lg:h-4 text-white" />
                )}
              </button>

              {/* Touch-Draggable Volume Slider with h-7 hit zone */}
              <div
                ref={volumeTrackRef}
                className="relative max-lg:w-10 lg:w-20 max-lg:h-5 lg:h-7 flex items-center cursor-pointer touch-none select-none"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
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
                onTouchStart={(e) => {
                  e.stopPropagation();
                  if (e.touches[0]) updateVolFromX(e.touches[0].clientX);
                }}
                onTouchMove={(e) => {
                  e.stopPropagation();
                  if (e.touches[0]) updateVolFromX(e.touches[0].clientX);
                }}
                title="Volume"
              >
                {/* Thin visual track */}
                <div className="w-full h-[2px] lg:h-1 bg-white/25 rounded-full relative">
                  <div
                    className="h-full bg-[#E61E32] rounded-full"
                    style={{ width: `${(isMuted ? 0 : volume) * 100}%` }}
                  />
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 lg:w-3.5 lg:h-3.5 rounded-full bg-[#E61E32] shadow"
                    style={{ left: `${(isMuted ? 0 : volume) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            <span className="max-lg:text-[8px] lg:text-xs whitespace-nowrap font-cabinet font-semibold text-white/90 tracking-wider">
              {formatSeconds(currentSec)} / {formatSeconds(durationSec)}
            </span>
          </div>

          {/* Quality & Fullscreen */}
          <div className="flex items-center gap-1.5 lg:gap-3 relative">
            <div className="relative">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsQualityMenuOpen(!isQualityMenuOpen);
                }}
                className="max-lg:w-4 max-lg:h-4 lg:w-8 lg:h-8 text-white/80 hover:text-white hover:scale-110 transition-transform flex items-center justify-center cursor-pointer"
                title="Quality"
              >
                <MoreVertical className="max-lg:w-3 max-lg:h-3 lg:w-4 lg:h-4" />
              </button>

              {isQualityMenuOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-full mb-1.5 right-0 z-50 w-24 lg:w-36 max-h-36 lg:max-h-52 overflow-y-auto bg-[#0B0B14]/95 border border-white/10 rounded-lg lg:rounded-xl shadow-[0_15px_40px_rgba(0,0,0,0.9)] p-1 lg:p-1.5 flex flex-col space-y-0.5 lg:space-y-1 backdrop-blur-xl"
                >
                  <div className="px-2 py-0.5 lg:px-3 lg:py-1 text-[8px] lg:text-[10px] font-cabinet font-bold uppercase tracking-wider text-white/50 border-b border-white/10 mb-0.5">
                    Quality
                  </div>
                  {qualityOptions.map((opt) => {
                    const isSelected = activeQuality === opt.key;
                    return (
                      <button
                        key={opt.key}
                        onClick={() => {
                          handleSelectQuality(opt.key);
                          setIsQualityMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-2 py-0.5 lg:px-3 lg:py-1.5 text-[8.5px] lg:text-xs font-sans text-left transition-colors cursor-pointer rounded-md lg:rounded-lg ${
                          isSelected
                            ? 'bg-[#E61E32] text-white font-bold'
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
  );
};
