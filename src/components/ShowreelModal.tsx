import React, { useEffect, useRef, useCallback, useMemo } from 'react';
import gsap from 'gsap';
import { PopupWebGLBackdrop, setSharedBackdropReveal } from './PopupWebGLBackdrop';
import { CustomVideoPlayer, extractYouTubeId } from './CustomVideoPlayer';
import { useSiteData } from '../context/SiteDataContext';

declare const __PUBLIC_SHOWREEL_IMAGES__: string[];

interface ShowreelModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DEFAULT_SHOWREEL_FALLBACK =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4';

const MemoCustomVideoPlayer = React.memo(CustomVideoPlayer);

export const ShowreelModal: React.FC<ShowreelModalProps> = React.memo(({ isOpen, onClose }) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const revealObjRef = useRef({ val: 0 });
  const isClosingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const { data, themeColors } = useSiteData();
  const accent = themeColors?.primaryAccent || '#E61E32';

  // Compute showreel poster unconditionally at top level (never after conditional returns!)
  const showreelPoster = useMemo(() => {
    const custom = data?.heroSection?.showreelThumbnail;
    if (custom) return custom;
    const safeShowreelImages =
      typeof __PUBLIC_SHOWREEL_IMAGES__ !== 'undefined' && Array.isArray(__PUBLIC_SHOWREEL_IMAGES__)
        ? __PUBLIC_SHOWREEL_IMAGES__
        : [];
    if (safeShowreelImages.length > 0) {
      return safeShowreelImages[0];
    }
    const ytUrl = data?.navbar?.showreelYoutubeUrl;
    const ytId = extractYouTubeId(ytUrl);
    if (ytId) {
      return `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`;
    }
    return '';
  }, [data?.heroSection?.showreelThumbnail, data?.navbar?.showreelYoutubeUrl]);

  // Graceful Animated Exit Choreography (Zero React re-renders during tween)
  const handleClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;

    gsap.killTweensOf(revealObjRef.current);
    if (modalRef.current) {
      gsap.killTweensOf(modalRef.current);
      modalRef.current.style.willChange = 'transform, opacity';
      gsap.to(modalRef.current, {
        opacity: 0,
        scale: 0.94,
        duration: 0.2,
        ease: 'power2.in',
      });
    }

    gsap.to(revealObjRef.current, {
      val: 0,
      duration: 0.28,
      delay: 0.14,
      ease: 'power3.inOut',
      onUpdate: () => setSharedBackdropReveal(revealObjRef.current.val),
      onComplete: () => {
        isClosingRef.current = false;
        onCloseRef.current();
      },
    });
  }, []);

  // Animate In: Background first, Cinema Window second
  useEffect(() => {
    if (!isOpen) return;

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
      modalEl.style.willChange = 'transform, opacity';
      gsap.fromTo(
        modalEl,
        { opacity: 0, scale: 0.92, y: 16 },
        {
          opacity: 1,
          scale: 1.0,
          y: 0,
          duration: 0.36,
          delay: 0.18,
          ease: 'back.out(1.3)',
          onComplete: () => {
            if (modalRef.current) {
              modalRef.current.style.willChange = 'auto';
            }
          },
        }
      );
    }

    const revealTarget = revealObjRef.current;
    return () => {
      gsap.killTweensOf(revealTarget);
      if (modalEl) gsap.killTweensOf(modalEl);
    };
  }, [isOpen]);

  // Escape key handler & unified scroll freeze (Lenis + iOS Safari modal-lock)
  useEffect(() => {
    if (!isOpen) return;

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
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  return (
    <div
      data-lenis-prevent="true"
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
      className="fixed inset-0 z-[300] flex items-center justify-center p-3 sm:p-6 select-none"
    >
      {/* Live Volumetric WebGL Corona */}
      <PopupWebGLBackdrop
        accentColor={accent}
        reveal={0}
        onClose={handleClose}
      />

      {/* Cinema Video Window */}
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          boxShadow: `0 25px 90px rgba(0,0,0,0.95), 0 0 65px -16px ${accent}45`,
        }}
        className="relative z-10 showreel-modal-container max-lg:w-[37vw] max-lg:max-w-[295px] max-lg:h-auto lg:w-full lg:max-w-4xl rounded-xl bg-transparent border border-white/15 overflow-visible"
      >
        <MemoCustomVideoPlayer
          youtubeUrl={data?.navbar?.showreelYoutubeUrl}
          fallbackVideoUrl={data?.navbar?.showreelFallbackVideoUrl || DEFAULT_SHOWREEL_FALLBACK}
          posterUrl={showreelPoster}
          title={data?.navbar?.showreelTitle || 'Showreel'}
          accentColor={accent}
          onClose={handleClose}
        />
      </div>
    </div>
  );
});

export default ShowreelModal;
