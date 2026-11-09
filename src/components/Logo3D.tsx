import React, { useRef, useEffect } from 'react';
import gsap from 'gsap';
import { siteConfig } from '../config/siteConfig';

export const Logo3D: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const charsRef = useRef<(HTMLSpanElement | null)[]>([]);
  const isAnimatingRef = useRef(false);

  const letters = (siteConfig.brand.studioName || 'DRAFTLINE').split('');

  const triggerWave = () => {
    if (isAnimatingRef.current) return;
    isAnimatingRef.current = true;

    // Filter out null refs
    const validChars = charsRef.current.filter(Boolean) as HTMLSpanElement[];

    // GSAP Staggered 3D Wave Flip Across Letters (100% borderless, zero glow boxes)
    gsap.to(validChars, {
      rotationY: '+=360',
      y: -3,
      stagger: 0.045,
      duration: 0.9,
      ease: 'back.out(2)',
      onComplete: () => {
        gsap.to(validChars, {
          y: 0,
          duration: 0.35,
          ease: 'power2.out',
          onComplete: () => {
            isAnimatingRef.current = false;
          },
        });
      },
    });
  };

  // Auto trigger every 7 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      triggerWave();
    }, 7000);

    return () => clearInterval(interval);
  }, []);

  return (
    <div
      ref={containerRef}
      onMouseEnter={triggerWave}
      className="relative select-none cursor-pointer py-1.5 px-1 group flex items-center bg-transparent"
      style={{ perspective: '1000px', background: 'transparent' }}
    >
      {/* 3D Wave Typography: DRAFTLINE with 100% Transparent Background & Pure CSS Text-Shadow */}
      <div
        className="header-logo relative flex items-center font-shoulders font-black text-3xl sm:text-4xl tracking-wider uppercase text-white py-1 bg-transparent whitespace-nowrap select-none"
        style={{ transformStyle: 'preserve-3d', background: 'transparent' }}
      >
        {letters.map((char, i) => (
          <span
            key={i}
            ref={(el) => (charsRef.current[i] = el)}
            className="inline-block transition-colors duration-200 group-hover:text-white select-none"
            style={{
              transformStyle: 'preserve-3d',
              willChange: 'transform',
              background: 'transparent',
              textShadow: '0 2px 14px rgba(230, 30, 50, 0.45)',
            }}
          >
            {char}
          </span>
        ))}
      </div>
    </div>
  );
};

export default Logo3D;
