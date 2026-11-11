import React, { useRef, useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

interface SectionDividerProps {
  accentColor?: string;
  direction?: 'ltr' | 'rtl';
}

export const SectionDivider: React.FC<SectionDividerProps> = ({
  accentColor: _accentColor = '#E61E32',
  direction = 'ltr',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const moltenTrailRef = useRef<HTMLDivElement>(null);
  const flareHeadRef = useRef<HTMLDivElement>(null);
  const sparksCanvasRef = useRef<HTMLCanvasElement>(null);
  const headPosRef = useRef(direction === 'ltr' ? 0 : 100);

  const isRTL = direction === 'rtl';

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    // Scroll-driven burning fuse linked to user scroll position & velocity
    const st = ScrollTrigger.create({
      trigger: el,
      start: 'top 92%',
      end: 'top 18%',
      scrub: 0.4,
      onUpdate: (self) => {
        const p = self.progress; // 0 to 1
        const burnPercent = p * 100;
        headPosRef.current = isRTL ? 100 - burnPercent : burnPercent;

        if (moltenTrailRef.current) {
          if (isRTL) {
            moltenTrailRef.current.style.right = '0%';
            moltenTrailRef.current.style.left = 'auto';
            moltenTrailRef.current.style.width = `${burnPercent}%`;
          } else {
            moltenTrailRef.current.style.left = '0%';
            moltenTrailRef.current.style.right = 'auto';
            moltenTrailRef.current.style.width = `${burnPercent}%`;
          }
        }

        if (flareHeadRef.current) {
          const stretch = Math.min(2.8, Math.max(1, 1 + Math.abs(self.getVelocity()) / 1000));
          flareHeadRef.current.style.left = isRTL ? `${100 - burnPercent}%` : `${burnPercent}%`;
          flareHeadRef.current.style.transform = `translate(-50%, -50%) scaleX(${stretch})`;
          flareHeadRef.current.style.opacity = p > 0.01 && p < 0.99 ? '1' : (p >= 0.99 ? '0.7' : '0');
        }
      },
    });

    return () => {
      st.kill();
    };
  }, [direction, isRTL]);

  // Canvas Sparks emitted dynamically from the moving burning head
  useEffect(() => {
    const canvas = sparksCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let width = (canvas.width = canvas.offsetWidth || 1200);
    let height = (canvas.height = canvas.offsetHeight || 44);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.offsetWidth || 1200;
      height = canvas.height = canvas.offsetHeight || 44;
    };
    window.addEventListener('resize', handleResize);

    interface Spark {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      color: string;
      alpha: number;
      decay: number;
    }

    const sparks: Spark[] = [];
    const colors = ['#FFFFFF', '#FFCC00', '#FF5500', '#E61E32'];

    const render = () => {
      if (document.hidden) {
        animId = requestAnimationFrame(render);
        return;
      }
      ctx.clearRect(0, 0, width, height);

      // Spawn burning embers directly from the current flame head position
      const headX = (headPosRef.current / 100) * width;
      if (Math.random() < 0.8) {
        sparks.push({
          x: headX + (Math.random() - 0.5) * 20,
          y: height / 2,
          vx: (Math.random() - 0.5) * 2.4 + (isRTL ? 0.8 : -0.8),
          vy: -(0.9 + Math.random() * 2.6),
          size: 1.2 + Math.random() * 2.4,
          color: colors[Math.floor(Math.random() * colors.length)],
          alpha: 1,
          decay: 0.025 + Math.random() * 0.04,
        });
      }

      ctx.globalCompositeOperation = 'lighter';
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.alpha -= s.decay;

        if (s.alpha <= 0) {
          sparks.splice(i, 1);
          continue;
        }

        ctx.fillStyle = s.color;
        ctx.globalAlpha = Math.max(0, s.alpha);
        ctx.fillRect(s.x, s.y, s.size, s.size);
      }
      ctx.globalCompositeOperation = 'source-over';

      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, [isRTL]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-8 flex items-center justify-center my-0 z-20 pointer-events-none select-none overflow-visible"
    >
      {/* Canvas sparks floating upwards from the burning head */}
      <canvas
        ref={sparksCanvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none z-10 overflow-visible"
      />

      {/* Always Visible Base Seam (h-[3px] w-full bg-white/15) */}
      <div className="relative w-full h-[3px] bg-white/15 overflow-visible">
        {/* Persistent Glowing Molten Ember Trail */}
        <div
          ref={moltenTrailRef}
          className={`absolute top-0 bottom-0 h-full ${
            isRTL
              ? 'bg-gradient-to-l from-[#8A0814] via-[#E61E32] to-[#FF9E00]'
              : 'bg-gradient-to-r from-[#8A0814] via-[#E61E32] to-[#FF9E00]'
          }`}
          style={{
            boxShadow: '0 0 18px #E61E32, 0 0 32px #FF5500',
            width: '0%',
          }}
        />

        {/* White-Hot Burning Flare Head with Velocity Stretch */}
        <div
          ref={flareHeadRef}
          className="absolute top-1/2 w-28 h-[6px] bg-white blur-[1px] pointer-events-none transition-transform duration-75"
          style={{
            boxShadow: '0 0 30px 8px #FF4500, 0 0 15px 4px #FFFFFF',
            left: isRTL ? '100%' : '0%',
            transform: 'translate(-50%, -50%)',
            opacity: 0,
          }}
        />
      </div>
    </div>
  );
};
