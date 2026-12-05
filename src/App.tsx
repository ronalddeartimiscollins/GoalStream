import { useEffect, useState } from 'react'
import { Activity, CalendarDays, ChevronRight, CirclePlay, Heart, Home, ShieldCheck, Settings, Tv, X, Trophy } from 'lucide-react'
import { VideoPlayer } from './VideoPlayer'
import { fetchStreamEvents, type StreamEvent } from './streaming'
import { LeagueDirectory } from './LeagueDirectory'
import { AccountPanel } from './AccountPanel'\nimport { LiveScores } from './LiveScores'

type Tab = 'Home' | 'Matches' | 'Favourite' | 'Leagues' | 'Settings'
const tabs: { name: Tab; icon: typeof Home }[] = [
  { name: 'Home', icon: Home }, { name: 'Matches', icon: CalendarDays },
  { name: 'Favourite', icon: Heart }, { name: 'Leagues', icon: Trophy },
  { name: 'Settings', icon: Settings }
]

export default function App() {
  const [tab, setTab] = useState<Tab>('Home')
  const [selected, setSelected] = useState<StreamEvent | null>(null)
  const [events, setEvents] = useState<StreamEvent[]>([])
  const [scheduleError, setScheduleError] = useState(false)
  const [notice, setNotice] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    fetchStreamEvents(controller.signal)
      .then(setEvents)
      .catch(() => { if (!controller.signal.aborted) setScheduleError(true) })
    return () => controller.abort()
  }, [])

  const go = (next: Tab) => { setTab(next); setSelected(null) }

  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => go('Home')}><span className="brand-mark"><Activity size={20}/></span><span>goal<span>stream</span><small>FOOTBALL, LIVE.</small></span></button>
      <div className="top-actions"><span className="api-status"><i/> LIVE SCORES BETA</span><button className="icon-btn" aria-label="Notifications" onClick={() => setNotice(v => !v)}>{notice ? <X size={18}/> : <CirclePlay size={18}/>}</button><span className="avatar">GS</span></div>
    </header>
    {notice && <div className="notice-banner"><span>GoalStream is preparing its first authorised live broadcasts.</span><button onClick={() => setNotice(false)}><X size={15}/></button></div>}
    <main className="main-content">
      {selected ? <section className="detail-view">
        <button className="back-link" onClick={() => setSelected(null)}>← Back to Matches</button>
        <div className="detail-hero"><span className="eyebrow">GOALSTREAM BROADCAST</span><h1 className="stream-event-title">{selected.title}</h1><p>{selected.competition} · {selected.startsAt}</p><span className="detail-status">{selected.status === 'live' ? 'LIVE BROADCAST' : 'UPCOMING BROADCAST'}</span></div>
        <VideoPlayer eventId={selected.id}/>
        <p className="rights-note"><ShieldCheck size={15}/> Only streams authorised for GoalStream will be made available here.</p>
      </section> : <>
        {tab === 'Home' && <>
          <section className="welcome-row"><div><span className="eyebrow">FOOTBALL FROM AROUND THE WORLD</span><h1>Every match.<br/><em>Every moment.</em></h1><p>Follow live scores, fixtures and football from around the world.</p></div><div className="hero-ball">⚽</div></section>
          <section className="live-strip"><div className="live-strip-icon"><CirclePlay size={18}/></div><div><b>Live football scores</b><span>Scores and fixtures from leagues worldwide, updated from our match database.</span></div><button onClick={() => go('Matches')}>Explore <ChevronRight size={15}/></button></section>
          <section className="section-block"><div className="section-heading"><div><span className="eyebrow">MATCH CENTRE</span><h2>Live scores & fixtures</h2></div><button className="text-link" onClick={() => go('Matches')}>View all <ChevronRight size={15}/></button></div><LiveScores compact/></section>
          <section className="rights-card"><ShieldCheck size={20}/><div><b>Reliable football data</b><p>Match information will be synced from a football data provider. Scores may vary by competition coverage and provider update timing.</p></div></section>
        </>}
        {tab === 'Leagues' && <LeagueDirectory/>}
        {tab === 'Matches' && <><PageTitle eyebrow="MATCHDAY" title="Matches" sub="Live scores, upcoming fixtures and recent results from around the world."/><LiveScores/></>}
        {tab === 'Favourite' && <><PageTitle eyebrow="YOUR PICKS" title="Favourite" sub="Your saved teams, leagues and matches will appear here."/><div className="empty-state favourite-empty"><Heart size={28}/><strong>No favourites yet</strong><p>Open Leagues to explore competitions and start building your favourites.</p><button onClick={() => go('Leagues')}>Explore leagues <ChevronRight size={15}/></button></div></>}
        {tab === 'Settings' && <AccountPanel/>}
      </>}
    </main>
    <nav className="bottom-nav">{tabs.map(({name, icon: Icon}) => <button key={name} className={tab === name && !selected ? 'active' : ''} onClick={() => go(name)}><span className="nav-icon"><Icon size={19}/></span><small>{name}</small></button>)}</nav>
    <footer className="footer-note">GOALSTREAM <span>·</span> FREE FOOTBALL STREAMING</footer>
  </div>
}

function BroadcastList({ events, error, onSelect }: { events: StreamEvent[]; error: boolean; onSelect: (event: StreamEvent) => void }) {
  if (events.length) return <div className="broadcast-list">{events.map(event => <button className="broadcast-event" key={event.id} onClick={() => onSelect(event)}><span className="broadcast-icon"><Tv size={20}/></span><span className="broadcast-event-copy"><b>{event.title}</b><small>{event.competition} · {event.startsAt}</small></span><span className={event.status === 'live' ? 'broadcast-live' : 'broadcast-upcoming'}>{event.status === 'live' ? 'LIVE' : 'UPCOMING'}</span><ChevronRight size={16}/></button>)}</div>
  return <div className="broadcast-empty"><div className="broadcast-icon"><Tv size={25}/></div><b>{error ? 'Broadcast schedule not connected' : 'First broadcasts coming soon'}</b><p>{error ? 'The GoalStream broadcast service has not been configured yet.' : 'There are no authorised streams published yet. Follow GoalStream for the first match announcement.'}</p></div>
}
function PageTitle({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) { return <div className="page-title"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{sub}</p></div> }
