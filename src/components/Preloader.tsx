import React, { useRef, useEffect, useState } from 'react';
import gsap from 'gsap';
import {
  preloadAllThreeTextures,
  preloadAllFonts,
  preloadModelAsset,
  ALL_SITE_IMAGE_URLS,
} from '../utils/assetCache';
import { useSiteData } from '../context/SiteDataContext';

if (typeof window !== 'undefined') {
  (window as any).__WALL_PAINTED = false;
  (window as any).__WHEEL_READY = false;
  (window as any).__FBX_READY = false;
}

interface PreloaderProps {
  onComplete: () => void;
  onBurnStart?: () => void;
}

const VERTEX_SHADER = `
  attribute vec2 position;
  void main() {
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  uniform float uTime;
  uniform float uProgress;
  uniform float uBurn;
  uniform float uIsMobile;
  uniform vec2 uResolution;
  uniform sampler2D uContentTex;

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

  float fbm(vec2 p) {
    float f = 0.0;
    float w = 0.52;
    for (int i = 0; i < 4; i++) {
      if (i == 3 && uIsMobile > 0.5) break;
      f += w * (snoise(p) * 0.5 + 0.5);
      p = p * 2.08 + vec2(1.7, 9.2);
      w *= 0.48;
    }
    return f;
  }

  // Interleaved gradient noise to prevent 8-bit OLED banding
  float ditherNoise(vec2 fragCoord) {
    return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715)))) - 0.5;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;
    vec2 p = (uv - 0.5) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);

    vec3 obsidian = vec3(0.024, 0.024, 0.035);
    float breathe = 0.5 + 0.5 * sin(uTime * 1.5);
    float coreDist = length(p);
    float coreGlow = exp(-coreDist * 2.2) * (0.28 + 0.12 * breathe) * (0.6 + 0.4 * uProgress);
    vec3 crimson = vec3(0.85, 0.1, 0.18);
    vec3 preloaderBgColor = mix(obsidian, crimson, clamp(coreGlow, 0.0, 1.0));

    // Fast path during loading (zero FBM evaluations while assets download)
    if (uBurn <= 0.001) {
      vec2 texUv = vec2(uv.x, 1.0 - uv.y);
      vec4 content = texture2D(uContentTex, texUv);
      vec3 finalColor = mix(preloaderBgColor, content.rgb, content.a);
      finalColor += ditherNoise(gl_FragCoord.xy) / 255.0;
      gl_FragColor = vec4(finalColor, 1.0);
      return;
    }

    float n = fbm(uv * 5.2 + vec2(uTime * 0.4, -uTime * 0.35));
    float noise = n * 0.24;
    float dist = coreDist + noise;

    float burnEdgeRadius = mix(1.48, -0.15, uBurn);
    float remainingMask = smoothstep(burnEdgeRadius + 0.015, burnEdgeRadius - 0.025, dist);

    // Scorched carbon band just inside the flame front + molten plasma rim + outer tongues
    float scorchBand = smoothstep(burnEdgeRadius - 0.26, burnEdgeRadius - 0.05, dist) * remainingMask;
    float charRim = smoothstep(burnEdgeRadius - 0.14, burnEdgeRadius - 0.008, dist) * remainingMask;
    float flameTongues = smoothstep(burnEdgeRadius + 0.13, burnEdgeRadius - 0.015, dist) * (1.0 - remainingMask);

    // Subtle rising ember sparks inside the burn zone
    vec2 emberGrid = fract(uv * 28.0 + vec2(n * 2.5, -uTime * 1.8)) - 0.5;
    float emberSpark = smoothstep(0.16, 0.02, length(emberGrid)) * step(0.62, n) * (flameTongues + charRim * 0.5);

    vec2 warpedUv = uv + normalize(p + 0.0001) * charRim * 0.022;
    vec2 sampleUv = vec2(warpedUv.x, 1.0 - warpedUv.y);
    vec4 content = texture2D(uContentTex, sampleUv);
    vec3 baseCol = mix(preloaderBgColor, content.rgb, content.a);

    // Darken paper into charred carbon right before ignition
    baseCol *= mix(1.0, 0.22, scorchBand);

    vec3 fireCol = mix(vec3(0.95, 0.12, 0.18), vec3(1.0, 0.55, 0.05), charRim);
    fireCol = mix(fireCol, vec3(1.0, 0.96, 0.82), pow(charRim, 3.0));

    vec3 litSurface = mix(baseCol, fireCol, clamp(charRim * 1.35, 0.0, 1.0));
    vec3 additiveFlame = fireCol * (flameTongues * 1.55 + emberSpark * 1.8);

    // Premultiplied alpha output: solid interior + pure additive flame glow over the 3D scene
    vec3 premultRgb = litSurface * remainingMask + additiveFlame;
    float finalAlpha = clamp(remainingMask + flameTongues * 0.65 + emberSpark * 0.4, 0.0, 1.0);

    gl_FragColor = vec4(premultRgb, finalAlpha);
  }
`;

