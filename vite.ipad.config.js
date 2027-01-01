// Deuxième compilation, pour un vieil iPad (iOS 12.5, Safari 12.1), publiée dans
// /on-mange-quoi/ipad/. Indépendante de vite.config.js : voir ipad/README.md.
import { defineConfig } from 'vite';
import { aliases, ipadCss, ipadModules, ipadPage } from './ipad/build/plugins.js';

export default defineConfig({
  base: process.env.IPAD_BASE_PATH || '/on-mange-quoi/ipad/',
  plugins: [ipadModules(), ipadCss(), ipadPage()],
  resolve: { alias: aliases },
  define: {
    __APP_VERSION__: JSON.stringify(`${process.env.npm_package_version || 'dev'} iPad`),
  },
  build: {
    outDir: 'dist-ipad',
    emptyOutDir: true,
    target: ['es2018', 'safari12'],
    cssTarget: 'safari12',
    chunkSizeWarningLimit: 900,
  },
});
