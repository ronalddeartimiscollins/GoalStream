import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'

const baseURL = 'http://127.0.0.1:4173'
const viewports = [
  { name: 'small Android', width: 320, height: 740 },
  { name: 'compact Android', width: 360, height: 800 },
  { name: 'standard iPhone', width: 375, height: 812 },
  { name: 'modern phone', width: 390, height: 844 },
  { name: 'large phone', width: 430, height: 932 },
  { name: 'tablet portrait', width: 768, height: 1024 },
  { name: 'phone landscape', width: 844, height: 390 },
]

const liveKickoff = new Date(Date.now() - 45 * 60_000).toISOString()
const nextKickoff = new Date(Date.now() + 3 * 60 * 60_000).toISOString()
const matches = [
  {
    id: 'fixture-live-1', kickoff_at: liveKickoff, status: 'live',
    home_score: 2, away_score: 1, elapsed_minute: 67,
    competition_id: 'competition-premier', home_team_id: 'team-river',
    away_team_id: 'team-harbor',
  },
  {
    id: 'fixture-upcoming-2', kickoff_at: nextKickoff, status: 'scheduled',
    home_score: null, away_score: null, elapsed_minute: null,
    competition_id: 'competition-premier', home_team_id: 'team-mountain',
    away_team_id: 'team-lakeside',
  },
]
const teams = [
  { id: 'team-river', name: 'River City FC', crest_url: 'https://media.api-sports.io/football/teams/39.png', country: 'Testland', competition_ids: ['competition-premier'] },
  { id: 'team-harbor', name: 'Harbor United', crest_url: null, country: 'Testland', competition_ids: ['competition-premier'] },
  { id: 'team-mountain', name: 'Mountain Athletic', crest_url: null, country: 'Testland', competition_ids: ['competition-premier'] },
  { id: 'team-lakeside', name: 'Lakeside Rovers', crest_url: null, country: 'Testland', competition_ids: ['competition-premier'] },
]
const competitions = [
  { id: 'competition-premier', name: 'GoalStream Test Premier League', country: 'Testland', region: 'Europe', tier: 'Top division', flag: '🏆', kind: 'domestic', logo_url: null, data_status: 'api-football-directory:complete:2026' },
]
const events = [
  {
    id: 'event-goal-1', match_id: 'fixture-live-1', event_type: 'goal',
    minute: 67, added_time: null, team_id: 'team-river',
    player_name: 'Alex Striker', related_player_name: 'Sam Assist', detail: 'Normal Goal',
  },
]

const extraTeams = Array.from({ length: 300 }, (_, index) => ({
  id: 'team-extra-' + index,
  name: 'Test Club ' + index,
  crest_url: null,
  country: 'Testland',
  competition_ids: ['competition-premier'],
}))
const extraMatches = Array.from({ length: 150 }, (_, index) => ({
  id: 'fixture-extra-' + index,
  kickoff_at: new Date(Date.now() + 5 * 86400000 + index * 1000).toISOString(),
  status: 'scheduled',
  home_score: null,
  away_score: null,
  elapsed_minute: null,
  competition_id: 'competition-premier',
  home_team_id: 'team-extra-' + (index * 2),
  away_team_id: 'team-extra-' + (index * 2 + 1),
}))
teams.push(...extraTeams)
matches.push(...extraMatches)

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers': 'apikey, authorization, x-client-info, content-type, accept, prefer, range, accept-profile, content-profile',
  'access-control-max-age': '86400',
}

const browser = await chromium.launch({ headless: true })
const failures = []
let teamRequestCount = 0
let longestTeamRequest = 0

