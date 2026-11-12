import React, { useRef, useEffect } from 'react';
import { useGpuProfile } from '../utils/gpuTier';

const VERT_SRC = `
  attribute vec2 position;
  void main() {
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision highp float;
  uniform float uTime;
  uniform vec2 uResolution;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < FBM_OCTAVES; i++) {
      v += a * noise(p);
      p = p * 2.1 + vec2(1.4, -uTime * 0.45);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;

    // Strict radial ellipse falloff so alpha hits 0.000 long before canvas edges
    float edgeMask = smoothstep(0.42, 0.08, length((uv - 0.5) * vec2(1.0, 1.4)));
    if (edgeMask <= 0.0001) {
      gl_FragColor = vec4(0.0);
      return;
    }

    // Rising thermal flame wisps
    vec2 flameUv = vec2(uv.x * 3.2, uv.y * 1.6 - uTime * 0.85);
    float n = fbm(flameUv);

    // Tiny rising ember sparks
    vec2 emberUv = vec2(uv.x * 14.0, (uv.y - uTime * 0.65) * 8.0);
    vec2 emberId = floor(emberUv);
    vec2 emberLocal = fract(emberUv) - 0.5;
    float emberSeed = hash(emberId);
    float ember = 0.0;
    if (emberSeed > 0.82) {
      float ed = length(emberLocal);
      ember = smoothstep(0.18, 0.02, ed) * (0.6 + 0.4 * sin(uTime * 8.0 + emberSeed * 45.0));
    }

    // High-heat thermal colors (crimson -> orange -> golden core)
    vec3 colDark = vec3(0.95, 0.12, 0.08);   // Pure Crimson
    vec3 colMid  = vec3(1.0, 0.42, 0.0);    // Vibrant Fire Orange
    vec3 colHot  = vec3(1.0, 0.92, 0.55);   // Incandescent Core

    float flame = pow(n, 1.6) * (1.0 - uv.y * 0.65);
    vec3 col = mix(colDark, colMid, smoothstep(0.15, 0.55, flame));
    col = mix(col, colHot, smoothstep(0.55, 0.95, flame));
    col += colHot * ember * 1.6;

    float alpha = (flame * 0.72 + ember * 0.85) * edgeMask;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

export const BurningAuraCanvas: React.FC = () => {
  const profile = useGpuProfile();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isVisibleRef = useRef(false);
  const animIdRef = useRef(0);
  const renderFnRef = useRef<((now: number) => void) | null>(null);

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
    gl.shaderSource(vert, VERT_SRC);
    gl.compileShader(vert);

    const octaves = (profile.isLowEndOrIntelHD || profile.isMobile) ? 3 : 4;
    const finalFragSrc = `#define FBM_OCTAVES ${octaves}\n` + FRAG_SRC;
    const frag = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(frag, finalFragSrc);
    gl.compileShader(frag);

    const prog = gl.createProgram()!;
    gl.attachShader(prog, vert);
    gl.attachShader(prog, frag);
    gl.linkProgram(prog);

    gl.useProgram(prog);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(prog, 'position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uResLoc = gl.getUniformLocation(prog, 'uResolution');
    const uTimeLoc = gl.getUniformLocation(prog, 'uTime');

    const updateSize = () => {
      const scale = profile.shaderScale;
      const w = canvas.clientWidth || 220;
      const h = canvas.clientHeight || 64;
      canvas.width = Math.max(32, Math.floor(w * scale));
      canvas.height = Math.max(16, Math.floor(h * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    updateSize();
    window.addEventListener('resize', updateSize);

    const startTime = performance.now();

    const render = (now: number) => {
      if (!isVisibleRef.current || document.hidden) {
        animIdRef.current = 0;
        return;
      }
      animIdRef.current = requestAnimationFrame(render);
      const elapsed = (now - startTime) * 0.001;

      gl.useProgram(prog);
      gl.uniform2f(uResLoc, canvas.width, canvas.height);
      gl.uniform1f(uTimeLoc, elapsed);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    renderFnRef.current = render;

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
      window.removeEventListener('resize', updateSize);
      if (buf) gl.deleteBuffer(buf);
      if (prog) gl.deleteProgram(prog);
      if (vert) gl.deleteShader(vert);
      if (frag) gl.deleteShader(frag);
    };
  }, [profile.shaderScale, profile.isLowEndOrIntelHD]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute -inset-x-8 -inset-y-4 w-[calc(100%+4rem)] h-[calc(100%+2rem)] pointer-events-none"
      style={{
        maskImage: 'radial-gradient(ellipse 45% 42% at 50% 50%, black 10%, transparent 85%)',
        WebkitMaskImage: 'radial-gradient(ellipse 45% 42% at 50% 50%, black 10%, transparent 85%)',
      }}
    />
  );
};

export default BurningAuraCanvas;
