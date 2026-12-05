import { useMemo, useState } from 'react'
import { Search, Globe2, ShieldCheck } from 'lucide-react'
import { listCompetitionRegions, listCompetitions } from './footballData'
import type { FootballRegion } from './data/competitions'

export function LeagueDirectory(){
 const [query,setQuery]=useState('')
 const [region,setRegion]=useState<'All' | FootballRegion>('All')
 const regions=listCompetitionRegions()
 const filtered=useMemo(()=>listCompetitions({search:query,region}),[query,region])
 const total=listCompetitions().length
 return <section className="league-directory">
 <div className="page-title"><span className="eyebrow">THE WORLD GAME</span><h1>League directory</h1><p>Explore domestic leagues and continental competitions from around the world.</p></div>
 <div className="league-summary"><Globe2 size={18}/><div><b>{total} competitions in the starter directory</b><span>Free local catalogue — no paid data service required.</span></div></div>
 <label className="league-search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search leagues or countries..." aria-label="Search leagues or countries"/></label>
 <div className="filter-row league-filters">{regions.map(r=><button key={r} className={region===r?'selected':''} onClick={()=>setRegion(r)}>{r}</button>)}</div>
 <div className="league-results-heading"><b>{filtered.length} results</b><span>Myanmar clubs excluded</span></div>
 {filtered.length?<div className="league-grid">{filtered.map(l=><article className="league-card" key={l.id}><span className="league-flag">{l.flag}</span><div className="league-card-copy"><b>{l.name}</b><span>{l.country}</span></div><small>{l.tier}</small></article>)}</div>:<div className="empty-state"><strong>No competitions found</strong><p>Try another league, country or region.</p></div>}
 <div className="league-rights-note"><ShieldCheck size={16}/><span>Directory listings are for discovery. Live video appears only when GoalStream has approved Myanmar broadcast rights.</span></div>
 </section>
}
