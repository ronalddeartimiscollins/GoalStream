import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Search, Globe2, ShieldCheck, Users, ChevronRight } from 'lucide-react'
import { listCompetitionRegions, listCompetitions, listTeams } from './footballData'
import type { FootballTeam } from './footballData'
import { supabase } from './supabase'
import type { FootballRegion } from './data/competitions'
import type { Competition } from './data/competitions'
import { competitions } from './data/competitions'

// API-Sports serves league artwork from its media CDN; image requests do not use API-Football data quota.
const API_FOOTBALL_LEAGUE_IDS: Record<string, number> = {
 'comp-001':39,'comp-002':40,'comp-003':140,'comp-004':141,
 'comp-005':135,'comp-006':136,'comp-007':78,'comp-008':79,
 'comp-009':61,'comp-010':62,'comp-011':88,'comp-012':94,
 'comp-013':144,'comp-014':179,'comp-015':203,'comp-016':235,
 'comp-017':218,'comp-018':207,'comp-019':98,'comp-020':292,
 'comp-021':169,'comp-025':188,'comp-026':262,'comp-027':253,
 'comp-028':255,'comp-030':71,'comp-031':72,'comp-032':128,
 'comp-033':239,'comp-034':265,'comp-035':281,'comp-036':288,
 'comp-037':233,'comp-038':200,'comp-039':202,'comp-040':186,
 'comp-043':2,'comp-044':3,'comp-045':848,'comp-047':12,
 'comp-048':16,'comp-049':13,'comp-050':11
}

function competitionLogoUrl(id:string, discovered:Record<string,string>):string|undefined {
 const apiFootballId=API_FOOTBALL_LEAGUE_IDS[id]
 return discovered[id] ?? (apiFootballId ? `https://media.api-sports.io/football/leagues/${apiFootballId}.png` : undefined)
}

function competitionMark(name:string){
 const words=name.replace(/[^\\p{L}\\p{N} ]/gu,' ').trim().split(/\\s+/).filter(Boolean)
 const known:Record<string,string>={'UEFA Champions League':'UCL','UEFA Europa League':'UEL','UEFA Conference League':'UEC','Myanmar National League':'MNL','Myanmar M League II':'M2','Premier League':'EPL','La Liga':'LL','Serie A':'SA','Bundesliga':'BL','Ligue 1':'L1','Major League Soccer':'MLS','AFC Champions League Elite':'ACLE'}
 return known[name]??words.slice(0,3).map(word=>Array.from(word)[0]?.toUpperCase()??'').join('')
}

