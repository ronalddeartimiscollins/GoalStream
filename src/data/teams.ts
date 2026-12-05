import type { FootballTeam } from '../footballData'

// Verified fallback record so Inter Miami remains visible even if the public team query fails.
export const teams: FootballTeam[] = [
  {
    id: 'team-mls-inter-miami-cf',
    name: 'Inter Miami CF',
    country: 'United States',
    competitionIds: ['comp-027']
  }
]
