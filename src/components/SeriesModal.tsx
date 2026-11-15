import React, { useEffect, useRef, useCallback } from 'react';
import gsap from 'gsap';
import { PopupWebGLBackdrop, setSharedBackdropReveal } from './PopupWebGLBackdrop';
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
  onOpenContact?: () => void;
}

const SERIES_TRAILER_VIDEOS: Record<string, string> = {
  'crimson-eclipse': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
  'valkyrie-nine': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
  'ghost-runner': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
  'void-drifter': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
  'ashen-crown': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
  'solaris-blade': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyBlazes.mp4',
};

const MemoCustomVideoPlayer = React.memo(CustomVideoPlayer);

const SeriesModalContent: React.FC<{
  series: SeriesDetail;
  onClose: () => void;
  onOpenContact?: () => void;
}> = React.memo(({ series, onClose }) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const revealObjRef = useRef({ val: 0 });
  const isClosingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Graceful Animated Exit Choreography (Zero React re-renders during tween)
  const handleClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;

    gsap.killTweensOf(revealObjRef.current);
    if (modalRef.current) {
      gsap.killTweensOf(modalRef.current);
      modalRef.current.style.willChange = 'opacity';
      gsap.to(modalRef.current, {
        opacity: 0,
        duration: 0.2,
        ease: 'power2.in',
      });
    }

    gsap.to(revealObjRef.current, {
      val: 0,
      duration: 0.28,
      delay: 0.12,
      ease: 'power3.inOut',
      onUpdate: () => setSharedBackdropReveal(revealObjRef.current.val),
      onComplete: () => {
        isClosingRef.current = false;
        onCloseRef.current();
      },
    });
  }, []);

  // Run the GSAP open animation useEffect strictly ONCE on mount ([]) - NEVER include onClose, series, or profile!
  useEffect(() => {
    isClosingRef.current = false;
    revealObjRef.current.val = 0;
    setSharedBackdropReveal(0);

    gsap.to(revealObjRef.current, {
      val: 1,
      duration: 0.34,
      ease: 'power3.out',
      onUpdate: () => setSharedBackdropReveal(revealObjRef.current.val),
    });

    const modalEl = modalRef.current;
    if (modalEl) {
      const isMobile =
        typeof window !== 'undefined' &&
        (window.innerWidth < 1024 || 'ontouchstart' in window);

      if (isMobile) {
        modalEl.style.transform = 'none';
        modalEl.style.willChange = 'opacity';
        gsap.fromTo(
          modalEl,
          { opacity: 0 },
          {
            opacity: 1,
            duration: 0.32,
            delay: 0.16,
            ease: 'power2.out',
            clearProps: 'transform,willChange',
            onComplete: () => {
              if (modalRef.current) {
                modalRef.current.style.willChange = 'auto';
                modalRef.current.style.transform = 'none';
              }
            },
          }
        );
      } else {
        modalEl.style.willChange = 'transform, opacity';
        gsap.fromTo(
          modalEl,
          { opacity: 0, scale: 0.94, y: 14 },
          {
            opacity: 1,
            scale: 1.0,
            y: 0,
            duration: 0.36,
            delay: 0.2,
            ease: 'power3.out',
            clearProps: 'transform',
            onComplete: () => {
              if (modalRef.current) {
                modalRef.current.style.willChange = 'auto';
              }
            },
          }
        );
      }
    }

    const revealTarget = revealObjRef.current;
    return () => {
      gsap.killTweensOf(revealTarget);
      if (modalEl) gsap.killTweensOf(modalEl);
    };
  }, []); // Strictly ONCE on mount!

  // Escape key handler & unified scroll freeze (Lenis + iOS Safari modal-lock)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };

    window.addEventListener('keydown', handleKeyDown);
    document.documentElement.classList.add('modal-lock');
    document.body.classList.add('modal-lock');
    document.body.style.overflow = 'hidden';
    (window as any).__lenis?.stop();

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.documentElement.classList.remove('modal-lock');
      document.body.classList.remove('modal-lock');
      document.body.style.overflow = '';
      (window as any).__lenis?.start();
    };
  }, [handleClose]);

  const accent = series.color || '#E61E32';
  const trailerUrl =
    series.trailerFallbackVideoUrl ||
    SERIES_TRAILER_VIDEOS[series.id] ||
    SERIES_TRAILER_VIDEOS['crimson-eclipse'];
  const posterUrl = series.previewImage || '';

  return (
    <div
      data-lenis-prevent="true"
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
      className="fixed inset-0 z-[300] flex items-center justify-center p-3 sm:p-6 select-none"
    >
      {/* Live Volumetric WebGL Corona & Swirling FBM Smoke Aura Backdrop */}
      <PopupWebGLBackdrop accentColor={accent} reveal={0} onClose={handleClose} />

      {/* Flat & Rock-Steady Series Video Window */}
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          boxShadow: `0 25px 90px rgba(0,0,0,0.95), 0 0 60px -18px ${accent}40`,
        }}
        className="relative z-10 series-modal-container flex flex-row items-stretch gap-3 w-[92vw] max-w-[1080px] bg-transparent border-none !shadow-none p-0 max-h-[86vh] min-[1500px]:flex-col min-[1500px]:w-[94vw] min-[1500px]:max-w-3xl min-[1500px]:bg-[#07070D] min-[1500px]:border min-[1500px]:border-white/10 min-[1500px]:rounded-2xl min-[1500px]:overflow-y-auto group scrollbar-thin scrollbar-thumb-white/20"
      >
        {/* Left Panel (Details) - Solid dark obsidian bg-[#08080e], zero backdrop-blur */}
        <div className="series-modal-details order-1 min-[1500px]:order-2 w-[38%] bg-[#08080e] border border-white/10 rounded-xl p-4 sm:p-5 flex flex-col justify-start items-start overflow-hidden min-[1500px]:w-full min-[1500px]:bg-transparent min-[1500px]:border-none min-[1500px]:rounded-none min-[1500px]:p-6 min-[1500px]:sm:p-8 min-[1500px]:space-y-4 min-[1500px]:-mt-3 min-[1500px]:relative min-[1500px]:z-20">
          <div className="w-full flex-shrink-0">
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 className="series-modal-title anime-title text-lg sm:text-2xl min-[1500px]:text-6xl text-white tracking-wide drop-shadow-xl leading-tight font-bold">
                {series.title}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-1 lg:mt-2 text-[10px] sm:text-xs lg:text-sm font-cabinet font-medium text-white/70">
              {series.category && (
                <>
                  <span className="font-bold uppercase tracking-wider" style={{ color: accent }}>
                    {series.category}
                  </span>
                  <span className="text-white/40">·</span>
                </>
              )}
              <span className="text-white font-bold tracking-wider">
                {series.episodes || series.episodesOrLength}
              </span>
              <span className="text-white/40">·</span>
              <span className="tracking-wide">Directed by {series.director}</span>
            </div>
          </div>

          {/* Subtle divider on 2-column split */}
          <div className="w-full h-px bg-white/10 my-2 block min-[1500px]:hidden flex-shrink-0" />

          {/* Grounded Story Summary - Full & Scrollable */}
          <div
            data-lenis-prevent="true"
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            className="flex-1 w-full overflow-y-auto pr-1.5 mt-0.5 touch-pan-y scrollbar-thin scrollbar-thumb-white/20 min-[1500px]:overflow-visible min-[1500px]:mt-0"
          >
            <p className="font-outfit text-xs sm:text-sm lg:text-base text-white/85 leading-relaxed">
              {series.synopsis}
            </p>
          </div>
        </div>

        {/* Right Panel (Video Player) - Solid dark obsidian bg-[#08080e], zero backdrop-blur */}
        <div className="series-modal-video-panel order-2 min-[1500px]:order-1 w-[62%] bg-[#08080e] border border-white/10 rounded-xl overflow-visible relative flex items-center justify-center min-[1500px]:w-full min-[1500px]:bg-transparent min-[1500px]:border-none min-[1500px]:rounded-none">
          <MemoCustomVideoPlayer
            key={series.id}
            youtubeUrl={series.trailerYoutubeUrl}
            fallbackVideoUrl={trailerUrl}
            posterUrl={posterUrl}
            title={series.title}
            accentColor={accent}
            onClose={handleClose}
          />
        </div>
      </div>
    </div>
  );
});

export const SeriesModal: React.FC<SeriesModalProps> = React.memo(({
  series,
  isOpen,
  onClose,
  onOpenContact,
}) => {
  if (!isOpen || !series) return null;
  return <SeriesModalContent series={series} onClose={onClose} onOpenContact={onOpenContact} />;
});

export default SeriesModal;
