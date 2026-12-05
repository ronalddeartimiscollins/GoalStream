import type { Competition } from './data/competitions'
import type { FootballTeam, FootballMatch } from './footballData'
import { supabase } from './supabase'

export type AdminData = { competitions: Competition[]; teams: FootballTeam[]; matches: FootballMatch[] }
const KEY = 'goalstream-admin-data-v1'
const emptyData = (): AdminData => ({ competitions: [], teams: [], matches: [] })

export function readAdminData(): AdminData {
  if (typeof window === 'undefined') return emptyData()
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) || '{}') as Partial<AdminData>
    return {
      competitions: Array.isArray(value.competitions) ? value.competitions : [],
      teams: Array.isArray(value.teams) ? value.teams : [],
      matches: Array.isArray(value.matches) ? value.matches : []
    }
  } catch { return emptyData() }
}

function cacheAdminData(value: AdminData): void {
  if (typeof window === 'undefined') return
  // This cache is only an optional UI convenience; Supabase remains the source of truth.
  // Storage can be unavailable or full (for example, private browsing or quota limits),
  // so a cache failure must never turn a successful database operation into an error.
  try {
    window.localStorage.setItem(KEY, JSON.stringify(value))
    window.dispatchEvent(new Event('goalstream-admin-data-updated'))
  } catch {
    // Ignore optional cache failures. The next read can fetch fresh data from Supabase.
  }
}

export async function loadAdminData(): Promise<AdminData> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const [competitionsResult, teamsResult, matchesResult] = await Promise.all([
    supabase.from('competitions').select('*').order('name'),
    supabase.from('teams').select('*').order('name'),
    supabase.from('matches').select('*').order('kickoff_at')
  ])
  if (competitionsResult.error) throw competitionsResult.error
  if (teamsResult.error) throw teamsResult.error
  if (matchesResult.error) throw matchesResult.error

  const value: AdminData = {
    competitions: (competitionsResult.data ?? []).map(row => ({
      id: row.id, name: row.name, country: row.country ?? '', region: row.region,
      tier: row.tier, flag: row.flag, kind: row.kind, dataStatus: 'seed' as const
    })),
    teams: (teamsResult.data ?? []).map(row => ({
      id: row.id, name: row.name, country: row.country ?? '',
      competitionIds: row.competition_ids ?? [], ...(row.crest_url ? { crestUrl: row.crest_url } : {})
    })),
    matches: (matchesResult.data ?? []).map(row => ({
      id: row.id, competitionId: row.competition_id, homeTeamId: row.home_team_id,
      awayTeamId: row.away_team_id, kickoffAt: row.kickoff_at, status: row.status,
      ...(row.provider_match_id ? { providerMatchId: String(row.provider_match_id) } : {})
    }))
  }
  cacheAdminData(value)
  return value
}

export async function writeAdminData(value: AdminData, previous: AdminData): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.')

  const competitions = value.competitions.map(item => ({
    id: item.id, name: item.name, slug: item.id, country: item.country,
    region: item.region, tier: item.tier, flag: item.flag, kind: item.kind,
    data_status: item.dataStatus, is_active: true
  }))
  const teams = value.teams.map(item => ({
    id: item.id, name: item.name, slug: item.id, country: item.country,
    competition_ids: item.competitionIds, crest_url: item.crestUrl ?? null, is_active: true
  }))
  const matches = value.matches.map(item => ({
    id: item.id, competition_id: item.competitionId, home_team_id: item.homeTeamId,
    away_team_id: item.awayTeamId, kickoff_at: item.kickoffAt, status: item.status
  }))

  const results = await Promise.all([
    competitions.length ? supabase.from('competitions').upsert(competitions) : Promise.resolve({ error: null }),
    teams.length ? supabase.from('teams').upsert(teams) : Promise.resolve({ error: null }),
    matches.length ? supabase.from('matches').upsert(matches) : Promise.resolve({ error: null })
  ])
  const failed = results.find(result => result.error)
  if (failed?.error) throw failed.error

  const deleteRemoved = async (table: 'competitions' | 'teams' | 'matches', before: { id: string }[], after: { id: string }[]) => {
    const keep = new Set(after.map(item => item.id))
    for (const item of before) {
      if (!keep.has(item.id)) {
        const { error } = await supabase!.from(table).delete().eq('id', item.id)
        if (error) throw error
      }
    }
  }
  await deleteRemoved('competitions', previous.competitions, value.competitions)
  await deleteRemoved('teams', previous.teams, value.teams)
  await deleteRemoved('matches', previous.matches, value.matches)
  cacheAdminData(value)
}

export function makeId(prefix: string): string {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
}
