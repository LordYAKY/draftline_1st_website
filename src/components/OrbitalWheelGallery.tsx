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
// 3D FILM-STRIP INERTIA BEND & CURSOR 3D SWELL VERTEX SHADER
// =============================================================================
const CARD_VERTEX_SHADER = `
  precision highp float;
  uniform highp float uTime;
  uniform highp float uHover;
  uniform highp float uWheelVelocity;
  uniform highp vec2 uMouseUv;
  varying highp vec2 vUv;
  varying highp vec3 vViewPos;
  varying highp float vCursorDist;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // 1. Subtle 3D curved glass lens profile:
    float arch = sin(uv.x * 3.14159) * sin(uv.y * 3.14159) * 0.055;

    // 2. 3D Film-Strip Inertia Curl when scrolling the wheel:
    float inertia = sin(uv.y * 3.14159) * (uv.x - 0.5) * uWheelVelocity * 1.8;
    float flutter = sin(uv.x * 5.0 + uTime * 6.0) * abs(uWheelVelocity) * 0.12;

    // 3. Localized 3D Magnetic Bulge right under the mouse cursor (uMouseUv):
    float dist = distance(uv, uMouseUv);
    vCursorDist = dist;
    float cursorBulge = exp(-dist * dist * 10.0) * uHover * 0.11;

    // 4. 3D Tilt toward cursor on hover:
    float tiltX = (uv.x - uMouseUv.x) * uHover * -0.06;
    float tiltY = (uv.y - uMouseUv.y) * uHover * -0.06;

    pos.z += arch + inertia + flutter + cursorBulge + tiltX + tiltY;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    vViewPos = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

// =============================================================================
// LIQUID CURSOR RIPPLE, HOLOGRAPHIC FOIL GLINT & WINDOW PARALLAX FRAGMENT SHADER
// =============================================================================
const CARD_FRAGMENT_SHADER = `
  precision highp float;
  uniform sampler2D uTex;
  uniform highp float uTime;
  uniform highp float uHover;
  uniform highp float uWheelVelocity;
  uniform highp float uDepthNorm;
  uniform highp float uOpacity;
  uniform highp vec2 uMouseUv;
  uniform highp vec3 uAccentColor;
  uniform highp float uIsBlank;
  varying highp vec2 vUv;
  varying highp vec3 vViewPos;
  varying highp float vCursorDist;

  void main() {
    if (uIsBlank > 0.5) {
      vec2 edgeDist = min(vUv, 1.0 - vUv);
      float borderMask = smoothstep(0.022, 0.006, min(edgeDist.x, edgeDist.y * 0.6));
      vec3 blankCol = mix(vec3(0.035, 0.035, 0.05), vec3(0.12, 0.12, 0.16), borderMask * 0.5);
      gl_FragColor = vec4(blankCol, 0.45);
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

    // 3. Motion + Hover RGB Chromatic Dispersion & Back-Arc Depth-of-Field Softness:
    float chromaShift = (abs(uWheelVelocity) * 0.04 + uHover * 0.004 + (1.0 - uDepthNorm) * 0.003);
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

    // 4. Holographic Specular Foil Sweep following the cursor:
    float sheenBand = smoothstep(0.28, 0.0, abs((vUv.x + vUv.y * 0.6) - (uMouseUv.x + uMouseUv.y * 0.6)));
    vec3 foilColor = mix(vec3(1.0, 0.9, 0.8), uAccentColor, 0.5);
    col += foilColor * sheenBand * uHover * 0.28;

    // 5. Atmospheric depth tint for cards on the deep back arc:
    col = mix(vec3(0.08, 0.05, 0.06), col, smoothstep(0.0, 1.0, uDepthNorm * 0.8 + 0.2));

    // 6. Crisp glowing edge frame that tracks the cursor proximity:
    vec2 edgeDist = min(vUv, 1.0 - vUv);
    float borderMask = smoothstep(0.022, 0.006, min(edgeDist.x, edgeDist.y * 0.6));
    float cursorEdgeGlow = exp(-d * 2.2) * uHover + 0.35;
    col = mix(col, mix(uAccentColor, vec3(1.0), uHover * 0.5), borderMask * cursorEdgeGlow);

    gl_FragColor = vec4(col, 1.0);
  }
`;

// =============================================================================
// MILKY WAY GALAXY VORTEX SHADER (3D Bumped-Out Core + Outward Scroll Wave)
// =============================================================================
const VORTEX_VERTEX_SHADER = `
  precision highp float;
  attribute vec4 aParams; // [u, v, radialSeed, sizeSeed]
  uniform highp float uTime;
  uniform highp float uOrbSpin;
  uniform highp float uWaveSpread;
  uniform highp float uCardHover;
  uniform highp float uHoveredTheta;
  uniform highp float uPixelRatio;
  varying highp float vRadiusNorm;
  varying highp float vAlpha;
  varying highp float vDepthCue;
  varying highp float vIsCore;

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

    // 2. Pure unidirectional rotation:
    float armOffset = floor(sizeSeed * 2.0) * 3.14159;
    float spiralAngle = u * 6.28318 + armOffset - log(baseR + 0.08) * 2.2;
    float theta = spiralAngle + uOrbSpin * mix(1.15, 0.48, baseR);

    // 3. Steady vertical profile:
    float coreBumpHeight = exp(-baseR * baseR * 12.0) * 0.32;
    float flatDiscHeight = 0.065 * (1.0 - effR * 0.4);
    float totalThickness = coreBumpHeight + flatDiscHeight;

    float verticalDist = (v - 0.5) * 2.0;
    float discY = verticalDist * abs(verticalDist) * totalThickness;

    // 4. Spread across inner wheel oval:
    float discX = sin(theta) * effR * 1.76;
    float discZ = cos(theta) * effR * 1.44;

    // 5. Tilt along the wheel's exact 0.3805 rad inclination:
    float inc = 0.3805;
    vec3 pos;
    pos.x = discX;
    pos.y = discY * cos(inc) - discZ * sin(inc);
    pos.z = discY * sin(inc) + discZ * cos(inc);

    vRadiusNorm = clamp(effR, 0.0, 1.0);
    vDepthCue = clamp((discZ / 1.44) * 0.5 + 0.5, 0.0, 1.0);

    float armDensity = 0.72 + 0.28 * cos(u * 12.566);
    float outerFade = smoothstep(1.04, 0.72, effR);
    float coreBoost = mix(0.68, 0.92, isCoreWave * (1.0 - effR));
    vAlpha = armDensity * outerFade * coreBoost;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float depthScale = mix(0.68, 1.28, vDepthCue);
    float ptSize = mix(46.0, 20.0, vRadiusNorm) * (0.55 + sizeSeed * 0.75) * depthScale * (1.0 + uCardHover * 0.12);
    gl_PointSize = min(ptSize * uPixelRatio * (1.0 / max(-mvPosition.z, 1.0)), 52.0 * uPixelRatio);
  }
