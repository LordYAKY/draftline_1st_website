import React, { useRef, useState, useEffect, Suspense, useMemo, Component, ReactNode, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { X } from 'lucide-react';
import gsap from 'gsap';
import { GLOBAL_TEXTURE_CACHE, getTinyPreviewTexture } from '../utils/assetCache';
import { CUSTOM_WHEEL_URLS, GROUNDED_WHEEL_DESCRIPTIONS } from '../config/siteConfig';
import { PopupWebGLBackdrop, setSharedBackdropReveal, usePopup3DTilt, useIsAnyPopupOpen } from './PopupWebGLBackdrop';
import { useSiteData } from '../context/SiteDataContext';
import { useGpuProfile } from '../utils/gpuTier';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class SafeCanvasBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(err: any) {
    console.warn('Single Wheel Canvas caught error:', err);
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

export interface FloatingCardData {
  id: number;
  title: string;
  description: string;
  image: string;
  accent: string;
  isBlank?: boolean;
}

declare const __PUBLIC_WHEEL_IMAGES__: string[];

const rawWheelImages =
  typeof __PUBLIC_WHEEL_IMAGES__ !== 'undefined' && __PUBLIC_WHEEL_IMAGES__.length > 0
    ? __PUBLIC_WHEEL_IMAGES__
    : CUSTOM_WHEEL_URLS;

const wheelImageCount = rawWheelImages.length;
export const TOTAL_CARDS = wheelImageCount;
export const VISIBLE_SLOTS = wheelImageCount <= 24 ? Math.max(8, wheelImageCount) : 22;

const defaultWheelAccents = [
  '#FF1E38',
  '#FF6B00',
  '#FFB800',
  '#00E5FF',
  '#00F59B',
  '#A855F7',
  '#38BDF8',
];

export const WHEEL_ITEMS: FloatingCardData[] = rawWheelImages.map((imgUrl, i) => {
  const filename = imgUrl.split('/').pop()?.split('.')[0] || `Artwork #${i + 1}`;
  const cleanTitle = decodeURIComponent(filename).replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    id: i,
    title: cleanTitle || `Artwork #${i + 1}`,
    description: GROUNDED_WHEEL_DESCRIPTIONS[i % GROUNDED_WHEEL_DESCRIPTIONS.length],
    accent: defaultWheelAccents[i % defaultWheelAccents.length],
    image: imgUrl,
    isBlank: false,
  };
});

export const CARDS_DATA = WHEEL_ITEMS;

// =============================================================================
// 3D FILM-STRIP INERTIA BEND & ANALYTICAL 3D GLASS BULGE VERTEX SHADER
// =============================================================================
const CARD_VERTEX_SHADER = `
  uniform float uTime;
  uniform float uHover;
  uniform float uWheelVelocity;
  uniform vec2 uMouseUv;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  void main() {
    vUv = uv;
    vec3 pos = position;

    float cx = uv.x - 0.5;
    float cy = uv.y - 0.5;
    float sinU = sin(uv.x * 3.14159265);
    float sinV = sin(uv.y * 3.14159265);

    // 1. Cylindrical orbital wrap + subtle curved glass lens profile:
    float orbitalWrap = -cx * cx * 0.14;
    float arch = sinU * sinV * 0.05;

    // 2. 3D Film-Strip Inertia Curl when scrolling the wheel:
    float inertia = sinV * cx * uWheelVelocity * 1.8;
    float flutter = sin(uv.x * 5.0 + uTime * 6.0) * abs(uWheelVelocity) * 0.10;

    // 3. Localized 3D Magnetic Bulge right under the mouse cursor (uMouseUv):
    vec2 dUv = uv - uMouseUv;
    float distSq = dot(dUv, dUv);
    float bulgeGauss = exp(-distSq * 10.0) * uHover;
    float cursorBulge = bulgeGauss * 0.11;

    // 4. 3D Tilt toward cursor on hover:
    float tilt = (dUv.x + dUv.y) * uHover * -0.06;

    pos.z += orbitalWrap + arch + inertia + flutter + cursorBulge + tilt;

    // Analytical partial derivatives dz/du & dz/dv for true 3D glass normals:
    float dzdu = -0.28 * cx
                 + 3.14159 * cos(uv.x * 3.14159) * sinV * 0.05
                 + sinV * uWheelVelocity * 1.8
                 - 20.0 * dUv.x * bulgeGauss * 0.11
                 - 0.06 * uHover;

    float dzdv = 3.14159 * sinU * cos(uv.y * 3.14159) * 0.05
                 + 3.14159 * cos(uv.y * 3.14159) * cx * uWheelVelocity * 1.8
                 - 20.0 * dUv.y * bulgeGauss * 0.11
                 - 0.06 * uHover;

    vec3 localNormal = normalize(vec3(-dzdu, -dzdv, 1.0));
    vNormalView = normalize(normalMatrix * localNormal);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    vViewPos = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

// =============================================================================
// LIQUID CURSOR RIPPLE, 3D SPECULAR GLINT & EXTENSION-FREE SDF ROUNDED CORNERS
// =============================================================================
const CARD_FRAGMENT_SHADER = `
  precision mediump float;
  uniform sampler2D uTex;
  uniform float uTime;
  uniform float uHover;
  uniform float uWheelVelocity;
  uniform float uDepthNorm;
  uniform vec2 uMouseUv;
  uniform vec3 uAccentColor;
  uniform float uIsBlank;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  float roundedBoxSDF(vec2 p, vec2 halfSize, float radius) {
    vec2 q = abs(p) - halfSize + radius;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
  }

  void main() {
    // Aspect-corrected rounded corners (no fwidth extension required)
    vec2 aspectUv = (vUv - 0.5) * vec2(1.6, 1.0);
    float cornerDist = roundedBoxSDF(aspectUv, vec2(0.8, 0.5), 0.045);
    float cornerAlpha = smoothstep(0.008, -0.008, cornerDist);
    if (cornerAlpha < 0.01) discard;

    if (uIsBlank > 0.5) {
      float borderMask = smoothstep(-0.025, -0.004, cornerDist);
      vec3 blankCol = mix(vec3(0.035, 0.035, 0.05), vec3(0.12, 0.12, 0.16), borderMask * 0.5);
      gl_FragColor = vec4(blankCol, 0.45 * cornerAlpha);
      return;
    }

    // 1. 3D Interior Window Parallax:
    vec2 parallaxOffset = (uMouseUv - 0.5) * uHover * 0.035;
    vec2 uv = (vUv - 0.5) * (1.0 - 0.06 * uHover) + 0.5 + parallaxOffset;

    // 2. Interactive Liquid Ripple radiating from cursor position:
    vec2 toCursor = uv - uMouseUv;
    float d = length(toCursor);
    if (uHover > 0.005) {
      float ripple = sin(d * 32.0 - uTime * 9.0) * exp(-d * 6.5) * uHover * 0.018;
      uv += normalize(toCursor + 0.0001) * ripple;
    }

    // 3. Motion + Hover RGB Chromatic Dispersion & Back-Arc Softness:
    float chromaShift = abs(uWheelVelocity) * 0.04 + uHover * 0.004 + (1.0 - uDepthNorm) * 0.003;
    float dofOffset = (1.0 - smoothstep(0.3, 0.85, uDepthNorm)) * 0.0045;
    float totalShift = chromaShift + dofOffset;

    vec3 col;
    if (totalShift < 0.0005) {
      col = texture2D(uTex, uv).rgb;
    } else {
      col.r = texture2D(uTex, uv + vec2(totalShift, 0.0)).r;
      col.g = texture2D(uTex, uv + vec2(0.0, dofOffset)).g;
      col.b = texture2D(uTex, uv - vec2(chromaShift, dofOffset)).b;
    }

    // 4. 3D Specular Highlight from Deformed Glass Bulge + Fresnel Rim:
    vec3 viewDir = normalize(vViewPos);
    vec3 lightDir = normalize(vec3(uMouseUv.x - 0.5, uMouseUv.y - 0.5, 0.85));
    vec3 halfVec = normalize(lightDir + viewDir);
    float spec = pow(max(dot(normalize(vNormalView), halfVec), 0.0), 28.0);
    float fresnel = pow(1.0 - max(dot(normalize(vNormalView), viewDir), 0.0), 3.0);

    vec3 foilColor = mix(vec3(1.0, 0.92, 0.82), uAccentColor, 0.45);
    col += foilColor * (spec * (0.18 + uHover * 0.35) + fresnel * 0.14);

    // 5. Atmospheric depth tint for cards on the deep back arc:
    col = mix(vec3(0.08, 0.05, 0.06), col, smoothstep(0.0, 1.0, uDepthNorm * 0.8 + 0.2));

    // 6. Crisp glowing edge frame tracking cursor proximity:
    float borderMask = smoothstep(-0.024, -0.004, cornerDist);
    float cursorEdgeGlow = exp(-d * 2.2) * uHover + 0.35;
    col = mix(col, mix(uAccentColor, vec3(1.0), uHover * 0.5), borderMask * cursorEdgeGlow);

    gl_FragColor = vec4(col, cornerAlpha);
  }
`;

// =============================================================================
// MILKY WAY GALAXY VORTEX SHADER (3D Bumped-Out Core + Outward Scroll Wave)
// =============================================================================
const VORTEX_VERTEX_SHADER = `
  attribute vec4 aParams; // [u, v, radialSeed, sizeSeed]
  uniform float uOrbSpin;
  uniform float uWaveSpread;
  uniform float uCardHover;
  uniform float uHoveredTheta;
  uniform float uPixelRatio;
  varying float vRadiusNorm;
  varying float vAlpha;
  varying float vDepthCue;
  varying float vIsCore;

  void main() {
    float u = aParams.x;
    float v = aParams.y;
    float radialSeed = aParams.z;
    float sizeSeed = aParams.w;

    // 1. 45% Inner Core + 55% Flat Spiral Disc:
    float isCoreWave = step(0.55, radialSeed);
    vIsCore = isCoreWave;

    float baseR;
    float effR;
    if (isCoreWave > 0.5) {
      float coreSeed = max((radialSeed - 0.55) / 0.45, 0.0001);
      baseR = 0.02 + 0.34 * pow(coreSeed, 0.65);
      float waveOutR = 0.18 + 0.82 * pow(coreSeed, 0.75);
      effR = mix(baseR, waveOutR, smoothstep(0.0, 1.0, uWaveSpread));
    } else {
      float discSeed = max(radialSeed / 0.55, 0.0001);
      baseR = 0.16 + 0.84 * pow(discSeed, 0.78);
      effR = baseR;
    }

    // 2. Pure unidirectional spiral rotation:
    float armOffset = floor(sizeSeed * 2.0) * 3.14159;
    float spiralAngle = u * 6.28318 + armOffset - log(baseR + 0.08) * 2.2;
    float theta = spiralAngle + uOrbSpin * mix(1.15, 0.48, baseR);

    // 3. Steady vertical profile:
    float coreBumpHeight = exp(-baseR * baseR * 12.0) * 0.32;
    float flatDiscHeight = 0.065 * (1.0 - effR * 0.4);
    float totalThickness = coreBumpHeight + flatDiscHeight;

    float verticalDist = (v - 0.5) * 2.0;
    float discY = verticalDist * abs(verticalDist) * totalThickness;

    // 4. Subtle tidal reach toward hovered card:
    float angleDiff = atan(sin(theta - uHoveredTheta), cos(theta - uHoveredTheta));
    float hoverAlignment = exp(-angleDiff * angleDiff * 3.5) * uCardHover;
    float pullR = effR + hoverAlignment * 0.14 * smoothstep(0.2, 0.9, effR);

    float discX = sin(theta) * pullR * 1.76;
    float discZ = cos(theta) * pullR * 1.44;

    // 5. Tilt along the wheel's exact 0.3805 rad inclination:
    float inc = 0.3805;
    vec3 pos;
    pos.x = discX;
    pos.y = discY * cos(inc) - discZ * sin(inc);
    pos.z = discY * sin(inc) + discZ * cos(inc);

    vRadiusNorm = clamp(pullR, 0.0, 1.0);
    vDepthCue = clamp((discZ / 1.44) * 0.5 + 0.5, 0.0, 1.0);

    float armDensity = 0.72 + 0.28 * cos(u * 12.566);
    float outerFade = smoothstep(1.04, 0.72, pullR);
    float coreBoost = mix(0.68, 0.92, isCoreWave * (1.0 - pullR));
    vAlpha = armDensity * outerFade * coreBoost * (1.0 + hoverAlignment * 0.35);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float depthScale = mix(0.68, 1.28, vDepthCue);
    float ptSize = mix(36.0, 16.0, vRadiusNorm) * (0.55 + sizeSeed * 0.75) * depthScale * (1.0 + hoverAlignment * 0.22);
    gl_PointSize = min(ptSize * uPixelRatio * (1.0 / max(-mvPosition.z, 1.0)), 44.0 * uPixelRatio);
  }
`;

const VORTEX_FRAGMENT_SHADER = `
  precision mediump float;
  uniform float uWaveSpread;
  uniform float uAlphaMultiplier;
  varying float vRadiusNorm;
  varying float vAlpha;
  varying float vDepthCue;
  varying float vIsCore;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;

    float core = smoothstep(0.16, 0.0, d);
    float halo = exp(-d * d * 9.5) * smoothstep(0.5, 0.02, d);

    vec3 bulgeGold = vec3(1.0, 0.92, 0.74);
    vec3 armAmber = vec3(1.0, 0.44, 0.12);
    vec3 outerCrimson = vec3(0.86, 0.10, 0.22);

    vec3 col = mix(bulgeGold, armAmber, smoothstep(0.0, 0.42, vRadiusNorm));
    col = mix(col, outerCrimson, smoothstep(0.38, 1.0, vRadiusNorm));
    col += vec3(1.0, 0.97, 0.90) * core * (0.45 + 0.35 * vIsCore);

    col *= mix(0.62, 1.15, vDepthCue);

    float scrollBrightness = 1.0 + uWaveSpread * 0.38;
    float scrollAlphaBoost = 1.0 + uWaveSpread * 0.24;
    col *= scrollBrightness;

    gl_FragColor = vec4(col, (halo * 0.72 + core * 0.52) * vAlpha * scrollAlphaBoost * mix(0.65, 1.0, vDepthCue) * uAlphaMultiplier);
  }
