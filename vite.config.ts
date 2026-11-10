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

            // 1. GET /api/list-images (List current images in all 4 public folders)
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

            // Read request body helper
            const getBody = (): Promise<string> => {
              return new Promise((resolve, reject) => {
                let data = '';
                req.on('data', (chunk) => {
                  data += chunk;
                  // Max 50MB payload
                  if (data.length > 50 * 1024 * 1024) {
                    reject(new Error('Payload too large'));
                  }
                });
                req.on('end', () => resolve(data));
                req.on('error', reject);
              });
            };

            // 2. POST /api/save-site-data (Writes directly to public/site-data.json on disk)
            if (req.method === 'POST' && req.url === '/api/save-site-data') {
              try {
                const bodyStr = await getBody();
                const siteData = JSON.parse(bodyStr);
                const targetPath = path.resolve(publicDir, 'site-data.json');
                fs.writeFileSync(targetPath, JSON.stringify(siteData, null, 2), 'utf8');
                console.log(`[Admin API] Saved site-data.json to ${targetPath}`);
                res.writeHead(200);
                res.end(JSON.stringify({ success: true, message: 'Saved to disk successfully' }));
              } catch (err: any) {
                console.error('[Admin API] Save error:', err);
                res.writeHead(500);
                res.end(JSON.stringify({ success: false, error: err?.message || 'Failed to save site data' }));
              }
              return;
            }

            // 3. POST /api/upload-image (Uploads image directly to public/<folder>/)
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

                // Sanitize filename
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

            // 4. POST /api/delete-image (Removes unused image from public/<folder>/)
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
