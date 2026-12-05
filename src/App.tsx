import { useEffect, useState } from 'react'
import { Activity, CalendarDays, ChevronRight, CirclePlay, Heart, Home, ShieldAlert, ShieldCheck, Settings, Tv, X, Trophy } from 'lucide-react'
import { news } from './data'
import { VideoPlayer } from './VideoPlayer'
import { fetchStreamEvents, type StreamEvent } from './streaming'
import { LeagueDirectory } from './LeagueDirectory'
import { AdminDashboard } from './AdminDashboard'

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
  const [adminOpen, setAdminOpen] = useState(false)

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
      <div className="top-actions"><span className="api-status"><i/> STREAMING BETA</span><button className="icon-btn" aria-label="Notifications" onClick={() => setNotice(v => !v)}>{notice ? <X size={18}/> : <CirclePlay size={18}/>}</button><span className="avatar">GS</span></div>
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
          <section className="welcome-row"><div><span className="eyebrow">FOOTBALL FROM AROUND THE WORLD</span><h1>Football is<br/><em>better live.</em></h1><p>Watch authorised football broadcasts for free.</p></div><div className="hero-ball">⚽</div></section>
          <section className="live-strip"><div className="live-strip-icon"><CirclePlay size={18}/></div><div><b>Free football streaming</b><span>Leagues worldwide. Authorised live broadcasts, as rights become available.</span></div><button onClick={() => go('Matches')}>Explore <ChevronRight size={15}/></button></section>
          <section className="section-block"><div className="section-heading"><div><span className="eyebrow">WATCH THE GAME</span><h2>Live & upcoming</h2></div><button className="text-link" onClick={() => go('Matches')}>View all <ChevronRight size={15}/></button></div><BroadcastList events={events.slice(0,3)} error={scheduleError} onSelect={setSelected}/></section>
          <section className="rights-card"><ShieldCheck size={20}/><div><b>Official streams only</b><p>GoalStream will only show matches covered by a valid broadcast or digital distribution agreement.</p></div></section>
          <NewsSection/>
        </>}
        {tab === 'Leagues' && <LeagueDirectory/>}
        {tab === 'Matches' && <><PageTitle eyebrow="MATCHDAY" title="Matches" sub="Live and upcoming football broadcasts from around the world."/><BroadcastList events={events} error={scheduleError} onSelect={setSelected}/></>}
        {tab === 'Favourite' && <><PageTitle eyebrow="YOUR PICKS" title="Favourite" sub="Your saved teams, leagues and matches will appear here."/><div className="empty-state favourite-empty"><Heart size={28}/><strong>No favourites yet</strong><p>Open Leagues to explore competitions and start building your favourites.</p><button onClick={() => go('Leagues')}>Explore leagues <ChevronRight size={15}/></button></div></>}
        {tab === 'Settings' && (adminOpen ? <AdminDashboard onBack={() => setAdminOpen(false)}/> : <><PageTitle eyebrow="PREFERENCES" title="Settings" sub="Manage your GoalStream supporter experience."/><div className="profile-card"><div className="profile-avatar">GS</div><div><b>Guest supporter</b><span>Free access · Myanmar region</span></div><span className="guest-tag">FREE</span></div><div className="settings-list"><div><ShieldCheck size={18}/> Official broadcast policy <span>Enabled</span></div><div><span aria-hidden="true">◎</span> Region <span>Myanmar</span></div></div><button className="admin-entry" onClick={() => setAdminOpen(true)}><ShieldAlert size={17}/><span><b>Admin Dashboard</b><small>Manage leagues, teams and matches</small></span><span>›</span></button></>)}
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
function NewsSection() { return <section className="section-block news-block"><div className="section-heading"><div><span className="eyebrow">FROM THE TOUCHLINE</span><h2>Latest stories</h2></div></div>{news.map(n => <article className="news-card" key={n.title}><img src={n.image} alt="" loading="lazy"/><div><span className="news-tag">{n.tag}</span><h3>{n.title}</h3><small>{n.source} · {n.ago}</small></div><ChevronRight size={17}/></article>)}</section> }
