import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// `--mode static` (with .env.static) builds the static demo for GitHub Pages; it reads
// public/demo-data.json, which only that build copies.
export default defineConfig(({ mode }) => {
  const isStatic = mode === 'static'
  return {
    plugins: [react(), tailwindcss()],
    base: isStatic ? '/push-back-demo/' : '/',
    publicDir: isStatic ? 'public' : false,
    server: {
      // content/copy.json lives at the repo root, one level above web/.
      fs: { allow: ['..'] },
      // API_PORT lets parallel worktrees each run their own fixture server.
      proxy: { '/api': `http://127.0.0.1:${process.env.API_PORT ?? '8000'}` },
    },
    build: {
      outDir: isStatic ? 'dist-static' : 'dist',
      emptyOutDir: true,
      // The poster (PRD v2.2 U9) ships with the static demo, which carries the data it reads.
      rolldownOptions: isStatic ? { input: { main: 'index.html', poster: 'poster.html' } } : {},
    },
    test: { environment: 'node' },
  }
})
