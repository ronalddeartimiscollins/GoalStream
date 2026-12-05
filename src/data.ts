export type Match = {
  id: string; competition: string; country: string; home: string; away: string;
  homeCode: string; awayCode: string; homeScore?: number; awayScore?: number;
  status: 'LIVE' | 'UPCOMING' | 'FT'; minute?: string; time: string; date: string; color: string
}

export const demoMatches: Match[] = [
  { id:'m1', competition:'Premier League', country:'ENGLAND', home:'Arsenal', away:'Chelsea', homeCode:'ARS', awayCode:'CHE', homeScore:2, awayScore:1, status:'LIVE', minute:'67’', time:'Live', date:'Today', color:'#ef4444' },
  { id:'m2', competition:'La Liga', country:'SPAIN', home:'Real Madrid', away:'Barcelona', homeCode:'RMA', awayCode:'FCB', status:'UPCOMING', time:'20:00', date:'Today', color:'#eab308' },
  { id:'m3', competition:'Premier League', country:'ENGLAND', home:'Liverpool', away:'Man City', homeCode:'LIV', awayCode:'MCI', homeScore:1, awayScore:1, status:'FT', time:'FT', date:'Today', color:'#ef4444' },
  { id:'m4', competition:'Serie A', country:'ITALY', home:'Inter', away:'AC Milan', homeCode:'INT', awayCode:'MIL', status:'UPCOMING', time:'18:45', date:'Tomorrow', color:'#60a5fa' },
  { id:'m5', competition:'Bundesliga', country:'GERMANY', home:'Bayern', away:'Dortmund', homeCode:'BAY', awayCode:'BVB', status:'UPCOMING', time:'17:30', date:'Tomorrow', color:'#ef4444' }
]

export const competitions = [
  { name:'Premier League', country:'England', mark:'🇬🇧', teams:'20 teams' },
  { name:'UEFA Champions League', country:'Europe', mark:'⭐', teams:'36 teams' },
  { name:'La Liga', country:'Spain', mark:'🇪🇸', teams:'20 teams' },
  { name:'Serie A', country:'Italy', mark:'🇮🇹', teams:'20 teams' },
  { name:'Bundesliga', country:'Germany', mark:'🇩🇪', teams:'18 teams' }
]

export const news = [
  { tag:'TRANSFER', title:'The summer transfer window: every major deal and latest rumours', source:'GoalStream Desk', ago:'2h ago', image:'https://images.unsplash.com/photo-1522778119026-d647f0596c20?w=900&q=85' },
  { tag:'ANALYSIS', title:'What makes the modern high press so difficult to play against?', source:'Tactical Board', ago:'4h ago', image:'https://images.unsplash.com/photo-1517466787929-bc90951d0974?w=900&q=85' },
  { tag:'FEATURE', title:'The next generation: five young stars to keep your eye on', source:'The Touchline', ago:'Yesterday', image:'https://images.unsplash.com/photo-1574629810360-7ef01b5c7f4b?w=900&q=85' }
]