export const Preloader: React.FC<PreloaderProps> = ({ onComplete, onBurnStart }) => {
  const { data } = useSiteData();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressRef = useRef(0);
  const burnRef = useRef(0);
  const hasTriggered = useRef(false);
  const hasStartedBurnRef = useRef(false);
  const highestProgressRef = useRef(0);
  const [isBurning, setIsBurning] = useState(false);
  const fontReadyRef = useRef(false);

  const onCompleteRef = useRef(onComplete);
  const onBurnStartRef = useRef(onBurnStart);
  const dataRef = useRef(data);

  useEffect(() => {
    onCompleteRef.current = onComplete;
    onBurnStartRef.current = onBurnStart;
    dataRef.current = data;
  });

  useEffect(() => {
    if (typeof document !== 'undefined' && (document as any).fonts) {
      document.fonts
        .load('900 120px "Big Shoulders Display"')
        .then(() => {
          fontReadyRef.current = true;
        })
        .catch(() => {
          fontReadyRef.current = true;
        });
    } else {
      fontReadyRef.current = true;
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const isMobileDevice =
      typeof window !== 'undefined' &&
      (('ontouchstart' in window || navigator.maxTouchPoints > 0) || window.innerWidth < 1024);

    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });

    if (!gl || gl.isContextLost()) {
      onBurnStart?.();
      onComplete();
      return;
    }

    const vertShader = gl.createShader(gl.VERTEX_SHADER);
    if (!vertShader) return;
    gl.shaderSource(vertShader, VERTEX_SHADER);
    gl.compileShader(vertShader);

    const fragShader = gl.createShader(gl.FRAGMENT_SHADER);
    if (!fragShader) return;
    gl.shaderSource(fragShader, FRAGMENT_SHADER);
    gl.compileShader(fragShader);

    if (!gl.getShaderParameter(fragShader, gl.COMPILE_STATUS)) {
      console.error('Preloader frag shader compile error:', gl.getShaderInfoLog(fragShader));
      onBurnStart?.();
      onComplete();
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      onBurnStart?.();
      onComplete();
      return;
    }
    gl.attachShader(program, vertShader);
    gl.attachShader(program, fragShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('Preloader program link error:', gl.getProgramInfoLog(program));
      onBurnStart?.();
      onComplete();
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
    const uBurnLoc = gl.getUniformLocation(program, 'uBurn');
    const uIsMobileLoc = gl.getUniformLocation(program, 'uIsMobile');
    const uResolutionLoc = gl.getUniformLocation(program, 'uResolution');
    const uContentTexLoc = gl.getUniformLocation(program, 'uContentTex');

    gl.disable(gl.BLEND);

    const textCanvas = document.createElement('canvas');
    const contentTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, contentTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // Dirty-tracking flags so we only upload textCanvas when progress actually changes
    let needsTexRealloc = true;
    let lastUploadedProgress = -1;
    let lastUploadedFontState = false;

    const getEffectiveDpr = () =>
      Math.min(window.devicePixelRatio || 1, isMobileDevice ? 1.5 : 2.0);

    const resize = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const dpr = getEffectiveDpr();
      const displayW = Math.max(1, Math.floor(width * dpr));
      const displayH = Math.max(1, Math.floor(height * dpr));

      if (canvas.width !== displayW || canvas.height !== displayH) {
        canvas.width = displayW;
        canvas.height = displayH;
        gl.viewport(0, 0, displayW, displayH);
      }

      if (textCanvas.width !== displayW || textCanvas.height !== displayH) {
        textCanvas.width = displayW;
        textCanvas.height = displayH;
        needsTexRealloc = true;
        lastUploadedProgress = -1;
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const drawTextCanvas = (prog: number) => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const dpr = getEffectiveDpr();

      const ctx = textCanvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, width, height);

      if (!fontReadyRef.current) return;

      const centerX = width * 0.5;
      const centerY = height * 0.5;

      const fontSize = width < 640 ? 54 : width < 768 ? 70 : width < 1024 ? 88 : 106;
      const fontStr = `900 ${fontSize}px "Big Shoulders Display", sans-serif`;

      ctx.save();
      ctx.translate(centerX, centerY - 28);
      ctx.transform(1, 0, -0.0699, 1, 0, 0);

      ctx.font = fontStr;
      ctx.textBaseline = 'middle';

      const draftText = 'DRAFTLINE ';
      const studioText = 'STUDIO';
      const wDraft = ctx.measureText(draftText).width;
      const wStudio = ctx.measureText(studioText).width;
      const totalTextW = wDraft + wStudio;
      const startX = -totalTextW * 0.5;

      // 1. Ghost Background Layer
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillText(draftText, startX, 0);
      ctx.fillText(studioText, startX + wDraft, 0);

      // 2. Crisp Filled Foreground Text Clipped by Progress
      const normProg = Math.min(Math.max(prog / 100, 0), 1);
      const clipWidth = totalTextW * normProg;
      if (clipWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(startX, -fontSize * 0.85, clipWidth, fontSize * 1.7);
        ctx.clip();

        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(draftText, startX, 0);

        ctx.fillStyle = '#E61E32';
        ctx.fillText(studioText, startX + wDraft, 0);

        // Subtle metallic specular glint following the fill edge
        const glintX = startX + clipWidth;
        const sheen = ctx.createLinearGradient(glintX - 48, 0, glintX + 8, 0);
        sheen.addColorStop(0, 'rgba(255,255,255,0)');
        sheen.addColorStop(0.7, 'rgba(255,255,255,0.28)');
        sheen.addColorStop(1, 'rgba(255,255,255,0.65)');
        ctx.fillStyle = sheen;
        ctx.fillText(draftText, startX, 0);
        ctx.fillText(studioText, startX + wDraft, 0);

        ctx.restore();
      }

      ctx.restore();

      // 3. Laser Progress Bar
      const barW = Math.min(width * 0.75, 440);
      const barH = 3.5;
      const barX = centerX - barW * 0.5;
      const barY = centerY + fontSize * 0.44;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(barX, barY, barW, barH, 2);
      } else {
        ctx.rect(barX, barY, barW, barH);
      }
      ctx.fill();

      const fillW = barW * normProg;
      if (fillW > 0) {
        const grad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
        grad.addColorStop(0, '#E61E32');
        grad.addColorStop(0.5, '#FF6B00');
        grad.addColorStop(1, '#FFFFFF');

        ctx.save();
        ctx.shadowColor = '#FF4500';
        ctx.shadowBlur = 14;
        ctx.fillStyle = grad;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(barX, barY, fillW, barH, 2);
        } else {
          ctx.rect(barX, barY, fillW, barH);
        }
        ctx.fill();
        ctx.restore();
      }

      // 4. Subtitle Text
      ctx.save();
      ctx.font = '500 14px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.fillText(
        dataRef.current?.brand?.loadingMessage || 'INITIALIZING SECURE PROTOCOL...',
        centerX,
        barY + 18
      );
      ctx.restore();
    };

    let animId: number;
    let lastFrameTime = performance.now();
    let elapsed = 0;

    let texturesDone = false;
    let fontsDone = false;
    let fbxDone = false;

    let loadedTexturesCount = 0;
    const uniqueUrlTotal = new Set(ALL_SITE_IMAGE_URLS).size;

    const triggerBurnTransition = () => {
      if (hasStartedBurnRef.current && hasTriggered.current) return;
      hasStartedBurnRef.current = true;
      hasTriggered.current = true;

      highestProgressRef.current = 100;
      progressRef.current = 100;

      setIsBurning(true);
      onBurnStartRef.current?.();

      const burnObj = { val: 0 };
      gsap.to(burnObj, {
        val: 1.0,
        duration: 1.3,
        ease: 'power2.inOut',
        onUpdate: () => {
          burnRef.current = burnObj.val;
        },
        onComplete: () => {
          onCompleteRef.current?.();
        },
      });
    };

    preloadAllThreeTextures((loaded) => {
      loadedTexturesCount = loaded;
    }).then(() => {
      texturesDone = true;
    });

    preloadAllFonts().then(() => {
      fontsDone = true;
    });

    preloadModelAsset().then(() => {
      fbxDone = true;
      if (typeof window !== 'undefined') {
        (window as any).__FBX_READY = true;
      }
    });

    let displayedProgress = 0;
    let simulatedPacing = 0;
    let warmFramesCount = 0;

    const render = (now: number) => {
      const dt = Math.min((now - lastFrameTime) * 0.001, 0.05);
      lastFrameTime = now;

      if (document.hidden) {
        animId = requestAnimationFrame(render);
        return;
      }

      const isTouchPortraitBlocked =
        ('ontouchstart' in window || navigator.maxTouchPoints > 0) &&
        window.innerHeight > window.innerWidth;

      if (isTouchPortraitBlocked) {
        animId = requestAnimationFrame(render);
        return;
      }

      animId = requestAnimationFrame(render);
      elapsed += dt;

      const texturePercent = (loadedTexturesCount / Math.max(uniqueUrlTotal, 1)) * 70;
      const fontPercent = fontsDone ? 15 : 0;
      const fbxPercent =
        fbxDone || (typeof window !== 'undefined' && (window as any).__FBX_READY) ? 5 : 0;
      const realTotalPercent = texturePercent + fontPercent + fbxPercent;

      // Frame-rate independent pacing (~48%/sec up to 90% cap)
      simulatedPacing = Math.min(simulatedPacing + dt * 48.0, 90);

      const wallPainted = typeof window !== 'undefined' && Boolean((window as any).__WALL_PAINTED);
      const wheelReady = typeof window !== 'undefined' && Boolean((window as any).__WHEEL_READY);
      const fbxReady = typeof window !== 'undefined' && Boolean((window as any).__FBX_READY);

      const isGpuSceneReady = wallPainted && wheelReady && fbxReady;
      if (isGpuSceneReady) {
        warmFramesCount++;
      }

      const allAssetsReady =
        texturesDone &&
        fontsDone &&
        (fbxDone || fbxReady) &&
        isGpuSceneReady &&
        warmFramesCount >= 2;

      const targetProgress = !allAssetsReady
        ? Math.min(Math.max(realTotalPercent, simulatedPacing), 90)
        : 100;

      // Frame-rate independent exponential smoothing
      const dampLambda = allAssetsReady ? 16.0 : 5.0;
      const lerpAlpha = 1.0 - Math.exp(-dampLambda * dt);
      displayedProgress += (targetProgress - displayedProgress) * lerpAlpha;

      highestProgressRef.current = Math.max(highestProgressRef.current, displayedProgress);
      const currentProgress = highestProgressRef.current;

      if (allAssetsReady && currentProgress >= 99.2 && !hasStartedBurnRef.current) {
        hasStartedBurnRef.current = true;
        triggerBurnTransition();
      }

      progressRef.current = currentProgress;

      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, contentTex);

      // Only redraw & upload texture when progress or font state visibly changes
      const fontNowReady = fontReadyRef.current;
      const progressDelta = Math.abs(currentProgress - lastUploadedProgress);
      if (
        needsTexRealloc ||
        fontNowReady !== lastUploadedFontState ||
        progressDelta >= 0.15 ||
        (currentProgress >= 100 && lastUploadedProgress < 100)
      ) {
        drawTextCanvas(currentProgress);
        if (needsTexRealloc) {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textCanvas);
          needsTexRealloc = false;
        } else {
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, textCanvas);
        }
        lastUploadedProgress = currentProgress;
        lastUploadedFontState = fontNowReady;
      }

      gl.uniform1i(uContentTexLoc, 0);
      gl.uniform1f(uTimeLoc, elapsed);
      gl.uniform1f(uProgressLoc, progressRef.current / 100);
      gl.uniform1f(uBurnLoc, burnRef.current);
      gl.uniform1f(uIsMobileLoc, isMobileDevice ? 1.0 : 0.0);
      gl.uniform2f(uResolutionLoc, canvas.width, canvas.height);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    animId = requestAnimationFrame(render);

    const safetyTimeout = setTimeout(() => {
      if (!hasTriggered.current && !hasStartedBurnRef.current) {
        texturesDone = true;
        fontsDone = true;
        fbxDone = true;
        if (typeof window !== 'undefined') {
          (window as any).__WALL_PAINTED = true;
          (window as any).__WHEEL_READY = true;
          (window as any).__FBX_READY = true;
        }
        warmFramesCount = 2;
        highestProgressRef.current = 100;
        triggerBurnTransition();
      }
    }, 8500);

    return () => {
      clearTimeout(safetyTimeout);
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      if (contentTex) gl.deleteTexture(contentTex);
      if (quadBuffer) gl.deleteBuffer(quadBuffer);
      if (program) gl.deleteProgram(program);
      if (vertShader) gl.deleteShader(vertShader);
      if (fragShader) gl.deleteShader(fragShader);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={`fixed inset-0 z-[9999] pointer-events-none select-none overflow-hidden transition-colors duration-150 ${
        isBurning ? 'bg-transparent' : 'bg-[#060609]'
      }`}
    >
      <canvas
        ref={canvasRef}
        data-preloader-canvas="true"
        className="w-full h-full block absolute inset-0"
      />
    </div>
  );
};

export default Preloader;
