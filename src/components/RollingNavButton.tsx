import React from 'react';

interface RollingNavButtonProps {
  label: string;
  onClick: () => void;
  accentColor?: string;
  isBurning?: boolean;
}

export const RollingNavButton: React.FC<RollingNavButtonProps> = ({
  label,
  onClick,
  accentColor = '#FF1E38',
  isBurning = false,
}) => {
  return (
    <button
      onClick={onClick}
      className="group relative px-1.5 sm:px-3 py-1 sm:py-1.5 cursor-pointer select-none outline-none bg-transparent border-none flex items-center justify-center whitespace-nowrap flex-shrink-0"
    >
      {/* Button Text (100% Stationary - Zero Position Shifting) */}
      {isBurning ? (
        <span
          className="relative z-10 block font-outfit font-black text-[10px] sm:text-base max-md:tracking-wider tracking-widest uppercase animate-fire-text select-none py-0.5 whitespace-nowrap"
          style={{
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundImage:
              'linear-gradient(0deg, #ff1e38 0%, #ff6a00 45%, #ffeeaa 85%, #ffffff 100%)',
            textShadow:
              '0 -2px 10px rgba(255,80,0,0.85), 0 -6px 22px rgba(230,30,50,0.6)',
          }}
        >
          {label}
        </span>
      ) : (
        <span
          className="relative z-10 block font-outfit font-black text-[10px] sm:text-base max-md:tracking-wider tracking-widest uppercase text-white/90 group-hover:text-white transition-colors duration-200 select-none py-0.5 whitespace-nowrap"
          style={{
            textShadow: '0 2px 10px rgba(0,0,0,0.9)',
          }}
        >
          {label}
        </span>
      )}

      {/* Sleek Center-Outward Bottom Laser Line */}
      {isBurning ? (
        <span
          className="absolute bottom-0 left-2 right-2 h-[2px] origin-center pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, transparent, #FF6A00, #FF1E38, transparent)',
            boxShadow: '0 0 8px rgba(255,106,0,0.8)',
          }}
        />
      ) : (
        <span
          className="absolute bottom-0 left-2 right-2 h-[2px] scale-x-0 group-hover:scale-x-100 transition-transform duration-300 ease-out origin-center pointer-events-none"
          style={{
            background: `linear-gradient(90deg, transparent, ${accentColor}, transparent)`,
            boxShadow: `0 0 8px ${accentColor}`,
          }}
        />
      )}
    </button>
  );
};

export default RollingNavButton;
