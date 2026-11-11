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
  uniform float uDirection;     // +1.0 (ltr) or -1.0 (rtl)
  uniform float uScrollFlowDir; // Smoothly lerped between +1.0 (scrolling down) and -1.0 (scrolling up)
  uniform float uFlowPhase;     // Integrated phase that smoothly reverses direction with ZERO jump!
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

  float directionalEmbers(vec2 uv, float aspect, float headX, float flowDir, float phase, float densityScale) {
    // Aspect-corrected metric coordinates so particles are true round/teardrop embers (NEVER stretched 26:1 horizontal lines!):
    vec2 metricP = vec2((uv.x - headX) * aspect * 0.38, (uv.y - 0.5)) * densityScale;
    // Advect horizontally using the integrated phase (smoothly reverses direction when scrolling up vs down!):
    metricP.x += phase * densityScale * 1.35;
    metricP.y += sin(metricP.x * 0.8 + uTime * 2.0) * 0.12;

    vec2 id = floor(metricP);
    vec2 local = fract(metricP) - 0.5;
    float seed = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
    if (seed < 0.52) return 0.0;

    vec2 jitter = (vec2(fract(seed * 17.3), fract(seed * 43.7)) - 0.5) * 0.45;
    vec2 p = local - jitter;

    // Directional teardrop shape: blunt bright head facing movement (flowDir), tapered tail trailing behind!
    float tailSide = p.x * (-flowDir);
    float stretchX = tailSide > 0.0 ? (0.45 / (1.0 + abs(flowDir) * 1.4)) : 1.35;
    float d = length(vec2(p.x * stretchX, p.y * 1.25));

    float core = smoothstep(0.18, 0.01, d);
    float glow = exp(-d * d * 18.0) * smoothstep(0.45, 0.05, d);
    float pulse = 0.7 + 0.3 * sin(uTime * 3.5 + seed * 62.8);
    return (core * 0.8 + glow * 0.9) * pulse;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    float ignition = smoothstep(0.04, 0.11, uProgress) * smoothstep(1.0, 0.92, uProgress);

    float rawHead = mix(-0.22, 1.22, uProgress);
    float headX = uDirection > 0.0 ? rawHead : (1.0 - rawHead);

    // Continuous signed flow direction (+1 moving right, -1 moving left, passes smoothly through 0.0 with ZERO jump!):
    float signedFlow = uDirection * uScrollFlowDir;
    float dx = uv.x - headX;

    // Continuous nose/tail morphing (NO discontinuous if/else clamp at 0.0 -> ZERO 1-frame flash!):
    float dirBlend = clamp(signedFlow * 0.5 + 0.5, 0.0, 1.0);
    float rightDecay = mix(2.6, 10.5, dirBlend); // Steep nose (10.5) when moving right, long tail (2.6) when moving left
    float leftDecay  = mix(10.5, 2.6, dirBlend); // Steep nose (10.5) when moving left, long tail (2.6) when moving right
    float decay = dx >= 0.0 ? rightDecay : leftDecay;

    float cometBody = exp(-abs(dx) * decay) * ignition;

    // Plasma wave advected by integrated uFlowPhase so the wave itself smoothly reverses direction when scrolling up vs down!
    float wave = snoise(vec2(uv.x * 7.5 + uFlowPhase * 3.2, uTime * 1.4)) * 0.032 * cometBody;
    float dy = abs(uv.y - 0.5 + wave);
    float verticalBounds = smoothstep(0.48, 0.05, abs(uv.y - 0.5));

    float hotCore = exp(-dy * 14.0) * cometBody;
    float plasmaAura = exp(-dy * 4.2) * cometBody * (0.70 + 0.30 * snoise(vec2(uv.x * 9.0 + uFlowPhase * 4.0, uv.y * 3.5)));
    float seamTrack = exp(-abs(uv.y - 0.5) * 30.0) * 0.25 * ignition;

    // Aspect-corrected directional teardrop embers in the comet body & wake:
    float emberMask = cometBody * verticalBounds * exp(-dy * 2.8);
    float e1 = directionalEmbers(uv, aspect, headX, signedFlow, uFlowPhase, 6.5);
    float e2 = directionalEmbers(uv + vec2(0.13, 0.07), aspect, headX, signedFlow, uFlowPhase * 1.25, 10.0) * 0.75;
    float embers = (e1 + e2) * emberMask * 1.85;

    vec3 crimson = vec3(0.92, 0.08, 0.18);
    vec3 moltenAmber = vec3(1.0, 0.42, 0.06);
    vec3 hotWhite = vec3(1.0, 0.96, 0.88);

    vec3 col = crimson * (plasmaAura + seamTrack);
    col = mix(col, moltenAmber, smoothstep(0.10, 0.58, hotCore + embers * 0.55));
    col += hotWhite * (pow(hotCore, 1.45) * 1.25 + embers * 1.10);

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

  // Directional scroll flow tracker with 3.5px deadzone and integrated phase
  const targetFlowDirRef = useRef(1.0);
  const currentFlowDirRef = useRef(1.0);
  const flowPhaseRef = useRef(0);
  const lastTimeRef = useRef(performance.now());
  const lastScrollYRef = useRef(0);

  const directionNum = direction === 'ltr' ? 1.0 : -1.0;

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

  // 2. Track Scroll Direction with 3.5px deadzone
  useEffect(() => {
    if (typeof window === 'undefined') return;
    lastScrollYRef.current = window.scrollY;

    const onScroll = () => {
      const currentScrollY = window.scrollY;
      const deltaY = currentScrollY - lastScrollYRef.current;
      if (Math.abs(deltaY) > 3.5) {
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

  // 4. WebGL Lifecycle: Mounted ONLY when isVisible === true
  useEffect(() => {
    if (!isVisible) return;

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
    const uDirectionLoc = gl.getUniformLocation(program, 'uDirection');
    const uScrollFlowDirLoc = gl.getUniformLocation(program, 'uScrollFlowDir');
    const uFlowPhaseLoc = gl.getUniformLocation(program, 'uFlowPhase');
    const uResolutionLoc = gl.getUniformLocation(program, 'uResolution');

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0.0, 0.0, 0.0, 0.0);

    let animId = 0;
    lastTimeRef.current = performance.now();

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

    const render = (now: number) => {
      if (document.hidden) {
        lastTimeRef.current = now;
        animId = requestAnimationFrame(render);
        return;
      }

      animId = requestAnimationFrame(render);
      const dt = Math.min((now - lastTimeRef.current) * 0.001, 0.033);
      lastTimeRef.current = now;

      // Smoothly glide currentFlowDir between +1.0 (down) and -1.0 (up) with zero jump:
      currentFlowDirRef.current += (targetFlowDirRef.current - currentFlowDirRef.current) * (1.0 - Math.exp(-8.0 * dt));

      // Incrementally integrate flowPhase so particles & noise smoothly decelerate and reverse direction without ever flashing or rewinding!
      const effectiveVelocity = directionNum * currentFlowDirRef.current;
      flowPhaseRef.current += dt * effectiveVelocity;

      gl.clearColor(0.0, 0.0, 0.0, 0.0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(program);
      gl.uniform1f(uTimeLoc, now * 0.001);
      gl.uniform1f(uProgressLoc, progressRef.current);
      gl.uniform1f(uDirectionLoc, directionNum);
      gl.uniform1f(uScrollFlowDirLoc, currentFlowDirRef.current);
      gl.uniform1f(uFlowPhaseLoc, flowPhaseRef.current);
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
    };
  }, [isVisible, directionNum]);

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
