-- League office posts in the garage chat. Additive: touches no existing table.
-- Everyone can read the posts. The only way to write one is through the functions below, which check the
-- passcode, so holding the site's public key is not enough.
-- After running this, set the first passcode from the SQL editor. Never commit it: this repo is public.
--   insert into public.chat_admin (hash) values (extensions.crypt('THE PASSCODE', extensions.gen_salt('bf',10)));
-- Forgot it? delete from public.chat_admin where one; then insert a new one.
-- To undo: drop function public.chat_post, public.chat_check, public.chat_remove, public.chat_new_passcode, public.chat_pass_ok;
--          drop table public.chat_posts, public.chat_admin;
-- Supabase refuses an update or delete without a where clause, hence every "where one".
begin;
create table public.chat_posts (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  body text not null check (length(body) between 1 and 300)
);
alter table public.chat_posts enable row level security;
revoke all on public.chat_posts from public, anon, authenticated;
grant select on public.chat_posts to anon, authenticated;
create policy chat_posts_read on public.chat_posts for select to anon, authenticated using (true);

-- One row: the passcode (hashed) and how many wrong tries came in lately. No policy, so nobody can read it.
create table public.chat_admin (
  one boolean primary key default true check (one),
  hash text not null,
  misses int not null default 0,
  since timestamptz not null default now()
);
alter table public.chat_admin enable row level security;
revoke all on public.chat_admin from public, anon, authenticated;

-- 'ok', 'no' or 'wait'. After 10 wrong tries, nobody gets in until 10 minutes after the first of them.
-- It returns an answer rather than raising an error, because an error would undo the count.
create function public.chat_pass_ok(p_pass text) returns text
language plpgsql security definer set search_path = '' as $$
declare a public.chat_admin;
begin
  select * into a from public.chat_admin where one for update;
  if not found then return 'no'; end if;
  if a.since < now() - interval '10 minutes' then a.misses := 0; a.since := now(); end if;
  if a.misses >= 10 then return 'wait'; end if;
  if length(p_pass) between 1 and 72 and extensions.crypt(p_pass, a.hash) = a.hash then
    update public.chat_admin set misses = 0, since = now() where one; return 'ok';
  end if;
  update public.chat_admin set misses = a.misses + 1, since = case when a.misses = 0 then now() else a.since end where one;
  return 'no';
end $$;

create function public.chat_check(p_pass text) returns text
language sql security definer set search_path = '' as $$ select public.chat_pass_ok(p_pass) $$;

create function public.chat_post(p_pass text, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s text := public.chat_pass_ok(p_pass); b text := btrim(coalesce(p_body,''), E' \n\r\t'); p public.chat_posts;
begin
  if s <> 'ok' then return jsonb_build_object('status', s); end if;
  if length(b) not between 1 and 300 then return jsonb_build_object('status', 'length'); end if;
  insert into public.chat_posts (body) values (b) returning * into p;
  return jsonb_build_object('status', 'ok', 'post', to_jsonb(p));
end $$;

create function public.chat_remove(p_pass text, p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare s text := public.chat_pass_ok(p_pass);
begin
  if s = 'ok' then delete from public.chat_posts where id = p_id; end if;
  return s;
end $$;

create function public.chat_new_passcode(p_pass text, p_new text) returns text
language plpgsql security definer set search_path = '' as $$
declare s text := public.chat_pass_ok(p_pass);
begin
  if s <> 'ok' then return s; end if;
  if coalesce(octet_length(p_new), 0) not between 10 and 72 then return 'length'; end if;
  update public.chat_admin set hash = extensions.crypt(p_new, extensions.gen_salt('bf', 10)) where one;
  return 'ok';
end $$;

revoke all on function public.chat_pass_ok(text), public.chat_check(text), public.chat_post(text,text), public.chat_remove(text,bigint), public.chat_new_passcode(text,text) from public, anon, authenticated;
grant execute on function public.chat_check(text), public.chat_post(text,text), public.chat_remove(text,bigint), public.chat_new_passcode(text,text) to anon, authenticated;
commit;
notify pgrst, 'reload schema';
