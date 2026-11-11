import React, { useRef, useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

interface ShaderDividerProps {
  accentColor?: string;
  secondaryColor?: string;
  direction?: 'ltr' | 'rtl';
  prevSectionId?: string;
  nextSectionId?: string;
}

export const ShaderDivider: React.FC<ShaderDividerProps> = ({
  accentColor = '#E61E32',
  secondaryColor = '#FF5500',
  direction = 'ltr',
  prevSectionId: _prevSectionId,
  nextSectionId: _nextSectionId,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressRef = useRef(0);
  const isVisibleRef = useRef(false);

  const isLTR = direction === 'ltr';

  // ScrollTrigger for Beam Progress (strictly scrubs progress without flip-flop)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const stSlice = ScrollTrigger.create({
      trigger: el,
      start: 'top 85%',
      end: 'top 15%',
      scrub: 0.4,
      onUpdate: (self) => {
        progressRef.current = self.progress;
      },
    });

    return () => {
      stSlice.kill();
    };
  }, []);

  // High-DPI 2D Canvas Incision Beam (100% WebGL Context-Free — Zero Context Lost [x_x] Crashes!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const startTime = performance.now();

    const resize = () => {
      const width = canvas.offsetWidth || 1200;
      const height = canvas.offsetHeight || 80;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const displayW = Math.floor(width * dpr);
      const displayH = Math.floor(height * dpr);

      if (canvas.width !== displayW || canvas.height !== displayH) {
        canvas.width = displayW;
        canvas.height = displayH;
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const render = (now: number) => {
      if (!isVisibleRef.current) {
        animId = 0;
        return;
      }
      animId = requestAnimationFrame(render);

      const w = canvas.width;
      const h = canvas.height;
      if (w <= 0 || h <= 0) return;

      const elapsed = (now - startTime) * 0.001;
      const progress = Math.max(0, Math.min(1, progressRef.current));

      ctx.clearRect(0, 0, w, h);

      // Head position follows scroll progress
      const uHead = isLTR ? progress : 1.0 - progress;
      const headX = uHead * w;
      const midY = h * 0.5;

      const isMobile = window.innerWidth < 768;
      const mobileScale = isMobile ? 0.45 : 1.0;
      const maxSplit = (h * 0.22) * mobileScale;
      const incisionCurve = Math.max(0.15, Math.min(1.0, Math.sin(progress * Math.PI) * 1.35));

      // Active zone around headX
      const beamHalfWidth = w * (isMobile ? 0.35 : 0.28);
      const startX = Math.max(0, headX - beamHalfWidth);
      const endX = Math.min(w, headX + beamHalfWidth);

      if (endX <= startX) return;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      const step = isMobile ? 8 : 5;
      const numPoints = Math.ceil((endX - startX) / step) + 1;

      // Sample points along the incision
      const upperPts: { x: number; y: number }[] = [];
      const lowerPts: { x: number; y: number }[] = [];
      const centerPts: { x: number; y: number; env: number }[] = [];

      for (let i = 0; i < numPoints; i++) {
        const x = Math.min(endX, startX + i * step);
        const distNorm = Math.abs(x - headX) / (beamHalfWidth * 0.65);
        const env = Math.exp(-distNorm * distNorm * 2.8);

        // Continuous hyper-beam jiggle physics
        const jiggle =
          (Math.sin(x * 0.035 - elapsed * 24.0) * 3.2 +
            Math.cos(x * 0.075 + elapsed * 18.0) * 2.2) *
          env *
          mobileScale;

        const split = env * maxSplit * incisionCurve;

        upperPts.push({ x, y: midY - split + jiggle * 0.35 });
        lowerPts.push({ x, y: midY + split + jiggle * 0.35 });
        centerPts.push({ x, y: midY + jiggle, env });
      }

      // 1. Tapered Katana Eye Cut Interior Aura
      if (upperPts.length > 2) {
        ctx.beginPath();
        ctx.moveTo(upperPts[0].x, upperPts[0].y);
        for (let i = 1; i < upperPts.length; i++) {
          ctx.lineTo(upperPts[i].x, upperPts[i].y);
        }
        for (let i = lowerPts.length - 1; i >= 0; i--) {
          ctx.lineTo(lowerPts[i].x, lowerPts[i].y);
        }
        ctx.closePath();

        const auraGrad = ctx.createRadialGradient(
          headX,
          midY,
          0,
          headX,
          midY,
          beamHalfWidth * 0.8
        );
        auraGrad.addColorStop(0, 'rgba(230, 30, 50, 0.28)');
        auraGrad.addColorStop(0.5, 'rgba(255, 85, 0, 0.12)');
        auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = auraGrad;
        ctx.fill();
      }

      // 2. Upper and Lower Glowing Crimson Incision Cut Lines
      const drawCutLine = (pts: { x: number; y: number }[]) => {
        if (pts.length < 2) return;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }

        const lineGrad = ctx.createLinearGradient(startX, 0, endX, 0);
        lineGrad.addColorStop(0, 'rgba(230, 30, 50, 0)');
        lineGrad.addColorStop(0.5, accentColor);
        lineGrad.addColorStop(1, 'rgba(230, 30, 50, 0)');

        ctx.strokeStyle = lineGrad;
        ctx.lineWidth = isMobile ? 1.5 : 2.5;
        ctx.stroke();
      };
      drawCutLine(upperPts);
      drawCutLine(lowerPts);

      // 3. Center White-Hot Plasma Incision Beam
      if (centerPts.length > 2) {
        const drawBeamPass = (
          color: string,
          widthPx: number,
          alpha: number
        ) => {
          ctx.beginPath();
          ctx.moveTo(centerPts[0].x, centerPts[0].y);
          for (let i = 1; i < centerPts.length; i++) {
            ctx.lineTo(centerPts[i].x, centerPts[i].y);
          }
          const beamGrad = ctx.createLinearGradient(startX, 0, endX, 0);
          beamGrad.addColorStop(0, 'rgba(0,0,0,0)');
          beamGrad.addColorStop(0.2, color);
          beamGrad.addColorStop(0.5, '#FFFFFF');
          beamGrad.addColorStop(0.8, color);
          beamGrad.addColorStop(1, 'rgba(0,0,0,0)');

          ctx.strokeStyle = beamGrad;
          ctx.lineWidth = widthPx;
          ctx.globalAlpha = alpha;
          ctx.stroke();
        };

        // Broad crimson glow
        drawBeamPass(accentColor, isMobile ? 8 : 14, 0.45);
        // Intense molten orange core
        drawBeamPass(secondaryColor, isMobile ? 4 : 7, 0.85);
        // Razor white-hot laser center
        drawBeamPass('#FFF8EB', isMobile ? 1.5 : 2.5, 1.0);
      }

      // 4. Trailing Ember Sparks
      ctx.globalAlpha = 0.9;
      for (let i = 0; i < 9; i++) {
        const seed = (i * 91.23 + elapsed * 1.5) % 1.0;
        const trailDir = isLTR ? -1 : 1;
        const sparkX = headX + trailDir * (seed * beamHalfWidth * 0.7);
        const sparkY =
          midY +
          Math.sin(i * 3.7 + elapsed * 8.0) * (maxSplit * 0.65) +
          (Math.cos(seed * 12.0) - 0.5) * 6;

        if (sparkX >= 0 && sparkX <= w) {
          const sparkSize = (1.2 + (i % 3) * 0.8) * (isMobile ? 0.7 : 1.0);
          ctx.beginPath();
          ctx.arc(sparkX, sparkY, sparkSize, 0, Math.PI * 2);
          ctx.fillStyle = i % 2 === 0 ? '#FFF8EB' : secondaryColor;
          ctx.fill();
        }
      }

      ctx.restore();
    };

    const startLoop = () => {
      if (animId === 0) {
        animId = requestAnimationFrame(render);
      }
    };

    const stopLoop = () => {
      if (animId !== 0) {
        cancelAnimationFrame(animId);
        animId = 0;
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisibleRef.current = entry.isIntersecting;
        if (entry.isIntersecting) {
          startLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0.01 }
    );
    observer.observe(canvas);

    return () => {
      observer.disconnect();
      stopLoop();
      window.removeEventListener('resize', resize);
    };
  }, [accentColor, secondaryColor, isLTR]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-0 z-20 pointer-events-none select-none overflow-visible bg-transparent"
    >
      {/* 100% Context-Safe High-DPI 2D Canvas centered over the seam */}
      <canvas
        ref={canvasRef}
        className="absolute -top-10 left-0 right-0 w-full h-20 pointer-events-none bg-transparent"
        style={{ background: 'transparent' }}
      />
    </div>
  );
};
