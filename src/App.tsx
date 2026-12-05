import { useState } from 'react'
import { Activity, CalendarDays, ChevronRight, CirclePlay, Heart, Home, ShieldCheck, Settings, X, Trophy } from 'lucide-react'
import { LeagueDirectory } from './LeagueDirectory'
import { AccountPanel } from './AccountPanel'
import { LiveScores } from './LiveScores'

type Tab = 'Home' | 'Matches' | 'Favourite' | 'Leagues' | 'Settings'
const tabs: { name: Tab; icon: typeof Home }[] = [
  { name: 'Home', icon: Home }, { name: 'Matches', icon: CalendarDays },
  { name: 'Favourite', icon: Heart }, { name: 'Leagues', icon: Trophy },
  { name: 'Settings', icon: Settings }
]

export default function App() {
  const [tab, setTab] = useState<Tab>('Home')
  const [notice, setNotice] = useState(false)
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null)

  const go = (next: Tab) => { setSelectedMatchId(null); setTab(next) }

  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => go('Home')}><span className="brand-mark"><Activity size={20}/></span><span>goal<span>stream</span><small>FOOTBALL, LIVE.</small></span></button>
      <div className="top-actions"><span className="api-status"><i/> LIVE SCORES BETA</span><button className="icon-btn" aria-label="Notifications" onClick={() => setNotice(v => !v)}>{notice ? <X size={18}/> : <CirclePlay size={18}/>}</button><span className="avatar">GS</span></div>
    </header>
    {notice && <div className="notice-banner"><span>Live scores are being connected. Fixtures will appear after the first provider sync.</span><button onClick={() => setNotice(false)}><X size={15}/></button></div>}
    <main className="main-content">
      {selectedMatchId ? <LiveScores selectedMatchId={selectedMatchId} onBack={() => setSelectedMatchId(null)}/> : <>
        {tab === 'Home' && <>
          <section className="welcome-row"><div><span className="eyebrow">FOOTBALL FROM AROUND THE WORLD</span><h1>Every match.<br/><em>Every moment.</em></h1><p>Follow live scores, upcoming matches and football from around the world.</p></div><div className="hero-ball">⚽</div></section>
          <section className="live-strip"><div className="live-strip-icon"><CirclePlay size={18}/></div><div><b>Live football scores</b><span>Scores and upcoming matches from leagues worldwide, updated from our match database.</span></div><button onClick={() => go('Matches')}>Explore <ChevronRight size={15}/></button></section>
          <section className="section-block"><div className="section-heading"><div><span className="eyebrow">MATCH CENTRE</span><h2>Live Scores & Upcoming Matches</h2></div><button className="text-link" onClick={() => go('Matches')}>View all <ChevronRight size={15}/></button></div><LiveScores compact onMatchSelect={setSelectedMatchId}/></section>
          <section className="rights-card"><ShieldCheck size={20}/><div><b>Reliable football data</b><p>Match information will be synced from a football data provider. Scores may vary by competition coverage and provider update timing.</p></div></section>
        </>}
        {tab === 'Leagues' && <LeagueDirectory/>}
        {tab === 'Matches' && <><PageTitle eyebrow="MATCHDAY" title="Matches" sub="Live scores, upcoming matches and recent results from around the world."/><LiveScores onMatchSelect={setSelectedMatchId}/></>}
        {tab === 'Favourite' && <><PageTitle eyebrow="YOUR PICKS" title="Favourite" sub="Your saved teams, leagues and matches will appear here."/><div className="empty-state favourite-empty"><Heart size={28}/><strong>No favourites yet</strong><p>Open Leagues to explore competitions and start building your favourites.</p><button onClick={() => go('Leagues')}>Explore leagues <ChevronRight size={15}/></button></div></>}
        {tab === 'Settings' && <AccountPanel/>}
      </>}
    </main>
    <nav className="bottom-nav">{tabs.map(({name, icon: Icon}) => <button key={name} className={tab === name ? 'active' : ''} onClick={() => go(name)}><span className="nav-icon"><Icon size={19}/></span><small>{name}</small></button>)}</nav>
    <footer className="footer-note">GOALSTREAM <span>·</span> LIVE FOOTBALL SCORES</footer>
  </div>
}

function PageTitle({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) { return <div className="page-title"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{sub}</p></div> }
