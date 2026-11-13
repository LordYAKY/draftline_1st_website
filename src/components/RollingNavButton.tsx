import React from 'react';

interface RollingNavButtonProps {
  label: string;
  onClick: () => void;
  accentColor?: string;
  isBurning?: boolean;
}

export const RollingNavButton: React.FC<RollingNavButtonProps> = React.memo(({
  label,
  onClick,
  accentColor = '#FF1E38',
  isBurning = false,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative px-1.5 sm:px-3 py-1 sm:py-1.5 cursor-pointer select-none outline-none bg-transparent border-none flex items-center justify-center whitespace-nowrap flex-shrink-0"
    >
      {isBurning ? (
        <span className="relative z-10 inline-block py-0.5 whitespace-nowrap select-none">
          {/* Separate Fire Glow Layer (prevents textShadow bleeding through transparent fill) */}
          <span
            aria-hidden="true"
            className="absolute inset-0 py-0.5 font-outfit font-black text-sm sm:text-base tracking-widest uppercase pointer-events-none"
            style={{
              color: 'transparent',
              textShadow:
                '0 -2px 10px rgba(255, 80, 0, 0.85), 0 -6px 22px rgba(230, 30, 50, 0.65)',
            }}
          >
            {label}
          </span>

          {/* Crisp Flame Gradient Foreground */}
          <span
            className="relative block font-outfit font-black text-sm sm:text-base tracking-widest uppercase animate-fire-text"
            style={{
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              color: 'transparent',
              textShadow: 'none',
              backgroundImage:
                'linear-gradient(0deg, #ff1e38 0%, #ff6a00 45%, #ffeeaa 85%, #ffffff 100%)',
            }}
          >
            {label}
          </span>
        </span>
      ) : (
        <span className="relative z-10 inline-block py-0.5 whitespace-nowrap select-none">
          {/* Cached GPU Hover Halo keyed to accentColor (opacity-only transition) */}
          <span
            aria-hidden="true"
            className="absolute inset-0 py-0.5 font-outfit font-black text-sm sm:text-base tracking-widest uppercase pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-200"
            style={{
              color: 'transparent',
              textShadow: `0 0 14px ${accentColor}, 0 0 28px ${accentColor}88`,
            }}
          >
            {label}
          </span>

          {/* Crisp Stationary Label */}
          <span
            className="relative block font-outfit font-black text-sm sm:text-base tracking-widest uppercase text-white/90 group-hover:text-white transition-colors duration-200"
            style={{
              textShadow: '0 2px 10px rgba(0, 0, 0, 0.9)',
            }}
          >
            {label}
          </span>
        </span>
      )}

      {/* Sleek Center-Outward Bottom Laser Line */}
      {isBurning ? (
        <span
          aria-hidden="true"
          className="absolute bottom-0 left-2 right-2 h-[2px] origin-center pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, transparent, #FF6A00, #FF1E38, transparent)',
            boxShadow: '0 0 8px rgba(255, 106, 0, 0.8)',
          }}
        />
      ) : (
        <span
          aria-hidden="true"
          className="absolute bottom-0 left-2 right-2 h-[2px] scale-x-0 group-hover:scale-x-100 transition-transform duration-300 ease-out origin-center pointer-events-none will-change-transform"
          style={{
            background: `linear-gradient(90deg, transparent, ${accentColor}, transparent)`,
            boxShadow: `0 0 8px ${accentColor}`,
          }}
        />
      )}
    </button>
  );
});

export default RollingNavButton;
