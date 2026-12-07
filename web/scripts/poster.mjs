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

// Landscape is laid out on 2200 x 1650 CSS px, portrait on 1800 x 2400; both are 3:4 and print at
// 96 px per inch after the zoom, so 18 px text prints at about 22 pt.
const [width, height] = inches
const portrait = height > width
const canvas = portrait ? { width: 1800, height: 2400 } : { width: 2200, height: 1650 }
const zoom = (width * 96) / canvas.width

const browser = await chromium.launch({ channel: 'msedge' })
// Motion off, so the feature arrows are drawn in full when the page is captured.
const page = await browser.newPage({ viewport: canvas, reducedMotion: 'reduce' })
await page.goto(portrait ? `${url}?portrait` : url)
await page.waitForSelector('main[data-ready]')
await page.evaluate(() => document.fonts.ready)
// Real text has variable length; refuse to print a poster whose content runs past the bottom margin.
const overflow = await page.evaluate(() => {
  const main = document.querySelector('main')
  const bottom = Math.max(...[...main.querySelectorAll('*')].map((e) => e.getBoundingClientRect().bottom))
  return Math.ceil(bottom - (main.getBoundingClientRect().bottom - parseFloat(getComputedStyle(main).paddingBottom)))
})
if (overflow > 0) {
  console.error(`poster ${size}: the content runs ${overflow}px past the bottom margin; shorten the text or the example round`)
  await browser.close()
  process.exit(1)
}
if (png) await page.screenshot({ path: png })
await page.addStyleTag({ content: `html { zoom: ${zoom}; }` })
await page.pdf({ path: pdf, width: `${width}in`, height: `${height}in`, printBackground: true, pageRanges: '1' })
await browser.close()
console.log(`poster ${size} -> ${pdf}${png ? ` and ${png}` : ''}`)
