import { useState, useEffect } from 'react';

export interface GpuQualityProfile {
  isLowEndOrIntelHD: boolean;
  isMobile: boolean;
  canvasDpr: [number, number];
  shaderScale: number;
  enablePostProcessing: boolean;
}

export function detectHardwareProfile(): GpuQualityProfile {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isLowEndOrIntelHD: false,
      isMobile: false,
      canvasDpr: [1, 1.5],
      shaderScale: 1.0,
      enablePostProcessing: true,
    };
  }

  const ua = navigator.userAgent || '';
  const isIPadOS = /Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1;
  const isMobileUA = /iPhone|iPad|iPod|Android|Mobile|Silk/i.test(ua) || isIPadOS;
  const hasCoarsePointer =
    'ontouchstart' in window ||
    (navigator.maxTouchPoints || 0) > 0 ||
    Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  const isMobile = isMobileUA || (hasCoarsePointer && window.innerWidth < 1024);
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

  let isLowEndGPU = false;
  let rendererStr = '';

  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 16;
    probeCanvas.height = 16;
    const gl = (probeCanvas.getContext('webgl') ||
      probeCanvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;

    if (gl) {
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      rendererStr = debugInfo
        ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '')
        : String(gl.getParameter(gl.RENDERER) || '');

      // Only drop if UNMASKED_RENDERER explicitly matches Intel HD/UHD, software emulators, or legacy Mali-T
      if (
        /Intel.*(HD|UHD|Graphics [456])|SwiftShader|Basic Render|llvmpipe|Mali-T/i.test(
          rendererStr
        )
      ) {
        isLowEndGPU = true;
      } else {
        // Instant micro WebGL clear & readPixels timing benchmark (< 12ms)
        // Works even with ad-blockers and Brave Shields spoofing GPU info!
        const tStart = performance.now();
        gl.clearColor(0.1, 0.2, 0.3, 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        const pBuf = new Uint8Array(4);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pBuf);
        const tElapsed = performance.now() - tStart;
        if (tElapsed > 22) {
          isLowEndGPU = true;
        }
      }

      // Immediately release probe WebGL context
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    // Ignore WebGL probe errors in restricted environments
  }

  // Modern phones have window.devicePixelRatio >= 2 and powerful GPUs.
  // Never force low DPR or low-end profile on phones by default!
  if (isMobile) {
    return {
      isLowEndOrIntelHD: false,
      isMobile: true,
      canvasDpr: dpr >= 2 ? [1.5, 2.0] : [1.25, 1.75],
      shaderScale: 1.0,
      enablePostProcessing: true,
    };
  }

  if (isLowEndGPU) {
    return {
      isLowEndOrIntelHD: true,
      isMobile: false,
      canvasDpr: [0.75, 1.0],
      shaderScale: 0.5,
      enablePostProcessing: false,
    };
  }

  // High-End Dedicated PC GPU (NVIDIA / AMD / Apple M-Series)
  return {
    isLowEndOrIntelHD: false,
    isMobile: false,
    canvasDpr: [1.0, Math.min(dpr, 2.0)],
    shaderScale: 1.0,
    enablePostProcessing: true,
  };
}

let currentProfile: GpuQualityProfile = detectHardwareProfile();
const listeners = new Set<(profile: GpuQualityProfile) => void>();

function notifyListeners() {
  listeners.forEach((fn) => {
    try {
      fn(currentProfile);
    } catch {}
  });
}

export function getGpuProfile(): GpuQualityProfile {
  return currentProfile;
}

export function useGpuProfile(): GpuQualityProfile {
  const [profile, setProfile] = useState<GpuQualityProfile>(currentProfile);

  useEffect(() => {
    setProfile(currentProfile);
    const handler = (newProfile: GpuQualityProfile) => setProfile(newProfile);
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  return profile;
}

export const useAdaptiveGpuProfile = useGpuProfile;

// -----------------------------------------------------------------------------
// Live FPS Fallback Monitor (Outlier- & Tab-Switch-Safe)
// -----------------------------------------------------------------------------
let isFpsMonitoringActive = false;
let preloaderFinished = false;
let warmupUntilTime = 0;

export function notifyPreloaderFinished(): void {
  preloaderFinished = true;
  warmupUntilTime = typeof performance !== 'undefined' ? performance.now() + 4000 : 0;
  startLiveFpsMonitoring();
}

export function startLiveFpsMonitoring(): void {
  if (isFpsMonitoringActive || typeof window === 'undefined') return;
  // Modern phones have window.devicePixelRatio >= 2 and strong GPUs: never run live downgrade on mobile!
  if (currentProfile.isMobile || currentProfile.isLowEndOrIntelHD) return;

  isFpsMonitoringActive = true;

  let frameCount = 0;
  let windowStartTime = performance.now();
  let lastFrameTime = windowStartTime;
  let consecutiveSlowWindows = 0;
  let rafId = 0;

  const resetWindow = (now: number) => {
    frameCount = 0;
    windowStartTime = now;
    lastFrameTime = now;
  };

  const checkFps = (now: number) => {
    const isOccluded =
      document.hidden ||
      Boolean((window as any).__LANDSCAPE_GATE_ACTIVE) ||
      Boolean((window as any).__SETUP_OPEN) ||
      Boolean((window as any).__MODAL_OPEN) ||
      (typeof document !== 'undefined' &&
        document.documentElement.classList.contains('modal-lock'));

    // Give a 4-second grace period after startup / preloader before live FPS checks begin
    if (!preloaderFinished || now < warmupUntilTime || isOccluded) {
      resetWindow(now);
      rafId = requestAnimationFrame(checkFps);
      return;
    }

    // Ignore single-frame OS / tab-restore stalls (> 250ms) so fast PCs aren't falsely downgraded
    const frameDelta = now - lastFrameTime;
    lastFrameTime = now;
    if (frameDelta > 250) {
      resetWindow(now);
      rafId = requestAnimationFrame(checkFps);
      return;
    }

    frameCount++;

    if (frameCount >= 60) {
      const elapsed = now - windowStartTime;
      const fps = (frameCount * 1000) / Math.max(elapsed, 1);

      if (fps < 38) {
        consecutiveSlowWindows++;
        if (consecutiveSlowWindows >= 2) {
          console.warn(
            `[GPU Tier] Sustained low FPS detected (${fps.toFixed(1)} FPS). Switching to Low-End / Intel HD profile.`
          );
          currentProfile = {
            ...currentProfile,
            isLowEndOrIntelHD: true,
            canvasDpr: [0.75, 1.0],
            shaderScale: 0.5,
            enablePostProcessing: false,
          };
          notifyListeners();
          isFpsMonitoringActive = false;
          cancelAnimationFrame(rafId);
          return;
        }
      } else {
        consecutiveSlowWindows = 0;
      }

      resetWindow(now);
    }

    rafId = requestAnimationFrame(checkFps);
  };

  rafId = requestAnimationFrame(checkFps);
}

if (typeof window !== 'undefined') {
  setTimeout(() => {
    if (!isFpsMonitoringActive && !currentProfile.isLowEndOrIntelHD) {
      preloaderFinished = true;
      startLiveFpsMonitoring();
    }
  }, 6000);
}
