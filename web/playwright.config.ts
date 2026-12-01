import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

const PORT = 8010

// The built app is served by the real Python server. The live model id does not exist, so the
// server starts in replay mode (FR-07) and needs no model files or network.
export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  timeout: 60_000,
  // The server plays one round at a time (NFR-06), so tests share it one after another.
  workers: 1,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel: process.platform === 'win32' ? 'msedge' : 'chrome',
    viewport: { width: 1366, height: 768 },
  },
  projects: [
    { name: 'motion' },
    { name: 'reduced-motion', use: { reducedMotion: 'reduce' } },
  ],
  webServer: {
    command: `uv run python -m pushback serve --port ${PORT}`,
    cwd: '..',
    url: `http://127.0.0.1:${PORT}/api/health`,
    timeout: 120_000,
    env: {
      LIVE_MODEL: 'e2e/no-such-model',
      PUSHBACK_DB: join(tmpdir(), `pushback-e2e-${String(Date.now())}.sqlite3`),
    },
  },
})
