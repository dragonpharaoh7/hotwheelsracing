// Works out everything a story may say about a race, from the league's own tables.
// The writer is told to use only what is in here, so if a fact is missing from a story, add it here.
// The scoring and ordering match index.html. If the rules change there, change them here.

const POINTS = {1:18,2:14,3:13,4:12,5:11,6:9,7:8,8:7,9:6,10:5,11:3,12:2,13:1,14:1,15:1,16:1};
const BONUS  = {1:9,2:8,3:7,4:6,5:5,6:4,7:3,8:2,9:1,10:1};
const TYPES  = {short:'short track', road:'road course', intermediate:'intermediate track', long:'superspeedway'};
const points = f=> POINTS[f] ?? 1;
const byNum = (a,b)=> parseFloat(a)-parseFloat(b) || a.length-b.length || (a<b?-1:a>b?1:0);
export const ordinal = n=> n+(n%100>10 && n%100<14 ? 'th' : ({1:'st',2:'nd',3:'rd'}[n%10]||'th'));

// "Wisconsin West (Race 2)" is the same place as "Wisconsin West".
export const trackKey = name=> name.replace(/\s*\((race|round)\s*\d+\)\s*$/i,'').trim().toLowerCase();
// Wins in the pre-merger era, three races in 2018 before Season 1. They count in driver records and in no
// season's standings. The full results are in PRE_MERGER in index.html.
const PRE_WINS = {13:1, 5:1, 24:1};
const isPlaceholder = r=> /^(Playoff )?Race \d+$/i.test(r.name);

const racesOf = s=> s.races.map((r,i)=>({r, num:i+1}));
const byDate = (a,b)=> (a.r.date ? 0 : 1)-(b.r.date ? 0 : 1) || (a.r.date||'').localeCompare(b.r.date||'') || a.num-b.num;
const timeline = (s,playoff)=> racesOf(s).filter(({r})=> r.results && (r.phase==='playoff')===playoff).sort(byDate);
// Regular season first, then playoffs, each in date order.
const seasonRuns = s=> [...timeline(s,false), ...timeline(s,true)];

function table(s, playoff, races){
  const metric = playoff ? s.playoffMetric : s.regularMetric, map = {};
  const row = n=> map[n] ??= {num:n, pts:0, races:0, wins:0, fin:0, diff:0};
  if(playoff && metric==='points') table(s,false,timeline(s,false).map(x=>x.r)).slice(0,16).forEach((x,i)=> row(x.num).pts = BONUS[i+1]||0);
  races.forEach(r=> r.results.forEach(x=>{
    const a = row(x.num); a.pts += points(x.finish); a.races++; a.fin += x.finish; a.wins += x.finish===1;
    if(x.start!=null) a.diff += x.start-x.finish;
  }));
  const avg = a=> a.races ? a.fin/a.races : 99;
  return Object.values(map).map(a=>({...a, avg:avg(a)})).sort(metric==='avgFinish'
    ? (x,y)=> x.avg-y.avg || y.wins-x.wins || y.diff-x.diff || byNum(x.num,y.num)
    : (x,y)=> y.pts-x.pts || y.diff-x.diff || y.wins-x.wins || x.avg-y.avg || byNum(x.num,y.num));
}

// The same pick the site makes for "Next race".
export function nextRace(s){
  const open = racesOf(s).filter(({r})=> !r.results && r.phase!=='playoff' && r.entries.length);
  if(!open.length) return racesOf(s).filter(({r})=>!r.results).sort(byDate)[0] || null;
  const runs = {};
  open.forEach(({r})=> r.entries.forEach(n=> runs[n]=0));
  s.races.filter(r=>r.phase!=='playoff').forEach(r=> (r.results||[]).forEach(x=>{ if(x.num in runs) runs[x.num]++; }));
  const all = Object.values(runs), min = Math.min(...all), max = Math.max(...all);
  const score = ({r})=> r.entries.filter(n=>runs[n]===min).length*1000 + r.entries.reduce((t,n)=>t+max-runs[n],0);
  return open.reduce((a,b)=> score(b)>score(a) ? b : a);
}

