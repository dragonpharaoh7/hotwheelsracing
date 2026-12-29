-- Track photos with drafting zones. Additive: touches no existing table.
-- To undo: drop table public.track_photos; then empty and delete the track-photos bucket and its three policies.
create table if not exists public.track_photos (
  id uuid primary key,
  track text not null check (length(track) between 1 and 80),
  name text not null check (length(name) between 1 and 80),
  width int not null check (width between 1 and 10000),
  height int not null check (height between 1 and 10000),
  zones jsonb not null default '[]'::jsonb check (jsonb_typeof(zones) = 'array' and length(zones::text) < 1000000),
  created_at timestamptz not null default now()
);
alter table public.track_photos enable row level security;
create policy track_photos_all on public.track_photos for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on public.track_photos to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('track-photos', 'track-photos', true, 5242880, array['image/jpeg'])
on conflict (id) do nothing;
create policy "track photos read" on storage.objects for select to anon, authenticated using (bucket_id = 'track-photos');
create policy "track photos add" on storage.objects for insert to anon, authenticated with check (bucket_id = 'track-photos');
create policy "track photos remove" on storage.objects for delete to anon, authenticated using (bucket_id = 'track-photos');
