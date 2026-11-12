import React, { useRef, useState, useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useSiteData } from '../context/SiteDataContext';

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
  uniform float uHeadX;
  uniform float uScreenDir; // +1.0 when divider is moving RIGHT, -1.0 when divider is moving LEFT
  uniform float uFlowPhase; // Integrated phase moving in the exact same direction as the divider
  uniform vec2 uResolution;
  uniform vec3 uDividerColor;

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

  float softEmbers(vec2 uv, float aspect, float phase, float densityScale) {
    // 1. Use world screen uv.x (NOT uv.x - headX so particles never stick!)
    // 2. SUBTRACT phase (- phase) so positive phase moves particles RIGHT (+X) and negative phase moves particles LEFT (-X)!
    vec2 metricP = vec2(uv.x * aspect * 0.32 * densityScale - phase * densityScale, (uv.y - 0.5) * densityScale * 0.85);
    metricP.y += sin(metricP.x * 0.9 + uTime * 1.6) * 0.08;

    vec2 id = floor(metricP);
    vec2 local = fract(metricP) - 0.5;
    float seed = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
    if (seed < 0.56) return 0.0;

    // Keep jitter <= 0.18 and radius <= 0.22 so (0.18 + 0.22 = 0.40 < 0.50) — NEVER touches cell walls or clips into rectangular blocks!
    vec2 jitter = (vec2(fract(seed * 17.3), fract(seed * 43.7)) - 0.5) * 0.34;
    vec2 p = local - jitter;

    float d = length(vec2(p.x * 0.85, p.y * 1.15));
    float orb = smoothstep(0.22, 0.0, d) * exp(-d * d * 24.0);
    float twinkle = 0.72 + 0.28 * sin(uTime * 3.0 + seed * 62.8);
    return orb * twinkle;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;
    float aspect = uResolution.x / max(uResolution.y, 1.0);

    float dx = uv.x - uHeadX;
    // Smoothly shift the hot nose inside the plasma body toward the movement direction:
    float noseOffset = uScreenDir * 0.065;
    float dxFromNose = uv.x - (uHeadX + noseOffset);

    // Continuous asymmetric compression (compresses nose side, stretches tail side smoothly through 0.0):
    float sideWarp = 1.0 - clamp(dx * uScreenDir * 2.1, -0.58, 0.58);
    float gate = smoothstep(0.005, 0.025, uProgress) * smoothstep(1.0, 0.96, uProgress);

    float cometBody = exp(-pow(dx * 4.2 * sideWarp, 2.0)) * gate;
    float hotNose = exp(-pow(dxFromNose * 10.5, 2.0)) * cometBody;

    // Plasma wave moving in the exact same direction (- uFlowPhase):
    float wave = snoise(vec2(uv.x * 7.0 - uFlowPhase * 2.4, uTime * 1.2)) * 0.028 * cometBody;
    float dy = abs(uv.y - 0.5 + wave);
    float verticalBounds = smoothstep(0.48, 0.05, abs(uv.y - 0.5));

    float hotCore = exp(-dy * 14.0) * (cometBody * 0.75 + hotNose * 0.65);
    float plasmaAura = exp(-dy * 4.2) * cometBody * (0.72 + 0.28 * snoise(vec2(uv.x * 8.0 - uFlowPhase * 3.0, uv.y * 3.5)));

    // Subtle base track that only lights up along the active comet body so it disappears cleanly when the tail exits the screen:
    float seamTrack = exp(-abs(uv.y - 0.5) * 32.0) * cometBody * 0.45;

    // Soft circular/oval embers moving in the exact same direction as the divider (zero rectangular blocks!):
    float emberMask = cometBody * verticalBounds * exp(-dy * 3.0);
    float e1 = softEmbers(uv, aspect, uFlowPhase, 5.5);
    float e2 = softEmbers(uv + vec2(0.19, 0.11), aspect, uFlowPhase * 1.2, 8.5) * 0.75;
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
  direction = 'ltr',
  prevSectionId: _prevSectionId,
  nextSectionId: _nextSectionId,
}) => {
  const { themeColors } = useSiteData();
  const dividerHex = themeColors?.dividerColor || themeColors?.primaryAccent || '#E61E32';

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isVisibleRef = useRef(false);

  // Slower, capped divider glide progress
  const targetProgressRef = useRef(0);
  const displayProgressRef = useRef(0);

  const directionNum = direction === 'ltr' ? 1.0 : -1.0;
  const initialHeadX = directionNum > 0 ? -0.12 : 1.12;
  const prevHeadXRef = useRef(initialHeadX);
  const targetScreenDirRef = useRef(directionNum > 0 ? 1.0 : -1.0);
  const currentScreenDirRef = useRef(directionNum > 0 ? 1.0 : -1.0);
  const flowPhaseRef = useRef(0);
  const lastTimeRef = useRef(performance.now());

  // 1. IntersectionObserver with rootMargin: '150px' to pause/resume RAF loop (NEVER unmount canvas!)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisibleRef.current = entry.isIntersecting;
      },
      { rootMargin: '150px' }
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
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
      premultipliedAlpha: false,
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
    const uHeadXLoc = gl.getUniformLocation(program, 'uHeadX');
    const uScreenDirLoc = gl.getUniformLocation(program, 'uScreenDir');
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

    let animId = 0;
    lastTimeRef.current = performance.now();

    const resize = () => {
      const width = canvas.offsetWidth || 1200;
      const height = canvas.offsetHeight || 72;
      const isMobileGPU =
        typeof window !== 'undefined' &&
        (window.innerWidth < 1024 || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent));
      const dpr = isMobileGPU ? 0.8 : Math.min(window.devicePixelRatio || 1, 1.25);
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

    const render = (now: number) => {
      if (!isVisibleRef.current || document.hidden) {
        lastTimeRef.current = now;
        animId = requestAnimationFrame(render);
        return;
      }

      animId = requestAnimationFrame(render);
      const dt = Math.min((now - lastTimeRef.current) * 0.001, 0.033);
      lastTimeRef.current = now;

      // Closer, faster tracking to scroll timing (less sliding lag):
      const diff = targetProgressRef.current - displayProgressRef.current;
      const maxStep = dt * 1.15;
      const step = Math.max(-maxStep, Math.min(maxStep, diff * 9.0 * dt));
      displayProgressRef.current += step;

      // Active until almost completely inside far browser edge (-0.14 to +1.34)
      const p = displayProgressRef.current;
      const rawHead = -0.14 + p * 1.48; // -0.14 at p=0, +1.34 at p=1
      const currentHeadX = directionNum > 0 ? rawHead : (1.0 - rawHead);

      // Derive movement direction directly from how headX is moving on screen (+1 = Moving Right, -1 = Moving Left):
      const deltaHeadX = currentHeadX - prevHeadXRef.current;
      if (Math.abs(deltaHeadX) > 0.0002) {
        targetScreenDirRef.current = deltaHeadX > 0 ? 1.0 : -1.0;
      }
      prevHeadXRef.current = currentHeadX;

      // Smoothly lerp screenDir (+1 Right, -1 Left) - smooth ~0.4s morph:
      currentScreenDirRef.current += (targetScreenDirRef.current - currentScreenDirRef.current) * (1.0 - Math.exp(-4.2 * dt));

      // Integrate particle phase in the EXACT same direction as headX movement:
      flowPhaseRef.current += dt * currentScreenDirRef.current * 0.85 + deltaHeadX * 0.65;

      gl.clearColor(0.0, 0.0, 0.0, 0.0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      const [dr, dg, db] = hexToVec3(dividerHex);

      gl.useProgram(program);
      gl.uniform1f(uTimeLoc, now * 0.001);
      gl.uniform1f(uProgressLoc, displayProgressRef.current);
      gl.uniform1f(uHeadXLoc, currentHeadX);
      gl.uniform1f(uScreenDirLoc, currentScreenDirRef.current);
      gl.uniform1f(uFlowPhaseLoc, flowPhaseRef.current);
      gl.uniform2f(uResolutionLoc, canvas.width, canvas.height);
      gl.uniform3f(uDividerColorLoc, dr, dg, db);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    animId = requestAnimationFrame(render);

    return () => {
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      if (quadBuffer) gl.deleteBuffer(quadBuffer);
      if (program) gl.deleteProgram(program);
      if (vertShader) gl.deleteShader(vertShader);
      if (fragShader) gl.deleteShader(fragShader);
    };
  }, [directionNum, dividerHex]);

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
