begin;
-- Seasons reuse official fixture/event records; only yearly ballots need new storage.
create table public.championship_season_votes (
 organizer_id uuid not null references auth.users(id) on delete cascade,
 season_year int not null check(season_year between 2000 and 2200),
 voter_id uuid not null references auth.users(id) on delete cascade,
 player_id uuid not null references public.members(id) on delete cascade,
 updated_at timestamptz not null default now(),
 primary key(organizer_id,season_year,voter_id)
);
create index championship_season_votes_voter_idx on public.championship_season_votes(voter_id);
create index championship_season_votes_player_idx on public.championship_season_votes(player_id);
alter table public.championship_season_votes enable row level security;
revoke all on public.championship_season_votes from public,anon,authenticated;
grant select on public.championship_season_votes to authenticated;
create policy "Own season ballot" on public.championship_season_votes for select to authenticated using(voter_id=(select auth.uid()));

create function public.championship_season_can_vote(p_year int,p_organizer uuid,p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select p_user is not null and exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null)
 and (p_user=p_organizer or exists(
 select 1 from public.championship_members u join public.championships c on c.id=u.championship_id
 where u.user_id=p_user and u.status='active' and c.organizer_id=p_organizer and c.status<>'draft'
 and (extract(year from coalesce(c.start_at,c.created_at) at time zone c.timezone)=p_year or exists(select 1 from public.championship_matches m where m.championship_id=c.id and extract(year from coalesce(m.kickoff_at,m.completed_at,m.created_at) at time zone c.timezone)=p_year))));
$$;

