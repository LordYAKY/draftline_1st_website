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

  // Brave Browser blocks UNMASKED_RENDERER_WEBGL to prevent fingerprinting.
  // Check deviceMemory (<= 4GB RAM) and hardwareConcurrency (<= 4 CPU cores) to catch low-end laptops in Brave!
  if (typeof navigator !== 'undefined') {
    const ramGB = (navigator as any).deviceMemory || 8;
    const cpuCores = navigator.hardwareConcurrency || 8;
    if (ramGB <= 4 || cpuCores <= 4) {
      isLowEndGPU = true;
    }
  }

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

export const useAdaptiveGpuProfile = useGpuProfile;

// -----------------------------------------------------------------------------
// Live FPS Fallback Listener:
// If average FPS < 42 over any 40-frame window while scrolling or viewing the 3D Wheel,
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

    // Measure real frame times over a 40-frame window
    if (frameCount >= 40) {
      const elapsed = now - windowStartTime;
      const fps = (frameCount * 1000) / Math.max(elapsed, 1);

      // Tab was hidden or lagging heavily
      if (!document.hidden && fps < 42) {
        console.warn(`[GPU Tier] Low FPS detected (${fps.toFixed(1)} FPS < 42). Auto-switching to Low-End / Intel HD mode.`);
        currentProfile = {
          ...currentProfile,
          isLowEndOrIntelHD: true,
          canvasDpr: currentProfile.isMobile ? [0.65, 0.75] : [0.65, 0.75],
          shaderScale: 0.38,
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
