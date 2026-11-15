import React from 'react';

interface CinematicButtonEffectProps {
  variant: number;
  isHovered: boolean;
  title: string;
  color: string;
}

const KEYFRAMES_CSS = `
  @keyframes molten-gold-shimmer {
    0% { background-position: 0% 50%; }
    100% { background-position: 200% 50%; }
  }
  @keyframes solaris-mirror-sweep {
    0% { background-position: -120% 50%; }
    100% { background-position: 220% 50%; }
  }
`;

const BASE_TEXT_CLASS =
  'font-shoulders text-4xl sm:text-6xl font-extrabold tracking-wide uppercase inline-block select-none';

export const CinematicButtonEffect: React.FC<CinematicButtonEffectProps> = React.memo(({
  variant,
  isHovered,
  title,
}) => {

  if (variant === 0) {
    return (
      <div className="relative w-fit overflow-visible pr-6">
        <div
          className="relative transition-transform duration-300 ease-out will-change-transform"
          style={{
            transform: isHovered ? 'translate3d(12px, 0, 0)' : 'translate3d(0, 0, 0)',
          }}
        >

          <span
            aria-hidden="true"
            className={`${BASE_TEXT_CLASS} absolute inset-0 pointer-events-none transition-opacity duration-300`}
            style={{
              color: 'transparent',
              textShadow: '0 0 20px #FF1E38, 0 0 44px #FF6B00',
              opacity: isHovered ? 1 : 0,
            }}
          >
            {title}
          </span>

          <span
            className={`${BASE_TEXT_CLASS} relative text-white`}
            style={{ textShadow: '0 2px 6px rgba(0, 0, 0, 0.9)' }}
          >
            {title}
          </span>
        </div>
      </div>
    );
  }

  if (variant === 1) {
    return (
      <div className="relative w-fit overflow-visible pr-6">

        <div
          className="relative transition-transform duration-300 ease-out will-change-transform"
          style={{
            clipPath: 'polygon(0 0, 100% 0, 100% 48%, 0 54%)',
            transform: isHovered ? 'translate3d(-8px, -1px, 0)' : 'translate3d(0, 0, 0)',
          }}
        >
          <span
            aria-hidden="true"
            className={`${BASE_TEXT_CLASS} absolute inset-0 pointer-events-none transition-opacity duration-300`}
            style={{
              color: 'transparent',
              textShadow: '0 0 20px #00C8FF, 0 0 38px #00C8FF',
              opacity: isHovered ? 1 : 0,
            }}
          >
            {title}
          </span>
          <span
            className={`${BASE_TEXT_CLASS} relative text-white`}
            style={{ textShadow: '0 2px 6px rgba(0, 0, 0, 0.9)' }}
          >
            {title}
          </span>
        </div>

        <div
          aria-hidden="true"
          className="absolute inset-0 pr-6 pointer-events-none transition-transform duration-300 ease-out will-change-transform"
          style={{
            clipPath: 'polygon(0 54%, 100% 48%, 100% 100%, 0 100%)',
            transform: isHovered ? 'translate3d(8px, 1px, 0)' : 'translate3d(0, 0, 0)',
          }}
        >
          <span
            className={`${BASE_TEXT_CLASS} absolute inset-0 transition-opacity duration-300`}
            style={{
              color: 'transparent',
              textShadow: '0 0 20px #00C8FF, 0 0 38px #00C8FF',
              opacity: isHovered ? 1 : 0,
            }}
          >
            {title}
          </span>
          <span
            className={`${BASE_TEXT_CLASS} relative text-white`}
            style={{ textShadow: '0 2px 6px rgba(0, 0, 0, 0.9)' }}
          >
            {title}
          </span>
        </div>

        <div
          aria-hidden="true"
          className="absolute top-1/2 left-0 right-6 h-[2.5px] pointer-events-none transition-[transform,opacity] duration-300 ease-out will-change-transform"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, #00E5FF 20%, #FFFFFF 50%, #00E5FF 80%, transparent 100%)',
            boxShadow: '0 0 12px #00E5FF, 0 0 24px #00E5FF',
            opacity: isHovered ? 1 : 0.35,
            transform: `translate3d(0, -50%, 0) rotate(-1.2deg) scaleX(${isHovered ? 1.04 : 0.92}) scaleY(${isHovered ? 1.4 : 1})`,
          }}
        />
      </div>
    );
  }

  if (variant === 2) {
    return (
      <div className="relative w-fit overflow-visible pr-6">

        <span
          aria-hidden="true"
          className={`${BASE_TEXT_CLASS} absolute inset-0 pointer-events-none transition-[transform,opacity] duration-500 ease-out will-change-transform`}
          style={{
            color: '#00F59B',
            textShadow: '0 0 14px rgba(0, 245, 155, 0.75)',
            opacity: isHovered ? 0.45 : 0.16,
            transform: isHovered ? 'translate3d(-8px, -6px, 0)' : 'translate3d(-2px, -2px, 0)',
          }}
        >
          {title}
        </span>

        <span
          aria-hidden="true"
          className={`${BASE_TEXT_CLASS} absolute inset-0 pointer-events-none transition-[transform,opacity] duration-700 ease-out will-change-transform`}
          style={{
            color: '#00F59B',
            textShadow: '0 0 18px rgba(0, 245, 155, 0.65)',
            opacity: isHovered ? 0.32 : 0.1,
            transform: isHovered ? 'translate3d(10px, 5px, 0)' : 'translate3d(3px, 2px, 0)',
          }}
        >
          {title}
        </span>

        <div
          className="relative z-10 transition-transform duration-300 ease-out will-change-transform"
          style={{
            transform: isHovered ? 'translate3d(12px, 0, 0)' : 'translate3d(0, 0, 0)',
          }}
        >
          <span
            aria-hidden="true"
            className={`${BASE_TEXT_CLASS} absolute inset-0 pointer-events-none transition-opacity duration-300`}
            style={{
              color: 'transparent',
              textShadow: '0 0 20px #00F59B, 0 0 44px #00F59B',
              opacity: isHovered ? 1 : 0,
            }}
          >
            {title}
          </span>
          <span
            className={`${BASE_TEXT_CLASS} relative text-white`}
            style={{ textShadow: '0 2px 6px rgba(0, 0, 0, 0.9)' }}
          >
            {title}
          </span>
        </div>
      </div>
    );
  }

  if (variant === 3) {
    return (
      <div className="relative w-fit overflow-visible pr-6">
        <div
          className="relative transition-transform duration-300 ease-out will-change-transform"
          style={{
            transform: isHovered
              ? 'translate3d(12px, 0, 0) skewX(-6deg) scale3d(1.04, 1, 1)'
              : 'translate3d(0, 0, 0) skewX(-2deg) scale3d(1, 1, 1)',
          }}
        >

          <span
            aria-hidden="true"
            className={`${BASE_TEXT_CLASS} absolute inset-0 pointer-events-none transition-[transform,opacity] duration-300 ease-out will-change-transform`}
            style={{
              color: '#EC4899',
              textShadow: '0 0 18px rgba(236, 72, 153, 0.9)',
              opacity: isHovered ? 0.75 : 0,
              transform: isHovered ? 'translate3d(-4px, -1px, 0)' : 'translate3d(0, 0, 0)',
            }}
          >
            {title}
          </span>

          <span
            aria-hidden="true"
            className={`${BASE_TEXT_CLASS} absolute inset-0 pointer-events-none transition-[transform,opacity] duration-300 ease-out will-change-transform`}
            style={{
              color: '#A855F7',
              textShadow: '0 0 24px rgba(168, 85, 247, 0.95)',
              opacity: isHovered ? 0.75 : 0,
              transform: isHovered ? 'translate3d(4px, 1px, 0)' : 'translate3d(0, 0, 0)',
            }}
          >
            {title}
          </span>

          <span
            className={`${BASE_TEXT_CLASS} relative text-white`}
            style={{ textShadow: '0 2px 6px rgba(0, 0, 0, 0.9)' }}
          >
            {title}
          </span>
        </div>
      </div>
    );
  }

  if (variant === 4) {
    return (
      <div className="relative w-fit overflow-visible pr-6">
        <style>{KEYFRAMES_CSS}</style>
        <div
          className="relative transition-transform duration-500 ease-out will-change-transform"
          style={{
            transform: isHovered ? 'translate3d(12px, 0, 0)' : 'translate3d(0, 0, 0)',
          }}
        >

          <span
            aria-hidden="true"
            className={`${BASE_TEXT_CLASS} absolute inset-0 pointer-events-none transition-opacity duration-300`}
            style={{
              color: 'transparent',
              textShadow: '0 0 22px rgba(255, 170, 0, 0.85), 0 0 42px rgba(255, 120, 0, 0.5)',
              opacity: isHovered ? 1 : 0.35,
            }}
          >
            {title}
          </span>

          <span
            className={`${BASE_TEXT_CLASS} relative`}
            style={{
              backgroundImage:
                'linear-gradient(110deg, #b8860b 0%, #fff6a9 25%, #ff9900 50%, #fff6a9 75%, #b8860b 100%)',
              backgroundSize: '200% auto',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              color: 'transparent',
              animation: isHovered ? 'molten-gold-shimmer 2.5s linear infinite' : 'none',
            }}
          >
            {title}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-fit overflow-visible pr-6">
      <style>{KEYFRAMES_CSS}</style>
      <div
        className="relative transition-transform duration-300 ease-out will-change-transform"
        style={{
          transform: isHovered ? 'translate3d(12px, 0, 0)' : 'translate3d(0, 0, 0)',
        }}
      >

        <span
          aria-hidden="true"
          className={`${BASE_TEXT_CLASS} absolute inset-0 pointer-events-none transition-opacity duration-300`}
          style={{
            color: 'transparent',
            textShadow: '0 0 20px #38BDF8, 0 0 44px #38BDF8',
            opacity: isHovered ? 1 : 0,
          }}
        >
          {title}
        </span>

        <span
          className={`${BASE_TEXT_CLASS} relative text-white`}
          style={{ textShadow: '0 2px 6px rgba(0, 0, 0, 0.9)' }}
        >
          {title}
        </span>

        <span
          aria-hidden="true"
          className={`${BASE_TEXT_CLASS} absolute inset-0 pointer-events-none transition-opacity duration-300`}
          style={{
            backgroundImage:
              'linear-gradient(105deg, transparent 35%, rgba(186, 230, 253, 0.95) 48%, #FFFFFF 50%, rgba(56, 189, 248, 0.9) 52%, transparent 65%)',
            backgroundSize: '220% auto',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            color: 'transparent',
            opacity: isHovered ? 1 : 0,
            animation: isHovered ? 'solaris-mirror-sweep 1.4s cubic-bezier(0.22, 1, 0.36, 1) infinite' : 'none',
          }}
        >
          {title}
        </span>
      </div>
    </div>
  );
});

export default CinematicButtonEffect;
