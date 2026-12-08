import { Activity, ArrowLeftRight, CircleAlert, Flag, Goal, ShieldAlert, Video } from 'lucide-react'
import type { ComponentType } from 'react'
import './MatchTimeline.css'

export type MatchTimelineEvent = {
  id: string
  match_id: string
  event_type: string
  minute: number | null
  added_time: number | null
  team_id: string | null
  player_name: string | null
  related_player_name: string | null
  detail: string | null
}

type Props = {
  events: MatchTimelineEvent[]
  teamNameById: ReadonlyMap<string, string>
}

const eventPresentation: Record<string, { label: string; Icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }> }> = {
  goal: { label: 'Goal', Icon: Goal },
  own_goal: { label: 'Own goal', Icon: Goal },
  penalty_goal: { label: 'Penalty scored', Icon: Goal },
  penalty_missed: { label: 'Penalty missed', Icon: CircleAlert },
  yellow_card: { label: 'Yellow card', Icon: ShieldAlert },
  red_card: { label: 'Red card', Icon: ShieldAlert },
  second_yellow: { label: 'Second yellow card', Icon: ShieldAlert },
  substitution: { label: 'Substitution', Icon: ArrowLeftRight },
  var: { label: 'VAR review', Icon: Video },
  kickoff: { label: 'Kick-off', Icon: Flag },
  half_time: { label: 'Half-time', Icon: Flag },
  full_time: { label: 'Full-time', Icon: Flag },
}

function eventMinute(event: MatchTimelineEvent) {
  if (event.minute == null) return '—'
  return `${event.minute}${event.added_time ? `+${event.added_time}` : ''}'`
}

function eventPeople(event: MatchTimelineEvent) {
  if (event.event_type === 'substitution') {
    const parts = []
    if (event.player_name) parts.push(`On: ${event.player_name}`)
    if (event.related_player_name) parts.push(`Off: ${event.related_player_name}`)
    return parts.join(' · ')
  }
  const parts = []
  if (event.player_name) parts.push(event.player_name)
  if (event.event_type === 'goal' && event.related_player_name) parts.push(`Assist: ${event.related_player_name}`)
  else if (event.related_player_name) parts.push(event.related_player_name)
  return parts.join(' · ')
}

export function MatchTimeline({ events, teamNameById }: Props) {
  const orderedEvents = [...events].sort((a, b) => {
    const minuteDifference = (a.minute ?? Number.MAX_SAFE_INTEGER) - (b.minute ?? Number.MAX_SAFE_INTEGER)
    return minuteDifference || (a.added_time ?? 0) - (b.added_time ?? 0) || a.id.localeCompare(b.id)
  })

  if (!orderedEvents.length) {
    return <div className="match-centre-empty match-centre-empty-compact">
      <Activity size={18}/>
      <div><b>No match events recorded</b><span>Verified match updates will appear here when they become available.</span></div>
    </div>
  }

  return <ol className="match-event-timeline" aria-label="Verified match events">
    {orderedEvents.map(event => {
      const presentation = eventPresentation[event.event_type] ?? { label: event.event_type.replace(/_/g, ' '), Icon: Activity }
      const Icon = presentation.Icon
      const people = eventPeople(event)
      const teamName = event.team_id ? teamNameById.get(event.team_id) : null
      return <li className={`match-event-item event-${event.event_type.replace(/[^a-z0-9_-]/gi, '')}`} key={event.id}>
        <time dateTime={event.minute == null ? undefined : `PT${event.minute}M`}>{eventMinute(event)}</time>
        <span className="match-event-icon" aria-hidden="true"><Icon size={16}/></span>
        <span className="match-event-copy">
          <b>{presentation.label}</b>
          {people && <span>{people}</span>}
          {event.detail && event.detail.toLowerCase() !== presentation.label.toLowerCase() && <span>{event.detail}</span>}
          {teamName && <span className="match-event-team">{teamName}</span>}
        </span>
      </li>
    })}
  </ol>
}