`;

function InkEmberVortex({
  wheelAngleRef,
  wheelVelocityRef,
  hoveredCardIndexRef,
  visibleSlots,
  isMobile = false,
  isVisible = true,
}: {
  wheelAngleRef: React.MutableRefObject<number>;
  wheelVelocityRef: React.MutableRefObject<number>;
  hoveredCardIndexRef?: React.MutableRefObject<number | null>;
  visibleSlots: number;
  isMobile?: boolean;
  isVisible?: boolean;
}) {
  const profile = useGpuProfile();
  const pointsRef = useRef<THREE.Points>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const orbSpinRef = useRef(0.0);
  const waveSpreadRef = useRef(0.0);
  const cardHoverRef = useRef(0.0);
  const hoveredThetaRef = useRef(0.0);

  const count = profile.isLowEndOrIntelHD ? 1500 : isMobile ? 1800 : 4200;

  const [positions, params] = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const par = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = 0;
      pos[i * 3 + 1] = 0;
      pos[i * 3 + 2] = 0;

      par[i * 4] = Math.random();
      par[i * 4 + 1] = Math.random();
      par[i * 4 + 2] = Math.random();
      par[i * 4 + 3] = Math.random();
    }
    return [pos, par];
  }, [count]);

  const uniforms = useMemo(
    () => ({
      uOrbSpin: { value: 0 },
      uWaveSpread: { value: 0 },
      uCardHover: { value: 0 },
      uHoveredTheta: { value: 0 },
      uAlphaMultiplier: { value: profile.isLowEndOrIntelHD ? 1.35 : 1.0 },
      uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    if (matRef.current) {
      matRef.current.uniforms.uAlphaMultiplier.value = profile.isLowEndOrIntelHD ? 1.35 : 1.0;
    }
  }, [profile.isLowEndOrIntelHD]);

  useFrame((state, delta) => {
    if (!isVisible) return;
    const dt = Math.min(delta, 0.033);
    if (matRef.current) {
      const mat = matRef.current;

      if (!Number.isFinite(orbSpinRef.current)) orbSpinRef.current = 0;
      if (!Number.isFinite(waveSpreadRef.current)) waveSpreadRef.current = 0;
      if (!Number.isFinite(cardHoverRef.current)) cardHoverRef.current = 0;
      if (!Number.isFinite(hoveredThetaRef.current)) hoveredThetaRef.current = 0;

      const rawSpeed = wheelVelocityRef.current;
      const speed = Number.isFinite(rawSpeed) ? rawSpeed : 0;
      orbSpinRef.current = (orbSpinRef.current + dt * 0.10 + speed * 0.24) % 628.3185;

      const isHoveringPic = hoveredCardIndexRef ? hoveredCardIndexRef.current !== null : false;
      const targetHover = isHoveringPic ? 1.0 : 0.0;
      cardHoverRef.current = THREE.MathUtils.lerp(cardHoverRef.current, targetHover, 1.0 - Math.exp(-5.0 * dt));

      const finalWheelAngle = wheelAngleRef.current;
      if (isHoveringPic && hoveredCardIndexRef && hoveredCardIndexRef.current !== null) {
        const hoveredSlot = hoveredCardIndexRef.current;
        hoveredThetaRef.current = (hoveredSlot / Math.max(visibleSlots, 1)) * Math.PI * 2 + finalWheelAngle;
      }

      const targetWave = THREE.MathUtils.clamp(Math.abs(speed) * 7.5, 0.0, 0.75);
      waveSpreadRef.current = THREE.MathUtils.lerp(waveSpreadRef.current, targetWave, 1.0 - Math.exp(-1.4 * dt));

      mat.uniforms.uOrbSpin.value = orbSpinRef.current;
      mat.uniforms.uWaveSpread.value = waveSpreadRef.current;
      mat.uniforms.uCardHover.value = cardHoverRef.current;
      mat.uniforms.uHoveredTheta.value = hoveredThetaRef.current;
      mat.uniforms.uPixelRatio.value = state.viewport.dpr;
    }
  });

  return (
    <points
      ref={pointsRef}
      position={[0, -0.03, -0.7]}
      renderOrder={9300}
      raycast={() => null}
      frustumCulled={false}
    >
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={count}
          array={positions}
          itemSize={3}
        />
        <bufferAttribute
          attach="attributes-aParams"
          count={count}
          array={params}
          itemSize={4}
        />
      </bufferGeometry>
      <shaderMaterial
        ref={matRef}
        vertexShader={VORTEX_VERTEX_SHADER}
        fragmentShader={VORTEX_FRAGMENT_SHADER}
        uniforms={uniforms}
        transparent={true}
        depthTest={false}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

// 3D Card Slot with Shared Geometries (Updated by SingleWheelScene loop for zero GC churn)
function SingleWheelSlot({
  slotIdx,
  visibleSlots,
  totalItems,
  wheelItems,
  visualGeometry,
  hitGeometry,
  cardMeshesRef,
  hitMeshesRef,
  shaderMatRefs,
  targetMouseUvsRef,
  pendingInitTexturesRef,
  maxAnisotropy,
}: {
  slotIdx: number;
  visibleSlots: number;
  totalItems: number;
  wheelItems: FloatingCardData[];
  visualGeometry: THREE.PlaneGeometry;
  hitGeometry: THREE.PlaneGeometry;
  cardMeshesRef: React.MutableRefObject<(THREE.Mesh | null)[]>;
  hitMeshesRef: React.MutableRefObject<(THREE.Mesh | null)[]>;
  shaderMatRefs: React.MutableRefObject<(THREE.ShaderMaterial | null)[]>;
  targetMouseUvsRef: React.MutableRefObject<THREE.Vector2[]>;
  pendingInitTexturesRef: React.MutableRefObject<Set<THREE.Texture>>;
  maxAnisotropy: number;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const hitProxyRef = useRef<THREE.Mesh>(null);

  const initialItemIndex = slotIdx % totalItems;
  const initialCard = wheelItems[initialItemIndex] || wheelItems[0];

  const initialTex = useMemo(() => {
    return GLOBAL_TEXTURE_CACHE.get(initialCard.image) || getTinyPreviewTexture(initialCard.image);
  }, [initialCard.image]);

  const cardMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: CARD_VERTEX_SHADER,
      fragmentShader: CARD_FRAGMENT_SHADER,
      uniforms: {
        uTex: { value: initialTex },
        uIsBlank: { value: initialCard.isBlank ? 1.0 : 0.0 },
        uTime: { value: 0.0 },
        uHover: { value: 0.0 },
        uWheelVelocity: { value: 0.0 },
        uDepthNorm: { value: 0.0 },
        uMouseUv: { value: new THREE.Vector2(0.5, 0.5) },
        uAccentColor: { value: new THREE.Color(initialCard.accent) },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      cardMaterial.dispose();
    };
  }, [cardMaterial]);

  useEffect(() => {
    hitMeshesRef.current[slotIdx] = hitProxyRef.current;
    cardMeshesRef.current[slotIdx] = meshRef.current;
    shaderMatRefs.current[slotIdx] = cardMaterial;
    if (!targetMouseUvsRef.current[slotIdx]) {
      targetMouseUvsRef.current[slotIdx] = new THREE.Vector2(0.5, 0.5);
    }
    const initData = { slotIndex: slotIdx, itemIndex: initialItemIndex, card: initialCard };
    if (hitProxyRef.current) hitProxyRef.current.userData = initData;
    if (meshRef.current) meshRef.current.userData = initData;

    return () => {
      hitMeshesRef.current[slotIdx] = null;
      cardMeshesRef.current[slotIdx] = null;
      shaderMatRefs.current[slotIdx] = null;
    };
  }, [slotIdx, initialItemIndex, initialCard, cardMeshesRef, hitMeshesRef, shaderMatRefs, targetMouseUvsRef, cardMaterial]);

  // Preload mipmapped textures for all items assigned to this slot
  useEffect(() => {
    let isCancelled = false;
    for (let i = slotIdx; i < totalItems; i += visibleSlots) {
      const it = wheelItems[i];
      if (it?.image && !GLOBAL_TEXTURE_CACHE.has(it.image)) {
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        loader.load(it.image, (tex) => {
          if (isCancelled) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.generateMipmaps = true;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.anisotropy = Math.min(4, maxAnisotropy);
          tex.needsUpdate = true;
          GLOBAL_TEXTURE_CACHE.set(it.image, tex);
          pendingInitTexturesRef.current.add(tex);
        });
      }
    }
    return () => {
      isCancelled = true;
    };
  }, [slotIdx, totalItems, visibleSlots, wheelItems, pendingInitTexturesRef, maxAnisotropy]);

  return (
    <>
      {/* 2-triangle proxy mesh (hidden from render traversal, toggled on during raycast) */}
      <mesh ref={hitProxyRef} geometry={hitGeometry} visible={false}>
        <meshBasicMaterial transparent opacity={0} depthWrite={false} depthTest={false} />
      </mesh>

      {/* Shared subdivided visual card mesh with custom shader */}
      <mesh
        ref={meshRef}
        geometry={visualGeometry}
        material={cardMaterial}
        frustumCulled={false}
      />
    </>
  );
}

// 3D Scene containing the Dynamic Wheel Loop
function SingleWheelScene({
  hoveredCardIndexRef,
  isLightboxOpen,
  onSelectCard,
  wheelItems,
  visibleSlots,
  totalItems,
  sizeFactor,
  isVisible = true,
  isMobile = false,
}: {
  hoveredCardIndexRef: React.MutableRefObject<number | null>;
  isLightboxOpen: boolean;
  onSelectCard: (card: FloatingCardData) => void;
  wheelItems: FloatingCardData[];
  visibleSlots: number;
  totalItems: number;
  sizeFactor: number;
  isVisible?: boolean;
  isMobile?: boolean;
}) {
  const profile = useGpuProfile();
  const autoAngle = useRef(0);
  const currentScrollOffset = useRef(0);
  const targetScrollOffset = useRef(0);
  const prevAngle = useRef(0);
  const velocityRef = useRef(0);
  const currentAngleRef = useRef(0);

  const cardMeshesRef = useRef<(THREE.Mesh | null)[]>([]);
  const hitMeshesRef = useRef<(THREE.Mesh | null)[]>([]);
  const shaderMatRefs = useRef<(THREE.ShaderMaterial | null)[]>([]);
  const targetMouseUvsRef = useRef<THREE.Vector2[]>(
    Array.from({ length: visibleSlots }, () => new THREE.Vector2(0.5, 0.5))
  );
  const slotPosCacheRef = useRef<THREE.Vector3[]>([]);
  const slotScaleCacheRef = useRef<number[]>([]);
  const scratchTargetPos = useRef(new THREE.Vector3());
  const pendingInitTexturesRef = useRef<Set<THREE.Texture>>(new Set());

  const mouseNDC = useRef(new THREE.Vector2(-999, -999));
  const isPointerInBoundsRef = useRef(false);
  const hasMouseMovedRef = useRef(false);
  const prevHitSlotRef = useRef<number | null>(null);

  const { gl } = useThree();
  const maxAnisotropy = useMemo(() => gl.capabilities.getMaxAnisotropy(), [gl]);

  // Shared geometries across all visible slots
  const segments = profile.isLowEndOrIntelHD || isMobile ? 12 : 20;
  const visualGeometry = useMemo(
    () => new THREE.PlaneGeometry(0.64 * sizeFactor, 0.40 * sizeFactor, segments, segments),
    [sizeFactor, segments]
  );
  const hitGeometry = useMemo(
    () => new THREE.PlaneGeometry(0.64 * sizeFactor, 0.40 * sizeFactor, 1, 1),
    [sizeFactor]
  );

  useEffect(() => {
    return () => {
      visualGeometry.dispose();
      hitGeometry.dispose();
    };
  }, [visualGeometry, hitGeometry]);

  const wasTouchDraggedRef = useRef(false);
  const touchStartPosRef = useRef({ x: 0, y: 0 });

  // Touch-Swipe Support on 3D Wheel
  useEffect(() => {
    let lastTouchX = 0;
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        lastTouchX = e.touches[0].clientX;
        touchStartPosRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        wasTouchDraggedRef.current = false;
        const rect = gl.domElement.getBoundingClientRect();
        if (rect) {
          mouseNDC.current.x = ((e.touches[0].clientX - rect.left) / rect.width) * 2 - 1;
          mouseNDC.current.y = -((e.touches[0].clientY - rect.top) / rect.height) * 2 + 1;
        }
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0 && !isLightboxOpen) {
        hasMouseMovedRef.current = true;
        const touch = e.touches[0];
        const totalDeltaX = touch.clientX - touchStartPosRef.current.x;
        const totalDeltaY = touch.clientY - touchStartPosRef.current.y;
        const dist = Math.hypot(totalDeltaX, totalDeltaY);
        if (dist > 7) {
          wasTouchDraggedRef.current = true;
        }
        const deltaX = touch.clientX - lastTouchX;
        lastTouchX = touch.clientX;

        if (Math.abs(totalDeltaX) > Math.abs(totalDeltaY)) {
          targetScrollOffset.current += deltaX * -0.005;
        }
      }
    };
    const onTouchEnd = () => {
      setTimeout(() => {
        wasTouchDraggedRef.current = false;
      }, 100);
    };
    const dom = gl.domElement;
    dom.addEventListener('touchstart', onTouchStart, { passive: true });
    dom.addEventListener('touchmove', onTouchMove, { passive: true });
    dom.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      dom.removeEventListener('touchstart', onTouchStart);
      dom.removeEventListener('touchmove', onTouchMove);
      dom.removeEventListener('touchend', onTouchEnd);
    };
  }, [gl, isLightboxOpen]);

  // Enqueue initial cached textures for progressive 1-per-frame GPU upload
  useEffect(() => {
    wheelItems.forEach((item) => {
      const tex = GLOBAL_TEXTURE_CACHE.get(item.image);
      if (tex) {
        pendingInitTexturesRef.current.add(tex);
      }
    });
    if (typeof window !== 'undefined') {
      (window as any).__WHEEL_READY = true;
    }
  }, [wheelItems]);

  // Track canvas-normalized pointer coordinates
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      hasMouseMovedRef.current = true;
      const rect = gl.domElement.getBoundingClientRect();
      if (!rect) return;
      mouseNDC.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouseNDC.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      isPointerInBoundsRef.current =
        e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [gl]);

  // Single click listener on canvas (eliminates duplicate R3F mesh raycast clicks)
  useEffect(() => {
    const onCanvasClick = () => {
      if (isLightboxOpen) return;
      if (wasTouchDraggedRef.current) return;
      if (hoveredCardIndexRef.current !== null) {
        const slot = hoveredCardIndexRef.current;
        const mesh = hitMeshesRef.current[slot] || cardMeshesRef.current[slot];
        if (mesh && mesh.userData) {
          const item =
            (mesh.userData.card as FloatingCardData) ||
            (mesh.userData.itemIndex !== undefined ? wheelItems[mesh.userData.itemIndex] : wheelItems[slot]);
          if (item && !item.isBlank) onSelectCard(item);
        }
      }
    };
    const dom = gl.domElement;
    dom.addEventListener('click', onCanvasClick);
    return () => dom.removeEventListener('click', onCanvasClick);
  }, [gl, isLightboxOpen, onSelectCard, hoveredCardIndexRef, wheelItems]);

  // Intercept wheel scroll only when hovering a card
  useEffect(() => {
    const handleWindowWheel = (e: WheelEvent) => {
      if (hoveredCardIndexRef.current !== null && !isLightboxOpen) {
        hasMouseMovedRef.current = true;
        e.preventDefault();
        e.stopPropagation();
        const clamped = THREE.MathUtils.clamp(e.deltaY, -25, 25);
        targetScrollOffset.current += clamped * 0.0025;
      }
    };

    window.addEventListener('wheel', handleWindowWheel, { passive: false, capture: true });
    return () => {
      window.removeEventListener('wheel', handleWindowWheel, { capture: true } as any);
    };
  }, [hoveredCardIndexRef, isLightboxOpen]);

  // Consolidated Wheel Update, Raycaster & Progressive Texture Upload Loop
  useFrame((state, delta) => {
    if (!isVisible) return;
    const dt = Math.min(delta, 0.033);
    const lerpAlpha = 1.0 - Math.exp(-6.0 * dt);
    const hoverAlpha = 1.0 - Math.exp(-12.0 * dt);
    const uvAlpha = 1.0 - Math.exp(-8.0 * dt);

    // Progressive GPU texture upload: max 1 texture per frame to prevent main-thread spikes
    if (pendingInitTexturesRef.current.size > 0) {
      const nextTex = pendingInitTexturesRef.current.values().next().value;
      if (nextTex) {
        pendingInitTexturesRef.current.delete(nextTex);
        try {
          gl.initTexture(nextTex);
        } catch {}
      }
    }

    if (!Number.isFinite(autoAngle.current)) autoAngle.current = 0;
    if (!Number.isFinite(currentScrollOffset.current)) currentScrollOffset.current = 0;
    if (!Number.isFinite(targetScrollOffset.current)) targetScrollOffset.current = 0;
    if (!Number.isFinite(prevAngle.current)) prevAngle.current = 0;
    if (!Number.isFinite(velocityRef.current)) velocityRef.current = 0;
    if (!Number.isFinite(currentAngleRef.current)) currentAngleRef.current = 0;

    if (hoveredCardIndexRef.current === null && !isLightboxOpen) {
      autoAngle.current += dt * 0.06;
    }

    const diff = targetScrollOffset.current - currentScrollOffset.current;
    const step = THREE.MathUtils.clamp(diff * 0.08, -0.015, 0.015);
    currentScrollOffset.current += step;

    const currentTotalAngle = autoAngle.current + currentScrollOffset.current;
    currentAngleRef.current = currentTotalAngle;
    const angleDelta = (currentTotalAngle - prevAngle.current) / Math.max(dt, 0.001);
    prevAngle.current = currentTotalAngle;

    velocityRef.current = THREE.MathUtils.damp(velocityRef.current, angleDelta * 0.16, 7.0, dt);

    // Raycast against lightweight 2-triangle proxy meshes
    let hitSlot: number | null = null;
    const shouldRaycast =
      (hasMouseMovedRef.current || Math.abs(velocityRef.current) > 0.003) &&
      isPointerInBoundsRef.current &&
      !isLightboxOpen;

    if (shouldRaycast) {
      hasMouseMovedRef.current = false;
      state.raycaster.setFromCamera(mouseNDC.current, state.camera);
      const activeProxies: THREE.Mesh[] = [];
      for (let i = 0; i < visibleSlots; i++) {
        const proxy = hitMeshesRef.current[i];
        if (proxy) {
          proxy.visible = true;
          activeProxies.push(proxy);
        }
      }
      const hits = state.raycaster.intersectObjects(activeProxies, false);
      for (let i = 0; i < activeProxies.length; i++) {
        activeProxies[i].visible = false;
      }

      if (hits.length > 0) {
        hits.sort((a, b) => (b.object.renderOrder || 0) - (a.object.renderOrder || 0));
        hitSlot = hits[0].object.userData?.slotIndex ?? null;
        if (hitSlot !== null) {
          const cardData = hits[0].object.userData?.card || wheelItems[hitSlot];
          if (cardData?.isBlank) {
            hitSlot = null;
          }
        }
        const topHit = hits.find((h) => h.object.userData?.slotIndex === hitSlot);
        if (topHit?.uv && hitSlot !== null && targetMouseUvsRef.current[hitSlot]) {
          targetMouseUvsRef.current[hitSlot].copy(topHit.uv);
        }
      }
    }

    hoveredCardIndexRef.current = hitSlot;
    if (hitSlot !== prevHitSlotRef.current) {
      prevHitSlotRef.current = hitSlot;
      document.body.style.cursor = hitSlot !== null ? 'pointer' : 'auto';
    }

    const elapsedTime = state.clock.elapsedTime;
    const wheelVel = velocityRef.current;

    // Consolidated per-slot transform & uniform update (zero per-frame allocations)
    for (let i = 0; i < visibleSlots; i++) {
      const mesh = cardMeshesRef.current[i];
      const mat = shaderMatRefs.current[i];
      if (!mesh || !mat) continue;

      const targetHover = hitSlot === i ? 1.0 : 0.0;
      const currentHover = THREE.MathUtils.lerp(mat.uniforms.uHover.value, targetHover, hoverAlpha);
      mat.uniforms.uHover.value = currentHover;

      const targetUv = targetMouseUvsRef.current[i];
      if (targetUv) {
        mat.uniforms.uMouseUv.value.lerp(targetUv, uvAlpha);
      }

      const theta = (i / visibleSlots) * Math.PI * 2 + currentTotalAngle;
      const x = Math.sin(theta) * 2.32;
      const y = -Math.cos(theta) * 0.88;
      const z = Math.cos(theta) * 2.2 - 0.7;

      const depthNorm = THREE.MathUtils.clamp((z + 2.9) / 4.4, 0.0, 1.0);
      const baseScale = THREE.MathUtils.mapLinear(z, -2.9, 1.5, 0.46, 1.02);

      let itemIndex: number;
      if (totalItems <= 24) {
        itemIndex = i % totalItems;
      } else {
        const lap = Math.floor((theta + Math.PI) / (Math.PI * 2));
        itemIndex = ((i - lap * visibleSlots) % totalItems + totalItems) % totalItems;
      }
      const card = wheelItems[itemIndex] || wheelItems[0];

      if (!slotPosCacheRef.current[i]) {
        slotPosCacheRef.current[i] = new THREE.Vector3(x, y, z);
        slotScaleCacheRef.current[i] = baseScale;
      }

      const hoverLiftZ = z + 0.32 * currentHover;
      scratchTargetPos.current.set(x, y, hoverLiftZ);
      slotPosCacheRef.current[i].lerp(scratchTargetPos.current, lerpAlpha);
      mesh.position.copy(slotPosCacheRef.current[i]);

      const targetScaleVal = baseScale * (1.0 + 0.10 * currentHover);
      slotScaleCacheRef.current[i] = THREE.MathUtils.damp(slotScaleCacheRef.current[i], targetScaleVal, 8.0, dt);
      mesh.scale.setScalar(slotScaleCacheRef.current[i]);

      mesh.rotation.set(0, -Math.sin(theta) * 0.48, 0);
      mesh.renderOrder = Math.round((z + 10.0) * 1000) + (currentHover > 0.1 ? 50 : 0);
      mesh.userData = { slotIndex: i, itemIndex, card };
      mesh.updateMatrixWorld();

      const proxy = hitMeshesRef.current[i];
      if (proxy) {
        proxy.position.copy(mesh.position);
        proxy.scale.copy(mesh.scale);
        proxy.rotation.copy(mesh.rotation);
        proxy.renderOrder = mesh.renderOrder;
        proxy.userData = mesh.userData;
        proxy.updateMatrixWorld();
      }

      const activeTex = GLOBAL_TEXTURE_CACHE.get(card.image);
      if (activeTex && mat.uniforms.uTex.value !== activeTex) {
        mat.uniforms.uTex.value = activeTex;
      }
      mat.uniforms.uTime.value = elapsedTime;
      mat.uniforms.uWheelVelocity.value = wheelVel;
      mat.uniforms.uDepthNorm.value = depthNorm;
      mat.uniforms.uAccentColor.value.set(card.accent);
    }
  });

  return (
    <>
      <group
        position={[1.48, 0.34, 0]}
        rotation={[0, 0, -0.18]}
        scale={1.0}
      >
        <InkEmberVortex
          wheelAngleRef={currentAngleRef}
          wheelVelocityRef={velocityRef}
          hoveredCardIndexRef={hoveredCardIndexRef}
          visibleSlots={visibleSlots}
          isMobile={isMobile}
          isVisible={isVisible}
        />

        {Array.from({ length: visibleSlots }).map((_, slotIdx) => (
          <SingleWheelSlot
            key={slotIdx}
            slotIdx={slotIdx}
            visibleSlots={visibleSlots}
            totalItems={totalItems}
            wheelItems={wheelItems}
            visualGeometry={visualGeometry}
            hitGeometry={hitGeometry}
            cardMeshesRef={cardMeshesRef}
            hitMeshesRef={hitMeshesRef}
            shaderMatRefs={shaderMatRefs}
            targetMouseUvsRef={targetMouseUvsRef}
            pendingInitTexturesRef={pendingInitTexturesRef}
            maxAnisotropy={maxAnisotropy}
          />
        ))}
      </group>
    </>
  );
}

// -----------------------------------------------------------------------------
// FULL-BLEED 3D-TILTING SHOWCASE CARD
// -----------------------------------------------------------------------------
function WheelImageLightbox({
  card,
  onClose,
}: {
  card: FloatingCardData;
  onClose: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const revealObjRef = useRef({ val: 0 });
  const isClosingRef = useRef(false);
  const { tiltStyle, sheenStyle, handleMouseMove, handleMouseLeave } = usePopup3DTilt(2.0);

  const handleClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;

    gsap.killTweensOf(revealObjRef.current);
    if (cardRef.current) {
      gsap.killTweensOf(cardRef.current);
      gsap.to(cardRef.current, {
        opacity: 0,
        scale: 0.94,
        duration: 0.20,
        ease: 'power2.in',
      });
    }

    gsap.to(revealObjRef.current, {
      val: 0,
      duration: 0.28,
      delay: 0.14,
      ease: 'power3.inOut',
      onUpdate: () => setSharedBackdropReveal(revealObjRef.current.val),
      onComplete: () => {
        isClosingRef.current = false;
        onClose();
      },
    });
  }, [onClose]);

  useEffect(() => {
    isClosingRef.current = false;
    revealObjRef.current.val = 0;
    setSharedBackdropReveal(0);

    gsap.to(revealObjRef.current, {
      val: 1,
      duration: 0.34,
      ease: 'power3.out',
      onUpdate: () => setSharedBackdropReveal(revealObjRef.current.val),
    });

    const cardEl = cardRef.current;
    if (cardEl) {
      gsap.fromTo(
        cardEl,
        { opacity: 0, scale: 0.92, y: 16 },
        { opacity: 1, scale: 1.0, y: 0, duration: 0.36, delay: 0.28, ease: 'back.out(1.3)' }
      );
    }

    document.documentElement.classList.add('modal-lock');
    document.body.classList.add('modal-lock');
    const revealTarget = revealObjRef.current;
    return () => {
      gsap.killTweensOf(revealTarget);
      if (cardEl) gsap.killTweensOf(cardEl);
      document.documentElement.classList.remove('modal-lock');
      document.body.classList.remove('modal-lock');
    };
  }, []);

  return (
    <div
      data-lenis-prevent="true"
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
      className="fixed inset-0 z-[300] flex items-center justify-center p-4 sm:p-8 select-none"
    >
      <PopupWebGLBackdrop accentColor={card.accent} reveal={0} onClose={handleClose} />

      <div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={(e) => e.stopPropagation()}
        style={tiltStyle}
        className="relative aspect-video max-lg:h-[78dvh] max-lg:w-auto max-lg:max-w-[84vw] lg:w-full lg:max-w-4xl overflow-hidden rounded-xl bg-[#09090f] border border-white/15 shadow-2xl group select-none will-change-transform z-10"
      >
        <div
          className="absolute inset-0 pointer-events-none z-30 transition-opacity duration-300 opacity-60 group-hover:opacity-100 rounded-xl"
          style={sheenStyle}
        />

        <button
          type="button"
          onClick={handleClose}
          className="absolute top-3 right-3 lg:top-4 lg:right-4 z-40 w-9 h-9 lg:w-10 lg:h-10 rounded-full bg-black/60 backdrop-blur-md hover:bg-[#E61E32] hover:scale-110 text-white flex items-center justify-center transition-all cursor-pointer shadow-lg"
          title="Close"
        >
          <X className="w-4 h-4 lg:w-5 lg:h-5" />
        </button>

        <img
          src={card.image}
          alt={card.title}
          decoding="async"
          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
        />

        <div className="wheel-popup-text-overlay absolute bottom-0 inset-x-0 z-20 bg-gradient-to-t from-black/95 via-black/75 to-transparent p-3.5 lg:p-7 flex flex-col justify-end">
          <h3 className="wheel-popup-title font-shoulders font-bold text-base lg:text-3xl text-white tracking-wider uppercase drop-shadow-lg leading-tight">
            {card.title}
          </h3>
          <p className="wheel-popup-desc text-xs lg:text-sm text-white/85 font-outfit mt-1 leading-snug max-w-2xl drop-shadow-md">
            {card.description}
          </p>
        </div>
      </div>
    </div>
  );
}

export const OrbitalWheelGallery: React.FC = () => {
  const { data } = useSiteData();
  const siteWheelItems = data?.bigScreenSection?.wheelItems;

  const resolvedWheelItems: FloatingCardData[] = useMemo(() => {
    if (Array.isArray(siteWheelItems) && siteWheelItems.length > 0) {
      return siteWheelItems.map((item, idx) => ({
        id: typeof item.id === 'number' ? item.id : idx,
        title: item.title || `Artwork #${idx + 1}`,
        description: item.description || GROUNDED_WHEEL_DESCRIPTIONS[idx % GROUNDED_WHEEL_DESCRIPTIONS.length],
        image: item.image,
        accent: item.accentColor || defaultWheelAccents[idx % defaultWheelAccents.length],
        isBlank: false,
      }));
    }
    return WHEEL_ITEMS;
  }, [siteWheelItems]);

  const totalItems = Math.max(1, resolvedWheelItems.length);
  const visibleSlots = totalItems <= 24 ? Math.max(8, totalItems) : 22;
  const sizeFactor = THREE.MathUtils.clamp(19 / visibleSlots, 0.85, 1.35);

  const hoveredCardIndexRef = useRef<number | null>(null);
  const [lightboxCard, setLightboxCard] = useState<FloatingCardData | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isSection2Visible, setIsSection2Visible] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const profile = useGpuProfile();
  const isPopupOpen = useIsAnyPopupOpen();

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsSection2Visible(entry.isIntersecting);
      },
      { threshold: 0.02 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (lightboxCard) {
      (window as any).__lenis?.stop();
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setLightboxCard(null);
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        window.removeEventListener('keydown', handleKeyDown);
        (window as any).__lenis?.start();
      };
    }
  }, [lightboxCard]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full select-none overflow-visible flex items-center justify-center pointer-events-none"
    >
      <SafeCanvasBoundary>
        <Canvas
          frameloop={isPopupOpen ? 'never' : 'always'}
          camera={{ position: [0, 0, 5.8], fov: 42 }}
          gl={{
            antialias: !profile.isLowEndOrIntelHD && !profile.isMobile,
            powerPreference: 'high-performance',
            stencil: false,
            alpha: true,
          }}
          dpr={profile.canvasDpr}
          style={{ width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'auto', touchAction: 'pan-y' }}
          onCreated={({ gl }) => {
            const canvasEl = gl.domElement;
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
          onPointerMissed={() => {
            if (hoveredCardIndexRef.current !== null) {
              hoveredCardIndexRef.current = null;
              document.body.style.cursor = 'auto';
              if (!lightboxCard) {
                (window as any).__lenis?.start();
              }
            }
          }}
        >
          <Suspense fallback={null}>
            <SingleWheelScene
              hoveredCardIndexRef={hoveredCardIndexRef}
              isLightboxOpen={lightboxCard !== null}
              onSelectCard={(card) => setLightboxCard(card)}
              wheelItems={resolvedWheelItems}
              visibleSlots={visibleSlots}
              totalItems={totalItems}
              sizeFactor={sizeFactor}
              isVisible={isSection2Visible}
              isMobile={isMobile}
            />
          </Suspense>
        </Canvas>
      </SafeCanvasBoundary>

      {lightboxCard && typeof document !== 'undefined' && createPortal(
        <WheelImageLightbox
          card={lightboxCard}
          onClose={() => setLightboxCard(null)}
        />,
        document.body
      )}
    </div>
  );
};

export const Section2Wheel = OrbitalWheelGallery;

export default OrbitalWheelGallery;
