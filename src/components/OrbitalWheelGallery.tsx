import React, { useRef, useState, useEffect, Suspense, useMemo, Component, ReactNode, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { X } from 'lucide-react';
import gsap from 'gsap';
import { GLOBAL_TEXTURE_CACHE, createFallbackTexture, getTinyPreviewTexture } from '../utils/assetCache';
import { getResolvedWheelItems, CUSTOM_WHEEL_URLS, GROUNDED_WHEEL_DESCRIPTIONS } from '../config/siteConfig';
import { PopupWebGLBackdrop, usePopup3DTilt, useIsAnyPopupOpen } from './PopupWebGLBackdrop';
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
// Dynamic slot count supporting 8 to 60+ pictures seamlessly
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

// Fallback wheel items strictly from __PUBLIC_WHEEL_IMAGES__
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
// UPGRADED CARD VERTEX SHADER (Orbital Arc + Analytical 3D Morph Normals)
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

    // 1. Cylindrical orbital wrap + subtle pillow lens:
    float orbitalWrap = -cx * cx * 0.14;
    float arch = sinU * sinV * 0.05;

    // 2. Film-strip inertia curl & flutter:
    float inertia = sinV * cx * uWheelVelocity * 1.8;
    float flutter = sin(uv.x * 5.0 + uTime * 6.0) * abs(uWheelVelocity) * 0.10;

    // 3. Localized 3D magnetic bulge under cursor:
    vec2 dUv = uv - uMouseUv;
    float distSq = dot(dUv, dUv);
    float bulgeGauss = exp(-distSq * 10.0) * uHover;
    float cursorBulge = bulgeGauss * 0.11;

    // 4. Cursor tilt:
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
// UPGRADED CARD FRAGMENT SHADER (SDF Rounded Corners + 3D Specular + Fast Path)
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

  // Anti-aliased rounded rectangle SDF in UV space
  float roundedBoxSDF(vec2 p, vec2 halfSize, float radius) {
    vec2 q = abs(p) - halfSize + radius;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
  }

  void main() {
    // Aspect-corrected rounded glass corners (0.64 x 0.40 -> 1.6 : 1.0)
    vec2 aspectUv = (vUv - 0.5) * vec2(1.6, 1.0);
    float cornerDist = roundedBoxSDF(aspectUv, vec2(0.8, 0.5), 0.045);
    float aa = fwidth(cornerDist);
    float cornerAlpha = 1.0 - smoothstep(-aa, aa, cornerDist);
    if (cornerAlpha < 0.01) discard;

    if (uIsBlank > 0.5) {
      float borderMask = smoothstep(-0.025, -0.004, cornerDist);
      vec3 blankCol = mix(vec3(0.035, 0.035, 0.05), vec3(0.12, 0.12, 0.16), borderMask * 0.5);
      gl_FragColor = vec4(blankCol, 0.45 * cornerAlpha);
      return;
    }

    // 1. Interior window parallax:
    vec2 parallaxOffset = (uMouseUv - 0.5) * uHover * 0.035;
    vec2 uv = (vUv - 0.5) * (1.0 - 0.06 * uHover) + 0.5 + parallaxOffset;

    // 2. Liquid cursor ripple (skipped when unhovered):
    vec2 toCursor = uv - uMouseUv;
    float d = length(toCursor);
    if (uHover > 0.005) {
      float ripple = sin(d * 32.0 - uTime * 9.0) * exp(-d * 6.5) * uHover * 0.018;
      uv += normalize(toCursor + 0.0001) * ripple;
    }

    // 3. Conditional RGB chromatic dispersion (saves 2 texture reads when idle):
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

    // 4. True 3D specular highlight from deformed glass bulge + Fresnel rim:
    vec3 viewDir = normalize(vViewPos);
    vec3 lightDir = normalize(vec3(uMouseUv.x - 0.5, uMouseUv.y - 0.5, 0.85));
    vec3 halfVec = normalize(lightDir + viewDir);
    float spec = pow(max(dot(normalize(vNormalView), halfVec), 0.0), 28.0);
    float fresnel = pow(1.0 - max(dot(normalize(vNormalView), viewDir), 0.0), 3.0);

    vec3 foilColor = mix(vec3(1.0, 0.92, 0.82), uAccentColor, 0.45);
    col += foilColor * (spec * (0.18 + uHover * 0.35) + fresnel * 0.14);

    // 5. Atmospheric depth tint + warm back-arc core scatter:
    col = mix(vec3(0.08, 0.05, 0.06), col, smoothstep(0.0, 1.0, uDepthNorm * 0.8 + 0.2));

    // 6. Crisp SDF glowing glass rim:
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
  uniform float uTime;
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

    // 1. Static base radius per particle (NEVER oscillates with uTime!):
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
      effR = baseR; // 100% steady — NO sin(uTime) back-and-forth wave!
    }

    // 2. Pure unidirectional rotation: multiply uOrbSpin ONLY by static baseR so theta NEVER rocks back and forth!
    float armOffset = floor(sizeSeed * 2.0) * 3.14159;
    float spiralAngle = u * 6.28318 + armOffset - log(baseR + 0.08) * 2.2;
    float theta = spiralAngle + uOrbSpin * mix(1.15, 0.48, baseR);

    // 3. Steady vertical profile (zero time oscillation):
    float coreBumpHeight = exp(-baseR * baseR * 12.0) * 0.32;
    float flatDiscHeight = 0.065 * (1.0 - effR * 0.4);
    float totalThickness = coreBumpHeight + flatDiscHeight;

    float verticalDist = (v - 0.5) * 2.0;
    float discY = verticalDist * abs(verticalDist) * totalThickness;

    // 4. Subtle gravitational tidal reach toward hovered card:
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

    // Spiral arm brightness modulation + smooth outer edge fade:
    float armDensity = 0.72 + 0.28 * cos(u * 12.566);
    float outerFade = smoothstep(1.04, 0.72, pullR);
    float coreBoost = mix(0.68, 0.92, isCoreWave * (1.0 - pullR));
    vAlpha = armDensity * outerFade * coreBoost * (1.0 + hoverAlignment * 0.35);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float depthScale = mix(0.68, 1.28, vDepthCue);
    float ptSize = mix(34.0, 16.0, vRadiusNorm) * (0.55 + sizeSeed * 0.75) * depthScale * (1.0 + hoverAlignment * 0.25);
    gl_PointSize = min(ptSize * uPixelRatio * (1.0 / max(-mvPosition.z, 1.0)), 42.0 * uPixelRatio);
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

    // Milky Way color gradient: Warm Cream-Gold Bulge -> Molten Amber Inner Arms -> Deep Crimson Outer Dust:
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

// Single soft-glow core haze quad (PlaneGeometry(3.6, 3.0)) reducing overdraw by ~80%
const CORE_HAZE_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CORE_HAZE_FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 vUv;
  uniform float uAlpha;
  void main() {
    float d = length(vUv - vec2(0.5)) * 2.0;
    if (d > 1.0) discard;
    float haze = exp(-d * d * 4.2) * smoothstep(1.0, 0.04, d);
    vec3 bulgeGold = vec3(1.0, 0.88, 0.65);
    vec3 armAmber = vec3(0.95, 0.38, 0.10);
    vec3 col = mix(bulgeGold, armAmber, d * 0.75);
    gl_FragColor = vec4(col, haze * 0.38 * uAlpha);
  }
`;

function InkEmberVortex({
  wheelAngleRef,
  wheelVelocityRef,
  hoveredCardIndexRef,
  visibleSlots = 21,
  isMobile = false,
  isVisible = true,
}: {
  wheelAngleRef: React.MutableRefObject<number>;
  wheelVelocityRef: React.MutableRefObject<number>;
  hoveredCardIndexRef?: React.MutableRefObject<number | null>;
  visibleSlots?: number;
  isMobile?: boolean;
  isVisible?: boolean;
}) {
  const profile = useGpuProfile();
  const pointsRef = useRef<THREE.Points>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const hazeMatRef = useRef<THREE.ShaderMaterial>(null);

  const orbSpinRef = useRef(0.0);
  const waveSpreadRef = useRef(0.0);
  const cardHoverRef = useRef(0.0);
  const hoveredThetaRef = useRef(0.0);

  const count = profile.isLowEndOrIntelHD ? 1500 : (isMobile ? 1800 : 4200);

  const [positions, params] = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const par = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = 0;
      pos[i * 3 + 1] = 0;
      pos[i * 3 + 2] = 0;

      // aParams: [u, v, radialSeed, sizeSeed]
      par[i * 4] = Math.random();
      par[i * 4 + 1] = Math.random();
      par[i * 4 + 2] = Math.random();
      par[i * 4 + 3] = Math.random();
    }
    return [pos, par];
  }, [count]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOrbSpin: { value: 0 },
      uWaveSpread: { value: 0 },
      uCardHover: { value: 0 },
      uHoveredTheta: { value: 0 },
      uAlphaMultiplier: { value: profile.isLowEndOrIntelHD ? 1.35 : 1.0 },
      uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1 },
    }),
    [profile.isLowEndOrIntelHD]
  );

  const hazeUniforms = useMemo(
    () => ({
      uAlpha: { value: 1.0 },
    }),
    []
  );

  useFrame((state, delta) => {
    if (!isVisible) return;
    const dt = Math.min(delta, 0.033);
    if (matRef.current) {
      const mat = matRef.current;
      mat.uniforms.uTime.value = state.clock.elapsedTime;

      // Strict Number.isFinite guards prevent NaN poisoning
      if (!Number.isFinite(orbSpinRef.current)) orbSpinRef.current = 0;
      if (!Number.isFinite(waveSpreadRef.current)) waveSpreadRef.current = 0;
      if (!Number.isFinite(cardHoverRef.current)) cardHoverRef.current = 0;
      if (!Number.isFinite(hoveredThetaRef.current)) hoveredThetaRef.current = 0;

      const rawSpeed = wheelVelocityRef.current;
      const speed = Number.isFinite(rawSpeed) ? rawSpeed : 0;
      // Slower, calmer rotation speed & much gentler scroll spin coupling:
      orbSpinRef.current += dt * 0.10 + speed * 0.24;

      const isHoveringPic = hoveredCardIndexRef ? hoveredCardIndexRef.current !== null : false;
      const targetHover = isHoveringPic ? 1.0 : 0.0;
      cardHoverRef.current = THREE.MathUtils.lerp(cardHoverRef.current, targetHover, 0.08);

      const finalWheelAngle = wheelAngleRef.current;
      if (isHoveringPic && hoveredCardIndexRef && hoveredCardIndexRef.current !== null) {
        const hoveredSlot = hoveredCardIndexRef.current;
        hoveredThetaRef.current = (hoveredSlot / (visibleSlots || 21)) * Math.PI * 2 + finalWheelAngle;
      }

      // 3.5x lower scroll sensitivity + slow, non-bouncing 0.022 lerp (glides slowly out and slowly back in):
      const targetWave = THREE.MathUtils.clamp(Math.abs(speed) * 7.5, 0.0, 0.75);
      waveSpreadRef.current = THREE.MathUtils.lerp(waveSpreadRef.current, targetWave, 0.022);

      mat.uniforms.uOrbSpin.value = orbSpinRef.current;
      mat.uniforms.uWaveSpread.value = waveSpreadRef.current;
      mat.uniforms.uCardHover.value = cardHoverRef.current;
      mat.uniforms.uHoveredTheta.value = hoveredThetaRef.current;
      mat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
    }

    if (hazeMatRef.current) {
      hazeMatRef.current.uniforms.uAlpha.value = 1.0 + waveSpreadRef.current * 0.35;
    }
  });

  return (
    <group position={[0, -0.03, -0.7]}>
      {/* 1 single soft-glow quad to carry the warm Milky Way core haze (~80% less fragment overdraw!) */}
      <mesh
        renderOrder={9290}
        raycast={() => null}
        frustumCulled={false}
      >
        <planeGeometry args={[3.6, 3.0]} />
        <shaderMaterial
          ref={hazeMatRef}
          vertexShader={CORE_HAZE_VERTEX_SHADER}
          fragmentShader={CORE_HAZE_FRAGMENT_SHADER}
          uniforms={hazeUniforms}
          transparent={true}
          depthTest={false}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      <points
        ref={pointsRef}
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
    </group>
  );
}

// 3D Card Slot with Subdivided 32x32 Plane (Dynamic scaling based on slot count)
function SingleWheelSlot({
  slotIdx,
  visibleSlots,
  wheelAngleRef,
  wheelVelocityRef,
  totalItems,
  wheelItems,
  sizeFactor,
  onSelect,
  cardMeshesRef,
  shaderMatRefs,
  visualGeo,
  hitProxyGeo,
  pendingInitTexturesRef,
  isMobile = false,
  isVisible = true,
}: {
  slotIdx: number;
  visibleSlots: number;
  wheelAngleRef: React.MutableRefObject<number>;
  wheelVelocityRef: React.MutableRefObject<number>;
  totalItems: number;
  wheelItems: FloatingCardData[];
  sizeFactor: number;
  onSelect: (card: FloatingCardData) => void;
  cardMeshesRef: React.MutableRefObject<(THREE.Mesh | null)[]>;
  shaderMatRefs: React.MutableRefObject<(THREE.ShaderMaterial | null)[]>;
  visualGeo: THREE.BufferGeometry;
  hitProxyGeo: THREE.BufferGeometry;
  pendingInitTexturesRef: React.MutableRefObject<Set<THREE.Texture>>;
  isMobile?: boolean;
  isVisible?: boolean;
}) {
  const { gl } = useThree();
  const meshRef = useRef<THREE.Mesh>(null);
  const hitProxyRef = useRef<THREE.Mesh>(null);
  const currentPos = useRef(new THREE.Vector3(0, 0, 0));
  const currentScale = useRef(1.0);
  const scratchTargetPos = useRef(new THREE.Vector3(0, 0, 0));

  const initialItemIndex = slotIdx % totalItems;
  const initialCard = wheelItems[initialItemIndex] || wheelItems[0];

  const initialTex = useMemo(() => {
    return GLOBAL_TEXTURE_CACHE.get(initialCard.image) || getTinyPreviewTexture(initialCard.image);
  }, [initialCard.image]);

  // Instantiate each card's THREE.ShaderMaterial ONCE inside useMemo with an empty [] dependency array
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
        uOpacity: { value: 1.0 },
        uMouseUv: { value: new THREE.Vector2(0.5, 0.5) },
        uTargetMouseUv: { value: new THREE.Vector2(0.5, 0.5) },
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

  // Register hit-proxy mesh and shader material refs for ultra-fast raycasting & hover driving
  useEffect(() => {
    cardMeshesRef.current[slotIdx] = hitProxyRef.current;
    shaderMatRefs.current[slotIdx] = cardMaterial;
    if (hitProxyRef.current) {
      hitProxyRef.current.userData = { slotIndex: slotIdx, itemIndex: initialItemIndex, card: initialCard };
    }
    if (meshRef.current) {
      meshRef.current.userData = { slotIndex: slotIdx, itemIndex: initialItemIndex, card: initialCard };
    }
    return () => {
      cardMeshesRef.current[slotIdx] = null;
      shaderMatRefs.current[slotIdx] = null;
    };
  }, [slotIdx, initialItemIndex, initialCard, cardMeshesRef, shaderMatRefs, cardMaterial]);

  // Preload textures with mipmaps enabled & clamped anisotropy
  useEffect(() => {
    for (let i = slotIdx; i < totalItems; i += visibleSlots) {
      const it = wheelItems[i];
      if (it?.image && !GLOBAL_TEXTURE_CACHE.has(it.image)) {
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        loader.load(it.image, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.generateMipmaps = true;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          const maxAniso = gl ? gl.capabilities.getMaxAnisotropy() : 4;
          tex.anisotropy = Math.min(4, maxAniso);
          tex.needsUpdate = true;
          GLOBAL_TEXTURE_CACHE.set(it.image, tex);
          if (!(tex as any).__gpuInitDone) {
            pendingInitTexturesRef.current.add(tex);
          }
        });
      }
    }
  }, [slotIdx, totalItems, visibleSlots, wheelItems, gl, pendingInitTexturesRef]);

  useFrame((state, delta) => {
    if (!isVisible) return;
    if (!meshRef.current) return;

    const dt = Math.min(delta, 0.033);
    const lerpAlpha = 1.0 - Math.exp(-6.0 * dt);

    const finalWheelAngle = wheelAngleRef.current;
    const wheelVelocity = wheelVelocityRef.current;

    const theta = (slotIdx / visibleSlots) * Math.PI * 2 + finalWheelAngle;
    const x = Math.sin(theta) * 2.32;
    const y = -Math.cos(theta) * 0.88;
    const z = Math.cos(theta) * 2.2 - 0.7;

    const depthNorm = THREE.MathUtils.clamp((z + 2.9) / 4.4, 0.0, 1.0);
    const baseScale = THREE.MathUtils.mapLinear(z, -2.9, 1.5, 0.46, 1.02);

    let itemIndex: number;
    if (totalItems <= 24) {
      itemIndex = slotIdx % totalItems;
    } else {
      const lap = Math.floor((theta + Math.PI) / (Math.PI * 2));
      itemIndex = ((slotIdx - lap * visibleSlots) % totalItems + totalItems) % totalItems;
    }
    const card = wheelItems[itemIndex] || wheelItems[0];

    meshRef.current.userData = { slotIndex: slotIdx, itemIndex, card };

    // Smoothly lerp uMouseUv toward uTargetMouseUv
    cardMaterial.uniforms.uMouseUv.value.lerp(
      cardMaterial.uniforms.uTargetMouseUv.value,
      0.12
    );

    // Position with hover lift using reusable scratch vector (0 GC allocations/sec)
    const currentHover = cardMaterial.uniforms.uHover.value;
    const hoverLiftZ = z + 0.32 * currentHover;
    scratchTargetPos.current.set(x, y, hoverLiftZ);
    currentPos.current.lerp(scratchTargetPos.current, lerpAlpha);
    meshRef.current.position.copy(currentPos.current);

    // Scale with hover boost
    const targetScaleVal = baseScale * (1.0 + 0.10 * currentHover);
    currentScale.current = THREE.MathUtils.damp(currentScale.current, targetScaleVal, 8.0, dt);
    meshRef.current.scale.setScalar(currentScale.current);

    // Smooth 3D cylindrical turn at the left and right edges of the oval:
    meshRef.current.rotation.set(0, -Math.sin(theta) * 0.48, 0);

    // 2. Strict Z-Depth renderOrder (whole-card sorting, depthTest={false} prevents any diagonal slicing):
    meshRef.current.renderOrder =
      Math.round((z + 10.0) * 1000) + (currentHover > 0.1 ? 50 : 0);

    // Update world matrix so central raycaster always has exact, up-to-date matrix:
    meshRef.current.updateMatrixWorld();

    // Keep lightweight hit-proxy mesh perfectly synchronized for fast 2-triangle CPU raycasting
    if (hitProxyRef.current) {
      hitProxyRef.current.position.copy(meshRef.current.position);
      hitProxyRef.current.scale.copy(meshRef.current.scale);
      hitProxyRef.current.rotation.copy(meshRef.current.rotation);
      hitProxyRef.current.renderOrder = meshRef.current.renderOrder;
      hitProxyRef.current.userData = meshRef.current.userData;
      hitProxyRef.current.updateMatrixWorld();
    }

    // Update shader uniforms imperatively (ensuring real full-color pictures display immediately!)
    const activeTex = GLOBAL_TEXTURE_CACHE.get(card.image);
    if (activeTex && cardMaterial.uniforms.uTex.value !== activeTex) {
      cardMaterial.uniforms.uTex.value = activeTex;
      cardMaterial.uniformsNeedUpdate = true;
    }
    cardMaterial.uniforms.uTime.value = state.clock.elapsedTime;
    cardMaterial.uniforms.uWheelVelocity.value = wheelVelocity;
    cardMaterial.uniforms.uDepthNorm.value = depthNorm;
    cardMaterial.uniforms.uAccentColor.value.set(card.accent);
    cardMaterial.uniforms.uOpacity.value = 1.0;
  });

  return (
    <>
      {/* Shared 2-triangle lightweight proxy mesh for fast CPU raycasting (skips render traversal) */}
      <mesh
        ref={hitProxyRef}
        geometry={hitProxyGeo}
        visible={false}
      >
        <meshBasicMaterial transparent opacity={0} depthWrite={false} depthTest={false} />
      </mesh>

      {/* Shared visual card mesh with upgraded glass shader (zero onClick overhead) */}
      <mesh
        ref={meshRef}
        geometry={visualGeo}
        material={cardMaterial}
      />
    </>
  );
}

// 3D Scene containing the Dynamic Wheel Loop (Supports 8 to 60+ cards)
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
  const autoAngle = useRef(0);
  const currentScrollOffset = useRef(0);
  const targetScrollOffset = useRef(0);
  const prevAngle = useRef(0);
  const velocityRef = useRef(0);
  const currentAngleRef = useRef(0);

  const cardMeshesRef = useRef<(THREE.Mesh | null)[]>([]);
  const shaderMatRefs = useRef<(THREE.ShaderMaterial | null)[]>([]);
  const mouseNDC = useRef(new THREE.Vector2(-999, -999));
  const isPointerInBoundsRef = useRef(false);
  const hasMouseMovedRef = useRef(false);
  const prevHitSlotRef = useRef<number | null>(null);

  const { gl } = useThree();

  // Shared geometry instances for all slots (0 redundant vertex buffers in GPU VRAM)
  const visualGeo = useMemo(() => {
    const segs = isMobile ? 12 : 20;
    return new THREE.PlaneGeometry(0.64 * sizeFactor, 0.40 * sizeFactor, segs, segs);
  }, [sizeFactor, isMobile]);

  const hitProxyGeo = useMemo(() => {
    return new THREE.PlaneGeometry(0.64 * sizeFactor, 0.40 * sizeFactor, 1, 1);
  }, [sizeFactor]);

  useEffect(() => {
    return () => {
      visualGeo.dispose();
      hitProxyGeo.dispose();
    };
  }, [visualGeo, hitProxyGeo]);

  // Texture init queue: drain max 1 texture per frame to eliminate GC & main-thread hiccups
  const pendingInitTexturesRef = useRef<Set<THREE.Texture>>(new Set());

  const wasTouchDraggedRef = useRef(false);
  const touchStartPosRef = useRef({ x: 0, y: 0 });

  // Touch-Swipe Support on 3D Wheel for mobile phones
  useEffect(() => {
    let lastTouchX = 0;
    let lastTouchY = 0;
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        lastTouchX = e.touches[0].clientX;
        lastTouchY = e.touches[0].clientY;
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
        lastTouchY = touch.clientY;

        // If user swipes horizontally (Math.abs(deltaX) > Math.abs(deltaY)), spin the 3D Wheel:
        // If user swipes vertically (Math.abs(deltaY) > Math.abs(deltaX)), let browser scroll up & down 100% natively!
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

  // Synchronize GPU texture readiness for the Preloader gatekeeper
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).__WHEEL_READY = true;
    }
  }, []);

  // Track canvas-normalized pointer coordinates via window listener (never get stuck!)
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

  // Handle click on canvas to open the currently hovered card's lightbox popup
  useEffect(() => {
    const onCanvasClick = () => {
      if (isLightboxOpen) return;
      if (wasTouchDraggedRef.current) return;
      if (hoveredCardIndexRef.current !== null) {
        const slot = hoveredCardIndexRef.current;
        const mesh = cardMeshesRef.current[slot];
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

  // 1. STRICT MESH-ONLY RAYCASTING: ONLY intercept scroll when directly touching a Picture Card mesh!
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

  // 2. Wheel Movement & Central Raycaster Loop
  useFrame((state, delta) => {
    if (!isVisible) return;
    const dt = Math.min(delta, 0.033);

    // Strict Number.isFinite guards prevent NaN poisoning
    if (!Number.isFinite(autoAngle.current)) autoAngle.current = 0;
    if (!Number.isFinite(currentScrollOffset.current)) currentScrollOffset.current = 0;
    if (!Number.isFinite(targetScrollOffset.current)) targetScrollOffset.current = 0;
    if (!Number.isFinite(prevAngle.current)) prevAngle.current = 0;
    if (!Number.isFinite(velocityRef.current)) velocityRef.current = 0;
    if (!Number.isFinite(currentAngleRef.current)) currentAngleRef.current = 0;

    // Calm auto-rotation when not hovered or looking at lightbox
    if (hoveredCardIndexRef.current === null && !isLightboxOpen) {
      autoAngle.current += dt * 0.06;
    }

    // Smoothly lerp scroll offset
    const diff = targetScrollOffset.current - currentScrollOffset.current;
    const step = THREE.MathUtils.clamp(diff * 0.08, -0.015, 0.015);
    currentScrollOffset.current += step;

    const currentTotalAngle = autoAngle.current + currentScrollOffset.current;
    currentAngleRef.current = currentTotalAngle;
    const angleDelta = (currentTotalAngle - prevAngle.current) / Math.max(dt, 0.001);
    prevAngle.current = currentTotalAngle;

    // Smoothly damp velocity
    velocityRef.current = THREE.MathUtils.damp(velocityRef.current, angleDelta * 0.16, 7.0, dt);

    // Drain texture init queue smoothly: upload max 1 texture per frame to eliminate GC & main-thread hiccups
    if (gl && pendingInitTexturesRef.current.size > 0) {
      const it = pendingInitTexturesRef.current.values().next();
      if (!it.done && it.value) {
        const tex = it.value;
        pendingInitTexturesRef.current.delete(tex);
        if (!(tex as any).__gpuInitDone) {
          try {
            gl.initTexture(tex);
            (tex as any).__gpuInitDone = true;
          } catch (e) {}
        }
      }
    }

    // Continuous Raycasting & Hover Driving directly inside useFrame:
    let hitSlot: number | null = null;
    const shouldRaycast =
      (hasMouseMovedRef.current || Math.abs(velocityRef.current) > 0.003) &&
      isPointerInBoundsRef.current &&
      !isLightboxOpen;

    if (shouldRaycast) {
      hasMouseMovedRef.current = false;
      state.raycaster.setFromCamera(mouseNDC.current, state.camera);
      const activeMeshes = cardMeshesRef.current.filter(Boolean) as THREE.Mesh[];
      // Temporarily toggle visible=true for raycast only, then back to false to skip R3F pointer render traversal
      activeMeshes.forEach((m) => { m.visible = true; });
      const hits = state.raycaster.intersectObjects(activeMeshes, false);
      activeMeshes.forEach((m) => { m.visible = false; });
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
        if (topHit?.uv && hitSlot !== null && shaderMatRefs.current[hitSlot]) {
          shaderMatRefs.current[hitSlot]!.uniforms.uTargetMouseUv.value.copy(topHit.uv);
        }
      }
    }
    hoveredCardIndexRef.current = hitSlot;
    if (hitSlot !== prevHitSlotRef.current) {
      prevHitSlotRef.current = hitSlot;
      document.body.style.cursor = hitSlot !== null ? 'pointer' : 'auto';
    }

    // Drive uHover for all visible cards directly here
    for (let i = 0; i < visibleSlots; i++) {
      const mat = shaderMatRefs.current[i];
      if (!mat) continue;
      const targetHover = hitSlot === i ? 1.0 : 0.0;
      mat.uniforms.uHover.value = THREE.MathUtils.lerp(mat.uniforms.uHover.value, targetHover, 0.2);
    }
  });

  return (
    <>
      <ambientLight intensity={1.8} />
      <directionalLight position={[4, 5, 6]} intensity={2.2} color="#FFFFFF" />
      <directionalLight position={[-4, -3, 3]} intensity={1.2} color="#FF5500" />

      {/* Dynamic 3D Wheel Cards + Center Core Orb Particle System */}
      <group
        position={[1.48, 0.34, 0]}
        rotation={[0, 0, -0.18]}
        scale={1.0}
      >
        {/* 3D GPU Particle Vortex at 3D center of the ring (renderOrder={9300}) */}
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
            wheelAngleRef={currentAngleRef}
            wheelVelocityRef={velocityRef}
            totalItems={totalItems}
            wheelItems={wheelItems}
            sizeFactor={sizeFactor}
            onSelect={onSelectCard}
            cardMeshesRef={cardMeshesRef}
            shaderMatRefs={shaderMatRefs}
            visualGeo={visualGeo}
            hitProxyGeo={hitProxyGeo}
            pendingInitTexturesRef={pendingInitTexturesRef}
            isMobile={isMobile}
            isVisible={isVisible}
          />
        ))}
      </group>
    </>
  );
}

// -----------------------------------------------------------------------------
// REDESIGNED FULL-BLEED 3D-TILTING SHOWCASE CARD (SCREENSHOT 1 FIX)
// -----------------------------------------------------------------------------
function WheelImageLightbox({
  card,
  onClose,
}: {
  card: FloatingCardData;
  onClose: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [revealVal, setRevealVal] = useState(0);
  const [isClosing, setIsClosing] = useState(false);
  const { tiltStyle, sheenStyle, handleMouseMove, handleMouseLeave } = usePopup3DTilt(2.0);

  // Graceful Animated Exit Choreography: Card out first (0.00s-0.20s), background collapse (0.16s-0.45s)
  const handleClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);

    if (cardRef.current) {
      gsap.to(cardRef.current, {
        opacity: 0,
        scale: 0.94,
        duration: 0.20,
        ease: 'power2.in',
      });
    }

    const revealObj = { val: 1 };
    gsap.to(revealObj, {
      val: 0,
      duration: 0.28,
      delay: 0.16,
      ease: 'power3.inOut',
      onUpdate: () => setRevealVal(revealObj.val),
      onComplete: () => {
        onClose();
        setIsClosing(false);
      },
    });
  }, [isClosing, onClose]);

  // Graceful Animated Enter Choreography: Background first (0.00s-0.34s), Popup Card second (0.32s-0.68s)
  useEffect(() => {
    setIsClosing(false);
    setRevealVal(0);

    const revealObj = { val: 0 };
    gsap.to(revealObj, {
      val: 1,
      duration: 0.34,
      ease: 'power3.out',
      onUpdate: () => setRevealVal(revealObj.val),
    });

    if (cardRef.current) {
      gsap.fromTo(
        cardRef.current,
        { opacity: 0, scale: 0.92, y: 16 },
        { opacity: 1, scale: 1.0, y: 0, duration: 0.36, delay: 0.32, ease: 'back.out(1.3)' }
      );
    }

    // Modal background scroll lock
    document.documentElement.classList.add('modal-lock');
    document.body.classList.add('modal-lock');
    return () => {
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
      {/* Live Volumetric WebGL Corona & Swirling FBM Smoke Aura Backdrop */}
      <PopupWebGLBackdrop accentColor={card.accent} reveal={revealVal} onClose={handleClose} />

      {/* Frameless Floating 3D-Tilting Showcase Card (Zero Wireframe Boxes!) */}
      <div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={(e) => e.stopPropagation()}
        style={tiltStyle}
        className="relative aspect-video max-lg:h-[78dvh] max-lg:w-auto max-lg:max-w-[84vw] lg:w-full lg:max-w-4xl overflow-hidden rounded-xl bg-[#09090f] border border-white/15 shadow-2xl group select-none will-change-transform z-10"
      >
        {/* Soft Diagonal Glass Sheen Sweeping Across Surface */}
        <div
          className="absolute inset-0 pointer-events-none z-30 transition-opacity duration-300 opacity-60 group-hover:opacity-100 rounded-xl"
          style={sheenStyle}
        />

        {/* Floating Circular Glass Close Button */}
        <button
          onClick={handleClose}
          className="absolute top-3 right-3 lg:top-4 lg:right-4 z-40 w-9 h-9 lg:w-10 lg:h-10 rounded-full bg-black/60 backdrop-blur-md hover:bg-[#E61E32] hover:scale-110 text-white flex items-center justify-center transition-all cursor-pointer shadow-lg"
          title="Close"
        >
          <X className="w-4 h-4 lg:w-5 lg:h-5" />
        </button>

        {/* 100% Full-Bleed Edge-to-Edge Artwork (Zero clipping) */}
        <img
          src={card.image}
          alt={card.title}
          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
        />

        {/* Anchored Clean Bottom Overlay */}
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

// Master Component with Native Full-Screen Lightbox Outside the Container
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

  // Manage Lenis and Keyboard Listener during Full-Screen Lightbox Popup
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
        {/* Camera Framing: full-screen [0, 0, 5.8], fov 42 */}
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

      {/* FULL-SCREEN CENTERED LIGHTBOX POPUP WITH LIVING WEBGL CORONA (ZERO CLIPPING) */}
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