try {
  for (const viewport of viewports) {
    const page = await browser.newPage({
      viewport: { width: viewport.width, height: viewport.height },
      isMobile: viewport.width < 600,
      hasTouch: viewport.width < 600,
    })
    page.on('pageerror', error => failures.push('[' + viewport.name + '] JavaScript error: ' + error.message))

    await page.route('https://example.invalid/**', route => route.abort())
    const imageProxyRequests = []
    await page.route('**/football-image?*', async route => {
      const requestUrl = new URL(route.request().url())
      const upstreamUrl = new URL(requestUrl.searchParams.get('url') || '')
      imageProxyRequests.push(upstreamUrl.toString())
      const allowed = upstreamUrl.protocol === 'https:'
        && ['media.api-sports.io', 'assets.football-logos.cc'].includes(upstreamUrl.hostname)
      if (!allowed) {
        await route.fulfill({ status: 400, body: 'Unsupported image host' })
        return
      }
      await route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j6QAAAABJRU5ErkJggg==', 'base64')
      })
    })
    await page.route('https://site.api.espn.com/**', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ articles: [] }),
    }))
    await page.route('http://127.0.0.1:54321/**', async route => {
      const request = route.request()
      if (request.method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: corsHeaders })
        return
      }
      const pathname = new URL(request.url()).pathname
      let payload = []
      if (pathname.endsWith('/matches')) payload = matches
      else if (pathname.endsWith('/teams')) {
        const params = new URL(request.url()).searchParams
        if (params.has('competition_ids')) {
          payload = teams.filter(team => team.competition_ids?.includes('competition-premier'))
        } else {
          teamRequestCount++
          longestTeamRequest = Math.max(longestTeamRequest, request.url().length)
          const idFilter = params.get('id') ?? ''
          const requestedIds = idFilter.startsWith('in.(') ? idFilter.slice(4, -1).split(',') : []
          payload = teams.filter(team => requestedIds.includes(team.id))
        }
      }
      else if (pathname.endsWith('/competitions')) payload = competitions
      else if (pathname.endsWith('/functions/v1/match-h2h')) payload = {
        success: true,
        meetings: [
          { id: 'history-1', kickoff_at: '2026-10-12T16:00:00Z', status: 'finished', home_score: 2, away_score: 0, home_team_id: 'team-river', away_team_id: 'team-harbor', home_team_name: 'River City FC', away_team_name: 'Harbor United', competition_name: 'GoalStream Test Premier League' },
          { id: 'history-2', kickoff_at: '2026-08-02T16:00:00Z', status: 'finished', home_score: 1, away_score: 1, home_team_id: 'team-harbor', away_team_id: 'team-river', home_team_name: 'Harbor United', away_team_name: 'River City FC', competition_name: 'GoalStream Test Premier League' },
        ],
        currentFixture: { status: 'live', elapsed_minute: 67, home_score: 2, away_score: 1 },
      }
      else if (pathname.endsWith('/match_events')) {
        const url = new URL(request.url())
        payload = url.searchParams.get('match_id') === 'eq.fixture-live-1' ? events : []
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: corsHeaders,
        body: JSON.stringify(payload),
      })
    })

    try {
      let response
      for (let attempt = 0; attempt < 12; attempt++) {
        try {
          response = await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 5000 })
          if (response?.ok()) break
        } catch {
          if (attempt === 11) throw new Error('local Vite preview did not become ready')
        }
        await new Promise(resolve => setTimeout(resolve, 1000))
      }
      if (!response?.ok()) throw new Error('site returned HTTP ' + (response?.status() ?? 'no response'))
      const liveCard = page.getByRole('button', {
        name: /Open match centre: River City FC versus Harbor United/,
      })
      await liveCard.waitFor({ state: 'visible', timeout: 15000 })

      // The homepage now prioritizes live and upcoming fixtures, with focused
      // links into the corresponding Schedule filters.
      await page.getByRole('heading', { name: 'Live Now' }).waitFor()
      await page.getByRole('heading', { name: 'Upcoming Matches' }).waitFor()
      await page.getByRole('button', { name: /View All Live Matches/ }).click()
      await page.getByRole('heading', { name: 'Match schedule' }).waitFor()
      if (!(await page.locator('.match-filter-rail button.selected').textContent())?.trim().startsWith('Live')) {
        failures.push('[' + viewport.name + '] View All Live Matches did not preselect the Live filter')
      }
      await page.getByRole('button', { name: 'Home', exact: true }).click()
      await page.getByRole('heading', { name: 'Upcoming Matches' }).waitFor()
      await page.getByRole('button', { name: 'View More', exact: true }).click()
      await page.getByRole('heading', { name: 'Match schedule' }).waitFor()
      if (!(await page.locator('.match-filter-rail button.selected').textContent())?.trim().startsWith('Upcoming')) {
        failures.push('[' + viewport.name + '] View More did not preselect the Upcoming filter')
      }
      await page.getByRole('button', { name: 'Home', exact: true }).click()
      await page.getByRole('heading', { name: 'Live Now' }).waitFor()

      if (teamRequestCount < 4) failures.push('[' + viewport.name + '] expected chunked team lookups; saw ' + teamRequestCount + ' requests')
      if (longestTeamRequest > 12000) failures.push('[' + viewport.name + '] team lookup URL exceeded safe size: ' + longestTeamRequest)
      const homeOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
      if (homeOverflow) failures.push('[' + viewport.name + '] horizontal overflow on Home')
      const navigationMetrics = await page.locator('.bottom-nav button').evaluateAll(buttons => buttons.map(button => ({
        label: button.textContent?.trim() ?? '',
        width: button.getBoundingClientRect().width,
        height: button.getBoundingClientRect().height,
      })))
      if (navigationMetrics.length !== 5) failures.push('[' + viewport.name + '] expected five primary navigation items; saw ' + navigationMetrics.length)
      for (const item of navigationMetrics) {
        if (item.width < 44 || item.height < 44) failures.push('[' + viewport.name + '] navigation touch target is below 44x44px for ' + item.label + ': ' + item.width + 'x' + item.height)
      }

      await liveCard.click()
      const liveCentre = page.locator('[aria-label="Match centre: River City FC vs Harbor United"]')
      await liveCentre.waitFor({ state: 'visible', timeout: 10000 })
      await page.getByText('GOALSTREAM MATCH CENTRE').waitFor()
      const visualMetrics = await page.evaluate(() => {
        const score = document.querySelector('.match-centre-score')
        const crest = document.querySelector('.match-centre-side .live-score-crest, .match-centre-side img')
        const tab = document.querySelector('.match-centre-tabs button')
        const panel = document.querySelector('.match-centre-panel')
        return {
          scoreFont: score ? parseFloat(getComputedStyle(score).fontSize) : 0,
          crestWidth: crest ? crest.getBoundingClientRect().width : 0,
          tabHeight: tab ? tab.getBoundingClientRect().height : 0,
          panelWidth: panel ? panel.getBoundingClientRect().width : 0,
        }
      })
      if (visualMetrics.panelWidth < viewport.width * 0.72) failures.push('[' + viewport.name + '] Match Centre panel is unexpectedly narrow: ' + visualMetrics.panelWidth)
      if (viewport.width <= 640 && visualMetrics.scoreFont < 40) failures.push('[' + viewport.name + '] mobile score is too small: ' + visualMetrics.scoreFont + 'px')
      if (viewport.width <= 640 && visualMetrics.crestWidth < 50) failures.push('[' + viewport.name + '] mobile team crest is too small: ' + visualMetrics.crestWidth + 'px')
      if (visualMetrics.tabHeight < 44) failures.push('[' + viewport.name + '] Match Centre tab touch target is too short: ' + visualMetrics.tabHeight + 'px')
      await page.waitForFunction(() => document.querySelectorAll('.match-centre-side .live-score-crest').length >= 2, null, { timeout: 5000 })
      if (await page.locator('.match-centre-side .live-score-crest').count() < 2) failures.push('[' + viewport.name + '] Team crest fallback initials did not render for failed/missing images')
      await page.getByText('Alex Striker').waitFor()
      const score = await page.locator('.match-centre-score').getAttribute('aria-label')
      if (!score?.includes('2 to 1')) failures.push('[' + viewport.name + '] live Match Centre showed wrong score: ' + score)

      const centreOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
      if (centreOverflow) failures.push('[' + viewport.name + '] horizontal overflow in live Match Centre')

      await page.getByRole('tab', { name: 'Stats' }).click()
      await page.getByText('Event summary').waitFor()
      await page.getByText('Goals', { exact: true }).waitFor()
      if (await page.locator('.match-centre-stat-card').count() !== 4) failures.push('[' + viewport.name + '] verified event summary did not render all four metric cards')
      await page.getByRole('tab', { name: 'H2H' }).click()
      await page.getByText('Previous meetings').waitFor()
      await page.getByText('River City FC', { exact: false }).filter({ hasText: '2 : 0' }).waitFor()
      if (await page.locator('.match-centre-history ol li').count() !== 2) failures.push('[' + viewport.name + '] H2H provider results did not render two verified historical meetings')
      await page.getByRole('tab', { name: 'Line Up' }).click()
      await page.getByText('Lineups are not available yet').waitFor()

      await page.getByRole('button', { name: 'Back to matches' }).click()
      const upcomingCard = page.getByRole('button', {
        name: /Open match centre: Mountain Athletic versus Lakeside Rovers/,
      })
      await upcomingCard.waitFor({ state: 'visible' })
      await upcomingCard.click()
      await page.locator('[aria-label="Match centre: Mountain Athletic vs Lakeside Rovers"]').waitFor()
      const upcomingScore = await page.locator('.match-centre-score').getAttribute('aria-label')
      if (upcomingScore !== 'Score not available') {
        failures.push('[' + viewport.name + '] switching matches retained stale score: ' + upcomingScore)
      }
      const overviewSelected = await page.getByRole('tab', { name: 'Overview' }).getAttribute('aria-selected')
      if (overviewSelected !== 'true') failures.push('[' + viewport.name + '] Match Centre did not reset to Overview')
      await page.getByText('No match events recorded').waitFor()
      await page.locator('.match-centre-timeline-section').waitFor({ state: 'visible' })
      const redundantInfoCards = await page.locator('.match-centre-overview .match-centre-info-grid').count()
      if (redundantInfoCards !== 0) failures.push('[' + viewport.name + '] Overview still shows redundant match metadata cards')

      const finalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
      if (finalOverflow) failures.push('[' + viewport.name + '] horizontal overflow after switching matches')

      await page.getByRole('button', { name: 'Leagues' }).click()
      await page.getByRole('heading', { name: 'Leagues around the world' }).waitFor()
      const leagueCard = page.getByRole('button', { name: /GoalStream Test Premier League/ })
      await leagueCard.waitFor({ state: 'visible' })
      await leagueCard.click()
      await page.getByRole('heading', { name: 'GoalStream Test Premier League' }).waitFor()
      await page.getByText('River City FC').waitFor()
      const crest = page.locator('.team-crest img')
      if (!(await crest.getAttribute('src'))?.includes('/football-image?url=')) {
        failures.push('[' + viewport.name + '] team badge did not use the same-origin image proxy')
      }
      if (!imageProxyRequests.some(url => url.includes('media.api-sports.io/football/teams/39.png')) || !imageProxyRequests.some(url => url.includes('media.api-sports.io/football/leagues/39.png'))) {
        failures.push('[' + viewport.name + '] team and league image proxy requests were not both observed')
      }
      const leagueOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
      if (leagueOverflow) failures.push('[' + viewport.name + '] horizontal overflow in Leagues directory')

      await page.getByRole('button', { name: 'GoalStream home' }).click()
      await page.getByRole('button', { name: /Latest football news/ }).click()
      await page.locator('h1').filter({ hasText: 'Football news' }).first().waitFor({ timeout: 10000 })
      const newsOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
      if (newsOverflow) failures.push('[' + viewport.name + '] horizontal overflow on News')

      const navigationChecks = [
        { label: 'Watch', heading: 'Watch football' },
        { label: 'Schedule', heading: 'Match schedule' },
        { label: 'Profile', heading: 'Settings' },
        { label: 'Home', heading: 'Football, live.' },
      ]
      for (const item of navigationChecks) {
        await page.getByRole('button', { name: item.label, exact: true }).click()
        await page.locator('h1').filter({ hasText: item.heading }).first().waitFor({ timeout: 10000 })
        const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
        if (pageOverflow) failures.push('[' + viewport.name + '] horizontal overflow on ' + item.label)
      }
      console.log('PASS ' + viewport.name + ': ' + viewport.width + 'x' + viewport.height + ' — primary navigation, touch targets, Match Centre and Leagues')
    } catch (error) {
      failures.push('[' + viewport.name + '] ' + (error instanceof Error ? error.message : String(error)))
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}


const serviceWorker = await readFile(new URL('../dist/sw.js', import.meta.url), 'utf8')
if (/VideoPlayer-/.test(serviceWorker)) {
  failures.push('PWA precache includes the lazy HLS VideoPlayer chunk')
} else {
  console.log('PASS PWA precache: lazy HLS player is deferred until an authorised stream is selected')
}

if (failures.length) {
  console.error('\nMatch Centre QA failures:')
  for (const failure of failures) console.error('- ' + failure)
  process.exitCode = 1
} else {
  console.log('\nAll Match Centre click-through checks passed across ' + viewports.length + ' viewport sizes.')
}
