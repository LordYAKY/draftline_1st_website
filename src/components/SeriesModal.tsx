import React, { useEffect, useRef, useState, useCallback } from 'react';
import gsap from 'gsap';
import { PopupWebGLBackdrop } from './PopupWebGLBackdrop';
import { CustomVideoPlayer } from './CustomVideoPlayer';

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
  const [revealVal, setRevealVal] = useState(0);
  const [isClosing, setIsClosing] = useState(false);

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
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, handleClose]);

  if (!isOpen || !series) return null;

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
      className="fixed inset-0 z-[300] flex items-center justify-center p-3 sm:p-6 select-none"
    >
      {/* Live Volumetric WebGL Corona (100% Seamless Cartesian Advection) */}
      <PopupWebGLBackdrop accentColor={series.color || '#E61E32'} reveal={revealVal} onClose={handleClose} />

      {/* 100% Flat & Rock-Steady Series Video Window (Zero 3D Tilt!) */}
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 series-modal-container max-lg:flex max-lg:flex-row max-lg:items-stretch max-lg:gap-3 max-lg:w-[88vw] max-lg:max-w-[740px] max-lg:bg-transparent max-lg:border-none max-lg:shadow-none max-lg:p-0 w-[94vw] lg:max-w-3xl max-h-[85vh] lg:bg-[#07070D] lg:border lg:border-white/10 lg:shadow-[0_25px_90px_rgba(0,0,0,0.95)] lg:rounded-2xl lg:flex lg:flex-col lg:overflow-y-auto group will-change-transform scrollbar-thin scrollbar-thumb-white/20"
      >
        {/* Left Panel on Phone (Details) / Bottom on Desktop */}
        <div className="series-modal-details order-1 lg:order-2 max-lg:w-[35%] max-lg:bg-[#08080c]/95 max-lg:backdrop-blur-none max-lg:border max-lg:border-white/10 max-lg:rounded-xl max-lg:p-4 max-lg:flex max-lg:flex-col max-lg:justify-start max-lg:items-start max-lg:overflow-hidden lg:w-full lg:p-6 lg:sm:p-8 lg:space-y-4 lg:-mt-3 lg:relative lg:z-20">
          <div className="w-full flex-shrink-0">
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 className="series-modal-title anime-title text-lg sm:text-2xl lg:text-6xl text-white tracking-wide drop-shadow-xl leading-tight font-bold">
                {series.title}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-1 lg:mt-2 text-[10px] sm:text-xs lg:text-sm font-cabinet font-medium text-white/70">
              <span className="text-white font-bold tracking-wider">
                {series.episodes || series.episodesOrLength}
              </span>
              <span className="text-white/40">·</span>
              <span className="tracking-wide">Directed by {series.director}</span>
            </div>
          </div>

          {/* Subtle divider on phone */}
          <div className="w-full h-px bg-white/10 my-2 max-lg:block hidden flex-shrink-0" />

          {/* Grounded Story Summary - Full & Scrollable */}
          <div
            data-lenis-prevent="true"
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            className="flex-1 w-full max-lg:overflow-y-auto max-lg:pr-1.5 max-lg:mt-0.5 max-lg:touch-pan-y scrollbar-thin scrollbar-thumb-white/20 mt-2 lg:mt-0"
          >
            <p className="font-outfit text-xs sm:text-sm lg:text-base text-white/85 leading-relaxed">
              {series.synopsis}
            </p>
          </div>
        </div>

        {/* Right Panel on Phone (Video Player) / Top on Desktop */}
        <div className="order-2 lg:order-1 max-lg:w-[65%] max-lg:bg-[#08080c]/95 max-lg:border max-lg:border-white/10 max-lg:rounded-xl max-lg:overflow-visible relative lg:w-full flex items-center justify-center">
          <CustomVideoPlayer
            youtubeUrl={series.trailerYoutubeUrl}
            fallbackVideoUrl={trailerUrl}
            posterUrl={posterUrl}
            title={series.title}
            accentColor={series.color || '#E61E32'}
            onClose={handleClose}
          />
        </div>
      </div>
    </div>
  );
};

export default SeriesModal;
