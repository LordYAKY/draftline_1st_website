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

  let isLowEndGPU = false;
  let rendererStr = '';

  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    const gl = (probeCanvas.getContext('webgl') ||
      probeCanvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;

    if (gl) {
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      rendererStr = debugInfo
        ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '')
        : String(gl.getParameter(gl.RENDERER) || '');

      // Detect Intel HD/UHD/legacy Iris, software renderers, and older mobile GPUs
      if (
        /Intel.*(HD|UHD|Iris\(TM\) Plus|Iris\(TM\) Graphics|Graphics [456])|SwiftShader|Basic Render|llvmpipe|Mali-[TG][1-7]|Adreno \(TM\) [3456][0123]/i.test(
          rendererStr
        )
      ) {
        isLowEndGPU = true;
      }

      // Immediately release the probe WebGL context so Safari's context budget stays free
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    // Ignore WebGL probe errors in restricted environments
  }

  // Catch low-RAM / low-core laptops & older iOS devices (where deviceMemory is undefined)
  const ramGB = (navigator as any).deviceMemory;
  const cpuCores = navigator.hardwareConcurrency || 8;
  if ((typeof ramGB === 'number' && ramGB <= 4) || cpuCores <= 4) {
    isLowEndGPU = true;
  }

  if (isMobile) {
    return {
      isLowEndOrIntelHD: isLowEndGPU,
      isMobile: true,
      canvasDpr: isLowEndGPU ? [0.7, 0.85] : [1, 1.2],
      shaderScale: isLowEndGPU ? 0.42 : 0.62,
      enablePostProcessing: false,
    };
  }

  if (isLowEndGPU) {
    return {
      isLowEndOrIntelHD: true,
      isMobile: false,
      canvasDpr: [0.65, 0.8],
      shaderScale: 0.4,
      enablePostProcessing: false,
    };
  }

  // High-End Dedicated PC GPU (NVIDIA / AMD / Apple M-Series)
  return {
    isLowEndOrIntelHD: false,
    isMobile: false,
    canvasDpr: [1, 1.5],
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

export function notifyPreloaderFinished(): void {
  preloaderFinished = true;
  startLiveFpsMonitoring();
}

export function startLiveFpsMonitoring(): void {
  if (isFpsMonitoringActive || typeof window === 'undefined') return;
  if (currentProfile.isLowEndOrIntelHD) return;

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
      Boolean((window as any).__SETUP_OPEN);

    if (!preloaderFinished || isOccluded) {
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

    if (frameCount >= 45) {
      const elapsed = now - windowStartTime;
      const fps = (frameCount * 1000) / Math.max(elapsed, 1);

      if (fps < 44) {
        consecutiveSlowWindows++;
        if (consecutiveSlowWindows >= 2) {
          console.warn(
            `[GPU Tier] Sustained low FPS detected (${fps.toFixed(1)} FPS). Switching to Low-End / Intel HD profile.`
          );
          currentProfile = {
            ...currentProfile,
            isLowEndOrIntelHD: true,
            canvasDpr: [0.65, 0.8],
            shaderScale: 0.4,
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
