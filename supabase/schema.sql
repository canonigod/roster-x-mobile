-- Run once in the RosterX project's SQL editor. This does not touch Firebase.
begin;
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '', phone_number text not null default '', avatar_path text,
  created_at timestamptz not null default now()
);
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  owner_emails text[] not null check(cardinality(owner_emails) between 1 and 5),
  location text not null default '', description text not null default '', logo_path text,
  created_at timestamptz not null default now()
);
create table public.members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  rating numeric not null check (rating >= 0 and rating <= 10),
  role text not null default 'player', status text not null default 'non-priority' check(status in ('priority','non-priority')),
  email text not null default '', phone_number text not null default '', avatar_path text,
  created_at timestamptz not null default now()
);
-- Only an uploader may attach a new image path. Existing references stay
-- unchanged when another team owner edits a player's other fields.
create function public.validate_image_reference() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare image_path text;
begin
  image_path := to_jsonb(new)->>tg_argv[0];
  if tg_op = 'UPDATE' and image_path is not distinct from (to_jsonb(old)->>tg_argv[0]) then
    return new;
  end if;
  if image_path is not null and split_part(image_path,'/',1) is distinct from auth.uid()::text then
    raise exception 'Choose your own uploaded image.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.validate_image_reference() from public;
create trigger validate_profile_image before insert or update on public.profiles
  for each row execute function public.validate_image_reference('avatar_path');
create trigger validate_team_image before insert or update on public.teams
  for each row execute function public.validate_image_reference('logo_path');
create trigger validate_member_image before insert or update on public.members
  for each row execute function public.validate_image_reference('avatar_path');
create index teams_owner_emails_idx on public.teams using gin(owner_emails);
create index members_team_id_idx on public.members(team_id);
alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.members enable row level security;
revoke all on public.profiles,public.teams,public.members from anon;
grant select,insert,update,delete on public.profiles,public.teams,public.members to authenticated;
create policy "Own profile" on public.profiles for all to authenticated
  using (id=(select auth.uid())) with check (id=(select auth.uid()));
create policy "Read owned roster" on public.teams for select to authenticated
  using (owner_id=(select auth.uid()) or lower((select auth.jwt())->>'email')=any(owner_emails));
create policy "Create own roster" on public.teams for insert to authenticated
  with check (owner_id=(select auth.uid()) and lower((select auth.jwt())->>'email')=any(owner_emails));
create policy "Update own roster" on public.teams for update to authenticated
  using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create policy "Delete own roster" on public.teams for delete to authenticated
  using (owner_id=(select auth.uid()));
create policy "Own roster players" on public.members for all to authenticated
  using (exists(select 1 from public.teams where teams.id=members.team_id))
  with check (exists(select 1 from public.teams where teams.id=members.team_id));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('avatars','avatars',false,5242880,array['image/jpeg','image/png','image/webp']);
create policy "Read own images" on storage.objects for select to authenticated
 using (bucket_id='avatars' and ((storage.foldername(name))[1]=(select auth.uid())::text
   or exists(select 1 from public.teams where teams.logo_path=storage.objects.name)
   or exists(select 1 from public.members where members.avatar_path=storage.objects.name)));
create policy "Upload own images" on storage.objects for insert to authenticated
 with check (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "Delete own images" on storage.objects for delete to authenticated
 using (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
commit;
