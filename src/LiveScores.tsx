import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { RefreshCw, CalendarDays, Activity, ChevronDown, Clock3, ArrowLeft, Goal, ShieldAlert, ArrowLeftRight, CircleDot, Flag } from 'lucide-react'
import { supabase } from './supabase'
import { footballImageSrc } from './footballImages'

type MatchRow = {
  id: string
  kickoff_at: string
  status: 'scheduled' | 'live' | 'finished' | 'postponed' | 'cancelled'
  home_score: number | null
  away_score: number | null
  elapsed_minute: number | null
  last_synced_at: string | null
  competition_id: string
  home_team_id: string
  away_team_id: string
}
type TeamRow = { id: string; name: string; crest_url: string | null; country: string | null }
type CompetitionRow = { id: string; name: string; country: string | null }
type MatchEventRow = { id: string; match_id: string; event_type: string; minute: number | null; added_time: number | null; team_id: string | null; player_name: string | null; related_player_name: string | null; detail: string | null; data_provider: string | null; provider_event_id: string | null }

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
const isFreshLive = (match: MatchRow, now = Date.now()) => {
  if (match.status !== 'live' || !match.last_synced_at) return false
  const syncedAt = new Date(match.last_synced_at).getTime()
  const kickoffAt = new Date(match.kickoff_at).getTime()
  return Number.isFinite(syncedAt) && Number.isFinite(kickoffAt)
    && now - syncedAt <= 3 * 60 * 60_000
    && syncedAt <= now + 5 * 60_000
    && kickoffAt <= now + 3 * 60 * 60_000
}
const statusLabel = (match: MatchRow) => {
  if (match.status === 'live' && !isFreshLive(match)) return 'STATUS DELAYED'
  if (match.status === 'live') return match.elapsed_minute == null ? 'LIVE NOW' : `LIVE · ${match.elapsed_minute}'`
  if (match.status === 'finished') return 'FULL TIME'
  if (match.status === 'postponed') return 'POSTPONED'
  if (match.status === 'cancelled') return 'CANCELLED'
  return kickoffLabel(match.kickoff_at)
}
function eventMeta(eventType: string) {
  switch (eventType) {
    case 'goal': return { label: 'Goal', icon: Goal, tone: 'goal' }
    case 'own_goal': return { label: 'Own goal', icon: Goal, tone: 'goal' }
    case 'penalty_goal': return { label: 'Penalty scored', icon: Goal, tone: 'goal' }
    case 'penalty_missed': return { label: 'Penalty missed', icon: ShieldAlert, tone: 'warning' }
    case 'yellow_card': return { label: 'Yellow card', icon: ShieldAlert, tone: 'yellow' }
    case 'second_yellow': return { label: 'Second yellow card', icon: ShieldAlert, tone: 'yellow' }
    case 'red_card': return { label: 'Red card', icon: ShieldAlert, tone: 'red' }
    case 'substitution': return { label: 'Substitution', icon: ArrowLeftRight, tone: 'neutral' }
    case 'var': return { label: 'VAR review', icon: CircleDot, tone: 'neutral' }
    case 'kickoff': return { label: 'Kick-off', icon: Flag, tone: 'neutral' }
    case 'half_time': return { label: 'Half-time', icon: Flag, tone: 'neutral' }
    case 'full_time': return { label: 'Full-time', icon: Flag, tone: 'neutral' }
    default: return { label: eventType.replace(/_/g, ' '), icon: Activity, tone: 'neutral' }
  }
}

const dateLabel = (offset: number) => {
  if (offset === 0) return 'Today'
  if (offset === 1) return 'Tomorrow'
  if (offset === -1) return 'Yesterday'
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Yangon', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${dateOffsetKey(offset)}T12:00:00+06:30`))
}

