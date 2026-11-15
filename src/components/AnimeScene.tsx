import React, { useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLOBAL_TEXTURE_CACHE } from '../utils/assetCache';
import { getResolvedBackgroundPanels, CUSTOM_PANEL_URLS, IMAGE_TINY_PREVIEWS } from '../config/siteConfig';
import { useSiteData } from '../context/SiteDataContext';
import { useGpuProfile } from '../utils/gpuTier';
import { useIsAnyPopupOpen } from './PopupWebGLBackdrop';
import { useLockedScreenHeight } from '../utils/useLockedScreenHeight';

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
    const actualRowH = rIdx === NUM_ROWS - 1 ? S - gutter - curY : rowH;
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
    sy = (imgH - sh) * 0.28; // Keep upper-center character faces in frame
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

// Pre-cached 1-tile halftone pattern (replaces 16,384 CPU arc() calls with 14 fillRects)
function createHalftonePattern(ctx: CanvasRenderingContext2D, scale: number): CanvasPattern | null {
  const spacing = Math.max(12, Math.round(16 * scale));
  const tile = document.createElement('canvas');
  tile.width = spacing;
  tile.height = spacing;
  const tCtx = tile.getContext('2d');
  if (!tCtx) return null;

  tCtx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  tCtx.beginPath();
  tCtx.arc(spacing * 0.38, spacing * 0.38, Math.max(1.1, 1.6 * scale), 0, Math.PI * 2);
  tCtx.fill();

  return ctx.createPattern(tile, 'repeat');
}

function drawSlotClean(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  slot: { x: number; y: number; w: number; h: number },
  sIdx: number,
  panelUrls: string[],
  halftonePattern: CanvasPattern | null,
  scale: number
) {
  const { x: sx, y: sy, w: sw, h: sh } = slot;

  ctx.save();
  ctx.beginPath();
  ctx.rect(sx, sy, sw, sh);
  ctx.clip();

  // Raw artwork draw (grayscale + contrast + crimson grading runs on GPU shader, fixing iOS Safari!)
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
      pGrad.addColorStop(0, '#141420');
      pGrad.addColorStop(1, '#0A0A10');
      ctx.fillStyle = pGrad;
      ctx.fillRect(sx, sy, sw, sh);
    }
  }

  // Fast pattern halftone overlay
  if (halftonePattern) {
    ctx.fillStyle = halftonePattern;
    ctx.fillRect(sx, sy, sw, sh);
  }

  // Subtle inner panel vignette
  const vigGrad = ctx.createRadialGradient(
    sx + sw * 0.5,
    sy + sh * 0.5,
    Math.min(sw, sh) * 0.28,
    sx + sw * 0.5,
    sy + sh * 0.5,
    Math.max(sw, sh) * 0.75
  );
  vigGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vigGrad.addColorStop(1, 'rgba(0, 0, 0, 0.58)');
  ctx.fillStyle = vigGrad;
  ctx.fillRect(sx, sy, sw, sh);

  ctx.restore();

  // Crisp 2px panel border
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 65, 85, 0.28)';
  ctx.lineWidth = Math.max(1.5, 2 * scale);
  ctx.strokeRect(sx, sy, sw, sh);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 2. GPU Manga Wall Shader (iOS-Safe Desaturation, Crimson Grade & Vignette)
// ---------------------------------------------------------------------------
const WALL_VERTEX_SHADER = `
  precision highp float;
  varying vec2 vUv;
  varying vec4 vClipPos;

  void main() {
    vUv = uv;
    vClipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = vClipPos;
  }
`;

