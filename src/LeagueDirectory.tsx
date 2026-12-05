import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Search, Globe2, ShieldCheck, Users, ChevronRight } from 'lucide-react'
import { listCompetitionRegions, listCompetitions, listTeams } from './footballData'
import type { FootballTeam } from './footballData'
import { supabase } from './supabase'
import type { FootballRegion } from './data/competitions'
import type { Competition } from './data/competitions'
import { competitions } from './data/competitions'

const ESPN_LEAGUE_SLUGS: Record<string,string> = {
 'comp-001':'eng.1','comp-002':'eng.2','comp-003':'esp.1','comp-004':'esp.2',
 'comp-005':'ita.1','comp-006':'ita.2','comp-007':'ger.1','comp-008':'ger.2',
 'comp-009':'fra.1','comp-010':'fra.2','comp-011':'ned.1','comp-012':'por.1',
 'comp-013':'bel.1','comp-014':'sco.1','comp-015':'tur.1','comp-016':'rus.1',
 'comp-017':'aut.1','comp-018':'sui.1','comp-019':'jpn.1','comp-020':'kor.1',
 'comp-021':'chn.1','comp-022':'ksa.1','comp-023':'qat.1','comp-024':'uae.1',
 'comp-025':'aus.1','comp-026':'mex.1','comp-027':'usa.1','comp-030':'bra.1',
 'comp-031':'bra.2','comp-032':'arg.1','comp-033':'col.1','comp-034':'chi.1',
 'comp-035':'per.1','comp-036':'rsa.1','comp-037':'egy.1','comp-038':'mar.1',
 'comp-039':'tun.1','comp-040':'alg.1','comp-041':'gha.1','comp-042':'nga.1',
 'comp-043':'uefa.champions','comp-044':'uefa.europa','comp-045':'uefa.europa.conf',
 'comp-046':'afc.champions','comp-047':'caf.champions','comp-048':'concacaf.champions',
 'comp-049':'conmebol.libertadores','comp-050':'conmebol.sudamericana','comp-051':'ofc.champions'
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
   const entries=Object.entries(ESPN_LEAGUE_SLUGS)
   const results=await Promise.all(entries.map(async ([competitionId,slug])=>{
    try{
     const response=await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard?limit=1`)
     if(!response.ok)return null
     const data=await response.json()
     const logo=data?.leagues?.[0]?.logos?.find((item:{href?:string})=>typeof item.href==='string' && item.href.startsWith('https://a.espncdn.com/'))
     return logo?.href?([competitionId,logo.href] as const):null
    }catch{return null}
   }))
   if(cancelled)return
   const next:Record<string,string>={}
   results.forEach(item=>{if(item)next[item[0]]=item[1]})
   // Discover additional ESPN soccer competitions and use their published league marks.
   try{
    const directoryResponse=await fetch('https://site.api.espn.com/apis/site/v2/sports/soccer')
    if(directoryResponse.ok){
     const directory=await directoryResponse.json()
     const discovered=directory?.leagues??directory?.sports?.[0]?.leagues??[]
     const normalize=(value:string)=>value.toLocaleLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[^a-z0-9]/g,'')
     for(const competition of competitions){
      if(next[competition.id])continue
      const match=discovered.find((entry:{name?:string;displayName?:string;shortName?:string;abbreviation?:string;logos?:Array<{href?:string}>})=>
       [entry.name,entry.displayName,entry.shortName,entry.abbreviation].filter(Boolean).some(value=>normalize(value!)===normalize(competition.name))
      )
      const logo=match?.logos?.find((item:{href?:string})=>typeof item.href==='string'&&item.href.startsWith('https://a.espncdn.com/'))
      if(logo?.href)next[competition.id]=logo.href
     }
    }
   }catch{/* Keep verified direct league marks and visual fallbacks if discovery is unavailable. */}
   setLeagueLogos(next)
  }
  void loadLeagueLogos()
  return ()=>{cancelled=true}
 },[])
 const allCompetitions=useMemo(()=>listCompetitions({search:query}),[query])
 const filtered=useMemo(()=>allCompetitions.filter(item=>{
  if(region==='All')return true
  const selectedRegion=region.trim().toLocaleLowerCase()
  const competitionRegion=item.region.trim().toLocaleLowerCase()
  const competitionCountry=item.country.trim().toLocaleLowerCase()
  // Continental competitions are grouped under their confederation's region,
  // while the Continental filter continues to show every continental tournament.
  if(competitionRegion===selectedRegion)return true
  return competitionRegion==='continental' && item.kind==='continental' && competitionCountry===selectedRegion
 }),[allCompetitions,region])
 const total=listCompetitions().length
 if(selected) return <TeamDirectory competition={selected} onBack={()=>setSelected(null)}/>
 return <section className="league-directory">
 <div className="page-title"><span className="eyebrow">THE WORLD GAME</span><h1>League directory</h1><p>Explore domestic leagues and continental competitions from around the world.</p></div>
 <div className="league-summary"><Globe2 size={18}/><div><b>{total} competitions in the starter directory</b><span>Free local catalogue — no paid data service required.</span></div></div>
 <label className="league-search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search leagues or countries..." aria-label="Search leagues or countries"/></label>
 <div className="filter-row league-filters">{regions.map(r=><button key={r} className={region===r?'selected':''} onClick={()=>setRegion(r)}>{r}</button>)}</div>
 <div className="league-results-heading"><b>{filtered.length} results</b><span>Global competitions, including Myanmar leagues</span></div>
 {filtered.length?<div className="league-grid">{filtered.map(l=><button className="league-card league-card-button" key={l.id} onClick={()=>setSelected(l)}><span aria-hidden="true" className="league-logo-wrap" style={{width:46,height:46,borderRadius:12,display:'grid',placeItems:'center',background:'#f7f8fa',border:'1px solid #ffffff20',flexShrink:0,overflow:'hidden',padding:4}}>{leagueLogos[l.id]?<><img src={leagueLogos[l.id]} alt="" loading="lazy" style={{width:'100%',height:'100%',objectFit:'contain'}} onError={e=>{e.currentTarget.style.display='none';const fallback=e.currentTarget.nextElementSibling as HTMLElement|null;if(fallback)fallback.style.display='grid'}}/><span style={{display:'none',width:'100%',height:'100%',placeItems:'center',alignContent:'center',gap:1,background:'linear-gradient(145deg,#263b36,#17232b)',borderRadius:8}}><span style={{fontSize:15,lineHeight:1}}>{l.flag}</span><small style={{fontSize:8,fontWeight:800,color:'#c8f169',lineHeight:1}}>{competitionMark(l.name)}</small></span></>:<span style={{display:'grid',width:'100%',height:'100%',placeItems:'center',alignContent:'center',gap:1,background:'linear-gradient(145deg,#263b36,#17232b)',borderRadius:8}}><span style={{fontSize:15,lineHeight:1}}>{l.flag}</span><small style={{fontSize:8,fontWeight:800,color:'#c8f169',lineHeight:1}}>{competitionMark(l.name)}</small></span>}</span><div className="league-card-copy"><b>{l.name}</b><span>{l.country}</span></div><small>{l.tier}</small><ChevronRight className="league-card-arrow" size={15}/></button>)}</div>:<div className="empty-state"><strong>No competitions found</strong><p>Try another league, country or region.</p></div>}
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
   const {data,error}=await supabase.from('teams')
    .select('id,name,country,competition_ids,crest_url')
    .eq('is_active',true)
    .contains('competition_ids',[competition.id])
    .order('name')
   if(cancelled)return
   if(error){
    setAllTeams(listTeams({competitionId:competition.id}))
   }else{
    setAllTeams((data??[]).map(row=>({
     id:row.id,
     name:row.name,
     country:row.country??'',
     competitionIds:row.competition_ids??[],
     ...(row.crest_url?{crestUrl:row.crest_url}:{})
    })))
   }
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
