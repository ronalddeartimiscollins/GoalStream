import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowLeft, Trash2, Pencil, ShieldAlert, Save, Database, Trophy, Users, CalendarDays } from 'lucide-react'
import { competitions as seedCompetitions, type Competition } from './data/competitions'
import type { FootballMatch, FootballTeam } from './footballData'
import { makeId, loadAdminData, writeAdminData, type AdminData } from './adminStore'
type Section='competitions'|'teams'|'matches'
const toLocalDateTimeInput=(value:string)=>{const d=new Date(value);const pad=(n:number)=>String(n).padStart(2,'0');return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`}
const fresh=():AdminData=>({competitions:[],teams:[],matches:[]})
export function AdminDashboard({onBack}:{onBack:()=>void}){
 const [data,setData]=useState<AdminData>(fresh),[section,setSection]=useState<Section>('competitions'),[editing,setEditing]=useState<string|null>(null),[message,setMessage]=useState(''),[loading,setLoading]=useState(true)
 useEffect(()=>{let active=true;loadAdminData().then(value=>{if(active)setData(value)}).catch(error=>{if(active)setMessage(error instanceof Error?error.message:'Could not load records from the database.')}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[])
 const [comp,setComp]=useState<{name:string;country:string;region:Competition['region'];tier:string;flag:string;kind:Competition['kind']}>({name:'',country:'',region:'Europe',tier:'Top division',flag:'🌍',kind:'domestic'})
 const [team,setTeam]=useState({name:'',country:'',competitionId:'',crestUrl:''})
 const [match,setMatch]=useState({competitionId:'',homeTeamId:'',awayTeamId:'',kickoffAt:'',status:'scheduled' as FootballMatch['status']})
 const allComps=useMemo(()=>seedCompetitions.concat(data.competitions),[data.competitions]),allTeams=data.teams
 const save=async(next:AdminData)=>{setMessage('Saving to database…');try{await writeAdminData(next,data);setData(next);setEditing(null);setMessage('Saved to the GoalStream database.')}catch(error){setMessage(error instanceof Error?error.message:'Could not save to the database.')}}
 const reset=()=>{setEditing(null);setComp({name:'',country:'',region:'Europe',tier:'Top division',flag:'🌍',kind:'domestic'});setTeam({name:'',country:'',competitionId:'',crestUrl:''});setMatch({competitionId:'',homeTeamId:'',awayTeamId:'',kickoffAt:'',status:'scheduled'})}
 const edit=(id:string)=>{setEditing(id);if(section==='competitions'){const x=data.competitions.find(v=>v.id===id);if(x)setComp({name:x.name,country:x.country,region:x.region,tier:x.tier,flag:x.flag,kind:x.kind})}if(section==='teams'){const x=data.teams.find(v=>v.id===id);if(x)setTeam({name:x.name,country:x.country,competitionId:x.competitionIds[0]||'',crestUrl:x.crestUrl||''})}if(section==='matches'){const x=data.matches.find(v=>v.id===id);if(x)setMatch({competitionId:x.competitionId,homeTeamId:x.homeTeamId,awayTeamId:x.awayTeamId,kickoffAt:toLocalDateTimeInput(x.kickoffAt),status:x.status})}}
 const submit=(e:FormEvent)=>{e.preventDefault();setMessage('')
 if(section==='competitions'){if(!comp.name.trim()||!comp.country.trim())return setMessage('Competition name and country are required.');const x:Competition={...comp,id:editing||makeId('competition'),dataStatus:'seed'};save({...data,competitions:editing?data.competitions.map(v=>v.id===editing?x:v):data.competitions.concat(x)})}
 if(section==='teams'){if(!team.name.trim()||!team.country.trim()||!team.competitionId)return setMessage('Team name, country and competition are required.');if(team.crestUrl&&!team.crestUrl.startsWith('https://'))return setMessage('Crest URL must use HTTPS.');const x:FootballTeam={id:editing||makeId('team'),name:team.name.trim(),country:team.country.trim(),competitionIds:[team.competitionId],...(team.crestUrl?{crestUrl:team.crestUrl}:{})};save({...data,teams:editing?data.teams.map(v=>v.id===editing?x:v):data.teams.concat(x)})}
 if(section==='matches'){if(!match.competitionId||!match.homeTeamId||!match.awayTeamId||!match.kickoffAt)return setMessage('Complete every match field.');if(match.homeTeamId===match.awayTeamId)return setMessage('Home and away teams must be different.');const x:FootballMatch={id:editing||makeId('match'),...match,kickoffAt:new Date(match.kickoffAt).toISOString()};save({...data,matches:editing?data.matches.map(v=>v.id===editing?x:v):data.matches.concat(x)})}
 reset()
 }
 const remove=(id:string)=>{const next={...data,[section]:data[section].filter((x:{id:string})=>x.id!==id)};save(next);reset()}
 const nav=[{id:'competitions' as Section,label:'Leagues',Icon:Trophy,count:data.competitions.length},{id:'teams' as Section,label:'Teams',Icon:Users,count:data.teams.length},{id:'matches' as Section,label:'Matches',Icon:CalendarDays,count:data.matches.length}]
 return <section className="admin-dashboard">
 <button className="back-link" onClick={onBack}><ArrowLeft size={15}/> Back to Settings</button>
 <div className="page-title"><span className="eyebrow">GOALSTREAM CONTROL ROOM</span><h1>Admin dashboard</h1><p>Manage your football catalogue.</p></div>
 <div className="admin-warning"><ShieldAlert size={18}/><div><b>Database connected</b><span>Records are now stored in the shared GoalStream database. Only authorised admins can change them.</span></div></div>
 <div className="admin-stats"><div><Trophy/><b>{allComps.length}</b><span>Leagues</span></div><div><Users/><b>{allTeams.length}</b><span>Teams</span></div><div><CalendarDays/><b>{data.matches.length}</b><span>Matches</span></div></div>
 <div className="admin-tabs">{nav.map(({id,label,Icon,count})=><button key={id} className={section===id?'selected':''} onClick={()=>{setSection(id);reset();setMessage('')}}><Icon size={15}/>{label}<span>{count}</span></button>)}</div>
 <form className="admin-form" onSubmit={submit}>
 <div className="admin-form-heading"><div><span className="eyebrow">{editing?'EDIT RECORD':'NEW RECORD'}</span><h2>{editing?'Update':'Add'} {section==='competitions'?'competition':section==='teams'?'team':'match'}</h2></div>{editing&&<button type="button" className="admin-cancel" onClick={reset}>Cancel</button>}</div>
 {section==='competitions'&&<>
 <label>Competition name<input value={comp.name} onChange={e=>setComp({...comp,name:e.target.value})} placeholder="e.g. Premier League" required/></label>
 <div className="admin-form-row"><label>Country<input value={comp.country} onChange={e=>setComp({...comp,country:e.target.value})} required/></label><label>Region<select value={comp.region} onChange={e=>setComp({...comp,region:e.target.value as Competition['region']})}>{['Europe','Asia','Africa','North America','South America','Oceania','Continental'].map(x=><option key={x}>{x}</option>)}</select></label></div>
 <div className="admin-form-row"><label>Division / tier<input value={comp.tier} onChange={e=>setComp({...comp,tier:e.target.value})}/></label><label>Flag / emoji<input value={comp.flag} onChange={e=>setComp({...comp,flag:e.target.value})}/></label></div>
 <label>Type<select value={comp.kind} onChange={e=>setComp({...comp,kind:e.target.value as Competition['kind']})}><option value="domestic">Domestic</option><option value="continental">Continental</option><option value="international">International</option></select></label>
 </>}
 {section==='teams'&&<>
 <label>Team name<input value={team.name} onChange={e=>setTeam({...team,name:e.target.value})} required/></label>
 <div className="admin-form-row"><label>Country<input value={team.country} onChange={e=>setTeam({...team,country:e.target.value})} required/></label><label>Competition<select value={team.competitionId} onChange={e=>setTeam({...team,competitionId:e.target.value})} required><option value="">Choose league</option>{allComps.map(x=><option key={x.id} value={x.id}>{x.name} — {x.country}</option>)}</select></label></div>
 <label>Club crest URL (HTTPS)<input type="url" value={team.crestUrl} onChange={e=>setTeam({...team,crestUrl:e.target.value})} placeholder="https://..."/></label>
 </>}
 {section==='matches'&&<>
 <label>Competition<select value={match.competitionId} onChange={e=>setMatch({...match,competitionId:e.target.value,homeTeamId:'',awayTeamId:''})} required><option value="">Choose league</option>{allComps.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
 <div className="admin-form-row"><label>Home team<select value={match.homeTeamId} onChange={e=>setMatch({...match,homeTeamId:e.target.value})} required><option value="">Home team</option>{allTeams.filter(x=>x.competitionIds.includes(match.competitionId)).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>Away team<select value={match.awayTeamId} onChange={e=>setMatch({...match,awayTeamId:e.target.value})} required><option value="">Away team</option>{allTeams.filter(x=>x.competitionIds.includes(match.competitionId)).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div>
 <div className="admin-form-row"><label>Kick-off date<input type="date" value={match.kickoffAt.slice(0,10)} onChange={e=>setMatch({...match,kickoffAt:e.target.value+'T'+(match.kickoffAt.slice(11,16)||'20:00')})} required/></label><label>Kick-off time<input type="time" value={match.kickoffAt.slice(11,16)} onChange={e=>setMatch({...match,kickoffAt:match.kickoffAt.slice(0,10)+'T'+e.target.value})} required/></label></div><div className="admin-form-row"><label>Status<select value={match.status} onChange={e=>setMatch({...match,status:e.target.value as FootballMatch['status']})}>{['scheduled','live','finished','postponed','cancelled'].map(x=><option key={x}>{x}</option>)}</select></label></div>
 <p className="admin-help">A match record does not publish video or grant broadcast rights.</p>
 </>}
 {message&&<p className="admin-message" role="status">{message}</p>}<button className="admin-submit" type="submit"><Save size={15}/>{editing?'Save changes':'Save record'}</button>
 </form>
 <div className="admin-records"><div className="admin-records-title"><h2>{section==='competitions'?'Custom competitions':section==='teams'?'Teams':'Matches'}</h2><span>{data[section].length} records</span></div>
 {loading?<div className="admin-empty"><Database size={22}/><b>Loading records…</b></div>:data[section].length===0?<div className="admin-empty"><Database size={22}/><b>No custom records yet</b><span>Use the form above to add your first record.</span></div>:data[section].map((item:any)=><div className="admin-record" key={item.id}><div><b>{section==='matches'?(allTeams.find(x=>x.id===item.homeTeamId)?.name||'Unknown')+' vs '+(allTeams.find(x=>x.id===item.awayTeamId)?.name||'Unknown'):item.name}</b><span>{section==='competitions'?item.country+' · '+item.tier:section==='teams'?item.country+' · '+(allComps.find(x=>x.id===item.competitionIds[0])?.name||'Competition'):(allComps.find(x=>x.id===item.competitionId)?.name||'Competition')+' · '+new Date(item.kickoffAt).toLocaleString()}</span></div><button type="button" aria-label="Edit record" onClick={()=>edit(item.id)}><Pencil size={14}/></button><button type="button" aria-label="Delete record" onClick={()=>remove(item.id)}><Trash2 size={14}/></button></div>)}
 </div></section>
}
