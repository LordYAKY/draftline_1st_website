import React, { useEffect, useRef, useState, useCallback } from 'react';
import { X, Play, Pause, Volume2, VolumeX, MoreVertical, Check, Maximize } from 'lucide-react';
import gsap from 'gsap';
import { PopupWebGLBackdrop } from './PopupWebGLBackdrop';
import { getYoutubeEmbedUrl } from '../config/siteConfig';

export interface SeriesDetail {
  id: string;
  title: string;
  japaneseTitle?: string;
  genre?: string;
  category?: string;
  format?: string;
  episodes?: string;
  episodesOrLength?: string;
  status?: string;
  synopsis: string;
  director: string;
  color: string;
  tags: string[];
  previewImage?: string;
  trailerYoutubeUrl?: string;
  trailerFallbackVideoUrl?: string;
  partnerOrCredit?: string;
}

interface SeriesModalProps {
  series: SeriesDetail | null;
  isOpen: boolean;
  onClose: () => void;
  onOpenContact: () => void;
}

const SERIES_TRAILER_VIDEOS: Record<string, string> = {
  'crimson-eclipse': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
  'valkyrie-nine': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
  'ghost-runner': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
  'void-drifter': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
  'ashen-crown': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
  'solaris-blade': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyBlazes.mp4',
};



