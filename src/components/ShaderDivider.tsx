import React, { useRef, useState, useEffect } from 'react';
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
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif

  uniform float uTime;
  uniform float uProgress;
  uniform float uDirection;     // 1.0 (ltr) or -1.0 (rtl)
  uniform float uScrollFlowDir; // +1.0 when scrolling down, -1.0 when scrolling up!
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

  float emberLayer(vec2 uv, float headX, float activeDir, float scaleX, float scaleY, float speed) {
    // Embers drift slowly backward from the head in the direction of activeDir:
    vec2 p = vec2((uv.x - headX) * scaleX + uTime * speed * activeDir, (uv.y - 0.5) * scaleY);
    vec2 id = floor(p);
    vec2 local = fract(p) - 0.5;
    float seed = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
    if (seed < 0.62) return 0.0;
    vec2 jitter = (vec2(fract(seed * 19.3), fract(seed * 47.7)) - 0.5) * 0.55;
    // Slightly elongated teardrop ember facing the movement direction:
    vec2 diff = (local - jitter) * vec2(0.75, 1.35);
    float d = length(diff);
    return smoothstep(0.28, 0.02, d) * (0.65 + 0.35 * sin(uTime * 3.0 + seed * 31.4));
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;
    float ignition = smoothstep(0.04, 0.11, uProgress) * smoothstep(1.0, 0.92, uProgress);

    // True head position along the seam (NEVER teleports):
    float rawHead = mix(-0.22, 1.22, uProgress);
    float headX = uDirection > 0.0 ? rawHead : (1.0 - rawHead);

    // Effective facing direction flips smoothly based on whether the user is scrolling DOWN (+1) or UP (-1)!
    float activeDir = uDirection * (uScrollFlowDir >= 0.0 ? max(uScrollFlowDir, 0.2) : min(uScrollFlowDir, -0.2));
    float relX = (uv.x - headX) * (-activeDir);

    // Focused ~42%-width comet envelope: crisp leading nose (relX < 0) + rich trailing wake (relX >= 0):
    float cometBody = relX >= 0.0
      ? exp(-relX * 3.2) // Smooth 42%-width trailing tail behind the movement direction
      : exp(relX * 11.0); // Crisp, rounded leading nose facing the movement direction
    cometBody *= ignition;

    // Subtle, organic plasma wave along the beam:
    float wave = snoise(vec2(uv.x * 6.0 - uTime * 2.2 * activeDir, uTime * 1.5)) * 0.028 * cometBody;
    float dy = abs(uv.y - 0.5 + wave);
    float verticalBounds = smoothstep(0.48, 0.06, abs(uv.y - 0.5));

    // 3.5x THICKER VOLUMETRIC CORE & PLASMA SHEATH:
    float hotCore = exp(-dy * 13.5) * cometBody;
    float plasmaAura = exp(-dy * 4.2) * cometBody * (0.72 + 0.28 * snoise(vec2(uv.x * 7.0 - uTime * 2.5 * activeDir, uv.y * 3.5)));
    float seamTrack = exp(-abs(uv.y - 0.5) * 28.0) * 0.28 * ignition;

    // SLOW, GRACEFUL DRIFTING EMBERS (15x slower than before — no fast flying bits!):
    float emberZone = smoothstep(-0.04, 0.02, relX) * exp(-max(relX, 0.0) * 2.6) * ignition * verticalBounds;
    float embers1 = emberLayer(uv, headX, activeDir, 18.0, 9.0, 0.65);
    float embers2 = emberLayer(uv + vec2(0.17, 0.09), headX, activeDir, 28.0, 14.0, 0.95) * 0.75;
    float embers = (embers1 + embers2) * emberZone * exp(-dy * 3.2);

    vec3 crimson = vec3(0.92, 0.08, 0.18);
    vec3 moltenAmber = vec3(1.0, 0.42, 0.06);
    vec3 hotWhite = vec3(1.0, 0.96, 0.88);

    vec3 col = crimson * (plasmaAura + seamTrack);
    col = mix(col, moltenAmber, smoothstep(0.10, 0.60, hotCore + embers * 0.6));
    col += hotWhite * (pow(hotCore, 1.5) * 1.25 + embers * 1.15);

    float alpha = clamp((plasmaAura * 0.88 + hotCore + embers + seamTrack) * verticalBounds, 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const ShaderDivider: React.FC<ShaderDividerProps> = ({
  direction = 'ltr',
  prevSectionId: _prevSectionId,
  nextSectionId: _nextSectionId,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isVisible, setIsVisible] = useState(false);
  const progressRef = useRef(0);

  // Directional scroll flow tracker with 4px deadzone
  const targetFlowDirRef = useRef(1.0);
  const currentFlowDirRef = useRef(1.0);
  const lastScrollYRef = useRef(0);

  const isLTR = direction === 'ltr';

  // 1. IntersectionObserver with rootMargin: '150px' to mount/unmount canvas
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
      },
      { rootMargin: '150px' }
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, []);

  // 2. Track Scroll Direction with 4px deadzone
  useEffect(() => {
    if (typeof window === 'undefined') return;
    lastScrollYRef.current = window.scrollY;

    const onScroll = () => {
      const currentScrollY = window.scrollY;
      const deltaY = currentScrollY - lastScrollYRef.current;
      if (Math.abs(deltaY) > 4) {
        targetFlowDirRef.current = deltaY > 0 ? 1.0 : -1.0;
        lastScrollYRef.current = currentScrollY;
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  // 3. ScrollTrigger for Beam Progress (strictly scrubs progress without flip-flop)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const stSlice = ScrollTrigger.create({
      trigger: el,
      start: 'top 95%',
      end: 'top 10%',
      scrub: 0.4,
      onUpdate: (self) => {
        progressRef.current = self.progress;
      },
    });

    return () => {
      stSlice.kill();
    };
  }, []);

  // 4. WebGL Lifecycle: Mounted ONLY when isVisible === true, explicitly calls loseContext() on unmount/exit
  useEffect(() => {
    if (!isVisible) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = (canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      premultipliedAlpha: false,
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
    const uScrollFlowDirLoc = gl.getUniformLocation(program, 'uScrollFlowDir');
    const uResolutionLoc = gl.getUniformLocation(program, 'uResolution');

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0.0, 0.0, 0.0, 0.0);

    let animId = 0;
    const startTime = performance.now();

    const resize = () => {
      const width = canvas.offsetWidth || 1200;
      const height = canvas.offsetHeight || 72;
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
      if (document.hidden) {
        animId = requestAnimationFrame(render);
        return;
      }

      animId = requestAnimationFrame(render);
      const elapsed = (now - startTime) * 0.001;

      // Smoothly lerp uScrollFlowDir so comet tail & embers swing around gracefully when reversing scroll:
      currentFlowDirRef.current += (targetFlowDirRef.current - currentFlowDirRef.current) * 0.12;

      gl.clearColor(0.0, 0.0, 0.0, 0.0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(program);
      gl.uniform1f(uTimeLoc, elapsed);
      gl.uniform1f(uProgressLoc, progressRef.current);
      gl.uniform1f(uDirectionLoc, dirVal);
      gl.uniform1f(uScrollFlowDirLoc, currentFlowDirRef.current);
      gl.uniform2f(uResolutionLoc, canvas.width, canvas.height);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    animId = requestAnimationFrame(render);

    return () => {
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      if (quadBuffer) gl.deleteBuffer(quadBuffer);
      if (program) gl.deleteProgram(program);
      if (vertShader) gl.deleteShader(vertShader);
      if (fragShader) gl.deleteShader(fragShader);
      // Explicitly lose WebGL context on unmount so mobile never exhausts context limits!
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [isVisible, isLTR]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-0 z-20 pointer-events-none select-none overflow-visible bg-transparent"
    >
      {isVisible && (
        <canvas
          ref={canvasRef}
          className="absolute -top-[36px] left-0 right-0 w-full h-[72px] block pointer-events-none bg-transparent"
          style={{ background: 'transparent' }}
        />
      )}
    </div>
  );
};
export default ShaderDivider;
