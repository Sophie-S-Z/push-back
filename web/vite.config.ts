import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // content/copy.json lives at the repo root, one level above web/.
    fs: { allow: ['..'] },
    // API_PORT lets parallel worktrees each run their own fixture server.
    proxy: { '/api': `http://127.0.0.1:${process.env.API_PORT ?? '8000'}` },
  },
  build: { outDir: 'dist', emptyOutDir: true },
  test: { environment: 'node' },
})
