import React, { useRef, useEffect } from 'react';
import { useGpuProfile } from '../utils/gpuTier';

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
  precision highp float;
  uniform float uTime;
  uniform float uPulse;
  uniform vec2 uResolution;
  uniform vec3 uColor;

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;

    // Smooth horizontal edge fade (zero rectangular borders!)
    float edgeFadeX = smoothstep(0.01, 0.16, uv.x) * smoothstep(0.99, 0.84, uv.x);

    // 1. Razor-clean glowing horizontal energy seam right along the top border (uv.y = 1.0)
    float distFromTop = 1.0 - uv.y;
    float topSeamHot = smoothstep(0.025, 0.0, distFromTop) * 3.2;
    float topSeamGlow = smoothstep(0.14, 0.0, distFromTop) * 1.5;
    float seam = (topSeamHot + topSeamGlow) * edgeFadeX;

    // 2. Smooth downward volumetric light-wash (soft power falloff, ZERO squiggles!)
    float downwardWash = pow(uv.y, 2.0) * 0.72 * edgeFadeX;

    // 3. Subtle rising micro-embers in activeSeries.color (fine particle sparks, zero noise lines)
    float t = uTime * 0.75;
    float embers = 0.0;
    for (float i = 0.0; i < 7.0; i += 1.0) {
      vec2 sparkPos = vec2(
        fract(sin(i * 87.345 + 1.23) * 43758.54),
        fract(sin(i * 47.123 + 4.56) * 28461.12 + t * 0.22)
      );
      float d = length((uv - sparkPos) * vec2(1.0, 2.2));
      embers += smoothstep(0.016, 0.002, d) * smoothstep(0.0, 0.4, sparkPos.y) * 0.75;
    }

    // Pulse wave when hovering new series
    float pulse = uPulse * 0.55;

    // Colors: base series color + white-hot specular seam
    vec3 baseColor = uColor;
    vec3 whiteHot = vec3(1.0, 0.98, 0.95);
    vec3 washColor = baseColor * 0.38;

    vec3 col = washColor * (downwardWash + pulse * pow(uv.y, 1.4));
    col += mix(baseColor, whiteHot, 0.80) * seam;
    col += mix(baseColor, whiteHot, 0.35) * embers * edgeFadeX;

    float finalAlpha = clamp((downwardWash * 0.55 + seam * 0.96 + embers * 0.80) * (1.0 + pulse), 0.0, 0.92);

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
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const targetColorRef = useRef<[number, number, number]>(hexToRgb(color));
  const currentColorRef = useRef<[number, number, number]>(hexToRgb(color));
  const pulseRef = useRef(1.0);
  const isVisibleRef = useRef(false);
  const animIdRef = useRef(0);
  const renderFnRef = useRef<((now: number) => void) | null>(null);

  // Update target color on prop change
  useEffect(() => {
    targetColorRef.current = hexToRgb(color);
  }, [color]);

  // Trigger pulse wave on series switch
  useEffect(() => {
    pulseRef.current = 1.0;
  }, [triggerKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const isMobileGPU =
      typeof window !== 'undefined' &&
      (window.innerWidth < 1024 || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent));

    const gl = (canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    }) || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl || gl.isContextLost()) return;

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

    const vs = createShader(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = createShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

    gl.useProgram(program);

    const quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posAttr = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(posAttr);
    gl.vertexAttribPointer(posAttr, 2, gl.FLOAT, false, 0, 0);

    const uTimeLoc = gl.getUniformLocation(program, 'uTime');
    const uPulseLoc = gl.getUniformLocation(program, 'uPulse');
    const uResolutionLoc = gl.getUniformLocation(program, 'uResolution');
    const uColorLoc = gl.getUniformLocation(program, 'uColor');

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const startTime = performance.now();

    const resize = () => {
      const scale = profile.shaderScale;
      const w = Math.floor((canvas.clientWidth || 300) * scale);
      const h = Math.floor((canvas.clientHeight || 120) * scale);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const render = (now: number) => {
      if (!isVisibleRef.current || document.hidden) {
        animIdRef.current = 0;
        return;
      }
      animIdRef.current = requestAnimationFrame(render);
      const elapsed = (now - startTime) * 0.001;

      // Smooth color lerp
      const cur = currentColorRef.current;
      const tgt = targetColorRef.current;
      cur[0] += (tgt[0] - cur[0]) * 0.12;
      cur[1] += (tgt[1] - cur[1]) * 0.12;
      cur[2] += (tgt[2] - cur[2]) * 0.12;

      // Decay pulse
      pulseRef.current *= 0.94;

      gl.useProgram(program);
      gl.uniform1f(uTimeLoc, elapsed);
      gl.uniform1f(uPulseLoc, pulseRef.current);
      gl.uniform2f(uResolutionLoc, canvas.width, canvas.height);
      gl.uniform3f(uColorLoc, cur[0], cur[1], cur[2]);

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    renderFnRef.current = render;

    // Strict IntersectionObserver to completely halt RAF when scrolled out
    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisibleRef.current = entry.isIntersecting;
        if (entry.isIntersecting && !document.hidden && !animIdRef.current && renderFnRef.current) {
          animIdRef.current = requestAnimationFrame(renderFnRef.current);
        } else if (!entry.isIntersecting && animIdRef.current) {
          cancelAnimationFrame(animIdRef.current);
          animIdRef.current = 0;
        }
      },
      { rootMargin: '100px' }
    );
    observer.observe(canvas);

    const handleVisibility = () => {
      if (document.hidden && animIdRef.current) {
        cancelAnimationFrame(animIdRef.current);
        animIdRef.current = 0;
      } else if (!document.hidden && isVisibleRef.current && !animIdRef.current && renderFnRef.current) {
        animIdRef.current = requestAnimationFrame(renderFnRef.current);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      renderFnRef.current = null;
      if (animIdRef.current) cancelAnimationFrame(animIdRef.current);
      observer.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', resize);
      if (quadBuffer) gl.deleteBuffer(quadBuffer);
      if (program) gl.deleteProgram(program);
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
    };
  }, [profile.shaderScale]);

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none select-none ${className}`}
      style={{ display: 'block' }}
    />
  );
};
