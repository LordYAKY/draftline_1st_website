import React, { useRef, useState, useEffect } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useSiteData } from '../context/SiteDataContext';
import { useGpuProfile } from '../utils/gpuTier';
import { useIsAnyPopupOpen } from './PopupWebGLBackdrop';

gsap.registerPlugin(ScrollTrigger);

function hexToVec3(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (isNaN(num)) return [0.902, 0.118, 0.196]; // Default #E61E32
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  ];
}

interface ShaderDividerProps {
  accentColor?: string;
  secondaryColor?: string;
  direction?: 'ltr' | 'rtl';
  prevSectionId?: string;
  nextSectionId?: string;
}

const VERTEX_SHADER = `
  attribute vec2 position;
  void main() {
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif

  uniform float uTime;
  uniform float uProgress;
  uniform float uFlowPhase;
  uniform vec3 uDividerColor;
  uniform vec2 uResolution;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
    m = m*m; m = m*m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
    vec3 g;
    g.x  = a0.x  * x0.x  + h.x  * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  float continuousEmbers(vec2 uv, float aspect, float phase, float densityScale) {
    // Continuous left-to-right flow across the entire divider (zero mirror fold at center!)
    vec2 metricP = vec2(uv.x * aspect * 0.32 * densityScale - phase * densityScale, (uv.y - 0.5) * densityScale * 0.85);
    metricP.y += sin(metricP.x * 0.9 + uTime * 0.55) * 0.08;

    vec2 id = floor(metricP);
    vec2 local = fract(metricP) - 0.5;
    float seed = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
    if (seed < 0.56) return 0.0;

    vec2 jitter = (vec2(fract(seed * 17.3), fract(seed * 43.7)) - 0.5) * 0.34;
    vec2 p = local - jitter;

    float d = length(vec2(p.x * 0.85, p.y * 1.15));
    float orb = smoothstep(0.22, 0.0, d) * exp(-d * d * 24.0);
    float twinkle = 0.72 + 0.28 * sin(uTime * 1.1 + seed * 62.8);
    return orb * twinkle;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;
    float aspect = uResolution.x / max(uResolution.y, 1.0);

    // Activates at 1% scroll (0.005 -> 0.025):
    float startGate = smoothstep(0.005, 0.025, uProgress);
    float span = mix(0.25, 0.92, smoothstep(0.01, 0.55, uProgress));

    // Continuous unbroken line: symmetric distance ONLY for outer edge taper
    float edgeTaper = smoothstep(0.0, 0.22, uv.x) * smoothstep(1.0, 0.78, uv.x) * exp(-pow((uv.x - 0.5) * 1.8 / max(span, 0.01), 2.0)) * startGate;

    // Continuous left-to-right plasma wave across the seam (no mirrored fold!)
    float wave = snoise(vec2(uv.x * 8.5 - uFlowPhase * 2.2, uTime * 0.45)) * 0.026 * edgeTaper;
    float dy = abs(uv.y - 0.5 + wave);
    float verticalBounds = smoothstep(0.48, 0.05, abs(uv.y - 0.5));

    float hotCore = exp(-dy * 14.0) * edgeTaper;
    float plasmaAura = exp(-dy * 4.2) * edgeTaper * (0.72 + 0.28 * snoise(vec2(uv.x * 10.0 - uFlowPhase * 2.8, uv.y * 3.5)));
    float seamTrack = exp(-abs(uv.y - 0.5) * 32.0) * edgeTaper * 0.50;

    // Embers trailing continuously left-to-right, masked smoothly at edges:
    float emberMask = edgeTaper * verticalBounds * exp(-dy * 3.0);
    float e1 = continuousEmbers(uv, aspect, uFlowPhase, 5.5);
    float e2 = continuousEmbers(uv + vec2(0.19, 0.11), aspect, uFlowPhase * 1.2, 8.5) * 0.75;
    float embers = (e1 + e2) * emberMask * 2.4;

    vec3 deepAura = uDividerColor * 0.72;
    vec3 vibrantMid = clamp(uDividerColor * 1.25, 0.0, 1.0);
    vec3 hotCoreColor = mix(uDividerColor, vec3(1.0, 0.90, 0.92), 0.75);

    vec3 col = deepAura * (plasmaAura + seamTrack);
    col = mix(col, vibrantMid, smoothstep(0.08, 0.55, hotCore + embers * 0.55));
    col += hotCoreColor * (pow(hotCore, 1.45) * 1.25 + embers * 1.15);

    float alpha = clamp((plasmaAura * 0.88 + hotCore + embers + seamTrack) * verticalBounds, 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const ShaderDivider: React.FC<ShaderDividerProps> = ({
  direction: _direction,
  prevSectionId: _prevSectionId,
  nextSectionId: _nextSectionId,
}) => {
  const profile = useGpuProfile();
  const isPopupOpen = useIsAnyPopupOpen();
  const isPopupOpenRef = useRef(isPopupOpen);
  isPopupOpenRef.current = isPopupOpen;
  const { themeColors } = useSiteData();
  const dividerHex = themeColors?.dividerColor || themeColors?.primaryAccent || '#E61E32';

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isVisibleRef = useRef(false);
  const animIdRef = useRef(0);
  const renderFnRef = useRef<((now: number) => void) | null>(null);

  // Smooth divider progress
  const targetProgressRef = useRef(0);
  const displayProgressRef = useRef(0);
  const flowPhaseRef = useRef(0);
  const lastTimeRef = useRef(performance.now());

  // Sleep/wake RAF loop when popups open/close
  useEffect(() => {
    if (isPopupOpen) {
      if (animIdRef.current) {
        cancelAnimationFrame(animIdRef.current);
        animIdRef.current = 0;
      }
    } else if (isVisibleRef.current && !document.hidden && !animIdRef.current && renderFnRef.current) {
      lastTimeRef.current = performance.now();
      animIdRef.current = requestAnimationFrame(renderFnRef.current);
    }
  }, [isPopupOpen]);

  // 1. IntersectionObserver to completely sleep/resume RAF loop when off-screen
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisibleRef.current = entry.isIntersecting;
        if (entry.isIntersecting && !document.hidden && !animIdRef.current && renderFnRef.current) {
          lastTimeRef.current = performance.now();
          animIdRef.current = requestAnimationFrame(renderFnRef.current);
        } else if (!entry.isIntersecting && animIdRef.current) {
          cancelAnimationFrame(animIdRef.current);
          animIdRef.current = 0;
        }
      },
      { rootMargin: '100px' }
    );
    observer.observe(el);

    const handleVisibility = () => {
      if (document.hidden && animIdRef.current) {
        cancelAnimationFrame(animIdRef.current);
        animIdRef.current = 0;
      } else if (!document.hidden && isVisibleRef.current && !animIdRef.current && renderFnRef.current) {
        lastTimeRef.current = performance.now();
        animIdRef.current = requestAnimationFrame(renderFnRef.current);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // 2. ScrollTrigger for Beam Progress (start: 'top 92%', end: 'bottom 8%', scrub: 0.4)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const stSlice = ScrollTrigger.create({
      trigger: el,
      start: 'top 92%',
      end: 'bottom 8%',
      scrub: 0.4,
      onUpdate: (self) => {
        targetProgressRef.current = self.progress;
      },
    });

    return () => {
      stSlice.kill();
    };
  }, []);

  // 3. WebGL Lifecycle: Compiled ONCE on mount, kept mounted permanently to prevent GPU stalls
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

    const createShader = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('ShaderDivider compile error:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vertShader = createShader(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fragShader = createShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vertShader || !fragShader) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vertShader);
    gl.attachShader(program, fragShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('ShaderDivider link error:', gl.getProgramInfoLog(program));
      return;
    }
    gl.useProgram(program);

    const quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([
        -1.0, -1.0,
         1.0, -1.0,
        -1.0,  1.0,
        -1.0,  1.0,
         1.0, -1.0,
         1.0,  1.0,
      ]),
      gl.STATIC_DRAW
    );

    const posAttr = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(posAttr);
    gl.vertexAttribPointer(posAttr, 2, gl.FLOAT, false, 0, 0);

    const uTimeLoc = gl.getUniformLocation(program, 'uTime');
    const uProgressLoc = gl.getUniformLocation(program, 'uProgress');
    const uFlowPhaseLoc = gl.getUniformLocation(program, 'uFlowPhase');
    const uResolutionLoc = gl.getUniformLocation(program, 'uResolution');
    const uDividerColorLoc = gl.getUniformLocation(program, 'uDividerColor');

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    canvas.addEventListener('webglcontextlost', handleContextLost, false);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0.0, 0.0, 0.0, 0.0);

    lastTimeRef.current = performance.now();

    const resize = () => {
      const width = canvas.offsetWidth || 1200;
      const height = canvas.offsetHeight || 72;
      const scale = profile.shaderScale;
      const displayW = Math.max(64, Math.floor(width * scale));
      const displayH = Math.max(16, Math.floor(height * scale));

      if (canvas.width !== displayW || canvas.height !== displayH) {
        canvas.width = displayW;
        canvas.height = displayH;
        gl.viewport(0, 0, displayW, displayH);
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const render = (now: number) => {
      if (isPopupOpenRef.current || !isVisibleRef.current || document.hidden) {
        animIdRef.current = 0;
        return;
      }

      animIdRef.current = requestAnimationFrame(render);
      const dt = Math.min((now - lastTimeRef.current) * 0.001, 0.033);
      lastTimeRef.current = now;

      // Gentle, slower divider glide speed:
      const diff = targetProgressRef.current - displayProgressRef.current;
      const maxStep = dt * 0.52;
      const step = THREE.MathUtils.clamp(diff * 3.6 * dt, -maxStep, maxStep);
      displayProgressRef.current += step;

      // Gentle, slower particle & wave flow speed (60% slower):
      flowPhaseRef.current += dt * 0.28;

      gl.clearColor(0.0, 0.0, 0.0, 0.0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      const [dr, dg, db] = hexToVec3(dividerHex);

      gl.useProgram(program);
      gl.uniform1f(uTimeLoc, now * 0.001);
      gl.uniform1f(uProgressLoc, displayProgressRef.current);
      gl.uniform1f(uFlowPhaseLoc, flowPhaseRef.current);
      gl.uniform2f(uResolutionLoc, canvas.width, canvas.height);
      gl.uniform3f(uDividerColorLoc, dr, dg, db);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    renderFnRef.current = render;
    if (isVisibleRef.current && !document.hidden) {
      animIdRef.current = requestAnimationFrame(render);
    }

    return () => {
      renderFnRef.current = null;
      if (animIdRef.current) cancelAnimationFrame(animIdRef.current);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      if (quadBuffer) gl.deleteBuffer(quadBuffer);
      if (program) gl.deleteProgram(program);
      if (vertShader) gl.deleteShader(vertShader);
      if (fragShader) gl.deleteShader(fragShader);
    };
  }, [dividerHex, profile.shaderScale]);

  return (
    <div
      ref={containerRef}
      className="relative w-full -my-[36px] h-[72px] z-30 pointer-events-none select-none overflow-visible bg-transparent"
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full block pointer-events-none bg-transparent"
        style={{ background: 'transparent' }}
      />
    </div>
  );
};
export default ShaderDivider;
