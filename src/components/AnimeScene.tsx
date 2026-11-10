import React, { useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { GLOBAL_TEXTURE_CACHE } from '../utils/assetCache';
import { getResolvedBackgroundPanels, CUSTOM_PANEL_URLS, IMAGE_TINY_PREVIEWS } from '../config/siteConfig';

declare const __PUBLIC_PANEL_IMAGES__: string[];

// ---------------------------------------------------------------------------
// Customizable Panel Media Config Array
// Drop between 8 and 50 custom .jpg / .png / .mp4 files from /panels/ here:
// ---------------------------------------------------------------------------
export const PANEL_MEDIA_SOURCES: string[] = [
  // Examples:
  // '/panels/panel_01.jpg',
  // '/panels/panel_02.png',
  // '/panels/action_clip.mp4',
];

// ---------------------------------------------------------------------------
// 1. Procedural 4-Tone Stepped Cel Gradient Texture (AAA Toon Shading)
// ---------------------------------------------------------------------------
function useCelGradient(isMangaMode: boolean = false) {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 1;
    const ctx = canvas.getContext('2d')!;

    if (isMangaMode) {
      // High-contrast black & white comic ink steps
      ctx.fillStyle = '#08080C';
      ctx.fillRect(0, 0, 1, 1);
      ctx.fillStyle = '#444450';
      ctx.fillRect(1, 0, 1, 1);
      ctx.fillStyle = '#9999AA';
      ctx.fillRect(2, 0, 1, 1);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(3, 0, 1, 1);
    } else {
      // Warm AAA anime cel steps: deep vermilion-indigo shadow -> warm peach -> ivory highlight
      ctx.fillStyle = '#180E1C';
      ctx.fillRect(0, 0, 1, 1);
      ctx.fillStyle = '#6E2C3D';
      ctx.fillRect(1, 0, 1, 1);
      ctx.fillStyle = '#D67D6F';
      ctx.fillRect(2, 0, 1, 1);
      ctx.fillStyle = '#FFF5E8';
      ctx.fillRect(3, 0, 1, 1);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.NearestFilter;
    texture.magFilter = THREE.NearestFilter;
    return texture;
  }, []);
}

// ---------------------------------------------------------------------------
// 2. Dynamic Interlocking Multi-Ratio Manga Bento Grid (Supports 8 to 60+ Panels)
// ---------------------------------------------------------------------------
interface PanelSlot {
  x: number;
  y: number;
  w: number;
  h: number;
  type: 'portrait' | 'landscape' | 'medium';
}

