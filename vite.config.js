import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Genera /asset-manifest.json con todos los JS y CSS del build. El service worker lo lee para
// guardar también las pantallas con carga diferida y que sigan abriendo sin internet.
const assetManifest = () => ({
  name: 'asset-manifest',
  generateBundle(_, bundle) {
    const files = Object.keys(bundle).filter((f) => /\.(js|css)$/.test(f)).map((f) => '/' + f);
    this.emitFile({ type: 'asset', fileName: 'asset-manifest.json', source: JSON.stringify(files) });
  },
});

export default defineConfig({
  plugins: [react(), assetManifest()],
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        // librerías grandes en archivos aparte: se descargan solo cuando una pantalla las usa
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('chart.js') || id.includes('react-chartjs-2') || id.includes('chartjs-plugin')) return 'charts';
            if (id.includes('xlsx')) return 'xlsx';
            if (id.includes('socket.io') || id.includes('engine.io') || id.includes('pusher') || id.includes('laravel-echo')) return 'realtime';
            if (id.includes('react-router') || id.includes('react-dom') || id.includes('/react/') || id.includes('scheduler')) return 'react';
          }
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
});
