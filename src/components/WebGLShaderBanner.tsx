import React, { useRef, useEffect } from 'react';

interface WebGLShaderBannerProps {
  variant: number; // 0 to 5
  isHovered: boolean;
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
  uniform float uHover;
  uniform int uVariant;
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

  float fbm(vec2 p) {
    float f = 0.0;
    float w = 0.5;
    for (int i = 0; i < 5; i++) {
      f += w * (snoise(p) * 0.5 + 0.5);
      p = p * 2.03 + vec2(1.7, 9.2);
      w *= 0.5;
    }
    return f;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;
    vec2 p = uv * vec2(uResolution.x / uResolution.y * 1.4, 1.8);
    float t = uTime * (0.25 + uHover * 0.55);
    vec3 col = vec3(0.0);
    float alpha = 0.0;

    if (uVariant == 0) {
      // REAL VOLUMETRIC FIRE & BILLOWING SMOKE (Crimson Eclipse)
      vec2 q = vec2(fbm(p + vec2(0.0, -t * 1.6)), fbm(p + vec2(1.0, -t * 1.2)));
      float n = fbm(p * 1.8 + q * 2.2 - vec2(0.0, t * 2.4));
      float fireMask = pow(clamp(n * (1.35 - uv.y * 0.85), 0.0, 1.0), 1.8);
      col = mix(vec3(0.18, 0.02, 0.04), vec3(0.95, 0.12, 0.2), smoothstep(0.1, 0.5, fireMask));
      col = mix(col, vec3(1.0, 0.55, 0.08), smoothstep(0.45, 0.78, fireMask));
      col = mix(col, vec3(1.0, 0.95, 0.75), smoothstep(0.75, 1.0, fireMask));
      alpha = fireMask * (0.65 + uHover * 0.35);
    } else if (uVariant == 1) {
      // REAL SHADER PLASMA RIFT & ATMOSPHERIC TEAR (Valkyrie 09)
      float warp = fbm(p * 2.0 + t * 0.8);
      float rift = 1.0 - abs(uv.y - 0.5 + (warp - 0.5) * 0.42) * 3.8;
      float bolts = pow(1.0 - abs(snoise(p * 4.5 + vec2(t * 2.0, warp * 3.0))), 6.0);
      float energy = clamp(rift, 0.0, 1.0) * warp + bolts * 0.85;
      col = mix(vec3(0.0, 0.25, 0.55), vec3(0.0, 0.88, 1.0), energy);
      col += vec3(0.85, 0.98, 1.0) * pow(energy, 3.0);
      alpha = clamp(energy * (0.7 + uHover * 0.3), 0.0, 1.0);
    } else if (uVariant == 2) {
      // REAL CURL-WARPED VOLUMETRIC SMOKE CLOUDS (Ghost Runner)
      vec2 q = vec2(fbm(p + t * 0.4), fbm(p + vec2(5.2, 1.3) - t * 0.3));
      vec2 r = vec2(fbm(p + 3.5 * q + vec2(1.7, 9.2) + 0.3 * t), fbm(p + 3.5 * q + vec2(8.3, 2.8) + 0.25 * t));
      float smoke = fbm(p + 3.0 * r);
      col = mix(vec3(0.01, 0.15, 0.12), vec3(0.0, 0.96, 0.62), smoothstep(0.25, 0.85, smoke));
      col += vec3(0.6, 1.0, 0.85) * pow(smoke, 4.0) * 0.6;
      alpha = smoothstep(0.2, 0.85, smoke) * (0.65 + uHover * 0.3);
    } else if (uVariant == 3) {
      // REAL SWIRLING SINGULARITY NEBULA VORTEX (Void Drifter)
      vec2 c = (uv - vec2(0.45, 0.5)) * vec2(2.2, 1.4);
      float r = length(c);
      float a = atan(c.y, c.x) + t * 1.2 - log(r + 0.08) * 2.8;
      float vortex = fbm(vec2(cos(a), sin(a)) * 2.2 + r * 3.0 - t * 0.6);
      float ring = exp(-pow(r - 0.38, 2.0) * 14.0) + vortex * exp(-r * 1.4);
      col = mix(vec3(0.18, 0.02, 0.35), vec3(0.72, 0.2, 1.0), ring);
      col = mix(col, vec3(1.0, 0.3, 0.75), pow(ring, 2.2));
      alpha = clamp(ring * (0.7 + uHover * 0.3), 0.0, 1.0);
    } else if (uVariant == 4) {
      // REAL MOLTEN MAGMA FISSURES & HEAT HAZE (Ashen Crown)
      vec2 q = vec2(fbm(p * 1.5 + t * 0.3), fbm(p * 1.5 - t * 0.2));
      float cracks = pow(1.0 - abs(snoise(p * 3.2 + q * 2.0)), 4.5);
      float smoke = fbm(p * 2.0 - vec2(0.0, t * 0.9));
      col = mix(vec3(0.22, 0.05, 0.0), vec3(1.0, 0.38, 0.0), smoke * 0.7 + cracks);
      col += vec3(1.0, 0.88, 0.3) * pow(cracks, 2.0);
      alpha = clamp((cracks * 0.9 + smoke * 0.45) * (0.7 + uHover * 0.3), 0.0, 1.0);
    } else {
      // REAL ANAMORPHIC ENERGY WAVE & STARLIGHT TURBULENCE (Solaris Blade)
      vec2 sheared = vec2(p.x + p.y * 1.6 - t * 2.2, p.y * 2.5);
      float wave = pow(1.0 - abs(snoise(sheared * 1.8)), 5.0);
      float mist = fbm(p * 2.2 + vec2(-t * 1.1, 0.0));
      col = mix(vec3(0.15, 0.25, 0.4), vec3(0.65, 0.88, 1.0), mist * 0.6 + wave);
      col += vec3(1.0) * pow(wave, 2.0);
      alpha = clamp((wave * 0.95 + mist * 0.4) * (0.7 + uHover * 0.3), 0.0, 1.0);
    }

    // Smooth horizontal edge vignette so it blends seamlessly with zero boxy edges
    float edgeFade = smoothstep(0.0, 0.08, uv.x) * smoothstep(1.0, 0.82, uv.x) * smoothstep(0.0, 0.15, uv.y) * smoothstep(1.0, 0.15, uv.y);
    gl_FragColor = vec4(col, alpha * edgeFade);
  }
`;

export const WebGLShaderBanner: React.FC<WebGLShaderBannerProps> = ({
  variant,
  isHovered,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hoverRef = useRef(0);
  const isVisibleRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // IntersectionObserver to pause rendering when scrolled out of view
    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisibleRef.current = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    observer.observe(canvas);

    const gl = (canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      premultipliedAlpha: false,
    }) || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) return;

    // Compile shaders
    const createShader = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('Shader compile error:', gl.getShaderInfoLog(shader));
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
      console.error('Program link error:', gl.getProgramInfoLog(program));
      return;
    }
    gl.useProgram(program);

    // Fullscreen quad buffer [-1, -1] to [1, 1]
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
    const uHoverLoc = gl.getUniformLocation(program, 'uHover');
    const uVariantLoc = gl.getUniformLocation(program, 'uVariant');
    const uResolutionLoc = gl.getUniformLocation(program, 'uResolution');

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    let animId: number;
    let startTime = performance.now();

    const resize = () => {
      const width = canvas.offsetWidth || 500;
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

    const render = (now: number) => {
      if (document.hidden) {
        animId = requestAnimationFrame(render);
        return;
      }
      animId = requestAnimationFrame(render);
      if (!isVisibleRef.current) return;

      const targetHover = isHovered ? 1.0 : 0.0;
      hoverRef.current += (targetHover - hoverRef.current) * 0.08;

      const elapsed = (now - startTime) * 0.001;

      gl.useProgram(program);
      gl.uniform1f(uTimeLoc, elapsed);
      gl.uniform1f(uHoverLoc, hoverRef.current);
      gl.uniform1i(uVariantLoc, variant);
      gl.uniform2f(uResolutionLoc, canvas.width, canvas.height);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      observer.disconnect();
      if (quadBuffer) gl.deleteBuffer(quadBuffer);
      if (program) gl.deleteProgram(program);
      if (vertShader) gl.deleteShader(vertShader);
      if (fragShader) gl.deleteShader(fragShader);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [variant, isHovered]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
};
