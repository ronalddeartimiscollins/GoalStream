import { chromium } from 'playwright'

// Re-run this workflow after each production Worker release to verify real Supabase-backed Match Centre navigation.
const productionURL = 'https://goalstream.ronalddeartimiscollins.workers.dev'
const viewports = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'small phone', width: 320, height: 740 },
]
const browser = await chromium.launch({ headless: true })
const failures = []

try {
  for (const viewport of viewports) {
    const page = await browser.newPage({
      viewport: { width: viewport.width, height: viewport.height },
      isMobile: true,
      hasTouch: true,
    })
    page.on('pageerror', error => failures.push('[' + viewport.name + '] JavaScript: ' + error.message))
    page.on('console', message => {
      if (message.type() === 'error') failures.push('[' + viewport.name + '] Console: ' + message.text())
    })
    page.on('requestfailed', request => failures.push('[' + viewport.name + '] Request failed: ' + request.url() + ' — ' + (request.failure()?.errorText ?? 'unknown')))
    page.on('response', response => {
      if (response.url().includes('/sb/rest/v1/') && response.status() >= 400) {
        failures.push('[' + viewport.name + '] Supabase HTTP ' + response.status() + ': ' + response.url())
      }
    })
    try {
      const response = await page.goto(productionURL, { waitUntil: 'domcontentloaded', timeout: 45000 })
      if (!response?.ok()) throw new Error('Production returned HTTP ' + (response?.status() ?? 'no response'))
      await page.getByRole('navigation', { name: 'Main navigation' }).waitFor({ state: 'visible', timeout: 20000 })
      await page.getByText('Live Scores & Upcoming Matches').waitFor({ state: 'visible', timeout: 20000 })

      const cards = page.locator('.live-score-card-trigger')
      await cards.first().waitFor({ state: 'visible', timeout: 20000 })
      const matchLabel = await cards.first().getAttribute('aria-label')
      if (!matchLabel?.startsWith('Open match centre:')) throw new Error('Live match card has no accessible Match Centre action')

      const beforeClickOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
      if (beforeClickOverflow) failures.push('[' + viewport.name + '] horizontal overflow on production Home')

      await cards.first().click()
      await page.locator('[aria-label^="Match centre:"]').waitFor({ state: 'visible', timeout: 20000 })
      await page.getByText('GOALSTREAM MATCH CENTRE').waitFor({ state: 'visible' })
      await page.locator('.match-centre-score').waitFor({ state: 'visible' })
      await page.getByRole('tab', { name: 'Overview' }).waitFor({ state: 'visible' })

      const scoreLabel = await page.locator('.match-centre-score').getAttribute('aria-label')
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
      if (overflow) failures.push('[' + viewport.name + '] horizontal overflow in production Match Centre')

      await page.getByRole('button', { name: 'Back to matches' }).click()
      await cards.first().waitFor({ state: 'visible' })
      console.log('PASS ' + viewport.name + ': ' + viewport.width + 'x' + viewport.height + ' — real production match opened; ' + matchLabel + '; score=' + scoreLabel)
    } catch (error) {
      const emptyState = page.locator('.live-scores-empty')
      const emptyText = await emptyState.count().then(async count => count ? await emptyState.first().innerText() : 'no empty-state message')
      failures.push('[' + viewport.name + '] ' + (error instanceof Error ? error.message : String(error)) + ' | state: ' + emptyText)
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}

if (failures.length) {
  console.error('\nProduction smoke failures:')
  for (const failure of failures) console.error('- ' + failure)
  process.exitCode = 1
} else {
  console.log('\nProduction smoke test passed. All checks were read-only; no production data was changed.')
}
