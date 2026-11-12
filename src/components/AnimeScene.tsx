import React, { useRef, useState, useEffect } from 'react';
import { GLOBAL_TEXTURE_CACHE } from '../utils/assetCache';
import { getResolvedBackgroundPanels, CUSTOM_PANEL_URLS, IMAGE_TINY_PREVIEWS } from '../config/siteConfig';
import { useGpuProfile } from '../utils/gpuTier';
import { useIsAnyPopupOpen } from './PopupWebGLBackdrop';

declare const __PUBLIC_PANEL_IMAGES__: string[];

export const PANEL_MEDIA_SOURCES: string[] = [];

// ---------------------------------------------------------------------------
// 1. Uniform Bento Grid Layout Generator
// ---------------------------------------------------------------------------
export interface LoadedPanelItem {
  img: HTMLImageElement;
  ratio: number;
  cappedRatio: number;
}

export interface UniformBentoSlot {
  x: number;
  y: number;
  w: number;
  h: number;
  img: HTMLImageElement;
}

export function buildUniformBentoGrid(
  items: LoadedPanelItem[],
  S: number,
  gutter = 18
): { slots: UniformBentoSlot[] } {
  if (items.length === 0) return { slots: [] };

  const NUM_ROWS = 4;
  const rowH = Math.floor((S - (NUM_ROWS + 1) * gutter) / NUM_ROWS);

  // Group items into 4 rows with 3 to 4 images per row
  const rows: LoadedPanelItem[][] = [[], [], [], []];
  let itemIdx = 0;
  for (let r = 0; r < NUM_ROWS; r++) {
    const countInRow = r % 2 === 0 ? 4 : 3;
    for (let c = 0; c < countInRow; c++) {
      rows[r].push(items[itemIdx % items.length]);
      itemIdx++;
    }
  }

  const slots: UniformBentoSlot[] = [];

  rows.forEach((row, rIdx) => {
    const curY = gutter + rIdx * (rowH + gutter);
    const actualRowH = rIdx === NUM_ROWS - 1 ? (S - gutter) - curY : rowH;
    const rowRatioSum = row.reduce((acc, it) => acc + (it.cappedRatio || 1.0), 0);
    const usableW = S - (row.length + 1) * gutter;
    let curX = gutter;

    row.forEach((item, cIdx) => {
      const slotW =
        cIdx === row.length - 1
          ? S - gutter - curX
          : Math.round(((item.cappedRatio || 1.0) / rowRatioSum) * usableW);

      slots.push({ x: curX, y: curY, w: slotW, h: actualRowH, img: item.img });
      curX += slotW + gutter;
    });
  });

  return { slots };
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgW = img.naturalWidth || img.width || 1;
  const imgH = img.naturalHeight || img.height || 1;
  const imgRatio = imgW / imgH;
  const slotRatio = w / h;
  let sx = 0,
    sy = 0,
    sw = imgW,
    sh = imgH;

  if (imgRatio > slotRatio) {
    sw = imgH * slotRatio;
    sx = (imgW - sw) * 0.5;
  } else {
    sh = imgW / slotRatio;
    sy = (imgH - sh) * 0.28; // Keep upper-center character faces in frame!
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawSlotWithEffects(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  slot: { x: number; y: number; w: number; h: number },
  sIdx: number,
  panelUrls: string[],
  scale: number
) {
  const sx = slot.x;
  const sy = slot.y;
  const sw = slot.w;
  const sh = slot.h;

  ctx.save();
  // Sharp 0px rectangular manga clip
  ctx.beginPath();
  ctx.rect(sx, sy, sw, sh);
  ctx.clip();

  // Step 1: Desaturate original colors & boost manga ink contrast:
  ctx.filter = 'grayscale(88%) contrast(118%) brightness(72%)';
  if (img.complete && img.naturalWidth > 0) {
    drawImageCover(ctx, img, sx, sy, sw, sh);
  } else {
    const assignedUrl = panelUrls[sIdx % panelUrls.length] || '';
    const b64 = IMAGE_TINY_PREVIEWS[assignedUrl];
    if (b64) {
      const pImg = new Image();
      pImg.src = b64;
      if (pImg.complete && pImg.naturalWidth > 0) {
        drawImageCover(ctx, pImg, sx, sy, sw, sh);
      }
    } else {
      const pGrad = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
      pGrad.addColorStop(0, '#0E0E16');
      pGrad.addColorStop(0.5, '#151522');
      pGrad.addColorStop(1, '#0A0A10');
      ctx.fillStyle = pGrad;
      ctx.fillRect(sx, sy, sw, sh);
    }
  }
  ctx.filter = 'none';

  // Step 2: Multiply rich Crimson Red (#B81224) over the grayscale manga art:
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = '#B81224';
  ctx.fillRect(sx, sy, sw, sh);

  // Step 3: Subtle dark obsidian atmospheric wash
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(5, 5, 8, 0.48)';
  ctx.fillRect(sx, sy, sw, sh);

  // Subtle comic halftone screen-tone overlay
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  const dotSpacing = Math.max(12, 16 * scale);
  for (let dx = sx; dx < sx + sw; dx += dotSpacing) {
    for (let dy = sy; dy < sy + sh; dy += dotSpacing) {
      ctx.beginPath();
      ctx.arc(dx + 6 * scale, dy + 6 * scale, 1.6 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle inner panel vignette
  const vigGrad = ctx.createRadialGradient(
    sx + sw / 2,
    sy + sh / 2,
    Math.min(sw, sh) * 0.28,
    sx + sw / 2,
    sy + sh / 2,
    Math.max(sw, sh) * 0.75
  );
  vigGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vigGrad.addColorStop(1, 'rgba(5, 5, 8, 0.65)');
  ctx.fillStyle = vigGrad;
  ctx.fillRect(sx, sy, sw, sh);

  ctx.restore();

  // Step 4: Subtle 2px inner border
  ctx.save();
  ctx.strokeStyle = 'rgba(230, 30, 50, 0.18)';
  ctx.lineWidth = Math.max(1.5, 2 * scale);
  ctx.strokeRect(sx, sy, sw, sh);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 2. Hardware CSS 3D Perspective Manga Bento Wall (0% WebGL Overhead!)
// ---------------------------------------------------------------------------
interface AnimeSceneProps {
  scrollProgress: number;
  tintColor?: string;
  rimColor?: string;
  isExploded?: boolean;
}

export const AnimeScene: React.FC<AnimeSceneProps> = ({
  scrollProgress,
  tintColor = '#8A0814',
  rimColor: _rimColor = '#E61E32',
  isExploded: _isExploded,
}) => {
  const profile = useGpuProfile();
  const isPopupOpen = useIsAnyPopupOpen();
  const [bentoUrl, setBentoUrl] = useState<string>('');
  const planeRef = useRef<HTMLDivElement>(null);
  const animIdRef = useRef<number>(0);

  // Mouse Parallax coordinates (-1 to 1)
  const mouseRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });
  const scrollRef = useRef(scrollProgress);
  scrollRef.current = scrollProgress;

  const isPopupOpenRef = useRef(isPopupOpen);
  isPopupOpenRef.current = isPopupOpen;

  const isMobile =
    typeof window !== 'undefined' &&
    (window.innerWidth < 1024 || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent));

  const S = profile.isLowEndOrIntelHD || profile.isMobile ? 1024 : 2048;

  // Track pointer movements for smooth hardware 3D tilt
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      mouseRef.current.targetX = (e.clientX / window.innerWidth - 0.5) * 2;
      mouseRef.current.targetY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  // Generate Bento Tile once in 2D Canvas & convert to cached Data URL
  useEffect(() => {
    let isCancelled = false;
    const panelUrls =
      typeof __PUBLIC_PANEL_IMAGES__ !== 'undefined' && __PUBLIC_PANEL_IMAGES__.length > 0
        ? __PUBLIC_PANEL_IMAGES__
        : (CUSTOM_PANEL_URLS.length > 0 ? CUSTOM_PANEL_URLS : getResolvedBackgroundPanels());

    const gutter = profile.isLowEndOrIntelHD || profile.isMobile ? 10 : 18;
    const scale = S / 2048;

    const generateBento = async () => {
      const items: LoadedPanelItem[] = await Promise.all(
        panelUrls.map((url) => {
          return new Promise<LoadedPanelItem>((resolve) => {
            const cached = GLOBAL_TEXTURE_CACHE.get(url);
            if (
              cached &&
              cached.image &&
              (cached.image as any).complete !== false &&
              (cached.image as any).naturalWidth > 0
            ) {
              const cImg = cached.image as HTMLImageElement;
              const raw = cImg.naturalWidth / Math.max(cImg.naturalHeight, 1);
              const cappedRatio = raw > 1.15 ? 1.38 : raw < 0.88 ? 0.75 : 1.0;
              resolve({ img: cImg, ratio: raw, cappedRatio });
              return;
            }

            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.src = url;
            img.onload = () => {
              const raw = img.naturalWidth / Math.max(img.naturalHeight, 1);
              const cappedRatio = raw > 1.15 ? 1.38 : raw < 0.88 ? 0.75 : 1.0;
              resolve({ img, ratio: raw, cappedRatio });
            };
            img.onerror = () => {
              resolve({ img, ratio: 1.0, cappedRatio: 1.0 });
            };
          });
        })
      );

      if (isCancelled) return;

      const { slots } = buildUniformBentoGrid(items, S, gutter);

      const canvas = document.createElement('canvas');
      canvas.width = S;
      canvas.height = S;
      const ctx = canvas.getContext('2d')!;

      ctx.fillStyle = '#050508';
      ctx.fillRect(0, 0, S, S);

      slots.forEach((slot, sIdx) => {
        drawSlotWithEffects(ctx, slot.img, slot, sIdx, panelUrls, scale);
      });

      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      if (!isCancelled) {
        setBentoUrl(dataUrl);
        if (typeof window !== 'undefined') {
          (window as any).__WALL_PAINTED = true;
          (window as any).__FBX_READY = true;
        }
      }
    };

    generateBento();

    return () => {
      isCancelled = true;
    };
  }, [S, profile.isLowEndOrIntelHD, profile.isMobile]);

  // Seamless OS hardware compositor animation loop (0 WebGL drawcalls, locked 60fps)
  useEffect(() => {
    let lastTime = performance.now();
    let currentOffsetX = 0;
    let currentOffsetY = 0;
    const tileSize = isMobile ? 420 : 680;

    const loop = (now: number) => {
      if (isPopupOpenRef.current || document.hidden) {
        animIdRef.current = requestAnimationFrame(loop);
        lastTime = now;
        return;
      }

      const dt = Math.min((now - lastTime) * 0.001, 0.033);
      lastTime = now;

      // Smooth mouse lerp
      mouseRef.current.x += (mouseRef.current.targetX - mouseRef.current.x) * (6.0 * dt);
      mouseRef.current.y += (mouseRef.current.targetY - mouseRef.current.y) * (6.0 * dt);

      // Continuous endless drifting translation boosted smoothly by user scroll
      const scrollBoost = scrollRef.current * 80;
      currentOffsetX = (currentOffsetX + (16 + scrollBoost) * dt) % tileSize;
      currentOffsetY = (currentOffsetY + (11 + scrollBoost * 0.65) * dt) % tileSize;

      // 3D Perspective Tilt based on scroll progress and mouse parallax
      const tiltX = (mouseRef.current.y * -3.5 + Math.sin(scrollRef.current * Math.PI) * 2.2).toFixed(2);
      const tiltY = (mouseRef.current.x * 4.5 + Math.cos(scrollRef.current * Math.PI) * 2.5).toFixed(2);

      if (planeRef.current) {
        planeRef.current.style.transform = `translate3d(${-currentOffsetX.toFixed(1)}px, ${-currentOffsetY.toFixed(1)}px, 0px) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`;
      }

      animIdRef.current = requestAnimationFrame(loop);
    };

    animIdRef.current = requestAnimationFrame(loop);

    return () => {
      if (animIdRef.current) {
        cancelAnimationFrame(animIdRef.current);
      }
    };
  }, [isMobile]);

  return (
    <div
      className="fixed -top-[15lvh] -bottom-[15lvh] left-0 right-0 w-screen h-[130lvh] bg-[#050508] pointer-events-none z-[1] overflow-hidden"
      style={{
        perspective: '1200px',
        perspectiveOrigin: '50% 50%',
      }}
    >
      {/* Hardware-Accelerated 3D Tilted Plane */}
      <div
        ref={planeRef}
        className="absolute -left-[30vw] -top-[30vh] w-[160vw] h-[160vh] pointer-events-none will-change-transform"
        style={{
          backgroundImage: bentoUrl ? `url(${bentoUrl})` : undefined,
          backgroundRepeat: 'repeat',
          backgroundPosition: '0 0',
          backgroundSize: isMobile ? '420px auto' : '680px auto',
          transformStyle: 'preserve-3d',
          filter: 'brightness(0.92) contrast(1.05)',
        }}
      />

      {/* Atmospheric dynamic tint overlay */}
      <div
        className="absolute inset-0 pointer-events-none transition-colors duration-700"
        style={{
          backgroundColor: tintColor || '#8A0814',
          mixBlendMode: 'multiply',
          opacity: 0.24,
        }}
      />

      {/* Deep cinematic vignette */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'radial-gradient(circle at center, transparent 35%, rgba(5,5,8,0.72) 100%)',
        }}
      />
    </div>
  );
};
