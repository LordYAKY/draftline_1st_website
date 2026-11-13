import React, { useEffect, useRef, useCallback } from 'react';
import { useSiteData } from '../context/SiteDataContext';

export const PageMiniScroller: React.FC = () => {
  const { themeColors } = useSiteData();
  const accentColor = themeColors?.primaryAccent || '#E61E32';

  const railRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const rafIdRef = useRef<number | null>(null);

  const THUMB_HEIGHT = 28; // h-7 is 28px
  const RAIL_HEIGHT = 128; // h-32 is 128px
  const MAX_TRAVEL = RAIL_HEIGHT - THUMB_HEIGHT; // 100px

  const updateThumbPosition = useCallback(() => {
    if (!thumbRef.current) return;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const maxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
    const progress = Math.min(Math.max(scrollY / maxScroll, 0), 1);
    const travel = progress * MAX_TRAVEL;
    thumbRef.current.style.transform = `translate3d(0, ${travel}px, 0)`;
  }, [MAX_TRAVEL]);

  // Handle click & drag navigation
  const scrollToPoint = useCallback(
    (clientY: number) => {
      const rail = railRef.current;
      if (!rail) return;
      const rect = rail.getBoundingClientRect();
      const halfThumb = THUMB_HEIGHT / 2;
      const clampedY = Math.min(
        Math.max(clientY - rect.top - halfThumb, 0),
        MAX_TRAVEL
      );
      const progress = clampedY / MAX_TRAVEL;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const targetScrollY = progress * maxScroll;

      // Update thumb directly for instantaneous feedback
      if (thumbRef.current) {
        thumbRef.current.style.transform = `translate3d(0, ${clampedY}px, 0)`;
      }

      // Scroll Lenis or native window
      const lenis = (window as any).__lenis;
      if (lenis && typeof lenis.scrollTo === 'function') {
        lenis.scrollTo(targetScrollY, { immediate: true });
      } else {
        window.scrollTo({ top: targetScrollY, behavior: 'auto' });
      }
    },
    [MAX_TRAVEL]
  );

  // Sync with scroll events & Lenis ticker
  useEffect(() => {
    const onScroll = () => {
      if (isDraggingRef.current) return;
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = requestAnimationFrame(updateThumbPosition);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    updateThumbPosition();

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    };
  }, [updateThumbPosition]);

  return (
    <div
      className="fixed right-3 top-1/2 -translate-y-1/2 z-40 select-none flex flex-col items-center pointer-events-auto"
      title="Scroll Page"
    >
      <div
        ref={railRef}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.preventDefault();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
          isDraggingRef.current = true;
          scrollToPoint(e.clientY);
        }}
        onPointerMove={(e) => {
          if (!isDraggingRef.current) return;
          e.stopPropagation();
          e.preventDefault();
          scrollToPoint(e.clientY);
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          isDraggingRef.current = false;
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {}
        }}
        onPointerCancel={() => {
          isDraggingRef.current = false;
        }}
        className="w-[3px] h-32 bg-white/15 rounded-full relative cursor-pointer hover:w-[5px] transition-all touch-none"
      >
        <div
          ref={thumbRef}
          style={{
            backgroundColor: accentColor,
            boxShadow: `0 0 10px ${accentColor}`,
          }}
          className="w-full h-7 rounded-full absolute top-0 left-0 pointer-events-none will-change-transform"
        />
      </div>
    </div>
  );
};

export default PageMiniScroller;
