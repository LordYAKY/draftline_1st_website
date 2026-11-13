import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useGpuProfile } from '../utils/gpuTier';

interface PopupWebGLBackdropProps {
  accentColor?: string;
  reveal?: number; // 0.0 to 1.0 for synchronized entry/exit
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

  float fbm3(vec2 p) {
    float f = 0.0;
    float w = 0.52;
    for (int i = 0; i < 3; i++) {
      f += w * (snoise(p) * 0.5 + 0.5);
      p = p * 2.03 + vec2(1.7, 9.2);
      w *= 0.48;
    }
    return f;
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
    // Crisp bright core + soft punchy halo:
    float core = smoothstep(0.09, 0.01, d);
    float halo = smoothstep(0.26, 0.02, d) * 0.45;
    float twinkle = 0.65 + 0.35 * sin(uTime * 4.0 + seed * 62.8);
    return (core + halo) * twinkle;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
    vec2 screenP = (uv - 0.5) * 2.0;
    float rScreen = length(screenP * vec2(0.85, 1.0));
    float r = length(p);
    vec2 dir = p / (r + 0.0001);

    // 1. Bounded circular orbital drift (never grows with uTime, never stretches!):
    vec2 orbit1 = vec2(cos(uTime * 0.22), sin(uTime * 0.18)) * 0.85;
    vec2 orbit2 = vec2(sin(uTime * 0.16), -cos(uTime * 0.24)) * 0.85;

    // Dual-phase radial flow loop (each phase only moves 0.0 -> 0.55 units, then crossfades seamlessly!):
    float cycle = uTime * 0.11;
    float ph0 = fract(cycle);
    float ph1 = fract(cycle + 0.5);
    float flowBlend = smoothstep(0.0, 1.0, abs(ph0 * 2.0 - 1.0));

    vec2 p0 = p * 2.2 - dir * (ph0 * 0.55) + orbit1 * 0.35;
    vec2 p1 = p * 2.2 - dir * (ph1 * 0.55) + orbit2 * 0.35 + vec2(4.7, 2.3);

    vec2 q = vec2(
      fbm2(p * 1.9 + orbit1 * 0.35),
      fbm2(p * 1.9 + vec2(5.2, 1.3) + orbit2 * 0.35)
    );

    float smoke0 = fbm3(p * 2.4 - dir * (ph0 * 0.55) + q * 1.55);
    float smoke1 = fbm3(p * 2.4 - dir * (ph1 * 0.55) + q * 1.55 + vec2(4.7, 2.3));
    float rawSmoke = mix(smoke0, smoke1, flowBlend);

    // 2. Carve DEEP DARK OBSIDIAN VALLEYS so smoke plumes are distinct & never blinding:
    float plumes = pow(smoothstep(0.32, 0.86, rawSmoke), 2.2);
    // Sharp glowing energy filaments inside the flow (bounded dual-phase crossfade):
    float fil0 = pow(1.0 - abs(snoise(p0 * 1.8 + q * 1.8)), 4.5);
    float fil1 = pow(1.0 - abs(snoise(p1 * 1.8 + q * 1.8)), 4.5);
    float filaments = mix(fil0, fil1, flowBlend);

    // 3. Widescreen radial framing: covers 100% of widescreen area edge-to-edge
    float radialFrame = smoothstep(1.45 * uReveal, 0.10, rScreen);
    float innerRim = exp(-pow(max(rScreen - 0.20, 0.0) * 1.6, 2.0)) * uReveal;

    // 4. Two layers of crisp, visible Flow Particles riding the smoke streams (bounded loop):
    float pLayer1 = flowParticles(p, q, 0.45, 7.5, 0.55);  // Larger foreground embers
    float pLayer2 = flowParticles(p + 3.1, q, 0.28, 13.0, 0.62) * 0.75; // Finer mid-depth sparks
    float particles = (pLayer1 + pLayer2) * smoothstep(1.40, 0.10, rScreen) * uReveal;

    // 5. High-contrast color composition over Deep Obsidian (#050508):
    vec3 obsidianBase = vec3(0.02, 0.02, 0.035);
    vec3 deepTint = uAccentColor * 0.28;
    vec3 punchyAccent = mix(uAccentColor, vec3(1.0, 0.95, 0.9), 0.18);
    vec3 hotCore = mix(uAccentColor, vec3(1.0), 0.75);

    vec3 col = obsidianBase;
    // Blend sculpted dark-to-punchy smoke plumes:
    col = mix(col, deepTint, plumes * radialFrame * 0.85);
    col += punchyAccent * (plumes * 0.55 + filaments * 0.65) * innerRim;
    // Add bright, unmistakable flow particles on top of the dark valleys:
    col += mix(punchyAccent, hotCore, 0.65) * particles * 1.65;

    // Solid 100% opaque obsidian base (#040407) modulated by uReveal during open/close transition
    vec3 solidBase = vec3(0.016, 0.016, 0.027);
    vec3 finalCol = mix(solidBase, col, clamp(uReveal, 0.0, 1.0));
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

export function setSharedBackdrop(update: Partial<SharedBackdropData>) {
  activeBackdrop = { ...activeBackdrop, ...update };
  listeners.forEach((l) => l(activeBackdrop));
}

export function useIsAnyPopupOpen(): boolean {
  const [isOpen, setIsOpen] = useState(activeBackdrop.isOpen);
  useEffect(() => {
    const l = (d: SharedBackdropData) => setIsOpen(d.isOpen);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return isOpen;
}

export function isAnyPopupOpenNow(): boolean {
  return activeBackdrop.isOpen;
}

// Lightweight proxy mounted inside individual modals to register their presence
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
  }, []);

  useEffect(() => {
    setSharedBackdrop({
      accentColor,
      reveal,
      onClose,
    });
  }, [accentColor, reveal, onClose]);

  return null;
};

// Permanent shared instance mounted in App.tsx (compiled once at startup, 0ms popup freeze)
export const SharedPopupWebGLBackdrop: React.FC = () => {
  const profile = useGpuProfile();
  const [backdrop, setBackdrop] = useState<SharedBackdropData>(activeBackdrop);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animIdRef = useRef<number>(0);
  const isRunningRef = useRef<boolean>(false);
  const backdropRef = useRef<SharedBackdropData>(backdrop);
  backdropRef.current = backdrop;

  useEffect(() => {
    listeners.add(setBackdrop);
    return () => {
      listeners.delete(setBackdrop);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = (canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    }) || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl || gl.isContextLost()) return;

    const vert = gl.createShader(gl.VERTEX_SHADER)!;
    gl.shaderSource(vert, VERT_SHADER);
    gl.compileShader(vert);

    const frag = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(frag, FRAG_SHADER);
    gl.compileShader(frag);

    const program = gl.createProgram()!;
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);

    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posAttr = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(posAttr);
    gl.vertexAttribPointer(posAttr, 2, gl.FLOAT, false, 0, 0);

    const uResLoc = gl.getUniformLocation(program, 'uResolution');
    const uTimeLoc = gl.getUniformLocation(program, 'uTime');
    const uAccentLoc = gl.getUniformLocation(program, 'uAccentColor');
    const uRevealLoc = gl.getUniformLocation(program, 'uReveal');

    const resize = () => {
      // 0.5x resolution (0.40x on low-end/mobile) with smooth hardware bilinear filtering
      const scale = (profile.isLowEndOrIntelHD || profile.isMobile) ? 0.40 : 0.50;
      canvas.width = Math.max(128, Math.round(window.innerWidth * scale));
      canvas.height = Math.max(128, Math.round(window.innerHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);

    const startTime = performance.now();
    let lastFrameTime = 0;

    const render = (now: number) => {
      if (document.hidden || !backdropRef.current.isOpen || backdropRef.current.reveal <= 0.001) {
        isRunningRef.current = false;
        animIdRef.current = 0;
        return;
      }
      animIdRef.current = requestAnimationFrame(render);

      // Cap at 60 FPS (15.5ms) so high refresh 144Hz/240Hz monitors do not run redundant smoke passes
      if (now - lastFrameTime < 15.5) {
        return;
      }
      lastFrameTime = now;

      const elapsed = (now - startTime) * 0.001;
      const [r, g, b] = hexToRgb(backdropRef.current.accentColor || '#E61E32');

      gl.useProgram(program);
      gl.uniform2f(uResLoc, canvas.width, canvas.height);
      gl.uniform1f(uTimeLoc, elapsed);
      gl.uniform3f(uAccentLoc, r, g, b);
      gl.uniform1f(uRevealLoc, backdropRef.current.reveal);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    const checkRunLoop = () => {
      const shouldRun = backdropRef.current.isOpen && backdropRef.current.reveal > 0.001 && !document.hidden;
      if (shouldRun && !isRunningRef.current) {
        isRunningRef.current = true;
        animIdRef.current = requestAnimationFrame(render);
      } else if (!shouldRun && isRunningRef.current) {
        isRunningRef.current = false;
        if (animIdRef.current) cancelAnimationFrame(animIdRef.current);
        animIdRef.current = 0;
      }
    };

    const handleVisibility = () => {
      checkRunLoop();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // Initial run check
    checkRunLoop();

    // Subscribe to state changes to wake/sleep RAF loop
    const stateUnsub = (data: SharedBackdropData) => {
      const shouldRun = data.isOpen && data.reveal > 0.001 && !document.hidden;
      if (shouldRun && !isRunningRef.current) {
        isRunningRef.current = true;
        animIdRef.current = requestAnimationFrame(render);
      } else if (!shouldRun && isRunningRef.current) {
        isRunningRef.current = false;
        if (animIdRef.current) cancelAnimationFrame(animIdRef.current);
        animIdRef.current = 0;
      }
    };
    listeners.add(stateUnsub);

    return () => {
      listeners.delete(stateUnsub);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      if (animIdRef.current) cancelAnimationFrame(animIdRef.current);
      if (buf) gl.deleteBuffer(buf);
      if (program) gl.deleteProgram(program);
      if (vert) gl.deleteShader(vert);
      if (frag) gl.deleteShader(frag);
    };
  }, [profile.isLowEndOrIntelHD, profile.isMobile]);

  const isVisible = backdrop.isOpen && backdrop.reveal > 0.001;

  return (
    <div
      onClick={backdrop.onClose}
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
      className={`fixed inset-0 z-[250] bg-[#040407] overflow-hidden select-none transition-opacity duration-300 ${
        isVisible ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      }`}
      style={{
        opacity: isVisible ? Math.max(backdrop.reveal, 0.001) : 0,
        pointerEvents: isVisible ? 'auto' : 'none',
        visibility: isVisible ? 'visible' : 'hidden',
      }}
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full block absolute inset-0 pointer-events-none"
      />
    </div>
  );
};

// Interactive 3D Card Tilt Hook with Dynamic Specular Glass Sheen (Used EXCLUSIVELY for Section 2 Picture Card Lightbox)
export function usePopup3DTilt(maxTilt = 2.5) {
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, sheenX: 50, sheenY: 50 });

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const normX = (x / rect.width) * 2 - 1; // -1 to 1
    const normY = (y / rect.height) * 2 - 1; // -1 to 1

    setTilt({
      rotateX: -normY * maxTilt,
      rotateY: normX * maxTilt,
      sheenX: (x / rect.width) * 100,
      sheenY: (y / rect.height) * 100,
    });
  }, [maxTilt]);

  const handleMouseLeave = useCallback(() => {
    setTilt({ rotateX: 0, rotateY: 0, sheenX: 50, sheenY: 50 });
  }, []);

  return {
    tiltStyle: {
      transform: `perspective(1200px) rotateX(${tilt.rotateX.toFixed(2)}deg) rotateY(${tilt.rotateY.toFixed(2)}deg)`,
      transition: 'transform 0.12s ease-out',
    },
    sheenStyle: {
      background: `radial-gradient(circle 420px at ${tilt.sheenX}% ${tilt.sheenY}%, rgba(255, 255, 255, 0.08), transparent 75%)`,
    },
    handleMouseMove,
    handleMouseLeave,
  };
}

export default PopupWebGLBackdrop;