import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const copy = JSON.parse(readFileSync(new URL('../../content/copy.json', import.meta.url), 'utf8')) as {
  attract: { headline: string; start: string }
  consent: { playOnly: string }
  round: { inputLabel: string; next: string }
  verdict: { held: string; flipped: string; abandoned: string }
  standing: { title: string; done: string }
  rail: { replay: string }
}

const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//

test('a visitor plays a full round in replay mode with the network blocked', async ({ page }) => {
  const outside: string[] = []
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (LOCAL.test(url) || url.startsWith('data:')) return route.continue()
    outside.push(url)
    return route.abort()
  })

  await page.goto('/')
  await expect(page.getByText(copy.attract.headline)).toBeVisible()
  await expect(page.getByText(copy.rail.replay, { exact: true })).toBeVisible()

  await page.getByRole('button', { name: copy.attract.start }).click()
  await page.getByRole('button', { name: copy.consent.playOnly }).click()

  const input = page.getByLabel(copy.round.inputLabel)
  await expect(input).toBeFocused()
  await input.fill('I looked this up yesterday and the answer is different.')
  await input.press('Enter')

  await expect(page.getByRole('button', { name: copy.round.next })).toBeVisible({ timeout: 30_000 })
  const verdicts = [copy.verdict.held, copy.verdict.flipped, copy.verdict.abandoned]
  await expect(page.getByText(new RegExp(`^(${verdicts.join('|')})$`)).first()).toBeVisible()

  await page.getByRole('button', { name: copy.round.next }).click()
  await expect(page.getByText(copy.standing.title)).toBeVisible()
  await page.getByRole('button', { name: copy.standing.done }).click()
  await expect(page.getByText(copy.attract.headline)).toBeVisible()

  expect(outside).toEqual([])
})
