import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Search, Globe2, ShieldCheck, Users, ChevronRight } from 'lucide-react'
import { listCompetitions, listTeams } from './footballData'
import type { FootballTeam } from './footballData'
import { supabase } from './supabase'
import { footballImageSrc } from './footballImages'
import type { FootballRegion, Competition } from './data/competitions'

type DirectoryCompetition = Competition & { logoUrl?: string; directoryStatus?: string | null; apiFootballId?: number | null }
type CompetitionRow = {
  id: string; name: string; country: string | null; region: string | null
  tier: string | null; flag: string | null; kind: string | null; logo_url: string | null; data_status?: string | null; api_football_id?: number | null
}
type TeamRow = {
  id: string; name: string; country: string | null; competition_ids: string[] | null; crest_url: string | null
}
const REGIONS: Array<'All' | FootballRegion> = ['All','Europe','Asia','Africa','North America','South America','Oceania','Continental']
const LEAGUE_LOGO_IDS: Record<string, number> = {
 'comp-001':39,'comp-002':40,'comp-003':140,'comp-004':141,'comp-005':135,'comp-006':136,
 'comp-007':78,'comp-008':79,'comp-009':61,'comp-010':62,'comp-011':88,'comp-012':94,
 'comp-013':144,'comp-014':179,'comp-015':203,'comp-016':235,'comp-017':218,'comp-018':207,
 'comp-019':98,'comp-020':292,'comp-021':169,'comp-025':188,'comp-026':262,'comp-027':253,
 'comp-028':255,'comp-030':71,'comp-031':72,'comp-032':128,'comp-033':239,'comp-034':265,
 'comp-035':281,'comp-036':288,'comp-037':233,'comp-038':200,'comp-039':202,'comp-040':186,
 'comp-043':2,'comp-044':3,'comp-045':848,'comp-047':12,'comp-048':16,'comp-049':13,'comp-050':11
}
const TEAM_COMPETITION_ALIASES: Record<string,string[]> = {
  ...Object.fromEntries(Object.entries(LEAGUE_LOGO_IDS).map(([id,providerId])=>[id,['api-football-league-'+providerId]])),
  // Provider aliases keep seeded Asian leagues connected to imported clubs.
  'comp-022':['api-football-league-307'],
  'comp-023':['api-football-league-305'],
  'comp-024':['api-football-league-301'],
}
const COUNTRY_FLAGS: Record<string,string> = {
  England:'🏴',Scotland:'🏴',Wales:'🏴',Spain:'🇪🇸',Italy:'🇮🇹',Germany:'🇩🇪',France:'🇫🇷',
  Netherlands:'🇳🇱',Portugal:'🇵🇹',Belgium:'🇧🇪',Türkiye:'🇹🇷',Turkey:'🇹🇷',Russia:'🇷🇺',
  Japan:'🇯🇵','South Korea':'🇰🇷',China:'🇨🇳', 'Saudi Arabia':'🇸🇦',Qatar:'🇶🇦',Australia:'🇦🇺',
  Mexico:'🇲🇽',Canada:'🇨🇦',Brazil:'🇧🇷',Argentina:'🇦🇷',Colombia:'🇨🇴',Chile:'🇨🇱',
  Peru:'🇵🇪','South Africa':'🇿🇦',Egypt:'🇪🇬',Morocco:'🇲🇦',Tunisia:'🇹🇳',Algeria:'🇩🇿',
  Ghana:'🇬🇭',Nigeria:'🇳🇬',Myanmar:'🇲🇲',India:'🇮🇳',Thailand:'🇹🇭',Malaysia:'🇲🇾',
  Indonesia:'🇮🇩',Vietnam:'🇻🇳',Bangladesh:'🇧🇩',Africa:'🌍',Asia:'🌏',Europe:'🌍',
  'North America':'🌎','South America':'🌎',Oceania:'🌊'
}
const CONTINENT_COUNTRIES: Record<string, FootballRegion> = {
  Myanmar:'Asia',India:'Asia',Thailand:'Asia',Malaysia:'Asia',Indonesia:'Asia',Vietnam:'Asia',
  Bangladesh:'Asia',Japan:'Asia','South Korea':'Asia',China:'Asia','Saudi Arabia':'Asia',
  Qatar:'Asia',Australia:'Oceania','New Zealand':'Oceania',Brazil:'South America',
  Argentina:'South America',Colombia:'South America',Chile:'South America',Peru:'South America',
  Mexico:'North America',Canada:'North America','United States':'North America',
  'South Africa':'Africa',Egypt:'Africa',Morocco:'Africa',Tunisia:'Africa',Algeria:'Africa',
  Ghana:'Africa',Nigeria:'Africa',England:'Europe',Scotland:'Europe',Wales:'Europe',
  Spain:'Europe',Italy:'Europe',Germany:'Europe',France:'Europe',Netherlands:'Europe',
  Portugal:'Europe',Belgium:'Europe',Türkiye:'Europe',Turkey:'Europe',Russia:'Europe',
  Angola:'Africa',Armenia:'Europe',Aruba:'North America',Azerbaijan:'Asia',Bahrain:'Asia',
  Belarus:'Europe',Bosnia:'Europe',Bulgaria:'Europe','Burkina-Faso':'Africa',Burundi:'Africa',
  Cambodia:'Asia',Cameroon:'Africa',Congo:'Africa','Congo-DR':'Africa',Croatia:'Europe',Cyprus:'Europe',
  Ethiopia:'Africa',Georgia:'Europe',Gibraltar:'Europe','Hong-Kong':'Asia',Hungary:'Europe',Iran:'Asia',
  Iraq:'Asia',Israel:'Asia','Ivory-Coast':'Africa',Kenya:'Africa',Kuwait:'Asia',Laos:'Asia',
  Lebanon:'Asia',Lesotho:'Africa',Libya:'Africa',Macedonia:'Europe',Malawi:'Africa',Mali:'Africa',
  Malta:'Europe',Mauritania:'Africa',Moldova:'Europe',Montenegro:'Europe',Oman:'Asia',Philippines:'Asia',
  Romania:'Europe',Rwanda:'Africa',Serbia:'Europe',Singapore:'Asia',Slovakia:'Europe',Sudan:'Africa',
  Syria:'Asia',Tanzania:'Africa','Trinidad-And-Tobago':'North America',Uzbekistan:'Asia',Zambia:'Africa',
  'South-Africa':'Africa','Saudi-Arabia':'Asia','South-Korea':'Asia','United-Arab-Emirates':'Asia',
  'United States / Canada':'North America',USA:'North America',World:'Continental'
};

