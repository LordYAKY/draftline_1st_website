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
  console.log(`Found ${panelImages.length} panel images and ${wheelImages.length} wheel images.`);

  return {
    plugins: [
      react(),
      {
        name: 'watch-public-media',
        configureServer(server) {
          const publicDir = path.resolve(__dirname, 'public');
          server.watcher.add([
            path.resolve(publicDir, 'panels'),
            path.resolve(publicDir, 'wheel')
          ]);
          server.watcher.on('all', (_event, filePath) => {
            if (filePath.includes('panels') || filePath.includes('wheel')) {
              server.ws.send({ type: 'full-reload' });
            }
          });
        }
      }
    ],
    define: {
      __PUBLIC_PANEL_IMAGES__: JSON.stringify(panelImages),
      __PUBLIC_WHEEL_IMAGES__: JSON.stringify(wheelImages),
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
        'lucide-react'
      ]
    },
    server: {
      port: 5173,
      host: true
    }
  };
});