`;

const VORTEX_FRAGMENT_SHADER = `
  precision highp float;
  uniform highp float uWaveSpread;
  uniform highp float uAlphaMultiplier;
  varying highp float vRadiusNorm;
  varying highp float vAlpha;
  varying highp float vDepthCue;
  varying highp float vIsCore;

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
  isMobile = false,
  isVisible = true,
}: {
  wheelAngleRef: React.MutableRefObject<number>;
  wheelVelocityRef: React.MutableRefObject<number>;
  hoveredCardIndexRef?: React.MutableRefObject<number | null>;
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
      uTime: { value: 0 },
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

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.033);
    if (matRef.current) {
      const mat = matRef.current;
      mat.uniforms.uTime.value = state.clock.elapsedTime;

      if (!Number.isFinite(orbSpinRef.current)) orbSpinRef.current = 0;
      if (!Number.isFinite(waveSpreadRef.current)) waveSpreadRef.current = 0;
      if (!Number.isFinite(cardHoverRef.current)) cardHoverRef.current = 0;
      if (!Number.isFinite(hoveredThetaRef.current)) hoveredThetaRef.current = 0;

      const rawSpeed = wheelVelocityRef.current;
      const speed = Number.isFinite(rawSpeed) ? rawSpeed : 0;
      orbSpinRef.current += dt * 0.10 + speed * 0.24;

      const isHoveringPic = hoveredCardIndexRef ? hoveredCardIndexRef.current !== null : false;
      const targetHover = isHoveringPic ? 1.0 : 0.0;
      cardHoverRef.current = THREE.MathUtils.lerp(cardHoverRef.current, targetHover, 0.08);

      const finalWheelAngle = wheelAngleRef.current;
      if (isHoveringPic && hoveredCardIndexRef && hoveredCardIndexRef.current !== null) {
        const hoveredSlot = hoveredCardIndexRef.current;
        hoveredThetaRef.current = (hoveredSlot / 21) * Math.PI * 2 + finalWheelAngle;
      }

      const targetWave = THREE.MathUtils.clamp(Math.abs(speed) * 7.5, 0.0, 0.75);
      waveSpreadRef.current = THREE.MathUtils.lerp(waveSpreadRef.current, targetWave, 0.022);

      const dpr = state.gl.getPixelRatio() || 1;
      mat.uniforms.uOrbSpin.value = orbSpinRef.current;
      mat.uniforms.uWaveSpread.value = waveSpreadRef.current;
      mat.uniforms.uCardHover.value = cardHoverRef.current;
      mat.uniforms.uHoveredTheta.value = hoveredThetaRef.current;
      mat.uniforms.uAlphaMultiplier.value = profile.isLowEndOrIntelHD ? 1.35 : 1.0;
      mat.uniforms.uPixelRatio.value = Math.min(dpr, 2);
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

// 3D Card Slot with Subdivided Plane
function SingleWheelSlot({
  slotIdx,
  visibleSlots,
  wheelAngleRef,
  wheelVelocityRef,
  totalItems,
  wheelItems,
  sizeFactor,
  segments,
  cardMeshesRef,
  shaderMatRefs,
  pendingInitTexturesRef,
  maxAnisotropy,
  isVisible = true,
}: {
  slotIdx: number;
  visibleSlots: number;
  wheelAngleRef: React.MutableRefObject<number>;
  wheelVelocityRef: React.MutableRefObject<number>;
  totalItems: number;
  wheelItems: FloatingCardData[];
  sizeFactor: number;
  segments: number;
  cardMeshesRef: React.MutableRefObject<(THREE.Mesh | null)[]>;
  shaderMatRefs: React.MutableRefObject<(THREE.ShaderMaterial | null)[]>;
  pendingInitTexturesRef: React.MutableRefObject<Set<THREE.Texture>>;
  maxAnisotropy: number;
  isVisible?: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const hitProxyRef = useRef<THREE.Mesh>(null);
  const currentPos = useRef(new THREE.Vector3(0, 0, 0));
  const currentScale = useRef(1.0);
  const scratchTarget = useRef(new THREE.Vector3(0, 0, 0));

  const fallbackCard: FloatingCardData = { id: 0, title: 'Artwork #1', description: '', image: '/wheel/1.png', accent: '#E61E32', isBlank: false };
  const initialItemIndex = totalItems > 0 ? slotIdx % totalItems : 0;
  const initialCard = (wheelItems && wheelItems[initialItemIndex]) || (wheelItems && wheelItems[0]) || fallbackCard;

  const initialTex = useMemo(() => {
    const imgUrl = initialCard.image || '/wheel/1.png';
    return GLOBAL_TEXTURE_CACHE.get(imgUrl) || getTinyPreviewTexture(imgUrl);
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
          tex.anisotropy = Math.min(8, maxAnisotropy);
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

  useFrame((state, delta) => {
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
      itemIndex = totalItems > 0 ? slotIdx % totalItems : 0;
    } else {
      const lap = Math.floor((theta + Math.PI) / (Math.PI * 2));
      itemIndex = ((slotIdx - lap * visibleSlots) % totalItems + totalItems) % totalItems;
    }
    const card = (wheelItems && wheelItems[itemIndex]) || (wheelItems && wheelItems[0]) || fallbackCard;

    meshRef.current.userData = { slotIndex: slotIdx, itemIndex, card };

    cardMaterial.uniforms.uMouseUv.value.lerp(
      cardMaterial.uniforms.uTargetMouseUv.value,
      0.12
    );

    const currentHover = cardMaterial.uniforms.uHover.value;
    const hoverLiftZ = z + 0.32 * currentHover;
    scratchTarget.current.set(x, y, hoverLiftZ);
    currentPos.current.lerp(scratchTarget.current, lerpAlpha);
    meshRef.current.position.copy(currentPos.current);

    const targetScaleVal = baseScale * (1.0 + 0.10 * currentHover);
    currentScale.current = THREE.MathUtils.damp(currentScale.current, targetScaleVal, 8.0, dt);
    meshRef.current.scale.setScalar(currentScale.current);

    meshRef.current.rotation.set(0, -Math.sin(theta) * 0.48, 0);

    meshRef.current.renderOrder =
      Math.round((z + 10.0) * 1000) + (currentHover > 0.1 ? 50 : 0);

    meshRef.current.updateMatrixWorld();

    if (hitProxyRef.current) {
      hitProxyRef.current.position.copy(meshRef.current.position);
      hitProxyRef.current.scale.copy(meshRef.current.scale);
      hitProxyRef.current.rotation.copy(meshRef.current.rotation);
      hitProxyRef.current.renderOrder = meshRef.current.renderOrder;
      hitProxyRef.current.userData = meshRef.current.userData;
      hitProxyRef.current.updateMatrixWorld();
    }

    const cardImg = card.image || '/wheel/1.png';
    const activeTex = GLOBAL_TEXTURE_CACHE.get(cardImg);
    if (activeTex && cardMaterial.uniforms.uTex.value !== activeTex) {
      cardMaterial.uniforms.uTex.value = activeTex;
      cardMaterial.uniformsNeedUpdate = true;
    }
    cardMaterial.uniforms.uTime.value = state.clock.elapsedTime;
    cardMaterial.uniforms.uWheelVelocity.value = wheelVelocity;
    cardMaterial.uniforms.uDepthNorm.value = depthNorm;
    cardMaterial.uniforms.uAccentColor.value.set(card.accent || '#E61E32');
    cardMaterial.uniforms.uOpacity.value = 1.0;
  });

  return (
    <>
      <mesh ref={hitProxyRef}>
        <planeGeometry args={[0.64 * sizeFactor, 0.40 * sizeFactor, 1, 1]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} depthTest={false} />
      </mesh>

      <mesh ref={meshRef} material={cardMaterial} frustumCulled={false}>
        <planeGeometry args={[0.64 * sizeFactor, 0.40 * sizeFactor, segments, segments]} />
      </mesh>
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
  const autoSpeedRef = useRef(0.06);
  const currentScrollOffset = useRef(0);
  const targetScrollOffset = useRef(0);
  const prevAngle = useRef(0);
  const velocityRef = useRef(0);
  const currentAngleRef = useRef(0);

  const isSection2VisibleRef = useRef(isVisible);
  isSection2VisibleRef.current = isVisible;

  const cardMeshesRef = useRef<(THREE.Mesh | null)[]>([]);
  const shaderMatRefs = useRef<(THREE.ShaderMaterial | null)[]>([]);
  const pendingInitTexturesRef = useRef<Set<THREE.Texture>>(new Set());
  const mouseNDC = useRef(new THREE.Vector2(-999, -999));
  const isPointerInBoundsRef = useRef(false);
  const hasMouseMovedRef = useRef(false);
  const prevHitSlotRef = useRef<number | null>(null);

  const { gl, camera } = useThree();
  const raycasterRef = useRef(new THREE.Raycaster());
  const maxAnisotropy = useMemo(() => gl.capabilities.getMaxAnisotropy(), [gl]);
  const segments = profile.isLowEndOrIntelHD ? 12 : 20;

  const wasTouchDraggedRef = useRef(false);
  const touchStartPosRef = useRef({ x: 0, y: 0 });

  // Laptop Trackpad & Mouse Click-and-Drag support
  const wasPointerDraggedRef = useRef(false);
  const isPointerDownRef = useRef(false);
  const pointerStartPosRef = useRef({ x: 0, y: 0 });
  const lastPointerXRef = useRef(0);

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

  // Click-and-Drag horizontally on the 3D Wheel for Laptop Trackpads & Desktops
  useEffect(() => {
    const dom = gl.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      isPointerDownRef.current = true;
      wasPointerDraggedRef.current = false;
      pointerStartPosRef.current = { x: e.clientX, y: e.clientY };
      lastPointerXRef.current = e.clientX;
      try {
        dom.setPointerCapture(e.pointerId);
      } catch {}
    };

    const onPointerMoveDrag = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (!isPointerDownRef.current || isLightboxOpen) return;

      const totalDeltaX = e.clientX - pointerStartPosRef.current.x;
      const totalDeltaY = e.clientY - pointerStartPosRef.current.y;
      const dist = Math.hypot(totalDeltaX, totalDeltaY);

      if (dist > 6) {
        wasPointerDraggedRef.current = true;
      }

      const deltaX = e.clientX - lastPointerXRef.current;
      lastPointerXRef.current = e.clientX;

      targetScrollOffset.current += deltaX * -0.004;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      isPointerDownRef.current = false;
      try {
        dom.releasePointerCapture(e.pointerId);
      } catch {}
      setTimeout(() => {
        wasPointerDraggedRef.current = false;
      }, 120);
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMoveDrag);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);

    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMoveDrag);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
    };
  }, [gl, isLightboxOpen]);

  useEffect(() => {
    wheelItems.forEach((item) => {
      if (!item.image) return;
      const tex = GLOBAL_TEXTURE_CACHE.get(item.image);
      if (tex) {
        pendingInitTexturesRef.current.add(tex);
      } else {
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        loader.load(
          item.image,
          (loadedTex) => {
            loadedTex.colorSpace = THREE.SRGBColorSpace;
            loadedTex.generateMipmaps = true;
            loadedTex.minFilter = THREE.LinearMipmapLinearFilter;
            loadedTex.magFilter = THREE.LinearFilter;
            loadedTex.anisotropy = maxAnisotropy;
            loadedTex.needsUpdate = true;
            GLOBAL_TEXTURE_CACHE.set(item.image, loadedTex);
            pendingInitTexturesRef.current.add(loadedTex);
          },
          undefined,
          (err) => console.warn('Failed to load wheel texture:', item.image, err)
        );
      }
    });
    if (typeof window !== 'undefined') {
      (window as any).__WHEEL_READY = true;
    }
  }, [wheelItems, maxAnisotropy]);

  useEffect(() => {
    const dom = gl.domElement;
    const onMove = (e: PointerEvent) => {
      hasMouseMovedRef.current = true;
      const rect = dom.getBoundingClientRect();
      if (!rect) return;
      const inBounds =
        e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
      isPointerInBoundsRef.current = inBounds;
      if (inBounds) {
        mouseNDC.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouseNDC.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      } else {
        mouseNDC.current.set(-999, -999);
        hoveredCardIndexRef.current = null;
      }
    };

    const onLeave = () => {
      isPointerInBoundsRef.current = false;
      mouseNDC.current.set(-999, -999);
      hoveredCardIndexRef.current = null;
      document.body.style.cursor = 'auto';
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    dom.addEventListener('pointerleave', onLeave);
    window.addEventListener('mouseout', (e) => {
      if (!e.relatedTarget) onLeave();
    });

    return () => {
      window.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerleave', onLeave);
    };
  }, [gl, hoveredCardIndexRef]);

  useEffect(() => {
    const onCanvasClick = (e: MouseEvent) => {
      if (isLightboxOpen || wasTouchDraggedRef.current || wasPointerDraggedRef.current) return;
      const rect = gl.domElement.getBoundingClientRect();
      if (!rect) return;
      const clickNDC = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycasterRef.current.setFromCamera(clickNDC, camera);
      const activeMeshes = cardMeshesRef.current.filter(Boolean) as THREE.Mesh[];
      const hits = raycasterRef.current.intersectObjects(activeMeshes, false);
      if (hits.length > 0) {
        hits.sort((a, b) => (b.object.renderOrder || 0) - (a.object.renderOrder || 0));
        const topObj = hits[0].object;
        const slot = topObj.userData?.slotIndex;
        const item =
          (topObj.userData?.card as FloatingCardData) ||
          (topObj.userData?.itemIndex !== undefined ? wheelItems[topObj.userData.itemIndex] : wheelItems[slot]);
        if (item && !item.isBlank) {
          onSelectCard(item);
        }
      }
    };
    const dom = gl.domElement;
    dom.addEventListener('click', onCanvasClick);
    return () => dom.removeEventListener('click', onCanvasClick);
  }, [gl, camera, isLightboxOpen, onSelectCard, wheelItems]);

  useEffect(() => {
    const handleWindowWheel = (e: WheelEvent) => {
      // 1. Strictly check that Section 2 is visible AND cursor is physically touching one of the cards!
      if (!isSection2VisibleRef.current || hoveredCardIndexRef.current === null || isLightboxOpen) {
        // 2. DO NOT call e.preventDefault() or e.stopPropagation() — let the browser & Lenis scroll past Section 2 100% freely!
        return;
      }

      hasMouseMovedRef.current = true;
      e.preventDefault();
      e.stopPropagation();
      // Support both vertical wheel and laptop trackpad 2-finger horizontal swipe
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const clamped = THREE.MathUtils.clamp(delta, -35, 35);
      targetScrollOffset.current += clamped * 0.0025;
    };

    window.addEventListener('wheel', handleWindowWheel, { passive: false, capture: true });
    return () => {
      window.removeEventListener('wheel', handleWindowWheel, { capture: true } as any);
    };
  }, [hoveredCardIndexRef, isLightboxOpen]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.033);

    // Progressive 1-texture-per-frame GPU upload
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

    const targetAutoSpeed = hoveredCardIndexRef.current === null && !isLightboxOpen ? 0.06 : 0.0;
    autoSpeedRef.current = THREE.MathUtils.lerp(autoSpeedRef.current, targetAutoSpeed, 0.1);
    autoAngle.current += dt * autoSpeedRef.current;

    const diff = targetScrollOffset.current - currentScrollOffset.current;
    const step = THREE.MathUtils.clamp(diff * 0.08, -0.015, 0.015);
    currentScrollOffset.current += step;

    const currentTotalAngle = autoAngle.current + currentScrollOffset.current;
    currentAngleRef.current = currentTotalAngle;
    const angleDelta = (currentTotalAngle - prevAngle.current) / Math.max(dt, 0.001);
    prevAngle.current = currentTotalAngle;

    velocityRef.current = THREE.MathUtils.damp(velocityRef.current, angleDelta * 0.16, 7.0, dt);

    let hitSlot: number | null = null;
    if (isVisible && isPointerInBoundsRef.current && !isLightboxOpen) {
      state.raycaster.setFromCamera(mouseNDC.current, state.camera);
      const activeMeshes = cardMeshesRef.current.filter(Boolean) as THREE.Mesh[];
      const hits = state.raycaster.intersectObjects(activeMeshes, false);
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
    } else {
      hitSlot = null;
    }
    hoveredCardIndexRef.current = hitSlot;
    if (hitSlot !== prevHitSlotRef.current) {
      prevHitSlotRef.current = hitSlot;
      document.body.style.cursor = hitSlot !== null ? 'pointer' : 'auto';
    }

    for (let i = 0; i < visibleSlots; i++) {
      const mat = shaderMatRefs.current[i];
      if (!mat) continue;
      const targetHover = hitSlot === i ? 1.0 : 0.0;
      mat.uniforms.uHover.value = THREE.MathUtils.lerp(mat.uniforms.uHover.value, targetHover, 0.2);
    }
  });

  return (
    <group
      position={[1.48, 0.34, 0]}
      rotation={[0, 0, -0.18]}
      scale={1.0}
    >
      <InkEmberVortex
        wheelAngleRef={currentAngleRef}
        wheelVelocityRef={velocityRef}
        hoveredCardIndexRef={hoveredCardIndexRef}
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
          segments={segments}
          cardMeshesRef={cardMeshesRef}
          shaderMatRefs={shaderMatRefs}
          pendingInitTexturesRef={pendingInitTexturesRef}
          maxAnisotropy={maxAnisotropy}
          isVisible={isVisible}
        />
      ))}
    </group>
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
    let sourceList: Array<{ id?: string | number; title?: string; description?: string; image?: string; accentColor?: string }> = [];

    if (Array.isArray(siteWheelItems) && siteWheelItems.length > 0 && siteWheelItems.some((w) => Boolean(w && w.image))) {
      sourceList = siteWheelItems.filter((item) => Boolean(item && item.image));
    } else if (WHEEL_ITEMS.length > 0) {
      sourceList = WHEEL_ITEMS.map((item) => ({
        id: item.id,
        title: item.title,
        description: item.description,
        image: item.image,
        accentColor: item.accent,
      }));
    } else {
      sourceList = [
        { id: 0, title: 'Artwork #1', description: '', image: '/wheel/1.png', accentColor: '#FF1E38' }
      ];
    }

    // Strict Cap: Max 40
    let clamped = sourceList.slice(0, 40);

    // Strict Floor: Min 8 (pad with non-adjacent copies so 3D loop never breaks)
    if (clamped.length < 8 && clamped.length > 0) {
      const orig = [...clamped];
      while (clamped.length < 8) {
        clamped = [...clamped, ...orig].slice(0, 8);
      }
    }

    return clamped.map((item, idx) => ({
      id: typeof item.id === 'number' ? item.id : idx,
      title: item.title || `Artwork #${idx + 1}`,
      description: item.description || GROUNDED_WHEEL_DESCRIPTIONS[idx % GROUNDED_WHEEL_DESCRIPTIONS.length],
      image: item.image || '/wheel/1.png',
      accent: item.accentColor || defaultWheelAccents[idx % defaultWheelAccents.length],
      isBlank: false,
    }));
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
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', minHeight: '100vh', zIndex: 30 }}
      className="absolute inset-0 w-full h-full min-h-screen select-none overflow-visible flex items-center justify-center pointer-events-none z-30"
    >
      <SafeCanvasBoundary>
        <Canvas
          frameloop="always"
          camera={{ position: [0, 0, 5.8], fov: 42 }}
          gl={{
            antialias: !profile.isLowEndOrIntelHD,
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
