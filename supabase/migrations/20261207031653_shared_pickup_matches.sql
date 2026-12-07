begin;
create table public.pickup_matches (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 match jsonb, expires_at timestamptz, updated_at timestamptz not null default now(),
 check(match is null or (jsonb_typeof(match)='object' and jsonb_typeof(match->'teams')='array' and jsonb_typeof(match->'players')='array' and expires_at is not null))
);
alter table public.pickup_matches enable row level security;
grant select,insert,update on public.pickup_matches to authenticated;
revoke all on public.pickup_matches from anon;
create policy "Own saved pickup match" on public.pickup_matches for all to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
-- Keep the empty owner row so an old device cannot reimport a deleted match.
select cron.schedule('expire-pickup-matches','*/5 * * * *',$job$update public.pickup_matches set match=null,expires_at=null,updated_at=now() where expires_at<=now() and match is not null$job$);
notify pgrst,'reload schema';
commit;
