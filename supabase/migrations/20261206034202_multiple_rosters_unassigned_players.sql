begin;
-- Preserve existing rosters and players; a roster is independent of match sides.
alter table public.teams drop constraint teams_owner_id_key;
alter table public.members add column owner_id uuid references auth.users(id) on delete cascade;
update public.members m set owner_id=t.owner_id from public.teams t where t.id=m.team_id;
alter table public.members alter column owner_id set not null;
alter table public.members alter column owner_id set default auth.uid();
alter table public.members alter column team_id drop not null;
alter table public.members drop constraint members_team_id_fkey;
alter table public.members add constraint members_team_id_fkey foreign key(team_id) references public.teams(id) on delete set null;
create index teams_owner_id_idx on public.teams(owner_id);
create index members_owner_id_idx on public.members(owner_id);

create function public.limit_account_rosters() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='UPDATE' then
    if new.owner_id<>old.owner_id then
      raise exception 'Roster ownership cannot be changed.' using errcode='42501';
    end if;
    return new;
  end if;
  -- Serialize creations for this account so concurrent requests cannot exceed five.
  perform 1 from auth.users where id=new.owner_id for update;
  if (select count(*) from public.teams where owner_id=new.owner_id)>=5 then
    raise exception 'You can create up to five teams (rosters).' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function public.limit_account_rosters() from public, anon, authenticated;
create trigger limit_account_rosters before insert or update of owner_id on public.teams
for each row execute function public.limit_account_rosters();

create function public.keep_player_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.owner_id<>old.owner_id then
    raise exception 'Player ownership cannot be changed.' using errcode='42501';
  end if;
  -- Detaching a shared player places it in the acting account's unassigned pool.
  if new.team_id is null and old.team_id is not null and auth.uid() is not null then
    new.owner_id := auth.uid();
  end if;
  return new;
end;
$$;
revoke all on function public.keep_player_owner() from public, anon, authenticated;
create trigger keep_player_owner before update of owner_id, team_id on public.members
for each row execute function public.keep_player_owner();

drop policy "Own roster players" on public.members;
create policy "Read accessible players" on public.members for select to authenticated
using ((team_id is null and owner_id=(select auth.uid())) or exists(select 1 from public.teams t where t.id=members.team_id));
create policy "Create accessible players" on public.members for insert to authenticated
with check (owner_id=(select auth.uid()) and (team_id is null or exists(select 1 from public.teams t where t.id=members.team_id)));
create policy "Update accessible players" on public.members for update to authenticated
using ((team_id is null and owner_id=(select auth.uid())) or exists(select 1 from public.teams t where t.id=members.team_id))
with check ((team_id is null and owner_id=(select auth.uid())) or exists(select 1 from public.teams t where t.id=members.team_id));
create policy "Delete accessible players" on public.members for delete to authenticated
using ((team_id is null and owner_id=(select auth.uid())) or exists(select 1 from public.teams t where t.id=members.team_id));
commit;
