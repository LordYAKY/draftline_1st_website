import React, { useRef, useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useSiteData } from '../context/SiteDataContext';
import { useGpuProfile } from '../utils/gpuTier';
import { useIsAnyPopupOpen } from './PopupWebGLBackdrop';

gsap.registerPlugin(ScrollTrigger);

const clamp = (val: number, min: number, max: number) =>
  Math.min(Math.max(val, min), max);

function hexToVec3(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (isNaN(num)) return [0.902, 0.118, 0.196];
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
  uniform float uDirection;
  uniform float uIsLowEnd;
  uniform vec3 uDividerColor;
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

  float continuousEmbers(vec2 uv, float aspect, float phase, float densityScale) {
    vec2 metricP = vec2(
      uv.x * uDirection * aspect * 0.32 * densityScale - phase * densityScale,
      (uv.y - 0.5) * densityScale * 0.85
    );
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
    // Fast early-out before user scrolls into divider
    if (uProgress <= 0.004) {
      gl_FragColor = vec4(0.0);
      return;
    }

    vec2 uv = gl_FragCoord.xy / uResolution.xy;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    float flowX = uv.x * uDirection;

    float startGate = smoothstep(0.005, 0.025, uProgress);
    float span = mix(0.25, 0.92, smoothstep(0.01, 0.55, uProgress));

    float edgeTaper = smoothstep(0.0, 0.22, uv.x)
                    * smoothstep(1.0, 0.78, uv.x)
                    * exp(-pow((uv.x - 0.5) * 1.8 / max(span, 0.01), 2.0))
                    * startGate;

    float wave = snoise(vec2(flowX * 8.5 - uFlowPhase * 2.2, uTime * 0.45)) * 0.026 * edgeTaper;
    float dy = abs(uv.y - 0.5 + wave);
    float verticalBounds = smoothstep(0.48, 0.05, abs(uv.y - 0.5));

    // Dual-layer incandescent beam: crisp inner filament + turbulent plasma aura
    float razorCore = exp(-dy * 38.0) * edgeTaper;
    float hotCore = exp(-dy * 14.0) * edgeTaper;
    float plasmaAura = exp(-dy * 4.2) * edgeTaper * (0.72 + 0.28 * snoise(vec2(flowX * 10.0 - uFlowPhase * 2.8, uv.y * 3.5)));
    float seamTrack = exp(-abs(uv.y - 0.5) * 32.0) * edgeTaper * 0.45;

    float emberMask = edgeTaper * verticalBounds * exp(-dy * 3.0);
    float e1 = continuousEmbers(uv, aspect, uFlowPhase, 5.5);
    float e2 = uIsLowEnd > 0.5
      ? 0.0
      : continuousEmbers(uv + vec2(0.19, 0.11), aspect, uFlowPhase * 1.2, 8.5) * 0.75;
    float embers = (e1 + e2) * emberMask * 2.4;

    vec3 deepAura = uDividerColor * 0.72;
    vec3 vibrantMid = clamp(uDividerColor * 1.25, 0.0, 1.0);
    vec3 hotCoreColor = mix(uDividerColor, vec3(1.0, 0.92, 0.94), 0.78);

    vec3 col = deepAura * (plasmaAura + seamTrack);
    col = mix(col, vibrantMid, smoothstep(0.08, 0.55, hotCore + embers * 0.55));
    col += hotCoreColor * (pow(hotCore, 1.45) * 1.15 + razorCore * 0.85 + embers * 1.15);

    // Premultiplied alpha: pure additive glow on outer aura, subtle backing under core
    float energy = clamp(plasmaAura * 0.88 + hotCore + razorCore + embers + seamTrack, 0.0, 1.5);
    float backingAlpha = clamp((plasmaAura * 0.55 + seamTrack * 0.45) * verticalBounds, 0.0, 1.0);
    vec3 premultRgb = col * energy * verticalBounds;

    gl_FragColor = vec4(premultRgb, backingAlpha);
  }
`;

export const ShaderDivider: React.FC<ShaderDividerProps> = ({
  direction = 'ltr',
}) => {
  const profile = useGpuProfile();
  const isPopupOpen = useIsAnyPopupOpen();
  const { themeColors } = useSiteData();
  const dividerHex = themeColors?.dividerColor || themeColors?.primaryAccent || '#E61E32';

  // Store dynamic props/profile values in refs so WebGL program never recompiles
  const dividerHexRef = useRef(dividerHex);
  dividerHexRef.current = dividerHex;

  const directionRef = useRef(direction === 'rtl' ? -1.0 : 1.0);
  directionRef.current = direction === 'rtl' ? -1.0 : 1.0;

  const shaderScaleRef = useRef(profile.shaderScale);
  shaderScaleRef.current = profile.shaderScale;

  const isLowEndRef = useRef(profile.isLowEndOrIntelHD || profile.isMobile);
  isLowEndRef.current = profile.isLowEndOrIntelHD || profile.isMobile;

  const isPopupOpenRef = useRef(isPopupOpen);
  isPopupOpenRef.current = isPopupOpen;

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isVisibleRef = useRef(false);
  const animIdRef = useRef(0);
  const renderFnRef = useRef<((now: number) => void) | null>(null);
  const resizeFnRef = useRef<(() => void) | null>(null);

  const targetProgressRef = useRef(0);
  const displayProgressRef = useRef(0);
  const flowPhaseRef = useRef(0);
  const elapsedRef = useRef(0);
  const lastTimeRef = useRef(performance.now());

  const isSetupOpenNow = () =>
    typeof window !== 'undefined' && Boolean((window as any).__SETUP_OPEN);

  const syncLoopState = () => {
    const shouldRun =
      isVisibleRef.current &&
      !isPopupOpenRef.current &&
      !isSetupOpenNow() &&
      !document.hidden;

    if (shouldRun && !animIdRef.current && renderFnRef.current) {
      lastTimeRef.current = performance.now();
      animIdRef.current = requestAnimationFrame(renderFnRef.current);
    } else if (!shouldRun && animIdRef.current) {
      cancelAnimationFrame(animIdRef.current);
      animIdRef.current = 0;
    }
  };

  useEffect(() => {
    syncLoopState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPopupOpen]);

  // Update canvas scale without tearing down WebGL context
  useEffect(() => {
    resizeFnRef.current?.();
  }, [profile.shaderScale]);

  // 1. IntersectionObserver + Visibility + SetupAdmin pause sync
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisibleRef.current = entry.isIntersecting;
        syncLoopState();
      },
      { rootMargin: '100px' }
    );
    observer.observe(el);

    document.addEventListener('visibilitychange', syncLoopState);
    window.addEventListener('setup-visibility-change', syncLoopState);

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', syncLoopState);
      window.removeEventListener('setup-visibility-change', syncLoopState);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. ScrollTrigger for Beam Progress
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

  // 3. WebGL Lifecycle: Compiled ONCE on mount with context-lost/restored recovery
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
    let vertShader: WebGLShader | null = null;
    let fragShader: WebGLShader | null = null;
    let quadBuffer: WebGLBuffer | null = null;

    let uTimeLoc: WebGLUniformLocation | null = null;
    let uProgressLoc: WebGLUniformLocation | null = null;
    let uFlowPhaseLoc: WebGLUniformLocation | null = null;
    let uDirectionLoc: WebGLUniformLocation | null = null;
    let uIsLowEndLoc: WebGLUniformLocation | null = null;
    let uResolutionLoc: WebGLUniformLocation | null = null;
    let uDividerColorLoc: WebGLUniformLocation | null = null;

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

    const initGL = () => {
      vertShader = createShader(gl.VERTEX_SHADER, VERTEX_SHADER);
      fragShader = createShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      if (!vertShader || !fragShader) return false;

      program = gl.createProgram();
      if (!program) return false;
      gl.attachShader(program, vertShader);
      gl.attachShader(program, fragShader);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error('ShaderDivider link error:', gl.getProgramInfoLog(program));
        return false;
      }
      gl.useProgram(program);

      quadBuffer = gl.createBuffer();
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

      uTimeLoc = gl.getUniformLocation(program, 'uTime');
      uProgressLoc = gl.getUniformLocation(program, 'uProgress');
      uFlowPhaseLoc = gl.getUniformLocation(program, 'uFlowPhase');
      uDirectionLoc = gl.getUniformLocation(program, 'uDirection');
      uIsLowEndLoc = gl.getUniformLocation(program, 'uIsLowEnd');
      uResolutionLoc = gl.getUniformLocation(program, 'uResolution');
      uDividerColorLoc = gl.getUniformLocation(program, 'uDividerColor');

      gl.disable(gl.BLEND);
      return true;
    };

    if (!initGL()) return;

    const resize = () => {
      if (gl.isContextLost()) return;
      const width = canvas.offsetWidth || 1200;
      const height = canvas.offsetHeight || 72;
      const scale = shaderScaleRef.current;
      const displayW = Math.max(64, Math.floor(width * scale));
      const displayH = Math.max(16, Math.floor(height * scale));

      if (canvas.width !== displayW || canvas.height !== displayH) {
        canvas.width = displayW;
        canvas.height = displayH;
        gl.viewport(0, 0, displayW, displayH);
      }
    };
    resizeFnRef.current = resize;
    resize();

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      if (animIdRef.current) {
        cancelAnimationFrame(animIdRef.current);
        animIdRef.current = 0;
      }
    };

    const handleContextRestored = () => {
      if (initGL()) {
        resize();
        syncLoopState();
      }
    };

    canvas.addEventListener('webglcontextlost', handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', handleContextRestored, false);
    window.addEventListener('resize', resize);

    lastTimeRef.current = performance.now();

    const render = (now: number) => {
      if (isPopupOpenRef.current || isSetupOpenNow() || !isVisibleRef.current || document.hidden) {
        animIdRef.current = 0;
        return;
      }

      animIdRef.current = requestAnimationFrame(render);
      const dt = Math.min((now - lastTimeRef.current) * 0.001, 0.033);
      lastTimeRef.current = now;

      const diff = targetProgressRef.current - displayProgressRef.current;
      const maxStep = dt * 0.52;
      const step = clamp(diff * 3.6 * dt, -maxStep, maxStep);
      displayProgressRef.current += step;

      // Bounded accumulation prevents floating-point drift on mobile mediump GPUs
      elapsedRef.current = (elapsedRef.current + dt) % 600.0;
      flowPhaseRef.current = (flowPhaseRef.current + dt * 0.28) % 600.0;

      const [dr, dg, db] = hexToVec3(dividerHexRef.current);

      gl.useProgram(program);
      gl.uniform1f(uTimeLoc, elapsedRef.current);
      gl.uniform1f(uProgressLoc, displayProgressRef.current);
      gl.uniform1f(uFlowPhaseLoc, flowPhaseRef.current);
      gl.uniform1f(uDirectionLoc, directionRef.current);
      gl.uniform1f(uIsLowEndLoc, isLowEndRef.current ? 1.0 : 0.0);
      gl.uniform2f(uResolutionLoc, canvas.width, canvas.height);
      gl.uniform3f(uDividerColorLoc, dr, dg, db);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    renderFnRef.current = render;
    syncLoopState();

    return () => {
      renderFnRef.current = null;
      resizeFnRef.current = null;
      if (animIdRef.current) cancelAnimationFrame(animIdRef.current);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      if (quadBuffer) gl.deleteBuffer(quadBuffer);
      if (program) gl.deleteProgram(program);
      if (vertShader) gl.deleteShader(vertShader);
      if (fragShader) gl.deleteShader(fragShader);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
