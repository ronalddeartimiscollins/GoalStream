import { lazy, Suspense, useState } from 'react'
import './product.css'
import { Activity, CalendarDays, ChevronRight, CirclePlay, Home, Newspaper, ShieldCheck, Tv, UserRound, X, Trophy } from 'lucide-react'
const LeagueDirectory = lazy(() => import('./LeagueDirectory').then(module => ({ default: module.LeagueDirectory })))
const AccountPanel = lazy(() => import('./AccountPanel').then(module => ({ default: module.AccountPanel })))
const LiveScores = lazy(() => import('./LiveScores').then(module => ({ default: module.LiveScores })))
const WatchPage = lazy(() => import('./Watch').then(module => ({ default: module.WatchPage })))
const NewsPage = lazy(() => import('./News').then(module => ({ default: module.NewsPage })))

type Tab = 'Home' | 'Watch' | 'Schedule' | 'News' | 'Profile' | 'Leagues'
const tabs: { name: Exclude<Tab, 'Leagues'>; icon: typeof Home }[] = [
  { name: 'Home', icon: Home },
  { name: 'Watch', icon: Tv },
  { name: 'Schedule', icon: CalendarDays },
  { name: 'News', icon: Newspaper },
  { name: 'Profile', icon: UserRound }
]

export default function App() {
  const [tab, setTab] = useState<Tab>('Home')
  const [notice, setNotice] = useState(false)
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null)

  const go = (next: Tab) => { setSelectedMatchId(null); setTab(next) }

  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => go('Home')} aria-label="GoalStream home"><span className="brand-mark"><Activity size={20}/></span><span>goal<span>stream</span><small>FOOTBALL, LIVE.</small></span></button>
      <div className="top-actions"><span className="api-status"><i/> LIVE SCORES BETA</span><button className="icon-btn" aria-label="Service information" onClick={() => setNotice(v => !v)}>{notice ? <X size={18}/> : <CirclePlay size={18}/>}</button><span className="avatar">GS</span></div>
    </header>
    {notice && <div className="notice-banner"><span>GoalStream combines verified football data with authorised broadcasts. Stream availability depends on publishing and rights approval.</span><button onClick={() => setNotice(false)} aria-label="Close notice"><X size={15}/></button></div>}
    <main className="main-content">
      <Suspense fallback={<div className="page-loading">Loading GoalStream…</div>}>
      {selectedMatchId ? <LiveScores selectedMatchId={selectedMatchId} onBack={() => setSelectedMatchId(null)}/> : <>
        {tab === 'Home' && <>
          <section className="welcome-row"><div><span className="eyebrow">FOOTBALL FROM AROUND THE WORLD</span><h1>Every match.<br/><em>Every moment.</em></h1><p>Follow live scores, discover fixtures, catch authorised broadcasts and stay close to the game.</p><div className="home-hero-actions"><button onClick={() => go('Watch')}><CirclePlay size={16}/> Watch football</button><button className="secondary" onClick={() => go('Schedule')}>View schedule <ChevronRight size={15}/></button></div></div><div className="hero-ball">⚽</div></section>
          <section className="live-strip"><div className="live-strip-icon"><Activity size={18}/></div><div><b>Live scores and match centre</b><span>Follow verified scores, upcoming matches and match details.</span></div><button onClick={() => go('Schedule')}>Explore <ChevronRight size={15}/></button></section>
          <section className="section-block"><div className="section-heading"><div><span className="eyebrow">MATCH CENTRE</span><h2>Live Scores & Upcoming Matches</h2></div><button className="text-link" onClick={() => go('Schedule')}>View all <ChevronRight size={15}/></button></div><LiveScores compact onMatchSelect={setSelectedMatchId}/></section>
          <section className="home-discovery-grid">
            <button className="home-discovery-card" onClick={() => go('Leagues')}><Trophy size={20}/><span><b>Explore leagues</b><small>Browse competitions and teams</small></span><ChevronRight size={16}/></button>
            <button className="home-discovery-card" onClick={() => go('News')}><Newspaper size={20}/><span><b>Latest football news</b><small>Stories from around the game</small></span><ChevronRight size={16}/></button>
          </section>
          <section className="rights-card"><ShieldCheck size={20}/><div><b>Official broadcasts only</b><p>Video is shown only when a broadcaster or rights holder has approved the feed for GoalStream.</p></div></section>
        </>}
        {tab === 'Watch' && <WatchPage/>}
        {tab === 'Schedule' && <><PageTitle eyebrow="MATCHDAY" title="Match schedule" sub="Live scores, upcoming fixtures and recent results from around the world."/><LiveScores onMatchSelect={setSelectedMatchId}/></>}
        {tab === 'News' && <NewsPage/>}
        {tab === 'Profile' && <AccountPanel/>}
        {tab === 'Leagues' && <LeagueDirectory/>}
      </>}
      </Suspense>
    </main>
    <nav className="bottom-nav" aria-label="Main navigation">{tabs.map(({name, icon: Icon}) => <button key={name} className={tab === name || (name === 'Schedule' && tab === 'Leagues') ? 'active' : ''} onClick={() => go(name)} aria-current={tab === name ? 'page' : undefined}><span className="nav-icon"><Icon size={19}/></span><small>{name}</small></button>)}</nav>
    <footer className="footer-note">GOALSTREAM <span>·</span> FOOTBALL, LIVE.</footer>
  </div>
}

function PageTitle({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) { return <div className="page-title"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{sub}</p></div> }
