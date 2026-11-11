import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';

function scanPublicMediaFolder(folderName: string): string[] {
  const dirPath = path.resolve(__dirname, 'public', folderName);
  if (!fs.existsSync(dirPath)) return [];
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
// 2. Rolling 5-Backup System (public/backups/backup-${timestamp}.json)
// -----------------------------------------------------------------------------
function saveRollingBackup(publicDir: string, siteDataPath: string): string | null {
  if (!fs.existsSync(siteDataPath)) return null;

  const backupDir = path.resolve(publicDir, 'backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const timestamp = Date.now();
  const backupFileName = `backup-${timestamp}.json`;
  const backupFilePath = path.resolve(backupDir, backupFileName);
  fs.copyFileSync(siteDataPath, backupFilePath);

  // Keep strictly the 5 most recent backups, prune any older files
  try {
    const files = fs
      .readdirSync(backupDir)
      .filter((f) => f.startsWith('backup-') && f.endsWith('.json'))
      .map((f) => {
        const fullPath = path.resolve(backupDir, f);
        const stat = fs.statSync(fullPath);
        return { name: f, fullPath, mtime: stat.mtimeMs };
      })
      .sort((a, b) => b.mtime - a.mtime);

    if (files.length > 5) {
      for (let i = 5; i < files.length; i++) {
        fs.unlinkSync(files[i].fullPath);
        console.log(`[Backup Guard] Pruned excess backup: ${files[i].name}`);
      }
    }
  } catch (err) {
    console.warn('[Backup Guard] Warning pruning backups:', err);
  }

  return backupFileName;
}

// -----------------------------------------------------------------------------
// 3. Atomic Safe-Write (tmp file -> json parse verify -> rename)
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

  const folders = ['panels', 'wheel', 'nowstreaming', 'about'];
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
    `Found ${panelImages.length} panel images, ${wheelImages.length} wheel images, ${streamingImages.length} streaming images, ${aboutImages.length} about images, and ${Object.keys(imagePreviews).length} blur-up previews.`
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
                };
                res.writeHead(200);
                res.end(JSON.stringify(result));
              } catch (err: any) {
                res.writeHead(500);
                res.end(JSON.stringify({ error: err?.message || 'Failed to list images' }));
              }
              return;
            }

            // 2. GET /api/list-backups
            if (req.method === 'GET' && req.url.startsWith('/api/list-backups')) {
              try {
                const backupDir = path.resolve(publicDir, 'backups');
                if (!fs.existsSync(backupDir)) {
                  res.writeHead(200);
                  res.end(JSON.stringify({ backups: [] }));
                  return;
                }
                const backups = fs
                  .readdirSync(backupDir)
                  .filter((f) => f.startsWith('backup-') && f.endsWith('.json'))
                  .map((f) => {
                    const fullPath = path.resolve(backupDir, f);
                    const stat = fs.statSync(fullPath);
                    const tsMatch = f.match(/backup-(\d+)\.json/);
                    const timestamp = tsMatch ? parseInt(tsMatch[1], 10) : stat.mtimeMs;
                    return {
                      filename: f,
                      timestamp,
                      dateStr: new Date(timestamp).toLocaleString(),
                    };
                  })
                  .sort((a, b) => b.timestamp - a.timestamp)
                  .slice(0, 5);

                res.writeHead(200);
                res.end(JSON.stringify({ backups }));
              } catch (err: any) {
                res.writeHead(500);
                res.end(JSON.stringify({ error: err?.message || 'Failed to list backups' }));
              }
              return;
            }

            // 3. POST /api/restore-backup
            if (req.method === 'POST' && req.url === '/api/restore-backup') {
              try {
                const bodyStr = await getBody();
                const { filename } = JSON.parse(bodyStr);
                const safeName = path.basename(filename);
                const backupFile = path.resolve(publicDir, 'backups', safeName);

                if (!fs.existsSync(backupFile)) {
                  res.writeHead(404);
                  res.end(JSON.stringify({ success: false, error: 'Backup file not found' }));
                  return;
                }

                const content = fs.readFileSync(backupFile, 'utf8');
                const parsed = JSON.parse(content);
                const targetPath = path.resolve(publicDir, 'site-data.json');

                // Create a safety backup of current state before restoring
                saveRollingBackup(publicDir, targetPath);
                atomicWriteJson(targetPath, parsed);

                console.log(`[Backup Guard] Restored ${safeName} to site-data.json`);
                res.writeHead(200);
                res.end(JSON.stringify({ success: true, data: parsed }));
              } catch (err: any) {
                res.writeHead(500);
                res.end(JSON.stringify({ success: false, error: err?.message || 'Failed to restore backup' }));
              }
              return;
            }

            // 4. POST /api/save-site-data (Schema guarded + Atomic write + Rolling backup + Auto trash flush)
            if (req.method === 'POST' && req.url === '/api/save-site-data') {
              try {
                const bodyStr = await getBody();
                const rawData = JSON.parse(bodyStr);

                // 1. Schema Guard: Validate & sanitize
                const validatedData = validateAndSanitizeSiteData(rawData);
                const targetPath = path.resolve(publicDir, 'site-data.json');

                // 2. Rolling 5-Backup: Back up current file before overwriting
                const backupName = saveRollingBackup(publicDir, targetPath);

                // 3. Atomic Safe-Write: Write to tmp and atomic rename
                atomicWriteJson(targetPath, validatedData);

                // 4. Trash Image Flushing: Delete orphaned unreferenced images
                const activeUrls = extractActiveImageUrls(validatedData);
                const flushResult = flushOrphanImages(publicDir, activeUrls);

                console.log(
                  `[Admin API] Saved site-data.json atomically (Backup: ${backupName || 'none'}, Flushed ${flushResult.deletedCount} orphaned files)`
                );

                res.writeHead(200);
                res.end(
                  JSON.stringify({
                    success: true,
                    message: `Saved to disk safely! (${flushResult.deletedCount} unused trash files cleaned, backup created)`,
                    backup: backupName,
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

            // 5. POST /api/flush-trash (Dedicated button to clean orphaned files anytime)
            if (req.method === 'POST' && req.url === '/api/flush-trash') {
              try {
                const bodyStr = await getBody();
                const { activeImages } = JSON.parse(bodyStr || '{}');

                let urls: string[] = Array.isArray(activeImages) ? activeImages : [];
                if (urls.length === 0) {
                  // Fall back to reading site-data.json from disk
                  const siteDataPath = path.resolve(publicDir, 'site-data.json');
                  if (fs.existsSync(siteDataPath)) {
                    const data = JSON.parse(fs.readFileSync(siteDataPath, 'utf8'));
                    urls = extractActiveImageUrls(data);
                  }
                }

                const result = flushOrphanImages(publicDir, urls);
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

            // 6. POST /api/upload-image (Uploads image directly to public/<folder>/)
            if (req.method === 'POST' && req.url === '/api/upload-image') {
              try {
                const bodyStr = await getBody();
                const { folder, filename, base64Data } = JSON.parse(bodyStr);

                const allowedFolders = ['panels', 'wheel', 'nowstreaming', 'about'];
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

                const webUrl = `/${folder}/${encodeURIComponent(safeName)}`;
                console.log(`[Admin API] Uploaded ${webUrl} (${buffer.length} bytes)`);

                res.writeHead(200);
                res.end(JSON.stringify({ success: true, url: webUrl, filename: safeName }));
              } catch (err: any) {
                console.error('[Admin API] Upload error:', err);
                res.writeHead(500);
                res.end(JSON.stringify({ success: false, error: err?.message || 'Upload failed' }));
              }
              return;
            }

            // 7. POST /api/delete-image
            if (req.method === 'POST' && req.url === '/api/delete-image') {
              try {
                const bodyStr = await getBody();
                const { folder, filename } = JSON.parse(bodyStr);

                const allowedFolders = ['panels', 'wheel', 'nowstreaming', 'about'];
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