const WALL_FRAGMENT_SHADER = `
  precision highp float;
  uniform sampler2D uMap;
  uniform vec2 uRepeat;
  uniform vec2 uOffset;
  uniform vec3 uTintColor;
  uniform vec3 uRimColor;
  uniform vec2 uPointer;
  uniform float uAspect;
  varying vec2 vUv;
  varying vec4 vClipPos;

  void main() {
    vec2 tiledUv = vUv * uRepeat + uOffset;
    vec3 raw = texture2D(uMap, tiledUv).rgb;

    // 1. Hardware Rec.709 desaturation + S-curve manga ink contrast:
    float luma = dot(raw, vec3(0.2126, 0.7152, 0.0722));
    float ink = smoothstep(0.06, 0.88, luma);
    vec3 mono = mix(raw, vec3(ink), 0.88) * 0.76;

    // 2. Crimson manga multiply + dynamic hover tint (Softened & widened 3x):
    vec3 crimsonBase = vec3(0.76, 0.09, 0.16);
    vec3 gradeColor = mix(crimsonBase, uTintColor, 0.10);
    vec3 col = mono * gradeColor * 1.15;

    // 3. Wide, soft ambient cursor glow (3x radius, 65% less intensity):
    vec2 screenP = vClipPos.xy / max(vClipPos.w, 0.0001);
    float cursorDist = length((screenP - uPointer) * vec2(uAspect, 1.0));
    float cursorCore = exp(-cursorDist * cursorDist * 0.50);
    float cursorHalo = exp(-cursorDist * cursorDist * 0.15);

    // Subtle ambient reveal & soft crimson warmth:
    vec3 revealTint = mix(gradeColor * 1.05, vec3(0.95, 0.90, 0.85), 0.18);
    col += col * (cursorHalo * 0.22) + revealTint * ink * (cursorCore * 0.07 + cursorHalo * 0.025);

    // Subtle directional rim accent:
    float rimGlow = smoothstep(-0.3, 1.1, -screenP.x * 0.7 + screenP.y * 0.5) * 0.12;
    col += uRimColor * ink * rimGlow;

    // 4. Screen-edge vignette gently lifted by the ambient glow:
    float vigDist = length(screenP * vec2(0.82, 0.95));
    float baseVignette = smoothstep(1.55, 0.42, vigDist);
    float effectiveVignette = clamp(baseVignette + cursorHalo * 0.28, 0.0, 1.0);
    col = mix(vec3(0.02, 0.02, 0.032), col, mix(0.45, 1.0, effectiveVignette));

    gl_FragColor = vec4(col, 1.0);
  }
`;

// ---------------------------------------------------------------------------
// 3. Single Flat Full-Screen Endless Scrolling Background Plane
// ---------------------------------------------------------------------------
interface FlatMangaBackgroundProps {
  scrollProgress: number;
  tintColor: string;
  rimColor: string;
}

