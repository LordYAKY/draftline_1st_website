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
import { getGpuProfile } from './gpuTier';

export const ACTIVE_PANEL_URLS = getResolvedBackgroundPanels();
export const DEFAULT_MANGA_PANEL_URLS = siteConfig.backgroundWall.fallbackPanels;

export const ALL_SITE_IMAGE_URLS: string[] = Array.from(
  new Set([
    ...ACTIVE_PANEL_URLS,
    ...getResolvedWheelItems().map((item) => item.image),
    ...siteConfig.streamingSection.series.map((s) => s.previewImage),
    ...CUSTOM_ABOUT_IMAGES,
  ])
);

export const GLOBAL_TEXTURE_CACHE = new Map<string, THREE.Texture>();
const IN_FLIGHT_TEXTURES = new Map<string, Promise<THREE.Texture>>();
const DECODED_DOM_IMAGES = new Map<string, HTMLImageElement>();

export function evictTextureFromCache(url: string) {
  if (!url) return;
  const cleanUrl = url.split('?')[0];

  for (const [key, tex] of Array.from(GLOBAL_TEXTURE_CACHE.entries())) {
    if (key === url || key.split('?')[0] === cleanUrl) {
      tex.dispose();
      GLOBAL_TEXTURE_CACHE.delete(key);
    }
  }

  for (const key of Array.from(IN_FLIGHT_TEXTURES.keys())) {
    if (key === url || key.split('?')[0] === cleanUrl) {
      IN_FLIGHT_TEXTURES.delete(key);
    }
  }

  for (const key of Array.from(DECODED_DOM_IMAGES.keys())) {
    if (key === url || key.split('?')[0] === cleanUrl) {
      DECODED_DOM_IMAGES.delete(key);
    }
  }
}

let sharedFallbackTexture: THREE.CanvasTexture | null = null;

export function createFallbackTexture(): THREE.Texture {
  if (sharedFallbackTexture) return sharedFallbackTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#100e16';
  ctx.fillRect(0, 0, 16, 16);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  sharedFallbackTexture = tex;
  return tex;
}

const BASE64_TEXTURE_CACHE = new Map<string, THREE.Texture>();

export function getTinyPreviewTexture(imageUrl: string): THREE.Texture {
  if (BASE64_TEXTURE_CACHE.has(imageUrl)) {
    return BASE64_TEXTURE_CACHE.get(imageUrl)!;
  }

  const cleanUrl = imageUrl.split('?')[0];
  const b64 = IMAGE_TINY_PREVIEWS[imageUrl] || IMAGE_TINY_PREVIEWS[cleanUrl];
  if (b64) {
    const img = new Image();
    img.decoding = 'async';
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;

    img.onload = () => {
      tex.needsUpdate = true;
    };
    img.src = b64;
    if (img.complete) {
      tex.needsUpdate = true;
    }

    BASE64_TEXTURE_CACHE.set(imageUrl, tex);
    return tex;
  }

  return createFallbackTexture();
}

async function loadAndDecodeImage(url: string): Promise<HTMLImageElement> {
  const existing = DECODED_DOM_IMAGES.get(url);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return existing;
  }

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  img.src = url;

  if (typeof img.decode === 'function') {
    await img.decode();
  } else {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = (e) => reject(e);
    });
  }

  DECODED_DOM_IMAGES.set(url, img);
  return img;
}

function loadGpuTexture(url: string, withMipmaps: boolean): Promise<THREE.Texture> {
  const cached = GLOBAL_TEXTURE_CACHE.get(url);
  if (cached) return Promise.resolve(cached);

  const inFlight = IN_FLIGHT_TEXTURES.get(url);
  if (inFlight) return inFlight;

  const profile = getGpuProfile();

  const promise = loadAndDecodeImage(url)
    .then((img) => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.LinearFilter;

      if (withMipmaps) {
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.anisotropy = profile.isMobile || profile.isLowEndOrIntelHD ? 2 : 8;
      } else {

        tex.generateMipmaps = false;
        tex.minFilter = THREE.LinearFilter;
      }

      tex.needsUpdate = true;
      GLOBAL_TEXTURE_CACHE.set(url, tex);
      IN_FLIGHT_TEXTURES.delete(url);
      return tex;
    })
    .catch((err) => {
      console.warn(`[AssetCache] Texture load error for ${url}:`, err);
      IN_FLIGHT_TEXTURES.delete(url);
      const previewTex = getTinyPreviewTexture(url);
      GLOBAL_TEXTURE_CACHE.set(url, previewTex);
      return previewTex;
    });

  IN_FLIGHT_TEXTURES.set(url, promise);
  return promise;
}

