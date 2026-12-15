import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build`        -> normal multi-file build in dist/ (used by Vercel; hashed, cacheable assets)
// `npm run build:single` -> one self-contained dist-single/index.html (used by the Colab notebook)
export default defineConfig(({ mode }) => {
  const single = mode === 'single'
  return {
    plugins: single ? [react(), viteSingleFile()] : [react()],
    build: {
      outDir: single ? 'dist-single' : 'dist',
      chunkSizeWarningLimit: 2000,
    },
  }
})