function FlatMangaBackground({
  scrollProgress,
  tintColor = '#8A0814',
  rimColor = '#E61E32',
}: FlatMangaBackgroundProps) {
  const profile = useGpuProfile();
  const { data, themeColors } = useSiteData();
  const { gl } = useThree();

  const steadyWallTint = themeColors?.wallTint || '#8A0814';

  const meshRef = useRef<THREE.Mesh>(null);
  const textureRef = useRef<THREE.CanvasTexture | null>(null);
  const paintedKeyRef = useRef<string>('');
  const pointerRef = useRef({ x: 0, y: 0 });

  // Pre-allocated scratch colors & vectors (zero per-frame GC allocations)
  const scratchTint = useRef(new THREE.Color(steadyWallTint));
  const scratchRim = useRef(new THREE.Color(rimColor || '#E61E32'));

  const PLANE_W = 120;
  const PLANE_H = 90;
  const WALL_DIST = 10.5;

  const fovRad = THREE.MathUtils.degToRad(45);
  const visibleH = 2 * WALL_DIST * Math.tan(fovRad / 2);
  const referenceVisibleW = visibleH * 1.778;
  const repeatX = PLANE_W / (referenceVisibleW / 1.16);
  const repeatYRef = useRef<number>((PLANE_H / PLANE_W) * repeatX);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const rect = gl.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerRef.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [gl]);

  // Strict Power-of-Two 2048 x 2048 canvas dimension for crisp mipmapped texture
  const S = 2048;

  // Initial Placeholder Texture (Frame 0: painted instantly so preloader never stalls)
  const initialTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#050508';
    ctx.fillRect(0, 0, 64, 64);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    textureRef.current = tex;

    if (typeof window !== 'undefined') {
      (window as any).__WALL_PAINTED = true;
      (window as any).__FBX_READY = true;
    }
    return tex;
  }, []);

  // Single ShaderMaterial instance
  const wallMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: WALL_VERTEX_SHADER,
      fragmentShader: WALL_FRAGMENT_SHADER,
      toneMapped: false,
      uniforms: {
        uMap: { value: initialTexture },
        uRepeat: { value: new THREE.Vector2(repeatX, repeatYRef.current) },
        uOffset: { value: new THREE.Vector2(0, 0) },
        uTintColor: { value: new THREE.Color(steadyWallTint) },
        uRimColor: { value: new THREE.Color(rimColor || '#E61E32') },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uAspect: { value: 1.778 },
      },
      depthWrite: false,
      depthTest: false,
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      wallMaterial.dispose();
    };
  }, [wallMaterial]);

  // Re-flag texture upload if WebGL context is restored
  useEffect(() => {
    const canvasEl = gl.domElement;
    const onRestored = () => {
      if (textureRef.current) {
        textureRef.current.needsUpdate = true;
      }
    };
    canvasEl.addEventListener('webglcontextrestored', onRestored, false);
    return () => canvasEl.removeEventListener('webglcontextrestored', onRestored);
  }, [gl]);

  const sitePanels = data?.backgroundWall?.panels;

  // Load images and paint the Power-of-Two Bento Canvas Texture
  useEffect(() => {
    let isCancelled = false;
    const rawUrls =
      Array.isArray(sitePanels) && sitePanels.length > 0
        ? sitePanels
        : typeof __PUBLIC_PANEL_IMAGES__ !== 'undefined' && __PUBLIC_PANEL_IMAGES__.length > 0
        ? __PUBLIC_PANEL_IMAGES__
        : CUSTOM_PANEL_URLS.length > 0
        ? CUSTOM_PANEL_URLS
        : getResolvedBackgroundPanels();

    // Enforce Strict Manga Wall Panels Cap: Min 6, Max 48
    let panelUrls = rawUrls.slice(0, 48);
    if (panelUrls.length < 6 && panelUrls.length > 0) {
      const orig = [...panelUrls];
      while (panelUrls.length < 6) {
        panelUrls = [...panelUrls, ...orig].slice(0, 6);
      }
    }

    const gutter = 18;
    const scale = 1.0;

    const loadImages = async () => {
      const currentKey = panelUrls.join('|') + `_${S}`;
      if (
        paintedKeyRef.current === currentKey &&
        textureRef.current &&
        textureRef.current !== initialTexture
      ) {
        return;
      }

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
            img.decoding = 'async';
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
      canvas.width = 2048;
      canvas.height = 2048;
      const ctx = canvas.getContext('2d')!;

      ctx.fillStyle = '#050508';
      ctx.fillRect(0, 0, 2048, 2048);

      const halftonePattern = createHalftonePattern(ctx, scale);

      slots.forEach((slot, sIdx) => {
        drawSlotClean(ctx, slot.img, slot, sIdx, panelUrls, halftonePattern, scale);
      });

      const repeatY = (PLANE_H / PLANE_W) * repeatX;
      repeatYRef.current = repeatY;

      const newTexture = new THREE.CanvasTexture(canvas);
      newTexture.wrapS = THREE.RepeatWrapping;
      newTexture.wrapT = THREE.RepeatWrapping;
      newTexture.generateMipmaps = true;
      newTexture.minFilter = THREE.LinearMipmapLinearFilter;
      newTexture.magFilter = THREE.LinearFilter;
      newTexture.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
      newTexture.needsUpdate = true;

      paintedKeyRef.current = currentKey;

      if (textureRef.current && textureRef.current !== initialTexture) {
        textureRef.current.dispose();
      }
      textureRef.current = newTexture;

      wallMaterial.uniforms.uMap.value = newTexture;
      wallMaterial.uniforms.uRepeat.value.set(repeatX, repeatY);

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
    };
  }, [gl, S, repeatX, sitePanels, wallMaterial, initialTexture]);

  useEffect(() => {
    return () => {
      if (textureRef.current && textureRef.current !== initialTexture) {
        textureRef.current.dispose();
      }
      initialTexture.dispose();
    };
  }, [initialTexture]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.033);
    const lerpAlpha = 1.0 - Math.exp(-6.0 * dt);

    if (meshRef.current) {
      meshRef.current.position.set(
        state.camera.position.x,
        state.camera.position.y,
        state.camera.position.z - 10.5
      );

      const pointerX = pointerRef.current.x;
      const pointerY = pointerRef.current.y;
      const targetTiltX = THREE.MathUtils.clamp(-scrollProgress * 0.08 + 0.04 - pointerY * 0.035, -0.085, 0.085);
      const targetTiltY = THREE.MathUtils.clamp(Math.sin(scrollProgress * Math.PI) * 0.07 + pointerX * 0.045, -0.095, 0.095);
      const targetTiltZ = -0.025;

      const tiltLerp = 1.0 - Math.exp(-4.5 * dt);
      meshRef.current.rotation.x = THREE.MathUtils.lerp(meshRef.current.rotation.x, targetTiltX, tiltLerp);
      meshRef.current.rotation.y = THREE.MathUtils.lerp(meshRef.current.rotation.y, targetTiltY, tiltLerp);
      meshRef.current.rotation.z = THREE.MathUtils.lerp(meshRef.current.rotation.z, targetTiltZ, tiltLerp);
    }

    // Wrap UV offset modulo 1.0 so floating-point precision never degrades on mobile GPUs
    const scrollBoost = scrollProgress * 0.03;
    const uOffset = wallMaterial.uniforms.uOffset.value;
    uOffset.x = (uOffset.x + dt * 0.014 + scrollBoost * dt) % 1.0;
    uOffset.y = (uOffset.y + dt * 0.009 + scrollBoost * 0.65 * dt) % 1.0;

    // Zero-GC color & pointer uniform interpolation (steady crimson/obsidian wall theme permanently)
    scratchTint.current.set(steadyWallTint);
    wallMaterial.uniforms.uTintColor.value.lerp(scratchTint.current, lerpAlpha);

    scratchRim.current.set(rimColor || '#E61E32');
    wallMaterial.uniforms.uRimColor.value.lerp(scratchRim.current, lerpAlpha);

    wallMaterial.uniforms.uPointer.value.x = THREE.MathUtils.lerp(
      wallMaterial.uniforms.uPointer.value.x,
      pointerRef.current.x,
      lerpAlpha
    );
    wallMaterial.uniforms.uPointer.value.y = THREE.MathUtils.lerp(
      wallMaterial.uniforms.uPointer.value.y,
      pointerRef.current.y,
      lerpAlpha
    );
    wallMaterial.uniforms.uAspect.value = state.viewport.aspect || (gl.domElement.clientWidth / Math.max(gl.domElement.clientHeight, 1));
  });

  return (
    <mesh
      ref={meshRef}
      material={wallMaterial}
      position={[0, 0, -10.5]}
      rotation={[0, 0, -0.025]}
      frustumCulled={false}
    >
      <planeGeometry args={[120, 90]} />
    </mesh>
  );
}

// ---------------------------------------------------------------------------
// 4. Camera Director & Visibility Watcher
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
// 5. Master 3D Canvas Scene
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
  const lockedHeight = useLockedScreenHeight();

  return (
    <div
      style={{
        position: 'fixed',
        top: '-140px',
        left: '-10px',
        width: 'calc(100vw + 20px)',
        height: `${lockedHeight}px`,
        pointerEvents: 'none',
        transform: 'translateZ(0)',
        WebkitTransform: 'translateZ(0)',
        backgroundColor: '#050508',
        zIndex: 1,
      }}
      className="will-change-transform"
    >
      <Canvas
        frameloop={isPopupOpen ? 'never' : 'always'}
        shadows={false}
        dpr={[1.25, 2.0]}
        performance={{ min: 0.5 }}
        style={{ pointerEvents: 'none', touchAction: 'pan-y' }}
        gl={{
          antialias: false,
          powerPreference: 'high-performance',
          stencil: false,
          depth: false,
          alpha: false,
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

        <FlatMangaBackground
          scrollProgress={scrollProgress}
          tintColor={tintColor}
          rimColor={rimColor}
        />

        <CameraDirector />
      </Canvas>
    </div>
  );
};
