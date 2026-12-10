import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { RefreshCw, CalendarDays, Activity, ChevronDown, ChevronRight, Clock3, ArrowLeft } from 'lucide-react'
import { supabase } from './supabase'
import { footballImageSrc } from './footballImages'
import { MatchTimeline } from './MatchTimeline'

type MatchRow = {
  id: string
  kickoff_at: string
  status: 'scheduled' | 'live' | 'finished' | 'postponed' | 'cancelled'
  home_score: number | null
  away_score: number | null
  elapsed_minute: number | null
  competition_id: string
  home_team_id: string
  away_team_id: string
  provider_match_id?: string | null
}
type TeamRow = { id: string; name: string; crest_url: string | null; country: string | null }
type CompetitionRow = { id: string; name: string; country: string | null }
type H2HMeeting = { id: string; kickoff_at: string; status: string; home_score: number; away_score: number; home_team_id: string; away_team_id: string; home_team_name: string; away_team_name: string; competition_name: string }
type H2HResponse = { success: boolean; meetings: H2HMeeting[]; currentFixture?: { status: MatchRow['status']; elapsed_minute: number | null; home_score: number | null; away_score: number | null } | null; error?: string }
const h2hCache = new Map<string, { expiresAt: number; data: H2HResponse }>()
const h2hInFlight = new Map<string, Promise<H2HResponse>>()
const H2H_CACHE_TTL = 24 * 60 * 60 * 1000
type MatchInsightType = "events" | "lineups" | "statistics" | "predictions"
type MatchInsightResponse = { success?: boolean; data?: { available?: boolean; response?: any[]; message?: string }; error?: string }
const matchInsightCache = new Map<string, { expiresAt: number; result: MatchInsightResponse }>()
const matchInsightInFlight = new Map<string, Promise<MatchInsightResponse>>()
const getMatchInsight = async (client: any, matchId: string, type: MatchInsightType, isLive: boolean) => {
  const key = matchId + ":" + type
  const cached = matchInsightCache.get(key)
  if (cached && cached.expiresAt > Date.now()) return cached.result
  if (cached) matchInsightCache.delete(key)
  let request = matchInsightInFlight.get(key)
  if (!request) {
    request = client.functions.invoke("match-insights", { body: { matchId, type } }).then(({ data, error }: any) => {
      if (error) throw error
      const result = data as MatchInsightResponse
      if (!result?.success) throw new Error(result?.error ?? "Could not load verified match data.")
      const ttl = type === "statistics" || type === "events"
        ? (isLive ? 30 * 1000 : 5 * 60 * 1000)
        : 30 * 60 * 1000
      matchInsightCache.set(key, { expiresAt: Date.now() + ttl, result })
      if (matchInsightCache.size > 500) {
        const oldestKey = matchInsightCache.keys().next().value
        if (oldestKey) matchInsightCache.delete(oldestKey)
      }
      return result
    })
    matchInsightInFlight.set(key, request)
  }
  try {
    return await request
  } finally {
    if (matchInsightInFlight.get(key) === request) matchInsightInFlight.delete(key)
  }
}

type MatchEventRow = { id: string; match_id: string; event_type: string; minute: number | null; added_time: number | null; team_id: string | null; player_name: string | null; related_player_name: string | null; detail: string | null }

type MatchFilter = 'all' | 'live' | 'upcoming' | 'results'
type MatchPanel = 'overview' | 'lineup' | 'h2h' | 'prediction' | 'stats'

const initials = (name: string) => name.split(/\\s+/).slice(0, 2).map(part => part[0] ?? '').join('').toUpperCase()

function TeamCrest({ team }: { team?: TeamRow }) {
  const [imageFailed, setImageFailed] = useState(false)
  if (team?.crest_url && !imageFailed) {
    return <img src={footballImageSrc(team.crest_url)} alt="" loading="lazy" onError={() => setImageFailed(true)}/>
  }
  return <span className="live-score-crest">{initials(team?.name ?? 'Team')}</span>
}
const dateKey = (value: string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Yangon', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(date)
}
const dateOffsetKey = (offset: number) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Yangon', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date())
  const part = (type: string) => Number(parts.find(item => item.type === type)?.value ?? 0)
  return new Date(Date.UTC(part('year'), part('month') - 1, part('day') + offset)).toISOString().slice(0, 10)
}
const kickoffLabel = (value: string) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Kick-off TBC'
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Yangon', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true
  }).format(date)
}
const statusLabel = (match: MatchRow) => {
  if (match.status === 'live') return 'LIVE'
  if (match.status === 'finished') return 'FULL TIME'
  if (match.status === 'postponed') return 'POSTPONED'
  if (match.status === 'cancelled') return 'CANCELLED'
  return kickoffLabel(match.kickoff_at)
}
const dateLabel = (offset: number) => {
  if (offset === 0) return 'Today'
  if (offset === 1) return 'Tomorrow'
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Yangon', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${dateOffsetKey(offset)}T12:00:00+06:30`))
}

