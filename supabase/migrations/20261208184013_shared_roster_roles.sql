begin;
create table public.roster_access (
 roster_id uuid not null references public.teams(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check (role in ('admin','organizer')),
 primary key (roster_id,user_id)
);
create table public.roster_invites (
 roster_id uuid not null references public.teams(id) on delete cascade,
 email text not null,
 role text not null check (role in ('admin','organizer')),
 expires_at timestamptz not null default (now()+interval '7 days'),
 primary key (roster_id,email)
);
alter table public.roster_access enable row level security;
alter table public.roster_invites enable row level security;
revoke all on public.roster_access,public.roster_invites from public,anon,authenticated;

create function public.roster_role(p_roster uuid) returns text
language sql stable security definer set search_path='' as $$
 select case
   when t.owner_id=auth.uid() then 'owner'
   when r.role is not null then r.role
   when exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and lower(u.email)=any(t.owner_emails)) then 'admin'
 end
 from public.teams t left join public.roster_access r on r.roster_id=t.id and r.user_id=auth.uid()
 where t.id=p_roster
$$;
revoke all on function public.roster_role(uuid) from public,anon,authenticated;
grant execute on function public.roster_role(uuid) to authenticated;

drop policy "Read owned roster" on public.teams;
create policy "Read shared roster" on public.teams for select to authenticated using(public.roster_role(id) is not null);

drop policy "Read accessible players" on public.members;
drop policy "Create accessible players" on public.members;
drop policy "Update accessible players" on public.members;
drop policy "Delete accessible players" on public.members;
create policy "Roster admins manage players" on public.members for all to authenticated
 using ((team_id is null and owner_id=auth.uid()) or public.roster_role(team_id) in ('owner','admin'))
 with check ((team_id is null and owner_id=auth.uid()) or public.roster_role(team_id) in ('owner','admin'));
create policy "New players belong to creator" on public.members as restrictive for insert to authenticated with check(owner_id=auth.uid());

create function public.roster_sharing(p_action text,p_roster uuid default null,p_email text default null,p_role text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); email_address text; target_email text:=lower(trim(p_email)); result jsonb;
begin
 if actor is null then raise exception 'Sign in to manage roster access.' using errcode='42501'; end if;
 select lower(email) into email_address from auth.users where id=actor and email_confirmed_at is not null;
 if p_action='organizer_rosters' then
   select coalesce(jsonb_agg(roster_id),'[]') into result from public.roster_access where user_id=actor and role='organizer';
   return result;
 elsif p_action='inbox' then
   select coalesce(jsonb_agg(jsonb_build_object('id',i.roster_id,'name',t.name,'role',i.role)),'[]')
   into result from public.roster_invites i join public.teams t on t.id=i.roster_id
   where i.email=email_address and i.expires_at>now();
   return result;
 elsif p_action='accept' then
   with accepted as (
     delete from public.roster_invites where roster_id=p_roster and email=email_address and expires_at>now() returning *
   )
   insert into public.roster_access(roster_id,user_id,role) select roster_id,actor,role from accepted
   on conflict(roster_id,user_id) do update set role=excluded.role;
   if not found then raise exception 'This roster invitation is no longer available.';end if;
 elsif p_action in ('invite','revoke','access') then
   if public.roster_role(p_roster) is distinct from 'owner' then raise exception 'Only the roster owner can manage access.' using errcode='42501';end if;
   if p_action='access' then
      select coalesce(jsonb_agg(item),'[]') into result from (
        select lower(u.email) email,r.role,'active' status from public.roster_access r join auth.users u on u.id=r.user_id where r.roster_id=p_roster
        union all
        select i.email,i.role,'pending' from public.roster_invites i where i.roster_id=p_roster and i.expires_at>now()
      ) item;
      return result;
   end if;
   if target_email is null or target_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or target_email=email_address then
     raise exception 'Enter another verified account email.';
   end if;
   update public.teams t set owner_emails=coalesce(
       (select array_agg(e) from unnest(t.owner_emails) e where lower(e)<>target_email),array[email_address])
     where t.id=p_roster and exists(select 1 from unnest(t.owner_emails) e where lower(e)=target_email);
   if p_action='invite' then
     if p_role is null or p_role not in ('admin','organizer') then raise exception 'Choose a roster role.';end if;
     update public.roster_access r set role=p_role from auth.users u where u.id=r.user_id and r.roster_id=p_roster and lower(u.email)=target_email;
     if not found then
       insert into public.roster_invites(roster_id,email,role) values(p_roster,target_email,p_role)
       on conflict(roster_id,email) do update set role=excluded.role,expires_at=now()+interval '7 days';
     end if;
   else
     delete from public.roster_invites where roster_id=p_roster and email=target_email;
     delete from public.roster_access r using auth.users u where u.id=r.user_id and r.roster_id=p_roster and lower(u.email)=target_email;
   end if;
 else raise exception 'Unknown roster sharing action.'; end if;
 return jsonb_build_object('saved',true);