async function loadBatch(
  urls: string[],
  concurrency: number,
  withMipmaps: boolean,
  onProgress?: (loaded: number, total: number) => void
): Promise<void> {
  const unique = Array.from(new Set(urls.filter(Boolean)));
  const total = unique.length;
  if (total === 0) return;

  let loaded = 0;
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < unique.length) {
      const idx = cursor++;
      const url = unique[idx];
      await loadGpuTexture(url, withMipmaps);
      loaded++;
      onProgress?.(loaded, total);
    }
  }

  const pool = Array.from({ length: Math.min(concurrency, total) }, () => worker());
  await Promise.all(pool);
}

async function preloadDomImagesBatch(
  urls: string[],
  concurrency: number,
  onProgress?: (loaded: number, total: number) => void
): Promise<void> {
  const unique = Array.from(new Set(urls.filter(Boolean)));
  const total = unique.length;
  if (total === 0) return;

  let loaded = 0;
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < unique.length) {
      const idx = cursor++;
      const url = unique[idx];
      try {
        await loadAndDecodeImage(url);
      } catch {}
      loaded++;
      onProgress?.(loaded, total);
    }
  }

  const pool = Array.from({ length: Math.min(concurrency, total) }, () => worker());
  await Promise.all(pool);
}

export async function preloadPriority1Panels(
  onItemLoaded?: (loaded: number, total: number) => void
): Promise<void> {
  await loadBatch(ACTIVE_PANEL_URLS, 6, false, onItemLoaded);
}

export async function preloadPriority2Wheel(
  onItemLoaded?: (loaded: number, total: number) => void
): Promise<void> {
  const wheelUrls =
    CUSTOM_WHEEL_URLS.length > 0
      ? CUSTOM_WHEEL_URLS
      : getResolvedWheelItems().map((w) => w.image);
  await loadBatch(wheelUrls, 4, true, onItemLoaded);
}

export async function preloadPriority3StreamingAndAbout(
  onItemLoaded?: (loaded: number, total: number) => void
): Promise<void> {
  const restUrls = [
    ...CUSTOM_STREAMING_URLS,
    ...siteConfig.streamingSection.series.map((s) => s.previewImage),
    ...CUSTOM_ABOUT_IMAGES,
    siteConfig.aboutStudio.bannerImage,
  ];
  await preloadDomImagesBatch(restUrls, 3, onItemLoaded);
}

export async function preloadAllThreeTextures(
  onItemLoaded?: (loaded: number, total: number) => void
): Promise<void> {
  const totalAll = Math.max(ALL_SITE_IMAGE_URLS.length, 1);
  let cumulativeLoaded = 0;

  const tick = () => {
    cumulativeLoaded = Math.min(cumulativeLoaded + 1, totalAll);
    onItemLoaded?.(cumulativeLoaded, totalAll);
  };

  await preloadPriority1Panels(tick);

  preloadPriority2Wheel(tick)
    .then(() => preloadPriority3StreamingAndAbout(tick))
    .catch((err) => console.warn('[AssetCache] Background texture queue warning:', err));
}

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

export const preloadModelAsset = async (): Promise<void> => {
  try {
    await fetch(siteConfig.brand.characterModelPath, { method: 'HEAD' }).catch(() => {});
  } catch {}
  if (typeof window !== 'undefined') {
    (window as any).__FBX_READY = true;
  }
};
