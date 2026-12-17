import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import { studyAssistantPlugin } from './server/studyAssistant.js';

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    viteStaticCopy({
      targets: ['cmaps', 'standard_fonts', 'iccs', 'wasm'].map((folder) => ({
        src: 'node_modules/pdfjs-dist/' + folder,
        dest: 'pdfjs',
      })),
    }),
    studyAssistantPlugin(mode),
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
  },
}));
