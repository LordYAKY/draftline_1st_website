import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';

function scanPublicMediaFolder(folderName: string): string[] {
  const dirPath = path.resolve(__dirname, 'public', folderName);
  if (!fs.existsSync(dirPath)) {
    try {
      fs.mkdirSync(dirPath, { recursive: true });
    } catch (e) {}
    return [];
  }
  return fs
    .readdirSync(dirPath)
    .filter((file) => /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(file))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((file) => `/${folderName}/${encodeURIComponent(file)}`);
}

// -----------------------------------------------------------------------------
// 1. Schema Guard: Validate & Sanitize Site Data
// -----------------------------------------------------------------------------
function validateAndSanitizeSiteData(data: any): any {
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid site data structure: root must be an object');
  }

  const isValidHex = (c: any) => typeof c === 'string' && /^#[0-9A-Fa-f]{6}$/.test(c);
  const safeHex = (c: any, fallback: string) => (isValidHex(c) ? c : fallback);

  const sanitized = { ...data };

  // Guarantee theme colors
  sanitized.themeColors = {
    primaryAccent: safeHex(data.themeColors?.primaryAccent, '#E61E32'),
    secondaryAccent: safeHex(data.themeColors?.secondaryAccent, '#FFB800'),
    backgroundDark: safeHex(data.themeColors?.backgroundDark, '#050508'),
    wallTint: safeHex(data.themeColors?.wallTint, '#8A0814'),
    dividerColor: safeHex(data.themeColors?.dividerColor, '#E61E32'),
  };

  // Guarantee arrays
  if (!Array.isArray(sanitized.bigScreenSection?.wheelItems)) {
    sanitized.bigScreenSection = { ...(sanitized.bigScreenSection || {}), wheelItems: [] };
  }
  if (!Array.isArray(sanitized.streamingSection?.series)) {
    sanitized.streamingSection = { ...(sanitized.streamingSection || {}), series: [] };
  }
  if (!Array.isArray(sanitized.backgroundWall?.panels)) {
    sanitized.backgroundWall = { ...(sanitized.backgroundWall || {}), panels: [] };
  }
  if (!Array.isArray(sanitized.contactSection?.projectCategories)) {
    sanitized.contactSection = {
      ...(sanitized.contactSection || {}),
      projectCategories: [
        'Original Anime Series',
        'Game Opening / Cinematic Trailer',
        'Manga & Webtoon',
        'Character Design',
        'Music Video / Commercial',
        '2D / 3D Action & VFX',
        'Co-Production',
        'Something Else',
      ],
    };
  }

  return sanitized;
}

