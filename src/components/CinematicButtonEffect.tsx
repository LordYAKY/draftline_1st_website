import React from 'react';

interface CinematicButtonEffectProps {
  variant: number; // 0 to 5
  isHovered: boolean;
  title: string;
  color: string;
}

export const CinematicButtonEffect: React.FC<CinematicButtonEffectProps> = ({
  variant,
  isHovered,
  title,
}) => {
  // =========================================================================
  // VARIANT 0: CRIMSON ECLIPSE - Heat-Shimmer Warping Letters
  // =========================================================================
  if (variant === 0) {
    return (
      <div className="relative w-fit overflow-visible pr-6">
        {/* Hidden SVG Filter for Heat-Haze Shimmer */}
        <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
          <defs>
            <filter id="crimson-heat-filter" x="-20%" y="-20%" width="140%" height="140%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.012 0.04"
                numOctaves="2"
                result="noise"
              >
                <animate
                  attributeName="baseFrequency"
                  dur="4s"
                  values="0.012 0.04; 0.02 0.07; 0.012 0.04"
                  repeatCount="indefinite"
                />
              </feTurbulence>
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale={isHovered ? 8 : 2}
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        </svg>

        {/* Free-Standing Typography with Heat Filter & Letter-Contoured Glow */}
        <span
          className="font-shoulders text-4xl sm:text-6xl font-extrabold tracking-wide uppercase inline-block text-white select-none transition-transform duration-300 group-hover:translate-x-3"
          style={{
            filter: isHovered
              ? 'url(#crimson-heat-filter) drop-shadow(0 0 20px #FF1E38) drop-shadow(0 0 45px #FF6B00)'
              : 'url(#crimson-heat-filter) drop-shadow(0 2px 6px rgba(0,0,0,0.9))',
          }}
        >
          {title}
        </span>
      </div>
    );
  }

  // =========================================================================
  // VARIANT 1: VALKYRIE 09 - Horizontal Blade Rift Slicing Letters in Half
  // =========================================================================
  if (variant === 1) {
    return (
      <div className="relative w-fit overflow-visible pr-6 group/valk">
        {/* Top Half of Letters (Sheared Left on Hover) */}
        <div
          className="transition-transform duration-300 ease-out will-change-transform select-none"
          style={{
            clipPath: 'polygon(0 0, 100% 0, 100% 49%, 0 53%)',
            transform: isHovered ? 'translateX(-8px)' : 'none',
          }}
        >
          <span
            className="font-shoulders text-4xl sm:text-6xl font-extrabold tracking-wide uppercase inline-block text-white"
            style={{
              filter: isHovered
                ? 'drop-shadow(0 0 20px #00C8FF) drop-shadow(0 0 38px #00C8FF)'
                : 'drop-shadow(0 2px 6px rgba(0,0,0,0.9))',
            }}
          >
            {title}
          </span>
        </div>

        {/* Bottom Half of Letters (Sheared Right on Hover) */}
        <div
          className="absolute inset-0 transition-transform duration-300 ease-out will-change-transform select-none"
          style={{
            clipPath: 'polygon(0 53%, 100% 49%, 100% 100%, 0 100%)',
            transform: isHovered ? 'translateX(8px)' : 'none',
          }}
        >
          <span
            className="font-shoulders text-4xl sm:text-6xl font-extrabold tracking-wide uppercase inline-block text-white"
            style={{
              filter: isHovered
                ? 'drop-shadow(0 0 20px #00C8FF) drop-shadow(0 0 38px #00C8FF)'
                : 'drop-shadow(0 2px 6px rgba(0,0,0,0.9))',
            }}
          >
            {title}
          </span>
        </div>

        {/* Horizontal Cyan Slash Line: Spans ONLY the width of the letters (w-full inside w-fit) */}
        <div
          className="absolute top-1/2 left-0 right-0 h-[2.5px] -translate-y-1/2 pointer-events-none transition-all duration-300"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, #00E5FF 20%, #FFFFFF 50%, #00E5FF 80%, transparent 100%)',
            opacity: isHovered ? 1 : 0.4,
            filter: 'drop-shadow(0 0 8px #00E5FF) drop-shadow(0 0 18px #00E5FF)',
            transform: `translateY(-50%) scaleY(${isHovered ? 1.5 : 1})`,
          }}
        />
      </div>
    );
  }

  // =========================================================================
  // VARIANT 2: GHOST RUNNER - Phantom Afterimage Letter Echoes
  // =========================================================================
  if (variant === 2) {
    return (
      <div className="relative w-fit overflow-visible pr-6">
        {/* Phantom Duplicate 1: Drifts Up & Left */}
        <span
          className="absolute inset-0 font-shoulders text-4xl sm:text-6xl font-extrabold tracking-wide uppercase inline-block pointer-events-none transition-all duration-500 select-none"
          style={{
            color: '#00F59B',
            opacity: isHovered ? 0.45 : 0.18,
            filter: 'blur(2px) drop-shadow(0 0 10px #00F59B)',
            transform: isHovered ? 'translate(-8px, -6px)' : 'translate(-2px, -2px)',
          }}
        >
          {title}
        </span>

        {/* Phantom Duplicate 2: Drifts Down & Right */}
        <span
          className="absolute inset-0 font-shoulders text-4xl sm:text-6xl font-extrabold tracking-wide uppercase inline-block pointer-events-none transition-all duration-700 select-none"
          style={{
            color: '#00F59B',
            opacity: isHovered ? 0.35 : 0.12,
            filter: 'blur(3.5px) drop-shadow(0 0 14px #00F59B)',
            transform: isHovered ? 'translate(9px, 5px)' : 'translate(3px, 2px)',
          }}
        >
          {title}
        </span>

        {/* Main Solid White Title */}
        <span
          className="relative z-10 font-shoulders text-4xl sm:text-6xl font-extrabold tracking-wide uppercase inline-block text-white select-none transition-transform duration-300 group-hover:translate-x-3"
          style={{
            filter: isHovered
              ? 'drop-shadow(0 0 20px #00F59B) drop-shadow(0 0 45px #00F59B)'
              : 'drop-shadow(0 2px 6px rgba(0,0,0,0.9))',
          }}
        >
          {title}
        </span>
      </div>
    );
  }

  // =========================================================================
  // VARIANT 3: VOID DRIFTER - Gravitational Lens Letter Warp
  // =========================================================================
  if (variant === 3) {
    return (
      <div className="relative w-fit overflow-visible pr-6">
        {/* Gravitationally Warped Typography */}
        <span
          className="font-shoulders text-4xl sm:text-6xl font-extrabold uppercase inline-block transition-all duration-400 text-white select-none will-change-transform group-hover:translate-x-3"
          style={{
            letterSpacing: isHovered ? '0.14em' : '0.04em',
            transform: isHovered ? 'skewX(-6deg) scale(1.02)' : 'skewX(-2deg)',
            filter: isHovered
              ? 'drop-shadow(-4px 0 14px rgba(236, 72, 153, 0.95)) drop-shadow(4px 0 14px rgba(168, 85, 247, 0.95)) drop-shadow(0 0 30px #A855F7)'
              : 'drop-shadow(0 2px 6px rgba(0,0,0,0.9))',
          }}
        >
          {title}
        </span>
      </div>
    );
  }

  // =========================================================================
  // VARIANT 4: ASHEN CROWN - Liquid Molten Gold Typography (ZERO Solid Box)
  // =========================================================================
  if (variant === 4) {
    return (
      <div className="relative w-fit overflow-visible pr-6">
        <span
          className="font-shoulders text-4xl sm:text-6xl font-extrabold tracking-wide uppercase inline-block select-none transition-transform duration-500 group-hover:translate-x-3"
          style={{
            backgroundImage:
              'linear-gradient(110deg, #b8860b 0%, #fff6a9 25%, #ff9900 50%, #fff6a9 75%, #b8860b 100%)',
            backgroundSize: '200% auto',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            color: 'transparent',
            filter: isHovered
              ? 'drop-shadow(0 0 22px rgba(255, 170, 0, 0.85))'
              : 'drop-shadow(0 0 8px rgba(255, 150, 0, 0.35))',
            animation: isHovered ? 'molten-gold-shimmer 2.5s linear infinite' : 'none',
          }}
        >
          {title}
        </span>

        <style>{`
          @keyframes molten-gold-shimmer {
            0% { background-position: 0% 50%; }
            100% { background-position: 200% 50%; }
          }
        `}</style>
      </div>
    );
  }

  // =========================================================================
  // VARIANT 5: SOLARIS BLADE - Mirror-Sheen Free-Standing Typography (ZERO Box, ZERO Cutoff)
  // =========================================================================
  return (
    <div className="relative w-fit overflow-visible pr-6">
      {/* Main Sharp Typography with Cyan Anime Highlight */}
      <span
        className="font-shoulders text-4xl sm:text-6xl font-extrabold tracking-wide uppercase inline-block text-white select-none transition-transform duration-300 group-hover:translate-x-3"
        style={{
          filter: isHovered
            ? 'drop-shadow(0 0 20px #38BDF8) drop-shadow(0 0 45px #38BDF8)'
            : 'drop-shadow(0 2px 6px rgba(0,0,0,0.9))',
        }}
      >
        {title}
      </span>
    </div>
  );
};
