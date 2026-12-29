-- A start order saved before a race is run: [{"num":"24","start":1}, ...], or null.
-- Adds one empty column and teaches hwrs_push_season to store it. No existing row changes.
-- Run this before publishing the site change. To undo: put back the function without start_order, then drop the column.
begin;
alter table public.races add column if not exists start_order jsonb;

CREATE OR REPLACE FUNCTION public.hwrs_push_season(p_expected_version bigint, p_season jsonb, p_drivers jsonb DEFAULT NULL::jsonb, p_client text DEFAULT NULL::text)
 RETURNS TABLE(ok boolean, version bigint, updated_at timestamp with time zone, updated_by text)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_cur bigint;
  v_new bigint;
  v_at  timestamptz;
  v_by  text;
  v_sid text := p_season->>'id';
begin
  if v_sid is null then
    raise exception 'season payload has no id';
  end if;

  select s.version into v_cur from sync_state s where s.id = 1 for update;

  if p_expected_version is not null and p_expected_version <> v_cur then
    select s.version, s.updated_at, s.updated_by into v_new, v_at, v_by
    from sync_state s where s.id = 1;
    return query select false, v_new, v_at, v_by;
    return;
  end if;

  if p_drivers is not null then
    insert into drivers (car_num, name)
    select d.key, coalesce(d.value #>> '{}', '')
    from jsonb_each(p_drivers) d
    on conflict (car_num) do update set name = excluded.name;
  end if;

  insert into seasons (id,label,year,has_laps,regular_metric,playoff_metric,
                       regular_count,playoff_count,playoff_complete,sort_order)
  values (v_sid, p_season->>'label', p_season->>'year',
          coalesce((p_season->>'hasLaps')::boolean,false),
          coalesce(p_season->>'regularMetric','points'),
          coalesce(p_season->>'playoffMetric','points'),
          coalesce((p_season->>'regularCount')::int,0),
          coalesce((p_season->>'playoffCount')::int,0),
          coalesce((p_season->>'playoffComplete')::boolean,false),
          case when v_sid = 'S1' then 1 else 2 end)
  on conflict (id) do update set
    label=excluded.label, year=excluded.year, has_laps=excluded.has_laps,
    regular_metric=excluded.regular_metric, playoff_metric=excluded.playoff_metric,
    regular_count=excluded.regular_count, playoff_count=excluded.playoff_count,
    playoff_complete=excluded.playoff_complete, sort_order=excluded.sort_order;

  insert into season_cars (season_id, car_num, team, active)
  select v_sid, c->>'num', coalesce(c->>'team',''), coalesce((c->>'active')::boolean,true)
  from jsonb_array_elements(coalesce(p_season->'cars','[]'::jsonb)) c
  where c->>'num' is not null
  on conflict (season_id, car_num) do update set team=excluded.team, active=excluded.active;

  delete from season_cars x where x.season_id = v_sid and not exists (
    select 1 from jsonb_array_elements(coalesce(p_season->'cars','[]'::jsonb)) c
    where c->>'num' = x.car_num);

  insert into teams (season_id, name, color, logo)
  select v_sid, t->>'name', t->>'color', t->>'logo'
  from jsonb_array_elements(coalesce(p_season->'teams','[]'::jsonb)) t
  where t->>'name' is not null
  on conflict (season_id, name) do update set color=excluded.color, logo=excluded.logo;

  delete from teams x where x.season_id = v_sid and not exists (
    select 1 from jsonb_array_elements(coalesce(p_season->'teams','[]'::jsonb)) t
    where t->>'name' = x.name);

  insert into races (id, season_id, name, type, race_date, phase, orig_number, entries, note, start_order)
  select e.r->>'id', v_sid, e.r->>'name', coalesce(e.r->>'type','short'),
         nullif(e.r->>'date','')::date, coalesce(e.r->>'phase','regular'),
         e.ord::int, coalesce(e.r->'entries','[]'::jsonb), coalesce(e.r->>'note',''),
         case when jsonb_typeof(e.r->'grid') = 'array' and coalesce(jsonb_typeof(e.r->'results'),'null') <> 'array'
              then e.r->'grid' end
  from jsonb_array_elements(coalesce(p_season->'races','[]'::jsonb)) with ordinality as e(r, ord)
  where e.r->>'id' is not null
  on conflict (id) do update set
    name=excluded.name, type=excluded.type, race_date=excluded.race_date,
    phase=excluded.phase, orig_number=excluded.orig_number, entries=excluded.entries,
    -- A device still showing an older copy of the site sends no notes. Keep the saved one.
    note = case when exists (
      select 1 from jsonb_array_elements(p_season->'races') n where n->>'id' = excluded.id and n ? 'note')
      then excluded.note else races.note end,
    -- The same for a saved start order, until the race gets a result.
    start_order = case when exists (
      select 1 from jsonb_array_elements(p_season->'races') n where n->>'id' = excluded.id
        and (n ? 'grid' or jsonb_typeof(n->'results') = 'array'))
      then excluded.start_order else races.start_order end;

  delete from races x where x.season_id = v_sid and not exists (
    select 1 from jsonb_array_elements(coalesce(p_season->'races','[]'::jsonb)) r
    where r->>'id' = x.id);

  delete from results res using races rc where rc.id = res.race_id and rc.season_id = v_sid;

  insert into results (race_id, car_num, start_pos, lap1, lap2, finish)
  select e.r->>'id', x->>'num',
         nullif(x->>'start','')::int, nullif(x->>'lap1','')::int,
         nullif(x->>'lap2','')::int,  nullif(x->>'finish','')::int
  from jsonb_array_elements(coalesce(p_season->'races','[]'::jsonb)) e(r)
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(e.r->'results') = 'array' then e.r->'results' else '[]'::jsonb end) x
  where x->>'num' is not null
  on conflict (race_id, car_num) do update set
    start_pos=excluded.start_pos, lap1=excluded.lap1, lap2=excluded.lap2, finish=excluded.finish;

  delete from fights where season_id = v_sid;
  insert into fights (season_id, winner, loser, tie)
  select v_sid, f->>'winner', f->>'loser', coalesce((f->>'tie')::boolean,false)
  from jsonb_array_elements(coalesce(p_season->'fights','[]'::jsonb)) f;

  update sync_state s
     set version = s.version + 1,
         updated_at = now(),
         updated_by = coalesce(p_client,'unknown')
   where s.id = 1
   returning s.version, s.updated_at, s.updated_by into v_new, v_at, v_by;

  return query select true, v_new, v_at, v_by;
end
$function$;

notify pgrst, 'reload schema';
commit;