create function public.championship_season(p_year int,p_organizer uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare scope uuid:=coalesce(p_organizer,auth.uid());team_rows jsonb;player_rows jsonb;nominees jsonb;scopes jsonb;years jsonb;my_vote uuid;eligible boolean;voting_open boolean:=p_year=extract(year from now() at time zone 'UTC');begin
 if p_year is null or p_year not between 2000 and 2200 then raise exception 'Choose a valid season year.';end if;
 select coalesce(jsonb_agg(jsonb_build_object('organizer_id',organizer_id,'label',label) order by label),'[]') into scopes from (
 select c.organizer_id,case when c.organizer_id=auth.uid() then 'My championships' else min(c.name)||' community' end label
 from public.championships c where c.status<>'draft' and public.championship_can_view(c.id) group by c.organizer_id
 union select auth.uid(),'My championships' where auth.uid() is not null and not exists(select 1 from public.championships c where c.organizer_id=auth.uid() and c.status<>'draft')
 ) x;
 if scope is null then scope:=(scopes->0->>'organizer_id')::uuid;end if;
 eligible:=public.championship_season_can_vote(p_year,scope,auth.uid());
 with visible as (select c.* from public.championships c where c.organizer_id=scope and c.status<>'draft' and public.championship_can_view(c.id)),
 official as (select m.* from public.championship_matches m join visible c on c.id=m.championship_id where m.status in ('completed','forfeit') and extract(year from coalesce(m.kickoff_at,m.completed_at,m.created_at) at time zone c.timezone)=p_year),
 sides as (select t.*,coalesce(t.roster_id::text,'manual')||':'||lower(trim(t.name)) team_key from public.championship_teams t join visible c on c.id=t.championship_id),
 per_side as (
 select t.team_key,t.name,t.color,t.roster_id,
 count(m.id) played,count(m.id) filter(where m.winner_team_id=t.id) wins,count(m.id) filter(where m.winner_team_id is null) draws,count(m.id) filter(where m.winner_team_id is not null and m.winner_team_id<>t.id) losses,
 coalesce(sum(case when m.home_team_id=t.id then m.home_score else m.away_score end),0) goals_for,
 coalesce(sum(case when m.home_team_id=t.id then m.away_score else m.home_score end),0) goals_against,
 case when c.status='completed' and c.winner_team_id=t.id and extract(year from coalesce((select max(coalesce(f.kickoff_at,f.completed_at)) from public.championship_matches f where f.championship_id=c.id and f.status in ('completed','forfeit')),c.end_at,c.start_at,c.created_at) at time zone c.timezone)=p_year then 1 else 0 end titles
 from sides t join visible c on c.id=t.championship_id left join official m on m.home_team_id=t.id or m.away_team_id=t.id
 group by t.id,t.team_key,t.name,t.color,t.roster_id,c.status,c.winner_team_id,c.id,c.timezone,c.end_at,c.start_at,c.created_at
 ), totals as (select team_key,min(name) name,min(color) color,(array_agg(roster_id))[1] roster_id,sum(played) played,sum(wins) wins,sum(draws) draws,sum(losses) losses,sum(goals_for) goals_for,sum(goals_against) goals_against,sum(titles) titles from per_side group by team_key having sum(played)>0 or sum(titles)>0)
 select coalesce(jsonb_agg(to_jsonb(t) order by wins desc,titles desc,goals_for desc,name),'[]') into team_rows from totals t;

 with official as (select m.* from public.championship_matches m join public.championships c on c.id=m.championship_id where c.organizer_id=scope and c.status<>'draft' and public.championship_can_view(c.id) and m.status in ('completed','forfeit') and extract(year from coalesce(m.kickoff_at,m.completed_at,m.created_at) at time zone c.timezone)=p_year),
 ev as (select e.* from public.championship_events e join official m on m.id=e.match_id where e.deleted_at is null),
 appearances as (
 select match_id,player_id from ev where player_id is not null
 union select match_id,assist_player_id from ev where assist_player_id is not null
 union select match_id,related_player_id from ev where related_player_id is not null
 union select e.match_id,(j.value#>>'{}')::uuid from ev e cross join lateral jsonb_array_elements(coalesce(e.data->'lineup_player_ids','[]'))j where e.kind='match_started'
 ), totals as (
 select coalesce(p.member_id,p.id) player_id,p.member_id,(array_agg(p.name order by m.completed_at desc nulls last,p.id))[1] name,
 count(distinct m.id) appearances,
 count(distinct m.id) filter(where m.winner_team_id=p.team_id) wins,
 count(distinct m.id) filter(where m.winner_team_id is not null and m.winner_team_id<>p.team_id) losses,
 sum((select count(*) from ev e where e.match_id=m.id and e.player_id=p.id and e.kind in ('goal','penalty_scored') and not coalesce((e.data->>'shootout')::boolean,false))) goals,
 sum((select count(*) from ev e where e.match_id=m.id and ((e.assist_player_id=p.id and e.kind in ('goal','penalty_scored') and not coalesce((e.data->>'shootout')::boolean,false)) or (e.player_id=p.id and e.kind='assist')))) assists,
 sum((select count(*) from ev e where e.match_id=m.id and e.player_id=p.id and e.kind='yellow_card')) yellow_cards,
 sum((select count(*) from ev e where e.match_id=m.id and e.player_id=p.id and e.kind='red_card')) red_cards,
 count(distinct m.id) filter(where lower(p.role) in ('gk','goalkeeper') and ((m.home_team_id=p.team_id and m.away_score=0) or(m.away_team_id=p.team_id and m.home_score=0))) clean_sheets
 from appearances a join public.championship_players p on p.id=a.player_id join official m on m.id=a.match_id
 group by coalesce(p.member_id,p.id),p.member_id
 ) select coalesce(jsonb_agg(to_jsonb(t) order by goals desc,assists desc,appearances desc,name),'[]') into player_rows from totals t;

 select player_id into my_vote from public.championship_season_votes where organizer_id=scope and season_year=p_year and voter_id=auth.uid();
 select coalesce(jsonb_agg(p.value||jsonb_build_object('votes',(select count(*) from public.championship_season_votes v where v.organizer_id=scope and v.season_year=p_year and v.player_id=(p.value->>'member_id')::uuid)) order by (select count(*) from public.championship_season_votes v where v.organizer_id=scope and v.season_year=p_year and v.player_id=(p.value->>'member_id')::uuid) desc,p.value->>'name'),'[]') into nominees from jsonb_array_elements(player_rows)p where p.value->>'member_id' is not null;
 select coalesce(jsonb_agg(y order by y desc),'[]') into years from (select distinct extract(year from coalesce(m.kickoff_at,m.completed_at,m.created_at) at time zone c.timezone)::int y from public.championship_matches m join public.championships c on c.id=m.championship_id where c.organizer_id=scope and c.status<>'draft' and public.championship_can_view(c.id) union select extract(year from now() at time zone 'UTC')::int union select p_year)x;
 return jsonb_build_object('year',p_year,'organizer_id',scope,'scopes',scopes,'years',years,'teams',team_rows,'players',player_rows,'ballon_dor',jsonb_build_object('eligible_to_vote',coalesce(eligible,false),'voting_open',voting_open,'my_vote',my_vote,'nominees',nominees,'total_votes',(select coalesce(sum((x.value->>'votes')::int),0) from jsonb_array_elements(nominees)x),'winners',case when not voting_open and p_year<extract(year from now() at time zone 'UTC') and coalesce((nominees->0->>'votes')::int,0)>0 then (select jsonb_agg(x.value) from jsonb_array_elements(nominees)x where x.value->>'votes'=nominees->0->>'votes') else '[]'::jsonb end),'server_now',now());
end;$$;

create function public.championship_season_vote(p_year int,p_organizer uuid,p_player uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare state jsonb;begin
 if auth.uid() is null then raise exception 'Sign in to vote for player of the year.' using errcode='42501';end if;
 if p_year is null or p_year<>extract(year from now() at time zone 'UTC') then raise exception 'Voting is only open during the current calendar year.';end if;
 if not public.championship_season_can_vote(p_year,p_organizer,auth.uid()) then raise exception 'Join a championship in this community to vote.' using errcode='42501';end if;
 state:=public.championship_season(p_year,p_organizer);
 if not exists(select 1 from jsonb_array_elements(state->'ballon_dor'->'nominees')p where p.value->>'member_id'=p_player::text) then raise exception 'Choose a player with an official appearance in this season.';end if;
 insert into public.championship_season_votes(organizer_id,season_year,voter_id,player_id) values(p_organizer,p_year,auth.uid(),p_player) on conflict(organizer_id,season_year,voter_id) do update set player_id=excluded.player_id,updated_at=now();
 return public.championship_season(p_year,p_organizer);
end;$$;
revoke all on function public.championship_season_can_vote(int,uuid,uuid),public.championship_season(int,uuid),public.championship_season_vote(int,uuid,uuid) from public,anon,authenticated;
grant execute on function public.championship_season(int,uuid) to anon,authenticated;
grant execute on function public.championship_season_vote(int,uuid,uuid) to authenticated;

-- Internal helpers and public command surface. All sensitive writes are transactional RPCs.
create or replace function public.championship_elapsed(p_match public.championship_matches) returns integer language sql stable set search_path='' as $$
 select p_match.clock_elapsed_seconds+case when p_match.clock_started_at is null then 0 else greatest(0,floor(extract(epoch from(now()-p_match.clock_started_at)))::int) end;
$$;
create or replace function public.championship_notify(p_id uuid,p_kind text,p_title text,p_body text default '',p_data jsonb default '{}') returns void language plpgsql security definer set search_path='' as $$
begin
 insert into public.championship_notifications(user_id,championship_id,kind,title,body,data)
 select u.user_id,p_id,p_kind,p_title,p_body,p_data from public.championship_members u
 left join public.championship_preferences p on p.user_id=u.user_id
 where u.championship_id=p_id and u.status='active' and coalesce((p.preferences->>p_kind)::boolean,true);
end;$$;
create or replace function public.championship_validate_config(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare c public.championships;begin
 select * into strict c from public.championships where id=p_id;
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=c.timezone) then raise exception 'Choose a valid time zone.';end if;
 if coalesce((c.rules->>'duration_minutes')::int,40) not between 1 and 240 or coalesce((c.rules->>'halves')::int,2) not between 1 and 4 or coalesce((c.rules->>'halftime_minutes')::int,5) not between 0 and 60 then raise exception 'Check the match duration, periods and halftime length.';end if;
 if coalesce((c.settings->>'team_size')::int,5) not between 1 and 50 then raise exception 'Use a team size between 1 and 50.';end if;
 if not(c.rules->'points' ?& array['win','draw','loss']) or jsonb_typeof(c.rules->'points')<>'object' or exists(select 1 from jsonb_each_text(c.rules->'points') x where x.value !~ '^-?[0-9]+$' or x.value::int not between -100 and 100) then raise exception 'Use whole-number win, draw and loss points.';end if;
end;$$;
-- Reject schedule collisions rather than silently double-booking a side or field.
create or replace function public.championship_check_schedule(p_id uuid,p_match uuid,p_home uuid,p_away uuid,p_at timestamptz,p_field text) returns void language plpgsql security definer set search_path='' as $$
declare c public.championships;duration int;rest int;begin
 if p_at is null then return;end if;
 select * into strict c from public.championships where id=p_id;
 duration:=coalesce((c.rules->>'duration_minutes')::int,40)+coalesce((c.rules->>'halftime_minutes')::int,5);
 rest:=coalesce((c.settings->'schedule'->>'rest_minutes')::int,0);
 if exists(select 1 from public.championship_matches x where x.championship_id=p_id and x.id is distinct from p_match and x.status not in ('canceled','not_needed','postponed') and x.kickoff_at is not null and (
 ((x.home_team_id in (p_home,p_away) or x.away_team_id in (p_home,p_away)) and x.kickoff_at<p_at+make_interval(mins=>duration+rest) and x.kickoff_at+make_interval(mins=>duration+rest)>p_at)
 or (nullif(trim(p_field),'') is not null and x.field=p_field and x.kickoff_at<p_at+make_interval(mins=>duration) and x.kickoff_at+make_interval(mins=>duration)>p_at))) then raise exception 'Schedule conflict: this field or a participating team is already booked. Allow the minimum rest time.';end if;
end;$$;
create or replace function public.championship_set_players(p_id uuid,p_team uuid,p_players jsonb,p_unlock text default null) returns void language plpgsql security definer set search_path='' as $$
declare c public.championships;item jsonb;source public.members;existing uuid;keep uuid[]:='{}';actor uuid:=auth.uid();allowed boolean;begin
 select * into strict c from public.championships where id=p_id;
 if not exists(select 1 from public.championship_teams where id=p_team and championship_id=p_id) then raise exception 'Team not found.';end if;
 if c.status<>'draft' and (not public.championship_can_organize(p_id) or nullif(trim(p_unlock),'') is null) then raise exception 'The roster is locked. An organizer must provide an exception reason.';end if;
 if p_players is null or jsonb_typeof(p_players)<>'array' then raise exception 'Choose the roster players.';end if;
 for item in select value from jsonb_array_elements(p_players) loop
  if nullif(item->>'member_id','') is null then raise exception 'Create new players in Players first, then select them for the championship.';end if;
  select * into source from public.members where id=(item->>'member_id')::uuid;
  if not found then raise exception 'A selected player no longer exists.';end if;
  allowed:=(source.team_id is null and source.owner_id=actor) or exists(select 1 from public.teams t where t.id=source.team_id and (t.owner_id=actor or lower(auth.jwt()->>'email')=any(t.owner_emails)));
  select id into existing from public.championship_players where championship_id=p_id and member_id=source.id;
  if not allowed and existing is null then raise exception 'You cannot register a player from a private roster you do not manage.' using errcode='42501';end if;
  if existing is not null and not exists(select 1 from public.championship_players where id=existing and team_id=p_team) then
   if c.status='draft' and public.championship_can_organize(p_id) then update public.championship_players set team_id=p_team where id=existing;
   else raise exception 'A player cannot belong to two competing teams in this championship.';end if;
  end if;
  if existing is null then
   insert into public.championship_players(championship_id,team_id,member_id,name,role,avatar_path,is_substitute) values(p_id,p_team,source.id,source.name,source.role,source.avatar_path,coalesce((item->>'is_substitute')::boolean,false)) returning id into existing;
  else update public.championship_players set active=true,is_substitute=coalesce((item->>'is_substitute')::boolean,false) where id=existing;end if;
  keep:=array_append(keep,existing);
 end loop;
 -- Keep snapshot IDs even when an organizer deactivates a player after a match.
 update public.championship_players set active=false where team_id=p_team and not(id=any(keep));
 if c.status<>'draft' then insert into public.championship_activity(championship_id,actor_id,action,details) values(p_id,actor,'roster_exception',jsonb_build_object('team_id',p_team,'reason',p_unlock));end if;
end;$$;
create or replace function public.championship_set_teams(p_id uuid,p_teams jsonb) returns void language plpgsql security definer set search_path='' as $$
declare item jsonb;tid uuid;r public.teams;position int:=0;keep uuid[]:='{}';c public.championships;captain uuid;begin
 select * into strict c from public.championships where id=p_id;
 if c.status<>'draft' or exists(select 1 from public.championship_matches where championship_id=p_id and status not in ('scheduled','postponed','canceled','not_needed')) then raise exception 'Team structure is locked after publishing. Use a roster exception or withdrawal.';end if;
 if p_teams is null or jsonb_typeof(p_teams)<>'array' or jsonb_array_length(p_teams)>256 then raise exception 'Choose at most 256 championship teams.';end if;
 if exists(select 1 from jsonb_array_elements(p_teams)t cross join lateral jsonb_array_elements(coalesce(t.value->'players','[]'))p group by nullif(p.value->>'member_id','')::uuid having count(*)>1) then raise exception 'A player cannot belong to two competing teams in this championship.';end if;
 for item in select value from jsonb_array_elements(p_teams) loop
  position:=position+1;r:=null;
  if nullif(item->>'roster_id','') is not null then
   select * into r from public.teams where id=(item->>'roster_id')::uuid and (owner_id=auth.uid() or lower(auth.jwt()->>'email')=any(owner_emails));
   if not found then raise exception 'Select one of your existing rosters or invite its captain.' using errcode='42501';end if;
  end if;
  if nullif(trim(item->>'name'),'') is null then raise exception 'Give each championship team a name.';end if;
  if coalesce(item->>'color','#dc3626') !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Choose a valid team color.';end if;
  if nullif(item->>'id','') is not null then
   tid:=(item->>'id')::uuid;
   if not exists(select 1 from public.championship_teams where id=tid and championship_id=p_id) then raise exception 'Team not found.';end if;
  else tid:=gen_random_uuid();end if;
  if nullif(item->>'logo_path','') is not null and (item->>'logo_path') is distinct from r.logo_path and split_part(item->>'logo_path','/',1)<>auth.uid()::text then raise exception 'Choose your own uploaded team logo.' using errcode='42501';end if;
  captain:=nullif(item->>'captain_id','')::uuid;
  if nullif(trim(item->>'captain_email'),'') is not null then
   select id into captain from auth.users where lower(email)=lower(trim(item->>'captain_email')) and email_confirmed_at is not null;
   if captain is null then raise exception 'Invite this captain to create and verify an account first.';end if;
  end if;
  if captain is not null and not exists(select 1 from auth.users where id=captain) then raise exception 'Captain account not found.';end if;
  insert into public.championship_teams(id,championship_id,roster_id,name,color,logo_path,confirmed,seed,captain_id)
  values(tid,p_id,r.id,trim(item->>'name'),coalesce(item->>'color','#dc3626'),coalesce(nullif(item->>'logo_path',''),r.logo_path),coalesce((item->>'confirmed')::boolean,true),position,captain)
  on conflict(id) do update set roster_id=excluded.roster_id,name=excluded.name,color=excluded.color,logo_path=excluded.logo_path,confirmed=excluded.confirmed,seed=excluded.seed,captain_id=excluded.captain_id;
  update public.championship_members set role='player',can_score=false where championship_id=p_id and role='captain' and team_id=tid and user_id is distinct from captain;
  if captain is not null and captain<>c.organizer_id then
   if exists(select 1 from public.championship_members where championship_id=p_id and user_id=captain and team_id is not null and team_id<>tid) then raise exception 'A captain can manage only one competing team.';end if;
   insert into public.championship_members(championship_id,user_id,role,team_id,can_score) values(p_id,captain,'captain',tid,false) on conflict(championship_id,user_id) do update set role='captain',team_id=tid,status='active';
  end if;
  perform public.championship_set_players(p_id,tid,coalesce(item->'players','[]'),null);
  keep:=array_append(keep,tid);
 end loop;
 delete from public.championship_matches where championship_id=p_id;
 delete from public.championship_teams where championship_id=p_id and not(id=any(keep));
end;$$;

create or replace function public.championship_state(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c public.championships;org boolean;member boolean;teams jsonb;matches jsonb;players jsonb;events jsonb;standings jsonb;stats jsonb;rivalry jsonb;begin
 if not public.championship_can_view(p_id) then raise exception 'This championship is private or unavailable.' using errcode='42501';end if;
 select * into strict c from public.championships where id=p_id;org:=c.organizer_id=auth.uid();
 member:=exists(select 1 from public.championship_members where championship_id=p_id and user_id=auth.uid() and status='active');
 select coalesce(jsonb_agg(to_jsonb(t) order by t.seed,t.id),'[]') into teams from public.championship_teams t where championship_id=p_id;
 select coalesce(jsonb_agg(to_jsonb(m) order by m.sequence,m.id),'[]') into matches from public.championship_matches m where championship_id=p_id;
 select coalesce(jsonb_agg(to_jsonb(p) order by p.name,p.id),'[]') into players from public.championship_players p where championship_id=p_id;
 select coalesce(jsonb_agg(to_jsonb(e) order by e.elapsed_seconds,e.created_at,e.id),'[]') into events from public.championship_events e where championship_id=p_id and deleted_at is null;
 standings:=public.championship_official_standings(p_id,null);stats:=public.championship_statistics(p_id);
 rivalry:=public.championship_rivalry(p_id);
 if c.format='groups' then select coalesce(jsonb_agg(row_data),'[]') into standings from (select jsonb_array_elements(public.championship_official_standings(p_id,g.group_key))||jsonb_build_object('group_key',g.group_key) row_data from (select distinct group_key from public.championship_teams where championship_id=p_id and group_key is not null) g) rows;end if;
 return jsonb_build_object('championship',to_jsonb(c),'teams',teams,'players',players,'matches',matches,'events',events,'standings',standings,'group_standings',(select coalesce(jsonb_object_agg(g.group_key,public.championship_official_standings(p_id,g.group_key)),'{}') from (select distinct group_key from public.championship_teams where championship_id=p_id and group_key is not null)g),'statistics',stats,'rivalry',rivalry,'server_now',now(),
 'permissions',jsonb_build_object('organizer',coalesce(org,false),'member',member,'captain',exists(select 1 from public.championship_members where championship_id=p_id and user_id=auth.uid() and role='captain' and status='active'),'scorekeeper',coalesce(org,false) or exists(select 1 from public.championship_members where championship_id=p_id and user_id=auth.uid() and can_score and role in ('captain','scorekeeper') and status='active'),'score_match_ids',(select coalesce(jsonb_agg(m.id),'[]') from public.championship_matches m where m.championship_id=p_id and public.championship_can_score(p_id,m.id))),
 'awards',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from public.championship_awards a where championship_id=p_id),
 'activity',case when org or member then (select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc),'[]') from (select * from public.championship_activity where championship_id=p_id order by created_at desc limit 200)a) else '[]'::jsonb end,
 'invitations',case when org then (select coalesce(jsonb_agg(to_jsonb(i)),'[]') from public.championship_invitations i where championship_id=p_id) else '[]'::jsonb end,
 'members',case when org then (select coalesce(jsonb_agg(to_jsonb(u)),'[]') from public.championship_members u where championship_id=p_id) else '[]'::jsonb end);
end;$$;
create or replace function public.championship_list() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(c)||jsonb_build_object('team_count',(select count(*) from public.championship_teams t where t.championship_id=c.id),
 'next_match',(select to_jsonb(m) from public.championship_matches m where m.championship_id=c.id and m.status in ('scheduled','first_half','second_half','extra_time','halftime','paused','penalties') order by case when m.status<>'scheduled' then 0 else 1 end,m.kickoff_at nulls last,m.sequence limit 1),
 'user_role',case when c.organizer_id=auth.uid() then 'organizer' else (select role from public.championship_members where championship_id=c.id and user_id=auth.uid() and status='active') end,
 'leader',coalesce((select jsonb_build_object('team_id',t.id,'name',t.name) from public.championship_teams t where t.id=c.winner_team_id),public.championship_official_standings(c.id,null)->0)) order by c.created_at desc),'[]')
 from public.championships c where public.championship_can_view(c.id);
