import * as THREE from 'three';
import {
  siteConfig,
  getResolvedBackgroundPanels,
  getResolvedWheelItems,
  IMAGE_TINY_PREVIEWS,
  CUSTOM_WHEEL_URLS,
  CUSTOM_STREAMING_URLS,
  CUSTOM_ABOUT_IMAGES,
} from '../config/siteConfig';

export const ACTIVE_PANEL_URLS = getResolvedBackgroundPanels();
export const DEFAULT_MANGA_PANEL_URLS = siteConfig.backgroundWall.fallbackPanels;

// Dynamically compile all media URLs across the site
export const ALL_SITE_IMAGE_URLS: string[] = Array.from(
  new Set([
    ...ACTIVE_PANEL_URLS,
    ...getResolvedWheelItems().map((item) => item.image),
    ...siteConfig.streamingSection.series.map((s) => s.previewImage),
    ...CUSTOM_ABOUT_IMAGES,
  ])
);

// Shared In-Memory GPU Texture Cache
export const GLOBAL_TEXTURE_CACHE = new Map<string, THREE.Texture>();

// Evict and dispose a texture from GPU memory
export function evictTextureFromCache(url: string) {
  const cleanUrl = url.split('?')[0];
  const tex = GLOBAL_TEXTURE_CACHE.get(url) || GLOBAL_TEXTURE_CACHE.get(cleanUrl);
  if (tex) {
    tex.dispose();
    GLOBAL_TEXTURE_CACHE.delete(url);
    GLOBAL_TEXTURE_CACHE.delete(cleanUrl);
  }
}

// Tiny 1KB Base64 texture cache for instant Frame 0 blur-up rendering (NEVER black!)
const BASE64_TEXTURE_CACHE = new Map<string, THREE.Texture>();

export function getTinyPreviewTexture(imageUrl: string): THREE.Texture {
  if (BASE64_TEXTURE_CACHE.has(imageUrl)) {
    return BASE64_TEXTURE_CACHE.get(imageUrl)!;
  }

  const b64 = IMAGE_TINY_PREVIEWS[imageUrl];
  if (b64) {
    const img = new Image();
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;

    img.onload = () => {
      tex.needsUpdate = true;
    };
    img.src = b64;

    BASE64_TEXTURE_CACHE.set(imageUrl, tex);
    return tex;
  }

  return createFallbackTexture();
}

// Neutral fallback canvas texture
export function createFallbackTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#100e16';
  ctx.fillRect(0, 0, 16, 16);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Concurrency-controlled batch loader
async function loadBatch(
  urls: string[],
  concurrency: number,
  onProgress?: (loaded: number, total: number) => void
): Promise<void> {
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');

  const unique = Array.from(new Set(urls.filter(Boolean)));
  const total = unique.length;
  if (total === 0) return;

  let loaded = 0;
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < unique.length) {
      const idx = cursor++;
      const url = unique[idx];

      if (GLOBAL_TEXTURE_CACHE.has(url)) {
        loaded++;
        onProgress?.(loaded, total);
        continue;
      }

      await new Promise<void>((resolve) => {
        loader.load(
          url,
          (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.generateMipmaps = true;
            tex.needsUpdate = true;
            GLOBAL_TEXTURE_CACHE.set(url, tex);
            loaded++;
            onProgress?.(loaded, total);
            resolve();
          },
          undefined,
          (err) => {
            console.warn(`[AssetCache] Texture load error for ${url}:`, err);
            // Fall back to instant tiny preview so it's NEVER black
            const previewTex = getTinyPreviewTexture(url);
            GLOBAL_TEXTURE_CACHE.set(url, previewTex);
            loaded++;
            onProgress?.(loaded, total);
            resolve();
          }
        );
      });
    }
  }

  const pool = Array.from({ length: Math.min(concurrency, total) }, () => worker());
  await Promise.all(pool);
}

// Priority 1: Panels during preloader (concurrency: 6)
export async function preloadPriority1Panels(
  onItemLoaded?: (loaded: number, total: number) => void
): Promise<void> {
  await loadBatch(ACTIVE_PANEL_URLS, 6, onItemLoaded);
}

// Priority 2: 3D Wheel items immediately after (concurrency: 4)
export async function preloadPriority2Wheel(): Promise<void> {
  const wheelUrls = CUSTOM_WHEEL_URLS.length > 0
    ? CUSTOM_WHEEL_URLS
    : getResolvedWheelItems().map((w) => w.image);
  await loadBatch(wheelUrls, 4);
}

// Priority 3: Streaming previews & About banner (concurrency: 2)
export async function preloadPriority3StreamingAndAbout(): Promise<void> {
  const restUrls = [
    ...CUSTOM_STREAMING_URLS,
    ...siteConfig.streamingSection.series.map((s) => s.previewImage),
    ...CUSTOM_ABOUT_IMAGES,
    siteConfig.aboutStudio.bannerImage,
  ];
  await loadBatch(restUrls, 2);
}

/**
 * Preload Priority 1 textures during the preloader, then seamlessly
 * chain Priority 2 and Priority 3 in the background!
 */
export async function preloadAllThreeTextures(
  onItemLoaded?: (loaded: number, total: number) => void
): Promise<void> {
  // 1. Load Priority 1 (Panels) first
  await preloadPriority1Panels(onItemLoaded);

  // 2. Chain Priority 2 (Wheel) and Priority 3 (Streaming/About) in the background without blocking preloader!
  preloadPriority2Wheel()
    .then(() => preloadPriority3StreamingAndAbout())
    .catch((err) => console.warn('[AssetCache] Background texture queue warning:', err));
}

/**
 * Force-download and rasterize all webfonts during the preloader.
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
