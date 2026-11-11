import React, { useRef, useEffect } from 'react';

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

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;

    // Smooth horizontal edge fade (zero rectangular box bounds!)
    float edgeFadeX = smoothstep(0.02, 0.22, uv.x) * smoothstep(0.98, 0.78, uv.x);

    // Energy flows downward from top edge (uv.y = 1.0 connected to preview window) down to bottom
    float topGlow = pow(uv.y, 1.8);
    float bottomFade = smoothstep(0.0, 0.25, uv.y);

    // Flowing downward tendrils and noise streams
    float t = uTime * 1.2;
    vec2 flowUV = vec2(uv.x * 6.0, uv.y * 3.5 - t);
    float n1 = snoise(flowUV) * 0.5 + 0.5;
    float n2 = snoise(flowUV * 2.1 + vec2(1.7, -t * 0.5)) * 0.5 + 0.5;
    float tendrils = pow(n1 * 0.65 + n2 * 0.35, 2.4);

    // Fine vertical laser threads
    float threads = pow(1.0 - abs(sin(uv.x * 32.0 + snoise(vec2(uv.x * 8.0, uv.y * 2.0 - t)) * 2.5)), 4.0);

    // Core light beam pouring down the center-left
    float centerFlow = exp(-pow((uv.x - 0.35) * 2.8, 2.0)) * pow(uv.y, 1.2);

    // Pulse wave when hovering new series
    float pulseEffect = uPulse * 0.65;

    // Composite energy brightness
    float intensity = (topGlow * 0.55 + tendrils * 0.75 + threads * 0.45 * uv.y + centerFlow * 0.5) * edgeFadeX * bottomFade;
    intensity *= (0.45 + pulseEffect);

    // Color gradient: deep series tone -> luminous core -> white-hot specular highlights
    vec3 deepCol = uColor * 0.45;
    vec3 brightCol = mix(uColor, vec3(1.0, 0.95, 0.9), 0.35);
    vec3 hotCore = mix(uColor, vec3(1.0), 0.85);

    vec3 finalCol = mix(deepCol, brightCol, smoothstep(0.1, 0.6, intensity));
    finalCol = mix(finalCol, hotCore, pow(smoothstep(0.5, 0.95, intensity), 2.0));

    float finalAlpha = clamp(intensity * 0.85, 0.0, 0.85);

    gl_FragColor = vec4(finalCol * finalAlpha, finalAlpha);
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
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const targetColorRef = useRef<[number, number, number]>(hexToRgb(color));
  const currentColorRef = useRef<[number, number, number]>(hexToRgb(color));
  const pulseRef = useRef(1.0);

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

    const gl = (canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      premultipliedAlpha: true,
    }) || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) return;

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

    let animId = 0;
    const startTime = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.floor((canvas.clientWidth || 300) * dpr);
      const h = Math.floor((canvas.clientHeight || 120) * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const render = (now: number) => {
      animId = requestAnimationFrame(render);
      const elapsed = (now - startTime) * 0.001;

      // Smooth color lerp (6.0 * dt)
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

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      if (quadBuffer) gl.deleteBuffer(quadBuffer);
      if (program) gl.deleteProgram(program);
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none select-none ${className}`}
      style={{ display: 'block' }}
    />
  );
};
