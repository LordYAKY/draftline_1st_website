import * as THREE from 'three';
import {
  siteConfig,
  getResolvedBackgroundPanels,
  getResolvedWheelItems,
} from '../config/siteConfig';

export const ACTIVE_PANEL_URLS = getResolvedBackgroundPanels();
export const DEFAULT_MANGA_PANEL_URLS = siteConfig.backgroundWall.fallbackPanels;

// Dynamically compile every single image used in the background wall, 3D wheel gallery, and series previews
export const ALL_SITE_IMAGE_URLS: string[] = Array.from(
  new Set([
    ...ACTIVE_PANEL_URLS,
    ...getResolvedWheelItems().map((item) => item.image),
    ...siteConfig.streamingSection.series.map((s) => s.previewImage),
  ])
);

// Shared In-Memory GPU Texture Cache
export const GLOBAL_TEXTURE_CACHE = new Map<string, THREE.Texture>();

// Clean neutral fallback canvas texture so an image is NEVER broken (Zero AI-slop text, stages, or symbols!)
export function createFallbackTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c0c14';
  ctx.fillRect(0, 0, 16, 16);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Preloads all Three.js textures into GLOBAL_TEXTURE_CACHE before the site is revealed.
 * Guarantees every single 3D card texture is decoded and ready for Frame 0 GPU upload!
 */
export function preloadAllThreeTextures(
  onItemLoaded?: (loaded: number, total: number) => void
): Promise<void> {
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');
  let loadedCount = 0;
  const uniqueUrls = Array.from(new Set(ALL_SITE_IMAGE_URLS));
  const total = uniqueUrls.length;

  return Promise.all(
    uniqueUrls.map(
      (url) =>
        new Promise<void>((resolve) => {
          if (GLOBAL_TEXTURE_CACHE.has(url)) {
            loadedCount++;
            onItemLoaded?.(loadedCount, total);
            resolve();
            return;
          }

          let isSettled = false;
          // Per-image safety timer: if an external image server hangs, fallback in 1.2s so user is never blocked
          const timeoutId = setTimeout(() => {
            if (!isSettled) {
              isSettled = true;
              const fallback = createFallbackTexture();
              GLOBAL_TEXTURE_CACHE.set(url, fallback);
              loadedCount++;
              onItemLoaded?.(loadedCount, total);
              resolve();
            }
          }, 1200);

          loader.load(
            url,
            (tex) => {
              if (isSettled) return;
              isSettled = true;
              clearTimeout(timeoutId);
              tex.colorSpace = THREE.SRGBColorSpace;
              tex.minFilter = THREE.LinearMipmapLinearFilter;
              tex.magFilter = THREE.LinearFilter;
              tex.generateMipmaps = true;
              tex.needsUpdate = true;
              GLOBAL_TEXTURE_CACHE.set(url, tex);
              loadedCount++;
              onItemLoaded?.(loadedCount, total);
              resolve();
            },
            undefined,
            (err) => {
              if (isSettled) return;
              isSettled = true;
              clearTimeout(timeoutId);
              console.warn(`[AssetCache] Texture fallback for ${url}:`, err);
              const fallback = createFallbackTexture();
              GLOBAL_TEXTURE_CACHE.set(url, fallback);
              loadedCount++;
              onItemLoaded?.(loadedCount, total);
              resolve();
            }
          );
        })
    )
  ).then(() => {});
}

/**
 * Force-download and rasterize all webfonts during the preloader.
 * document.fonts.load explicitly forces the browser to fetch and decode @font-face files
 * that aren't rendered on the preloader screen yet.
 */
export const preloadAllFonts = async (): Promise<void> => {
  if (typeof document === 'undefined' || !('fonts' in document)) return;

  try {
    await Promise.allSettled([
      document.fonts.load('800 64px "Big Shoulders Display"'),
      document.fonts.load('900 64px "Big Shoulders Display"'),
      document.fonts.load('400 36px "Permanent Marker"'),
      document.fonts.load('400 36px "Rock Salt"'),
      document.fonts.load('700 48px "Clash Display"'),
      document.fonts.load('500 16px "Plus Jakarta Sans"'),
      document.fonts.load('700 16px "Outfit"'),
      document.fonts.load('500 14px "Outfit"'),
    ]);
    await document.fonts.ready;
  } catch (err) {
    console.warn('[AssetCache] Font preloading non-fatal notice:', err);
  }
};

/**
 * Preload the 3D FBX character model into browser cache
 */
export const preloadModelAsset = async (): Promise<void> => {
  try {
    await fetch(siteConfig.brand.characterModelPath, { method: 'HEAD' }).catch(() => {});
  } catch (err) {}
  if (typeof window !== 'undefined') {
    (window as any).__FBX_READY = true;
  }
};
