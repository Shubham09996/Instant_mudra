import { defineConfig, type Plugin } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

// Removed figmaAssetResolver plugin to avoid tooling/typing issues in this workspace

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
    {
      name: 'handle-public-customer-routes',
      configureServer(server) {
        const redirectMiddleware = (req: any, res: any, next: any) => {
          const rawUrl = req.url || '';
          const urlPath = rawUrl.split('?')[0];
          if (
            urlPath.startsWith('/customer-upload') ||
            urlPath.startsWith('/document-preview') ||
            urlPath.startsWith('/preview-doc') ||
            urlPath.startsWith('/view-document')
          ) {
            const query = rawUrl.includes('?') ? '?' + rawUrl.split('?').slice(1).join('?') : '';
            res.writeHead(302, { Location: `/telecaller${urlPath}${query}` });
            res.end();
            return;
          }
          next();
        };

        // Unshift to run before Vite's internal baseMiddleware
        if (Array.isArray(server.middlewares?.stack)) {
          server.middlewares.stack.unshift({ route: '', handle: redirectMiddleware });
        } else {
          server.middlewares.use(redirectMiddleware);
        }
      }
    }
  ],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
    },
  },

  build: {
    rollupOptions: {
      output: {
        entryFileNames: 'assets/index-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]'
      }
    }
  },
  // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
  assetsInclude: ['**/*.svg', '**/*.csv'],
})
