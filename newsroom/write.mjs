// Writes the league's news. Runs from .github/workflows/news.yml.
//
//   node newsroom/write.mjs <folder with stories.json>
//
// It reads the league from Supabase, works out which races and tracks have no story or have one
// that no longer matches the results, and:
//   - with ANTHROPIC_API_KEY set, has Claude write and check those stories, and saves stories.json
//   - without it, only lists the facts for the missing ones in todo.json, for someone else to write
//
// Anyone with the page link can edit results, so what it may spend is limited: MAX_PER_RUN and MAX_PER_DAY.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { facts, trackFacts, nextRace, stamp, tracks, trackStamp } from './facts.mjs';

const MODEL = 'claude-opus-5-6', MAX_PER_RUN = 6, MAX_PER_DAY = 12;
const QUIET_MINUTES = 10;      // wait for whoever is entering a race to finish fixing it

export async function loadLeague(sb){
  const all = async (table, ...order)=>{
    const out = [];
    for(let from=0;;from+=1000){
      let q = sb.from(table).select('*'); order.forEach(c=> q = q.order(c));
      const {data, error} = await q.range(from, from+999);
      if(error) throw new Error(`${table}: ${error.message}`);
      out.push(...data); if(data.length<1000) return out;
    }
  };
  const [sync, seasons, cars, races, results, fights, drivers] = await Promise.all([
    all('sync_state'), all('seasons','sort_order','id'), all('season_cars','season_id','car_num'), all('races','season_id','orig_number','id'),
    all('results','race_id','finish','car_num'), all('fights','id'), all('drivers','car_num')]);
  const num = n=> n==='0.5' ? '0 1/2' : n;       // the same alias index.html uses
  const root = {
    savedAt: sync.find(x=>x.id===1)?.updated_at,
    drivers: Object.fromEntries(drivers.filter(d=>d.name).map(d=>[num(d.car_num), d.name])),
    seasons: seasons.map(s=>{
      const mine = x=> x.season_id===s.id;
      return { id:s.id, label:s.label, regularMetric:s.regular_metric||'points', playoffMetric:s.playoff_metric||'points',
        cars: cars.filter(mine).map(c=>({num:num(c.car_num), team:c.team||''})),
        races: races.filter(mine).map(r=>{
          const res = results.filter(x=>x.race_id===r.id).map(x=>({num:num(x.car_num), start:x.start_pos, lap1:x.lap1, lap2:x.lap2, finish:x.finish}));
          return { id:r.id, name:r.name, type:r.type||'short', date:r.race_date||'', phase:r.phase||'regular', entries:(r.entries||[]).map(num), results:res.length?res:null };
        }),
        fights: fights.filter(mine).map(f=>({winner:num(f.winner), loser:num(f.loser), tie:!!f.tie})) };
    })
  };
  return root;
}

// What should have a story: every finished race of the newest season, the race up next, and every named track.
export function wanted(root){
  const s = root.seasons.at(-1), out = [];
  if(s){
    s.races.filter(r=>r.results).sort((a,b)=>(a.date||'9').localeCompare(b.date||'9'))
      .forEach(r=> out.push({kind:'report', season:s.id, race:r.id, date:r.date, stamp:stamp(s,r), facts:()=>facts(root,s,r.id)}));
    const next = nextRace(s);
    if(next?.r.entries.length) out.push({kind:'preview', season:s.id, race:next.r.id, date:next.r.date, stamp:stamp(s,next.r), facts:()=>facts(root,s,next.r.id)});
  }
  Object.entries(tracks(root)).forEach(([key,runs])=> out.push({kind:'track', track:key, stamp:trackStamp(runs), facts:()=>trackFacts(root,key)}));
  return out;
}
const slot = x=> [x.kind, x.season||'', x.race||x.track].join('/');

const FORMAT = {type:'json_schema', schema:{type:'object', additionalProperties:false, required:['headline','dek','body'], properties:{
  headline:{type:'string'}, dek:{type:'string', description:'One sentence under the headline. Empty for a track.'}, body:{type:'array', items:{type:'string'}, description:'The paragraphs.'}}}};

