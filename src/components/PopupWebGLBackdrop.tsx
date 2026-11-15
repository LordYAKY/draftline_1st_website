import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useGpuProfile } from '../utils/gpuTier';

interface PopupWebGLBackdropProps {
  accentColor?: string;
  reveal?: number;
  onClose?: () => void;
}

const VERT_SHADER = `
  attribute vec2 position;
  void main() {
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const FRAG_SHADER = `
  precision highp float;
  uniform float uTime;
  uniform float uReveal;
  uniform vec3 uAccentColor;
  uniform vec2 uResolution;
  uniform float uIsLowEnd;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m; m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
    vec3 g;
    g.x  = a0.x  * x0.x  + h.x  * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  float fbm2(vec2 p) {
    return 0.65 * (snoise(p) * 0.5 + 0.5) + 0.35 * (snoise(p * 2.03 + vec2(1.7, 9.2)) * 0.5 + 0.5);
  }

  // Returns vec2(smoothSmoke, ridgedPlasmaFilament) from shared noise octaves
  vec2 fbmSmokeAndFilament(vec2 p) {
    float f = 0.0;
    float ridge = 0.0;
    float w = 0.52;
    for (int i = 0; i < 3; i++) {
      if (i == 2 && uIsLowEnd > 0.5) break;
      float n = snoise(p);
      f += w * (n * 0.5 + 0.5);
      if (i < 2) {
        ridge += w * pow(1.0 - abs(n), 4.2);
      }
      p = p * 2.03 + vec2(1.7, 9.2);
      w *= 0.48;
    }
    return vec2(f, ridge);
  }

  float flowParticles(vec2 p, vec2 warp, float speed, float scale, float density) {
    float t = mod(uTime * speed, 20.0);
    vec2 uv = p * scale - vec2(0.3, 0.7) * t + warp * 1.2;
    vec2 id = floor(uv);
    vec2 local = fract(uv) - 0.5;
    float seed = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
    if (seed < density) return 0.0;
    vec2 offset = (vec2(fract(seed * 17.3), fract(seed * 53.7)) - 0.5) * 0.65;
    float d = length(local - offset);
    float core = smoothstep(0.08, 0.01, d);
    float halo = smoothstep(0.20, 0.02, d) * 0.50;
    float twinkle = 0.65 + 0.35 * sin(uTime * 4.0 + seed * 62.8);
    return (core + halo) * twinkle;
  }

  // Interleaved gradient noise to prevent 8-bit dark OLED banding
  float ditherNoise(vec2 fragCoord) {
    return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715)))) - 0.5;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
    vec2 screenP = (uv - 0.5) * 2.0;
    float rScreen = length(screenP * vec2(0.85, 1.0));
    float r = length(p);
    vec2 dir = p / (r + 0.0001);

    vec2 orbit1 = vec2(cos(uTime * 0.22), sin(uTime * 0.18)) * 0.85;
    vec2 orbit2 = vec2(sin(uTime * 0.16), -cos(uTime * 0.24)) * 0.85;

    float cycle = uTime * 0.11;
    float ph0 = fract(cycle);
    float ph1 = fract(cycle + 0.5);
    float flowBlend = smoothstep(0.0, 1.0, abs(ph0 * 2.0 - 1.0));

    vec2 q = vec2(
      fbm2(p * 1.9 + orbit1 * 0.35),
      fbm2(p * 1.9 + vec2(5.2, 1.3) + orbit2 * 0.35)
    );

    vec2 sf0 = fbmSmokeAndFilament(p * 2.35 - dir * (ph0 * 0.55) + q * 1.55);
    vec2 sf1 = fbmSmokeAndFilament(p * 2.35 - dir * (ph1 * 0.55) + q * 1.55 + vec2(4.7, 2.3));
    vec2 sf = mix(sf0, sf1, flowBlend);

    float plumes = pow(smoothstep(0.32, 0.86, sf.x), 2.2);
    float filaments = sf.y * 1.25;

    float radialFrame = smoothstep(1.45 * max(uReveal, 0.001), 0.10, rScreen);
    float innerRim = exp(-pow(max(rScreen - 0.20, 0.0) * 1.6, 2.0)) * uReveal;
    float centerCorona = exp(-rScreen * rScreen * 2.6) * 0.22 * uReveal;

    float pLayer1 = flowParticles(p, q, 0.45, 7.5, 0.55);
    float pLayer2 = uIsLowEnd > 0.5 ? 0.0 : flowParticles(p + 3.1, q, 0.28, 13.0, 0.62) * 0.75;
    float particles = (pLayer1 + pLayer2) * smoothstep(1.40, 0.10, rScreen) * uReveal;

    vec3 obsidianBase = vec3(0.02, 0.02, 0.035);
    vec3 deepTint = uAccentColor * 0.30;
    vec3 punchyAccent = mix(uAccentColor, vec3(1.0, 0.95, 0.9), 0.18);
    vec3 hotCore = mix(uAccentColor, vec3(1.0), 0.75);

    vec3 col = obsidianBase + deepTint * centerCorona;
    col = mix(col, deepTint, plumes * radialFrame * 0.85);
    col += punchyAccent * (plumes * 0.55 + filaments * 0.68) * innerRim;
    col += mix(punchyAccent, hotCore, 0.65) * particles * 1.65;

    vec3 solidBase = vec3(0.016, 0.016, 0.027);
    vec3 finalCol = mix(solidBase, col, clamp(uReveal, 0.0, 1.0));
    finalCol += ditherNoise(gl_FragCoord.xy) / 255.0;

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

