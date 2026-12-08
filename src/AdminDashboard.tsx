import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowLeft, Trash2, Pencil, ShieldAlert, Save, Database, Trophy, Users, CalendarDays, RefreshCw } from 'lucide-react'
import { competitions as seedCompetitions } from './data/competitions'
import { PremiumDashboard } from './PremiumDashboard'
import type { FootballMatch, FootballTeam } from './footballData'
import { makeId, loadAdminData, writeAdminData, type AdminData } from './adminStore'
import { supabase } from './supabase'
type Section='teams'|'matches'
const toLocalDateTimeInput=(value:string)=>{const d=new Date(value);const pad=(n:number)=>String(n).padStart(2,'0');return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`}
const fresh=():AdminData=>({competitions:[],teams:[],matches:[]})
export function AdminDashboard({onBack}:{onBack:()=>void}){
 const [data,setData]=useState<AdminData>(fresh),[section,setSection]=useState<Section>('teams'),[editing,setEditing]=useState<string|null>(null),[message,setMessage]=useState(''),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[syncing,setSyncing]=useState(false),[syncMessage,setSyncMessage]=useState('')
 const [mappingReviews,setMappingReviews]=useState<any[]>([])
 const [mappingLoading,setMappingLoading]=useState(false)
 const [mappingBusy,setMappingBusy]=useState<string|null>(null)
 const [mappingMessage,setMappingMessage]=useState('')
 useEffect(()=>{let active=true;loadAdminData().then(value=>{if(active)setData(value)}).catch(error=>{if(active)setMessage(error instanceof Error?error.message:'Could not load records from the database.')}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[])
 const [syncDate,setSyncDate]=useState(()=>new Date().toISOString().slice(0,10))
 const [eventMatchId,setEventMatchId]=useState('')
 const [team,setTeam]=useState({name:'',country:'',competitionId:'',crestUrl:''})
 const [match,setMatch]=useState({competitionId:'',homeTeamId:'',awayTeamId:'',kickoffAt:'',status:'scheduled' as FootballMatch['status']})
 const allComps=useMemo(()=>data.competitions.length?data.competitions:seedCompetitions,[data.competitions]),allTeams=data.teams
 const loadMappingReviews=async()=>{if(!supabase){setMappingMessage('Supabase is not configured.');return}setMappingLoading(true);setMappingMessage('Loading verified mapping candidates…');try{const {data:result,error}=await supabase.functions.invoke('team-mapping-admin',{body:{action:'list_pending'}});if(error)throw error;if(result?.error)throw new Error(result.error);setMappingReviews(result?.reviews??[]);setMappingMessage((result?.reviews??[]).length+' mapping reviews awaiting a decision.')}catch(error){setMappingMessage(error instanceof Error?error.message:'Could not load mapping reviews.')}finally{setMappingLoading(false)}}
 const resolveMapping=async(review:any,candidate:any)=>{const key=review.entity_type+':'+review.provider_entity_id;if(!supabase)return;setMappingBusy(key);setMappingMessage('Verifying provider ID and saving approved mapping…');try{const {data:result,error}=await supabase.functions.invoke('team-mapping-admin',{body:{action:'resolve',entity_type:review.entity_type,provider_entity_id:review.provider_entity_id,goalstream_entity_id:candidate.id}});if(error)throw error;if(result?.error)throw new Error(result.error);setMappingMessage('Verified mapping approved: '+review.provider_name+' → '+candidate.name);await loadMappingReviews()}catch(error){setMappingMessage(error instanceof Error?error.message:'Could not approve this mapping.')}finally{setMappingBusy(null)}}
 const rejectMapping=async(review:any)=>{const key=review.entity_type+':'+review.provider_entity_id;if(!supabase)return;setMappingBusy(key);try{const {data:result,error}=await supabase.functions.invoke('team-mapping-admin',{body:{action:'reject',entity_type:review.entity_type,provider_entity_id:review.provider_entity_id}});if(error)throw error;if(result?.error)throw new Error(result.error);setMappingReviews(rows=>rows.filter(row=>row.id!==review.id));setMappingMessage('Candidate rejected and left unmapped.')}catch(error){setMappingMessage(error instanceof Error?error.message:'Could not reject this mapping.')}finally{setMappingBusy(null)}}
 const syncLiveScores=async()=>{if(!supabase){setSyncMessage('Supabase is not configured.');return}setSyncing(true);setSyncMessage('Checking live fixtures with API-Football…');try{const {data:result,error}=await supabase.functions.invoke('sync-football',{body:{mode:'live'}});if(error)throw error;if(result?.error)throw new Error(result.error);const freshData=await loadAdminData();setData(freshData);setSyncMessage(`Sync complete: ${result.received} fixtures received, ${result.inserted} new and ${result.updated} updated. API requests remaining today: ${result.quota?.remaining??'unknown'}.`)}catch(error){setSyncMessage(error instanceof Error?error.message:'Live score sync failed. Check the API key and admin access.')}finally{setSyncing(false)}}
 const syncMatchesForDate=async()=>{if(!supabase){setSyncMessage('Supabase is not configured.');return}if(!/^\d{4}-\d{2}-\d{2}$/.test(syncDate)){setSyncMessage('Choose a valid match date.');return}setSyncing(true);setSyncMessage('Syncing fixtures for '+syncDate+'…');try{const {data:result,error}=await supabase.functions.invoke('sync-football',{body:{mode:'date',date:syncDate}});if(error)throw error;if(result?.error)throw new Error(result.error);const freshData=await loadAdminData();setData(freshData);setSyncMessage('Date sync complete: '+(result.received??0)+' fixtures received, '+(result.inserted??0)+' new and '+(result.updated??0)+' updated. API requests used: 1.')}catch(error){setSyncMessage(error instanceof Error?error.message:'Date fixture sync failed. Check API key and admin access.')}finally{setSyncing(false)}}
 const syncMatchEvents=async()=>{if(!supabase){setSyncMessage('Supabase is not configured.');return}const selected=data.matches.find(item=>item.id===eventMatchId);if(!selected?.providerMatchId){setSyncMessage('Choose a match that has been synced from API-Football first.');return}setSyncing(true);setSyncMessage('Loading match events… this uses 1 API request.');try{const {data:result,error}=await supabase.functions.invoke('sync-football',{body:{mode:'events',fixtureId:selected.providerMatchId}});if(error)throw error;if(result?.error)throw new Error(result.error);setSyncMessage('Match events synced: '+(result.saved??0)+' events saved. API requests used: 1.')}catch(error){setSyncMessage(error instanceof Error?error.message:'Match event sync failed.')}finally{setSyncing(false)}}
 const syncTeamLogos=async()=>{if(!supabase){setSyncMessage('Supabase is not configured.');return}setSyncing(true);setSyncMessage('Importing official global leagues, club teams and badges…');try{const {data:result,error}=await supabase.functions.invoke('sync-football',{body:{mode:'logos'}});if(error)throw error;if(result?.error)throw new Error(result.error);const freshData=await loadAdminData();setData(freshData);setSyncMessage(`Directory sync complete: ${result.catalogue_competitions??0} competitions in the catalogue; ${result.team_leagues_synced??0} leagues processed; ${result.teams_added??0} clubs added; ${result.teams_updated??0} clubs linked or updated; ${result.pending_leagues??0} leagues remain queued. API requests used: ${result.requests??'unknown'}.`)}catch(error){setSyncMessage(error instanceof Error?error.message:'Team logo sync failed. Check API key and admin access.')}finally{setSyncing(false)}}
 const save=async(next:AdminData)=>{if(saving)return;setSaving(true);setMessage('Saving to database…');try{await writeAdminData(next,data);setData(next);setEditing(null);setMessage('Saved to the GoalStream database.')}catch(error){let recovery='';try{const latest=await loadAdminData();setData(latest);recovery=' The latest database records have been reloaded.'}catch{recovery=' Reload the records before trying again; the current view may be out of date.'}setMessage(`Save did not complete cleanly. Because database changes use multiple requests, some earlier changes may already have succeeded. ${error instanceof Error?error.message:'Database save failed.'}${recovery}`)}finally{setSaving(false)}}
 const reset=()=>{setEditing(null);setTeam({name:'',country:'',competitionId:'',crestUrl:''});setMatch({competitionId:'',homeTeamId:'',awayTeamId:'',kickoffAt:'',status:'scheduled'})}
 const edit=(id:string)=>{setEditing(id);if(section==='teams'){const x=data.teams.find(v=>v.id===id);if(x)setTeam({name:x.name,country:x.country,competitionId:x.competitionIds[0]||'',crestUrl:x.crestUrl||''})}if(section==='matches'){const x=data.matches.find(v=>v.id===id);if(x)setMatch({competitionId:x.competitionId,homeTeamId:x.homeTeamId,awayTeamId:x.awayTeamId,kickoffAt:toLocalDateTimeInput(x.kickoffAt),status:x.status})}}
 const submit=(e:FormEvent)=>{e.preventDefault();setMessage('')
 if(section==='teams'){if(!team.name.trim()||!team.country.trim()||!team.competitionId)return setMessage('Team name, country and competition are required.');if(team.crestUrl&&!team.crestUrl.startsWith('https://'))return setMessage('Crest URL must use HTTPS.');const existingTeam=editing?data.teams.find(v=>v.id===editing):undefined;const competitionIds=[...new Set([...(existingTeam?.competitionIds??[]),team.competitionId])];const x:FootballTeam={id:editing||makeId('team'),name:team.name.trim(),country:team.country.trim(),competitionIds,...(team.crestUrl?{crestUrl:team.crestUrl}:existingTeam?.crestUrl?{crestUrl:existingTeam.crestUrl}:{})};save({...data,teams:editing?data.teams.map(v=>v.id===editing?x:v):data.teams.concat(x)})}
 if(section==='matches'){if(!match.competitionId||!match.homeTeamId||!match.awayTeamId||!match.kickoffAt)return setMessage('Complete every match field.');if(match.homeTeamId===match.awayTeamId)return setMessage('Home and away teams must be different.');const x:FootballMatch={id:editing||makeId('match'),...match,kickoffAt:new Date(match.kickoffAt).toISOString()};save({...data,matches:editing?data.matches.map(v=>v.id===editing?x:v):data.matches.concat(x)})}
 reset()
 }
 const remove=(id:string)=>{
  if(section==='teams'&&data.matches.some(item=>item.homeTeamId===id||item.awayTeamId===id)){
   setMessage('This team is linked to an existing match. Update or remove those matches before deleting the team.')
   return
  }
  const recordLabel=section==='teams'?'team':'match'
  if(!window.confirm(`Delete this ${recordLabel} from the shared GoalStream database? This action cannot be undone.`))return
  const next={...data,[section]:data[section].filter((x:{id:string})=>x.id!==id)}
  void save(next)
  reset()
 }
 const nav=[{id:'teams' as Section,label:'Teams',Icon:Users,count:data.teams.length},{id:'matches' as Section,label:'Matches',Icon:CalendarDays,count:data.matches.length}]
 return <section className="admin-dashboard admin-control-room">
  <div className="admin-hero">
   <div className="admin-hero-copy">
    <span className="eyebrow">GOALSTREAM / OPERATIONS</span>
    <h1>Control room</h1>
    <p>Your command centre for football data, memberships and platform operations.</p>
   </div>
   <div className="admin-hero-status"><span className="admin-status-pulse"></span><span><b>DATABASE ONLINE</b><small>Supabase connection configured</small></span></div>
  </div>
  <div className="admin-overview-grid">
   <article className="admin-overview-card"><span className="admin-overview-icon"><Trophy size={18}/></span><div><small>COMPETITIONS</small><b>{allComps.length.toLocaleString()}</b><span>League catalogue</span></div></article>
   <article className="admin-overview-card"><span className="admin-overview-icon"><Users size={18}/></span><div><small>CLUBS & TEAMS</small><b>{allTeams.length.toLocaleString()}</b><span>Registered teams</span></div></article>
   <article className="admin-overview-card"><span className="admin-overview-icon"><CalendarDays size={18}/></span><div><small>MATCH CENTRE</small><b>{data.matches.length.toLocaleString()}</b><span>Stored fixtures</span></div></article>
   <article className="admin-overview-card admin-overview-secure"><span className="admin-overview-icon"><ShieldAlert size={18}/></span><div><small>ACCESS CONTROL</small><b>Protected</b><span>Authorised admins only</span></div></article>
  </div>
  <section className="admin-operations-panel">
   <div className="admin-panel-heading"><div><span className="eyebrow">DATA CENTRE</span><h2>Live data tools</h2><p>Keep scores, fixtures, match events and team crests up to date.</p></div><span className="admin-panel-tag"><span className="admin-status-pulse"></span> SYNC TOOLS</span></div>
   <div className="admin-operation-grid">
    <button type="button" className="admin-operation-action primary" onClick={syncLiveScores} disabled={syncing}><span className="admin-operation-icon"><RefreshCw size={17} className={syncing?'spin':''}/></span><span><b>{syncing?'Syncing live scores…':'Sync live scores'}</b><small>Update active fixtures and results</small></span></button>
    <div className="admin-operation-action admin-operation-date"><span className="admin-operation-icon"><CalendarDays size={17}/></span><label htmlFor="goalstream-sync-date"><b>Sync fixtures by date</b><small>Choose a match day to import</small><input id="goalstream-sync-date" type="date" value={syncDate} onChange={e=>setSyncDate(e.target.value)} disabled={syncing}/></label><button type="button" onClick={syncMatchesForDate} disabled={syncing||!syncDate}>{syncing?'Working…':'Sync date'}</button></div>
    <div className="admin-operation-action admin-operation-date"><span className="admin-operation-icon"><CalendarDays size={17}/></span><label htmlFor="goalstream-event-match"><b>Match events</b><small>Load goals, cards and substitutions</small><select id="goalstream-event-match" value={eventMatchId} onChange={e=>setEventMatchId(e.target.value)} disabled={syncing}><option value="">Choose synced match</option>{data.matches.filter(item=>item.providerMatchId).map(item=><option key={item.id} value={item.id}>{allTeams.find(team=>team.id===item.homeTeamId)?.name??'Home'} vs {allTeams.find(team=>team.id===item.awayTeamId)?.name??'Away'} · {new Date(item.kickoffAt).toLocaleDateString()}</option>)}</select></label><button type="button" onClick={syncMatchEvents} disabled={syncing||!eventMatchId}>{syncing?'Working…':'Sync events'}</button></div>
    <button type="button" className="admin-operation-action" onClick={syncTeamLogos} disabled={syncing}><span className="admin-operation-icon"><RefreshCw size={17} className={syncing?'spin':''}/></span><span><b>{syncing?'Working…':'Sync global leagues & clubs'}</b><small>Import competitions, club lists and official badges</small></span></button>
   </div>
   {syncMessage&&<p className="admin-operation-feedback" role="status">{syncMessage}</p>}
  </section>
  <section className="admin-operations-panel mapping-review-panel">
   <div className="admin-panel-heading"><div><span className="eyebrow">IDENTITY VERIFICATION</span><h2>Team & competition mapping review</h2><p>Only exact, unique name-and-country matches are linked automatically. Ambiguous candidates need an administrator decision.</p></div><button type="button" className="admin-submit" onClick={loadMappingReviews} disabled={mappingLoading}>{mappingLoading?'Loading…':'Load pending reviews'}</button></div>
   {mappingMessage&&<p className="admin-operation-feedback" role="status">{mappingMessage}</p>}
   {mappingReviews.map((review:any)=>{const key=review.entity_type+':'+review.provider_entity_id;return <article className="mapping-review-card" key={review.id}>
    <div className="mapping-review-source"><span className="eyebrow">{review.entity_type==='team'?'TEAM':'COMPETITION'} · API-FOOTBALL ID {review.provider_entity_id}</span><b>{review.provider_name}</b><small>{review.provider_country||'Country not supplied'} · {review.candidates?.length??0} possible GoalStream records</small></div>
    <div className="mapping-review-candidates">{(review.candidates??[]).map((candidate:any)=><div className="mapping-review-candidate" key={candidate.id}><span><b>{candidate.name}</b><small>{candidate.country||'Country unknown'} · {candidate.id}</small></span><button type="button" onClick={()=>resolveMapping(review,candidate)} disabled={Boolean(mappingBusy)}>{mappingBusy===key?'Saving…':'Approve match'}</button></div>)}</div>
    <button type="button" className="mapping-review-reject" onClick={()=>rejectMapping(review)} disabled={Boolean(mappingBusy)}>Reject all candidates · keep unmapped</button>
   </article>})}
   {!mappingReviews.length&&!mappingLoading&&<p className="admin-help">Load the review queue to inspect ambiguous or country-conflicting provider identities. No provider API request is made by this action.</p>}
  </section>
  <div className="admin-premium-wrap"><PremiumDashboard/></div>
  <details className="admin-advanced-panel">
   <summary><span><b>Advanced database management</b><small>Manual team edits and individual fixture management</small></span><span className="admin-advanced-chevron">+</span></summary>
   <section className="admin-management-panel">
   <div className="admin-panel-heading"><div><span className="eyebrow">DATABASE MANAGEMENT</span><h2>Teams & matches</h2><p>Use these tools for manual corrections or to add individual records.</p></div></div>
   <div className="admin-tabs admin-premium-tabs">{nav.map(({id,label,Icon,count})=><button key={id} className={section===id?'selected':''} onClick={()=>{setSection(id);reset();setMessage('')}}><Icon size={16}/>{label}<span>{count.toLocaleString()}</span></button>)}</div>
   <div className="admin-workspace admin-premium-workspace">
    <form className="admin-form admin-premium-form" onSubmit={submit}>
     <div className="admin-form-heading"><div><span className="eyebrow">{editing?'EDIT RECORD':'MANUAL ENTRY'}</span><h2>{editing?'Update':'Add'} {section==='teams'?'team':'match'}</h2></div>{editing&&<button type="button" className="admin-cancel" onClick={reset}>Cancel</button>}</div>
     {section==='teams'&&<>
      <label>Team name<input value={team.name} onChange={e=>setTeam({...team,name:e.target.value})} required/></label>
      <div className="admin-form-row"><label>Country<input value={team.country} onChange={e=>setTeam({...team,country:e.target.value})} required/></label><label>Competition<select value={team.competitionId} onChange={e=>setTeam({...team,competitionId:e.target.value})} required><option value="">Choose league</option>{allComps.map(x=><option key={x.id} value={x.id}>{x.name} — {x.country}</option>)}</select></label></div>
      <label>Club crest URL (HTTPS)<input type="url" value={team.crestUrl} onChange={e=>setTeam({...team,crestUrl:e.target.value})} placeholder="https://..."/></label>
     </>}
     {section==='matches'&&<>
      <label>Competition<select value={match.competitionId} onChange={e=>setMatch({...match,competitionId:e.target.value,homeTeamId:'',awayTeamId:''})} required><option value="">Choose league</option>{allComps.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <div className="admin-form-row"><label>Home team<select value={match.homeTeamId} onChange={e=>setMatch({...match,homeTeamId:e.target.value})} required><option value="">Home team</option>{allTeams.filter(x=>x.competitionIds.includes(match.competitionId)).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>Away team<select value={match.awayTeamId} onChange={e=>setMatch({...match,awayTeamId:e.target.value})} required><option value="">Away team</option>{allTeams.filter(x=>x.competitionIds.includes(match.competitionId)).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div>
      <div className="admin-form-row"><label>Kick-off date<input type="date" value={match.kickoffAt.slice(0,10)} onChange={e=>setMatch({...match,kickoffAt:e.target.value+'T'+(match.kickoffAt.slice(11,16)||'20:00')})} required/></label><label>Kick-off time<input type="time" value={match.kickoffAt.slice(11,16)} onChange={e=>setMatch({...match,kickoffAt:match.kickoffAt.slice(0,10)+'T'+e.target.value})} required/></label></div>
      <div className="admin-form-row"><label>Status<select value={match.status} onChange={e=>setMatch({...match,status:e.target.value as FootballMatch['status']})}>{['scheduled','live','finished','postponed','cancelled'].map(x=><option key={x}>{x}</option>)}</select></label></div>
      <p className="admin-help">A match record does not publish video or grant broadcast rights.</p>
     </>}
     {message&&<p className="admin-message" role="status">{message}</p>}<button className="admin-submit" type="submit" disabled={saving}><Save size={15}/>{saving?'Saving…':editing?'Save changes':'Save record'}</button>
    </form>
    <div className="admin-records admin-premium-records"><div className="admin-records-title"><div><span className="eyebrow">DATABASE RECORDS</span><h2>{section==='teams'?'Teams':'Matches'}</h2></div><span>{data[section].length.toLocaleString()} records</span></div>
     {loading?<div className="admin-empty"><Database size={22}/><b>Loading records…</b></div>:data[section].length===0?<div className="admin-empty"><Database size={22}/><b>No records yet</b><span>Records synced from football data will appear here.</span></div>:data[section].map((item:any)=><div className="admin-record" key={item.id}><div><b>{section==='matches'?(allTeams.find(x=>x.id===item.homeTeamId)?.name||'Unknown')+' vs '+(allTeams.find(x=>x.id===item.awayTeamId)?.name||'Unknown'):item.name}</b><span>{section==='teams'?item.country+' · '+(allComps.find(x=>x.id===item.competitionIds[0])?.name||'Competition'):(allComps.find(x=>x.id===item.competitionId)?.name||'Competition')+' · '+new Date(item.kickoffAt).toLocaleString()}</span></div><button type="button" aria-label="Edit record" onClick={()=>edit(item.id)} disabled={saving}><Pencil size={14}/></button><button type="button" aria-label="Delete record" onClick={()=>remove(item.id)} disabled={saving}><Trash2 size={14}/></button></div>)}
    </div>
   </div>
  </section>
  </details>
  <p className="admin-security-note"><ShieldAlert size={15}/> Admin permissions remain enforced by Supabase. Changes are saved to the shared GoalStream database.</p>
 </section>
}