const digest = text=>{ let h = 5381; for(const c of text) h = (h*33 ^ c.codePointAt(0))>>>0; return h.toString(36); };
// Changes whenever a story about this race would no longer be true. index.html has the same functions.
export function stamp(s, race){
  const text = race.results
    ? race.results.map(x=>[x.num,x.start??'',x.finish].join(':')).sort().join('|')+'~'+race.name
    : [...race.entries].sort().join('|')+'~'+race.name+'~'+s.races.filter(r=>r.results).map(r=>stamp(s,r)).join();
  return digest(text);
}

// Every scored race at each named track, oldest first, over all seasons.
export function tracks(root){
  const map = {};
  root.seasons.forEach(s=> seasonRuns(s).forEach(x=>{ if(!isPlaceholder(x.r)) (map[trackKey(x.r.name)] ??= []).push({...x,s}); }));
  return map;
}
export const trackStamp = runs=> digest(runs.map(({s,r})=>stamp(s,r)).join());
// For a column about the season: the races it was written after. index.html has the same sum in featureOk.
export const featureStamp = (s, ids)=> digest(ids.map(id=> stamp(s, s.races.find(r=>r.id===id))).join());
// What someone typed under "What happened". A new or changed note means the race needs a new report,
// but the old one is still true, so this is kept apart from the stamp that hides stories.
const noteOf = r=> (r.note||'').trim();
// Pictures added to the notes count as a change to them.
const noteText = r=> noteOf(r)+(r.photos||[]).map(url=>'\n'+url).join('');
export const noteStamp = r=> noteText(r) ? digest(noteText(r)) : '';