export const SeriesModal: React.FC<SeriesModalProps> = ({
  series,
  isOpen,
  onClose,
  onOpenContact,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [volume, setVolume] = useState(1);
  const [currentTimePercent, setCurrentTimePercent] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(90);
  const [isQualityMenuOpen, setIsQualityMenuOpen] = useState(false);
  const [activeQuality, setActiveQuality] = useState('1080p HD');

  const [revealVal, setRevealVal] = useState(0);
  const [isClosing, setIsClosing] = useState(false);

  const qualityOptions = ['2160p 4K', '1440p HD', '1080p HD', '720p'];

  // Graceful Animated Exit Choreography: uReveal 1.0 -> 0.0 before unmounting!
  const handleClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);

    const revealObj = { val: 1 };
    gsap.to(revealObj, {
      val: 0,
      duration: 0.45,
      ease: 'power3.inOut',
      onUpdate: () => setRevealVal(revealObj.val),
    });

    if (modalRef.current) {
      gsap.to(modalRef.current, {
        scale: 0.88,
        opacity: 0,
        filter: 'blur(10px)',
        duration: 0.45,
        ease: 'power3.inOut',
        onComplete: () => {
          onClose();
          setIsClosing(false);
        },
      });
    } else {
      onClose();
      setIsClosing(false);
    }
  }, [isClosing, onClose]);

  // Graceful Animated Enter Choreography: uReveal 0.0 -> 1.0
  useEffect(() => {
    if (isOpen) {
      setIsClosing(false);
      setRevealVal(0);

      const revealObj = { val: 0 };
      gsap.to(revealObj, {
        val: 1,
        duration: 0.68,
        ease: 'expo.out',
        onUpdate: () => setRevealVal(revealObj.val),
      });

      if (modalRef.current) {
        gsap.fromTo(
          modalRef.current,
          { scale: 0.86, y: 28, opacity: 0, filter: 'blur(14px)' },
          { scale: 1, y: 0, opacity: 1, filter: 'blur(0px)', duration: 0.68, ease: 'expo.out' }
        );
      }
    }
  }, [isOpen, series]);

  // Escape key handler & scroll freeze
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';

      if (videoRef.current) {
        videoRef.current.play().catch(() => {
          if (videoRef.current) {
            videoRef.current.muted = true;
            setIsMuted(true);
            videoRef.current.play().catch(() => {});
          }
        });
      }
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, handleClose]);

  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const cur = videoRef.current.currentTime;
    const dur = videoRef.current.duration || 90;
    setCurrentSec(cur);
    setDurationSec(dur);
    setCurrentTimePercent((cur / dur) * 100);
  };

  const handleTogglePlay = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      videoRef.current.play();
      setIsPlaying(true);
    }
  };

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!videoRef.current) return;
    const nextMuted = !isMuted;
    videoRef.current.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted && volume === 0) {
      setVolume(0.5);
      videoRef.current.volume = 0.5;
    }
  };

  const handleScrubberClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!videoRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pos = (e.clientX - rect.left) / rect.width;
    const clamped = Math.max(0, Math.min(1, pos));
    const newTime = clamped * (videoRef.current.duration || 90);
    videoRef.current.currentTime = newTime;
    setCurrentTimePercent(clamped * 100);
  };

  const handleFullscreen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (videoRef.current) {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      } else {
        videoRef.current.requestFullscreen?.().catch(() => {});
      }
    }
  };

  const formatSeconds = (totalSeconds: number) => {
    if (isNaN(totalSeconds) || totalSeconds < 0) return '0:00';
    const m = Math.floor(totalSeconds / 60);
    const s = Math.floor(totalSeconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  if (!isOpen || !series) return null;

  const youtubeEmbedUrl = getYoutubeEmbedUrl(series.trailerYoutubeUrl);
  const trailerUrl =
    series.trailerFallbackVideoUrl ||
    SERIES_TRAILER_VIDEOS[series.id] ||
    SERIES_TRAILER_VIDEOS['crimson-eclipse'];
  const posterUrl = series.previewImage || '';

  return (
    <div
      data-lenis-prevent="true"
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 select-none"
    >
      {/* Live Volumetric WebGL Corona (100% Seamless Cartesian Advection) */}
      <PopupWebGLBackdrop accentColor={series.color || '#E61E32'} reveal={revealVal} onClose={handleClose} />

      {/* 100% Flat & Rock-Steady Series Video Window (Zero 3D Tilt!) */}
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 landscape-cinema-modal w-[94vw] max-w-3xl max-h-[85vh] overflow-y-auto overscroll-contain bg-[#07070D] border border-white/10 shadow-[0_25px_90px_rgba(0,0,0,0.95)] rounded-2xl flex flex-col group will-change-transform scrollbar-thin scrollbar-thumb-white/20"
      >
        {/* 1. Full-Bleed Edge-to-Edge Video Viewport */}
        <div className="relative w-full aspect-video bg-black overflow-hidden select-none flex-shrink-0">
          {youtubeEmbedUrl ? (
            <div className="relative w-full h-full">
              <iframe
                src={youtubeEmbedUrl}
                title={series.title}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
              {/* Floating Top-Right Close Button */}
              <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-end p-4 sm:p-6 bg-gradient-to-b from-black/80 via-black/30 to-transparent pointer-events-none">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleClose();
                  }}
                  className="pointer-events-auto w-10 h-10 rounded-full bg-black/40 backdrop-blur-md hover:bg-[#E61E32] hover:scale-110 text-white flex items-center justify-center transition-all cursor-pointer shadow-lg"
                  title="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          ) : (
            <div
              onClick={handleTogglePlay}
              className="relative w-full h-full bg-black overflow-hidden select-none cursor-pointer"
            >
              {/* Real Video Loop */}
              <video
                ref={videoRef}
                key={series.id}
                autoPlay
                muted={isMuted}
                loop
                playsInline
                onTimeUpdate={handleTimeUpdate}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                poster={posterUrl}
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.01] will-change-transform"
              >
                <source src={trailerUrl} type="video/mp4" />
              </video>

              {/* Floating Top-Right Close Button */}
              <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-end p-4 sm:p-6 bg-gradient-to-b from-black/80 via-black/30 to-transparent pointer-events-none">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleClose();
                  }}
                  className="pointer-events-auto w-10 h-10 rounded-full bg-black/40 backdrop-blur-md hover:bg-[#E61E32] hover:scale-110 text-white flex items-center justify-center transition-all cursor-pointer shadow-lg"
                  title="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

          {/* Deep Cinematic Vignette with Bottom Gradient Fade */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#07070D] via-transparent to-black/30 pointer-events-none" />

          {/* Center Play Indicator When Paused */}
          {!isPlaying && (
            <div className="absolute inset-0 bg-black/45 backdrop-blur-sm flex items-center justify-center transition-opacity pointer-events-none z-10">
              <div
                className="w-18 h-18 rounded-full flex items-center justify-center text-white shadow-[0_0_35px_rgba(230,30,50,0.8)] transform hover:scale-110 transition-transform"
                style={{ backgroundColor: series.color || '#E61E32' }}
              >
                <Play className="w-7 h-7 fill-current translate-x-0.5" />
              </div>
            </div>
          )}

          {/* Embedded Control Bar Over Soft Dark Gradient (Zero Wireframe Boxes!) */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#07070D] via-[#07070D]/80 to-transparent pt-14 pb-4 px-4 sm:px-6 flex flex-col gap-3 z-20"
          >
            {/* Expanding Scrubber Bar */}
            <div
              onClick={handleScrubberClick}
              className="w-full h-1.5 hover:h-2.5 bg-white/20 cursor-pointer relative group/scrub transition-all rounded-full overflow-hidden"
              title="Seek"
            >
              <div
                className="h-full bg-gradient-to-r from-[#8A0814] via-[#E61E32] to-[#FF5500] relative rounded-full"
                style={{ width: `${currentTimePercent}%` }}
              >
                <div className="absolute right-0 top-1/2 -translate-y-1/2 w-2 h-3.5 bg-white shadow-[0_0_8px_#E61E32] rounded-full" />
              </div>
            </div>

            {/* Controls Row: Borderless floating buttons */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 sm:gap-4">
                <button
                  onClick={handleTogglePlay}
                  className="w-8 h-8 text-white/90 hover:text-[#E61E32] hover:scale-110 transition-transform flex items-center justify-center cursor-pointer"
                  title={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current translate-x-0.5" />
                  )}
                </button>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleToggleMute}
                    className="text-white/80 hover:text-white hover:scale-110 transition-transform cursor-pointer p-1"
                    title={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-5 h-5 text-[#E61E32]" />
                    ) : (
                      <Volume2 className="w-5 h-5 text-white" />
                    )}
                  </button>

                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={isMuted ? 0 : volume}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setVolume(val);
                      if (videoRef.current) {
                        videoRef.current.volume = val;
                        videoRef.current.muted = val === 0;
                      }
                      setIsMuted(val === 0);
                    }}
                    className="w-16 sm:w-20 h-1.5 accent-[#E61E32] bg-white/25 rounded-full cursor-pointer outline-none"
                    title="Volume"
                  />
                </div>

                <span className="font-cabinet font-semibold text-xs text-white/90 tracking-wider">
                  {formatSeconds(currentSec)} / {formatSeconds(durationSec)}
                </span>
              </div>

              {/* Quality & Fullscreen (Zero Boxes) */}
              <div className="flex items-center gap-3 relative">
                <div className="relative">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsQualityMenuOpen(!isQualityMenuOpen);
                    }}
                    className="w-8 h-8 text-white/80 hover:text-white hover:scale-110 transition-transform flex items-center justify-center cursor-pointer"
                    title="Quality"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>

                  {isQualityMenuOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute bottom-11 right-0 z-30 w-36 bg-[#0B0B14]/95 border border-white/10 rounded-xl shadow-[0_15px_40px_rgba(0,0,0,0.9)] p-1.5 flex flex-col space-y-1 backdrop-blur-xl"
                    >
                      <div className="px-3 py-1 text-[10px] font-cabinet font-bold uppercase tracking-wider text-white/50 border-b border-white/10 mb-1">
                        Quality
                      </div>
                      {qualityOptions.map((opt) => {
                        const isSelected = activeQuality === opt;
                        return (
                          <button
                            key={opt}
                            onClick={() => {
                              setActiveQuality(opt);
                              setIsQualityMenuOpen(false);
                            }}
                            className={`w-full flex items-center justify-between px-3 py-1.5 text-xs font-sans text-left transition-colors cursor-pointer rounded-lg ${
                              isSelected
                                ? 'bg-[#E61E32] text-white font-bold'
                                : 'text-white/80 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            <span>{opt}</span>
                            {isSelected && <Check className="w-3.5 h-3.5" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  onClick={handleFullscreen}
                  className="w-8 h-8 text-white/80 hover:text-white hover:scale-110 transition-transform flex items-center justify-center cursor-pointer"
                  title="Fullscreen"
                >
                  <Maximize className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
            </div>
          )}
        </div>

        {/* 2. Clean, Grounded Details Section */}
        <div className="p-6 sm:p-8 space-y-4 -mt-3 relative z-20">
          <div>
            <div className="flex flex-wrap items-baseline gap-3">
              <h2 className="anime-title text-4xl sm:text-6xl text-white tracking-wide drop-shadow-xl">
                {series.title}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-2 text-xs sm:text-sm font-cabinet font-medium text-white/70">
              <span className="text-white font-bold tracking-wider">
                {series.episodes || series.episodesOrLength}
              </span>
              <span className="text-white/40">·</span>
              <span className="tracking-wide">Directed by {series.director}</span>
            </div>
          </div>

          {/* Grounded 1-Sentence Story Summary */}
          <div>
            <p className="font-outfit text-sm sm:text-base text-white/85 leading-relaxed">
              {series.synopsis}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SeriesModal;
