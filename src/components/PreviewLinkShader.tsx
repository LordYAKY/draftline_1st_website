import React, { useRef, useEffect } from 'react';
import { useGpuProfile } from '../utils/gpuTier';
import { useIsAnyPopupOpen } from './PopupWebGLBackdrop';

interface PreviewLinkShaderProps {
  color?: string;
  triggerKey?: string;
  className?: string;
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
  uniform float uPulse;
  uniform float uIsLowEnd;
  uniform vec2 uResolution;
  uniform vec3 uColor;

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;

    // Smooth horizontal and bottom edge feathering (zero rectangular borders)
    float edgeFadeX = smoothstep(0.01, 0.16, uv.x) * smoothstep(0.99, 0.84, uv.x);
    float edgeFadeBottom = smoothstep(0.0, 0.22, uv.y);

    // 1. Razor-clean glowing horizontal energy seam along top border (uv.y = 1.0)
    float distFromTop = 1.0 - uv.y;
    float topSeamHot = smoothstep(0.025, 0.0, distFromTop) * 3.2;
    float topSeamGlow = smoothstep(0.14, 0.0, distFromTop) * 1.5;
    float seam = (topSeamHot + topSeamGlow) * edgeFadeX;

    // 2. Smooth downward volumetric light-wash + downward shockwave pulse on series switch
    float downwardWash = pow(uv.y, 2.0) * 0.72 * edgeFadeX * edgeFadeBottom;
    float waveFront = (1.0 - uPulse) * 0.72;
    float pulseWave = exp(-pow((distFromTop - waveFront) * 8.5, 2.0)) * uPulse * 0.85 * edgeFadeX * edgeFadeBottom;

    // 3. Subtle rising micro-embers in activeSeries.color
    float t = uTime * 0.75;
    float embers = 0.0;
    for (int i = 0; i < 7; i++) {
      if (i >= 4 && uIsLowEnd > 0.5) break;
      float fi = float(i);
      vec2 sparkPos = vec2(
        fract(sin(fi * 87.345 + 1.23) * 43758.54),
        fract(sin(fi * 47.123 + 4.56) * 28461.12 + t * 0.22)
      );
      float d = length((uv - sparkPos) * vec2(1.0, 2.2));
      embers += smoothstep(0.016, 0.002, d)
              * smoothstep(0.08, 0.42, sparkPos.y)
              * smoothstep(0.98, 0.75, sparkPos.y)
              * 0.75;
    }

    vec3 baseColor = uColor;
    vec3 whiteHot = vec3(1.0, 0.98, 0.95);
    vec3 washColor = baseColor * 0.38;

    vec3 col = washColor * (downwardWash + uPulse * 0.45 * pow(uv.y, 1.4) * edgeFadeX * edgeFadeBottom);
    col += mix(baseColor, whiteHot, 0.55) * pulseWave;
    col += mix(baseColor, whiteHot, 0.80) * seam;
    col += mix(baseColor, whiteHot, 0.35) * embers * edgeFadeX * edgeFadeBottom;

    float finalAlpha = clamp(
      (downwardWash * 0.55 + pulseWave * 0.65 + seam * 0.96 + embers * 0.80) * (1.0 + uPulse * 0.35),
      0.0,
      0.92
    );

    gl_FragColor = vec4(col * finalAlpha, finalAlpha);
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

export const PreviewLinkShader: React.FC<PreviewLinkShaderProps> = ({
  color = '#E61E32',
  triggerKey,
  className = '',
}) => {
  const profile = useGpuProfile();
  const isPopupOpen = useIsAnyPopupOpen();

  const shaderScaleRef = useRef(profile.shaderScale);
  shaderScaleRef.current = profile.shaderScale;

  const isLowEndRef = useRef(profile.isLowEndOrIntelHD || profile.isMobile);
  isLowEndRef.current = profile.isLowEndOrIntelHD || profile.isMobile;

  const isPopupOpenRef = useRef(isPopupOpen);
  isPopupOpenRef.current = isPopupOpen;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const targetColorRef = useRef<[number, number, number]>(hexToRgb(color));
  const currentColorRef = useRef<[number, number, number]>(hexToRgb(color));
  const pulseRef = useRef(1.0);
  const isVisibleRef = useRef(false);
  const animIdRef = useRef(0);
  const renderFnRef = useRef<((now: number) => void) | null>(null);
  const resizeFnRef = useRef<(() => void) | null>(null);
  const lastTimeRef = useRef(performance.now());
  const elapsedRef = useRef(0);

  const isOccluded = () =>
    isPopupOpenRef.current ||
    document.hidden ||
    (typeof window !== 'undefined' &&
      (Boolean((window as any).__SETUP_OPEN) || Boolean((window as any).__LANDSCAPE_GATE_ACTIVE)));

  const syncLoopState = () => {
    const shouldRun = isVisibleRef.current && !isOccluded();
    if (shouldRun && !animIdRef.current && renderFnRef.current) {
      lastTimeRef.current = performance.now();
      animIdRef.current = requestAnimationFrame(renderFnRef.current);
    } else if (!shouldRun && animIdRef.current) {
      cancelAnimationFrame(animIdRef.current);
      animIdRef.current = 0;
    }
  };

  useEffect(() => {
    targetColorRef.current = hexToRgb(color);
  }, [color]);

  useEffect(() => {
    pulseRef.current = 1.0;
  }, [triggerKey]);

  useEffect(() => {
    syncLoopState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPopupOpen]);

  useEffect(() => {
    resizeFnRef.current?.();
  }, [profile.shaderScale]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = (canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    }) || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl || gl.isContextLost()) return;