export function facts(root, s, id){
  const {r:race, num} = racesOf(s).find(x=>x.r.id===id), playoff = race.phase==='playoff', done = !!race.results;
  const runs = seasonRuns(s), at = runs.findIndex(x=>x.r===race), before = done ? runs.slice(0,at) : runs;
  const phase = list=> list.filter(x=>(x.r.phase==='playoff')===playoff).map(x=>x.r);
  const was = table(s,playoff,phase(before)), now = done ? table(s,playoff,phase([...before,runs[at]])) : was;
  const place = (t,n)=>{ const i=t.findIndex(x=>x.num===n); return i<0 ? null : i+1; };
  const usesPoints = (playoff ? s.playoffMetric : s.regularMetric)==='points';
  const car = n=> s.cars.find(c=>c.num===n) || {}, team = n=> car(n).team || null;
  const driver = n=> root.drivers[n] || car(n).driver || null;
  const who = n=> `No. ${n}${driver(n)?` (${driver(n)})`:''}`;
  const val = x=> usesPoints ? `${x.pts} points` : `average finish ${x.avg.toFixed(2)}`;
  const name = ({r,num})=> isPlaceholder(r) ? r.name : `${r.name}${r.date?` (${r.date})`:''}`;
  const older = root.seasons.slice(0,root.seasons.indexOf(s));
  const history = [...older.flatMap(o=> seasonRuns(o).map(x=>({...x,s:o}))), ...before.map(x=>({...x,s}))];
  const past = n=> history.flatMap(h=>{ const x=h.r.results.find(q=>q.num===n); return x ? [{...x, h}] : []; });
  const field = done ? race.results.map(x=>x.num) : race.entries;
  const lines = t=> t.slice(0,18).map((x,i)=> `${i+1}. ${who(x.num)}: ${val(x)}, ${x.wins} wins in ${x.races} races`);

  const cars = field.map(n=>{
    const res = done ? race.results.find(x=>x.num===n) : null, log = past(n), here = log.filter(x=>x.h.s===s);
    const same = here.filter(x=> x.h.r.type===race.type && !isPlaceholder(x.h.r));
    const a = place(was,n), b = place(now,n), after = now[b-1];
    return {
      car:n, driver:driver(n), team:team(n),
      ...(res ? {finished:res.finish, started:res.start, placesGained:res.start==null?null:res.start-res.finish, ...(usesPoints?{pointsEarned:points(res.finish)}:{}),
        ...(res.lap1!=null?{afterLap1:res.lap1}:{}), ...(res.lap2!=null?{afterLap2:res.lap2}:{})} : {}),
      standingBefore: a ? `${ordinal(a)}, ${val(was[a-1])}` : 'had not raced this season',
      ...(done ? {standingAfter:`${ordinal(b)}, ${val(after)}`} : {}),
      earlierThisSeason: here.map(x=>`${ordinal(x.finish)} from ${x.start==null?'an unrecorded start':ordinal(x.start)} at ${x.h.r.name}`),
      ...(!isPlaceholder(race) && same.length ? {averageFinishOnThisTypeOfTrack:+(same.reduce((t,x)=>t+x.finish,0)/same.length).toFixed(1)} : {}),
      winsBeforeThis: {thisSeason:here.filter(x=>x.finish===1).length, earlierSeasons:log.filter(x=>x.h.s!==s && x.finish===1).length, ...(PRE_WINS[n]?{preMergerEra2018:PRE_WINS[n]}:{})},
      ...(log.length && log.at(-1).h.s!==s ? {lastRace:`${ordinal(log.at(-1).finish)} last season`} : {})
    };
  }).sort((a,b)=> done ? a.finished-b.finished : (place(was,a.car)||999)-(place(was,b.car)||999));

  // Only things worth a mention: a story shouldn't have to spot them in the tables.
  const notable = [];
  if(done){
    const win = cars.filter(c=>c.finished===1), last = Math.max(...race.results.map(x=>x.finish));
    win.forEach(c=>{
      const w = c.winsBeforeThis;
      if(!w.thisSeason && !w.earlierSeasons && w.preMergerEra2018) notable.push(`First win for ${who(c.car)} since the pre-merger era in 2018, and a first in any season. That makes ${w.preMergerEra2018+1} wins on record.`);
      else if(!w.thisSeason && !w.earlierSeasons) notable.push(`First win on record for ${who(c.car)}.`);
      else if(!w.thisSeason) notable.push(`First win of the season for ${who(c.car)}, who won ${w.earlierSeasons} in earlier seasons.`);
      else notable.push(`Win number ${w.thisSeason+1} of the season for ${who(c.car)}.`);
      const deep = before.flatMap(x=>x.r.results.filter(q=>q.finish===1 && q.start!=null).map(q=>q.start));
      if(c.started && deep.length && c.started>Math.max(...deep)) notable.push(`${ordinal(c.started)} is the furthest back any winner has started this season.`);
      const mate = cars.find(m=>m.finished===2 && m.team && m.team===c.team); if(mate) notable.push(`${c.team} finished first and second.`);
      const gone = before.slice().reverse().findIndex(x=>x.r.results.some(q=>q.num===c.car));
      if(gone>0) notable.push(`${who(c.car)} had sat out the last ${gone} race${gone>1?'s':''}.`);
    });
    const pole = cars.find(c=>c.started===1); if(pole && pole.finished!==1) notable.push(`${who(pole.car)} started first and finished ${ordinal(pole.finished)}.`);
    const poles = [...before,runs[at]].filter(x=>x.r.results.some(q=>q.start===1 && q.finish===1)).length;
    notable.push(poles ? `The front car on the grid has won ${poles} of ${at+1} races this season.` : `No car has won from first on the grid in ${at+1} races this season.`);
    const up = Math.max(...cars.map(c=>c.placesGained||0)), down = Math.min(...cars.map(c=>c.placesGained||0));
    cars.filter(c=>up>0 && c.placesGained===up).forEach(c=> notable.push(`Biggest climb: ${who(c.car)}, ${ordinal(c.started)} to ${ordinal(c.finished)}.`));
    cars.filter(c=>down<0 && c.placesGained===down).forEach(c=> notable.push(`Biggest fall: ${who(c.car)}, ${ordinal(c.started)} to ${ordinal(c.finished)}.`));
    cars.filter(c=>c.finished===last && c.earlierThisSeason.at(-1)?.startsWith('1st')).forEach(c=> notable.push(`${who(c.car)} won its previous race and finished last here.`));
    if(was[0]) notable.push(was[0].num===now[0].num ? `${who(now[0].num)} keeps the lead${field.includes(now[0].num)?'':' without racing here'}.` : `${who(now[0].num)} takes the lead from ${who(was[0].num)}.`);
    if(!playoff && usesPoints && was.length>16){
      const top = t=> t.slice(0,16).map(x=>x.num), into = top(now).filter(n=>!top(was).includes(n)), out = top(was).filter(n=>!top(now).includes(n));
      if(into.length) notable.push(`Into the top 16, which is the playoff cut: ${into.map(who).join(', ')}. Out: ${out.map(who).join(', ')}.`);
    }
  }
  const met = [];
  field.forEach((a,i)=> field.slice(i+1).forEach(b=>{
    const f = root.seasons.slice(0,root.seasons.indexOf(s)+1).flatMap(o=>(o.fights||[]).filter(x=>[x.winner,x.loser].includes(a)&&[x.winner,x.loser].includes(b)).map(x=> `${o.label}: ${x.tie?`${who(x.winner)} and ${who(x.loser)} came to blows, no winner`:`${who(x.winner)} won a physical fight with ${who(x.loser)}`}`));
    if(f.length) met.push(...f);
  }));
  const there = isPlaceholder(race) ? [] : history.filter(h=>trackKey(h.r.name)===trackKey(race.name));
  const next = done ? nextRace(s) : null;
  const latest = done && at===runs.length-1;
  return {
    race:{title:race.name, numberOnTheSchedule:num, date:race.date||null, season:s.label, ...(isPlaceholder(race)?{track:'not named yet'}:{track:TYPES[race.type]||race.type}),
      playoffRace:playoff, carsInField:field.length, racesRunThisSeasonBeforeIt:before.length, racesOnTheRegularSchedule:s.races.filter(r=>r.phase!=='playoff').length},
    ...(done && noteOf(race) ? {whatHappened:noteOf(race)} : {}),
    ...(done && race.photos?.length ? {pictures:race.photos} : {}),
    cars, ...(done?{notable}:{}),
    earlierRacesAtThisTrack: there.map(h=>`${name(h)}: won by ${h.r.results.filter(x=>x.finish===1).map(x=>`${who(x.num)} from ${x.start==null?'an unrecorded start':ordinal(x.start)}`).join(' and ')}`),
    physicalFightsOffTheTrackBetweenTheseDrivers: met,
    ...(done ? {standingsBefore:lines(was).slice(0,5), standingsAfter:lines(now)} : {standings:lines(was)}),
    ...(latest && next ? {nextRace:{title:next.r.name, date:next.r.date||null, cars:next.r.entries}} : {})
  };
}

