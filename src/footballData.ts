import { competitions, type Competition, type FootballRegion } from './data/competitions'
import { readAdminData } from './adminStore'

export type CompetitionQuery = {
  search?: string
  region?: 'All' | FootballRegion
}

const COUNTRY_REGION: Record<string, FootballRegion> = {
  'laos': 'Asia', 'hong-kong': 'Asia', 'hong kong': 'Asia',
  'philippines': 'Asia', 'south-korea': 'Asia', 'south korea': 'Asia',
  'south-africa': 'Africa', 'south africa': 'Africa'
}

function competitionRegion(item: Competition): FootballRegion {
  const storedRegion = String(item.region ?? '').trim()
  if (storedRegion && storedRegion !== 'Continental') return storedRegion as FootballRegion
  if (item.kind === 'continental') return 'Continental'
  const country = String(item.country ?? '').trim().toLocaleLowerCase()
  return COUNTRY_REGION[country] ?? (storedRegion === 'Continental' ? 'Asia' : 'Europe')
}

/** Local-first catalogue access; normalize regions and prefer shared database records. */
export function listCompetitions(query: CompetitionQuery = {}): Competition[] {
  const search = (query.search ?? '').trim().toLocaleLowerCase()
  const records = new Map<string, Competition>()
  for (const item of competitions) records.set(item.id, item)
  for (const item of readAdminData().competitions) records.set(item.id, item)

  return [...records.values()].filter(item => {
    const region = query.region ?? 'All'
    const actualRegion = competitionRegion(item)
    const regionMatches = region === 'All'
      || (region === 'Continental' ? item.kind === 'continental' : actualRegion === region)
    const searchMatches = !search || [item.name, item.country, item.region, item.tier]
      .some(value => String(value ?? '').toLocaleLowerCase().includes(search))
    return regionMatches && searchMatches
  })
}

export function getCompetitionById(id: string): Competition | undefined {
  return competitions.find(item => item.id === id)
}

export function listCompetitionRegions(): Array<'All' | FootballRegion> {
  return ['All', 'Europe', 'Asia', 'Africa', 'North America', 'South America', 'Oceania', 'Continental']
}

// These contracts define the next data entities. Empty data is intentional until
// verified records or a legitimate provider is connected; never fabricate fixtures.
export type FootballTeam = {
  id: string
  name: string
  country: string
  competitionIds: string[]
  crestUrl?: string
}

export type FootballMatch = {
  id: string
  competitionId: string
  homeTeamId: string
  awayTeamId: string
  kickoffAt: string
  status: 'scheduled' | 'live' | 'finished' | 'postponed' | 'cancelled'
  homeScore?: number
  awayScore?: number
  providerMatchId?: string
}

export type LeagueStanding = {
  competitionId: string
  teamId: string
  played: number
  won: number
  drawn: number
  lost: number
  goalsFor: number
  goalsAgainst: number
  points: number
  position: number
}

export interface FootballDataProvider {
  listCompetitions(): Promise<Competition[]>
  listTeams(competitionId: string): Promise<FootballTeam[]>
  listMatches(options?: { competitionId?: string; from?: string; to?: string }): Promise<FootballMatch[]>
  listStandings(competitionId: string): Promise<LeagueStanding[]>
}

/** No live data provider is configured yet. These empty arrays are deliberate. */
export const initialFootballData = {
  teams: [] as FootballTeam[],
  matches: [] as FootballMatch[],
  standings: [] as LeagueStanding[]
}


import { teams } from './data/teams'

export type TeamQuery = {
  search?: string
  competitionId?: string
}

/** Search the verified local team catalogue. */
export function listTeams(query: TeamQuery = {}): FootballTeam[] {
  const search = (query.search ?? '').trim().toLocaleLowerCase()
  return [...teams, ...readAdminData().teams].filter(team => {
    const competitionMatches = !query.competitionId || team.competitionIds.includes(query.competitionId)
    const searchMatches = !search || [team.name, team.country].some(value => value.toLocaleLowerCase().includes(search))
    return competitionMatches && searchMatches
  })
}

export function getTeamById(id: string): FootballTeam | undefined {
  return [...teams, ...readAdminData().teams].find(team => team.id === id)
}

export function listMatches(): FootballMatch[] { return readAdminData().matches }

export function getTeamsCount(competitionId?: string): number {
  return listTeams({ competitionId }).length
}
