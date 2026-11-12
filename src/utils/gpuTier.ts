import { useState, useEffect } from 'react';

export interface GpuQualityProfile {
  isLowEndOrIntelHD: boolean;
  isMobile: boolean;
  canvasDpr: [number, number];
  shaderScale: number;
  enablePostProcessing: boolean;
}

export function detectHardwareProfile(): GpuQualityProfile {
  const isMobile =
    typeof window !== 'undefined' &&
    (window.innerWidth < 1024 || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent));

  let isLowEndGPU = false;
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (gl) {
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : '';
      // Detect integrated Intel HD / UHD / old Iris, software renderers, or low-end mobile GPUs:
      if (/Intel.*(HD|UHD|Graphics 4|Graphics 5|Graphics 6)|SwiftShader|Basic Render|Mali-T|Adreno \(TM\) [345]/i.test(renderer)) {
        isLowEndGPU = true;
      }
    }
  } catch {}

  if (isMobile) {
    return {
      isLowEndOrIntelHD: isLowEndGPU,
      isMobile: true,
      canvasDpr: isLowEndGPU ? [0.65, 0.8] : [1, 1.15],
      shaderScale: isLowEndGPU ? 0.45 : 0.65,
      enablePostProcessing: false,
    };
  }

  if (isLowEndGPU) {
    // Low-end Intel HD / UHD Laptop Mode: keeps all 3D scenes & shaders, but cuts pixel fillrate by 3x for locked 60FPS!
    return {
      isLowEndOrIntelHD: true,
      isMobile: false,
      canvasDpr: [0.6, 0.75],
      shaderScale: 0.4,
      enablePostProcessing: false, // Bypasses heavy EffectComposer framebuffer copies on Intel HD
    };
  }

  // High-End Dedicated PC GPU (NVIDIA / AMD / Apple M-Series) -> 100% Maximum Ultra Quality!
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
    const handler = (newProfile: GpuQualityProfile) => setProfile(newProfile);
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  return profile;
}

// -----------------------------------------------------------------------------
// Live FPS Fallback Listener:
// If average FPS < 42 over any 1.5-second window after the Preloader finishes,
// automatically switch the profile into isLowEndOrIntelHD = true mode dynamically!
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
  let rafId = 0;

  const checkFps = (now: number) => {
    if (!preloaderFinished) {
      windowStartTime = now;
      frameCount = 0;
      rafId = requestAnimationFrame(checkFps);
      return;
    }

    frameCount++;
    const elapsed = now - windowStartTime;

    // Check every 1.5-second window (1500ms)
    if (elapsed >= 1500) {
      const fps = (frameCount * 1000) / elapsed;

      // Tab was hidden or lagging heavily
      if (!document.hidden && fps < 42) {
        console.warn(`[GPU Tier] Low FPS detected (${fps.toFixed(1)} FPS < 42). Auto-switching to Low-End / Intel HD mode.`);
        currentProfile = {
          ...currentProfile,
          isLowEndOrIntelHD: true,
          canvasDpr: currentProfile.isMobile ? [0.65, 0.8] : [0.6, 0.75],
          shaderScale: currentProfile.isMobile ? 0.45 : 0.4,
          enablePostProcessing: false,
        };
        notifyListeners();
        isFpsMonitoringActive = false;
        return;
      }

      frameCount = 0;
      windowStartTime = now;
    }

    rafId = requestAnimationFrame(checkFps);
  };

  rafId = requestAnimationFrame(checkFps);
}

// Auto-start monitoring when preloader completes or after fallback timeout (6s)
if (typeof window !== 'undefined') {
  setTimeout(() => {
    if (!isFpsMonitoringActive && !currentProfile.isLowEndOrIntelHD) {
      preloaderFinished = true;
      startLiveFpsMonitoring();
    }
  }, 6000);
}