$$;
create or replace function public.championship_create(p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();rid uuid:=coalesce(nullif(p_payload->>'request_id','')::uuid,gen_random_uuid());previous public.championship_requests;cid uuid;fingerprint text:=md5(p_payload::text);begin
 if actor is null then raise exception 'Sign in to create a championship.' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text||rid::text,0));
 select * into previous from public.championship_requests where actor_id=actor and request_id=rid;
 if found then if previous.action<>'create' or previous.payload_hash<>fingerprint then raise exception 'This request ID was already used for another operation.';end if;return public.championship_state(previous.championship_id);end if;
 p_payload:=p_payload||jsonb_build_object('name',coalesce(nullif(trim(p_payload->>'name'),''),nullif(left((select string_agg(trim(t.value->>'name'),' vs ' order by t.ordinality) from jsonb_array_elements(coalesce(p_payload->'teams','[]')) with ordinality t(value,ordinality) where t.ordinality<=2),140),'')||' Championship','Championship '||to_char(now(),'YYYY-MM-DD')));
 if nullif(p_payload->>'logo_path','') is not null and split_part(p_payload->>'logo_path','/',1)<>actor::text then raise exception 'Choose your own uploaded championship logo.' using errcode='42501';end if;
 insert into public.championships(organizer_id,name,description,logo_path,privacy,format,start_at,end_at,timezone,location,entry_fee,prize,rules,settings)
 values(actor,trim(p_payload->>'name'),coalesce(p_payload->>'description',''),nullif(p_payload->>'logo_path',''),coalesce(p_payload->>'privacy','private'),coalesce(p_payload->>'format','league'),nullif(p_payload->>'start_at','')::timestamptz,nullif(p_payload->>'end_at','')::timestamptz,coalesce(p_payload->>'timezone','UTC'),coalesce(p_payload->>'location',''),coalesce(nullif(p_payload->>'entry_fee','')::numeric,0),coalesce(p_payload->>'prize',''),
 '{}'::jsonb, '{}'::jsonb) returning id into cid;
 -- Defaults are merged explicitly so partial wizard settings remain complete.
 update public.championships set rules='{"duration_minutes":40,"halves":2,"halftime_minutes":5,"draws_allowed":true,"extra_time":false,"penalties":true,"substitutions":true,"cards":true,"goals":true,"assists":true,"clean_sheets":true,"points":{"win":3,"draw":1,"loss":0},"tiebreakers":["points","goal_difference","goals_for","head_to_head"],"forfeit_score":3}'::jsonb||coalesce(p_payload->'rules','{}'),
 settings='{"meetings":1,"best_of":3,"games":5,"group_count":2,"qualifiers":2,"third_place":false,"away_goals":false,"team_size":5,"roster_locked":true}'::jsonb||coalesce(p_payload->'settings','{}') where id=cid;
 insert into public.championship_members(championship_id,user_id,role,can_score) values(cid,actor,'organizer',true);
 perform public.championship_validate_config(cid);perform public.championship_set_teams(cid,coalesce(p_payload->'teams','[]'));
 insert into public.championship_activity(championship_id,actor_id,action) values(cid,actor,'created');
 insert into public.championship_requests(actor_id,request_id,championship_id,action,payload_hash) values(actor,rid,cid,'create',fingerprint);
 return public.championship_state(cid);
