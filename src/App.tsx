import { useEffect, useState } from 'react'
import { Activity, CalendarDays, ChevronRight, CirclePlay, Home, Newspaper, ShieldCheck, Tv, UserRound, X, Trophy } from 'lucide-react'
import { news } from './data'
import { VideoPlayer } from './VideoPlayer'
import { fetchStreamEvents, type StreamEvent } from './streaming'
import { LeagueDirectory } from './LeagueDirectory'

type Tab = 'Home' | 'Leagues' | 'Watch' | 'Schedule' | 'News' | 'Profile'
const tabs: { name: Tab; icon: typeof Home }[] = [
  { name: 'Home', icon: Home }, { name: 'Leagues', icon: Trophy }, { name: 'Watch', icon: Tv },
  { name: 'Schedule', icon: CalendarDays }, { name: 'News', icon: Newspaper },
  { name: 'Profile', icon: UserRound }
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
      <div className="top-actions"><span className="api-status"><i/> STREAMING BETA</span><button className="icon-btn" aria-label="Notifications" onClick={() => setNotice(v => !v)}>{notice ? <X size={18}/> : <CirclePlay size={18}/>}</button><span className="avatar">GS</span></div>
    </header>
    {notice && <div className="notice-banner"><span>GoalStream is preparing its first authorised live broadcasts.</span><button onClick={() => setNotice(false)}><X size={15}/></button></div>}
    <main className="main-content">
      {selected ? <section className="detail-view">
        <button className="back-link" onClick={() => setSelected(null)}>← Back to Watch</button>
        <div className="detail-hero"><span className="eyebrow">GOALSTREAM BROADCAST</span><h1 className="stream-event-title">{selected.title}</h1><p>{selected.competition} · {selected.startsAt}</p><span className="detail-status">{selected.status === 'live' ? 'LIVE BROADCAST' : 'UPCOMING BROADCAST'}</span></div>
        <VideoPlayer eventId={selected.id}/>
        <p className="rights-note"><ShieldCheck size={15}/> Only streams authorised for GoalStream will be made available here.</p>
      </section> : <>
        {tab === 'Home' && <>
          <section className="welcome-row"><div><span className="eyebrow">FOOTBALL FROM AROUND THE WORLD</span><h1>Football is<br/><em>better live.</em></h1><p>Watch authorised football broadcasts for free.</p></div><div className="hero-ball">⚽</div></section>
          <section className="live-strip"><div className="live-strip-icon"><CirclePlay size={18}/></div><div><b>Free football streaming</b><span>Leagues worldwide. Authorised live broadcasts, as rights become available.</span></div><button onClick={() => go('Watch')}>Explore <ChevronRight size={15}/></button></section>
          <section className="section-block"><div className="section-heading"><div><span className="eyebrow">WATCH THE GAME</span><h2>Live & upcoming</h2></div><button className="text-link" onClick={() => go('Watch')}>View all <ChevronRight size={15}/></button></div><BroadcastList events={events.slice(0,3)} error={scheduleError} onSelect={setSelected}/></section>
          <section className="rights-card"><ShieldCheck size={20}/><div><b>Official streams only</b><p>GoalStream will only show matches covered by a valid broadcast or digital distribution agreement.</p></div></section>
          <NewsSection/>
        </>}
        {tab === 'Leagues' && <LeagueDirectory/>}
        {tab === 'Watch' && <><PageTitle eyebrow="WATCH FOOTBALL" title="Live streaming" sub="Choose an authorised broadcast and watch in GoalStream."/><BroadcastList events={events} error={scheduleError} onSelect={setSelected}/></>}
        {tab === 'Schedule' && <><PageTitle eyebrow="PLAN YOUR MATCHDAY" title="Broadcast schedule" sub="Upcoming matches approved for GoalStream."/><BroadcastList events={events.filter(e => e.status === 'upcoming')} error={scheduleError} onSelect={setSelected}/></>}
        {tab === 'News' && <><PageTitle eyebrow="THE LATEST" title="Football news" sub="Stories and updates from football worldwide."/><NewsSection/></>}
        {tab === 'Profile' && <><PageTitle eyebrow="YOUR ACCOUNT" title="Profile" sub="Your GoalStream supporter space."/><div className="profile-card"><div className="profile-avatar">GS</div><div><b>Guest supporter</b><span>Free access · Available in Myanmar</span></div><span className="guest-tag">FREE</span></div><div className="settings-list"><div><ShieldCheck size={18}/> Official broadcast policy <span>Enabled</span></div><div><span aria-hidden="true">◎</span> Region <span>Myanmar</span></div></div></>}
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
