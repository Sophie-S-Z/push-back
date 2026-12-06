// Print the results poster (PRD v2.2 U9) to PDF, and a PNG proof at canvas size.
// Usage: node scripts/poster.mjs <poster page URL> <out.pdf> [out.png]
// Serve the page first: `npm run build:static && npx vite preview --mode static`, then
// http://localhost:4173/push-back-demo/poster.html reads the exported demo data.
import { chromium } from '@playwright/test'

const [url, pdf, png] = process.argv.slice(2)
if (!url || !pdf) {
  console.error('Usage: node scripts/poster.mjs <url> <out.pdf> [out.png]')
  process.exit(1)
}

// The poster is laid out on 2000 x 1500 CSS px and printed at 48 x 36 in (96 px per inch).
const CANVAS = { width: 2000, height: 1500 }
const ZOOM = (48 * 96) / CANVAS.width

const browser = await chromium.launch({ channel: 'msedge' })
const page = await browser.newPage({ viewport: CANVAS })
await page.goto(url)
await page.waitForSelector('main[data-ready]')
await page.evaluate(() => document.fonts.ready)
if (png) await page.screenshot({ path: png })
await page.addStyleTag({ content: `html { zoom: ${ZOOM}; }` })
await page.pdf({ path: pdf, width: '48in', height: '36in', printBackground: true, pageRanges: '1' })
await browser.close()
console.log(`poster -> ${pdf}${png ? ` and ${png}` : ''}`)