const normalizeKind = (kind: string | null): Competition['kind'] =>
  kind === 'continental' ? 'continental' : kind === 'international' ? 'international' : 'domestic'
function toCompetition(row: CompetitionRow): DirectoryCompetition {
  const country = row.country || 'International'
  const kind = normalizeKind(row.kind)
  const storedRegion = row.region as FootballRegion | null
  const normalizedCountry = country.toLocaleLowerCase().replace(/[-_]+/g,' ').replace(/\s+/g,' ').trim()
  const countryRegion = Object.entries(CONTINENT_COUNTRIES).find(([name]) =>
    name.toLocaleLowerCase().replace(/[-_]+/g,' ').replace(/\s+/g,' ').trim() === normalizedCountry
  )?.[1]
  // Country geography wins over stale imported region values (e.g. Australia was
  // incorrectly tagged Asia by the older live-fixture sync path).
  const region = kind === 'continental' ? 'Continental'
    : countryRegion ?? (storedRegion && storedRegion !== 'Continental' && REGIONS.includes(storedRegion)
      ? storedRegion : 'Europe')
  return {
    id: row.id, name: row.name, country, region, tier: row.tier || (kind === 'continental' ? 'Continental' : 'League'),
    flag: row.flag || COUNTRY_FLAGS[country] || '🌍', kind, dataStatus: 'seed',
    apiFootballId: row.api_football_id ?? null,
    directoryStatus: row.data_status,
    ...(row.logo_url ? { logoUrl: row.logo_url } : {})
  }
}
function leagueLogoUrl(competition: DirectoryCompetition): string | undefined {
  if (competition.logoUrl) return competition.logoUrl
  const apiId = competition.id.match(/^api-football-league-(\d+)$/)?.[1]
  const fallbackId = apiId ? Number(apiId) : LEAGUE_LOGO_IDS[competition.id]
  return fallbackId ? `https://media.api-sports.io/football/leagues/${fallbackId}.png` : undefined
}
function leagueInitials(name: string) {
  return name.replace(/[^\p{L}\p{N} ]/gu,' ').trim().split(/\s+/).filter(Boolean).slice(0,3).map(word=>Array.from(word)[0]?.toUpperCase()??'').join('')
}
async function fetchAllCompetitions(): Promise<DirectoryCompetition[]> {
  if (!supabase) return listCompetitions({region:'All'}) as DirectoryCompetition[]
  const rows: CompetitionRow[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('competitions')
      .select('id,name,country,region,tier,flag,kind,logo_url,data_status,api_football_id')
      .eq('is_active', true).order('name').order('id').range(from, from + 999)
    if (error) throw error
    const batch = (data ?? []) as CompetitionRow[]
    rows.push(...batch)
    if (batch.length < 1000) break
  }
  const merged = new Map<string,DirectoryCompetition>()
  listCompetitions({region:'All'}).forEach(item=>merged.set(item.id,item as DirectoryCompetition))
  const duplicateProviderIds = new Set(Object.values(TEAM_COMPETITION_ALIASES).flat())
  rows.filter(row=>!duplicateProviderIds.has(row.id)).forEach(row=>merged.set(row.id,toCompetition(row)))
  for(const [parentId,aliases] of Object.entries(TEAM_COMPETITION_ALIASES)){
    const parent=merged.get(parentId)
    const alias=rows.find(row=>aliases.includes(row.id))
    if(parent&&alias) merged.set(parentId,{...parent,directoryStatus:String(parent.directoryStatus??'').startsWith('api-football-directory:')?parent.directoryStatus:alias.data_status??parent.directoryStatus,logoUrl:parent.logoUrl??alias.logo_url??undefined})
  }
  return [...merged.values()].sort((a,b)=>a.name.localeCompare(b.name))
}

