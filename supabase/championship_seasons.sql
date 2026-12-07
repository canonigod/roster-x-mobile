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
