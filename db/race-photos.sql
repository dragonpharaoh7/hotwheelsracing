-- Pictures on a race's "What happened" notes. Additive: touches no existing table.
-- To undo: drop table public.race_photos; then empty and delete the race-photos bucket and its three policies.
create table if not exists public.race_photos (
  id uuid primary key,
  race_id text not null check (length(race_id) between 1 and 40),
  width int not null check (width between 1 and 10000),
  height int not null check (height between 1 and 10000),
  created_at timestamptz not null default now()
);
alter table public.race_photos enable row level security;
create policy race_photos_read on public.race_photos for select to anon, authenticated using (true);
create policy race_photos_add on public.race_photos for insert to anon, authenticated with check (true);
create policy race_photos_remove on public.race_photos for delete to anon, authenticated using (true);
grant select, insert, delete on public.race_photos to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('race-photos', 'race-photos', true, 5242880, array['image/jpeg'])
on conflict (id) do nothing;
create policy "race photos read" on storage.objects for select to anon, authenticated using (bucket_id = 'race-photos');
create policy "race photos add" on storage.objects for insert to anon, authenticated with check (bucket_id = 'race-photos');
create policy "race photos remove" on storage.objects for delete to anon, authenticated using (bucket_id = 'race-photos');