    let program: WebGLProgram | null = null;
    let vs: WebGLShader | null = null;
    let fs: WebGLShader | null = null;
    let quadBuffer: WebGLBuffer | null = null;
    let uTimeLoc: WebGLUniformLocation | null = null;
    let uPulseLoc: WebGLUniformLocation | null = null;
    let uIsLowEndLoc: WebGLUniformLocation | null = null;
    let uResolutionLoc: WebGLUniformLocation | null = null;
    let uColorLoc: WebGLUniformLocation | null = null;

    const createShader = (type: number, src: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const initGL = () => {
      vs = createShader(gl.VERTEX_SHADER, VERTEX_SHADER);
      fs = createShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      if (!vs || !fs) return false;

      program = gl.createProgram();
      if (!program) return false;
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;

      gl.useProgram(program);

      quadBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
      );

      const posAttr = gl.getAttribLocation(program, 'position');
      gl.enableVertexAttribArray(posAttr);
      gl.vertexAttribPointer(posAttr, 2, gl.FLOAT, false, 0, 0);

      uTimeLoc = gl.getUniformLocation(program, 'uTime');
      uPulseLoc = gl.getUniformLocation(program, 'uPulse');
      uIsLowEndLoc = gl.getUniformLocation(program, 'uIsLowEnd');
      uResolutionLoc = gl.getUniformLocation(program, 'uResolution');
      uColorLoc = gl.getUniformLocation(program, 'uColor');

      gl.disable(gl.BLEND);
      return true;
    };

    if (!initGL()) return;

    const resize = () => {
      if (gl.isContextLost()) return;
      const scale = shaderScaleRef.current;
      const w = Math.max(64, Math.floor((canvas.clientWidth || 300) * scale));
      const h = Math.max(32, Math.floor((canvas.clientHeight || 120) * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };
    resizeFnRef.current = resize;
    resize();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    resizeObserver?.observe(canvas);
    window.addEventListener('resize', resize);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (animIdRef.current) {
        cancelAnimationFrame(animIdRef.current);
        animIdRef.current = 0;
      }
    };

    const onContextRestored = () => {
      if (initGL()) {
        resize();
        syncLoopState();
      }
    };

    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.addEventListener('webglcontextrestored', onContextRestored, false);

    lastTimeRef.current = performance.now();

    const render = (now: number) => {
      if (!isVisibleRef.current || isOccluded()) {
        animIdRef.current = 0;
        return;
      }
      animIdRef.current = requestAnimationFrame(render);

      const dt = Math.min((now - lastTimeRef.current) * 0.001, 0.033);
      lastTimeRef.current = now;
      elapsedRef.current = (elapsedRef.current + dt) % 600.0;

      // Frame-rate independent exponential smoothing
      const colorAlpha = 1.0 - Math.exp(-7.5 * dt);
      const cur = currentColorRef.current;
      const tgt = targetColorRef.current;
      cur[0] += (tgt[0] - cur[0]) * colorAlpha;
      cur[1] += (tgt[1] - cur[1]) * colorAlpha;
      cur[2] += (tgt[2] - cur[2]) * colorAlpha;

      pulseRef.current *= Math.exp(-3.8 * dt);
      if (pulseRef.current < 0.001) pulseRef.current = 0;

      gl.useProgram(program);
      gl.uniform1f(uTimeLoc, elapsedRef.current);
      gl.uniform1f(uPulseLoc, pulseRef.current);
      gl.uniform1f(uIsLowEndLoc, isLowEndRef.current ? 1.0 : 0.0);
      gl.uniform2f(uResolutionLoc, canvas.width, canvas.height);
      gl.uniform3f(uColorLoc, cur[0], cur[1], cur[2]);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    renderFnRef.current = render;

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisibleRef.current = entry.isIntersecting;
        syncLoopState();
      },
      { rootMargin: '100px' }
    );
    observer.observe(canvas);

    document.addEventListener('visibilitychange', syncLoopState);
    window.addEventListener('setup-visibility-change', syncLoopState);
    window.addEventListener('landscape-gate-change', syncLoopState);

    return () => {
      renderFnRef.current = null;
      resizeFnRef.current = null;
      if (animIdRef.current) cancelAnimationFrame(animIdRef.current);
      observer.disconnect();
      resizeObserver?.disconnect();
      document.removeEventListener('visibilitychange', syncLoopState);
      window.removeEventListener('setup-visibility-change', syncLoopState);
      window.removeEventListener('landscape-gate-change', syncLoopState);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      if (quadBuffer) gl.deleteBuffer(quadBuffer);
      if (program) gl.deleteProgram(program);
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none select-none ${className}`}
      style={{ display: 'block' }}
    />
  );
};