export function trackFacts(root, key){
  const runs = tracks(root)[key], all = tracks(root);
  const who = n=> `No. ${n}${root.drivers[n]?` (${root.drivers[n]})`:''}`;
  const front = list=> list.flatMap(({r})=> r.results.filter(x=>x.start!=null && x.start<=4).map(x=>x.finish));
  const mean = l=> l.length ? +(l.reduce((a,b)=>a+b,0)/l.length).toFixed(1) : null;
  return {
    track:runs[0].r.name.replace(/\s*\((race|round)\s*\d+\)\s*$/i,''), kind:TYPES[runs.at(-1).r.type]||runs.at(-1).r.type,
    races:runs.map(({s,r})=>({season:s.label, date:r.date||null, results:[...r.results].sort((a,b)=>a.finish-b.finish).map(x=>`${ordinal(x.finish)}: ${who(x.num)}, started ${x.start==null?'unrecorded':ordinal(x.start)}`)})),
    averageFinishOfTheFirstFourStarters:mean(front(runs)),
    sameNumberAtOtherTracks:Object.entries(all).filter(([k])=>k!==key).map(([,l])=>({track:l[0].r.name, averageFinishOfTheFirstFourStarters:mean(front(l)), winnersStarted:l.flatMap(({r})=>r.results.filter(x=>x.finish===1).map(x=>x.start))}))
  };
}

