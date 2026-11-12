import React, { useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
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
// 2. Single Flat Full-Screen Endless Scrolling Background Plane (100% GPU quad)
// ---------------------------------------------------------------------------
interface FlatMangaBackgroundProps {
  scrollProgress: number;
  tintColor: string;
}

function FlatMangaBackground({
  scrollProgress,
  tintColor = '#8A0814',
}: FlatMangaBackgroundProps) {
  const profile = useGpuProfile();
  const { gl } = useThree();
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial | THREE.MeshStandardMaterial>(null);
  const textureRef = useRef<THREE.CanvasTexture | null>(null);
  const currentWallColor = useRef(new THREE.Color('#FFFFFF'));
  const pointerRef = useRef({ x: 0, y: 0 });

  // Large wall plane: 120 wide x 90 high
  const PLANE_W = 120;
  const PLANE_H = 90;
  const WALL_DIST = 10.5;

  const fovRad = THREE.MathUtils.degToRad(45);
  const visibleH = 2 * WALL_DIST * Math.tan(fovRad / 2);
  const referenceVisibleW = visibleH * 1.778; // 16:9 reference width so PC & landscape phone match proportions
  const repeatX = PLANE_W / (referenceVisibleW / 1.32);
  const repeatYRef = useRef<number>((PLANE_H / PLANE_W) * repeatX);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      pointerRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerRef.current.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  const isLowEndOrMobile = profile.isMobile || profile.isLowEndOrIntelHD;
  const S = isLowEndOrMobile ? 1024 : 2048;

  // Initial Placeholder Texture (Frame 0: painted instantly so preloader never stalls)
  const initialTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#050508';
    ctx.fillRect(0, 0, S, S);

    const canvasWidth = canvas.width;
    const totalLogicalHeight = canvas.height;
    const repeatY = (PLANE_H / PLANE_W) * repeatX * (canvasWidth / Math.max(totalLogicalHeight, 1));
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
      (window as any).__FBX_READY = true;
    }
    return tex;
  }, [isLowEndOrMobile, S, repeatX]);

  // Load images and paint the Power-of-Two Bento Canvas Texture
  useEffect(() => {
    let isCancelled = false;
    const panelUrls =
      typeof __PUBLIC_PANEL_IMAGES__ !== 'undefined' && __PUBLIC_PANEL_IMAGES__.length > 0
        ? __PUBLIC_PANEL_IMAGES__
        : (CUSTOM_PANEL_URLS.length > 0 ? CUSTOM_PANEL_URLS : getResolvedBackgroundPanels());

    const gutter = isLowEndOrMobile ? 10 : 18;
    const scale = S / 2048;

    const loadImages = async () => {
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

      const canvasWidth = canvas.width;
      const totalLogicalHeight = canvas.height;
      const repeatY = (PLANE_H / PLANE_W) * repeatX * (canvasWidth / Math.max(totalLogicalHeight, 1));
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

      if (typeof window !== 'undefined') {
        (window as any).__WALL_PAINTED = true;
        (window as any).__FBX_READY = true;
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
  }, [gl, isLowEndOrMobile, S, repeatX]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.033);
    const lerpAlpha = 1.0 - Math.exp(-6.0 * dt);

    if (meshRef.current) {
      // Keep wall centered directly in front of the camera at WALL_DIST = 10.5:
      meshRef.current.position.set(
        state.camera.position.x,
        state.camera.position.y,
        state.camera.position.z - 10.5
      );

      // Slight, cinematic 3D tilt (clamped gently so the 120x90 plane edges NEVER appear on screen):
      const pointerX = pointerRef.current.x;
      const pointerY = pointerRef.current.y;
      const targetTiltX = THREE.MathUtils.clamp(-scrollProgress * 0.08 + 0.04 - pointerY * 0.035, -0.085, 0.085);
      const targetTiltY = THREE.MathUtils.clamp(Math.sin(scrollProgress * Math.PI) * 0.07 + pointerX * 0.045, -0.095, 0.095);
      const targetTiltZ = -0.025; // Very slight dynamic cant

      const tiltLerp = 1.0 - Math.exp(-4.5 * dt);
      meshRef.current.rotation.x = THREE.MathUtils.lerp(meshRef.current.rotation.x, targetTiltX, tiltLerp);
      meshRef.current.rotation.y = THREE.MathUtils.lerp(meshRef.current.rotation.y, targetTiltY, tiltLerp);
      meshRef.current.rotation.z = THREE.MathUtils.lerp(meshRef.current.rotation.z, targetTiltZ, tiltLerp);
    }

    // Scroll offset on GPU texture coordinates (0.0% CPU usage)
    const activeTexture = textureRef.current;
    if (activeTexture) {
      const scrollBoost = scrollProgress * 0.04;
      activeTexture.offset.x += dt * (0.016 + scrollBoost);
      activeTexture.offset.y += dt * (0.011 + scrollBoost * 0.65) * (repeatYRef.current / repeatX);
    }

    // Atmospheric hover tint color lerp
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
      position={[0, 0, -10.5]}
      rotation={[0, 0, -0.025]}
    >
      <planeGeometry args={[120, 90]} />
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
// 3. Camera Director (Keeps camera locked straight at origin for flat wall)
// ---------------------------------------------------------------------------
function CameraDirector() {
  const { camera } = useThree();
  useEffect(() => {
    camera.position.set(0, 0, 5.0);
    camera.lookAt(0, 0, 0);
  }, [camera]);
  return null;
}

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
// 4. Master 3D Canvas Scene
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
  rimColor = '#E61E32',
  isExploded: _isExploded,
}) => {
  const profile = useGpuProfile();
  const isPopupOpen = useIsAnyPopupOpen();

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
        camera={{ position: [0, 0, 5.0], fov: 45, near: 0.1, far: 250 }}
      >
        <SceneVisibilityWatcher />
        <ambientLight intensity={2.2} />
        <directionalLight position={[2, 5, 8]} intensity={3.8} color="#fff5eb" />
        <directionalLight position={[-4, 3, -4]} intensity={3.0} color={rimColor} />
        <pointLight position={[0, 2, 4]} intensity={2.5} color="#ffffff" />

        <FlatMangaBackground
          scrollProgress={scrollProgress}
          tintColor={tintColor}
        />

        <CameraDirector />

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
