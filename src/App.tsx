import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Activity, ArrowDownRight, ArrowLeft, ArrowRight, Bell, CalendarDays, Check, ChevronRight, Clock3, Flame, Globe2, Heart, Home, Menu, Newspaper, Search, Settings, Shield, Star, Trophy, UserRound, X } from 'lucide-react'
import { competitions, demoMatches, news, type Match } from './data'

type Tab = 'Home' | 'Live' | 'Matches' | 'News' | 'Profile'
const tabs: { name: Tab; icon: typeof Home }[] = [
  { name:'Home', icon:Home }, { name:'Live', icon:Activity }, { name:'Matches', icon:CalendarDays }, { name:'News', icon:Newspaper }, { name:'Profile', icon:UserRound }
]

function Crest({ code, color='#263244', size='md' }: { code:string; color?:string; size?:'sm'|'md'|'lg' }) {
  return <div className={`crest crest-${size}`} style={{'--crest':color} as CSSProperties}>{code.slice(0,3)}</div>
}
function MatchCard({ match, onClick, favorite }: { match:Match; onClick:()=>void; favorite:boolean }) {
  return <button className="match-card" onClick={onClick}>
    <div className="match-meta"><span className="league-dot" style={{background:match.color}}/><span>{match.competition}</span><span className="meta-country">{match.country}</span><span className="meta-spacer"/>{match.status==='LIVE' ? <span className="live-label"><i/> {match.minute}</span> : <span className={match.status==='FT'?'ft-label':'time-label'}>{match.time}</span>}</div>
    <div className="match-body">
      <div className="team-side"><Crest code={match.homeCode} color={match.color}/><span>{match.home}</span></div>
      <div className="score">{match.status==='UPCOMING' ? <span className="vs">VS</span> : <><b>{match.homeScore}</b><em>:</em><b>{match.awayScore}</b></>}</div>
      <div className="team-side away"><Crest code={match.awayCode} color="#475569"/><span>{match.away}</span></div>
    </div>
    <div className="match-footer"><span>{match.status==='LIVE'?'Second half':match.status==='FT'?'Full time':'Match centre'}</span><span className="match-action">{favorite && <Star size={12} fill="currentColor"/>}<ChevronRight size={15}/></span></div>
  </button>
}