end $$;

create function public.roster_match_players() returns table(id uuid,team_id uuid,name text,role text)
language sql stable security definer set search_path='' as $$
 select m.id,m.team_id,m.name,m.role from public.members m
 where auth.uid() is not null and public.roster_role(m.team_id)='organizer'
 order by m.name
$$;

create function public.balance_roster_players(p_players jsonb,p_count integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare group_players jsonb; selected record; available integer; side integer; sizes integer[]; totals numeric[]; groups jsonb[];
begin
 if auth.uid() is null then raise exception 'Sign in to generate teams.' using errcode='42501';end if;
 if p_players is null or jsonb_typeof(p_players)<>'array' or p_count is null or p_count not between 2 and 10 then raise exception 'Choose valid players and teams.';end if;
 available:=jsonb_array_length(p_players);
 if available<p_count or available>250 then raise exception 'Choose between one player per team and 250 players.';end if;
 if (select count(distinct x->>'id') from jsonb_array_elements(p_players) x)<>available then raise exception 'Choose each player only once.';end if;
 sizes:=array_fill(0,array[p_count]); totals:=array_fill(0::numeric,array[p_count]); groups:=array_fill('[]'::jsonb,array[p_count]);
 for selected in
   select x->>'id' id,coalesce(m.rating,least(10,greatest(0,coalesce((x->>'rating')::numeric,0)))) rating,
          m.id member_id,m.team_id,m.owner_id
   from jsonb_array_elements(p_players) x
   left join public.members m on m.id::text=x->>'id'
   order by 2 desc,random()
 loop
   if selected.member_id is not null and not coalesce(
     case when selected.team_id is null then selected.owner_id=auth.uid() else public.roster_role(selected.team_id) is not null end,false
   ) then raise exception 'You cannot use a player from this roster.' using errcode='42501';end if;
   select i into side from generate_series(1,p_count) i
    where sizes[i]<available/p_count+case when i<=available%p_count then 1 else 0 end
    order by totals[i],sizes[i],i limit 1;
   sizes[side]:=sizes[side]+1;
   totals[side]:=totals[side]+selected.rating;
   groups[side]:=groups[side]||jsonb_build_array(selected.id);
 end loop;
 -- Do not expose the ranking order within a side.
 for side in 1..p_count loop
   select jsonb_agg(player order by random()) into group_players from jsonb_array_elements(groups[side]) player;
   groups[side]:=group_players;
 end loop;
 return to_jsonb(groups);
end $$;
revoke all on function public.roster_sharing(text,uuid,text,text),public.roster_match_players(),public.balance_roster_players(jsonb,integer) from public,anon,authenticated;
grant execute on function public.roster_sharing(text,uuid,text,text),public.roster_match_players(),public.balance_roster_players(jsonb,integer) to authenticated;

do $$
declare definition text; old_text text; new_text text;
begin
 definition:=pg_get_functiondef('public.championship_set_players(uuid,uuid,jsonb,text)'::regprocedure);
 old_text:='(t.owner_id=actor or lower(auth.jwt()->>''email'')=any(t.owner_emails))';
 new_text:='public.roster_role(t.id) is not null';
 if strpos(definition,old_text)=0 then raise exception 'Unexpected championship player access check'; end if;
 execute replace(definition,old_text,new_text);
 definition:=pg_get_functiondef('public.championship_set_teams(uuid,jsonb)'::regprocedure);
 old_text:='(owner_id=auth.uid() or lower(auth.jwt()->>''email'')=any(owner_emails))';
 new_text:='public.roster_role(id) is not null';
 if strpos(definition,old_text)=0 then raise exception 'Unexpected championship roster access check'; end if;
 execute replace(definition,old_text,new_text);
end $$;
commit;
