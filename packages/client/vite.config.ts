import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@monopoly/core': path.resolve(__dirname, '../core/src'),
      '@monopoly/protocol': path.resolve(__dirname, '../protocol/src'),
    },
  },
  server: {
    port: 4000,
    strictPort: true,
    host: '0.0.0.0',
    open: false,
    proxy: { '/socket.io': { target: 'http://127.0.0.1:4001', ws: true }, '/api': 'http://127.0.0.1:4001' },
  },
});
