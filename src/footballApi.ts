import type { Match } from './data'

/**
 * Optional adapter for a trusted server-side football API proxy.
 * Do not put a private provider key in VITE_* variables: those are bundled
 * into browser code. Point VITE_FOOTBALL_API_BASE_URL at your own serverless
 * proxy (for example /api/fixtures) instead.
 */
const API_BASE = import.meta.env.VITE_FOOTBALL_API_BASE_URL

export type FixturesResponse = { matches: Match[] }

export async function fetchFixtures(signal?: AbortSignal): Promise<Match[] | null> {
  if (!API_BASE) return null
  const response = await fetch(API_BASE, {
    headers: { Accept: 'application/json' },
    signal
  })
  if (!response.ok) throw new Error(`Football data request failed (${response.status})`)
  const payload = await response.json() as FixturesResponse
  if (!payload || !Array.isArray(payload.matches)) {
    throw new Error('Football data response must contain a matches array')
  }
  return payload.matches
}

export const hasFootballApi = Boolean(API_BASE)
