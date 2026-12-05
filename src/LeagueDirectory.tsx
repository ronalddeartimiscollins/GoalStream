import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Search, Globe2, ShieldCheck, Users, ChevronRight } from 'lucide-react'
import { listCompetitionRegions, listCompetitions, listTeams } from './footballData'
import type { FootballTeam } from './footballData'
import { supabase } from './supabase'
import type { FootballRegion } from './data/competitions'
import type { Competition } from './data/competitions'

function competitionMark(name:string){
 const words=name.replace(/[^\\p{L}\\p{N} ]/gu,' ').trim().split(/\\s+/).filter(Boolean)
 const known:Record<string,string>={'UEFA Champions League':'UCL','UEFA Europa League':'UEL','UEFA Conference League':'UEC','Myanmar National League':'MNL','Myanmar M League II':'M2','Premier League':'EPL','La Liga':'LL','Serie A':'SA','Bundesliga':'BL','Ligue 1':'L1','Major League Soccer':'MLS','AFC Champions League Elite':'ACLE'}
 return known[name]??words.slice(0,3).map(word=>Array.from(word)[0]?.toUpperCase()??'').join('')
}

export function LeagueDirectory(){
 const [query,setQuery]=useState('')
 const [region,setRegion]=useState<'All' | FootballRegion>('All')
 const [selected,setSelected]=useState<Competition | null>(null)
 const regions=listCompetitionRegions()
 const filtered=useMemo(()=>listCompetitions({search:query,region}),[query,region])
 const total=listCompetitions().length
 if(selected) return <TeamDirectory competition={selected} onBack={()=>setSelected(null)}/>
 return <section className="league-directory">
 <div className="page-title"><span className="eyebrow">THE WORLD GAME</span><h1>League directory</h1><p>Explore domestic leagues and continental competitions from around the world.</p></div>
 <div className="league-summary"><Globe2 size={18}/><div><b>{total} competitions in the starter directory</b><span>Free local catalogue — no paid data service required.</span></div></div>
 <label className="league-search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search leagues or countries..." aria-label="Search leagues or countries"/></label>
 <div className="filter-row league-filters">{regions.map(r=><button key={r} className={region===r?'selected':''} onClick={()=>setRegion(r)}>{r}</button>)}</div>
 <div className="league-results-heading"><b>{filtered.length} results</b><span>Global competitions, including Myanmar leagues</span></div>
 {filtered.length?<div className="league-grid">{filtered.map(l=><button className="league-card league-card-button" key={l.id} onClick={()=>setSelected(l)}><span aria-hidden="true" style={{width:42,height:42,borderRadius:13,display:'grid',placeItems:'center',alignContent:'center',gap:1,background:'linear-gradient(145deg,#263b36,#17232b)',border:'1px solid #c8f16955',boxShadow:'inset 0 0 14px #c8f16912',flexShrink:0}}><span style={{fontSize:16,lineHeight:1}}>{l.flag}</span><small style={{fontSize:8,fontWeight:800,letterSpacing:'.6px',color:'#c8f169',lineHeight:1}}>{competitionMark(l.name)}</small></span><div className="league-card-copy"><b>{l.name}</b><span>{l.country}</span></div><small>{l.tier}</small><ChevronRight className="league-card-arrow" size={15}/></button>)}</div>:<div className="empty-state"><strong>No competitions found</strong><p>Try another league, country or region.</p></div>}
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
