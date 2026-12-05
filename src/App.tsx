import { useState } from 'react'
import { Activity, CalendarDays, ChevronRight, CirclePlay, Home, Newspaper, ShieldCheck, Tv, UserRound, X } from 'lucide-react'
import { news } from './data'
import { VideoPlayer } from './VideoPlayer'
import type { StreamEvent } from './streaming'

type Tab = 'Home' | 'Watch' | 'Schedule' | 'News' | 'Profile'
const tabs: { name: Tab; icon: typeof Home }[] = [
  { name: 'Home', icon: Home },
  { name: 'Watch', icon: Tv },
  { name: 'Schedule', icon: CalendarDays },
  { name: 'News', icon: Newspaper },
  { name: 'Profile', icon: UserRound }
]

// Rights-cleared events will be loaded from the GoalStream backend.
// Intentionally empty: never present sample fixtures as real broadcasts.
const events: StreamEvent[] = []

export default function App() {
  const [tab, setTab] = useState<Tab>('Home')
  const [selected, setSelected] = useState<StreamEvent | null>(null)
  const [notice, setNotice] = useState(false)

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
        <div className="detail-hero">
          <span className="eyebrow">GOALSTREAM BROADCAST</span>
          <h1 className="stream-event-title">{selected.title}</h1>
          <p>{selected.competition} · {selected.startsAt}</p>
          <span className="detail-status">BROADCAST NOT STARTED</span>
        </div>
        <VideoPlayer eventId={selected.id}/>
        <p className="rights-note"><ShieldCheck size={15}/> Only streams authorised for GoalStream will be made available here.</p>
      </section> : <>
        {tab === 'Home' && <>
          <section className="welcome-row"><div><span className="eyebrow">MYANMAR FOOTBALL, TOGETHER</span><h1>Football is<br/><em>better live.</em></h1><p>Watch authorised football broadcasts for free.</p></div><div className="hero-ball">⚽</div></section>
          <section className="live-strip"><div className="live-strip-icon"><CirclePlay size={18}/></div><div><b>Free football streaming</b><span>Our first authorised broadcasts are being prepared.</span></div><button onClick={() => go('Watch')}>Explore <ChevronRight size={15}/></button></section>
          <section className="section-block"><div className="section-heading"><div><span className="eyebrow">WATCH THE GAME</span><h2>Live & upcoming</h2></div><button className="text-link" onClick={() => go('Watch')}>View all <ChevronRight size={15}/></button></div>
            <EmptyBroadcast onSchedule={() => go('Schedule')}/>
          </section>
          <section className="rights-card"><ShieldCheck size={20}/><div><b>Official streams only</b><p>GoalStream will only show matches covered by a valid broadcast or digital distribution agreement.</p></div></section>
          <NewsSection/>
        </>}
        {tab === 'Watch' && <><PageTitle eyebrow="WATCH FOOTBALL" title="Live streaming" sub="Choose an authorised broadcast and watch in GoalStream."/><div className="api-notice"><CirclePlay size={18}/><div><b>No authorised live streams yet</b><span>We are preparing our first club and league broadcast partnerships. This page will show streams when they are approved and published.</span></div></div><EmptyBroadcast onSchedule={() => go('Schedule')}/></>}
        {tab === 'Schedule' && <><PageTitle eyebrow="PLAN YOUR MATCHDAY" title="Broadcast schedule" sub="Upcoming matches approved for GoalStream."/><EmptyBroadcast onSchedule={() => go('Watch')}/></>}
        {tab === 'News' && <><PageTitle eyebrow="THE LATEST" title="Football news" sub="Stories and updates from the game."/><NewsSection/></>}
        {tab === 'Profile' && <><PageTitle eyebrow="YOUR ACCOUNT" title="Profile" sub="Your GoalStream supporter space."/><div className="profile-card"><div className="profile-avatar">GS</div><div><b>Guest supporter</b><span>Free access · Myanmar audience</span></div><span className="guest-tag">FREE</span></div><div className="settings-list"><div><ShieldCheck size={18}/> Official broadcast policy <span>Enabled</span></div><div><Globe2Fallback/> Region <span>Myanmar</span></div></div></>}
      </>}
    </main>
    <nav className="bottom-nav">{tabs.map(({name, icon: Icon}) => <button key={name} className={tab === name && !selected ? 'active' : ''} onClick={() => go(name)}><span className="nav-icon"><Icon size={19}/></span><small>{name}</small></button>)}</nav>
    <footer className="footer-note">GOALSTREAM <span>·</span> FREE FOOTBALL STREAMING</footer>
  </div>
}

function Globe2Fallback() { return <span aria-hidden="true">◎</span> }
function EmptyBroadcast({ onSchedule }: { onSchedule: () => void }) {
  return <div className="broadcast-empty"><div className="broadcast-icon"><Tv size={25}/></div><b>First broadcasts coming soon</b><p>There are no authorised streams published yet. Follow GoalStream for the first match announcement.</p><button onClick={onSchedule}>Check broadcast schedule <ChevronRight size={15}/></button></div>
}
function PageTitle({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
  return <div className="page-title"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{sub}</p></div>
}
function NewsSection() {
  return <section className="section-block news-block"><div className="section-heading"><div><span className="eyebrow">FROM THE TOUCHLINE</span><h2>Latest stories</h2></div></div>{news.map(n => <article className="news-card" key={n.title}><img src={n.image} alt="" loading="lazy"/><div><span className="news-tag">{n.tag}</span><h3>{n.title}</h3><small>{n.source} · {n.ago}</small></div><ChevronRight size={17}/></article>)}</section>
}