export function LiveScores({ compact = false, selectedMatchId = null, teamFilterId = null, onMatchSelect, onBack, onViewAllLive, onViewMore, initialFilter = 'all' }: { compact?: boolean; selectedMatchId?: string | null; teamFilterId?: string | null; onMatchSelect?: (matchId: string) => void; onBack?: () => void; onViewAllLive?: () => void; onViewMore?: () => void; initialFilter?: MatchFilter }) {
  const [matches, setMatches] = useState<MatchRow[]>([])
  const [teams, setTeams] = useState<TeamRow[]>([])
  const [competitions, setCompetitions] = useState<CompetitionRow[]>([])
  const [events, setEvents] = useState<MatchEventRow[]>([])
  const [previousMeetings, setPreviousMeetings] = useState<H2HMeeting[]>([])
  const [h2hLoading, setH2hLoading] = useState(false)
  const [h2hError, setH2hError] = useState('')
  const [insightLoading, setInsightLoading] = useState(false)
  const [insightError, setInsightError] = useState('')
  const [lineupData, setLineupData] = useState<any[]>([])
  const [statisticsData, setStatisticsData] = useState<any[]>([])
  const [predictionData, setPredictionData] = useState<any | null>(null)
  const [selectedLineupPlayer, setSelectedLineupPlayer] = useState<any | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [activePanel, setActivePanel] = useState<MatchPanel>('stats')
  const [filter, setFilter] = useState<MatchFilter>(initialFilter)
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const activeLoad = useRef<AbortController | null>(null)
  const lastSuccessfulLoadAt = useRef(0)
  const activeEventLoad = useRef<AbortController | null>(null)

  useEffect(() => {
    setActivePanel('stats')
    activeEventLoad.current?.abort()
    setEvents([])
    const client = supabase
    if (!selectedMatchId || !client) return

    let disposed = false
    const fetchEvents = async () => {
      activeEventLoad.current?.abort()
      const controller = new AbortController()
      activeEventLoad.current = controller
      try {
        const { data, error } = await client.from('match_events')
          .select('id,match_id,event_type,minute,added_time,team_id,player_name,related_player_name,detail')
          .eq('match_id', selectedMatchId)
          .order('minute', { ascending: true })
          .order('added_time', { ascending: true })
          .abortSignal(controller.signal)
        if (disposed || controller.signal.aborted || activeEventLoad.current !== controller) return
        if (error) throw error
        setEvents((data ?? []) as MatchEventRow[])
      } catch {
        // Keep the last successful event snapshot visible during transient network errors.
      }
    }

    void fetchEvents()
    const interval = window.setInterval(() => { void fetchEvents() }, 60000)
    return () => {
      disposed = true
      window.clearInterval(interval)
      activeEventLoad.current?.abort()
      activeEventLoad.current = null
    }
  }, [selectedMatchId])

  const h2hSelectedMatch = selectedMatchId ? matches.find(match => match.id === selectedMatchId) : null
  const h2hHomeTeamId = h2hSelectedMatch?.home_team_id
  const h2hAwayTeamId = h2hSelectedMatch?.away_team_id

  useEffect(() => {
    const client = supabase
    if (activePanel !== 'h2h' || !selectedMatchId || !h2hHomeTeamId || !h2hAwayTeamId || !client) return

    let disposed = false
    const cacheKey = [h2hHomeTeamId, h2hAwayTeamId].sort().join(':')
    let cached = h2hCache.get(cacheKey)
    if (!cached) {
      try {
        const stored = localStorage.getItem('goalstream:h2h:' + cacheKey)
        if (stored) {
          const parsed = JSON.parse(stored) as { expiresAt: number; data: H2HResponse }
          if (parsed.expiresAt > Date.now() && parsed.data?.success && Array.isArray(parsed.data.meetings)) {
            cached = parsed
            h2hCache.set(cacheKey, parsed)
          } else localStorage.removeItem('goalstream:h2h:' + cacheKey)
        }
      } catch { /* Local storage is optional; the server cache remains authoritative. */ }
    }
    setH2hLoading(true)
    setH2hError('')
    if (cached && cached.expiresAt > Date.now()) {
      setPreviousMeetings(cached.data.meetings)
      if (cached.data.currentFixture) {
        setMatches(current => {
          const existing = current.find(match => match.id === selectedMatchId)
          const update = cached.data.currentFixture!
          if (!existing || (existing.status === update.status && existing.elapsed_minute === update.elapsed_minute && existing.home_score === update.home_score && existing.away_score === update.away_score)) return current
          return current.map(match => match.id === selectedMatchId ? { ...match, ...update } : match)
        })
      }
      setH2hLoading(false)
      return
    }

    try {
      const blockedUntil = Number(localStorage.getItem('goalstream:h2h:quota-blocked-until') ?? 0)
      if (blockedUntil > Date.now()) {
        setH2hError('GoalStream has reached its daily football data request limit. H2H requests will resume after the daily reset.')
        setH2hLoading(false)
        return
      }
    } catch { /* Storage is optional. */ }

    const request = h2hInFlight.get(cacheKey) ?? client.functions.invoke('match-h2h', {
      body: { homeTeamId: h2hHomeTeamId, awayTeamId: h2hAwayTeamId },
    }).then(({ data, error }) => {
      if (error) throw error
      const result = data as H2HResponse
      if (!result?.success) throw new Error(result?.error ?? 'Could not load verified head-to-head history.')
      return { ...result, meetings: Array.isArray(result.meetings) ? result.meetings : [] } as H2HResponse
    })
    h2hInFlight.set(cacheKey, request)
    void request.then(safeResult => {
      if (disposed) return
      setPreviousMeetings(safeResult.meetings)
      const entry = { expiresAt: Date.now() + H2H_CACHE_TTL, data: safeResult }
      h2hCache.set(cacheKey, entry)
      try { localStorage.setItem('goalstream:h2h:' + cacheKey, JSON.stringify(entry)) } catch { /* Storage quota/private mode: memory + server cache still work. */ }
    }).catch(async cause => {
      if (!disposed) {
        let message = cause instanceof Error ? cause.message : 'Could not load previous meetings.'
        const context = cause && typeof cause === 'object' && 'context' in cause
          ? (cause as { context?: unknown }).context
          : null
        if (context instanceof Response) {
          const payload = await context.clone().json().catch(async () => ({ error: await context.clone().text().catch(() => '') }))
          const detail = [payload?.error, payload?.details].filter(Boolean).join(' — ')
          if (detail) message = detail
        }
        setH2hError(message)
        if (message.toLowerCase().includes('daily football data request limit')) {
          const nextUtcReset = new Date()
          nextUtcReset.setUTCHours(24, 0, 0, 0)
          try { localStorage.setItem('goalstream:h2h:quota-blocked-until', String(nextUtcReset.getTime())) } catch { /* Storage is optional. */ }
        }
      }
    }).finally(() => {
      if (h2hInFlight.get(cacheKey) === request) h2hInFlight.delete(cacheKey)
      if (!disposed) setH2hLoading(false)
    })

    return () => { disposed = true }
  }, [activePanel, selectedMatchId, h2hHomeTeamId, h2hAwayTeamId])

  useEffect(() => {
    const client = supabase
    if (!selectedMatchId || !client || activePanel === 'h2h') return
    const type = activePanel === 'overview' ? 'events'
      : activePanel === 'lineup' ? 'lineups'
      : activePanel === 'stats' ? 'statistics'
      : activePanel === 'prediction' ? 'predictions' : null
    if (!type) return
    let disposed = false
    setInsightLoading(true)
    setInsightError('')
    if (type === 'lineups') setLineupData([])
    if (type === 'statistics') setStatisticsData([])
    if (type === 'predictions') setPredictionData(null)
    const loadInsight = async () => {
      try {
        const selectedMatch = matches.find(match => match.id === selectedMatchId)
        const result = await getMatchInsight(client, selectedMatchId, type as MatchInsightType, selectedMatch?.status === 'live')
        if (disposed) return
        const rows = result.data?.available && Array.isArray(result.data.response) ? result.data.response : []
        if (type === 'lineups') setLineupData(rows)
        if (type === 'statistics') setStatisticsData(rows)
        if (type === 'predictions') setPredictionData(rows[0] ?? null)
        if (type === 'events') {
          const { data: eventRows, error: eventError } = await client.from('match_events')
            .select('id,match_id,event_type,minute,added_time,team_id,player_name,related_player_name,detail')
            .eq('match_id', selectedMatchId)
            .order('minute', { ascending: true })
            .order('added_time', { ascending: true })
          if (eventError) throw eventError
          if (!disposed) setEvents((eventRows ?? []) as MatchEventRow[])
        }
        if (!result.data?.available && result.data?.message) setInsightError(result.data.message)
      } catch (cause) {
        if (!disposed) setInsightError(cause instanceof Error ? cause.message : 'Could not load verified match data.')
      } finally {
        if (!disposed) setInsightLoading(false)
      }
    }
    void loadInsight()
    return () => { disposed = true }
  }, [activePanel, selectedMatchId])

  const load = useCallback(async (manual = false) => {
    const client = supabase
    if (!client) { setError('GoalStream database is not configured.'); setLoading(false); return }
    activeLoad.current?.abort()
    const controller = new AbortController()
    activeLoad.current = controller
    if (manual) setRefreshing(true)
    try {
      const now = Date.now()
      const from = new Date(now - 2 * 86400000).toISOString()
      const to = new Date(now + 30 * 86400000).toISOString()
      const rows: MatchRow[] = []
      const pageSize = 1000
      for (let page = 0; ; page++) {
        const { data: matchData, error: matchError } = await client.from('matches')
          .select('id,kickoff_at,status,home_score,away_score,elapsed_minute,competition_id,home_team_id,away_team_id,provider_match_id')
          .gte('kickoff_at', from).lte('kickoff_at', to).order('kickoff_at', { ascending: true })
          .range(page * pageSize, (page + 1) * pageSize - 1).abortSignal(controller.signal)
        if (matchError) throw matchError
        const pageRows = (matchData ?? []) as MatchRow[]
        rows.push(...pageRows)
        if (pageRows.length < pageSize) break
      }
      const teamIds = [...new Set(rows.flatMap(row => [row.home_team_id, row.away_team_id]))]
      const competitionIds = [...new Set(rows.map(row => row.competition_id))]
      // Keep PostgREST URLs bounded: production match windows can reference
      // more than 1,600 teams, which is too large for a single .in() request.
      const chunkIds = (ids: string[], size = 100) => {
        const chunks: string[][] = []
        for (let index = 0; index < ids.length; index += size) chunks.push(ids.slice(index, index + size))
        return chunks
      }
      const [teamResults, competitionResults] = await Promise.all([
        Promise.all(chunkIds(teamIds).map(ids => client.from('teams')
          .select('id,name,crest_url,country').in('id', ids).abortSignal(controller.signal))),
        Promise.all(chunkIds(competitionIds).map(ids => client.from('competitions')
          .select('id,name,country').in('id', ids).abortSignal(controller.signal)))
      ])
      for (const result of teamResults) if (result.error) throw result.error
      for (const result of competitionResults) if (result.error) throw result.error
      lastSuccessfulLoadAt.current = Date.now()
      setMatches(rows)
      setTeams(teamResults.flatMap(result => result.data ?? []) as TeamRow[])
      setCompetitions(competitionResults.flatMap(result => result.data ?? []) as CompetitionRow[])
      setError('')
    } catch (cause) {
      if (controller.signal.aborted) return
      setError(cause instanceof Error ? cause.message : 'Could not load match data.')
    } finally {
      if (activeLoad.current === controller) {
        activeLoad.current = null
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    void load()
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, 60000)
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastSuccessfulLoadAt.current >= 60000) {
        void load()
      }
    }
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      activeLoad.current?.abort()
    }
  }, [load])

  const teamById = useMemo(() => new Map(teams.map(team => [team.id, team])), [teams])
  const teamNameById = useMemo(() => new Map(teams.map(team => [team.id, team.name])), [teams])
  const competitionById = useMemo(() => new Map(competitions.map(competition => [competition.id, competition])), [competitions])
  const eventsByMatch = useMemo(() => {
    const grouped = new Map<string, MatchEventRow[]>()
    for (const event of events) grouped.set(event.match_id, [...(grouped.get(event.match_id) ?? []), event])
    for (const rows of grouped.values()) rows.sort((a, b) => {
      const minuteA = a.minute ?? Number.POSITIVE_INFINITY
      const minuteB = b.minute ?? Number.POSITIVE_INFINITY
      return minuteA - minuteB || (a.added_time ?? 0) - (b.added_time ?? 0)
    })
    return grouped
  }, [events])

  const filtered = useMemo(() => {
    return matches.filter(match => {
      if (teamFilterId && match.home_team_id !== teamFilterId && match.away_team_id !== teamFilterId) return false
      if (selectedDate && dateKey(match.kickoff_at) !== selectedDate) return false
      if (filter === 'live') return match.status === 'live'
      if (filter === 'upcoming') return match.status === 'scheduled'
      if (filter === 'results') return match.status === 'finished'
      return true
    }).sort((a, b) => {
      const priority = (status: MatchRow['status']) => status === 'live' ? 0 : status === 'scheduled' ? 1 : status === 'finished' ? 2 : 3
      const difference = priority(a.status) - priority(b.status)
      if (difference) return difference
      return a.status === 'finished' ? new Date(b.kickoff_at).getTime() - new Date(a.kickoff_at).getTime() : new Date(a.kickoff_at).getTime() - new Date(b.kickoff_at).getTime()
    })
  }, [matches, filter, selectedDate, teamFilterId])

  const groups = useMemo(() => {
    const grouped = new Map<string, MatchRow[]>()
    for (const match of filtered) {
      const name = competitionById.get(match.competition_id)?.name ?? 'Other matches'
      grouped.set(name, [...(grouped.get(name) ?? []), match])
    }
    return [...grouped.entries()]
  }, [filtered, competitionById])
  const visibleGroups = compact ? groups.map(([name, rows]) => [name, rows.slice(0, 5)] as [string, MatchRow[]]).filter(([, rows]) => rows.length) : groups
  const liveCount = matches.filter(match => match.status === 'live' && (!teamFilterId || match.home_team_id === teamFilterId || match.away_team_id === teamFilterId)).length
  const homeLiveMatches = useMemo(() => matches.filter(match => match.status === 'live')
    .sort((a, b) => new Date(a.kickoff_at).getTime() - new Date(b.kickoff_at).getTime()).slice(0, 3), [matches])
  const homeUpcomingMatches = useMemo(() => matches
    .filter(match => match.status === 'scheduled' && new Date(match.kickoff_at).getTime() >= Date.now())
    .sort((a, b) => new Date(a.kickoff_at).getTime() - new Date(b.kickoff_at).getTime()).slice(0, 3), [matches])
  const dateOptions = Array.from({ length: 31 }, (_, offset) => ({ key: dateOffsetKey(offset), label: dateLabel(offset) }))

  const selectedMatch = selectedMatchId ? matches.find(match => match.id === selectedMatchId) : null
  const selectedHome = selectedMatch ? teamById.get(selectedMatch.home_team_id) : undefined
  const selectedAway = selectedMatch ? teamById.get(selectedMatch.away_team_id) : undefined
  const selectedEvents = selectedMatch ? eventsByMatch.get(selectedMatch.id) ?? [] : []
  const selectedHasScore = !!selectedMatch && selectedMatch.home_score !== null && selectedMatch.away_score !== null
  const eventSummary = useMemo(() => {
    const goals = new Set(['goal', 'own_goal', 'penalty_goal'])
    const cards = new Set(['yellow_card', 'red_card', 'second_yellow'])
    return {
      goals: selectedEvents.filter(event => goals.has(event.event_type)).length,
      cards: selectedEvents.filter(event => cards.has(event.event_type)).length,
      substitutions: selectedEvents.filter(event => event.event_type === 'substitution').length,
      other: selectedEvents.filter(event => !goals.has(event.event_type) && !cards.has(event.event_type) && event.event_type !== 'substitution').length,
      total: selectedEvents.length
    }
  }, [selectedEvents])

  if (selectedMatchId) return <section className="live-scores match-detail-page">
    <button type="button" className="match-detail-back" onClick={onBack}><ArrowLeft size={15}/> Back to matches</button>
    {loading ? <div className="live-scores-empty"><Activity size={22}/><b>Loading match details…</b></div>
      : !selectedMatch ? <div className="live-scores-empty"><b>Match not found</b><p>This match may no longer be in the current fixture list.</p><button type="button" onClick={onBack}>Back to matches</button></div>
      : <>
        <div className="match-detail-heading"><span className="eyebrow">GOALSTREAM MATCH CENTRE</span><p>{competitionById.get(selectedMatch.competition_id)?.name ?? 'Football'} <span aria-hidden="true">·</span> {kickoffLabel(selectedMatch.kickoff_at)} <span aria-hidden="true">·</span> Myanmar Time</p></div>
        <section className="match-centre-panel match-detail-panel" aria-label={`Match centre: ${selectedHome?.name ?? 'Home'} vs ${selectedAway?.name ?? 'Away'}`}>
          <div className="match-centre-hero">
            <div className="match-centre-side"><TeamCrest key={selectedHome?.id ?? 'home'} team={selectedHome}/><b>{selectedHome?.name ?? 'Home team'}</b></div>
            <div className="match-centre-score-wrap">
              <div className="match-centre-score" role="status" aria-live="polite" aria-atomic="true" aria-label={selectedHasScore ? (selectedHome?.name ?? 'Home team') + ' ' + selectedMatch.home_score + ' to ' + selectedMatch.away_score + ' ' + (selectedAway?.name ?? 'Away team') : 'Score not available'}><strong>{selectedHasScore ? selectedMatch.home_score : '—'}</strong><span aria-hidden="true">:</span><strong>{selectedHasScore ? selectedMatch.away_score : '—'}</strong></div>
              <small className={`match-centre-status status-${selectedMatch.status}`}>{statusLabel(selectedMatch)}</small>
              <span className="match-broadcast-state"><span className="broadcast-state-dot"/>{selectedMatch.status === 'finished' ? 'Match ended' : 'Official broadcast unavailable'}</span>
            </div>
            <div className="match-centre-side"><TeamCrest key={selectedAway?.id ?? 'away'} team={selectedAway}/><b>{selectedAway?.name ?? 'Away team'}</b></div>
          </div>
          <div className="match-centre-tabs" role="tablist" aria-label="Match centre sections">
            {([{key:'stats',label:'Stats'},{key:'lineup',label:'Line Up'},{key:'prediction',label:'Prediction'},{key:'h2h',label:'H2H'},{key:'overview',label:'Overview'}] as const).map(tab =>
              <button type="button" role="tab" aria-selected={activePanel === tab.key} className={activePanel === tab.key ? 'active' : ''} key={tab.key} onClick={() => setActivePanel(tab.key)}>{tab.label}</button>
            )}
          </div>
          {activePanel === 'overview' && <div className="match-centre-overview">
            <section className="match-centre-timeline-section" aria-label="Match timeline">
              <div className="match-centre-timeline-heading">
                <div><span>MATCH UPDATES</span><h3>Match overview</h3><p>Key moments and verified match events</p></div>
                <span className="match-centre-event-count">{selectedEvents.length ? `${selectedEvents.length} ${selectedEvents.length === 1 ? 'EVENT' : 'EVENTS'}` : 'NO EVENTS'}</span>
              </div>
              <div className="match-centre-overview-summary"><div><span>Goals</span><b>{eventSummary.goals}</b></div><div><span>Cards</span><b>{eventSummary.cards}</b></div><div><span>Subs</span><b>{eventSummary.substitutions}</b></div><div><span>Other</span><b>{eventSummary.other}</b></div></div><MatchTimeline events={selectedEvents} teamNameById={teamNameById}/>{insightLoading && <p className="match-centre-stat-note">Refreshing verified match events…</p>}{insightError && <p className="match-centre-stat-note">{insightError}</p>}
            </section>
          </div>}
          {activePanel === 'lineup' && <div className="match-centre-tab-content">
            {insightLoading ? <div className="match-centre-empty" role="status"><Activity size={18}/><b>Loading verified lineups…</b></div>
              : insightError ? <div className="match-centre-empty"><Activity size={18}/><b>Lineups unavailable</b><span>{insightError}</span></div>
              : lineupData.length === 0 ? <div className="match-centre-empty"><Activity size={18}/><b>Lineups are not available yet</b><span>Verified starting XI and substitutes will appear here when published by the data provider.</span></div>
              : (() => {
                  const roleGroups = [{key:'G',label:'Goalkeeper'},{key:'D',label:'Defenders'},{key:'M',label:'Midfielders'},{key:'F',label:'Forwards'}]
                  const normalizeTeamName=(value:unknown)=>String(value??'').toLowerCase().replace(/[^a-z0-9]/g,'')
                  const findLineup=(team:TeamRow|undefined,index:number)=>{
                    const byName=lineupData.find((item:any)=>normalizeTeamName(item?.team?.name)===normalizeTeamName(team?.name))
                    if(byName)return byName
                    const candidates=lineupData.filter((item:any)=>Array.isArray(item?.startXI)&&item.startXI.length>0)
                    return candidates.length===2?candidates[index]:undefined
                  }
                  const homeLineup=findLineup(selectedHome,0), awayLineup=findLineup(selectedAway,1)
                  const renderHalf=(lineup:any,side:'home'|'away')=>{
                    const starters=Array.isArray(lineup?.startXI)?lineup.startXI:[]
                    return <div className={"match-centre-pitch-side " + side}>
                      <div className="match-centre-pitch-team"><b>{lineup?.team?.name ?? (side==='home'?selectedHome?.name:selectedAway?.name) ?? 'Team'}</b><span>{lineup?.formation ?? 'Formation TBC'}</span></div>
                      {starters.length>0?<div className="match-centre-pitch-half">{roleGroups.map(group=>{
                        const players=starters.filter((entry:any)=>String(entry?.player?.pos??'').toUpperCase().startsWith(group.key))
                        return players.length?<div className="match-centre-pitch-line" key={group.key} aria-label={group.label}>{players.map((entry:any,i:number)=>{
                          const player=entry?.player??{}, playerName=String(player.name??'Player'), initials=playerName.split(/\\s+/).slice(0,2).map((part:string)=>part[0]??'').join('').toUpperCase()
                          return <button type="button" className="match-centre-pitch-player match-centre-pitch-player-button" key={String(player.id??i)} onClick={()=>setSelectedLineupPlayer({...player,teamName:lineup?.team?.name??(side==='home'?selectedHome?.name:selectedAway?.name)})} aria-label={"View profile: "+playerName}>
                            {player.photo?<img className="match-centre-pitch-player-photo" src={footballImageSrc(player.photo)} alt="" loading="lazy" onError={event=>{event.currentTarget.style.display='none';const fallback=event.currentTarget.nextElementSibling as HTMLElement|null;if(fallback)fallback.style.display='grid'}}/>:<span className="match-centre-pitch-player-avatar">{initials||'?'}</span>}
                            {player.photo&&<span className="match-centre-pitch-player-avatar" style={{display:'none'}}>{initials||'?'}</span>}
                            <b>{playerName}</b><small>{player.number!=null?'#'+player.number:''}</small>
                          </button>
                        })}</div>:null
                      })}</div>:<div className="match-centre-lineup-missing">Lineup not published yet</div>}
                    </div>
                  }
                  return <section className="match-centre-lineup-board" aria-label="Both teams on one football pitch">
                    <div className="match-centre-pitch match-centre-pitch-dual">{renderHalf(homeLineup,'home')}{renderHalf(awayLineup,'away')}</div>
                    <div className="match-centre-lineup-lists">{[{lineup:homeLineup,team:selectedHome,label:'Home'},{lineup:awayLineup,team:selectedAway,label:'Away'}].map(({lineup,team,label})=>{
                      const starters=Array.isArray(lineup?.startXI)?lineup.startXI:[], subs=Array.isArray(lineup?.substitutes)?lineup.substitutes:[]
                      return <div key={String(lineup?.team?.id??label)}><b>{lineup?.team?.name??team?.name??label} · Substitutes</b><ol>{subs.map((entry:any,i:number)=><li key={String(entry?.player?.id??i)}><button type="button" className="match-centre-substitute-player" onClick={()=>setSelectedLineupPlayer({...entry?.player,teamName:lineup?.team?.name??team?.name??label})}>{entry?.player?.number!=null?'#'+entry.player.number+' ':''}{entry?.player?.name??'Player'} <span>View profile</span></button></li>)}</ol><span className="match-centre-lineup-count">{starters.length} starters · {subs.length} substitutes</span></div>
                    })}</div>
                    {selectedLineupPlayer&&<section className="match-centre-player-profile" aria-label="Selected player profile">
                      <div className="match-centre-player-profile-heading">
                        {selectedLineupPlayer.photo?<img src={footballImageSrc(selectedLineupPlayer.photo)} alt="" onError={event=>{event.currentTarget.style.display='none'}}/>:<span className="match-centre-player-profile-avatar">{String(selectedLineupPlayer.name??'Player').split(/\\s+/).slice(0,2).map((part:string)=>part[0]??'').join('').toUpperCase()||'?'}</span>}
                        <div><span>PLAYER PROFILE</span><h3>{selectedLineupPlayer.name??'Player'}</h3><p>{selectedLineupPlayer.teamName??'Team'}{selectedLineupPlayer.number!=null?' · #'+selectedLineupPlayer.number:''}</p></div>
                        <button type="button" onClick={()=>setSelectedLineupPlayer(null)} aria-label="Close player profile">×</button>
                      </div>
                      <div className="match-centre-player-profile-details">{[
                        ['Position',selectedLineupPlayer.pos],['Age',selectedLineupPlayer.age],['Nationality',selectedLineupPlayer.nationality],['Height',selectedLineupPlayer.height],['Weight',selectedLineupPlayer.weight],['Player ID',selectedLineupPlayer.id]
                      ].filter((item:any)=>item[1]!=null&&String(item[1]).trim()!=='').map(([label,value]:any)=><div key={label}><span>{label}</span><b>{String(value)}</b></div>)}</div>
                      <p>Profile details shown only when supplied by the verified lineup data provider.</p>
                    </section>}
                  </section>
                })()}
          </div>}
          {activePanel === 'h2h' && <div className="match-centre-tab-content">
            {h2hLoading ? <div className="match-centre-empty" role="status"><Activity size={18}/><b>Loading previous meetings…</b></div>
              : h2hError ? <div className="match-centre-empty"><Activity size={18}/><b>Head-to-head history unavailable</b><span>{h2hError}</span></div>
              : previousMeetings.length === 0 ? <div className="match-centre-empty"><Activity size={18}/><b>No previous meetings found</b><span>API-Football returned no verified finished head-to-head results for these teams.</span></div>
              : <section className="match-centre-history" aria-label="Previous meetings">
                  <div className="match-centre-timeline-heading"><div><span>API-FOOTBALL VERIFIED HISTORY</span><h3>Previous meetings</h3><p>{previousMeetings.length} recorded {previousMeetings.length === 1 ? 'meeting' : 'meetings'} · all competitions</p></div></div>
                  <ol className="match-centre-h2h-list">{previousMeetings.map(meeting => {
                    const meetingHome = teamById.get(meeting.home_team_id) ?? { id: meeting.home_team_id, name: meeting.home_team_name, crest_url: null, country: null }
                    const meetingAway = teamById.get(meeting.away_team_id) ?? { id: meeting.away_team_id, name: meeting.away_team_name, crest_url: null, country: null }
                    return <li key={meeting.id}>
                      <time>{new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Yangon', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(meeting.kickoff_at))} · {meeting.competition_name}</time>
                      <div className="match-centre-h2h-result">
                        <span className="match-centre-h2h-team"><TeamCrest team={meetingHome}/><b>{meeting.home_team_name}</b></span>
                        <strong>{meeting.home_score} <i>:</i> {meeting.away_score}</strong>
                        <span className="match-centre-h2h-team away"><TeamCrest team={meetingAway}/><b>{meeting.away_team_name}</b></span>
                      </div>
                    </li>
                  })}</ol>
                </section>}
          </div>}
          {activePanel === 'prediction' && <div className="match-centre-prediction">
            {insightLoading ? <div className="prediction-state prediction-state-loading"><span>PROVIDER DATA</span><b>Loading match prediction</b><p>Checking whether verified prediction data is available for this fixture.</p></div>
              : insightError ? <div className="prediction-state prediction-state-error"><span>PROVIDER DATA UNAVAILABLE</span><b>Prediction could not be loaded</b><p>{insightError}</p></div>
              : predictionData?.predictions ? (() => {
                const predictions = predictionData.predictions
                const outcomes = [
                  {label:'HOME WIN',value:predictions.percent?.home,style:'home'},
                  {label:'DRAW',value:predictions.percent?.draw,style:'draw'},
                  {label:'AWAY WIN',value:predictions.percent?.away,style:'away'}
                ]
                const readPercent = (value:any) => {
                  if(value==null)return null
                  const parsed=Number.parseFloat(String(value).replace('%',''))
                  return Number.isFinite(parsed)&&parsed>=0&&parsed<=100?parsed:null
                }
                const displayValue = (value:any) => value==null||value===''?'Not provided':String(value).includes('%')?String(value):readPercent(value)!=null?readPercent(value)+'%':String(value)
                const homeChance=readPercent(predictions.percent?.home)
                const drawChance=readPercent(predictions.percent?.draw)
                const awayChance=readPercent(predictions.percent?.away)
                const secondary=[
                  {label:'HOME OR DRAW',value:homeChance!=null&&drawChance!=null?(homeChance+drawChance).toFixed(1)+'%':null},
                  {label:'AWAY OR DRAW',value:awayChance!=null&&drawChance!=null?(awayChance+drawChance).toFixed(1)+'%':null},
                  {label:'BOTH TEAMS TO SCORE',value:predictions.under_over?.btts},
                  {label:'CORNERS',value:predictions.under_over?.corners}
                ]
                return <div className="prediction-redesign">
                  <div className="prediction-redesign-heading">
                    <span className="prediction-provider-label">API-FOOTBALL · VERIFIED DATA</span>
                    <h3>Match prediction</h3>
                    {predictions.winner?.name&&<div className="prediction-top-pick"><span>PROVIDER TOP PICK</span><b>{predictions.winner.name}</b></div>}
                    {predictions.advice&&<p>{predictions.advice}</p>}
                  </div>
                  <div className="prediction-outcome-grid">
                    {outcomes.map(outcome=>{
                      const percent=readPercent(outcome.value)
                      return <article className={'prediction-outcome-card prediction-outcome-'+outcome.style} key={outcome.label}>
                        <span>{outcome.label}</span>
                        <strong>{displayValue(outcome.value)}</strong>
                        <div className="prediction-outcome-track"><i style={{width:percent==null?'0%':percent+'%'}}/></div>
                      </article>
                    })}
                  </div>
                  <div className="prediction-secondary-heading"><b>More markets</b><span>Only provider-supplied values</span></div>
                  <div className="prediction-secondary-grid">
                    {secondary.map(item=><div className="prediction-secondary-card" key={item.label}><span>{item.label}</span><b>{displayValue(item.value)}</b></div>)}
                  </div>
                  {predictions.winner?.comment&&<p className="prediction-provider-comment">{predictions.winner.comment}</p>}
                </div>
              })()
              : <div className="prediction-state prediction-state-empty"><span>NO PREDICTION PUBLISHED</span><b>There is no provider prediction for this match yet.</b><p>Prediction cards will appear here when the data provider publishes them. GoalStream will not estimate or invent percentages.</p></div>}
          </div>}
          {activePanel === 'stats' && <div className="match-centre-tab-content">
            <section className="match-centre-statistics" aria-label="Verified match event summary">
              <div className="match-centre-timeline-heading"><div><span>VERIFIED MATCH DATA</span><h3>Event summary</h3><p>Counts calculated from recorded match events only</p></div><span className="match-centre-event-count">{eventSummary.total} EVENTS</span></div>
              {eventSummary.total > 0 ? <div className="match-centre-stat-grid">
                <div className="match-centre-stat-card"><span>Goals</span><b>{eventSummary.goals}</b></div>
                <div className="match-centre-stat-card"><span>Cards</span><b>{eventSummary.cards}</b></div>
                <div className="match-centre-stat-card"><span>Substitutions</span><b>{eventSummary.substitutions}</b></div>
                <div className="match-centre-stat-card"><span>Other events</span><b>{eventSummary.other}</b></div>
              </div> : <div className="match-centre-empty match-centre-empty-compact"><Activity size={18}/><div><b>No verified match events recorded</b><span>Event totals will appear when the provider records goals, cards or substitutions for this match.</span></div></div>}
              {insightLoading && <p className="match-centre-stat-note">Loading verified match statistics…</p>}
              {insightError && <p className="match-centre-stat-note">{insightError}</p>}
              {statisticsData.length > 0 ? <div className="match-centre-stat-comparison">
                <div className="match-centre-stat-teams"><span><TeamCrest team={selectedHome}/><b>{selectedHome?.name ?? 'Home'}</b></span><span><TeamCrest team={selectedAway}/><b>{selectedAway?.name ?? 'Away'}</b></span></div>
                {(() => {
                  const homeStats = statisticsData.find((item: any) => String(item?.team?.id) === String(selectedMatch.home_team_id)) ?? statisticsData[0]
                  const awayStats = statisticsData.find((item: any) => String(item?.team?.id) === String(selectedMatch.away_team_id)) ?? statisticsData[1]
                  const homeRows = Array.isArray(homeStats?.statistics) ? homeStats.statistics : []
                  const awayRows = Array.isArray(awayStats?.statistics) ? awayStats.statistics : []
                  const preferred = ['Ball Possession', 'Total Shots', 'Shots on Goal', 'Shots off Goal', 'Blocked Shots', 'Corner Kicks', 'Fouls', 'Yellow Cards', 'Red Cards', 'Passes %']
                  const types = [...new Set([...homeRows, ...awayRows].map((item: any) => String(item?.type ?? '')))].sort((a, b) => {
                    const ai = preferred.indexOf(a), bi = preferred.indexOf(b)
                    return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi)
                  })
                  return types.map(type => {
                    const homeValue = homeRows.find((item: any) => item?.type === type)?.value ?? null
                    const awayValue = awayRows.find((item: any) => item?.type === type)?.value ?? null
                    const numeric = (value: any) => value == null ? null : Number.parseFloat(String(value).replace('%', ''))
                    const h = numeric(homeValue), a = numeric(awayValue), total = h != null && a != null ? Math.max(1, h + a) : 1
                    return <div className="match-centre-stat-compare-row" key={type}>
                      <div className="match-centre-stat-compare-values"><b>{homeValue ?? '—'}</b><span>{type}</span><b>{awayValue ?? '—'}</b></div>
                      <div className="match-centre-stat-compare-bar"><i style={{ width: h != null && a != null ? (h / total * 100) + '%' : '50%' }}/><i style={{ width: h != null && a != null ? (a / total * 100) + '%' : '50%' }}/></div>
                    </div>
                  })
                })()}
              </div> : !insightLoading && !insightError && <p className="match-centre-stat-note">Possession, shots, corners and other provider statistics will appear when verified data is available.</p>}
            </section>
          </div>}
        </section>
      </>}
  </section>

  const renderHomeMatchCard = (match: MatchRow) => {
    const home = teamById.get(match.home_team_id)
    const away = teamById.get(match.away_team_id)
    const hasScore = match.home_score !== null && match.away_score !== null
    return <article className={`live-score-card home-match-card ${match.status === 'live' ? 'is-live' : ''}`} key={match.id}>
      <button type="button" className="live-score-card-trigger" aria-label={`Open match centre: ${home?.name ?? 'Home team'} versus ${away?.name ?? 'Away team'}, ${statusLabel(match)}`} onClick={() => onMatchSelect?.(match.id)}>
        <div className="live-score-card-top">
          <span className={match.status === 'live' ? 'live-score-status live' : 'live-score-status'}>{match.status === 'live' && <i/>}{statusLabel(match)}</span>
          <span className="home-match-competition">{competitionById.get(match.competition_id)?.name ?? 'Football'}</span>
        </div>
        <div className="live-score-teams">
          <div className="live-score-team"><TeamCrest key={home?.id ?? 'home'} team={home}/><b>{home?.name ?? 'Home team'}</b></div>
          <div className={match.status === 'live' ? 'live-score-number live' : 'live-score-number'}>{hasScore ? <><strong>{match.home_score}</strong><em>:</em><strong>{match.away_score}</strong></> : <span className="live-score-vs">VS</span>}</div>
          <div className="live-score-team away"><TeamCrest key={away?.id ?? 'away'} team={away}/><b>{away?.name ?? 'Away team'}</b></div>
        </div>
        <div className="live-score-card-bottom">
          <span><Clock3 size={12}/>{match.status === 'scheduled' ? kickoffLabel(match.kickoff_at) : 'LIVE'}</span>
          <span className="home-match-date">{new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Yangon', day: 'numeric', month: 'short' }).format(new Date(match.kickoff_at))}</span>
        </div>
      </button>
    </article>
  }

  if (compact) return <section className="live-scores compact home-match-sections" aria-label="Live and upcoming matches">
    {loading ? <div className="live-scores-empty"><Activity size={22}/><b>Loading match data…</b><p>Fetching verified fixtures and live scores.</p></div>
      : error ? <div className="live-scores-empty"><b>Match data unavailable</b><p>{error}</p><button type="button" onClick={() => void load(true)}>Try again</button></div>
      : <>
        {homeLiveMatches.length > 0 && <section className="home-match-section" aria-labelledby="home-live-heading">
          <div className="home-match-heading"><div><span className="eyebrow">HAPPENING NOW</span><h2 id="home-live-heading">Live Now <span className="home-live-indicator"><i/> LIVE</span></h2></div></div>
          <div className="home-match-list">{homeLiveMatches.map(renderHomeMatchCard)}</div>
          <button type="button" className="home-section-cta" onClick={onViewAllLive}>View All Live Matches <ChevronRight size={16}/></button>
        </section>}
        <section className="home-match-section" aria-labelledby="home-upcoming-heading">
          <div className="home-match-heading"><div><span className="eyebrow">WHAT'S NEXT</span><h2 id="home-upcoming-heading">Upcoming Matches</h2></div></div>
          {homeUpcomingMatches.length > 0
            ? <div className="home-match-list">{homeUpcomingMatches.map(renderHomeMatchCard)}</div>
            : <div className="home-upcoming-empty"><CalendarDays size={19}/><span>No upcoming fixtures are available right now.</span></div>}
          <button type="button" className="home-section-cta" onClick={onViewMore}>View More <ChevronRight size={16}/></button>
        </section>
      </> }
  </section>

  return <section className={compact ? 'live-scores compact' : 'live-scores'}>
    {!compact && <div className="live-scores-heading">
      <div>{teamFilterId&&<span className="eyebrow">ALL TEAMS · TEAM MATCHES</span>}<span className="eyebrow">{teamFilterId?'TEAM FIXTURES':'MATCH CENTRE'}</span><h2>{teamFilterId ? (teamById.get(teamFilterId)?.name ?? 'Team') + ' matches' : 'Football, at a glance.'}</h2><p>{teamFilterId ? 'Recent results and upcoming fixtures for this club · Myanmar Time (MMT)' : 'Live scores, fixtures and results · Myanmar Time (MMT)'}</p></div>
      <div className="live-scores-heading-actions">{teamFilterId&&<button type="button" onClick={onBack}><ArrowLeft size={14}/> All Teams</button>}<button type="button" onClick={() => void load(true)} disabled={refreshing}><RefreshCw size={14} className={refreshing ? 'spin' : ''}/>{refreshing ? 'Refreshing…' : 'Refresh'}</button></div>
    </div>}
    {!compact && !loading && !error && matches.length > 0 && <>
      <div className="match-date-rail" aria-label="Filter matches by date">
        <button type="button" className={selectedDate === null ? 'selected' : ''} onClick={() => setSelectedDate(null)}>All</button>
        {dateOptions.map(option => <button type="button" key={option.key} className={selectedDate === option.key ? 'selected' : ''} onClick={() => setSelectedDate(option.key)}>{option.label}</button>)}
      </div>
      <div className="match-filter-rail" aria-label="Filter match status">
        {([{key:'all',label:'All matches'},{key:'live',label:'Live',count:liveCount},{key:'upcoming',label:'Upcoming'},{key:'results',label:'Results'}] as const).map(item =>
          <button type="button" key={item.key} className={filter === item.key ? 'selected' : ''} onClick={() => setFilter(item.key)}>
            {item.label}{'count' in item && item.count ? <span>{item.count}</span> : null}
          </button>
        )}
      </div>
    </>}
    {loading ? <div className="live-scores-empty"><Activity size={22}/><b>Loading match data…</b></div>
      : error ? <div className="live-scores-empty"><b>Match data unavailable</b><p>{error}</p><button type="button" onClick={() => void load(true)}>Try again</button></div>
      : visibleGroups.length === 0 ? <div className="live-scores-empty"><CalendarDays size={22}/><b>{teamFilterId ? 'No fixtures found for this team in the current match window' : matches.length ? 'No matches in this view' : 'No matches synced yet'}</b><p>{teamFilterId ? 'Team fixtures currently include recent matches and upcoming matches in the synced schedule. Try again after the next fixture sync.' : matches.length ? 'Try another date or match filter to see more fixtures and results.' : 'Once the football data provider syncs fixtures, live scores and upcoming matches will appear here.'}</p>{!compact && <button type="button" onClick={() => { setSelectedDate(null); setFilter('all') }}>{teamFilterId?'Clear date and status filters':'Show all matches'}</button>}</div>
      : <div className="live-score-groups">{visibleGroups.map(([competitionName, groupMatches]) => <section className="live-score-group" key={competitionName}>
        <div className="live-score-group-heading"><div><span className="competition-mark">◆</span><b>{competitionName}</b></div><span>{groupMatches.length} {groupMatches.length === 1 ? 'MATCH' : 'MATCHES'}</span></div>
        <div className="live-score-list">{groupMatches.map(match => {
          const home = teamById.get(match.home_team_id)
          const away = teamById.get(match.away_team_id)
          const hasScore = match.home_score !== null && match.away_score !== null
          return <article className={`live-score-card ${match.status === 'live' ? 'is-live' : ''}`} key={match.id}>
            <button type="button" className="live-score-card-trigger" aria-label={'Open match centre: ' + (home?.name ?? 'Home team') + ' versus ' + (away?.name ?? 'Away team') + ', ' + statusLabel(match)} onClick={() => onMatchSelect?.(match.id)}>
              <div className="live-score-card-top"><span className={match.status === 'live' ? 'live-score-status live' : 'live-score-status'}>{match.status === 'live' && <i/>}{statusLabel(match)}</span><span className="live-score-date">{new Intl.DateTimeFormat('en-GB', { timeZone:'Asia/Yangon', day:'numeric', month:'short' }).format(new Date(match.kickoff_at))}</span></div>
              <div className="live-score-teams">
                <div className="live-score-team"><TeamCrest key={home?.id ?? 'home'} team={home}/><b>{home?.name ?? 'Home team'}</b></div>
                <div className={match.status === 'live' ? 'live-score-number live' : 'live-score-number'}>{hasScore ? <><strong>{match.home_score}</strong><em>:</em><strong>{match.away_score}</strong></> : <span className="live-score-vs">VS</span>}</div>
                <div className="live-score-team away"><TeamCrest key={away?.id ?? 'away'} team={away}/><b>{away?.name ?? 'Away team'}</b></div>
              </div>
              <div className="live-score-card-bottom"><span><Clock3 size={12}/>{match.status === 'scheduled' ? kickoffLabel(match.kickoff_at) : match.status === 'live' ? 'LIVE' : match.status === 'finished' ? 'Match finished' : statusLabel(match)}</span><span className="match-centre-prompt">View match <ChevronDown size={13}/></span></div>
            </button>
          </article>
        })}</div>
      </section>)}</div>}
  </section>
}
