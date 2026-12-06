import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  build: {
    sourcemap: false,
  },
  esbuild:
    mode === 'production'
      ? {
        drop: ['debugger'],
        pure: ['console.log', 'console.debug'],
      }
      : undefined,
  server: {
    port: 5173,
    watch: {
      ignored: ['**/*.code-workspace', '**/supabase/**', '**/.backups/**', '**/.data/**'],
    },
    proxy: {
      '/api': {
        target: 'http://localhost:8787',
        changeOrigin: true,
      },
    },
  },
}));
