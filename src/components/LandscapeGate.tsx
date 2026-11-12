import React, { useState, useEffect } from 'react';

export const LandscapeGate: React.FC = () => {
  const [isPortraitTouch, setIsPortraitTouch] = useState(false);

  useEffect(() => {
    const checkOrientation = () => {
      if (typeof window === 'undefined') return;
      const isTouch =
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0 ||
        (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      const isPortrait = window.innerHeight > window.innerWidth;
      const isSmall = window.innerWidth < 1024 || window.innerHeight < 1024;

      // Gate activates purely when a touch device is held vertically in Portrait orientation
      setIsPortraitTouch(isTouch && isPortrait && isSmall);
    };

    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  useEffect(() => {
    if (!isPortraitTouch) {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    }
  }, [isPortraitTouch]);

  if (!isPortraitTouch) return null;

  return (
    <aside
      role="dialog"
      aria-modal="true"
      aria-label="Device Orientation Requirement"
      className="fixed inset-0 z-[10000] bg-[#050508] flex flex-col items-center justify-center text-center px-8 select-none overflow-hidden"
    >
      {/* Background Radial Glow */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(230,30,50,0.18)_0%,transparent_70%)] pointer-events-none" />

      {/* Atmospheric Smoke / Aura Ring */}
      <div className="relative w-36 h-36 mb-6 flex items-center justify-center">
        <div className="absolute inset-0 rounded-full border border-[#FF1E38]/25 animate-ping opacity-40 duration-1000" />
        <div className="absolute inset-2 rounded-full bg-gradient-to-tr from-[#E61E32]/20 via-[#FF5500]/15 to-transparent blur-xl" />

        {/* Sleek Animated Rotating Phone SVG */}
        <div
          className="relative z-10 w-20 h-20 flex items-center justify-center"
          style={{ animation: 'phone-rotate-flip 3.2s cubic-bezier(0.4, 0, 0.2, 1) infinite' }}
        >
          <svg
            viewBox="0 0 100 100"
            className="w-full h-full drop-shadow-[0_0_25px_rgba(230,30,50,0.8)]"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Phone Outer Body */}
            <rect
              x="25"
              y="12"
              width="50"
              height="76"
              rx="8"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              fill="#0A0A12"
            />
            {/* Screen Inner Viewport */}
            <rect
              x="29"
              y="20"
              width="42"
              height="60"
              rx="3"
              fill="url(#phoneScreenGrad)"
            />
            {/* Speaker / Camera Notch */}
            <rect
              x="42"
              y="15.5"
              width="16"
              height="2.5"
              rx="1.25"
              fill="#FFFFFF"
              opacity="0.8"
            />
            {/* Home / Action Bar Indicator */}
            <rect
              x="42"
              y="74"
              width="16"
              height="2"
              rx="1"
              fill="#FFFFFF"
              opacity="0.5"
            />
            <defs>
              <linearGradient
                id="phoneScreenGrad"
                x1="29"
                y1="20"
                x2="71"
                y2="80"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#E61E32" stopOpacity="0.85" />
                <stop offset="0.5" stopColor="#FF5500" stopOpacity="0.6" />
                <stop offset="1" stopColor="#0B0B14" stopOpacity="0.95" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </div>

      {/* Clean, Simple Typography Block */}
      <div className="relative z-10 max-w-sm space-y-2">
        <h2 className="anime-title text-3xl sm:text-4xl text-white tracking-wide leading-tight">
          TURN YOUR PHONE SIDEWAYS
        </h2>
        <p className="font-outfit text-sm text-[#F5F0E6]/80 leading-relaxed">
          This site is made to be viewed horizontally.
        </p>
      </div>

      <style>{`
        @keyframes phone-rotate-flip {
          0%, 18% {
            transform: rotate(0deg) scale(1);
          }
          48%, 74% {
            transform: rotate(90deg) scale(1.1);
          }
          92%, 100% {
            transform: rotate(0deg) scale(1);
          }
        }
      `}</style>
    </aside>
  );
};

export default LandscapeGate;
