import { lazy, Suspense, useState } from 'react'
import './product.css'
import { Activity, CalendarDays, ChevronRight, CirclePlay, Home, Newspaper, ShieldCheck, Tv, UserRound, X, Trophy } from 'lucide-react'
const LeagueDirectory = lazy(() => import('./LeagueDirectory').then(module => ({ default: module.LeagueDirectory })))
const AccountPanel = lazy(() => import('./AccountPanel').then(module => ({ default: module.AccountPanel })))
const LiveScores = lazy(() => import('./LiveScores').then(module => ({ default: module.LiveScores })))
const WatchPage = lazy(() => import('./Watch').then(module => ({ default: module.WatchPage })))
const NewsPage = lazy(() => import('./News').then(module => ({ default: module.NewsPage })))

type Tab = 'Home' | 'Watch' | 'Schedule' | 'News' | 'Profile' | 'Leagues'
const tabs: { name: Exclude<Tab, 'News'>; icon: typeof Home }[] = [
  { name: 'Home', icon: Home },
  { name: 'Watch', icon: Tv },
  { name: 'Schedule', icon: CalendarDays },
  { name: 'Leagues', icon: Trophy },
  { name: 'Profile', icon: UserRound }
]

export default function App() {
  const [tab, setTab] = useState<Tab>('Home')
  const [notice, setNotice] = useState(false)
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null)
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null)
  const [scheduleFilter, setScheduleFilter] = useState<'all' | 'live' | 'upcoming' | 'results'>('all')

  const go = (next: Tab, nextScheduleFilter: 'all' | 'live' | 'upcoming' | 'results' = 'all') => { setSelectedMatchId(null); setSelectedTeamId(null); if (next === 'Schedule') setScheduleFilter(nextScheduleFilter); setTab(next) }

  return <>
  <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => go('Home')} aria-label="GoalStream home"><span className="brand-mark"><Activity size={20}/></span><span>goal<span>stream</span><small>FOOTBALL, LIVE.</small></span></button>
      <div className="top-actions"><span className="api-status"><i/> LIVE SCORES BETA</span><button className="icon-btn" aria-label="Service information" onClick={() => setNotice(v => !v)}>{notice ? <X size={18}/> : <CirclePlay size={18}/>}</button><span className="avatar">GS</span></div>
    </header>
    {notice && <div className="notice-banner"><span>GoalStream combines verified football data with authorised broadcasts. Stream availability depends on publishing and rights approval.</span><button onClick={() => setNotice(false)} aria-label="Close notice"><X size={15}/></button></div>}
    <main className="main-content">
      <Suspense fallback={<div className="page-loading">Loading GoalStream…</div>}>
      {selectedMatchId ? <LiveScores selectedMatchId={selectedMatchId} onBack={() => setSelectedMatchId(null)}/> : selectedTeamId ? <LiveScores teamFilterId={selectedTeamId} onBack={() => setSelectedTeamId(null)} onMatchSelect={setSelectedMatchId}/> : <>
        {tab === 'Home' && <>
          <section className="home-intro"><span className="eyebrow">FOOTBALL FROM AROUND THE WORLD</span><h1>Football, <em>live.</em></h1><p>Live scores and upcoming fixtures, all in one place.</p></section>
          <LiveScores compact onMatchSelect={setSelectedMatchId} onViewAllLive={() => go('Schedule', 'live')} onViewMore={() => go('Schedule', 'upcoming')}/>
          <section className="home-discovery-grid">
            <button className="home-discovery-card" onClick={() => go('Leagues')}><Trophy size={20}/><span><b>Explore leagues</b><small>Browse competitions and teams</small></span><ChevronRight size={16}/></button>
            <button className="home-discovery-card" onClick={() => go('News')}><Newspaper size={20}/><span><b>Latest football news</b><small>Stories from around the game</small></span><ChevronRight size={16}/></button>
          </section>
          <section className="rights-card"><ShieldCheck size={20}/><div><b>Official broadcasts only</b><p>Video is shown only when a broadcaster or rights holder has approved the feed for GoalStream.</p></div></section>
        </>}
        {tab === 'Watch' && <WatchPage/>}
        {tab === 'Schedule' && <><PageTitle eyebrow="MATCHDAY" title="Match schedule" sub="Live scores, upcoming fixtures and recent results from around the world."/><LiveScores initialFilter={scheduleFilter} onMatchSelect={setSelectedMatchId}/></>}
        {tab === 'News' && <NewsPage/>}
        {tab === 'Profile' && <AccountPanel/>}
        {tab === 'Leagues' && <LeagueDirectory onTeamSelect={teamId => { setSelectedTeamId(teamId); setSelectedMatchId(null) }}/>}
      </>}
      </Suspense>
    </main>
    <footer className="footer-note">GOALSTREAM <span>·</span> FOOTBALL, LIVE.</footer>
  </div>
  <nav className="bottom-nav" aria-label="Main navigation">{tabs.map(({name, icon: Icon}) => <button key={name} className={tab === name ? 'active' : ''} onClick={() => go(name)} aria-current={tab === name ? 'page' : undefined}><span className="nav-icon"><Icon size={19}/></span><small>{name}</small></button>)}</nav>
  </>
}

function PageTitle({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) { return <div className="page-title"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{sub}</p></div> }