function hexToRgb(hex: string): [number, number, number] {
  let c = hex.replace('#', '');
  if (c.length === 3) {
    c = c.split('').map((char) => char + char).join('');
  }
  const num = parseInt(c, 16);
  if (isNaN(num)) return [0.9, 0.12, 0.2];
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  ];
}

interface SharedBackdropData {
  isOpen: boolean;
  accentColor: string;
  reveal: number;
  onClose?: () => void;
}

let activeBackdrop: SharedBackdropData = {
  isOpen: false,
  accentColor: '#E61E32',
  reveal: 0,
};

const listeners = new Set<(data: SharedBackdropData) => void>();
const revealListeners = new Set<(reveal: number) => void>();

export function setSharedBackdrop(update: Partial<SharedBackdropData>) {
  activeBackdrop = { ...activeBackdrop, ...update };
  listeners.forEach((l) => l(activeBackdrop));
}

// Imperative 60fps reveal updater (avoids React tree re-renders during GSAP tweens)
export function setSharedBackdropReveal(reveal: number) {
  const prevVisible = activeBackdrop.isOpen && activeBackdrop.reveal > 0.02;
  const nextVisible = activeBackdrop.isOpen && reveal > 0.02;
  activeBackdrop.reveal = reveal;
  revealListeners.forEach((l) => l(reveal));
  if (prevVisible !== nextVisible) {
    listeners.forEach((l) => l({ ...activeBackdrop }));
  }
}

export function useIsAnyPopupOpen(): boolean {
  const checkOpen = () =>
    (activeBackdrop.isOpen && activeBackdrop.reveal > 0.02) ||
    (typeof window !== 'undefined' &&
      (Boolean((window as any).__SETUP_OPEN) ||
        Boolean((window as any).__LANDSCAPE_GATE_ACTIVE)));

  const [isOpen, setIsOpen] = useState(checkOpen);

  useEffect(() => {
    const l = (d: SharedBackdropData) => {
      const isBlocked =
        typeof window !== 'undefined' &&
        (Boolean((window as any).__SETUP_OPEN) ||
          Boolean((window as any).__LANDSCAPE_GATE_ACTIVE));
      setIsOpen((d.isOpen && d.reveal > 0.02) || isBlocked);
    };
    listeners.add(l);

    const onStateChange = () => {
      setIsOpen(checkOpen());
    };
    window.addEventListener('setup-visibility-change', onStateChange);
    window.addEventListener('landscape-gate-change', onStateChange);

    return () => {
      listeners.delete(l);
      window.removeEventListener('setup-visibility-change', onStateChange);
      window.removeEventListener('landscape-gate-change', onStateChange);
    };
  }, []);

  return isOpen;
}

export function isAnyPopupOpenNow(): boolean {
  return (
    (activeBackdrop.isOpen && activeBackdrop.reveal > 0.02) ||
    (typeof window !== 'undefined' &&
      (Boolean((window as any).__SETUP_OPEN) ||
        Boolean((window as any).__LANDSCAPE_GATE_ACTIVE)))
  );
}

