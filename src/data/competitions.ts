export type FootballRegion = 'Europe' | 'Asia' | 'Africa' | 'North America' | 'South America' | 'Oceania' | 'Continental'
export type CompetitionKind = 'domestic' | 'continental' | 'international'

export type Competition = {
  id: string
  name: string
  country: string
  region: FootballRegion
  tier: string
  flag: string
  kind: CompetitionKind
  /** Competition catalogue data does not imply broadcast rights. */
  dataStatus: 'seed'
}

// Free, local starter catalogue. Expand with verified competition metadata.
// Myanmar competitions are included using the 2026-27 season club lists.
export const competitions: Competition[] = [
  {
    "id": "comp-001",
    "name": "Premier League",
    "country": "England",
    "region": "Europe",
    "tier": "Top division",
    "flag": "🏴",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-002",
    "name": "EFL Championship",
    "country": "England",
    "region": "Europe",
    "tier": "Second division",
    "flag": "🏴",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-003",
    "name": "La Liga",
    "country": "Spain",
    "region": "Europe",
    "tier": "Top division",
    "flag": "🇪🇸",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-004",
    "name": "Segunda División",
    "country": "Spain",
    "region": "Europe",
    "tier": "Second division",
    "flag": "🇪🇸",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-005",
    "name": "Serie A",
    "country": "Italy",
    "region": "Europe",
    "tier": "Top division",
    "flag": "🇮🇹",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-006",
    "name": "Serie B",
    "country": "Italy",
    "region": "Europe",
    "tier": "Second division",
    "flag": "🇮🇹",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-007",
    "name": "Bundesliga",
    "country": "Germany",
    "region": "Europe",
    "tier": "Top division",
    "flag": "🇩🇪",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-008",
    "name": "2. Bundesliga",
    "country": "Germany",
    "region": "Europe",
    "tier": "Second division",
    "flag": "🇩🇪",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-009",
    "name": "Ligue 1",
    "country": "France",
    "region": "Europe",
    "tier": "Top division",
    "flag": "🇫🇷",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-010",
    "name": "Ligue 2",
    "country": "France",
    "region": "Europe",
    "tier": "Second division",
    "flag": "🇫🇷",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-011",
    "name": "Eredivisie",
    "country": "Netherlands",
    "region": "Europe",
    "tier": "Top division",
    "flag": "🇳🇱",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-012",
    "name": "Primeira Liga",
    "country": "Portugal",
    "region": "Europe",
    "tier": "Top division",
    "flag": "🇵🇹",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-013",
    "name": "Belgian Pro League",
    "country": "Belgium",
    "region": "Europe",
    "tier": "Top division",
    "flag": "🇧🇪",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-014",
    "name": "Scottish Premiership",
    "country": "Scotland",
    "region": "Europe",
    "tier": "Top division",
    "flag": "🏴",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-015",
    "name": "Süper Lig",
    "country": "Türkiye",
    "region": "Europe",
    "tier": "Top division",
    "flag": "🇹🇷",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-016",
    "name": "Russian Premier League",
    "country": "Russia",
    "region": "Europe",
    "tier": "Top division",
    "flag": "🇷🇺",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-017",
    "name": "Austrian Bundesliga",
    "country": "Austria",
    "region": "Europe",
    "tier": "Top division",
    "flag": "🇦🇹",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-018",
    "name": "Swiss Super League",
    "country": "Switzerland",
    "region": "Europe",
    "tier": "Top division",
    "flag": "🇨🇭",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-019",
    "name": "J1 League",
    "country": "Japan",
    "region": "Asia",
    "tier": "Top division",
    "flag": "🇯🇵",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-020",
    "name": "K League 1",
    "country": "South Korea",
    "region": "Asia",
    "tier": "Top division",
    "flag": "🇰🇷",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-021",
    "name": "Chinese Super League",
    "country": "China",
    "region": "Asia",
    "tier": "Top division",
    "flag": "🇨🇳",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-022",
    "name": "Saudi Pro League",
    "country": "Saudi Arabia",
    "region": "Asia",
    "tier": "Top division",
    "flag": "🇸🇦",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-023",
    "name": "Qatar Stars League",
    "country": "Qatar",
    "region": "Asia",
    "tier": "Top division",
    "flag": "🇶🇦",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-024",
    "name": "UAE Pro League",
    "country": "United Arab Emirates",
    "region": "Asia",
    "tier": "Top division",
    "flag": "🇦🇪",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-025",
    "name": "A-League Men",
    "country": "Australia",
    "region": "Oceania",
    "tier": "Top division",
    "flag": "🇦🇺",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-026",
    "name": "Liga MX",
    "country": "Mexico",
    "region": "North America",
    "tier": "Top division",
    "flag": "🇲🇽",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-027",
    "name": "Major League Soccer",
    "country": "United States / Canada",
    "region": "North America",
    "tier": "Top division",
    "flag": "🇺🇸",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-028",
    "name": "USL Championship",
    "country": "United States",
    "region": "North America",
    "tier": "Second division",
    "flag": "🇺🇸",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-029",
    "name": "Canadian Premier League",
    "country": "Canada",
    "region": "North America",
    "tier": "Top division",
    "flag": "🇨🇦",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-030",
    "name": "Brasileirão Série A",
    "country": "Brazil",
    "region": "South America",
    "tier": "Top division",
    "flag": "🇧🇷",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-031",
    "name": "Brasileirão Série B",
    "country": "Brazil",
    "region": "South America",
    "tier": "Second division",
    "flag": "🇧🇷",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-032",
    "name": "Primera División",
    "country": "Argentina",
    "region": "South America",
    "tier": "Top division",
    "flag": "🇦🇷",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-033",
    "name": "Primera A",
    "country": "Colombia",
    "region": "South America",
    "tier": "Top division",
    "flag": "🇨🇴",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-034",
    "name": "Primera División",
    "country": "Chile",
    "region": "South America",
    "tier": "Top division",
    "flag": "🇨🇱",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-035",
    "name": "Liga 1",
    "country": "Peru",
    "region": "South America",
    "tier": "Top division",
    "flag": "🇵🇪",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-036",
    "name": "South African Premiership",
    "country": "South Africa",
    "region": "Africa",
    "tier": "Top division",
    "flag": "🇿🇦",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-037",
    "name": "Egyptian Premier League",
    "country": "Egypt",
    "region": "Africa",
    "tier": "Top division",
    "flag": "🇪🇬",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-038",
    "name": "Botola Pro",
    "country": "Morocco",
    "region": "Africa",
    "tier": "Top division",
    "flag": "🇲🇦",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-039",
    "name": "Tunisian Ligue 1",
    "country": "Tunisia",
    "region": "Africa",
    "tier": "Top division",
    "flag": "🇹🇳",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-040",
    "name": "Algerian Ligue 1",
    "country": "Algeria",
    "region": "Africa",
    "tier": "Top division",
    "flag": "🇩🇿",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-041",
    "name": "Ghana Premier League",
    "country": "Ghana",
    "region": "Africa",
    "tier": "Top division",
    "flag": "🇬🇭",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-042",
    "name": "Nigeria Premier Football League",
    "country": "Nigeria",
    "region": "Africa",
    "tier": "Top division",
    "flag": "🇳🇬",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-043",
    "name": "UEFA Champions League",
    "country": "Europe",
    "region": "Continental",
    "tier": "Continental",
    "flag": "⭐",
    "kind": "continental",
    "dataStatus": "seed"
  },
  {
    "id": "comp-044",
    "name": "UEFA Europa League",
    "country": "Europe",
    "region": "Continental",
    "tier": "Continental",
    "flag": "⭐",
    "kind": "continental",
    "dataStatus": "seed"
  },
  {
    "id": "comp-045",
    "name": "UEFA Conference League",
    "country": "Europe",
    "region": "Continental",
    "tier": "Continental",
    "flag": "⭐",
    "kind": "continental",
    "dataStatus": "seed"
  },
  {
    "id": "comp-046",
    "name": "AFC Champions League Elite",
    "country": "Asia",
    "region": "Continental",
    "tier": "Continental",
    "flag": "🌏",
    "kind": "continental",
    "dataStatus": "seed"
  },
  {
    "id": "comp-047",
    "name": "CAF Champions League",
    "country": "Africa",
    "region": "Continental",
    "tier": "Continental",
    "flag": "🌍",
    "kind": "continental",
    "dataStatus": "seed"
  },
  {
    "id": "comp-048",
    "name": "CONCACAF Champions Cup",
    "country": "North America",
    "region": "Continental",
    "tier": "Continental",
    "flag": "🌎",
    "kind": "continental",
    "dataStatus": "seed"
  },
  {
    "id": "comp-049",
    "name": "Copa Libertadores",
    "country": "South America",
    "region": "Continental",
    "tier": "Continental",
    "flag": "🏆",
    "kind": "continental",
    "dataStatus": "seed"
  },
  {
    "id": "comp-050",
    "name": "Copa Sudamericana",
    "country": "South America",
    "region": "Continental",
    "tier": "Continental",
    "flag": "🏆",
    "kind": "continental",
    "dataStatus": "seed"
  },
  {
    "id": "comp-051",
    "name": "OFC Champions League",
    "country": "Oceania",
    "region": "Continental",
    "tier": "Continental",
    "flag": "🌊",
    "kind": "continental",
    "dataStatus": "seed"
  }
  ,{
    "id": "comp-052",
    "name": "Myanmar National League",
    "country": "Myanmar",
    "region": "Asia",
    "tier": "Top division",
    "flag": "🇲🇲",
    "kind": "domestic",
    "dataStatus": "seed"
  },
  {
    "id": "comp-053",
    "name": "Myanmar M League II",
    "country": "Myanmar",
    "region": "Asia",
    "tier": "Second division",
    "flag": "🇲🇲",
    "kind": "domestic",
    "dataStatus": "seed"
  }
]