export function generateDynamicMangaGrid(
  imageCount: number,
  width: number,
  height: number
): PanelSlot[] {
  const N = Math.max(1, imageCount);
  const rows = Math.max(2, Math.min(N, Math.ceil(Math.sqrt(N * 0.75))));

  // Distribute all N panels across rows with exact totalSlots === N
  const rowCounts: number[] = [];
  let remaining = N;
  for (let r = 0; r < rows; r++) {
    if (r === rows - 1) {
      rowCounts.push(remaining);
    } else {
      const count = Math.ceil(remaining / (rows - r));
      rowCounts.push(count);
      remaining -= count;
    }
  }

  const gutter = 14;
  const totalVerticalGutters = (rows + 1) * gutter;
  const availableH = Math.max(100, height - totalVerticalGutters);
  const baseRowH = Math.floor(availableH / rows);
  const extraH = availableH - baseRowH * rows;

  const slots: PanelSlot[] = [];
  let currentY = gutter;

  // Preset ratio variations for standard column counts to look like authentic manga bento pages
  const RATIO_PRESETS: Record<number, number[][]> = {
    1: [[1.0]],
    2: [
      [0.56, 0.44],
      [0.42, 0.58],
      [0.60, 0.40],
      [0.48, 0.52],
    ],
    3: [
      [0.38, 0.32, 0.30],
      [0.28, 0.44, 0.28],
      [0.33, 0.34, 0.33],
      [0.42, 0.28, 0.30],
    ],
    4: [
      [0.28, 0.24, 0.28, 0.20],
      [0.22, 0.32, 0.22, 0.24],
      [0.25, 0.25, 0.25, 0.25],
      [0.30, 0.20, 0.26, 0.24],
    ],
    5: [
      [0.22, 0.18, 0.22, 0.18, 0.20],
      [0.18, 0.24, 0.18, 0.22, 0.18],
      [0.20, 0.20, 0.20, 0.20, 0.20],
    ],
  };

  for (let r = 0; r < rows; r++) {
    const cols = rowCounts[r];
    const rowH = baseRowH + (r < extraH ? 1 : 0);
    const totalHorizontalGutters = (cols + 1) * gutter;
    const availableW = Math.max(100, width - totalHorizontalGutters);

    // Compute column ratios with organic variation
    let ratios: number[];
    if (RATIO_PRESETS[cols]) {
      const presets = RATIO_PRESETS[cols];
      ratios = presets[r % presets.length];
    } else {
      const weights: number[] = [];
      for (let c = 0; c < cols; c++) {
        const variance = Math.sin((r + 1) * 3.7 + (c + 1) * 2.3) * 0.18;
        weights.push(1.0 + variance);
      }
      const sumWeight = weights.reduce((a, b) => a + b, 0);
      ratios = weights.map((w) => w / sumWeight);
    }

    let currentX = gutter;
    let accumulatedW = 0;

    for (let c = 0; c < cols; c++) {
      const isLastCol = c === cols - 1;
      const colW = isLastCol ? availableW - accumulatedW : Math.round(availableW * ratios[c]);
      accumulatedW += colW;

      const slotRatio = colW / rowH;
      const slotType: 'portrait' | 'landscape' | 'medium' =
        slotRatio > 1.2 ? 'landscape' : slotRatio < 0.85 ? 'portrait' : 'medium';

      slots.push({
        x: currentX,
        y: currentY,
        w: colW,
        h: rowH,
        type: slotType,
      });

      currentX += colW + gutter;
    }

    currentY += rowH + gutter;
  }

  return slots;
}

// Strict drawImageCover() helper: 0% distortion & 28% top-bias so character faces stay in frame!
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
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