export function LeagueDirectory(){
 const [query,setQuery]=useState('')
 const [region,setRegion]=useState<'All' | FootballRegion>('All')
 const [selected,setSelected]=useState<Competition | null>(null)
 const [leagueLogos,setLeagueLogos]=useState<Record<string,string>>({})
 const regions=listCompetitionRegions()

 useEffect(()=>{
  let cancelled=false
  async function loadLeagueLogos(){
   // v2 invalidates the earlier cache, which could store an empty logo map.
   const cacheKey='goalstream-league-logos-v2'
   const cacheTtl=24*60*60*1000
   const databaseLogos:Record<string,string>={}
   try{
    if(supabase){
     const {data}=await supabase.from('competitions').select('id,logo_url').eq('is_active',true).not('logo_url','is',null)
     for(const row of data??[])if(row.logo_url)databaseLogos[row.id]=row.logo_url
    }
   }catch{/* Database logos are an optional enhancement. */}
   try{
    const cached=localStorage.getItem(cacheKey)
    if(cached){
     const parsed=JSON.parse(cached) as {savedAt?:number;logos?:Record<string,string>}
     if(parsed.savedAt && Date.now()-parsed.savedAt<cacheTtl && parsed.logos && Object.keys(parsed.logos).length>0){
      if(!cancelled)setLeagueLogos({...parsed.logos,...databaseLogos})
      return
     }
    }
   }catch{/* Ignore an unavailable or invalid browser cache. */}
   // One directory request, cached for 24 hours, replaces 52 separate scoreboard requests.
   try{
    const response=await fetch('https://site.api.espn.com/apis/site/v2/sports/soccer')
    if(!response.ok)throw new Error('League logo directory unavailable')
    const directory=await response.json()
    const discovered=directory?.leagues??directory?.sports?.[0]?.leagues??[]
    const normalize=(value:string)=>value.toLocaleLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[^a-z0-9]/g,'')
    const aliases:Record<string,string[]> = {
     'comp-001':['english premier league','premier league'],
     'comp-003':['spanish la liga','laliga','la liga'],
     'comp-005':['italian serie a','serie a'],
     'comp-007':['german bundesliga','bundesliga'],
     'comp-009':['french ligue 1','ligue 1'],
     'comp-027':['major league soccer','mls'],
     'comp-019':['j league','j1 league'],
     'comp-020':['k league 1','k league 1'],
     'comp-021':['chinese super league']
    }
    const next:Record<string,string>={...databaseLogos}
    for(const competition of competitions){
     const wanted=[competition.name,...(aliases[competition.id]??[])].map(normalize)
     const match=discovered.find((entry:{name?:string;displayName?:string;shortName?:string;abbreviation?:string;logos?:Array<{href?:string}>})=>{
      const names=[entry.name,entry.displayName,entry.shortName,entry.abbreviation].filter(Boolean).map(value=>normalize(value!))
      return names.some(name=>wanted.includes(name) || wanted.some(target=>name.length>4 && target.length>4 && (name.includes(target)||target.includes(name))))
     })
     const logo=match?.logos?.find((item:{href?:string})=>typeof item.href==='string'&&item.href.startsWith('https://a.espncdn.com/'))
     if(logo?.href)next[competition.id]=logo.href
    }
    if(!cancelled){
     setLeagueLogos(next)
     // Never cache a failed/empty response: retry on the next page visit.
     if(Object.keys(next).length>0){
      try{localStorage.setItem(cacheKey,JSON.stringify({savedAt:Date.now(),logos:next}))}catch{/* Cache is optional. */}
     }
    }
   }catch(error){console.warn('League logos could not be loaded:',error)}
  }
  void loadLeagueLogos()
  return ()=>{cancelled=true}
 },[])
 const filtered=useMemo(()=>listCompetitions({search:query,region}),[query,region])
 const total=listCompetitions({region:'All'}).length
 if(selected) return <TeamDirectory competition={selected} onBack={()=>setSelected(null)}/>
 return <section className="league-directory">
 <div className="page-title"><span className="eyebrow">THE WORLD GAME</span><h1>League directory</h1><p>Explore domestic leagues and continental competitions from around the world.</p></div>
 <div className="league-summary"><Globe2 size={18}/><div><b>{total} competitions in the starter directory</b><span>Free local catalogue — no paid data service required.</span></div></div>
 <label className="league-search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search leagues or countries..." aria-label="Search leagues or countries"/></label>
 <div className="filter-row league-filters">{regions.map(r=><button key={r} className={region===r?'selected':''} onClick={()=>setRegion(r)}>{r}</button>)}</div>
 <div className="league-results-heading"><b>{filtered.length} results</b><span>Global competitions, including Myanmar leagues</span></div>
 {filtered.length?<div className="league-grid">{filtered.map(l=><button className="league-card league-card-button" key={l.id} onClick={()=>setSelected(l)}><span aria-hidden="true" className="league-logo-wrap" style={{width:46,height:46,borderRadius:12,display:'grid',placeItems:'center',background:'#f7f8fa',border:'1px solid #ffffff20',flexShrink:0,overflow:'hidden',padding:4}}>{competitionLogoUrl(l.id,leagueLogos)?<><img src={competitionLogoUrl(l.id,leagueLogos)} alt="" loading="lazy" style={{width:'100%',height:'100%',objectFit:'contain'}} onError={e=>{e.currentTarget.style.display='none';const fallback=e.currentTarget.nextElementSibling as HTMLElement|null;if(fallback)fallback.style.display='grid'}}/><span style={{display:'none',width:'100%',height:'100%',placeItems:'center',alignContent:'center',gap:1,background:'linear-gradient(145deg,#263b36,#17232b)',borderRadius:8}}><span style={{fontSize:15,lineHeight:1}}>{l.flag}</span><small style={{fontSize:8,fontWeight:800,color:'#c8f169',lineHeight:1}}>{competitionMark(l.name)}</small></span></>:<span style={{display:'grid',width:'100%',height:'100%',placeItems:'center',alignContent:'center',gap:1,background:'linear-gradient(145deg,#263b36,#17232b)',borderRadius:8}}><span style={{fontSize:15,lineHeight:1}}>{l.flag}</span><small style={{fontSize:8,fontWeight:800,color:'#c8f169',lineHeight:1}}>{competitionMark(l.name)}</small></span>}</span><div className="league-card-copy"><b>{l.name}</b><span>{l.country}</span></div><small>{l.tier}</small><ChevronRight className="league-card-arrow" size={15}/></button>)}</div>:<div className="empty-state"><strong>No competitions found</strong><p>Try another league, country or region.</p></div>}
 <div className="league-rights-note"><ShieldCheck size={16}/><span>Directory listings are for discovery. Live video appears only when GoalStream has approved Myanmar broadcast rights.</span></div>
 </section>
}

