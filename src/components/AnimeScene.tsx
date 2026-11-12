import React, { useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { GLOBAL_TEXTURE_CACHE } from '../utils/assetCache';
import { getResolvedBackgroundPanels, CUSTOM_PANEL_URLS, IMAGE_TINY_PREVIEWS } from '../config/siteConfig';
import { useGpuProfile } from '../utils/gpuTier';
import { useIsAnyPopupOpen } from './PopupWebGLBackdrop';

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
// 2. Uniform 18px Bento Grid (4 Rows, Strict 1:1 Aspect Protection, 18px Gaps)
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
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

// Helper: draw single slot with sharp 0px corners, 3-step Crimson Manga Duotone filter, and 2px inner border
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
      // Charcoal / obsidian placeholder gradient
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

  // Step 3: Subtle dark obsidian atmospheric wash so it stays moody and easy on the eyes:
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

  ctx.restore(); // restores clip

  // Step 4: Subtle 2px inner border (rgba(230, 30, 50, 0.18))
  ctx.save();
  ctx.strokeStyle = 'rgba(230, 30, 50, 0.18)';
  ctx.lineWidth = Math.max(1.5, 2 * scale);
  ctx.strokeRect(sx, sy, sw, sh);
  ctx.restore();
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
  const profile = useGpuProfile();
  const { gl } = useThree();
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.MeshStandardMaterial | THREE.MeshBasicMaterial>(null);
  const textureRef = useRef<THREE.CanvasTexture | null>(null);
  const currentWallColor = useRef(new THREE.Color('#FFFFFF'));

  const PLANE_W = 130;
  const PLANE_H = 95;
  const repeatX = 11.5;
  const repeatYRef = useRef<number>((PLANE_H / PLANE_W) * repeatX);

  const isLowEndOrMobile = profile.isMobile || profile.isLowEndOrIntelHD;
  const S = isLowEndOrMobile ? 1024 : 2048;

  // Initial Placeholder Texture (Frame 0: Strict Power-of-Two 1:1 square painted instantly so preloader never stalls)
  const initialTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#050508';
    ctx.fillRect(0, 0, S, S);

    const repeatY = (PLANE_H / PLANE_W) * repeatX * (canvas.height / canvas.width);
    repeatYRef.current = repeatY;

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = isLowEndOrMobile ? 2 : 8;
    textureRef.current = tex;

    if (typeof window !== 'undefined') {
      (window as any).__WALL_PAINTED = true;
    }
    return tex;
  }, [gl, isLowEndOrMobile, S]);

  // Load all images and build uniform bento grid in strict Power-of-Two square canvas
  useEffect(() => {
    let isCancelled = false;
    const panelUrls =
      typeof __PUBLIC_PANEL_IMAGES__ !== 'undefined' && __PUBLIC_PANEL_IMAGES__.length > 0
        ? __PUBLIC_PANEL_IMAGES__
        : (CUSTOM_PANEL_URLS.length > 0 ? CUSTOM_PANEL_URLS : getResolvedBackgroundPanels());

    const gutter = isLowEndOrMobile ? 10 : 18;
    const scale = S / 2048;

    const loadImages = async () => {
      // 1. Wait until all panel images have resolved actual dimensions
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
              resolve({
                img: cImg,
                ratio: raw,
                cappedRatio,
              });
              return;
            }

            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.src = url;
            img.onload = () => {
              const raw = img.naturalWidth / Math.max(img.naturalHeight, 1);
              const cappedRatio = raw > 1.15 ? 1.38 : raw < 0.88 ? 0.75 : 1.0;
              resolve({
                img,
                ratio: raw,
                cappedRatio,
              });
            };
            img.onerror = () => {
              resolve({ img, ratio: 1.0, cappedRatio: 1.0 });
            };
          });
        })
      );

      if (isCancelled) return;

      // 2. Call buildUniformBentoGrid with strictly uniform gutters
      const { slots } = buildUniformBentoGrid(items, S, gutter);

      // 3. Size 1:1 Power-of-Two square canvas and fill deep dark obsidian (#050508)
      const canvas = document.createElement('canvas');
      canvas.width = S;
      canvas.height = S;
      const ctx = canvas.getContext('2d')!;

      ctx.fillStyle = '#050508';
      ctx.fillRect(0, 0, S, S);

      // Draw all Bento cards with Crimson Duotone filter
      slots.forEach((slot, sIdx) => {
        drawSlotWithEffects(ctx, slot.img, slot, sIdx, panelUrls, scale);
      });

      // 4. Create new 1:1 Power-of-Two texture with hardware mipmapping and anisotropic filtering
      const repeatY = (PLANE_H / PLANE_W) * repeatX * (canvas.height / canvas.width);
      repeatYRef.current = repeatY;

      const newTexture = new THREE.CanvasTexture(canvas);
      newTexture.wrapS = THREE.RepeatWrapping;
      newTexture.wrapT = THREE.RepeatWrapping;
      newTexture.repeat.set(repeatX, repeatY);
      newTexture.generateMipmaps = true;
      newTexture.minFilter = THREE.LinearMipmapLinearFilter;
      newTexture.magFilter = THREE.LinearFilter;
      newTexture.anisotropy = isLowEndOrMobile ? 2 : 8;

      if (textureRef.current) {
        newTexture.offset.copy(textureRef.current.offset);
        textureRef.current.dispose();
      }
      newTexture.needsUpdate = true;
      textureRef.current = newTexture;

      if (materialRef.current) {
        materialRef.current.map = newTexture;
        materialRef.current.needsUpdate = true;
      }
      if (gl) {
        try {
          gl.initTexture(newTexture);
        } catch (e) {}
      }
    };

    loadImages();

    return () => {
      isCancelled = true;
      if (textureRef.current) {
        textureRef.current.dispose();
      }
      initialTexture.dispose();
    };
  }, [gl, isLowEndOrMobile, S]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.033); // NEVER allow delta > 33ms when returning from a minimized browser!
    const lerpAlpha = 1.0 - Math.exp(-6.0 * dt); // Mathematically bounded between 0.0 and 0.18 — NEVER overshoots!

    if (meshRef.current) {
      meshRef.current.position.set(
        state.camera.position.x,
        state.camera.position.y,
        state.camera.position.z - 11.0
      );
      meshRef.current.rotation.set(
        THREE.MathUtils.clamp(state.camera.rotation.x * 0.35, -0.18, 0.18),
        THREE.MathUtils.clamp(state.camera.rotation.y * 0.35, -0.18, 0.18),
        0
      );
    }

    const activeTexture = textureRef.current;
    if (activeTexture) {
      const scrollBoost = scrollProgress * 0.04;
      activeTexture.offset.x += dt * (0.018 + scrollBoost);
      activeTexture.offset.y += dt * (0.012 + scrollBoost * 0.65) * (repeatYRef.current / repeatX);
    }

    // Atmospheric hover mood color lerping strictly in 3D (never resets background scroll position!)
    const baseColor = new THREE.Color(tintColor || '#8A0814');
    const target = new THREE.Color(1, 1, 1).lerp(baseColor, 0.22);
    currentWallColor.current.lerp(target, lerpAlpha);
    if (materialRef.current) {
      materialRef.current.color.copy(currentWallColor.current);
    }
  });

  return (
    <mesh
      ref={meshRef}
      position={[0, 0.4, -2.3]}
      rotation={[0, 0, 0]}
    >
      <planeGeometry args={[130, 95]} />
      {profile.isLowEndOrIntelHD ? (
        <meshBasicMaterial
          ref={materialRef as any}
          map={initialTexture}
          color="#FFFFFF"
        />
      ) : (
        <meshStandardMaterial
          ref={materialRef as any}
          map={initialTexture}
          color="#FFFFFF"
          roughness={0.7}
          metalness={0.05}
        />
      )}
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
  const profile = useGpuProfile();
  const isPopupOpen = useIsAnyPopupOpen();
  const [isMobile, setIsMobile] = React.useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  React.useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div
      className="fixed -top-[15lvh] -bottom-[15lvh] left-0 right-0 w-screen h-[130lvh] bg-[#050508] pointer-events-none z-[1]"
      style={{ pointerEvents: 'none' }}
    >
      <Canvas
        frameloop={isPopupOpen ? 'never' : 'always'}
        shadows={false}
        dpr={profile.canvasDpr}
        performance={{ min: 0.5 }}
        style={{ pointerEvents: 'none', touchAction: 'pan-y' }}
        gl={{
          antialias: !profile.isLowEndOrIntelHD && !profile.isMobile,
          powerPreference: 'high-performance',
          stencil: false,
          alpha: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15,
        }}
        onCreated={({ gl }) => {
          const canvasEl = gl.domElement;
          canvasEl.style.pointerEvents = 'none';
          canvasEl.style.touchAction = 'pan-y';
          const handleContextLost = (e: Event) => {
            e.preventDefault();
          };
          const handleContextRestored = () => {
            gl.setSize(canvasEl.clientWidth, canvasEl.clientHeight);
          };
          canvasEl.addEventListener('webglcontextlost', handleContextLost, false);
          canvasEl.addEventListener('webglcontextrestored', handleContextRestored, false);
        }}
        camera={{ position: [0, 0.4, 5.2], fov: 45, near: 0.1, far: 250 }}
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

        {/* Filmic Post-Processing (multisampling={0} for locked 60+ FPS, disabled on Intel HD / mobile) */}
        {profile.enablePostProcessing && (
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