export default function App() {
  const [tab,setTab] = useState<Tab>('Home')
  const [selected,setSelected] = useState<Match|null>(null)
  const [filter,setFilter] = useState<'All'|'Live'|'Upcoming'|'Finished'>('All')
  const [favorites,setFavorites] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('goalstream-favorites')||'[]') } catch { return [] } })
  const [installPrompt,setInstallPrompt] = useState<any>(null)
  const [query,setQuery] = useState('')
  const [notice,setNotice] = useState(false)

  useEffect(()=>{ localStorage.setItem('goalstream-favorites',JSON.stringify(favorites)) },[favorites])
  useEffect(()=>{
    const handler=(e:Event)=>{ e.preventDefault(); setInstallPrompt(e) }
    window.addEventListener('beforeinstallprompt',handler)
    return ()=>window.removeEventListener('beforeinstallprompt',handler)
  },[])
  const filtered = useMemo(()=>demoMatches.filter(m=>{
    const statusOk=filter==='All'||(filter==='Live'&&m.status==='LIVE')||(filter==='Upcoming'&&m.status==='UPCOMING')||(filter==='Finished'&&m.status==='FT')
    const textOk=(m.home+' '+m.away+' '+m.competition).toLowerCase().includes(query.toLowerCase())
    return statusOk&&textOk
  }),[filter,query])
  const toggleFavorite=(id:string)=>setFavorites(v=>v.includes(id)?v.filter(x=>x!==id):[...v,id])
  const openMatch=(m:Match)=>setSelected(m)
  const liveCount=demoMatches.filter(m=>m.status==='LIVE').length

  async function install() { if(!installPrompt) return; await installPrompt.prompt(); setInstallPrompt(null) }

  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={()=>{setTab('Home');setSelected(null)}}><span className="brand-mark"><Activity size={20}/></span><span>goal<span>stream</span><small>FOOTBALL, LIVE.</small></span></button>
      <div className="top-actions"><span className="api-status"><i/> DEMO MODE</span><button className="icon-btn" aria-label="Notifications" onClick={()=>setNotice(!notice)}><Bell size={18}/>{notice&&<span className="notice-dot"/>}</button><button className="avatar" onClick={()=>setTab('Profile')}>GS</button></div>
    </header>

    {notice && <div className="notice-banner"><span>Notifications are ready to be connected.</span><button onClick={()=>setNotice(false)}><X size={15}/></button></div>}

    <main className="main-content">
      {selected ? <section className="detail-view">
        <button className="back-link" onClick={()=>setSelected(null)}><ArrowLeft size={16}/> Back to matches</button>
        <div className="detail-hero">
          <span className="eyebrow">{selected.competition} · {selected.country}</span>
          <div className="detail-teams"><div><Crest code={selected.homeCode} color={selected.color} size="lg"/><strong>{selected.home}</strong></div><div className="detail-score">{selected.status==='UPCOMING'?'VS':`${selected.homeScore} : ${selected.awayScore}`}<small>{selected.status==='LIVE'?selected.minute:selected.time}</small></div><div><Crest code={selected.awayCode} size="lg"/><strong>{selected.away}</strong></div></div>
          <span className={selected.status==='LIVE'?'live-label':'detail-status'}>{selected.status==='LIVE'?'● LIVE MATCH':selected.status==='FT'?'FULL TIME':'UPCOMING FIXTURE'}</span>
        </div>
        <div className="detail-tabs"><span className="active">Overview</span><span>Line-ups</span><span>Stats</span><span>Table</span></div>
        <div className="empty-state"><Activity size={25}/><strong>Match centre</strong><p>Detailed live events, line-ups and statistics will appear here when a verified football data provider is connected.</p><span className="data-pill">WAITING FOR SPORTS API</span></div>
      </section> : <>
        {tab==='Home' && <>
          <section className="welcome-row"><div><span className="eyebrow">YOUR FOOTBALL UNIVERSE</span><h1>Every match.<br/><em>Every moment.</em></h1><p>Stay close to the game you love.</p></div><div className="hero-ball">⚽</div></section>
          <section className="live-strip"><div className="live-strip-icon"><Activity size={17}/></div><div><b>{liveCount} sample fixture tagged live</b><span>Demo preview only · not real-time</span></div><button onClick={()=>setTab('Live')}>View live <ArrowRight size={15}/></button></section>
          <section className="section-block"><div className="section-heading"><div><span className="eyebrow">DON'T MISS A MOMENT</span><h2>Featured matches</h2></div><button className="text-link" onClick={()=>setTab('Matches')}>See all <ChevronRight size={15}/></button></div><div className="match-list">{demoMatches.slice(0,3).map(m=><MatchCard key={m.id} match={m} onClick={()=>openMatch(m)} favorite={favorites.includes(m.id)}/>)}</div></section>
          <section className="section-block"><div className="section-heading"><div><span className="eyebrow">FOLLOW THE BIGGEST</span><h2>Competitions</h2></div><button className="text-link" onClick={()=>setTab('Matches')}>Explore <ChevronRight size={15}/></button></div><div className="competition-grid">{competitions.slice(0,4).map(c=><button className="competition-card" key={c.name} onClick={()=>setTab('Matches')}><span>{c.mark}</span><b>{c.name}</b><small>{c.country} · {c.teams}</small></button>)}</div></section>
          <NewsSection/>
        </>}
        {tab==='Live' && <><PageTitle eyebrow="RIGHT NOW" title="Live matches" sub="Follow every moment as it happens."/><div className="api-notice"><Activity size={18}/><div><b>Live scores are not connected</b><span>Connect a verified sports data API to show real-time scores. No live results are fabricated.</span></div></div><div className="match-list">{demoMatches.filter(m=>m.status==='LIVE').map(m=><MatchCard key={m.id} match={m} onClick={()=>openMatch(m)} favorite={favorites.includes(m.id)}/>)}</div></>}
        {tab==='Matches' && <><PageTitle eyebrow="THE FIXTURES" title="Matches" sub="Browse the schedule and match centre."/><div className="search-box"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search teams or competitions"/></div><div className="filter-row">{(['All','Live','Upcoming','Finished'] as const).map(f=><button className={filter===f?'selected':''} key={f} onClick={()=>setFilter(f)}>{f}</button>)}</div><div className="match-list">{filtered.map(m=><MatchCard key={m.id} match={m} onClick={()=>openMatch(m)} favorite={favorites.includes(m.id)}/>)}</div>{filtered.length===0&&<div className="empty-state">No matches found.</div>}</>}
        {tab==='News' && <><PageTitle eyebrow="THE LATEST" title="Football news" sub="Stories, insight and the game beyond the pitch."/><NewsSection/></>}
        {tab==='Profile' && <><PageTitle eyebrow="YOUR ACCOUNT" title="Profile" sub="Make GoalStream yours."/><div className="profile-card"><div className="profile-avatar">GS</div><div><b>Guest supporter</b><span>Your personal football space</span></div><span className="guest-tag">GUEST</span></div><div className="section-block"><div className="section-heading"><h2>Your favourites</h2><span className="count">{favorites.length}</span></div>{favorites.length===0?<div className="empty-state compact"><Star size={22}/><p>Save matches to find them here.</p></div>:demoMatches.filter(m=>favorites.includes(m.id)).map(m=><MatchCard key={m.id} match={m} onClick={()=>openMatch(m)} favorite={true}/>)}</div><div className="settings-list"><div><Settings size={18}/> App preferences <ChevronRight size={16}/></div><div><Shield size={18}/> Privacy & data <ChevronRight size={16}/></div><div><Globe2 size={18}/> Data provider <span>Not connected</span></div></div></>}
      </>}
    </main>

    <nav className="bottom-nav">{tabs.map(({name,icon:Icon})=><button key={name} className={tab===name&&!selected?'active':''} onClick={()=>{setTab(name);setSelected(null)}}><span className="nav-icon"><Icon size={19}/>{name==='Live'&&<i/>}</span><small>{name}</small></button>)}</nav>
    {installPrompt && <div className="install-banner"><div><b>Take GoalStream with you</b><span>Install the app on your device.</span></div><button onClick={install}>Install</button><button className="dismiss" onClick={()=>setInstallPrompt(null)}><X size={16}/></button></div>}
    <footer className="footer-note">GOALSTREAM <span>·</span> BUILT FOR THE LOVE OF FOOTBALL</footer>
  </div>
}

function PageTitle({eyebrow,title,sub}:{eyebrow:string;title:string;sub:string}) { return <div className="page-title"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{sub}</p></div> }
function NewsSection() { return <section className="section-block news-block"><div className="section-heading"><div><span className="eyebrow">FROM THE TOUCHLINE</span><h2>Latest stories</h2></div></div>{news.map(n=><article className="news-card" key={n.title}><img src={n.image} alt="" loading="lazy"/><div><span className="news-tag">{n.tag}</span><h3>{n.title}</h3><small>{n.source} · {n.ago}</small></div><ChevronRight size={17}/></article>)}</section> }