function TeamDirectory({competition,onBack}:{competition:Competition;onBack:()=>void}) {
 const [query,setQuery]=useState('')
 const [allTeams,setAllTeams]=useState<FootballTeam[]>(()=>listTeams({competitionId:competition.id}))
 const [loading,setLoading]=useState(true)

 useEffect(()=>{
  let cancelled=false
  async function loadTeams(){
   if(!supabase){
    if(!cancelled){setAllTeams(listTeams({competitionId:competition.id}));setLoading(false)}
    return
   }
   // Fetch active teams first, then filter their competition_ids in the browser.
   // This avoids silently showing an empty directory if PostgREST array containment
   // behaves differently for a project's competition_ids column.
   const {data,error}=await supabase.from('teams')
    .select('id,name,country,competition_ids,crest_url')
    .eq('is_active',true)
    .order('name')
   if(cancelled)return
   const databaseTeams=(data??[]).filter(row=>
    Array.isArray(row.competition_ids) && row.competition_ids.includes(competition.id)
   ).map(row=>({
    id:row.id,
    name:row.name,
    country:row.country??'',
    competitionIds:row.competition_ids??[],
    ...(row.crest_url?{crestUrl:row.crest_url}:{})
   }))
   // Keep verified local entries as a fallback if the public database read is empty or fails.
   const merged=new Map<string,FootballTeam>()
   listTeams({competitionId:competition.id}).forEach(team=>merged.set(team.id,team))
   databaseTeams.forEach(team=>merged.set(team.id,team))
   setAllTeams([...merged.values()].sort((a,b)=>a.name.localeCompare(b.name)))
   if(error)console.error('Could not load team directory from Supabase:',error)
   setLoading(false)
  }
  void loadTeams()
  return ()=>{cancelled=true}
 },[competition.id])

 const teams=useMemo(()=>allTeams.filter(team=>[team.name,team.country].some(value=>value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))),[allTeams,query])
 return <section className="team-directory">
  <button className="back-link" onClick={onBack}><ArrowLeft size={15}/> Back to leagues</button>
  <div className="page-title"><span className="eyebrow">{competition.country.toUpperCase()} · {competition.tier.toUpperCase()}</span><h1>{competition.name}</h1><p>Teams participating in this competition.</p></div>
  <div className="league-summary"><Users size={18}/><div><b>{allTeams.length} teams in this directory</b><span>Verified club records only.</span></div></div>
  <label className="league-search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search teams..." aria-label="Search teams"/></label>
  {loading ? <div className="team-empty"><Users size={30}/><b>Loading teams...</b></div> : teams.length ? <div className="team-grid">{teams.map(team=><article className="team-card" key={team.id}><div className="team-crest">{team.crestUrl?<img src={team.crestUrl} alt=""/>:team.name.slice(0,2).toUpperCase()}</div><div><b>{team.name}</b><span>{team.country}</span></div></article>)}</div> : <div className="team-empty"><Users size={30}/><b>{query?'No teams match your search':'Team directory is being prepared'}</b><p>{query?'Try another team name or clear your search.':'The competition is listed, but verified club records have not been connected yet. Team names and badges will appear here when reliable data is available.'}</p></div>}
  <div className="league-rights-note"><ShieldCheck size={16}/><span>Team listings are informational. They do not indicate live broadcast rights.</span></div>
 </section>
}