export function LeagueDirectory({onTeamSelect}:{onTeamSelect?:(teamId:string)=>void}) {
  const [query,setQuery]=useState('')
  const [region,setRegion]=useState<'All' | FootballRegion>('All')
  const [selected,setSelected]=useState<DirectoryCompetition|null>(null)
  const [allCompetitions,setAllCompetitions]=useState<DirectoryCompetition[]>(()=>listCompetitions({region:'All'}) as DirectoryCompetition[])
  const [loading,setLoading]=useState(true)
  const [loadError,setLoadError]=useState('')
  const [regionTeams,setRegionTeams]=useState<FootballTeam[]>([])
  const [regionTeamsLoading,setRegionTeamsLoading]=useState(false)
  const [regionTeamsError,setRegionTeamsError]=useState('')
  const [globalTeams,setGlobalTeams]=useState<FootballTeam[]>([])
  const [globalTeamsLoading,setGlobalTeamsLoading]=useState(false)
  const [globalTeamsError,setGlobalTeamsError]=useState('')
  const [showAllTeams,setShowAllTeams]=useState(false)
  const [allTeams,setAllTeams]=useState<FootballTeam[]>([])
  const [allTeamsLoading,setAllTeamsLoading]=useState(false)
  const [allTeamsError,setAllTeamsError]=useState('')
  const [allTeamsPage,setAllTeamsPage]=useState(1)
  const ALL_TEAMS_PAGE_SIZE=60
  useEffect(()=>{
    let cancelled=false
    void fetchAllCompetitions().then(items=>{
      if(!cancelled){setAllCompetitions(items);setLoadError('')}
    }).catch(error=>{
      console.error('Global league directory could not be loaded:',error)
      if(!cancelled)setLoadError('Live catalogue could not be reached. Showing the locally available competitions instead.')
    }).finally(()=>{if(!cancelled)setLoading(false)})
    return ()=>{cancelled=true}
  },[])
  useEffect(()=>{
    let cancelled=false
    const term=query.trim()
    if(term.length<2){
      setGlobalTeams([])
      setGlobalTeamsLoading(false)
      setGlobalTeamsError('')
      return
    }
    const pattern = '%' + term.replace(/[\\%_]/g, '\\$&') + '%'
    setGlobalTeamsLoading(true)
    setGlobalTeamsError('')
    async function searchEveryTeam(){
      const local=listTeams({search:term})
      if(!supabase){
        if(!cancelled)setGlobalTeams(local)
        return
      }
      const [byName,byCountry]=await Promise.all([
        supabase.from('teams').select('id,name,country,competition_ids,crest_url').eq('is_active',true).ilike('name',pattern).order('name').limit(100),
        supabase.from('teams').select('id,name,country,competition_ids,crest_url').eq('is_active',true).ilike('country',pattern).order('name').limit(100)
      ])
      if(byName.error)throw byName.error
      if(byCountry.error)throw byCountry.error
      if(cancelled)return
      const merged=new Map<string,FootballTeam>()
      local.forEach(team=>merged.set(team.id,team))
      ;[...(byName.data??[]),...(byCountry.data??[])].forEach((row:TeamRow)=>merged.set(row.id,{
        id:row.id,name:row.name,country:row.country??'',
        competitionIds:row.competition_ids??[],...(row.crest_url?{crestUrl:row.crest_url}:{})
      }))
      setGlobalTeams([...merged.values()].sort((a,b)=>a.name.localeCompare(b.name)))
    }
    void searchEveryTeam().catch(error=>{
      console.error('Global team search failed:',error)
      if(!cancelled){
        setGlobalTeams(listTeams({search:term}))
        setGlobalTeamsError('Live team search is temporarily unavailable. Showing locally available matches.')
      }
    }).finally(()=>{if(!cancelled)setGlobalTeamsLoading(false)})
    return ()=>{cancelled=true}
  },[query])

  useEffect(()=>{
    let cancelled=false
    if(!showAllTeams)return
    setAllTeamsLoading(true)
    setAllTeamsError('')
    async function loadEveryTeam(){
      if(!supabase){
        if(!cancelled)setAllTeams(listTeams().sort((x,y)=>x.name.localeCompare(y.name)))
        return
      }
      const rows:TeamRow[]=[]
      for(let from=0;;from+=1000){
        const {data,error}=await supabase.from('teams').select('id,name,country,competition_ids,crest_url')
          .eq('is_active',true).order('name').order('id').range(from,from+999)
        if(error)throw error
        const batch=(data??[]) as TeamRow[]
        rows.push(...batch)
        if(batch.length<1000)break
      }
      if(cancelled)return
      const merged=new Map<string,FootballTeam>()
      listTeams().forEach(team=>merged.set(team.id,team))
      rows.forEach(row=>merged.set(row.id,{id:row.id,name:row.name,country:row.country??'',competitionIds:row.competition_ids??[],...(row.crest_url?{crestUrl:row.crest_url}:{})}))
      setAllTeams([...merged.values()].sort((x,y)=>x.name.localeCompare(y.name)))
    }
    void loadEveryTeam().catch(error=>{
      console.error('All teams directory could not be loaded:',error)
      if(!cancelled){setAllTeams(listTeams().sort((x,y)=>x.name.localeCompare(y.name)));setAllTeamsError('The complete live team catalogue could not be reached. Showing locally available teams.')}
    }).finally(()=>{if(!cancelled)setAllTeamsLoading(false)})
    return ()=>{cancelled=true}
  },[showAllTeams])
  useEffect(()=>{
    let cancelled=false
    if(region==='All'){
      setRegionTeams([])
      setRegionTeamsLoading(false)
      setRegionTeamsError('')
      return
    }
    const competitionIds=allCompetitions.filter(item=>item.region===region).flatMap(item=>[
      item.id,
      ...(TEAM_COMPETITION_ALIASES[item.id]??[]),
      ...(item.apiFootballId?['api-football-league-'+item.apiFootballId]:[])
    ])
    const localTeams=listTeams().filter(team=>team.competitionIds.some(id=>competitionIds.includes(id)))
    setRegionTeamsLoading(true)
    setRegionTeamsError('')
    async function loadRegionTeams(){
      if(!supabase || !competitionIds.length){
        if(!cancelled)setRegionTeams(localTeams)
        return
      }
      const rows:TeamRow[]=[]
      for(let from=0;;from+=1000){
        const {data,error}=await supabase.from('teams')
          .select('id,name,country,competition_ids,crest_url')
          .eq('is_active',true).overlaps('competition_ids',competitionIds)
          .order('name').order('id').range(from,from+999)
        if(error)throw error
        const batch=(data??[]) as TeamRow[]
        rows.push(...batch)
        if(batch.length<1000)break
      }
      if(cancelled)return
      const merged=new Map<string,FootballTeam>()
      localTeams.forEach(team=>merged.set(team.id,team))
      rows.forEach(row=>merged.set(row.id,{
        id:row.id,name:row.name,country:row.country??'',
        competitionIds:row.competition_ids??[],...(row.crest_url?{crestUrl:row.crest_url}:{})
      }))
      setRegionTeams([...merged.values()].sort((a,b)=>a.name.localeCompare(b.name)))
    }
    void loadRegionTeams().catch(error=>{
      console.error('Regional clubs could not be loaded:',error)
      if(!cancelled){
        setRegionTeams(localTeams)
        setRegionTeamsError('Some regional clubs could not be loaded. Showing locally available clubs.')
      }
    }).finally(()=>{if(!cancelled)setRegionTeamsLoading(false)})
    return ()=>{cancelled=true}
  },[region,allCompetitions])
  const filtered=useMemo(()=>{
    const term=query.trim().toLocaleLowerCase()
    return allCompetitions.filter(item=>(region==='All'||item.region===region) &&
      (!term||[item.name,item.country,item.region,item.tier].some(value=>String(value??'').toLocaleLowerCase().includes(term))))
  },[allCompetitions,query,region])
  if(selected) return <TeamDirectory competition={selected} onBack={()=>setSelected(null)}/>
  return <section className="league-directory">
    <div className="page-title"><span className="eyebrow">THE WORLD GAME</span><h1>{showAllTeams?'All Teams':'Leagues around the world'}</h1><p>{showAllTeams?'Choose any club to see its recent results and upcoming fixtures, then open a match for the full Match Centre.':'Explore football competitions by country and continent, then discover every club in each league.'}</p></div>
    <div className="league-summary"><Globe2 size={18}/><div><b>{allCompetitions.length.toLocaleString()} competitions</b><span>{loading?'Updating the global catalogue…':'Worldwide competition catalogue · league badges where available'}</span></div></div>
    <label className="league-search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search leagues, countries or teams…" aria-label="Search leagues, countries or teams"/></label>
    {!showAllTeams&&region==='All'&&!query.trim()&&<section className="popular-leagues">
      <div className="league-results-heading"><b>Popular leagues</b><span>Quick access to major competitions</span></div>
      <div className="popular-league-grid">{['comp-001','comp-003','comp-005','comp-007','comp-009'].map(id=>{
        const item=allCompetitions.find(competition=>competition.id===id)
        if(!item)return null
        const logo=leagueLogoUrl(item)
        return <button className="league-card league-card-button" key={item.id} onClick={()=>setSelected(item)}>
          <span className="league-logo-wrap"><img src={footballImageSrc(logo)} alt="" loading="lazy" onError={event=>{event.currentTarget.style.display='none';const fallback=event.currentTarget.nextElementSibling as HTMLElement|null;if(fallback)fallback.style.display='grid'}}/><span className="league-logo-fallback" style={{display:logo?'none':'grid'}}>{item.flag}<small>{leagueInitials(item.name)}</small></span></span>
          <span className="league-card-copy"><b>{item.name}</b><span>{item.country}</span></span><small>{item.tier}</small><ChevronRight className="league-card-arrow" size={15}/>
        </button>
      })}</div>
    </section>}
    <div className="directory-view-switch" role="group" aria-label="Directory view">
      <button type="button" className={!showAllTeams?'selected':''} onClick={()=>setShowAllTeams(false)}>Leagues</button>
      <button type="button" className={showAllTeams?'selected':''} onClick={()=>{setShowAllTeams(true);setAllTeamsPage(1)}}>All Teams</button>
    </div>
    {showAllTeams&&(()=>{
      const term=query.trim().toLocaleLowerCase()
      const matching=allTeams.filter(team=>[team.name,team.country].some(value=>String(value??'').toLocaleLowerCase().includes(term)))
      const pageCount=Math.max(1,Math.ceil(matching.length/ALL_TEAMS_PAGE_SIZE))
      const safePage=Math.min(allTeamsPage,pageCount)
      const visible=matching.slice((safePage-1)*ALL_TEAMS_PAGE_SIZE,safePage*ALL_TEAMS_PAGE_SIZE)
      return <section className="all-teams-directory">
        <div className="league-results-heading"><b>{matching.length.toLocaleString()} teams</b><span>{allTeamsLoading?'Loading the complete club catalogue…':'All active clubs · alphabetical order'}</span></div>
        {allTeamsError&&<div className="league-load-note" role="status">{allTeamsError}</div>}
        {allTeamsLoading?<div className="team-empty"><Users size={26}/><b>Loading all teams…</b></div>
          :visible.length?<div className="team-grid">{visible.map(team=><button type="button" className="team-card all-team-card" key={team.id} onClick={()=>onTeamSelect?.(team.id)} aria-label={'View matches for '+team.name}>
            <div className="team-crest">{team.crestUrl&&<img src={footballImageSrc(team.crestUrl)} alt="" loading="lazy" onError={event=>{event.currentTarget.style.display='none';const fallback=event.currentTarget.nextElementSibling as HTMLElement|null;if(fallback)fallback.style.display='grid'}}/>}<span style={{display:team.crestUrl?'none':'grid'}} aria-hidden="true">{team.name.slice(0,2).toUpperCase()}</span></div>
            <div><b>{team.name}</b><span>{team.country||'Club'}</span></div>
            <span className="all-team-card-arrow" aria-hidden="true">›</span>
          </button>)}</div>:<div className="team-empty"><Users size={26}/><b>No teams found</b><p>Try another club name or country.</p></div>}
        {!allTeamsLoading&&matching.length>ALL_TEAMS_PAGE_SIZE&&<div className="all-teams-pagination">
          <button type="button" disabled={safePage<=1} onClick={()=>setAllTeamsPage(page=>Math.max(1,page-1))}>Previous</button>
          <span>Page {safePage} of {pageCount}</span>
          <button type="button" disabled={safePage>=pageCount} onClick={()=>setAllTeamsPage(page=>Math.min(pageCount,page+1))}>Next</button>
        </div>}
      </section>
    })()}
    {!showAllTeams&&<div className="filter-row league-filters">{REGIONS.map(item=><button key={item} className={region===item?'selected':''} onClick={()=>setRegion(item)}>{item}</button>)}</div>}
    {!showAllTeams&&<div className="league-results-heading"><b>{filtered.length.toLocaleString()} results</b><span>Global competitions and continental cups</span></div>}
    {!showAllTeams&&loadError&&<div className="league-load-note" role="status">{loadError}</div>}
    {!showAllTeams&&(filtered.length?<div className="league-grid">{filtered.map(item=>{
      const logo=leagueLogoUrl(item)
      return <button className="league-card league-card-button" key={item.id} onClick={()=>setSelected(item)}>
        <span className="league-logo-wrap"><img src={footballImageSrc(logo)} alt="" loading="lazy" onError={event=>{event.currentTarget.style.display='none';const fallback=event.currentTarget.nextElementSibling as HTMLElement|null;if(fallback)fallback.style.display='grid'}}/><span className="league-logo-fallback" style={{display:logo?'none':'grid'}}>{item.flag}<small>{leagueInitials(item.name)}</small></span></span>
        <span className="league-card-copy"><b>{item.name}</b><span>{item.country}</span></span>
        <small>{item.tier}</small><ChevronRight className="league-card-arrow" size={15}/>
      </button>
    })}</div>:<div className="empty-state"><strong>{loading?'Loading competitions…':'No competitions found'}</strong><p>Try another league, country or region.</p></div>)}
    {!showAllTeams&&query.trim().length>=2&&<section className="global-team-search">
      <div className="league-results-heading"><b>{globalTeams.length.toLocaleString()} team matches</b><span>Search across all competitions</span></div>
      {globalTeamsError&&<div className="league-load-note" role="status">{globalTeamsError}</div>}
      {globalTeamsLoading?<div className="team-empty"><Users size={26}/><b>Searching teams…</b></div>
        :globalTeams.length?<div className="team-grid">{globalTeams.map(team=><article className="team-card" key={team.id}>
          <div className="team-crest">{team.crestUrl&&<img src={footballImageSrc(team.crestUrl)} alt="" loading="lazy" onError={event=>{event.currentTarget.style.display='none';const fallback=event.currentTarget.nextElementSibling as HTMLElement|null;if(fallback)fallback.style.display='grid'}}/>}<span style={{display:team.crestUrl?'none':'grid'}} aria-hidden="true">{team.name.slice(0,2).toUpperCase()}</span></div>
          <div><b>{team.name}</b><span>{team.country||'Club'}</span></div>
        </article>)}</div>:<div className="team-empty"><Users size={26}/><b>No teams match “{query.trim()}”</b><p>Try the club's full or shorter name</p></div>}
    </section>}
    {!showAllTeams&&region!=='All'&&<section className="regional-team-section">
      <div className="league-results-heading"><b>{regionTeams.length.toLocaleString()} teams in {region}</b><span>Clubs across all listed {region} leagues</span></div>
      {regionTeamsError&&<div className="league-load-note" role="status">{regionTeamsError}</div>}
      {regionTeamsLoading?<div className="team-empty"><Users size={26}/><b>Loading {region} teams…</b></div>
        :regionTeams.length?<div className="team-grid">{regionTeams.filter(team=>[team.name,team.country].some(value=>value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))).map(team=><article className="team-card" key={team.id}>
          <div className="team-crest">{team.crestUrl&&<img src={footballImageSrc(team.crestUrl)} alt="" loading="lazy" onError={event=>{event.currentTarget.style.display='none';const fallback=event.currentTarget.nextElementSibling as HTMLElement|null;if(fallback)fallback.style.display='grid'}}/>}<span style={{display:team.crestUrl?'none':'grid'}} aria-hidden="true">{team.name.slice(0,2).toUpperCase()}</span></div>
          <div><b>{team.name}</b><span>{team.country||region}</span></div>
        </article>)}</div>:<div className="team-empty"><Users size={26}/><b>No regional clubs available yet</b><p>Try another region or check back after the next verified club import.</p></div>}
    </section>}
    <div className="league-rights-note"><ShieldCheck size={16}/><span>League and club listings are for discovery only. A listing does not imply live broadcast rights.</span></div>
  </section>
}