function useMangaBentoWallTexture(gl?: THREE.WebGLRenderer, isMobile: boolean = false) {
  const glRef = useRef(gl);
  glRef.current = gl;

  return useMemo(() => {
    // 1. Dynamic Background Panels strictly from __PUBLIC_PANEL_IMAGES__
    const panelUrls =
      typeof __PUBLIC_PANEL_IMAGES__ !== 'undefined' && __PUBLIC_PANEL_IMAGES__.length > 0
        ? __PUBLIC_PANEL_IMAGES__
        : (CUSTOM_PANEL_URLS.length > 0 ? CUSTOM_PANEL_URLS : getResolvedBackgroundPanels());

    const N = Math.max(1, panelUrls.length);
    const isHighDensity = N > 20;
    const canvasSize = isMobile ? (isHighDensity ? 1536 : 1024) : (isHighDensity ? 3072 : 2048);
    const scale = canvasSize / 2048;

    const canvas = document.createElement('canvas');
    canvas.width = canvasSize;
    canvas.height = canvasSize;
    const ctx = canvas.getContext('2d')!;

    // Initial base: Thick dark obsidian ink gutters (#07070b)
    ctx.fillStyle = '#07070B';
    ctx.fillRect(0, 0, canvasSize, canvasSize);

    // Dynamic grid layout for 100% of images (from 8 to 60+) with zero ignored files
    const slots = generateDynamicMangaGrid(N, canvasSize, canvasSize);
    const totalSlots = slots.length;

    // Frame 0 Synchronous High-Art Manga Bento Canvas Painting (ZERO waiting!)
    const KANJI_MARKS = ['斬', '極', '創', '影', '魂', '炎', '閃', '神', '龍', '鋼'];
    slots.forEach((slot, sIdx) => {
      const sx = slot.x;
      const sy = slot.y;
      const sw = slot.w;
      const sh = slot.h;

      // 1. Subtle deep charcoal/obsidian gradient inside panel
      const pGrad = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
      pGrad.addColorStop(0, '#0E0E16');
      pGrad.addColorStop(0.5, '#151522');
      pGrad.addColorStop(1, '#0A0A10');
      ctx.fillStyle = pGrad;
      ctx.fillRect(sx, sy, sw, sh);

      // 2. Diagonal anime speed-lines
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx, sy, sw, sh);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 30, 56, 0.12)';
      ctx.lineWidth = 1.5 * scale;
      for (let i = sx - 200 * scale; i < sx + sw + 200 * scale; i += 36 * scale) {
        ctx.beginPath();
        ctx.moveTo(i, sy);
        ctx.lineTo(i + 160 * scale, sy + sh);
        ctx.stroke();
      }

      // 3. Manga Halftone Dot Matrix
      ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
      for (let dx = sx + 12 * scale; dx < sx + sw; dx += 20 * scale) {
        for (let dy = sy + 12 * scale; dy < sy + sh; dy += 20 * scale) {
          ctx.beginPath();
          ctx.arc(dx, dy, 1.5 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Large Kanji Watermark
      const kanji = KANJI_MARKS[sIdx % KANJI_MARKS.length];
      ctx.font = `900 ${Math.floor(100 * scale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.fillText(kanji, sx + sw / 2, sy + sh / 2);
      ctx.restore();

      // 5. Crisp inner panel border (#1a1a24)
      ctx.strokeStyle = '#1A1A24';
      ctx.lineWidth = Math.max(2, 3.5 * scale);
      ctx.strokeRect(sx, sy, sw, sh);
    });

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(3.0, 2.0);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;

    // Immediately signal that wall is painted so preloader never stalls!
    if (typeof window !== 'undefined') {
      (window as any).__WALL_PAINTED = true;
    }

    // Strict fixed-slot indexing: pre-allocate array so images are NEVER drawn into wrong slots!
    const slotImages: (HTMLImageElement | null)[] = new Array(totalSlots).fill(null);

    const drawSlotWithEffects = (
      img: HTMLImageElement,
      slot: PanelSlot
    ) => {
      drawImageCover(ctx, img, slot.x, slot.y, slot.w, slot.h);

      ctx.save();
      ctx.beginPath();
      ctx.rect(slot.x, slot.y, slot.w, slot.h);
      ctx.clip();

      // Deep obsidian atmospheric darkening pass (rich, moody, low-glare vibrancy)
      ctx.fillStyle = 'rgba(6, 5, 10, 0.58)';
      ctx.fillRect(slot.x, slot.y, slot.w, slot.h);

      // Subtle comic halftone screen-tone overlay
      ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
      const dotSpacing = Math.max(12, 16 * scale);
      for (let dx = slot.x; dx < (slot.x + slot.w); dx += dotSpacing) {
        for (let dy = slot.y; dy < (slot.y + slot.h); dy += dotSpacing) {
          ctx.beginPath();
          ctx.arc(dx + 6 * scale, dy + 6 * scale, 1.8 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Dark inner panel vignette
      const vigGrad = ctx.createRadialGradient(
        slot.x + slot.w / 2,
        slot.y + slot.h / 2,
        Math.min(slot.w, slot.h) * 0.22,
        slot.x + slot.w / 2,
        slot.y + slot.h / 2,
        Math.max(slot.w, slot.h) * 0.75
      );
      vigGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vigGrad.addColorStop(1, 'rgba(6, 5, 10, 0.72)');
      ctx.fillStyle = vigGrad;
      ctx.fillRect(slot.x, slot.y, slot.w, slot.h);
      ctx.restore();

      // Crisp inner border
      ctx.strokeStyle = '#121218';
      ctx.lineWidth = Math.max(2, 3.5 * scale);
      ctx.strokeRect(slot.x, slot.y, slot.w, slot.h);
    };

    const redrawSlots = () => {
      ctx.fillStyle = '#07070B';
      ctx.fillRect(0, 0, canvasSize, canvasSize);

      slots.forEach((slot, sIdx) => {
        const targetImg = slotImages[sIdx];
        if (targetImg) {
          drawSlotWithEffects(targetImg, slot);
        } else {
          // Frame 0 blur-up thumbnail fallback
          const assignedUrl = panelUrls[sIdx] || '';
          const b64 = IMAGE_TINY_PREVIEWS[assignedUrl];
          if (b64) {
            const pImg = new Image();
            pImg.src = b64;
            if (pImg.complete && pImg.naturalWidth > 0) {
              drawSlotWithEffects(pImg, slot);
            }
          }
        }
      });

      texture.needsUpdate = true;
      if (glRef.current) {
        try {
          glRef.current.initTexture(texture);
        } catch (e) {}
      }
    };

    // Frame 0: Paint all instant Base64 blur-up previews immediately (0ms wait!)
    slots.forEach((slot, sIdx) => {
      const assignedUrl = panelUrls[sIdx] || '';
      const b64 = IMAGE_TINY_PREVIEWS[assignedUrl];
      if (b64) {
        const previewImg = new Image();
        previewImg.src = b64;
        previewImg.onload = () => {
          if (!slotImages[sIdx]) {
            drawSlotWithEffects(previewImg, slot);
            texture.needsUpdate = true;
          }
        };
      }
    });

    // Progressive loading strictly assigned to slotImages[sIdx] (Slot 0 is NEVER drawn in Slot 1!)
    slots.forEach((slot, sIdx) => {
      const assignedUrl = panelUrls[sIdx] || '';
      if (!assignedUrl) return;

      const cachedTex = GLOBAL_TEXTURE_CACHE.get(assignedUrl);
      if (
        cachedTex &&
        cachedTex.image &&
        (cachedTex.image as any).complete !== false &&
        (cachedTex.image as any).naturalWidth > 0
      ) {
        slotImages[sIdx] = cachedTex.image as HTMLImageElement;
        redrawSlots();
        return;
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = assignedUrl;
      img.onload = () => {
        slotImages[sIdx] = img;
        redrawSlots();
      };
      img.onerror = () => {};
    });

    return texture;
  }, []);
}

// ---------------------------------------------------------------------------
// 3. Single Flat Full-Screen Endless Scrolling Background Plane
// ---------------------------------------------------------------------------
interface FlatMangaBackgroundProps {
  scrollProgress: number;
  tintColor: string;
  isMobile?: boolean;
}

function FlatMangaBackground({
  scrollProgress,
  tintColor = '#8A0814',
  isMobile = false,
}: FlatMangaBackgroundProps) {
  const { gl } = useThree();
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.MeshStandardMaterial>(null);
  const texture = useMangaBentoWallTexture(gl, isMobile);
  const currentWallColor = useRef(new THREE.Color('#420D15'));

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.033); // NEVER allow delta > 33ms when returning from a minimized browser!
    const lerpAlpha = 1.0 - Math.exp(-6.0 * dt); // Mathematically bounded between 0.0 and 0.18 — NEVER overshoots!

    if (meshRef.current) {
      meshRef.current.position.x = state.camera.position.x * 0.65;
      meshRef.current.position.y = state.camera.position.y * 0.65;
    }

    // Endless smooth diagonal scrolling
    const baseSpeed = 0.035;
    const scrollBoost = scrollProgress * 0.08;
    const step = dt * (baseSpeed + scrollBoost);

    texture.offset.x += step;
    texture.offset.y += step * 0.65;

    // Atmospheric dark manga wall with deep rich tone (never blinding or harsh)
    const baseColor = new THREE.Color(tintColor || '#8A0814');
    const target = baseColor.clone().multiplyScalar(0.42);
    currentWallColor.current.lerp(target, lerpAlpha);
    if (materialRef.current) {
      materialRef.current.color.copy(currentWallColor.current);
    }
  });

  return (
    <mesh
      ref={meshRef}
      position={[0, 0, -3.5]}
      rotation={[0, 0, 0]}
      receiveShadow
    >
      <planeGeometry args={[42, 28]} />
      <meshStandardMaterial
        ref={materialRef}
        map={texture}
        color="#420D15"
        roughness={0.7}
        metalness={0.05}
      />
    </mesh>
  );
}

// ---------------------------------------------------------------------------
// 4. Subtle Atmospheric Dust & Ember Motes (22 tiny motes, size: 0.07)
// ---------------------------------------------------------------------------
function createTinyMoteTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.3, 'rgba(255, 200, 160, 0.7)');
  grad.addColorStop(0.7, 'rgba(230, 40, 50, 0.2)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  const texture = new THREE.CanvasTexture(canvas);
  return texture;
}

interface SubtleMotesProps {
  scrollProgress: number;
}

function SubtleAtmosphericMotes({ scrollProgress }: SubtleMotesProps) {
  const pointsRef = useRef<THREE.Points>(null);
  const materialRef = useRef<THREE.PointsMaterial>(null);
  const moteTexture = useMemo(() => createTinyMoteTexture(), []);

  const lastScrollProgressRef = useRef(scrollProgress);
  const scrollVelocityRef = useRef(0);

  // Exactly 22 ultra-subtle atmospheric ember/dust motes
  const count = 22;
  const [positions, driftSpeeds, baseOffsets] = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    const offsets = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Scattered across different Z-depths (z = -2 to z = 3)
      pos[i * 3] = (Math.random() - 0.5) * 8.0;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 6.0;
      pos[i * 3 + 2] = -2.0 + Math.random() * 5.0;

      speeds[i] = 0.2 + Math.random() * 0.35;
      offsets[i] = Math.random() * Math.PI * 2;
    }

    return [pos, speeds, offsets];
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.033);
    const lerpAlpha = 1.0 - Math.exp(-6.0 * dt);

    if (!pointsRef.current) return;
    const posAttr = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const t = state.clock.getElapsedTime();

    // Track scroll velocity for natural atmospheric drift
    const scrollDelta = scrollProgress - lastScrollProgressRef.current;
    lastScrollProgressRef.current = scrollProgress;
    scrollVelocityRef.current = THREE.MathUtils.damp(
      scrollVelocityRef.current,
      scrollDelta * 22.0,
      3.5,
      dt
    );

    // Update positions: gentle organic float + scroll-velocity coupling
    for (let i = 0; i < count; i++) {
      const spd = driftSpeeds[i];
      const off = baseOffsets[i];

      // Gentle horizontal sway
      arr[i * 3] += Math.sin(t * 0.6 + off) * 0.003;

      // Vertical drift coupled to scroll velocity
      const scrollDrift = scrollVelocityRef.current * 0.6;
      arr[i * 3 + 1] += (Math.sin(t * spd + off) * 0.004 - scrollDrift) * (dt * 60);

      // Z depth slow breathing
      arr[i * 3 + 2] += Math.cos(t * 0.4 + off) * 0.002;

      // Wrap-around bounds so motes stay in view
      if (arr[i * 3 + 1] > 3.8) arr[i * 3 + 1] = -3.2;
      if (arr[i * 3 + 1] < -3.2) arr[i * 3 + 1] = 3.8;
      if (arr[i * 3] > 4.5) arr[i * 3] = -4.5;
      if (arr[i * 3] < -4.5) arr[i * 3] = 4.5;
    }

    posAttr.needsUpdate = true;

    // Soft opacity pulsing slowly between 0.0 and 0.4
    if (materialRef.current) {
      materialRef.current.opacity = 0.2 + 0.18 * Math.sin(t * 0.85);
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={count}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        ref={materialRef}
        map={moteTexture}
        size={0.07}
        color="#FFF2E8"
        transparent
        opacity={0.3}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

// ---------------------------------------------------------------------------
// 6. Camera Director (Clean Mid-to-Upper Body Framing, y around 0.5 - 1.0)
// ---------------------------------------------------------------------------
interface CameraDirectorProps {
  scrollProgress: number;
}

function CameraDirector({ scrollProgress }: CameraDirectorProps) {
  const { camera, pointer } = useThree();
  const currentTarget = useRef(new THREE.Vector3(0.5, 0.45, 0));

  // Framed clean on character's mid-to-upper body (y: 0.65 to 0.82)
  const waypoints = useMemo(
    () => [
      // Section 1: Hero angle on character's mid-to-upper body
      { pos: new THREE.Vector3(-0.6, 0.72, 4.6), target: new THREE.Vector3(0.5, 0.45, 0) },
      // Section 2: Close-up 3D angle on upper body & face
      { pos: new THREE.Vector3(1.6, 0.82, 3.4), target: new THREE.Vector3(0.4, 0.5, 0) },
      // Section 3: Dynamic medium shot framed on torso & face
      { pos: new THREE.Vector3(-1.0, 0.68, 4.2), target: new THREE.Vector3(0.3, 0.45, 0) },
      // Section 4: Cinematic perspective
      { pos: new THREE.Vector3(1.0, 0.75, 4.4), target: new THREE.Vector3(0.2, 0.42, 0) },
    ],
    []
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.033);
    const lerpAlpha = 1.0 - Math.exp(-6.0 * dt);

    const clamped = THREE.MathUtils.clamp(scrollProgress, 0, 1);
    const totalSegments = waypoints.length - 1;
    const segment = clamped * totalSegments;
    const idx = Math.min(Math.floor(segment), totalSegments - 1);
    const t = segment - idx;
    const smoothT = t * t * (3 - 2 * t);

    const wA = waypoints[idx];
    const wB = waypoints[idx + 1];

    const desiredPos = new THREE.Vector3().lerpVectors(wA.pos, wB.pos, smoothT);
    const desiredTarget = new THREE.Vector3().lerpVectors(wA.target, wB.target, smoothT);

    // Subtle pointer parallax
    desiredPos.x += pointer.x * 0.2;
    desiredPos.y += pointer.y * 0.12;

    camera.position.lerp(desiredPos, lerpAlpha);
    currentTarget.current.lerp(desiredTarget, lerpAlpha);
    camera.lookAt(currentTarget.current);
  });

  return null;
}

// Global visibility listener component to discard accumulated background/tab pause time
function SceneVisibilityWatcher() {
  const { clock } = useThree();
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        clock.getDelta();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [clock]);

  return null;
}

// ---------------------------------------------------------------------------
// 7. Master 3D Canvas Scene
// ---------------------------------------------------------------------------
interface AnimeSceneProps {
  scrollProgress: number;
  tintColor?: string;
  rimColor?: string;
  isExploded: boolean;
}

export const AnimeScene: React.FC<AnimeSceneProps> = ({
  scrollProgress,
  tintColor = '#8A0814',
  rimColor = '#E61E32',
  isExploded: _isExploded,
}) => {
  const [isMobile, setIsMobile] = React.useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  React.useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div className="fixed inset-0 w-full h-full pointer-events-none z-[1]">
      <Canvas
        shadows
        dpr={isMobile ? 1 : [1, 1.5]}
        performance={{ min: 0.5 }}
        gl={{
          antialias: true,
          alpha: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15,
        }}
        camera={{ position: [-0.6, 0.72, 4.6], fov: 42 }}
      >
        <SceneVisibilityWatcher />
        {/* Soft Depth Fog */}
        <fog
          attach="fog"
          args={['#0B0B10', 8, 25]}
        />

        {/* Strong Front & Dynamic Lighting so character is NEVER a black silhouette */}
        <ambientLight intensity={2.2} />
        <directionalLight position={[2, 5, 8]} intensity={3.8} color="#fff5eb" />
        <directionalLight position={[-4, 3, -4]} intensity={3.0} color={rimColor} />
        <pointLight position={[0, 2, 4]} intensity={2.5} color="#ffffff" />

        {/* Single Flat Full-Screen 24-Panel Showcase Background (Zero Seams, Zero Floor) */}
        <FlatMangaBackground
          scrollProgress={scrollProgress}
          tintColor={tintColor}
          isMobile={isMobile}
        />

        {/* Subtle Atmospheric Dust & Ember Motes (22 tiny motes, z = -2 to 3) */}
        <SubtleAtmosphericMotes scrollProgress={scrollProgress} />

        {/* Camera Director with smooth framing */}
        <CameraDirector scrollProgress={scrollProgress} />

        {/* Filmic Post-Processing (multisampling={0} for locked 60+ FPS) */}
        {!isMobile && (
          <EffectComposer multisampling={0} enableNormalPass={false}>
            <Bloom
              luminanceThreshold={1.0}
              mipmapBlur
              intensity={0.65}
            />
            <Vignette darkness={0.5} offset={0.3} />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
};