end;$$;

create or replace function public.championship_recalculate_score(p_match uuid) returns void language plpgsql security definer set search_path='' as $$
declare m public.championship_matches;h int;a int;begin
 select * into strict m from public.championship_matches where id=p_match;
 if m.status='forfeit' then return;end if;
 select coalesce(sum(case when e.team_id=m.home_team_id and (e.kind in ('goal','own_goal') or (e.kind='penalty_scored' and not coalesce((e.data->>'shootout')::boolean,false))) then 1 else 0 end)+sum(case when e.kind='score_correction' then coalesce((e.data->>'home_delta')::int,0) else 0 end),0),
 coalesce(sum(case when e.team_id=m.away_team_id and (e.kind in ('goal','own_goal') or (e.kind='penalty_scored' and not coalesce((e.data->>'shootout')::boolean,false))) then 1 else 0 end)+sum(case when e.kind='score_correction' then coalesce((e.data->>'away_delta')::int,0) else 0 end),0)
 into h,a from public.championship_events e where e.match_id=p_match and e.deleted_at is null;
 if h<0 or a<0 then raise exception 'A correction would make the score negative. Correct the related score adjustment first.';end if;
 update public.championship_matches set home_score=h,away_score=a,updated_at=now(),version=version+1 where id=p_match;
