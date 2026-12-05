import { chromium } from 'playwright'

const baseURL = process.env.GOALSTREAM_URL || 'https://goalstream-myanmar-test.onrender.com'
const viewports = [
  { name: 'small Android', width: 320, height: 740 },
  { name: 'Android compact', width: 360, height: 800 },
  { name: 'iPhone standard', width: 375, height: 812 },
  { name: 'modern phone', width: 390, height: 844 },
  { name: 'large phone', width: 430, height: 932 },
  { name: 'tablet portrait', width: 768, height: 1024 },
  { name: 'phone landscape', width: 844, height: 390 },
]

const browser = await chromium.launch({ headless: true })
const failures = []

try {
  for (const viewport of viewports) {
    const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height }, isMobile: viewport.width < 600, hasTouch: viewport.width < 600 })
    page.on('pageerror', error => failures.push(`[${viewport.name}] JavaScript error: ${error.message}`))

    try {
      const response = await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 60000 })
      if (!response?.ok()) throw new Error(`site returned HTTP ${response?.status() ?? 'no response'}`)
      await page.locator('.app-shell').waitFor({ state: 'visible', timeout: 15000 })
      await page.waitForTimeout(700)

      const initial = await page.evaluate(() => ({
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        navVisible: !!document.querySelector('.bottom-nav') && getComputedStyle(document.querySelector('.bottom-nav')).display !== 'none',
        mainVisible: !!document.querySelector('main.main-content'),
      }))
      if (initial.document > viewport.width || initial.body > viewport.width) {
        failures.push(`[${viewport.name}] horizontal overflow on Home: viewport=${viewport.width}, document=${initial.document}, body=${initial.body}`)
      }
      if (!initial.navVisible || !initial.mainVisible) failures.push(`[${viewport.name}] main navigation or content is not visible`)

      const nav = page.locator('nav[aria-label="Main navigation"] button')
      const count = await nav.count()
      if (count !== 5) failures.push(`[${viewport.name}] expected 5 navigation items, found ${count}`)

      for (let i = 0; i < Math.min(count, 5); i++) {
        await nav.nth(i).click()
        await page.waitForTimeout(250)
        const state = await page.evaluate(() => ({
          document: document.documentElement.scrollWidth,
          body: document.body.scrollWidth,
          heading: document.querySelector('main h1')?.textContent?.trim() || '',
        }))
        if (state.document > viewport.width || state.body > viewport.width) {
          failures.push(`[${viewport.name}] horizontal overflow after navigation item ${i + 1}: viewport=${viewport.width}, document=${state.document}, body=${state.body}`)
        }
        if (!state.heading) failures.push(`[${viewport.name}] navigation item ${i + 1} did not render a page heading`)
      }

      const navBox = await page.locator('.bottom-nav').boundingBox()
      if (!navBox || navBox.width < viewport.width - 2) failures.push(`[${viewport.name}] bottom navigation does not span the viewport`)

      console.log(`PASS ${viewport.name}: ${viewport.width}x${viewport.height}`)
    } catch (error) {
      failures.push(`[${viewport.name}] ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}

if (failures.length) {
  console.error('\nMobile QA failures:')
  for (const failure of failures) console.error(`- ${failure}`)
  process.exitCode = 1
} else {
  console.log(`\nAll mobile layout smoke checks passed for ${viewports.length} viewport sizes.`)
}
