begin;
create schema if not exists app_private;

alter table public.championship_teams add column lineup_submitted_at timestamptz;
create table app_private.championship_lineup_totals (
  championship_id uuid not null references public.championships(id) on delete cascade,
  team_id uuid not null references public.championship_teams(id) on delete cascade,
  total numeric not null,
  primary key(championship_id,team_id)
);
alter table app_private.championship_lineup_totals enable row level security;
revoke all on app_private.championship_lineup_totals from public,anon,authenticated;

create function public.championship_captain_pool(p_id uuid,p_team uuid)
returns table(id uuid,name text,role text)
language sql stable security definer set search_path='' as $$
  select m.id,m.name,m.role
  from public.championship_teams t
  join public.championships c on c.id=t.championship_id
  join public.members m on m.team_id=t.roster_id
  where t.id=p_team and c.id=p_id and c.status='draft' and t.lineup_submitted_at is null and not t.withdrawn
    and (c.organizer_id=auth.uid() or exists(
      select 1 from public.championship_members cm
      where cm.championship_id=c.id and cm.team_id=t.id and cm.user_id=auth.uid()
        and cm.role='captain' and cm.status='active'))
  order by m.name,m.id
$$;

create function public.championship_lineup_scores(p_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select case when auth.uid() is not null and (
    public.championship_can_organize(p_id) or exists(
      select 1 from public.championship_members cm
      where cm.championship_id=p_id and cm.user_id=auth.uid() and cm.status='active'
    )
  ) and (select count(*) from public.championship_teams where championship_id=p_id and not withdrawn)>=2
    and not exists(select 1 from public.championship_teams where championship_id=p_id and not withdrawn and lineup_submitted_at is null)
  then (
    select coalesce(jsonb_object_agg(t.team_id,t.total),'{}'::jsonb)
    from app_private.championship_lineup_totals t where t.championship_id=p_id
  ) else '{}'::jsonb end
$$;

create function public.championship_submit_lineup(p_id uuid,p_team uuid) returns void
language plpgsql security definer set search_path='' as $$
declare c public.championships; side public.championship_teams; player_count integer;
begin
  select * into c from public.championships where id=p_id for update;
  if not found or auth.uid() is null or (
    c.organizer_id<>auth.uid() and not exists(
      select 1 from public.championship_members cm
      where cm.championship_id=p_id and cm.team_id=p_team and cm.user_id=auth.uid()
        and cm.role='captain' and cm.status='active')
  ) then raise exception 'Only the organizer or assigned captain can submit this lineup.' using errcode='42501'; end if;
  select * into side from public.championship_teams where id=p_team and championship_id=p_id and not withdrawn;
  if not found then raise exception 'Choose an active championship team.'; end if;
  if side.lineup_submitted_at is not null then return; end if;
  if c.status<>'draft' then raise exception 'Submit lineups before publishing the championship.'; end if;
  select count(*) into player_count from public.championship_players
    where team_id=p_team and active and not is_substitute;
  if player_count=0 then raise exception 'Add at least one starter before submitting a lineup.';end if;
  update public.championship_teams set lineup_submitted_at=now(),confirmed=true where id=p_team;
  -- Seal the score at submission. A single rated starter would disclose an individual rating.
  insert into app_private.championship_lineup_totals(championship_id,team_id,total)
  select p_id,p_team,sum(m.rating)
  from public.championship_players p
  left join public.members m on m.id=p.member_id
  where p.team_id=p_team and p.active and not p.is_substitute
  having count(*)>=2 and count(m.rating)=count(*);
end $$;
revoke all on function public.championship_captain_pool(uuid,uuid),public.championship_lineup_scores(uuid),public.championship_submit_lineup(uuid,uuid) from public,anon,authenticated;
grant execute on function public.championship_captain_pool(uuid,uuid) to authenticated;

do $$
declare definition text; needle text;
begin
 definition:=pg_get_functiondef('public.championship_set_players(uuid,uuid,jsonb,text)'::regprocedure);
 needle:='if p_players is null';
 if strpos(definition,needle)=0 then raise exception 'Unexpected lineup update function';end if;
 execute replace(definition,needle,$insert$
 if c.status='draft' and exists(select 1 from public.championship_teams where id=p_team and lineup_submitted_at is not null) then
   raise exception 'This lineup has already been submitted and locked.';
 end if;
 $insert$||needle);
 -- A captain may add players from the roster attached to their side without roster admin privileges.
 definition:=pg_get_functiondef('public.championship_set_players(uuid,uuid,jsonb,text)'::regprocedure);
 needle:='if not allowed and existing is null';
 if strpos(definition,needle)=0 then raise exception 'Unexpected player selection guard';end if;
 execute replace(definition,needle,$insert$
 if not allowed and c.status='draft' then
   allowed:=exists(select 1 from public.championship_captain_pool(p_id,p_team) where id=source.id);
 end if;
 $insert$||needle);

 definition:=pg_get_functiondef('public.championship_set_players(uuid,uuid,jsonb,text)'::regprocedure);
 needle:='if c.status=''draft'' and public.championship_can_organize(p_id) then update public.championship_players';
 if strpos(definition,needle)=0 then raise exception 'Unexpected player move function';end if;
 execute replace(definition,needle,$insert$
 if c.status='draft' and exists(
   select 1 from public.championship_players p join public.championship_teams t on t.id=p.team_id
   where p.id=existing and t.lineup_submitted_at is not null
 ) then raise exception 'This lineup has already been submitted and locked.'; end if;
 $insert$||needle);

 definition:=pg_get_functiondef('public.championship_command(uuid,text,jsonb,uuid)'::regprocedure);
 needle:=$insert$'confirm_team','set_roster'$insert$;
 if strpos(definition,needle)=0 then raise exception 'Unexpected command permissions';end if;
 definition:=replace(definition,needle,$insert$'confirm_team','submit_lineup','set_roster'$insert$);
 needle:='elsif p_action=''confirm_team'' then';
 if strpos(definition,needle)=0 then raise exception 'Unexpected command routing';end if;
 definition:=replace(definition,needle,$insert$
 elsif p_action='submit_lineup' then
  perform public.championship_submit_lineup(p_id,(p_payload->>'team_id')::uuid);
 $insert$||needle);
 needle:='elsif p_action in (''publish'',''generate_schedule'') then';
 if strpos(definition,needle)=0 then raise exception 'Unexpected publish command';end if;
 execute replace(definition,needle,needle||$insert$
  if p_action='publish'
    and exists(select 1 from public.championship_teams where championship_id=p_id and not withdrawn and lineup_submitted_at is not null)
    and exists(select 1 from public.championship_teams where championship_id=p_id and not withdrawn and lineup_submitted_at is null)
  then raise exception 'Submit every active lineup before publishing this championship.';end if;
 $insert$);

 definition:=pg_get_functiondef('public.championship_set_teams(uuid,jsonb)'::regprocedure);
 needle:='if p_teams is null';
 if strpos(definition,needle)=0 then raise exception 'Unexpected team update function';end if;
 execute replace(definition,needle,$insert$
 if exists(select 1 from public.championship_teams where championship_id=p_id and lineup_submitted_at is not null) then
   raise exception 'Team structure is locked once a lineup has been submitted.';
 end if;
 $insert$||needle);

 definition:=pg_get_functiondef('public.championship_state(uuid)'::regprocedure);
 needle:='return jsonb_build_object(''championship'',';
 if strpos(definition,needle)=0 then raise exception 'Unexpected championship state function';end if;
 execute replace(definition,needle,'return jsonb_build_object(''lineup_scores'',public.championship_lineup_scores(p_id),''championship'',');
end $$;
commit;