// The whole season so far, for a column. `ids` are the races it may draw on.
export function seasonFacts(root, s, ids){
  const runs = seasonRuns(s).filter(x=>ids.includes(x.r.id)), at = x=> x.r.phase==='playoff';
  const car = n=> s.cars.find(c=>c.num===n) || {}, who = n=> `No. ${n}${root.drivers[n]?` (${root.drivers[n]})`:''}`;
  const reg = table(s,false,runs.filter(x=>!at(x)).map(x=>x.r)), po = runs.some(at) ? table(s,true,runs.filter(at).map(x=>x.r)) : null;
  const usesPoints = s.regularMetric==='points', teams = {};
  const older = root.seasons.slice(0,root.seasons.indexOf(s));
  if(usesPoints) reg.forEach(x=>{ const t = car(x.num).team; if(t){ teams[t] ??= {team:t, points:0, starts:0, wins:0, cars:[]}; teams[t].points += x.pts; teams[t].starts += x.races; teams[t].wins += x.wins; teams[t].cars.push(x.num); } });
  const mean = l=> l.length ? +(l.reduce((a,b)=>a+b,0)/l.length).toFixed(1) : null;
  const line = x=>{
    const log = runs.flatMap(h=> h.r.results.filter(q=>q.num===x.num).map(q=>({...q,h}))), started = log.filter(q=>q.start!=null);
    return {car:x.num, driver:root.drivers[x.num]||null, team:car(x.num).team||null, ...(usesPoints?{points:x.pts}:{}), races:x.races, wins:x.wins,
      averageFinish:+x.avg.toFixed(1), averageStart:mean(started.map(q=>q.start)), placesGainedInAll:x.diff,
      winsInEarlierSeasons:older.flatMap(o=>seasonRuns(o)).filter(h=>h.r.results.some(q=>q.num===x.num && q.finish===1)).length, ...(PRE_WINS[x.num]?{winsInPreMergerEra2018:PRE_WINS[x.num]}:{}),
      raceByRace:log.map(q=>`${q.h.r.name}: ${q.start==null?'start not recorded':ordinal(q.start)} to ${ordinal(q.finish)}`)};
  };
  const next = nextRace(s);
  return {
    season:s.label, racesRun:runs.length, racesOnTheRegularSchedule:s.races.filter(r=>r.phase!=='playoff').length, playoffPlaces:16,
    notes:'Cars do not all run every race. The tables are in championship order.',
    races:runs.map(({r})=>({name:r.name, date:r.date||null, track:isPlaceholder(r)?'not named':TYPES[r.type]||r.type, ...(noteOf(r)?{whatHappened:noteOf(r)}:{}),
      results:[...r.results].sort((a,b)=>a.finish-b.finish).map(x=>`${ordinal(x.finish)} No. ${x.num}, started ${x.start==null?'unrecorded':ordinal(x.start)}`)})),
    standings:reg.map(line), ...(po?{playoffStandings:po.map(x=>`${who(x.num)}: ${s.playoffMetric==='points'?x.pts+' points':'average finish '+x.avg.toFixed(2)}`)}:{}),
    ...(usesPoints?{teamPoints:Object.values(teams).sort((a,b)=>b.points-a.points)}:{}),
    physicalFightsOffTheTrack:root.seasons.slice(0,root.seasons.indexOf(s)+1).flatMap(o=>(o.fights||[]).map(f=>`${o.label}: ${f.tie?`${who(f.winner)} and ${who(f.loser)} came to blows, no winner`:`${who(f.winner)} won a physical fight with ${who(f.loser)}`}`)),
    ...(next ? {nextRace:{title:next.r.name, date:next.r.date||null, cars:next.r.entries}} : {})
  };
}