function TeamDirectory({competition,onBack}:{competition:DirectoryCompetition;onBack:()=>void}) {
  const [query,setQuery]=useState('')
  const [allTeams,setAllTeams]=useState<FootballTeam[]>(()=>listTeams({competitionId:competition.id}))
  const [loading,setLoading]=useState(true)
  const [loadError,setLoadError]=useState('')
  useEffect(()=>{
    let cancelled=false
    async function loadTeams(){
      if(!supabase){if(!cancelled){setAllTeams(listTeams({competitionId:competition.id}));setLoading(false)}return}
      const rows:TeamRow[]=[]
      for(let from=0;;from+=1000){
        const {data,error}=await supabase.from('teams')
          .select('id,name,country,competition_ids,crest_url')
          .eq('is_active',true).overlaps('competition_ids',[competition.id,...(TEAM_COMPETITION_ALIASES[competition.id]??[]),...(competition.apiFootballId?['api-football-league-'+competition.apiFootballId]:[])])
          .order('name').order('id').range(from,from+999)
        if(error)throw error
        const batch=(data??[]) as TeamRow[]
        rows.push(...batch)
        if(batch.length<1000)break
      }
      if(cancelled)return
      // Supabase is the source of truth whenever it returns live club rows.
      // The browser's admin cache can contain retired clubs and duplicate aliases;
      // only use it as a fallback when the live competition query is empty.
      const liveTeams=rows.map(row=>({
        id:row.id,name:row.name,country:row.country??'',
        competitionIds:row.competition_ids??[],...(row.crest_url?{crestUrl:row.crest_url}:{})
      }))
      const sourceTeams=liveTeams.length?liveTeams:listTeams({competitionId:competition.id})
      const normalizeClubName=(name:string)=>{
        const normalized=name.toLocaleLowerCase()
          .normalize('NFKD').replace(/[\\u0300-\\u036f]/g,'')
          .replace(/[^a-z0-9]/g,'')
        const aliases:Record<string,string>={'afcbournemouth':'bournemouth'}
        return aliases[normalized]??normalized
      }
      const uniqueTeams=new Map<string,FootballTeam>()
      sourceTeams.forEach(team=>{
        const key=normalizeClubName(team.name)
        if(key&&!uniqueTeams.has(key))uniqueTeams.set(key,team)
      })
      setAllTeams([...uniqueTeams.values()].sort((a,b)=>a.name.localeCompare(b.name)))
      setLoadError('')
    }
    void loadTeams().catch(error=>{
      console.error('League clubs could not be loaded:',error)
      if(!cancelled)setLoadError('The live club list is temporarily unavailable. Locally cached clubs are shown where available.')
    }).finally(()=>{if(!cancelled)setLoading(false)})
    return ()=>{cancelled=true}
  },[competition.id])
  const teams=useMemo(()=>allTeams.filter(team=>[team.name,team.country].some(value=>value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))),[allTeams,query])
  return <section className="team-directory">
    <button className="back-link" onClick={onBack}><ArrowLeft size={15}/> Back to leagues</button>
    <div className="page-title"><span className="eyebrow">{competition.country.toUpperCase()} · {competition.tier.toUpperCase()}</span><h1>{competition.name}</h1><p>Clubs registered to this competition.</p></div>
    <div className="league-summary"><Users size={18}/><div><b>{allTeams.length.toLocaleString()} teams</b><span>{loading?'Loading verified club records…':competition.directoryStatus?.includes(':pending:')?'Club list is queued for verified provider import. It is added in daily batches.':'Verified club records with team badges where available'}</span></div></div>
    <label className="league-search"><Search size={17}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search teams…" aria-label="Search teams"/></label>
    {loadError&&<div className="league-load-note" role="status">{loadError}</div>}
    {loading?<div className="team-empty"><Users size={30}/><b>Loading clubs…</b></div>:teams.length?<div className="team-grid">{teams.map(team=><article className="team-card" key={team.id}>
      <div className="team-crest">{team.crestUrl&&<img src={footballImageSrc(team.crestUrl)} alt="" loading="lazy" onError={event=>{event.currentTarget.style.display='none';const fallback=event.currentTarget.nextElementSibling as HTMLElement|null;if(fallback)fallback.style.display='grid'}}/>}<span style={{display:team.crestUrl?'none':'grid'}} aria-hidden="true">{team.name.slice(0,2).toUpperCase()}</span></div>
      <div><b>{team.name}</b><span>{team.country||competition.country}</span></div>
    </article>)}</div>:<div className="team-empty"><Users size={30}/><b>{query?'No teams match your search':'No linked clubs yet'}</b><p>{query?'Try another club name or clear your search.':'This competition is listed, but no verified club records are currently linked to it.'}</p></div>}
    <div className="league-rights-note"><ShieldCheck size={16}/><span>Club listings are informational and do not indicate live broadcast availability.</span></div>
  </section>
}
