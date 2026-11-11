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
  precision highp float;
  uniform float uTime;
  uniform float uProgress;
  uniform float uDirection; // 1.0 for ltr, -1.0 for rtl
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

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;

    // Gate: 0.0 when uProgress < 0.05 (dormant when sitting on Section 1!), ramps up after 5% in frame:
    float ignition = smoothstep(0.04, 0.11, uProgress) * smoothstep(1.0, 0.92, uProgress);

    // Moves from outside the edge (-0.28) inward across the screen to (+1.28):
    float rawHead = mix(-0.28, 1.28, uProgress);
    float headX = uDirection > 0.0 ? rawHead : (1.0 - rawHead);

    float dx = (uv.x - headX) * (-uDirection);
    float horizEnv = (dx >= 0.0 ? exp(-dx * 1.8) : exp(dx * 6.5)) * ignition;
    float baseTrack = exp(-abs(uv.y - 0.5) * 65.0) * 0.35 * ignition;

    float microTension = snoise(vec2(uv.x * 14.0 - uTime * 14.0 * uDirection, uTime * 5.0)) * 0.022 * horizEnv;
    float dy = abs(uv.y - 0.5 + microTension);

    // 5x thicker, punchy white-hot core + rich plasma sheath:
    float razorCore = exp(-dy * 28.0) * horizEnv;
    float plasmaGlow = exp(-dy * 7.5) * horizEnv * (0.65 + 0.35 * snoise(vec2(uv.x * 8.0 - uTime * 6.0 * uDirection, uv.y * 4.0)));

    // Visible, bold horizontal ember sparks across the plasma band:
    float verticalSafeMask = smoothstep(0.48, 0.08, abs(uv.y - 0.5));
    vec2 streakUv = vec2(uv.x * 24.0 - uTime * 12.0 * uDirection, (uv.y - 0.5) * 28.0);
    float n1 = snoise(streakUv);
    float n2 = snoise(streakUv * 1.8 + vec2(3.7, -uTime * 7.0));
    float streaks = pow(max(n1 * 0.6 + n2 * 0.4, 0.0), 4.2) * horizEnv * verticalSafeMask * 3.8;

    vec3 crimson = vec3(0.92, 0.08, 0.18);
    vec3 moltenOrange = vec3(1.0, 0.36, 0.04);
    vec3 hotWhite = vec3(1.0, 0.97, 0.92);

    vec3 col = crimson * (plasmaGlow + baseTrack);
    col = mix(col, moltenOrange, smoothstep(0.12, 0.65, razorCore + streaks * 0.5));
    col += hotWhite * (pow(razorCore, 1.6) * 1.35 + streaks);

    float alpha = clamp((plasmaGlow * 0.8 + razorCore + streaks + baseTrack) * verticalSafeMask, 0.0, 1.0);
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

  // 2. ScrollTrigger for Beam Progress (strictly scrubs progress without flip-flop)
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

  // 3. WebGL Lifecycle: Mounted ONLY when isVisible === true, explicitly calls loseContext() on unmount/exit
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
    const uResolutionLoc = gl.getUniformLocation(program, 'uResolution');

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0.0, 0.0, 0.0, 0.0);

    let animId = 0;
    const startTime = performance.now();

    const resize = () => {
      const width = canvas.offsetWidth || 1200;
      const height = canvas.offsetHeight || 56;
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
      animId = requestAnimationFrame(render);
      const elapsed = (now - startTime) * 0.001;

      gl.clearColor(0.0, 0.0, 0.0, 0.0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(program);
      gl.uniform1f(uTimeLoc, elapsed);
      gl.uniform1f(uProgressLoc, progressRef.current);
      gl.uniform1f(uDirectionLoc, dirVal);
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
          className="absolute -top-7 left-0 right-0 w-full h-14 block pointer-events-none bg-transparent"
          style={{ background: 'transparent' }}
        />
      )}
    </div>
  );
};
