import type { Competition } from './data/competitions'
import type { FootballTeam, FootballMatch } from './footballData'
export type AdminData = { competitions: Competition[]; teams: FootballTeam[]; matches: FootballMatch[] }
const KEY = 'goalstream-admin-data-v1'
export function readAdminData(): AdminData {
 if (typeof window === 'undefined') return {competitions:[],teams:[],matches:[]}
 try { const value=JSON.parse(window.localStorage.getItem(KEY)||'{}') as Partial<AdminData>; return {competitions:Array.isArray(value.competitions)?value.competitions:[],teams:Array.isArray(value.teams)?value.teams:[],matches:Array.isArray(value.matches)?value.matches:[]} } catch { return {competitions:[],teams:[],matches:[]} }
}
export function writeAdminData(value:AdminData):void { window.localStorage.setItem(KEY,JSON.stringify(value)); window.dispatchEvent(new Event('goalstream-admin-data-updated')) }
export function makeId(prefix:string):string { return prefix+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8) }