async function ask(client, system, content){
  const res = await client.beta.messages.create({
    model:MODEL, max_tokens:16000, betas:['server-side-fallback-2026-07-01'], fallbacks:'default',
    output_config:{effort:'high', format:FORMAT}, system, messages:[{role:'user', content}]
  });
  if(res.stop_reason!=='end_turn') throw new Error('no story: '+res.stop_reason);
  const story = JSON.parse(res.content.filter(b=>b.type==='text').at(-1).text);
  if(!story.headline?.trim() || !story.body?.length || story.body.some(p=>!p.trim())) throw new Error('no story: empty');
  return story;
}

export async function writeStory(client, style, item, stories){
  const recent = stories.filter(x=>(x.kind==='track')===(item.kind==='track')).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  const show = x=> [x.headline, x.dek, ...x.body].filter(Boolean).join('\n');
  const file = JSON.stringify(item.facts(), null, 1);
  const brief = `Write a ${item.kind}.\n\n<facts>\n${file}\n</facts>\n\n<recent_stories>\n${recent.slice(0,4).map(show).join('\n\n---\n\n')}\n</recent_stories>\n\n<older_headlines>\n${recent.slice(4,30).map(x=>x.headline).join('\n')}\n</older_headlines>`;
  const draft = await ask(client, style, brief);
  return ask(client, style, `Check this ${item.kind} before it runs.\n\n<facts>\n${file}\n</facts>\n\n<draft>\n${JSON.stringify(draft)}\n</draft>\n\nGo through every claim: numbers, places, names, who raced, who did not, firsts, streaks and comparisons. Fix anything the facts do not support, with as little rewriting as you can. Return the story. If nothing is wrong, return it unchanged.`);
}

export async function run({root, dir, client, now=new Date(), log=console.log}){
  const at = path.join(dir,'stories.json'), todoAt = path.join(dir,'todo.json');
  const file = fs.existsSync(at) ? JSON.parse(fs.readFileSync(at,'utf8')) : {v:1, stories:[]};
  const have = Object.fromEntries(file.stories.map(x=>[slot(x),x]));
  const missing = wanted(root).filter(x=> have[slot(x)]?.stamp!==x.stamp);
  const todo = list=> fs.writeFileSync(todoAt, JSON.stringify({v:1, todo:list.map(x=>({...x, facts:x.facts()}))}, null, 1)+'\n');
  if(!missing.length){ log('Every story is up to date.'); todo([]); return 0; }
  log('To write:', missing.map(slot).join(', '));
  if(!client){ todo(missing); log('No ANTHROPIC_API_KEY, so the facts are in todo.json.'); return 0; }
  if(root.savedAt && now-new Date(root.savedAt) < QUIET_MINUTES*60000){ log('The league was edited a moment ago. Next run.'); return 0; }

  const today = file.stories.filter(x=> x.at && now-new Date(x.at) < 864e5).length;
  const batch = missing.slice(0, Math.max(0, Math.min(MAX_PER_RUN, MAX_PER_DAY-today)));
  if(!batch.length) log(`Already wrote ${today} stories in the last day. Waiting.`);
  const style = fs.readFileSync(new URL('./style.md', import.meta.url),'utf8');
  let failed = 0;
  for(const item of batch){
    try{
      const {headline, dek, body} = await writeStory(client, style, item, file.stories);
      const {facts:_, ...where} = item;
      file.stories = [...file.stories.filter(x=>slot(x)!==slot(item)), {...where, at:now.toISOString(), headline, ...(dek?{dek}:{}), body}];
      fs.writeFileSync(at, JSON.stringify(file, null, 1)+'\n');
      log('Wrote', slot(item)+':', headline);
    }catch(e){
      failed++; log('Could not write', slot(item)+':', e.message);
      if([401,402,403].includes(e.status)) break;      // a bad key or no credit will fail for the rest too
    }
  }
  const done = new Set(file.stories.map(x=>slot(x)+x.stamp));
  todo(missing.filter(x=>!done.has(slot(x)+x.stamp)));
  return failed;
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const { createClient } = await import('@supabase/supabase-js');
  // The same public address and key as index.html, read from there so they can't drift apart.
  const page = fs.readFileSync(new URL('../index.html', import.meta.url),'utf8');
  const url = page.match(/https:\/\/[a-z0-9]+\.supabase\.co/)[0], key = page.match(/eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/)[0];
  const root = await loadLeague(createClient(url, key, {auth:{persistSession:false, autoRefreshToken:false}}));
  const client = process.env.ANTHROPIC_API_KEY ? new (await import('@anthropic-ai/sdk')).default() : null;
  if(await run({root, dir:process.argv[2]||'.', client})) process.exitCode = 1;
}