export const PopupWebGLBackdrop: React.FC<PopupWebGLBackdropProps> = ({
  accentColor = '#E61E32',
  reveal = 1.0,
  onClose,
}) => {
  useEffect(() => {
    setSharedBackdrop({
      isOpen: true,
      accentColor,
      reveal,
      onClose,
    });
    return () => {
      setSharedBackdrop({
        isOpen: false,
        reveal: 0,
        onClose: undefined,
      });
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setSharedBackdrop({ accentColor, onClose });
  }, [accentColor, onClose]);

  useEffect(() => {
    setSharedBackdropReveal(reveal);
  }, [reveal]);

  return null;
};

export const SharedPopupWebGLBackdrop: React.FC = () => {
  const profile = useGpuProfile();
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const isLowEndRef = useRef(profile.isLowEndOrIntelHD);
  isLowEndRef.current = profile.isLowEndOrIntelHD;

  const [backdrop, setBackdrop] = useState<SharedBackdropData>(activeBackdrop);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animIdRef = useRef<number>(0);
  const isRunningRef = useRef<boolean>(false);
  const startLoopRef = useRef<(() => void) | null>(null);
  const stopLoopRef = useRef<(() => void) | null>(null);
  const backdropRef = useRef<SharedBackdropData>(backdrop);
  backdropRef.current = backdrop;

  useEffect(() => {
    listeners.add(setBackdrop);
    const onReveal = (val: number) => {
      backdropRef.current.reveal = val;
      const isVis = backdropRef.current.isOpen && val > 0.01;
      if (containerRef.current) {
        containerRef.current.style.opacity = isVis ? String(Math.max(val, 0.001)) : '0';
        containerRef.current.style.visibility = isVis ? 'visible' : 'hidden';
        containerRef.current.style.pointerEvents = isVis ? 'auto' : 'none';
      }
      if (isVis && !document.hidden) {
        startLoopRef.current?.();
      } else if (!isVis) {
        stopLoopRef.current?.();
      }
    };
    revealListeners.add(onReveal);
    return () => {
      listeners.delete(setBackdrop);
      revealListeners.delete(onReveal);
    };
  }, []);

  // Re-run resize cleanly when GPU profile resolves without recompiling shaders
  useEffect(() => {
    window.dispatchEvent(new Event('resize'));
  }, [profile.isLowEndOrIntelHD]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = (canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    }) || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl || gl.isContextLost()) return;

    let program: WebGLProgram | null = null;
    let vert: WebGLShader | null = null;
    let frag: WebGLShader | null = null;
    let buf: WebGLBuffer | null = null;
    let uResLoc: WebGLUniformLocation | null = null;
    let uTimeLoc: WebGLUniformLocation | null = null;
    let uAccentLoc: WebGLUniformLocation | null = null;
    let uRevealLoc: WebGLUniformLocation | null = null;
    let uLowEndLoc: WebGLUniformLocation | null = null;

    const initGL = () => {
      vert = gl.createShader(gl.VERTEX_SHADER)!;
      gl.shaderSource(vert, VERT_SHADER);
      gl.compileShader(vert);

      frag = gl.createShader(gl.FRAGMENT_SHADER)!;
      gl.shaderSource(frag, FRAG_SHADER);
      gl.compileShader(frag);

      program = gl.createProgram()!;
      gl.attachShader(program, vert);
      gl.attachShader(program, frag);
      gl.linkProgram(program);
      gl.useProgram(program);

      buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
      );

      const posAttr = gl.getAttribLocation(program, 'position');
      gl.enableVertexAttribArray(posAttr);
      gl.vertexAttribPointer(posAttr, 2, gl.FLOAT, false, 0, 0);

      uResLoc = gl.getUniformLocation(program, 'uResolution');
      uTimeLoc = gl.getUniformLocation(program, 'uTime');
      uAccentLoc = gl.getUniformLocation(program, 'uAccentColor');
      uRevealLoc = gl.getUniformLocation(program, 'uReveal');
      uLowEndLoc = gl.getUniformLocation(program, 'uIsLowEnd');
    };

    initGL();

    const resize = () => {
      if (gl.isContextLost()) return;
      const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
      // Crisp 1.35x–1.5x scale on phones & dedicated PCs (only drop to 0.75 on weak Intel HD laptops):
      const scale = profileRef.current.isLowEndOrIntelHD ? 0.75 : Math.min(dpr, 1.5);
      canvas.width = Math.max(128, Math.round(window.innerWidth * scale));
      canvas.height = Math.max(128, Math.round(window.innerHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();

    const onContextLost = (e: Event) => {
      e.preventDefault();
      isRunningRef.current = false;
      if (animIdRef.current) cancelAnimationFrame(animIdRef.current);
      animIdRef.current = 0;
    };

    const onContextRestored = () => {
      initGL();
      resize();
      checkRunLoop();
    };

    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.addEventListener('webglcontextrestored', onContextRestored, false);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);

    let lastFrameTime = performance.now();
    let elapsed = 0;

    const render = (now: number) => {
      if (document.hidden || !backdropRef.current.isOpen || backdropRef.current.reveal <= 0.01) {
        isRunningRef.current = false;
        animIdRef.current = 0;
        return;
      }
      animIdRef.current = requestAnimationFrame(render);

      const rawDt = now - lastFrameTime;
      if (rawDt < 15.5) return;
      lastFrameTime = now;

      // Bounded dt prevents precision loss in long-running tabs
      elapsed = (elapsed + Math.min(rawDt * 0.001, 0.05)) % 600.0;
      const [r, g, b] = hexToRgb(backdropRef.current.accentColor || '#E61E32');

      gl.useProgram(program);
      gl.uniform2f(uResLoc, canvas.width, canvas.height);
      gl.uniform1f(uTimeLoc, elapsed);
      gl.uniform3f(uAccentLoc, r, g, b);
      gl.uniform1f(uRevealLoc, backdropRef.current.reveal);
      gl.uniform1f(uLowEndLoc, isLowEndRef.current ? 1.0 : 0.0);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    const startLoop = () => {
      if (!isRunningRef.current && !gl.isContextLost()) {
        isRunningRef.current = true;
        lastFrameTime = performance.now();
        animIdRef.current = requestAnimationFrame(render);
      }
    };
    startLoopRef.current = startLoop;

    const stopLoop = () => {
      if (isRunningRef.current) {
        isRunningRef.current = false;
        if (animIdRef.current) cancelAnimationFrame(animIdRef.current);
        animIdRef.current = 0;
      }
    };
    stopLoopRef.current = stopLoop;

    const checkRunLoop = () => {
      const shouldRun = backdropRef.current.isOpen && backdropRef.current.reveal > 0.01 && !document.hidden;
      if (shouldRun) startLoop();
      else stopLoop();
    };

    document.addEventListener('visibilitychange', checkRunLoop);
    checkRunLoop();

    const stateUnsub = (data: SharedBackdropData) => {
      const shouldRun = data.isOpen && data.reveal > 0.01 && !document.hidden;
      if (shouldRun) startLoop();
      else stopLoop();
    };
    listeners.add(stateUnsub);

    return () => {
      startLoopRef.current = null;
      stopLoopRef.current = null;
      listeners.delete(stateUnsub);
      document.removeEventListener('visibilitychange', checkRunLoop);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      stopLoop();
      if (buf) gl.deleteBuffer(buf);
      if (program) gl.deleteProgram(program);
      if (vert) gl.deleteShader(vert);
      if (frag) gl.deleteShader(frag);
    };
  }, []);

  const isVisible = backdrop.isOpen && backdrop.reveal > 0.01;

  return (
    <div
      ref={containerRef}
      onClick={backdrop.onClose}
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
      className={`fixed inset-0 z-[250] bg-[#040407] overflow-hidden select-none ${
        isVisible ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      style={{
        opacity: isVisible ? Math.max(backdrop.reveal, 0.001) : 0,
        visibility: isVisible ? 'visible' : 'hidden',
        pointerEvents: isVisible ? 'auto' : 'none',
      }}
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full block absolute inset-0 pointer-events-none"
      />
    </div>
  );
};

// Zero-Re-Render 3D Card Tilt Hook driven by CSS Custom Properties & RAF
export function usePopup3DTilt(maxTilt = 2.5) {
  const rafRef = useRef<number>(0);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      const rect = el.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const normX = (x / rect.width) * 2 - 1;
      const normY = (y / rect.height) * 2 - 1;

      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        el.style.setProperty('--rx', `${(-normY * maxTilt).toFixed(2)}deg`);
        el.style.setProperty('--ry', `${(normX * maxTilt).toFixed(2)}deg`);
        el.style.setProperty('--sx', `${((x / rect.width) * 100).toFixed(1)}%`);
        el.style.setProperty('--sy', `${((y / rect.height) * 100).toFixed(1)}%`);
      });
    },
    [maxTilt]
  );

  const handleMouseLeave = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--sx', '50%');
    el.style.setProperty('--sy', '50%');
  }, []);

  return {
    tiltStyle: {
      transform: 'perspective(1200px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))',
      transition: 'transform 0.12s ease-out',
    } as React.CSSProperties,
    sheenStyle: {
      background:
        'radial-gradient(circle 420px at var(--sx, 50%) var(--sy, 50%), rgba(255, 255, 255, 0.08), transparent 75%)',
    } as React.CSSProperties,
    handleMouseMove,
    handleMouseLeave,
  };
}

export default PopupWebGLBackdrop;
