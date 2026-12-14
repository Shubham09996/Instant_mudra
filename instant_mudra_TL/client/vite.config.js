import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
// https://vitejs.dev/config/
export default defineConfig({
    base: '/tl/',
    plugins: [react()],
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url)),
        },
    },
    server: {
        port: 5175,
        host: '127.0.0.1',
        proxy: {
            '/api': {
                target: 'http://127.0.0.1:5000',
                changeOrigin: true,
                secure: false,
                ws: true,
                timeout: 0,
                configure: function (proxy) {
                    proxy.on('error', function (err) {
                        var _a;
                        if (err.code === 'ECONNREFUSED' || err.code === 'ECONNRESET' || ((_a = err.message) === null || _a === void 0 ? void 0 : _a.includes('ECONNRESET'))) {
                            return;
                        }
                        console.error('[vite proxy error]:', err.message);
                    });
                },
            },
            '/tl/api': {
                target: 'http://127.0.0.1:5000',
                changeOrigin: true,
                secure: false,
                ws: true,
                timeout: 0,
            },
            '/customer_documents': {
                target: 'http://127.0.0.1:5000',
                changeOrigin: true,
                secure: false,
            },
            '/uploads': {
                target: 'http://127.0.0.1:5000',
                changeOrigin: true,
                secure: false,
            },
        },
    },
});
