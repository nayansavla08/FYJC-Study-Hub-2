import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, type UserConfig } from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig((): UserConfig => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
      // Serves & copies pdfjs-dist cmaps, standard_fonts, and wasm under /pdfjs/
      // so mobile Safari, Android WebView, and desktop browsers always decode all PDFs.
      {
        name: 'pdfjs-runtime-assets',
        configureServer(server) {
          const pdfjsAssetFolders = new Set(['cmaps', 'standard_fonts', 'wasm']);
          server.middlewares.use('/pdfjs', (req, res, next) => {
            const reqPath = (req.url || '').split('?')[0].replace(/^\/+/, '');
            const [folder, ...rest] = reqPath.split('/');
            if (!folder || !pdfjsAssetFolders.has(folder) || rest.length === 0) {
              next();
              return;
            }
            const baseDir = path.resolve(rootDir, 'node_modules/pdfjs-dist', folder);
            const targetFile = path.resolve(baseDir, rest.join('/'));
            if (!targetFile.startsWith(baseDir + path.sep) || !fs.existsSync(targetFile)) {
              next();
              return;
            }
            if (targetFile.endsWith('.wasm')) {
              res.setHeader('Content-Type', 'application/wasm');
            } else if (targetFile.endsWith('.mjs') || targetFile.endsWith('.js')) {
              res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            } else {
              res.setHeader('Content-Type', 'application/octet-stream');
            }
            fs.createReadStream(targetFile).pipe(res);
          });
        },
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(rootDir, 'dist');
          if (!fs.existsSync(distDir)) return;
          for (const folder of ['cmaps', 'standard_fonts', 'wasm']) {
            const srcFolder = path.resolve(rootDir, 'node_modules/pdfjs-dist', folder);
            const destFolder = path.resolve(distDir, 'pdfjs', folder);
            if (fs.existsSync(srcFolder)) {
              fs.cpSync(srcFolder, destFolder, { recursive: true, force: true });
            }
          }
        },
      },
    ],
    build: {
      sourcemap: false,
      minify: 'oxc',
      cssMinify: 'lightningcss',
      rolldownOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('pdfjs-dist')) return 'vendor-pdf';
            if (id.includes('jspdf') || id.includes('html2canvas')) return 'vendor-export';
            if (id.includes('@supabase/')) return 'vendor-supabase';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('/react/') || id.includes('/react-dom/')) return 'vendor-react';
            return undefined;
          },
          minify: {
            compress: {
              dropConsole: false,
              dropDebugger: true,
              unused: true,
              joinVars: true,
              sequences: true,
            },
            mangle: {
              toplevel: true,
              keepNames: false,
            },
            codegen: {
              removeWhitespace: true,
              legalComments: 'none',
            },
          },
        },
      },
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': rootDir,
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
