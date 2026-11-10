import React, { useRef, useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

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
  precision highp float;
  uniform float uTime;
  uniform float uProgress;
  uniform float uDirection;
  uniform vec2 uResolution;
  uniform float uIsMobile;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;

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

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;

    // Head position strictly follows scroll progress without flip-flop!
    // For ltr: uHead = uProgress; for rtl: uHead = 1.0 - uProgress
    float uHead = (uDirection >= 0.0) ? uProgress : (1.0 - uProgress);

    float distFromHead = abs(uv.x - uHead);

    // Active envelope around the moving beam
    float beamEnvelope = exp(-pow(distFromHead * 3.4, 2.0));

    // Outside the beam envelope: 100% transparent (no reddish-brown background strip!)
    if (beamEnvelope < 0.001) {
      gl_FragColor = vec4(0.0);
      return;
    }

    // Reduce splitOffset and jiggle by 65% on mobile (< 768px) for razor-sharp plasma cut:
    float mobileScale = (uIsMobile > 0.5) ? 0.35 : 1.0;

    // Continuous hyper-beam jiggle physics
    float jiggle = (sin(uv.x * 40.0 - uTime * 32.0) * 0.035 + snoise(vec2(uv.x * 18.0, uTime * 24.0)) * 0.045) * beamEnvelope * mobileScale;

    // Tapered Eye / Katana Incision opening that peaks right at the beam and tapers smoothly to 0
    float incisionCurve = clamp(sin(uProgress * 3.14159) * 1.35, 0.15, 1.0);
    float splitOffset = exp(-pow(distFromHead * 4.5, 2.0)) * 0.16 * incisionCurve * mobileScale;

    // Upper and lower red incision cut lines
    float upperLine = smoothstep(0.03, 0.005, abs((uv.y - 0.5) - splitOffset)) * beamEnvelope;
    float lowerLine = smoothstep(0.03, 0.005, abs((uv.y - 0.5) + splitOffset)) * beamEnvelope;

    // Center white-hot laser beam
    float centerBeam = smoothstep(0.045, 0.005, abs(uv.y - 0.5 + jiggle)) * exp(-pow(distFromHead * 3.2, 2.0));
    float hotCore = smoothstep(0.018, 0.0, abs(uv.y - 0.5 + jiggle)) * exp(-pow(distFromHead * 5.5, 2.0));

    // Studio Palette: Deep Crimson (#E61E32), Molten Orange (#FF5500), White-Hot Core (#FFF8EB)
    vec3 crimson = vec3(0.9, 0.12, 0.2);
    vec3 moltenOrange = vec3(1.0, 0.35, 0.0);
    vec3 whiteHot = vec3(1.0, 0.98, 0.92);

    vec3 col = crimson * (upperLine + lowerLine) * 2.2;
    col += moltenOrange * (centerBeam * 1.6);
    col += whiteHot * (hotCore * 2.8 + centerBeam * 0.9);

    float alpha = clamp(
      (upperLine + lowerLine) * 1.3 + centerBeam * 1.5 + hotCore * 1.8,
      0.0,
      1.0
    );

    // Smooth horizontal screen edge fade
    alpha *= smoothstep(0.0, 0.02, uv.x) * smoothstep(1.0, 0.98, uv.x);

    // Premultiplied alpha output
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

export const ShaderDivider: React.FC<ShaderDividerProps> = ({
  accentColor = '#E61E32',
  secondaryColor = '#FFB800',
  direction = 'ltr',
  prevSectionId: _prevSectionId,
  nextSectionId: _nextSectionId,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressRef = useRef(0);
  const isVisibleRef = useRef(false);

  const isLTR = direction === 'ltr';

  // ScrollTrigger for Beam Progress (strictly scrubs uProgress without flip-flop)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const stSlice = ScrollTrigger.create({
      trigger: el,
      start: 'top 85%',
      end: 'top 15%',
      scrub: 0.4,
      onUpdate: (self) => {
        progressRef.current = self.progress;
      },
    });

    return () => {
      stSlice.kill();
    };
  }, []);

  // WebGL Shader Setup
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = (canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      premultipliedAlpha: true,
    }) || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) return;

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
    const uDirectionLoc = gl.getUniformLocation(program, 'uDirection');
    const uResolutionLoc = gl.getUniformLocation(program, 'uResolution');
    const uIsMobileLoc = gl.getUniformLocation(program, 'uIsMobile');
    const uPrimaryColorLoc = gl.getUniformLocation(program, 'uPrimaryColor');
    const uSecondaryColorLoc = gl.getUniformLocation(program, 'uSecondaryColor');

    const hexToRgb = (hex: string) => {
      const c = parseInt(hex.replace('#', ''), 16);
      return [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255];
    };

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0.0, 0.0, 0.0, 0.0);

    let animId = 0;
    let startTime = performance.now();

    const resize = () => {
      const width = canvas.offsetWidth || 1200;
      const height = canvas.offsetHeight || 80;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const displayW = Math.floor(width * dpr);
      const displayH = Math.floor(height * dpr);

      if (canvas.width !== displayW || canvas.height !== displayH) {
        canvas.width = displayW;
        canvas.height = displayH;
        gl.viewport(0, 0, displayW, displayH);
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const dirVal = isLTR ? 1.0 : -1.0;

    const render = (now: number) => {
      if (!isVisibleRef.current) {
        animId = 0;
        return;
      }
      animId = requestAnimationFrame(render);

      const elapsed = (now - startTime) * 0.001;

      gl.clearColor(0.0, 0.0, 0.0, 0.0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(program);
      gl.uniform1f(uTimeLoc, elapsed);
      gl.uniform1f(uProgressLoc, progressRef.current);
      gl.uniform1f(uDirectionLoc, dirVal);
      gl.uniform2f(uResolutionLoc, canvas.width, canvas.height);
      const isMobileVal = (window.innerWidth < 768) ? 1.0 : 0.0;
      gl.uniform1f(uIsMobileLoc, isMobileVal);
      gl.uniform3fv(uPrimaryColorLoc, hexToRgb(accentColor));
      gl.uniform3fv(uSecondaryColorLoc, hexToRgb(secondaryColor));

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    const startLoop = () => {
      if (animId === 0) {
        animId = requestAnimationFrame(render);
      }
    };

    const stopLoop = () => {
      if (animId !== 0) {
        cancelAnimationFrame(animId);
        animId = 0;
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisibleRef.current = entry.isIntersecting;
        if (entry.isIntersecting) {
          startLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0.01 }
    );
    observer.observe(canvas);

    return () => {
      observer.disconnect();
      stopLoop();
      window.removeEventListener('resize', resize);
      if (quadBuffer) gl.deleteBuffer(quadBuffer);
      if (program) gl.deleteProgram(program);
      if (vertShader) gl.deleteShader(vertShader);
      if (fragShader) gl.deleteShader(fragShader);
    };
  }, [isLTR]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-0 z-20 pointer-events-none select-none overflow-visible bg-transparent"
    >
      {/* 100% Transparent WebGL Canvas centered over the seam */}
      <canvas
        ref={canvasRef}
        className="absolute -top-10 left-0 right-0 w-full h-20 pointer-events-none bg-transparent"
        style={{ background: 'transparent' }}
      />
    </div>
  );
};