export function LiveScores({ compact = false, selectedMatchId = null, onMatchSelect, onBack }: { compact?: boolean; selectedMatchId?: string | null; onMatchSelect?: (matchId: string) => void; onBack?: () => void }) {
  const [matches, setMatches] = useState<MatchRow[]>([])
  const [teams, setTeams] = useState<TeamRow[]>([])
  const [competitions, setCompetitions] = useState<CompetitionRow[]>([])
  const [events, setEvents] = useState<MatchEventRow[]>([])
  const [eventLoading, setEventLoading] = useState(false)
  const [eventError, setEventError] = useState('')
  const [eventReloadKey, setEventReloadKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [activePanel, setActivePanel] = useState<MatchPanel>('overview')
  const [filter, setFilter] = useState<MatchFilter>('all')
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const activeLoad = useRef<AbortController | null>(null)
  const activeEventLoad = useRef<AbortController | null>(null)

  useEffect(() => {
    setActivePanel('overview')
    activeEventLoad.current?.abort()
    setEvents([])
    setEventError('')
    if (!selectedMatchId) {
      setEventLoading(false)
      return
    }
    if (!supabase) {
      setEventLoading(false)
      setEventError('The match event feed is not connected.')
      return
    }
    const controller = new AbortController()
    activeEventLoad.current = controller
    setEventLoading(true)
    void supabase.from('match_events')
      .select('id,match_id,event_type,minute,added_time,team_id,player_name,related_player_name,detail,data_provider,provider_event_id')
      .eq('match_id', selectedMatchId)
      .order('minute', { ascending: true, nullsFirst: false })
      .order('added_time', { ascending: true, nullsFirst: false })
      .abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (controller.signal.aborted || activeEventLoad.current !== controller) return
        if (error) {
          setEvents([])
          setEventError('We could not load the verified event feed. Please try again.')
        } else {
          setEvents((data ?? []) as MatchEventRow[])
        }
        setEventLoading(false)
      }, () => {
        if (!controller.signal.aborted && activeEventLoad.current === controller) {
          setEvents([])
          setEventError('We could not load the verified event feed. Please try again.')
          setEventLoading(false)
        }
      })
    return () => {
      controller.abort()
      if (activeEventLoad.current === controller) activeEventLoad.current = null
    }
  }, [selectedMatchId, eventReloadKey])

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
      const to = new Date(now + 7 * 86400000).toISOString()
      const rows: MatchRow[] = []
      const pageSize = 1000
      for (let page = 0; ; page++) {
        const { data: matchData, error: matchError } = await client.from('matches')
          .select('id,kickoff_at,status,home_score,away_score,elapsed_minute,last_synced_at,competition_id,home_team_id,away_team_id')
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
    const interval = window.setInterval(() => { void load() }, 60000)
    return () => {
      window.clearInterval(interval)
      activeLoad.current?.abort()
    }
  }, [load])

  const teamById = useMemo(() => new Map(teams.map(team => [team.id, team])), [teams])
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
      if (selectedDate && dateKey(match.kickoff_at) !== selectedDate) return false
      if (filter === 'live') return isFreshLive(match)
      if (filter === 'upcoming') return match.status === 'scheduled'
      if (filter === 'results') return match.status === 'finished'
      return true
    }).sort((a, b) => {
      const priority = (match: MatchRow) => isFreshLive(match) ? 0 : match.status === 'scheduled' ? 1 : match.status === 'finished' ? 2 : 3
      const difference = priority(a) - priority(b)
      if (difference) return difference
      return a.status === 'finished' ? new Date(b.kickoff_at).getTime() - new Date(a.kickoff_at).getTime() : new Date(a.kickoff_at).getTime() - new Date(b.kickoff_at).getTime()
    })
  }, [matches, filter, selectedDate])

  const groups = useMemo(() => {
    const grouped = new Map<string, MatchRow[]>()
    for (const match of filtered) {
      const name = competitionById.get(match.competition_id)?.name ?? 'Other matches'
      grouped.set(name, [...(grouped.get(name) ?? []), match])
    }
    return [...grouped.entries()]
  }, [filtered, competitionById])
  const visibleGroups = compact ? groups.map(([name, rows]) => [name, rows.slice(0, 5)] as [string, MatchRow[]]).filter(([, rows]) => rows.length) : groups
  const liveCount = matches.filter(match => isFreshLive(match)).length
  const dateOptions = [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7].map(offset => ({ key: dateOffsetKey(offset), label: dateLabel(offset) }))

  const selectedMatch = selectedMatchId ? matches.find(match => match.id === selectedMatchId) : null
  const selectedHome = selectedMatch ? teamById.get(selectedMatch.home_team_id) : undefined
  const selectedAway = selectedMatch ? teamById.get(selectedMatch.away_team_id) : undefined
  const selectedEvents = selectedMatch ? eventsByMatch.get(selectedMatch.id) ?? [] : []
  const verifiedEvents = selectedEvents.filter(event => event.data_provider?.trim() && event.provider_event_id?.trim())
  const selectedHasScore = !!selectedMatch && selectedMatch.home_score !== null && selectedMatch.away_score !== null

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
              <small className={`match-centre-status ${selectedMatch.status === 'live' && !isFreshLive(selectedMatch) ? 'status-delayed' : `status-${selectedMatch.status}`}`}>{statusLabel(selectedMatch)}</small>
              <span className="match-broadcast-state"><span className="broadcast-state-dot"/>{selectedMatch.status === 'finished' ? 'Match ended' : 'Official broadcast unavailable'}</span>
            </div>
            <div className="match-centre-side"><TeamCrest key={selectedAway?.id ?? 'away'} team={selectedAway}/><b>{selectedAway?.name ?? 'Away team'}</b></div>
          </div>
          <div className="match-centre-tabs" role="tablist" aria-label="Match centre sections">
            {([{key:'overview',label:'Overview'},{key:'lineup',label:'Line Up'},{key:'h2h',label:'H2H'},{key:'prediction',label:'Prediction'},{key:'stats',label:'Stats'}] as const).map(tab =>
              <button type="button" role="tab" aria-selected={activePanel === tab.key} className={activePanel === tab.key ? 'active' : ''} key={tab.key} onClick={() => setActivePanel(tab.key)}>{tab.label}</button>
            )}
          </div>
          {activePanel === 'overview' && <div className="match-centre-overview">
            <section className="match-centre-timeline-section" aria-label="Match timeline">
              <div className="match-centre-timeline-heading">
                <div><span>MATCH UPDATES</span><h3>Match timeline</h3><p>Goals, cards and substitutions from verified match data</p></div>
                <span className="match-centre-event-count">{verifiedEvents.length ? `${verifiedEvents.length} ${verifiedEvents.length === 1 ? 'EVENT' : 'EVENTS'}` : 'NO EVENTS'}</span>
              </div>
              {eventLoading ? <div className="match-centre-empty match-centre-empty-compact"><Activity size={18}/><div><b>Loading verified match updates…</b><span>Checking the official event feed for this match.</span></div></div>
                : eventError ? <div className="match-centre-empty match-centre-empty-compact"><Activity size={18}/><div><b>Match updates could not be loaded</b><span>{eventError}</span><button type="button" className="match-event-retry" onClick={() => setEventReloadKey(key => key + 1)}>Try again</button></div></div>
                : verifiedEvents.length > 0 ? <ol className="match-event-timeline">{verifiedEvents.map(event => {
                  const meta = eventMeta(event.event_type)
                  const EventIcon = meta.icon
                  const eventTeam = event.team_id ? teamById.get(event.team_id) : undefined
                  const isHome = event.team_id === selectedMatch.home_team_id
                  const minuteLabel = event.minute == null ? '—' : String(event.minute) + (event.added_time != null && event.added_time > 0 ? '+' + event.added_time : '') + "'"
                  const detailLabel = event.detail && event.detail.toLowerCase() !== meta.label.toLowerCase() ? event.detail : ''
                  return <li className={'match-event-item tone-' + meta.tone} key={event.id}>
                    <time className="match-event-minute">{minuteLabel}</time>
                    <span className="match-event-icon" aria-hidden="true"><EventIcon size={16}/></span>
                    <div className="match-event-copy">
                      <div className="match-event-title"><b>{meta.label}</b>{eventTeam ? <small className={'match-event-team ' + (isHome ? 'home' : 'away')}>{eventTeam.name}</small> : null}</div>
                      {event.player_name ? <span>{event.player_name}</span> : null}
                      {event.related_player_name ? <span>Assist: {event.related_player_name}</span> : null}
                      {detailLabel ? <span>{detailLabel}</span> : null}
                      <small className="match-event-source">Verified · {event.data_provider}</small>
                    </div>
                  </li>
                })}</ol>
                : <div className="match-centre-empty match-centre-empty-compact"><Activity size={18}/><div><b>No verified match events recorded</b><span>Only provider-linked events are shown here. New verified updates will appear when the feed supplies them.</span></div></div>}
            </section>
          </div>}
          {activePanel === 'lineup' && <div className="match-centre-tab-content"><div className="match-centre-empty"><Activity size={18}/><b>Lineups are not available yet</b><span>Starting XI, substitutes and formations will appear here when verified lineup data is connected.</span></div></div>}
          {activePanel === 'h2h' && <div className="match-centre-tab-content"><div className="match-centre-empty"><Activity size={18}/><b>Head-to-head data is not available yet</b><span>Previous meetings between these teams will appear here when historical match data is connected.</span></div></div>}
          {activePanel === 'prediction' && <div className="match-centre-prediction"><div className="prediction-coming-soon"><span>GOALSTREAM INSIGHTS</span><b>Match predictions are not available yet.</b><p>We’ll show probabilities only when a verified prediction model and its data source are connected. No guessed percentages.</p></div></div>}
          {activePanel === 'stats' && <div className="match-centre-tab-content"><div className="match-centre-empty"><Activity size={18}/><b>Match statistics are not available yet</b><span>Possession, shots, corners and other statistics will appear here when verified match data is available.</span></div></div>}
        </section>
      </>}
  </section>

  return <section className={compact ? 'live-scores compact' : 'live-scores'}>
    {!compact && <div className="live-scores-heading">
      <div><span className="eyebrow">MATCH CENTRE</span><h2>Football, at a glance.</h2><p>Live scores, fixtures and results · Myanmar Time (MMT)</p></div>
      <button type="button" onClick={() => void load(true)} disabled={refreshing}><RefreshCw size={14} className={refreshing ? 'spin' : ''}/>{refreshing ? 'Refreshing…' : 'Refresh'}</button>
    </div>}
    {!compact && !loading && !error && matches.length > 0 && <>
      <div className="match-date-rail" aria-label="Filter matches by date">
        <button type="button" className={selectedDate === null ? 'selected' : ''} onClick={() => setSelectedDate(null)}>All dates</button>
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
      : visibleGroups.length === 0 ? <div className="live-scores-empty"><CalendarDays size={22}/><b>{matches.length ? 'No matches in this view' : 'No matches synced yet'}</b><p>{matches.length ? 'Try another date or match filter to see more fixtures and results.' : 'Once the football data provider syncs fixtures, live scores and upcoming matches will appear here.'}</p>{!compact && <button type="button" onClick={() => { setSelectedDate(null); setFilter('all') }}>Show all matches</button>}</div>
      : <div className="live-score-groups">{visibleGroups.map(([competitionName, groupMatches]) => <section className="live-score-group" key={competitionName}>
        <div className="live-score-group-heading"><div><span className="competition-mark">◆</span><b>{competitionName}</b></div><span>{groupMatches.length} {groupMatches.length === 1 ? 'MATCH' : 'MATCHES'}</span></div>
        <div className="live-score-list">{groupMatches.map(match => {
          const home = teamById.get(match.home_team_id)
          const away = teamById.get(match.away_team_id)
          const hasScore = match.home_score !== null && match.away_score !== null
          const confirmedLive = isFreshLive(match)
          return <article className={`live-score-card ${confirmedLive ? 'is-live' : ''}`} key={match.id}>
            <button type="button" className="live-score-card-trigger" aria-label={'Open match centre: ' + (home?.name ?? 'Home team') + ' versus ' + (away?.name ?? 'Away team') + ', ' + statusLabel(match)} onClick={() => onMatchSelect?.(match.id)}>
              <div className="live-score-card-top"><span className={confirmedLive ? 'live-score-status live' : `live-score-status ${match.status === 'live' ? 'delayed' : ''}`}>{confirmedLive && <i/>}{statusLabel(match)}</span><span className="live-score-date">{new Intl.DateTimeFormat('en-GB', { timeZone:'Asia/Yangon', day:'numeric', month:'short' }).format(new Date(match.kickoff_at))}</span></div>
              <div className="live-score-teams">
                <div className="live-score-team"><TeamCrest key={home?.id ?? 'home'} team={home}/><b>{home?.name ?? 'Home team'}</b></div>
                <div className={confirmedLive ? 'live-score-number live' : 'live-score-number'}>{hasScore ? <><strong>{match.home_score}</strong><em>:</em><strong>{match.away_score}</strong></> : <span className="live-score-vs">VS</span>}</div>
                <div className="live-score-team away"><TeamCrest key={away?.id ?? 'away'} team={away}/><b>{away?.name ?? 'Away team'}</b></div>
              </div>
              <div className="live-score-card-bottom"><span><Clock3 size={12}/>{match.status === 'scheduled' ? kickoffLabel(match.kickoff_at) : confirmedLive ? 'In progress' : match.status === 'live' ? 'Awaiting provider refresh' : match.status === 'finished' ? 'Match finished' : statusLabel(match)}</span><span className="match-centre-prompt">View match <ChevronDown size={13}/></span></div>
            </button>
          </article>
        })}</div>
      </section>)}</div>}
  </section>
}
