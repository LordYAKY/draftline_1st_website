import { useState, useEffect, useRef } from 'react';

export function useLockedScreenHeight(): number {
  const [lockedHeight, setLockedHeight] = useState<number>(() => {
    if (typeof window === 'undefined') return 1200;
    return Math.max(window.innerHeight, window.screen?.height || 0) + 280;
  });

  const lastWidthRef = useRef<number>(typeof window !== 'undefined' ? window.innerWidth : 0);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const updateHeight = () => {
      const newWidth = window.innerWidth;
      const isTouch = 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0;
      // On mobile / touch devices, ignore vertical height changes caused by mobile browser address bar
      if (isTouch && Math.abs(newWidth - lastWidthRef.current) < 20) {
        return;
      }
      lastWidthRef.current = newWidth;
      setLockedHeight(Math.max(window.innerHeight, window.screen?.height || 0) + 280);
    };

    window.addEventListener('resize', updateHeight, { passive: true });
    window.addEventListener('orientationchange', updateHeight, { passive: true });
    return () => {
      window.removeEventListener('resize', updateHeight);
      window.removeEventListener('orientationchange', updateHeight);
    };
  }, []);

  return lockedHeight;
}
