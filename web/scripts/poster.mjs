// Print the results poster (PRD v2.2 U9) to PDF, and a PNG proof at canvas size.
// Usage: node scripts/poster.mjs <poster page URL> <40x30 | 30x40> <out.pdf> [out.png]
// Serve the page first: `npm run build:static && npx vite preview --mode static`, then
// http://localhost:4173/push-back-demo/poster.html reads the exported demo data.
import { chromium } from '@playwright/test'

const [url, size, pdf, png] = process.argv.slice(2)
const inches = { '40x30': [40, 30], '30x40': [30, 40] }[size]
if (!url || !inches || !pdf) {
  console.error('Usage: node scripts/poster.mjs <url> <40x30 | 30x40> <out.pdf> [out.png]')
  process.exit(1)
}

// Landscape is laid out on 2640 x 1980 CSS px, portrait on 2040 x 2720; both are 3:4 and print at
// 96 px per inch after the zoom, so 22 px body text prints at 23 to 24 pt.
const [width, height] = inches
const portrait = height > width
const canvas = portrait ? { width: 2040, height: 2720 } : { width: 2640, height: 1980 }
const zoom = (width * 96) / canvas.width

const browser = await chromium.launch({ channel: 'msedge' })
// Motion off, so the feature arrows are drawn in full when the page is captured.
const page = await browser.newPage({ viewport: canvas, reducedMotion: 'reduce' })
await page.goto(portrait ? `${url}?portrait` : url)
await page.waitForSelector('main[data-ready]')
await page.evaluate(() => document.fonts.ready)
// Real text has variable length; refuse to print a poster whose content runs out of a framed column
// or past the bottom margin.
const overflow = await page.evaluate(() => {
  const main = document.querySelector('main')
  const inner = (box) => box.getBoundingClientRect().bottom - parseFloat(getComputedStyle(box).paddingBottom)
  const bottom = (els) => Math.max(...[...els].map((e) => e.getBoundingClientRect().bottom))
  const frames = [...main.querySelectorAll('.frame')]
  return Math.ceil(Math.max(bottom(main.children) - inner(main), bottom(frames) - inner(main), ...frames.map((f) => bottom(f.children) - inner(f))))
})
if (overflow > 0) {
  console.error(`poster ${size}: the content runs ${overflow}px out of a column; shorten the text or a figure`)
  await browser.close()
  process.exit(1)
}
if (png) await page.screenshot({ path: png })
await page.addStyleTag({ content: `html { zoom: ${zoom}; }` })
await page.pdf({ path: pdf, width: `${width}in`, height: `${height}in`, printBackground: true, pageRanges: '1' })
await browser.close()
console.log(`poster ${size} -> ${pdf}${png ? ` and ${png}` : ''}`)