// -----------------------------------------------------------------------------
// 2. Atomic Safe-Write (tmp file -> json parse verify -> rename)
// -----------------------------------------------------------------------------
function atomicWriteJson(targetPath: string, data: any): void {
  const tmpPath = `${targetPath}.tmp`;
  const formatted = JSON.stringify(data, null, 2);

  // Validate parse integrity before disk write
  JSON.parse(formatted);

  fs.writeFileSync(tmpPath, formatted, 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

// -----------------------------------------------------------------------------
// 4. Automatic Trash Image Flushing (Orphan File Garbage Collector)
// -----------------------------------------------------------------------------
function flushOrphanImages(
  publicDir: string,
  activeImageUrls: string[]
): { deletedCount: number; deletedFiles: string[] } {
  const normalize = (u: string) =>
    decodeURIComponent(u.split('?')[0].replace(/^\//, '').toLowerCase().trim());
  const activeSet = new Set(activeImageUrls.map(normalize));

  const folders = ['panels', 'wheel', 'nowstreaming', 'about', 'showreel'];
  const deletedFiles: string[] = [];

  for (const folder of folders) {
    const dirPath = path.resolve(publicDir, folder);
    if (!fs.existsSync(dirPath)) continue;

    const files = fs.readdirSync(dirPath);
    for (const file of files) {
      if (!/\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(file)) continue;
      const relativePath = `${folder}/${file}`.toLowerCase();
      if (!activeSet.has(relativePath)) {
        const fullPath = path.resolve(dirPath, file);
        try {
          fs.unlinkSync(fullPath);
          deletedFiles.push(`/${folder}/${file}`);
          console.log(`[Trash Collector] Deleted orphaned image: /${folder}/${file}`);
        } catch (e) {
          console.warn(`[Trash Collector] Could not delete ${fullPath}`, e);
        }
      }
    }
  }

  return { deletedCount: deletedFiles.length, deletedFiles };
}

// Helper to extract all active image references from SiteData
function extractActiveImageUrls(siteData: any): string[] {
  const urls: string[] = [];
  if (siteData.brand?.faviconUrl) {
    urls.push(siteData.brand.faviconUrl);
  }
  if (siteData.aboutStudio?.bannerImage) {
    urls.push(siteData.aboutStudio.bannerImage);
  }
  if (siteData.heroSection?.showreelThumbnail) {
    urls.push(siteData.heroSection.showreelThumbnail);
  }
  if (Array.isArray(siteData.bigScreenSection?.wheelItems)) {
    siteData.bigScreenSection.wheelItems.forEach((w: any) => {
      if (w?.image) urls.push(w.image);
    });
  }
  if (Array.isArray(siteData.streamingSection?.series)) {
    siteData.streamingSection.series.forEach((s: any) => {
      if (s?.previewImage) urls.push(s.previewImage);
    });
  }
  if (Array.isArray(siteData.backgroundWall?.panels)) {
    siteData.backgroundWall.panels.forEach((p: any) => {
      if (typeof p === 'string') urls.push(p);
    });
  }
  return urls;
}

export default defineConfig(() => {
  const panelImages = scanPublicMediaFolder('panels');
  const wheelImages = scanPublicMediaFolder('wheel');
  const streamingImages = scanPublicMediaFolder('nowstreaming');
  const aboutImages = scanPublicMediaFolder('about');
  const showreelImages = scanPublicMediaFolder('showreel');

  const previewsPath = path.resolve(__dirname, 'src/config/imagePreviews.json');
  let imagePreviews: Record<string, string> = {};
  if (fs.existsSync(previewsPath)) {
    try {
      imagePreviews = JSON.parse(fs.readFileSync(previewsPath, 'utf8'));
    } catch (e) {
      console.warn('Failed to parse imagePreviews.json', e);
    }
  }

  const siteDataPath = path.resolve(__dirname, 'public/site-data.json');
  let bundledSiteData = null;
  if (fs.existsSync(siteDataPath)) {
    try {
      bundledSiteData = JSON.parse(fs.readFileSync(siteDataPath, 'utf8'));
    } catch (e) {
      console.warn('Failed to parse public/site-data.json for bundled data', e);
    }
  }

  console.log(
    `Found ${panelImages.length} panel images, ${wheelImages.length} wheel images, ${streamingImages.length} streaming images, ${aboutImages.length} about images, ${showreelImages.length} showreel images, and ${Object.keys(imagePreviews).length} blur-up previews.`
  );

  return {
    plugins: [
      react(),
      {
        name: 'site-data-api-middleware',
        configureServer(server) {
          const publicDir = path.resolve(__dirname, 'public');

          // Watch public media folders
          server.watcher.add([
            path.resolve(publicDir, 'panels'),
            path.resolve(publicDir, 'wheel'),
            path.resolve(publicDir, 'nowstreaming'),
            path.resolve(publicDir, 'about'),
            path.resolve(publicDir, 'showreel'),
          ]);

          // REST API Endpoints for the Site Setup & Folder Administrator
          server.middlewares.use(async (req, res, next) => {
            if (!req.url?.startsWith('/api/')) {
              return next();
            }

            res.setHeader('Content-Type', 'application/json');

            // Read request body helper
            const getBody = (): Promise<string> => {
              return new Promise((resolve, reject) => {
                let data = '';
                req.on('data', (chunk) => {
                  data += chunk;
                  if (data.length > 50 * 1024 * 1024) {
                    reject(new Error('Payload too large'));
                  }
                });
                req.on('end', () => resolve(data));
                req.on('error', reject);
              });
            };

            // 1. GET /api/list-images
            if (req.method === 'GET' && req.url.startsWith('/api/list-images')) {
              try {
                const result = {
                  panels: scanPublicMediaFolder('panels'),
                  wheel: scanPublicMediaFolder('wheel'),
                  nowstreaming: scanPublicMediaFolder('nowstreaming'),
                  about: scanPublicMediaFolder('about'),
                  showreel: scanPublicMediaFolder('showreel'),
                };
                res.writeHead(200);
                res.end(JSON.stringify(result));
              } catch (err: any) {
                res.writeHead(500);
                res.end(JSON.stringify({ error: err?.message || 'Failed to list images' }));
              }
              return;
            }

            // 2. POST /api/save-site-data (Dual public/ and dist/ sync at the exact same millisecond!)
            if (req.method === 'POST' && req.url === '/api/save-site-data') {
              try {
                const bodyStr = await getBody();
                const rawData = JSON.parse(bodyStr);

                // 1. Schema Guard: Validate & sanitize
                const validatedData = validateAndSanitizeSiteData(rawData);
                const formattedJson = JSON.stringify(validatedData, null, 2);

                const publicFile = path.resolve(__dirname, 'public', 'site-data.json');
                const distDir = path.resolve(__dirname, 'dist');
                const distFile = path.resolve(distDir, 'site-data.json');

                fs.writeFileSync(publicFile, formattedJson, 'utf-8');

                if (!fs.existsSync(distDir)) {
                  fs.mkdirSync(distDir, { recursive: true });
                }
                fs.writeFileSync(distFile, formattedJson, 'utf-8');

                // Clean orphaned unreferenced images from public/
                const activeUrls = extractActiveImageUrls(validatedData);
                const flushResult = flushOrphanImages(publicDir, activeUrls);

                // Sync all 5 media folders from public/ into dist/ so dist/ is always ready to upload to any web host:
                for (const folder of ['panels', 'wheel', 'nowstreaming', 'about', 'showreel']) {
                  const pubFolder = path.resolve(__dirname, 'public', folder);
                  const dstFolder = path.resolve(distDir, folder);
                  if (fs.existsSync(pubFolder)) {
                    if (fs.existsSync(dstFolder)) fs.rmSync(dstFolder, { recursive: true, force: true });
                    fs.cpSync(pubFolder, dstFolder, { recursive: true, force: true });
                  }
                }

                console.log(
                  `[Admin API] Saved site-data.json synchronously to public/ and dist/ (Flushed ${flushResult.deletedCount} orphaned files)`
                );

                res.writeHead(200);
                res.end(
                  JSON.stringify({
                    success: true,
                    message: 'Saved',
                    flushedCount: flushResult.deletedCount,
                  })
                );
              } catch (err: any) {
                console.error('[Admin API] Save error:', err);
                res.writeHead(500);
                res.end(JSON.stringify({ success: false, error: err?.message || 'Failed to save site data' }));
              }
              return;
            }

            // 3. POST /api/flush-trash (Clean orphaned files)
            if (req.method === 'POST' && req.url === '/api/flush-trash') {
              try {
                const bodyStr = await getBody();
                const { activeImages } = JSON.parse(bodyStr || '{}');

                let urls: string[] = Array.isArray(activeImages) ? activeImages : [];
                if (urls.length === 0) {
                  const siteDataPath = path.resolve(publicDir, 'site-data.json');
                  if (fs.existsSync(siteDataPath)) {
                    const data = JSON.parse(fs.readFileSync(siteDataPath, 'utf8'));
                    urls = extractActiveImageUrls(data);
                  }
                }

                const result = flushOrphanImages(publicDir, urls);
                const distDir = path.resolve(__dirname, 'dist');
                if (fs.existsSync(distDir)) {
                  for (const rel of result.deletedFiles) {
                    const dPath = path.resolve(distDir, rel.replace(/^\//, ''));
                    if (fs.existsSync(dPath)) {
                      try { fs.unlinkSync(dPath); } catch (e) {}
                    }
                  }
                }
                res.writeHead(200);
                res.end(
                  JSON.stringify({
                    success: true,
                    deletedCount: result.deletedCount,
                    deletedFiles: result.deletedFiles,
                  })
                );
              } catch (err: any) {
                res.writeHead(500);
                res.end(JSON.stringify({ success: false, error: err?.message || 'Failed to flush trash' }));
              }
              return;
            }

            // 4. POST /api/upload-image (Uploads image directly to public/<folder>/ and dist/<folder>/)
            if (req.method === 'POST' && req.url === '/api/upload-image') {
              try {
                const bodyStr = await getBody();
                const { folder, filename, base64Data } = JSON.parse(bodyStr);

                const allowedFolders = ['panels', 'wheel', 'nowstreaming', 'about', 'showreel'];
                if (!allowedFolders.includes(folder)) {
                  res.writeHead(400);
                  res.end(JSON.stringify({ success: false, error: 'Invalid folder specified' }));
                  return;
                }

                const safeName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
                const targetFolder = path.resolve(publicDir, folder);
                if (!fs.existsSync(targetFolder)) {
                  fs.mkdirSync(targetFolder, { recursive: true });
                }

                const targetFile = path.resolve(targetFolder, safeName);
                const rawBase64 = base64Data.replace(/^data:image\/\w+;base64,/, '');
                const buffer = Buffer.from(rawBase64, 'base64');
                fs.writeFileSync(targetFile, buffer);

                // Mirror file to dist/<folder>/
                const distDir = path.resolve(__dirname, 'dist');
                if (fs.existsSync(distDir)) {
                  const distFolder = path.resolve(distDir, folder);
                  if (!fs.existsSync(distFolder)) fs.mkdirSync(distFolder, { recursive: true });
                  fs.writeFileSync(path.resolve(distFolder, safeName), buffer);
                }

                const webUrl = `/${folder}/${encodeURIComponent(safeName)}`;
                console.log(`[Admin API] Uploaded ${webUrl} (${buffer.length} bytes) to public/ and dist/`);

                res.writeHead(200);
                res.end(JSON.stringify({ success: true, url: webUrl, filename: safeName }));
              } catch (err: any) {
                console.error('[Admin API] Upload error:', err);
                res.writeHead(500);
                res.end(JSON.stringify({ success: false, error: err?.message || 'Upload failed' }));
              }
              return;
            }

            // 5. POST /api/delete-image
            if (req.method === 'POST' && req.url === '/api/delete-image') {
              try {
                const bodyStr = await getBody();
                const { folder, filename } = JSON.parse(bodyStr);

                const allowedFolders = ['panels', 'wheel', 'nowstreaming', 'about', 'showreel'];
                if (!allowedFolders.includes(folder)) {
                  res.writeHead(400);
                  res.end(JSON.stringify({ success: false, error: 'Invalid folder specified' }));
                  return;
                }

                const safeName = path.basename(filename);
                const targetFile = path.resolve(publicDir, folder, safeName);
                if (fs.existsSync(targetFile)) {
                  fs.unlinkSync(targetFile);
                  console.log(`[Admin API] Deleted image: ${targetFile}`);
                }

                // Mirror delete in dist/<folder>/
                const distDir = path.resolve(__dirname, 'dist');
                const distFile = path.resolve(distDir, folder, safeName);
                if (fs.existsSync(distFile)) {
                  fs.unlinkSync(distFile);
                  console.log(`[Admin API] Deleted dist image: ${distFile}`);
                }

                res.writeHead(200);
                res.end(JSON.stringify({ success: true }));
              } catch (err: any) {
                console.error('[Admin API] Delete error:', err);
                res.writeHead(500);
                res.end(JSON.stringify({ success: false, error: err?.message || 'Delete failed' }));
              }
              return;
            }

            next();
          });
        },
      },
    ],
    define: {
      __PUBLIC_PANEL_IMAGES__: JSON.stringify(panelImages),
      __PUBLIC_WHEEL_IMAGES__: JSON.stringify(wheelImages),
      __PUBLIC_STREAMING_IMAGES__: JSON.stringify(streamingImages),
      __PUBLIC_ABOUT_IMAGES__: JSON.stringify(aboutImages),
      __PUBLIC_SHOWREEL_IMAGES__: JSON.stringify(showreelImages),
      __IMAGE_TINY_PREVIEWS__: JSON.stringify(imagePreviews),
      __BUNDLED_SITE_DATA__: JSON.stringify(bundledSiteData),
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'three',
        '@react-three/fiber',
        '@react-three/drei',
        '@react-three/postprocessing',
        'postprocessing',
        'gsap',
        'gsap/ScrollTrigger',
        'lenis',
        'lucide-react',
      ],
    },
    server: {
      port: 5173,
      host: true,
    },
  };
});