end;$$;

create or replace function public.championship_command(p_id uuid,p_action text,p_payload jsonb,p_request_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();c public.championships;after_c public.championships;m public.championship_matches;e public.championship_events;prev public.championship_requests;
 tid uuid;uid uuid;eventid uuid;requesthash text:=md5(p_payload::text);role_name text;next_status text;old_status text;isorg boolean;expected bigint;scorer uuid;assistant uuid;related uuid;eventteam uuid;eventkind text;eventdata jsonb;seconds int;rec record;before_winner uuid;lineup jsonb;
begin
 if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Use an object command payload.';end if;
 if actor is null then raise exception 'Sign in before changing a championship.' using errcode='42501';end if;
 if p_request_id is null then raise exception 'A request ID is required for safe retries.';end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text||p_request_id::text,0));
 select * into prev from public.championship_requests where actor_id=actor and request_id=p_request_id;
 if found then
  if prev.action<>p_action or prev.championship_id<>p_id or prev.payload_hash<>requesthash then raise exception 'This request ID was already used with different data.';end if;
  return public.championship_state(p_id);
 end if;
 select * into c from public.championships where id=p_id for update;
 if not found and p_action='delete_championship' and coalesce((p_payload->>'confirm')::boolean,false) then return jsonb_build_object('deleted',true);end if;
 if not found or not public.championship_can_view(p_id) then raise exception 'Championship unavailable.' using errcode='42501';end if;
 isorg:=c.organizer_id=actor;
 if p_action='delete_championship' then
  if not isorg then raise exception 'Only the organizer can delete this championship.' using errcode='42501';end if;
  if not coalesce((p_payload->>'confirm')::boolean,false) then raise exception 'Confirm permanent championship deletion.';end if;
  delete from public.championships where id=p_id;
  return jsonb_build_object('deleted',true);
 end if;
 if p_action not in ('start_match','pause_match','resume_match','halftime','second_half','extra_time','penalties','record_event','edit_event','delete_event','end_match','confirm_team','set_roster','leave') and not isorg then raise exception 'Only the organizer can do that.' using errcode='42501';end if;
 if c.status='canceled' and p_action not in ('transfer_organizer','invite','grant_role') then raise exception 'This championship was canceled.';end if;
 if nullif(p_payload->>'match_id','') is not null then
  select * into m from public.championship_matches where id=(p_payload->>'match_id')::uuid and championship_id=p_id for update;
  if not found then raise exception 'Match not found.';end if;
 end if;
 if p_action in ('edit_event','delete_event') then
  select * into e from public.championship_events where id=(p_payload->>'event_id')::uuid and championship_id=p_id and deleted_at is null for update;
  if not found then raise exception 'Event not found.';end if;
  select * into strict m from public.championship_matches where id=e.match_id for update;
  if nullif(p_payload->>'expected_version','') is null or (p_payload->>'expected_version')::bigint<>e.version then raise exception 'This event changed. Reload it before correcting.' using errcode='40001';end if;
 end if;
 if p_action in ('correct_result','correct_clock','end_match','schedule_match','postpone_match','cancel_match','forfeit') then
  if m.id is null then raise exception 'Choose a match.';end if;
  if nullif(p_payload->>'expected_version','') is null or (p_payload->>'expected_version')::bigint<>m.version then raise exception 'This match changed. Reload it before modifying the result or schedule.' using errcode='40001';end if;
 end if;
 if p_action in ('start_match','pause_match','resume_match','halftime','second_half','extra_time','penalties','record_event','edit_event','delete_event','end_match') and (m.id is null or not public.championship_can_score(p_id,m.id)) then raise exception 'You are not authorized to keep score for this match.' using errcode='42501';end if;

 if p_action='update_settings' then
  if c.status<>'draft' and (p_payload ? 'format' or p_payload ? 'rules' or p_payload ? 'settings') then raise exception 'Format and competition rules are locked after publishing.';end if;
  if p_payload ? 'logo_path' and nullif(p_payload->>'logo_path','') is not null and p_payload->>'logo_path' is distinct from c.logo_path and split_part(p_payload->>'logo_path','/',1)<>actor::text then raise exception 'Choose your own championship logo.';end if;
  update public.championships set name=coalesce(nullif(trim(p_payload->>'name'),''),name),description=coalesce(p_payload->>'description',description),logo_path=case when p_payload ? 'logo_path' then nullif(p_payload->>'logo_path','') else logo_path end,
   privacy=coalesce(p_payload->>'privacy',privacy),format=coalesce(p_payload->>'format',format),start_at=case when p_payload ? 'start_at' then nullif(p_payload->>'start_at','')::timestamptz else start_at end,end_at=case when p_payload ? 'end_at' then nullif(p_payload->>'end_at','')::timestamptz else end_at end,
   timezone=coalesce(p_payload->>'timezone',timezone),location=coalesce(p_payload->>'location',location),entry_fee=coalesce(nullif(p_payload->>'entry_fee','')::numeric,entry_fee),prize=coalesce(p_payload->>'prize',prize),rules=rules||coalesce(p_payload->'rules','{}'),settings=settings||coalesce(p_payload->'settings','{}') where id=p_id;
  perform public.championship_validate_config(p_id);
 elsif p_action='set_teams' then
  perform public.championship_set_teams(p_id,p_payload->'teams');
 elsif p_action in ('publish','generate_schedule') then
  if c.status='completed' then raise exception 'A completed championship cannot be republished.';end if;
  if exists(select 1 from public.championship_teams where championship_id=p_id and not confirmed and not withdrawn) then raise exception 'Confirm all participating teams before publishing.';end if;
  perform public.championship_validate_config(p_id);
  perform public.championship_generate_fixtures(p_id,coalesce(p_payload->'schedule',p_payload));
  update public.championships set settings=jsonb_set(settings,'{schedule}',coalesce(p_payload->'schedule',p_payload)) where id=p_id;
  if p_action='publish' then
   update public.championships set status=case when start_at is not null and start_at>now() then 'upcoming' else 'active' end where id=p_id;
   perform public.championship_notify(p_id,'championship_invitation','Championship published',c.name,jsonb_build_object('championship_id',p_id));
  end if;
 elsif p_action='add_fixture' then
  if c.format<>'custom' then raise exception 'Manual fixtures are available for custom championships.';end if;
  if not exists(select 1 from public.championship_teams where id=(p_payload->>'home_team_id')::uuid and championship_id=p_id and not withdrawn) or not exists(select 1 from public.championship_teams where id=(p_payload->>'away_team_id')::uuid and championship_id=p_id and not withdrawn) then raise exception 'Choose two participating teams.';end if;
  perform public.championship_check_schedule(p_id,null,(p_payload->>'home_team_id')::uuid,(p_payload->>'away_team_id')::uuid,nullif(p_payload->>'kickoff_at','')::timestamptz,coalesce(p_payload->>'field',''));
  insert into public.championship_matches(championship_id,plan_key,stage,round,sequence,home_team_id,away_team_id,kickoff_at,field)
  values(p_id,'custom-'||p_request_id,'custom',coalesce((p_payload->>'round')::int,1),(select coalesce(max(sequence),0)+1 from public.championship_matches where championship_id=p_id),(p_payload->>'home_team_id')::uuid,(p_payload->>'away_team_id')::uuid,nullif(p_payload->>'kickoff_at','')::timestamptz,coalesce(p_payload->>'field',''));
 elsif p_action in ('schedule_match','postpone_match','cancel_match') then
  if m.status not in ('scheduled','postponed','canceled') then raise exception 'Only an unplayed match can be rescheduled or canceled.';end if;
  if p_action='schedule_match' then perform public.championship_check_schedule(p_id,m.id,m.home_team_id,m.away_team_id,case when p_payload ? 'kickoff_at' then nullif(p_payload->>'kickoff_at','')::timestamptz else m.kickoff_at end,coalesce(p_payload->>'field',m.field));end if;
  update public.championship_matches set status=case p_action when 'postpone_match' then 'postponed' when 'cancel_match' then 'canceled' else 'scheduled' end,
   kickoff_at=case when p_payload ? 'kickoff_at' then nullif(p_payload->>'kickoff_at','')::timestamptz else kickoff_at end,field=coalesce(p_payload->>'field',field),version=version+1,updated_at=now() where id=m.id;
  perform public.championship_notify(p_id,'match_rescheduled','Match schedule updated',c.name,jsonb_build_object('match_id',m.id));
 elsif p_action='confirm_team' then
  tid:=(p_payload->>'team_id')::uuid;
  if not isorg and not exists(select 1 from public.championship_members where championship_id=p_id and user_id=actor and role='captain' and team_id=tid and status='active') then raise exception 'Only this captain or the organizer can confirm participation.' using errcode='42501';end if;
  update public.championship_teams set confirmed=true where id=tid and championship_id=p_id;
  if not found then raise exception 'Team not found.';end if;
  perform public.championship_notify(p_id,'team_participation_confirmed','Team participation confirmed',c.name,jsonb_build_object('team_id',tid));
 elsif p_action='set_roster' then
  tid:=(p_payload->>'team_id')::uuid;
  if not isorg and not exists(select 1 from public.championship_members where championship_id=p_id and user_id=actor and role='captain' and team_id=tid and status='active') then raise exception 'You cannot manage this championship roster.' using errcode='42501';end if;
  perform public.championship_set_players(p_id,tid,p_payload->'players',p_payload->>'unlock_reason');
 elsif p_action='invite' then
  role_name:=coalesce(p_payload->>'role','player');
  if nullif(p_payload->>'team_id','') is not null and not exists(select 1 from public.championship_teams where id=(p_payload->>'team_id')::uuid and championship_id=p_id) then raise exception 'Team not found.';end if;
  if nullif(p_payload->>'expires_at','')::timestamptz<=now() then raise exception 'Choose a future invitation expiry.';end if;
  if nullif(p_payload->>'email','') is not null and p_payload->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Enter a valid invitation email.';end if;
  insert into public.championship_invitations(championship_id,role,team_id,email,use_limit,expires_at,created_by) values(p_id,role_name,nullif(p_payload->>'team_id','')::uuid,lower(nullif(p_payload->>'email','')),coalesce((p_payload->>'use_limit')::int,1),coalesce(nullif(p_payload->>'expires_at','')::timestamptz,now()+interval '30 days'),actor);
  if nullif(p_payload->>'email','') is not null then
   select id into uid from auth.users where lower(email)=lower(p_payload->>'email');
   if uid is not null then insert into public.championship_notifications(user_id,championship_id,kind,title,body) values(uid,p_id,'championship_invitation','Championship invitation',c.name);end if;
  end if;
 elsif p_action='grant_role' then
  uid:=nullif(p_payload->>'user_id','')::uuid;
  if uid is null then select id into uid from auth.users where lower(email)=lower(p_payload->>'email');end if;
  if uid is null then raise exception 'Invite this person to create an account first.';end if;
  role_name:=coalesce(p_payload->>'role','player');tid:=nullif(p_payload->>'team_id','')::uuid;
  if role_name not in ('captain','player','scorekeeper','spectator') then raise exception 'Use Transfer ownership to change the organizer.';end if;
  if tid is not null and not exists(select 1 from public.championship_teams where id=tid and championship_id=p_id) then raise exception 'Team not found.';end if;
  if uid=c.organizer_id then raise exception 'Transfer ownership before changing the organizer role.';end if;
  insert into public.championship_members(championship_id,user_id,role,team_id,can_score) values(p_id,uid,role_name,tid,role_name in ('captain','scorekeeper') and coalesce((p_payload->>'can_score')::boolean,false))
  on conflict(championship_id,user_id) do update set role=excluded.role,team_id=excluded.team_id,can_score=excluded.can_score,status='active';
  update public.championship_teams set captain_id=case when id=tid and role_name='captain' then uid else null end where championship_id=p_id and (captain_id=uid or (id=tid and role_name='captain'));
 elsif p_action in ('start_match','pause_match','resume_match','halftime','second_half','extra_time','penalties') then
  old_status:=m.status;
  if p_action='start_match' then
   if c.status not in ('active','upcoming') or m.status<>'scheduled' or m.home_team_id is null or m.away_team_id is null then raise exception 'This match is not ready to start.';end if;
   if c.format in ('best_of','two_leg') and exists(select 1 from public.championship_matches prior where prior.championship_id=p_id and prior.sequence<m.sequence and prior.status not in ('completed','forfeit')) then raise exception 'Complete the earlier series game before starting this one.';end if;
   if exists(select 1 from public.championship_matches other where other.championship_id=p_id and other.id<>m.id and other.status in ('first_half','second_half','extra_time','halftime','paused','penalties') and (other.home_team_id in (m.home_team_id,m.away_team_id) or other.away_team_id in (m.home_team_id,m.away_team_id))) then raise exception 'A participating team already has a live match. Finish that match first.';end if;
   next_status:='first_half';eventkind:='match_started';
  elsif p_action='pause_match' then
   if m.status not in ('first_half','second_half','extra_time') then raise exception 'Only a running clock can be paused.';end if;
   next_status:='paused';eventkind:='match_paused';
  elsif p_action='resume_match' then
   if m.status<>'paused' then raise exception 'This match is not paused.';end if;
   next_status:=coalesce(m.clock_resume_status,'first_half');eventkind:='match_resumed';
  elsif p_action='halftime' then
   if m.status<>'first_half' then raise exception 'Halftime requires the first half.';end if;
   next_status:='halftime';eventkind:='halftime';
  elsif p_action='second_half' then
   if m.status<>'halftime' then raise exception 'Start the second half after halftime.';end if;
   next_status:='second_half';eventkind:='match_resumed';
  elsif p_action='extra_time' then
   if m.status not in ('second_half','halftime','paused') or not coalesce((c.rules->>'extra_time')::boolean,false) then raise exception 'Extra time is unavailable in this state or rules.';end if;
   next_status:='extra_time';eventkind:='match_resumed';
  else
   if m.status not in ('second_half','extra_time','paused','halftime') or not coalesce((c.rules->>'penalties')::boolean,true) then raise exception 'Penalties are unavailable in this state or rules.';end if;
   next_status:='penalties';eventkind:='match_paused';
  end if;
  seconds:=public.championship_elapsed(m);
  if p_action='second_half' then seconds:=greatest(seconds,coalesce((c.rules->>'duration_minutes')::int,40)*60/coalesce((c.rules->>'halves')::int,2));end if;
  update public.championship_matches set status=next_status,clock_elapsed_seconds=seconds,clock_started_at=case when next_status in ('first_half','second_half','extra_time') then now() else null end,clock_resume_status=case when next_status='paused' then old_status else clock_resume_status end,version=version+1,updated_at=now() where id=m.id;
  if p_action='start_match' then
   lineup:=p_payload->'lineup_player_ids';
   if lineup is null then select coalesce(jsonb_agg(id),'[]') into lineup from public.championship_players where championship_id=p_id and team_id in (m.home_team_id,m.away_team_id) and active and not is_substitute;end if;
   if jsonb_typeof(lineup)<>'array' or exists(select 1 from jsonb_array_elements_text(lineup) v where not exists(select 1 from public.championship_players where id=v.value::uuid and championship_id=p_id and team_id in (m.home_team_id,m.away_team_id) and active)) then raise exception 'Choose valid lineup players for these teams.';end if;
   eventdata:=jsonb_build_object('lineup_player_ids',lineup);
   update public.championships set status='active' where id=p_id;
   perform public.championship_notify(p_id,'match_started','Match is live',c.name,jsonb_build_object('match_id',m.id));
  else eventdata:=jsonb_build_object('status',next_status);end if;
  insert into public.championship_events(championship_id,match_id,request_id,kind,elapsed_seconds,data,actor_id) values(p_id,m.id,p_request_id,eventkind,seconds,eventdata,actor);
 elsif p_action='correct_clock' then
  seconds:=(p_payload->>'seconds')::int;
  if seconds is null or seconds not between 0 and 86400 then raise exception 'Use a clock value between zero and 24 hours.';end if;
  if m.status in ('completed','forfeit','not_needed','canceled') then raise exception 'This clock is final.';end if;
  update public.championship_matches set clock_elapsed_seconds=seconds,clock_started_at=case when clock_started_at is not null then now() else null end,version=version+1,updated_at=now() where id=m.id;
 elsif p_action in ('record_event','edit_event','delete_event','correct_result') then
  if m.id is null then raise exception 'Choose a match.';end if;
  if m.status in ('scheduled','postponed','canceled','not_needed') then raise exception 'Events can only be entered for a started match.';end if;
  if p_action in ('edit_event','delete_event') and m.status in ('completed','forfeit') and not isorg then raise exception 'Only the organizer can correct an official result.' using errcode='42501';end if;
  if p_action='record_event' and m.status in ('completed','forfeit') then raise exception 'Use an organizer correction for an official result.';end if;
  if p_action='delete_event' then
   if e.kind in ('match_started','match_completed','match_paused','match_resumed','halftime') then raise exception 'Use clock controls to correct match state.';end if;
   update public.championship_events set deleted_at=now(),version=version+1,updated_at=now() where id=e.id;
  elsif p_action='correct_result' then
   if not(p_payload ? 'home_score' and p_payload ? 'away_score') or (p_payload->>'home_score')::int is null or (p_payload->>'away_score')::int is null or (p_payload->>'home_score')::int<0 or (p_payload->>'away_score')::int<0 or nullif(trim(p_payload->>'reason'),'') is null then raise exception 'Enter nonnegative scores and a correction reason.';end if;
   insert into public.championship_events(championship_id,match_id,request_id,kind,elapsed_seconds,data,actor_id)
   values(p_id,m.id,p_request_id,'score_correction',public.championship_elapsed(m),jsonb_build_object('home_delta',(p_payload->>'home_score')::int-m.home_score,'away_delta',(p_payload->>'away_score')::int-m.away_score,'reason',p_payload->>'reason'),actor);
  else
   eventkind:=coalesce(p_payload->>'kind',e.kind);eventteam:=coalesce(nullif(p_payload->>'team_id','')::uuid,e.team_id);
   scorer:=case when p_payload ? 'player_id' then nullif(p_payload->>'player_id','')::uuid else e.player_id end;
   assistant:=case when p_payload ? 'assist_player_id' then nullif(p_payload->>'assist_player_id','')::uuid else e.assist_player_id end;
   related:=case when p_payload ? 'related_player_id' then nullif(p_payload->>'related_player_id','')::uuid else e.related_player_id end;
   if eventkind not in ('goal','own_goal','assist','yellow_card','red_card','substitution','penalty_awarded','penalty_scored','penalty_missed') then raise exception 'Use a supported match event.';end if;
   if eventteam is null or eventteam not in (m.home_team_id,m.away_team_id) then raise exception 'Choose one of the playing teams.';end if;
   if scorer is not null and not exists(select 1 from public.championship_players where id=scorer and championship_id=p_id and active and case when eventkind='own_goal' then team_id in (m.home_team_id,m.away_team_id) and team_id<>eventteam else team_id=eventteam end) then raise exception 'This scorer or event player is not on the selected team.';end if;
   if assistant is not null and (assistant=scorer or eventkind not in ('goal','penalty_scored') or not exists(select 1 from public.championship_players where id=assistant and championship_id=p_id and team_id=eventteam and active)) then raise exception 'Choose a different assist provider on the scoring team.';end if;
   if related is not null and not exists(select 1 from public.championship_players where id=related and championship_id=p_id and team_id=eventteam and active) then raise exception 'Choose a valid substitute from this team.';end if;
   if eventkind in ('yellow_card','red_card') and not coalesce((c.rules->>'cards')::boolean,true) then raise exception 'Cards are disabled by the rules.';end if;
   if eventkind='substitution' and not coalesce((c.rules->>'substitutions')::boolean,true) then raise exception 'Substitutions are disabled by the rules.';end if;
   eventdata:=case when p_action='edit_event' then e.data else '{}'::jsonb end||coalesce(p_payload->'data','{}');
   if eventkind in ('penalty_scored','penalty_missed') and m.status='penalties' then eventdata:=eventdata||'{"shootout":true}';end if;
   if p_action='edit_event' then
    if e.kind in ('match_started','match_completed','match_paused','match_resumed','halftime','score_correction') then raise exception 'Use dedicated match controls for this event.';end if;
    update public.championship_events set kind=eventkind,team_id=eventteam,player_id=scorer,assist_player_id=assistant,related_player_id=related,data=eventdata,version=version+1,updated_at=now() where id=e.id;
   else
    insert into public.championship_events(championship_id,match_id,request_id,kind,team_id,player_id,assist_player_id,related_player_id,elapsed_seconds,data,actor_id)
    values(p_id,m.id,p_request_id,eventkind,eventteam,scorer,assistant,related,public.championship_elapsed(m),eventdata,actor);
   end if;
  end if;
  perform public.championship_recalculate_score(m.id);
  if m.status in ('completed','forfeit') then perform public.championship_validate_finish(m.id,p_payload);perform public.championship_refresh_competition(p_id);end if;
 elsif p_action='end_match' then
  if not coalesce((p_payload->>'confirm')::boolean,false) then raise exception 'Confirm the final result before ending the match.';end if;
  if m.status not in ('first_half','halftime','second_half','extra_time','penalties','paused') then raise exception 'Only a started match can be completed.';end if;
  perform public.championship_recalculate_score(m.id);
  perform public.championship_validate_finish(m.id,p_payload);
  update public.championship_matches set status='completed',completed_at=now(),clock_elapsed_seconds=public.championship_elapsed(m),clock_started_at=null,version=version+1,updated_at=now() where id=m.id;
  insert into public.championship_events(championship_id,match_id,request_id,kind,elapsed_seconds,actor_id) values(p_id,m.id,p_request_id,'match_completed',public.championship_elapsed(m),actor);
  perform public.championship_refresh_competition(p_id);
  if m.stage='knockout' then perform public.championship_notify(p_id,'knockout_advancement','Knockout round updated',c.name,jsonb_build_object('match_id',m.id));end if;
  perform public.championship_notify(p_id,'final_result_available','Final result saved',c.name,jsonb_build_object('match_id',m.id));
 elsif p_action='forfeit' then
  if m.status in ('completed','forfeit','not_needed','canceled') then raise exception 'This match already has an official result or is not needed.';end if;
  tid:=(p_payload->>'forfeit_team_id')::uuid;
  if tid is null or m.home_team_id is null or m.away_team_id is null or tid not in (m.home_team_id,m.away_team_id) then raise exception 'Choose the forfeiting team.';end if;
  update public.championship_matches set status='forfeit',forfeit_team_id=tid,home_score=case when tid=m.home_team_id then 0 else coalesce((c.rules->>'forfeit_score')::int,3) end,away_score=case when tid=m.away_team_id then 0 else coalesce((c.rules->>'forfeit_score')::int,3) end,completed_at=now(),clock_started_at=null,version=version+1 where id=m.id;
  perform public.championship_validate_finish(m.id,p_payload);perform public.championship_refresh_competition(p_id);
  perform public.championship_notify(p_id,'final_result_available','Forfeit result saved',c.name,jsonb_build_object('match_id',m.id));
 elsif p_action='withdraw_team' then
  tid:=(p_payload->>'team_id')::uuid;
  update public.championship_teams set withdrawn=true where id=tid and championship_id=p_id;
  if not found then raise exception 'Team not found.';end if;
  for rec in select * from public.championship_matches where championship_id=p_id and tid in (home_team_id,away_team_id) and status in ('scheduled','postponed') order by round,sequence loop
   if rec.home_team_id is not null and rec.away_team_id is not null then
    update public.championship_matches set status='forfeit',forfeit_team_id=tid,home_score=case when tid=home_team_id then 0 else coalesce((c.rules->>'forfeit_score')::int,3) end,away_score=case when tid=away_team_id then 0 else coalesce((c.rules->>'forfeit_score')::int,3) end,completed_at=now(),version=version+1 where id=rec.id;
    perform public.championship_validate_finish(rec.id,'{}');
   end if;
  end loop;
  perform public.championship_refresh_competition(p_id);
 elsif p_action='set_tie_break' then
  update public.championship_teams set tie_break_rank=(p_payload->>'rank')::int where id=(p_payload->>'team_id')::uuid and championship_id=p_id;
  if not found then raise exception 'Team not found.';end if;
  perform public.championship_refresh_competition(p_id);
 elsif p_action='award' then
  tid:=nullif(p_payload->>'team_id','')::uuid;scorer:=nullif(p_payload->>'player_id','')::uuid;
  if tid is not null and not exists(select 1 from public.championship_teams where id=tid and championship_id=p_id) then raise exception 'Team not found.';end if;
  if scorer is not null and not exists(select 1 from public.championship_players where id=scorer and championship_id=p_id) then raise exception 'Player not found.';end if;
  insert into public.championship_awards(championship_id,kind,label,team_id,player_id) values(p_id,coalesce(p_payload->>'kind','mvp'),coalesce(p_payload->>'label','MVP'),tid,scorer) on conflict do nothing;
 elsif p_action='transfer_organizer' then
  uid:=(p_payload->>'user_id')::uuid;
  if not exists(select 1 from public.championship_members where championship_id=p_id and user_id=uid and status='active') then raise exception 'Transfer ownership to an active member.';end if;
  update public.championship_members set role='player',can_score=false where championship_id=p_id and user_id=actor;
  update public.championship_members set role='organizer',can_score=true where championship_id=p_id and user_id=uid;
  update public.championships set organizer_id=uid where id=p_id;
 elsif p_action='leave' then
  if isorg then raise exception 'Transfer ownership before leaving the championship.';end if;
  update public.championship_members set status='pending',can_score=false where championship_id=p_id and user_id=actor;
 elsif p_action='cancel_championship' then
  update public.championships set status='canceled' where id=p_id;
  update public.championship_matches set status='canceled',clock_started_at=null,version=version+1 where championship_id=p_id and status not in ('completed','forfeit','not_needed');
 else raise exception 'Unknown championship action: %',p_action;
 end if;
 update public.championships set version=version+1,updated_at=now() where id=p_id;
 insert into public.championship_activity(championship_id,actor_id,action,details) values(p_id,actor,p_action,p_payload-'email'-'code'-'players'-'teams');
 insert into public.championship_requests(actor_id,request_id,championship_id,action,payload_hash) values(actor,p_request_id,p_id,p_action,requesthash);
 select * into after_c from public.championships where id=p_id;
 if after_c.status='completed' and (c.status<>'completed' or c.winner_team_id is distinct from after_c.winner_team_id) then
  perform public.championship_notify(p_id,'championship_completed','Championship completed',after_c.name,jsonb_build_object('winner_team_id',after_c.winner_team_id));
  perform public.championship_notify(p_id,'champion_announced','Champion announced',after_c.name,jsonb_build_object('winner_team_id',after_c.winner_team_id));
 end if;
 if p_action='leave' and not public.championship_can_view(p_id) then return jsonb_build_object('left',true);end if;
 return public.championship_state(p_id);
end;$$;

revoke all on function public.championship_create(jsonb),public.championship_command(uuid,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.championship_create(jsonb),public.championship_command(uuid,text,jsonb,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
