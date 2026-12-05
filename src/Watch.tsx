import { lazy, Suspense, useEffect, useState } from 'react'
import { CalendarDays, CirclePlay, ShieldCheck, Tv } from 'lucide-react'
import { fetchStreamEvents, type StreamEvent } from './streaming'
const VideoPlayer = lazy(() => import('./VideoPlayer').then(module => ({ default: module.VideoPlayer })))

export function WatchPage() {
  const [events, setEvents] = useState<StreamEvent[]>([])
  const [selected, setSelected] = useState<StreamEvent | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetchStreamEvents(controller.signal)
      .then(items => { setEvents(items); setSelected(items.find(item => item.status === 'live') ?? items[0] ?? null) })
      .catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Broadcast schedule is unavailable.') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [])

  const dateLabel = (value: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Yangon', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value))

  return <section className="watch-page">
    <div className="page-title"><span className="eyebrow">GOALSTREAM BROADCASTS</span><h1>Watch football</h1><p>Live and upcoming broadcasts published by verified rights holders.</p></div>
    <div className="watch-trust-note"><ShieldCheck size={18}/><span>Only events with approved broadcast rights are listed. No unofficial or scraped stream links.</span></div>
    {selected && <section className="watch-feature">
      <div className="watch-feature-heading"><span className={selected.status === 'live' ? 'broadcast-live' : 'broadcast-upcoming'}>{selected.status === 'live' ? 'LIVE NOW' : 'UPCOMING'}</span><span>{selected.competition}</span></div>
      <h2>{selected.title}</h2>
      <Suspense fallback={<div className="video-loading">Loading secure player…</div>}><VideoPlayer eventId={selected.id}/></Suspense>
      <p className="watch-kickoff"><CalendarDays size={14}/>{dateLabel(selected.startsAt)} · Myanmar Time</p>
    </section>}
    <div className="section-heading watch-list-heading"><div><span className="eyebrow">OFFICIAL FEEDS</span><h2>Available broadcasts</h2></div><Tv size={19}/></div>
    {loading ? <div className="broadcast-empty"><CirclePlay size={27}/><b>Checking available broadcasts…</b><p>GoalStream is checking the authorised broadcast schedule.</p></div>
      : error ? <div className="broadcast-empty"><Tv size={27}/><b>Broadcast schedule unavailable</b><p>{error} Please try again later.</p></div>
      : events.length === 0 ? <div className="broadcast-empty"><CirclePlay size={27}/><b>No authorised broadcasts yet</b><p>There are no approved live or upcoming feeds published at the moment. When a rights holder approves a match, it will appear here automatically.</p></div>
      : <div className="broadcast-list">{events.filter(event => event.id !== selected?.id).map(event => <button type="button" className="broadcast-event" key={event.id} onClick={() => setSelected(event)}><span className={event.status === 'live' ? 'broadcast-live' : 'broadcast-upcoming'}>{event.status === 'live' ? 'LIVE' : 'UPCOMING'}</span><span className="broadcast-event-copy"><b>{event.title}</b><small>{event.competition} · {dateLabel(event.startsAt)}</small></span><CirclePlay size={18}/></button>)}</div>}
  </section>
}
