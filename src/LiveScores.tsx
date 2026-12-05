import { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshCw, CalendarDays, Activity } from 'lucide-react'
import { supabase } from './supabase'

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
}
type TeamRow = { id: string; name: string; crest_url: string | null; country: string | null }
type CompetitionRow = { id: string; name: string; country: string | null }
type MatchEventRow = { id: string; match_id: string; event_type: string; minute: number | null; added_time: number | null; team_id: string | null; player_name: string | null; related_player_name: string | null; detail: string | null }

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map(part => part[0] ?? '').join('').toUpperCase()
const kickoffLabel = (value: string) => new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Yangon', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true
}).format(new Date(value))
const statusLabel = (match: MatchRow) => {
  if (match.status === 'live') return match.elapsed_minute == null ? 'LIVE' : `LIVE · ${match.elapsed_minute}'`
  if (match.status === 'finished') return 'FULL TIME'
  if (match.status === 'postponed') return 'POSTPONED'
  if (match.status === 'cancelled') return 'CANCELLED'
  return kickoffLabel(match.kickoff_at)
}

export function LiveScores({ compact = false }: { compact?: boolean }) {
  const [matches, setMatches] = useState<MatchRow[]>([])
  const [teams, setTeams] = useState<TeamRow[]>([])
  const [competitions, setCompetitions] = useState<CompetitionRow[]>([])
  const [events, setEvents] = useState<MatchEventRow[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [expandedMatchId, setExpandedMatchId] = useState<string | null>(null)
  const [activeMatchPanel, setActiveMatchPanel] = useState<'details' | 'prediction'>('details')

  const load = useCallback(async (manual = false) => {
    if (!supabase) { setError('GoalStream database is not configured.'); setLoading(false); return }
    if (manual) setRefreshing(true)
    try {
      const now = Date.now()
      const from = new Date(now - 7 * 86400000).toISOString()
      const to = new Date(now + 30 * 86400000).toISOString()
      const { data: matchData, error: matchError } = await supabase.from('matches')
        .select('id,kickoff_at,status,home_score,away_score,elapsed_minute,competition_id,home_team_id,away_team_id')
        .gte('kickoff_at', from).lte('kickoff_at', to).order('kickoff_at', { ascending: true }).limit(150)
      if (matchError) throw matchError
      const rows = (matchData ?? []) as MatchRow[]
      const teamIds = [...new Set(rows.flatMap(row => [row.home_team_id, row.away_team_id]))]
      const competitionIds = [...new Set(rows.map(row => row.competition_id))]
      const [teamResult, competitionResult] = await Promise.all([
        teamIds.length ? supabase.from('teams').select('id,name,crest_url,country').in('id', teamIds) : Promise.resolve({ data: [], error: null }),
        competitionIds.length ? supabase.from('competitions').select('id,name,country').in('id', competitionIds) : Promise.resolve({ data: [], error: null })
      ])
      if (teamResult.error) throw teamResult.error
      if (competitionResult.error) throw competitionResult.error
      const eventResult = rows.length
        ? await supabase.from('match_events')
            .select('id,match_id,event_type,minute,added_time,team_id,player_name,related_player_name,detail')
            .in('match_id', rows.map(row => row.id))
        : { data: [], error: null }
      if (eventResult.error) throw eventResult.error
      setMatches(rows)
      setTeams((teamResult.data ?? []) as TeamRow[])
      setCompetitions((competitionResult.data ?? []) as CompetitionRow[])
      setEvents((eventResult.data ?? []) as MatchEventRow[])
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load match data.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void load()
    const interval = window.setInterval(() => { void load() }, 60000)
    return () => window.clearInterval(interval)
  }, [load])

  const teamById = useMemo(() => new Map(teams.map(team => [team.id, team])), [teams])
  const competitionById = useMemo(() => new Map(competitions.map(competition => [competition.id, competition])), [competitions])
  const eventsByMatch = useMemo(() => {
    const grouped = new Map<string, MatchEventRow[]>()
    for (const event of events) grouped.set(event.match_id, [...(grouped.get(event.match_id) ?? []), event])
    return grouped
  }, [events])
  const ordered = useMemo(() => [...matches].sort((a, b) => {
    const priority = (status: MatchRow['status']) => status === 'live' ? 0 : status === 'scheduled' ? 1 : status === 'finished' ? 2 : 3
    const difference = priority(a.status) - priority(b.status)
    if (difference) return difference
    return a.status === 'finished' ? new Date(b.kickoff_at).getTime() - new Date(a.kickoff_at).getTime() : new Date(a.kickoff_at).getTime() - new Date(b.kickoff_at).getTime()
  }), [matches])
  const visible = compact ? ordered.slice(0, 5) : ordered

  return <section className={compact ? 'live-scores compact' : 'live-scores'}>
    {!compact && <div className="live-scores-heading"><div><span className="eyebrow">MATCH CENTRE</span><h2>Live Scores & Upcoming Matches</h2><p>Times shown in Myanmar Time (MMT).</p></div><button type="button" onClick={() => void load(true)} disabled={refreshing}><RefreshCw size={14} className={refreshing ? 'spin' : ''}/>{refreshing ? 'Refreshing…' : 'Refresh'}</button></div>}
    {loading ? <div className="live-scores-empty"><Activity size={22}/><b>Loading match data…</b></div>
      : error ? <div className="live-scores-empty"><b>Match data unavailable</b><p>{error}</p><button type="button" onClick={() => void load(true)}>Try again</button></div>
      : visible.length === 0 ? <div className="live-scores-empty"><CalendarDays size={22}/><b>No upcoming matches synced yet</b><p>Once the API-Football key is connected and an administrator syncs upcoming matches, live scores and upcoming matches will appear here.</p></div>
      : <div className="live-score-list">{visible.map(match => {
        const home = teamById.get(match.home_team_id)
        const away = teamById.get(match.away_team_id)
        const competition = competitionById.get(match.competition_id)
        const hasScore = match.home_score !== null && match.away_score !== null
        return <article className="live-score-card" key={match.id}>
          <div className="live-score-meta"><span>{competition?.name ?? 'Football'}</span><span className={match.status === 'live' ? 'live-score-status live' : 'live-score-status'}>{statusLabel(match)}</span></div>
          <div className="live-score-teams">
            <div className="live-score-team">{home?.crest_url ? <img src={home.crest_url} alt="" loading="lazy"/> : <span className="live-score-crest">{initials(home?.name ?? 'Home')}</span>}<b>{home?.name ?? 'Home team'}</b></div>
            <div className={match.status === 'live' ? 'live-score-number live' : 'live-score-number'}>{hasScore ? `${match.home_score} – ${match.away_score}` : 'vs'}</div>
            <div className="live-score-team away">{away?.crest_url ? <img src={away.crest_url} alt="" loading="lazy"/> : <span className="live-score-crest">{initials(away?.name ?? 'Away')}</span>}<b>{away?.name ?? 'Away team'}</b></div>
          </div>
          <div className="match-action-row" aria-label="Match actions">
            <button
              type="button"
              className={`match-action-button ${expandedMatchId === match.id && activeMatchPanel === 'details' ? 'active' : ''}`}
              aria-expanded={expandedMatchId === match.id && activeMatchPanel === 'details'}
              onClick={() => {
                setActiveMatchPanel('details')
                setExpandedMatchId(current => current === match.id && activeMatchPanel === 'details' ? null : match.id)
              }}
            >View Match Details</button>
            <button
              type="button"
              className={`match-action-button prediction ${expandedMatchId === match.id && activeMatchPanel === 'prediction' ? 'active' : ''}`}
              aria-expanded={expandedMatchId === match.id && activeMatchPanel === 'prediction'}
              onClick={() => {
                setActiveMatchPanel('prediction')
                setExpandedMatchId(current => current === match.id && activeMatchPanel === 'prediction' ? null : match.id)
              }}
            >Prediction</button>
          </div>
          {expandedMatchId === match.id && <section className="match-detail-panel" aria-label={`${activeMatchPanel === 'details' ? 'Match details' : 'Prediction'}: ${home?.name ?? 'Home'} vs ${away?.name ?? 'Away'}`}>
            <div className="match-detail-heading">
              <span className="prediction-kicker">{activeMatchPanel === 'details' ? 'MATCH CENTRE' : 'MATCH PREDICTION'}</span>
              <h3>{activeMatchPanel === 'details' ? 'Match Details' : 'Prediction'}</h3>
            </div>
            {activeMatchPanel === 'details' && <>
              <div className="match-detail-summary"><span>{home?.name ?? 'Home'}</span><b>{hasScore ? `${match.home_score} – ${match.away_score}` : 'vs'}</b><span>{away?.name ?? 'Away'}</span><small>{statusLabel(match)}</small></div>
              {(eventsByMatch.get(match.id)?.length ?? 0) > 0 && <details className="live-score-events" open>
              <summary>Match events ({eventsByMatch.get(match.id)?.length})</summary>
              <ol>{eventsByMatch.get(match.id)?.map(event => {
                const eventTeam = event.team_id ? teamById.get(event.team_id)?.name : null
                const eventTime = event.minute == null ? '' : `${event.minute}${event.added_time ? `+${event.added_time}` : ''}'`
                return <li key={event.id}>
                  <time>{eventTime}</time>
                  <span><b>{event.event_type}</b>{event.detail ? ` · ${event.detail}` : ''}{event.player_name ? ` — ${event.player_name}` : ''}{event.related_player_name ? ` (Assist: ${event.related_player_name})` : ''}{eventTeam ? ` · ${eventTeam}` : ''}</span>
                </li>
              })}</ol>
              </details>}
            </>}
            {activeMatchPanel === 'prediction' && <>
            <div className="prediction-section">
              <div className="prediction-section-title"><b>Match Winner (1X2)</b><span>Probability</span></div>
              <div className="prediction-outcomes three">
                <div><small>HOME</small><b>—</b><span>{home?.name ?? 'Home'}</span></div>
                <div><small>DRAW</small><b>—</b><span>Draw</span></div>
                <div><small>AWAY</small><b>—</b><span>{away?.name ?? 'Away'}</span></div>
              </div>
            </div>
            <div className="prediction-grid">
              <div className="prediction-section"><div className="prediction-section-title"><b>Over / Under Goals</b></div><div className="prediction-pair"><span>Over 2.5 <b>—</b></span><span>Under 2.5 <b>—</b></span></div></div>
              <div className="prediction-section"><div className="prediction-section-title"><b>Both Teams to Score</b></div><div className="prediction-pair"><span>Yes <b>—</b></span><span>No <b>—</b></span></div></div>
              <div className="prediction-section"><div className="prediction-section-title"><b>Double Chance</b></div><div className="prediction-pair"><span>1X <b>—</b></span><span>12 <b>—</b></span><span>X2 <b>—</b></span></div></div>
              <div className="prediction-section"><div className="prediction-section-title"><b>Correct Score</b></div><div className="correct-score-placeholder">— : —</div></div>
            </div>
            <p className="prediction-unavailable">Predictions unavailable · verified data source not connected.</p>
            </>}
          </section>}
        </article>
      })}</div>}
  </section>
}
