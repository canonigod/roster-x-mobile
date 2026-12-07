begin;
-- Championship snapshots reference existing rosters and players; base tables remain authoritative.
create table public.championships (
 id uuid primary key default gen_random_uuid(), organizer_id uuid not null references auth.users(id),
 name text not null check(length(trim(name)) between 1 and 160), description text not null default '',logo_path text,
 privacy text not null default 'private' check(privacy in ('public','private')),
 status text not null default 'draft' check(status in ('draft','upcoming','active','completed','canceled')),
 format text not null default 'league' check(format in ('league','knockout','groups','single_final','two_leg','best_of','rivalry','custom')),
 start_at timestamptz,end_at timestamptz,timezone text not null default 'UTC',location text not null default '',entry_fee numeric not null default 0 check(entry_fee>=0),prize text not null default '',
 rules jsonb not null default '{"duration_minutes":40,"halves":2,"halftime_minutes":5,"draws_allowed":true,"extra_time":false,"penalties":true,"substitutions":true,"cards":true,"goals":true,"assists":true,"clean_sheets":true,"points":{"win":3,"draw":1,"loss":0},"tiebreakers":["points","goal_difference","goals_for","head_to_head"],"forfeit_score":3}',
 settings jsonb not null default '{"meetings":1,"best_of":3,"games":5,"group_count":2,"qualifiers":2,"third_place":false,"away_goals":false,"team_size":5,"roster_locked":true}',
 winner_team_id uuid,version bigint not null default 0,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),check(end_at is null or start_at is null or end_at>=start_at)
);
create table public.championship_teams (
 id uuid primary key default gen_random_uuid(),championship_id uuid not null references public.championships(id) on delete cascade,
 roster_id uuid references public.teams(id) on delete set null,name text not null check(length(trim(name)) between 1 and 160),color text not null default '#dc3626',logo_path text,
 captain_id uuid references auth.users(id) on delete set null,confirmed boolean not null default false,withdrawn boolean not null default false,group_key text,seed int not null default 0,tie_break_rank int,unique(id,championship_id)
);
alter table public.championships add constraint championship_winner_fk foreign key(winner_team_id) references public.championship_teams(id) deferrable initially deferred;
create table public.championship_players (
 id uuid primary key default gen_random_uuid(),championship_id uuid not null references public.championships(id) on delete cascade,
 team_id uuid not null,member_id uuid references public.members(id) on delete set null,account_id uuid references auth.users(id) on delete set null,
 name text not null check(length(trim(name))>0),role text not null default 'player',avatar_path text,is_substitute boolean not null default false,active boolean not null default true,
 unique(id,championship_id),unique(championship_id,member_id),foreign key(team_id,championship_id) references public.championship_teams(id,championship_id) on delete cascade
);
create table public.championship_members (
 championship_id uuid not null references public.championships(id) on delete cascade,user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check(role in ('organizer','captain','player','scorekeeper','spectator')),team_id uuid references public.championship_teams(id) on delete set null,
 can_score boolean not null default false,status text not null default 'active' check(status in ('active','pending')),created_at timestamptz not null default now(),primary key(championship_id,user_id)
);
create table public.championship_matches (
 id uuid primary key default gen_random_uuid(),championship_id uuid not null references public.championships(id) on delete cascade,plan_key text not null,
 stage text not null default 'league' check(stage in ('league','group','knockout','head_to_head','custom')),group_key text,round int not null default 1,sequence int not null default 1,
 home_team_id uuid,away_team_id uuid,home_source_key text,away_source_key text,home_source_kind text not null default 'winner' check(home_source_kind in ('winner','loser')),away_source_kind text not null default 'winner' check(away_source_kind in ('winner','loser')),home_qualifier jsonb,away_qualifier jsonb,
 status text not null default 'scheduled' check(status in ('scheduled','first_half','halftime','second_half','extra_time','penalties','paused','completed','postponed','canceled','forfeit','not_needed')),
 kickoff_at timestamptz,field text not null default '',home_score int not null default 0 check(home_score>=0),away_score int not null default 0 check(away_score>=0),home_penalties int check(home_penalties>=0),away_penalties int check(away_penalties>=0),
 winner_team_id uuid references public.championship_teams(id),forfeit_team_id uuid references public.championship_teams(id),clock_elapsed_seconds int not null default 0 check(clock_elapsed_seconds>=0),clock_started_at timestamptz,clock_resume_status text,
 version bigint not null default 0,completed_at timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(id,championship_id),unique(championship_id,plan_key),check(home_team_id is null or away_team_id is null or home_team_id<>away_team_id),
 foreign key(home_team_id,championship_id) references public.championship_teams(id,championship_id),foreign key(away_team_id,championship_id) references public.championship_teams(id,championship_id)
);
create table public.championship_events (
 id uuid primary key default gen_random_uuid(),championship_id uuid not null references public.championships(id) on delete cascade,match_id uuid not null,
 request_id uuid not null unique,kind text not null check(kind in ('goal','own_goal','assist','yellow_card','red_card','substitution','penalty_awarded','penalty_scored','penalty_missed','match_started','halftime','match_resumed','match_paused','match_completed','score_correction')),
 team_id uuid references public.championship_teams(id),player_id uuid references public.championship_players(id),assist_player_id uuid references public.championship_players(id),related_player_id uuid references public.championship_players(id),
 elapsed_seconds int not null default 0 check(elapsed_seconds>=0),data jsonb not null default '{}',deleted_at timestamptz,version bigint not null default 0,actor_id uuid references auth.users(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 foreign key(match_id,championship_id) references public.championship_matches(id,championship_id) on delete cascade
);
create table public.championship_invitations (
 id uuid primary key default gen_random_uuid(),championship_id uuid not null references public.championships(id) on delete cascade,code text not null unique default replace(gen_random_uuid()::text,'-',''),
 role text not null default 'player' check(role in ('captain','player','scorekeeper','spectator')),team_id uuid references public.championship_teams(id),email text,expires_at timestamptz not null default now()+interval '30 days',
 status text not null default 'pending' check(status in ('pending','accepted','revoked')),use_limit int not null default 1 check(use_limit between 1 and 10000),use_count int not null default 0,created_by uuid references auth.users(id),created_at timestamptz not null default now()
);
create table public.championship_awards (
 id uuid primary key default gen_random_uuid(),championship_id uuid not null references public.championships(id) on delete cascade,kind text not null,team_id uuid references public.championship_teams(id),player_id uuid references public.championship_players(id),label text not null default '',created_at timestamptz not null default now()
);
create unique index championship_award_recipient_idx on public.championship_awards(championship_id,kind,team_id,player_id) nulls not distinct;
create table public.championship_activity (
 id uuid primary key default gen_random_uuid(),championship_id uuid not null references public.championships(id) on delete cascade,actor_id uuid references auth.users(id),action text not null,details jsonb not null default '{}',created_at timestamptz not null default now()
);
create table public.championship_notifications (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,championship_id uuid references public.championships(id) on delete cascade,kind text not null,title text not null,body text not null default '',data jsonb not null default '{}',read_at timestamptz,created_at timestamptz not null default now()
);
create table public.championship_preferences (user_id uuid primary key references auth.users(id) on delete cascade,preferences jsonb not null default '{}',updated_at timestamptz not null default now());
create table public.championship_requests (actor_id uuid not null references auth.users(id) on delete cascade,request_id uuid not null,championship_id uuid references public.championships(id) on delete cascade,action text not null,payload_hash text not null,created_at timestamptz not null default now(),primary key(actor_id,request_id));
create index championship_organizer_idx on public.championships(organizer_id);
create index championship_public_idx on public.championships(privacy,status,start_at);
create index championship_member_user_idx on public.championship_members(user_id,championship_id);
create index championship_team_champ_idx on public.championship_teams(championship_id);
create index championship_player_team_idx on public.championship_players(team_id);
create index championship_match_schedule_idx on public.championship_matches(championship_id,kickoff_at,sequence);
create index championship_event_match_idx on public.championship_events(match_id,created_at);
create index championship_invite_champ_idx on public.championship_invitations(championship_id);
create index championship_notification_user_idx on public.championship_notifications(user_id,created_at desc);
create index championship_activity_champ_idx on public.championship_activity(championship_id,created_at desc);

create function public.championship_can_view(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.championships c where c.id=p_id and (c.organizer_id=(select auth.uid()) or (c.privacy='public' and c.status<>'draft') or exists(select 1 from public.championship_members m where m.championship_id=c.id and m.user_id=(select auth.uid()) and m.status='active')));
$$;
create function public.championship_can_organize(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.championships where id=p_id and organizer_id=(select auth.uid()));
$$;
create function public.championship_can_score(p_id uuid,p_match uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.championship_can_organize(p_id) or exists(select 1 from public.championship_members u join public.championship_matches m on m.championship_id=u.championship_id where u.championship_id=p_id and m.id=p_match and u.user_id=(select auth.uid()) and u.status='active' and u.can_score and (u.role='scorekeeper' or (u.role='captain' and u.team_id in (m.home_team_id,m.away_team_id))));
$$;
revoke all on function public.championship_can_view(uuid),public.championship_can_organize(uuid),public.championship_can_score(uuid,uuid) from public,anon,authenticated;
grant execute on function public.championship_can_view(uuid),public.championship_can_organize(uuid) to anon,authenticated;
grant execute on function public.championship_can_score(uuid,uuid) to authenticated;

do $$ declare t text;begin
 foreach t in array array['championships','championship_teams','championship_players','championship_matches','championship_events','championship_members','championship_invitations','championship_awards','championship_activity','championship_notifications','championship_preferences','championship_requests'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon,authenticated',t);
 end loop;
 foreach t in array array['championships','championship_teams','championship_players','championship_matches','championship_events','championship_awards'] loop
  execute format('grant select on public.%I to anon,authenticated',t);
  execute format('create policy "Visible championship" on public.%I for select to anon,authenticated using (public.championship_can_view(%s))',t,case when t='championships' then 'id' else 'championship_id' end);
 end loop;
end $$;
grant select on public.championship_members,public.championship_invitations,public.championship_activity,public.championship_notifications,public.championship_preferences to authenticated;
create policy "Own championship role" on public.championship_members for select to authenticated using(user_id=(select auth.uid()) or public.championship_can_organize(championship_id));
create policy "Organizer invitations" on public.championship_invitations for select to authenticated using(public.championship_can_organize(championship_id) or lower(email)=lower((select auth.jwt())->>'email'));
create policy "Member activity" on public.championship_activity for select to authenticated using(public.championship_can_organize(championship_id) or exists(select 1 from public.championship_members m where m.championship_id=championship_activity.championship_id and m.user_id=(select auth.uid()) and m.status='active'));
create policy "Own notifications" on public.championship_notifications for select to authenticated using(user_id=(select auth.uid()));
create policy "Own preferences" on public.championship_preferences for select to authenticated using(user_id=(select auth.uid()));

-- Internal competition engine. Only the authorized command/state RPCs call these functions.
create or replace function public.championship_official_standings(p_id uuid,p_group text default null)
returns jsonb language sql stable set search_path=public as $$
with cfg as (select rules from championships where id=p_id),
results as (
 select home_team_id team_id,away_team_id opponent,home_score gf,away_score ga from championship_matches
 where championship_id=p_id and status in ('completed','forfeit') and stage in ('league','group','head_to_head','custom') and (p_group is null or group_key=p_group)
 union all
 select away_team_id,home_team_id,away_score,home_score from championship_matches
 where championship_id=p_id and status in ('completed','forfeit') and stage in ('league','group','head_to_head','custom') and (p_group is null or group_key=p_group)
), base as (
 select t.id team_id,t.name,t.tie_break_rank,count(r.team_id)::int played,
 count(*) filter(where r.gf>r.ga)::int won,count(*) filter(where r.gf=r.ga)::int drawn,count(*) filter(where r.gf<r.ga)::int lost,
 coalesce(sum(r.gf),0)::int goals_for,coalesce(sum(r.ga),0)::int goals_against,coalesce(sum(r.gf-r.ga),0)::int goal_difference,
 coalesce(sum(case when r.gf>r.ga then coalesce((c.rules#>>'{points,win}')::int,3) when r.gf=r.ga then coalesce((c.rules#>>'{points,draw}')::int,1) when r.gf<r.ga then coalesce((c.rules#>>'{points,loss}')::int,0) else 0 end),0)::int points
 from championship_teams t cross join cfg c left join results r on r.team_id=t.id where t.championship_id=p_id and (p_group is null or t.group_key=p_group) group by t.id,t.name,t.tie_break_rank
) , keyed as (
 select b.*,array(select case x.value when 'points' then b.points when 'goal_difference' then b.goal_difference when 'goals_for' then b.goals_for when 'wins' then b.won else 0 end::bigint from cfg c cross join lateral jsonb_array_elements_text(coalesce(c.rules->'tiebreakers','["points","goal_difference","goals_for","head_to_head"]'::jsonb)) with ordinality x(value,ord) where x.ord<coalesce((select y.ord from jsonb_array_elements_text(coalesce(c.rules->'tiebreakers','["points","goal_difference","goals_for","head_to_head"]'::jsonb)) with ordinality y(value,ord) where y.value='head_to_head' limit 1),1000) order by x.ord) pre_key from base b
), mini as (
 select b.*,coalesce((select sum(case when r.gf>r.ga then coalesce((c.rules#>>'{points,win}')::int,3) when r.gf=r.ga then coalesce((c.rules#>>'{points,draw}')::int,1) else coalesce((c.rules#>>'{points,loss}')::int,0) end) from results r join keyed o on o.team_id=r.opponent cross join cfg c where r.team_id=b.team_id and o.pre_key=b.pre_key),0) h2h,
 coalesce((select sum(r.gf-r.ga) from results r join keyed o on o.team_id=r.opponent where r.team_id=b.team_id and o.pre_key=b.pre_key),0) h2h_gd,
 coalesce((select sum(r.gf) from results r join keyed o on o.team_id=r.opponent where r.team_id=b.team_id and o.pre_key=b.pre_key),0) h2h_gf
 from keyed b
), ordered as (
 select b.*,array(select k.value from cfg c cross join lateral jsonb_array_elements_text(coalesce(c.rules->'tiebreakers','["points","goal_difference","goals_for","head_to_head"]'::jsonb)) with ordinality x(value,ord) cross join lateral unnest(case when x.value='head_to_head' then array[b.h2h,b.h2h_gd,b.h2h_gf] else array[case x.value when 'points' then b.points when 'goal_difference' then b.goal_difference when 'goals_for' then b.goals_for when 'wins' then b.won else 0 end::bigint] end) with ordinality k(value,subord) order by x.ord,k.subord)||array[-coalesce(b.tie_break_rank,2147483647)::bigint] order_key from mini b
), ranked as (
 select *,rank() over(order by order_key desc)::int rank,
 count(*) over(partition by order_key)>1 tied from ordered
)
select coalesce(jsonb_agg(to_jsonb(r)-'tie_break_rank'-'h2h'-'h2h_gd'-'h2h_gf'-'pre_key'-'order_key' order by rank,name,team_id),'[]'::jsonb) from ranked r
$$;

create or replace function public.championship_statistics(p_id uuid) returns jsonb language sql stable set search_path=public as $$
with official as (select * from championship_matches where championship_id=p_id and status in ('completed','forfeit')),
ev as (select e.* from championship_events e join official m on m.id=e.match_id where e.deleted_at is null),
appearances as (
 select distinct e.match_id,e.player_id from ev e where e.player_id is not null
 union select distinct e.match_id,e.assist_player_id from ev e where e.assist_player_id is not null
 union select distinct e.match_id,e.related_player_id from ev e where e.related_player_id is not null
 union select e.match_id,(j.value#>>'{}')::uuid from ev e cross join lateral jsonb_array_elements(coalesce(e.data->'lineup_player_ids','[]'::jsonb)) j where e.kind='match_started'
), totals as (
 select p.id player_id,p.name,p.team_id,
 (select count(*) from appearances a where a.player_id=p.id) matches_played,
 (select count(*) from ev e where e.player_id=p.id and e.kind in ('goal','penalty_scored') and not coalesce((e.data->>'shootout')::boolean,false)) goals,
 (select count(*) from ev e where (e.assist_player_id=p.id and e.kind in ('goal','penalty_scored') and not coalesce((e.data->>'shootout')::boolean,false)) or (e.player_id=p.id and e.kind='assist')) assists,
 (select count(*) from ev e where e.player_id=p.id and e.kind='yellow_card') yellow_cards,
 (select count(*) from ev e where e.player_id=p.id and e.kind='red_card') red_cards,
 (select count(*) from appearances a join official m on m.id=a.match_id where a.player_id=p.id and m.winner_team_id=p.team_id) wins,
 (select count(*) from appearances a join official m on m.id=a.match_id where a.player_id=p.id and m.winner_team_id is not null and m.winner_team_id<>p.team_id) losses,
 (select count(*) from appearances a join official m on m.id=a.match_id where a.player_id=p.id and p.role in ('goalkeeper','GK','gk') and ((m.home_team_id=p.team_id and m.away_score=0) or (m.away_team_id=p.team_id and m.home_score=0))) clean_sheets
 from championship_players p where p.championship_id=p_id
)
select coalesce(jsonb_agg(to_jsonb(t) order by goals desc,assists desc,name),'[]'::jsonb) from totals t
$$;

create or replace function public.championship_schedule_fixtures(p_id uuid,p_schedule jsonb) returns void language plpgsql set search_path=public as $$
declare c championships%rowtype; m championship_matches%rowtype; cursor_at timestamptz; local_at timestamp; slot int; rest int; fields jsonb; days jsonb; field_name text; found_slot boolean; tries int; daily_start time; daily_end time; duration int; minimum_at timestamptz; recurrence int;
begin
 select * into c from championships where id=p_id;
 fields:=coalesce(p_schedule->'fields',jsonb_build_array(coalesce(c.location,'Field 1'))); if jsonb_array_length(fields)=0 then raise exception 'At least one field is required'; end if;
 days:=coalesce(p_schedule->'weekdays','[0,1,2,3,4,5,6]'::jsonb);
 if jsonb_array_length(days)=0 or exists(select 1 from jsonb_array_elements_text(days) d where d::int not between 0 and 6) then raise exception 'Select valid recurring weekdays'; end if;
 slot:=coalesce((p_schedule->>'slot_minutes')::int,(c.rules->>'duration_minutes')::int,40); rest:=coalesce((p_schedule->>'rest_minutes')::int,0); duration:=coalesce((c.rules->>'duration_minutes')::int,40)+coalesce((c.rules->>'halftime_minutes')::int,5);
 if slot<duration then slot:=duration; end if; if rest<0 or slot>1440 then raise exception 'Invalid slot or rest period'; end if;
 daily_start:=coalesce((p_schedule->>'daily_start')::time,'09:00'); daily_end:=coalesce((p_schedule->>'daily_end')::time,'21:00'); if daily_end<=daily_start or extract(epoch from(daily_end-daily_start))/60<duration then raise exception 'Daily window must fit a full match'; end if;
 cursor_at:=coalesce((p_schedule->>'start_at')::timestamptz,c.start_at,now());
 recurrence:=coalesce((p_schedule->>'recurrence_days')::int,0);if recurrence<0 then raise exception 'Recurrence days must be positive';end if;
 for m in select * from championship_matches where championship_id=p_id and status='scheduled' order by round,sequence,plan_key loop
   -- Each match searches from the championship start, allowing fields to run concurrently.
   minimum_at:=cursor_at;
   if recurrence>0 then minimum_at:=((cursor_at at time zone c.timezone)+make_interval(days=>(m.round-1)*recurrence)) at time zone c.timezone;end if;
   if m.stage='knockout' then
    select greatest(minimum_at,coalesce(max(x.kickoff_at)+make_interval(mins=>duration+rest),minimum_at)) into minimum_at from championship_matches x where x.championship_id=p_id and x.round<m.round and x.status not in ('canceled','not_needed');
   end if;
   local_at:=minimum_at at time zone c.timezone; found_slot:=false; tries:=0;
   while not found_slot loop
     tries:=tries+1; if tries>200000 then raise exception 'No feasible schedule within search horizon'; end if;
     if local_at::time<daily_start then local_at:=local_at::date+daily_start; end if;
     if local_at::time+make_interval(mins=>duration)>daily_end or not days @> jsonb_build_array(extract(dow from local_at)::int) then local_at:=(local_at::date+1)+daily_start; continue; end if;
     for field_name in select jsonb_array_elements_text(fields) loop
       if not exists(select 1 from championship_matches x where x.championship_id=p_id and x.id<>m.id and x.kickoff_at is not null and x.status not in ('canceled','not_needed') and (
        (x.field=field_name and x.kickoff_at < (local_at at time zone c.timezone)+make_interval(mins=>duration) and x.kickoff_at+make_interval(mins=>duration) > (local_at at time zone c.timezone)) or
        ((x.home_team_id in (m.home_team_id,m.away_team_id) or x.away_team_id in (m.home_team_id,m.away_team_id) or (m.stage='knockout' and x.stage in ('group','knockout') and x.round<m.round)) and x.kickoff_at < (local_at at time zone c.timezone)+make_interval(mins=>duration+rest) and x.kickoff_at+make_interval(mins=>duration+rest)>(local_at at time zone c.timezone))
       )) then
         update championship_matches set kickoff_at=local_at at time zone c.timezone,field=field_name where id=m.id; found_slot:=true; exit;
       end if;
     end loop;
     if not found_slot then local_at:=local_at+make_interval(mins=>slot); end if;
   end loop;
   if c.end_at is not null and (local_at at time zone c.timezone)>c.end_at then raise exception 'Schedule exceeds championship end date'; end if;
 end loop;
end $$;

create or replace function public.championship_build_bracket(p_id uuid,p_teams uuid[],p_prefix text default 'ko',p_round_offset int default 0) returns void language plpgsql set search_path=public as $$
declare n int:=coalesce(array_length(p_teams,1),0); size int:=2; r int:=1; pairs int; i int; h uuid; a uuid; key text; prev text; settings jsonb;
begin
 if n<2 then raise exception 'A knockout requires at least two qualified teams'; end if;
 while size<n loop size:=size*2; end loop; pairs:=size/2;
 while pairs>=1 loop
  for i in 1..pairs loop
   key:=p_prefix||':'||r||':'||i;
   if r=1 then h:=p_teams[i]; a:=p_teams[size+1-i]; else h:=null;a:=null; end if;
   insert into championship_matches(championship_id,plan_key,stage,round,sequence,home_team_id,away_team_id,home_source_key,away_source_key,home_source_kind,away_source_kind,status,winner_team_id)
   values(p_id,key,'knockout',p_round_offset+r,i,h,a,case when r>1 then p_prefix||':'||(r-1)||':'||(i*2-1) end,case when r>1 then p_prefix||':'||(r-1)||':'||(i*2) end,'winner','winner',case when r=1 and (h is null or a is null) then 'not_needed' else 'scheduled' end,case when r=1 and (h is null or a is null) then coalesce(h,a) end)
   on conflict(championship_id,plan_key) do nothing;
  end loop;
  pairs:=pairs/2;r:=r+1;
 end loop;
 select c.settings into settings from championships c where id=p_id;
 if size>=4 and coalesce((settings->>'third_place')::boolean,false) then
 insert into championship_matches(championship_id,plan_key,stage,round,sequence,home_source_key,away_source_key,home_source_kind,away_source_kind,status)
 values(p_id,p_prefix||':third','knockout',p_round_offset+r-1,2,p_prefix||':'||(r-2)||':1',p_prefix||':'||(r-2)||':2','loser','loser','scheduled') on conflict(championship_id,plan_key) do nothing;
 end if;
end $$;

create or replace function public.championship_generate_fixtures(p_id uuid,p_options jsonb default '{}') returns void language plpgsql set search_path=public as $$
declare c championships%rowtype; teams uuid[]; ring uuid[]; tmp uuid; n int; padded int; rounds int; meetings int; leg int; r int; i int; h uuid; a uuid; seq int:=0; grp text; gc int; q int; schedule jsonb;
begin
 select * into c from championships where id=p_id for update; if not found then raise exception 'Championship not found'; end if;
 if exists(select 1 from championship_matches where championship_id=p_id and (status not in ('scheduled','postponed','not_needed') or exists(select 1 from championship_events e where e.match_id=championship_matches.id))) then raise exception 'A competition with recorded play cannot regenerate fixtures'; end if;
 select array_agg(id order by seed,id) into teams from championship_teams where championship_id=p_id and not withdrawn;
 n:=coalesce(array_length(teams,1),0); if n<2 then raise exception 'Select at least two teams'; end if;
 if c.format in ('single_final','two_leg','best_of','rivalry') and n<>2 then raise exception 'This format requires exactly two teams'; end if;
 meetings:=coalesce((c.settings->>'meetings')::int,1); if meetings<1 or meetings>100 then raise exception 'Meetings must be between 1 and 100'; end if;
 if c.format='best_of' and (coalesce((c.settings->>'best_of')::int,3)<1 or coalesce((c.settings->>'best_of')::int,3)%2=0) then raise exception 'Best-of length must be a positive odd number'; end if;
 if c.format='custom' then return; end if;
 delete from championship_matches where championship_id=p_id;
 if c.format in ('single_final','two_leg','best_of','rivalry') then
 rounds:=case c.format when 'single_final' then 1 when 'two_leg' then 2 when 'best_of' then coalesce((c.settings->>'best_of')::int,3) else coalesce((c.settings->>'games')::int,5) end;
 if rounds<1 or rounds>1000 then raise exception 'Invalid number of games'; end if;
 for r in 1..rounds loop insert into championship_matches(championship_id,plan_key,stage,round,sequence,home_team_id,away_team_id,status) values(p_id,'h2h:'||r,'head_to_head',r,r,teams[case when r%2=1 then 1 else 2 end],teams[case when r%2=1 then 2 else 1 end],'scheduled'); end loop;
 elsif c.format='knockout' then perform championship_build_bracket(p_id,teams);
 elsif c.format in ('league','groups') then
 gc:=case when c.format='groups' then coalesce((c.settings->>'group_count')::int,2) else 1 end;
 q:=coalesce((c.settings->>'qualifiers')::int,2);
 if gc<1 or gc>n/2 or (c.format='groups' and (q<1 or q>n/gc or gc*q<2)) then raise exception 'Groups require at least two teams each and valid qualifying places'; end if;
 if c.format='groups' then for i in 1..n loop update championship_teams set group_key='Group '||(((i-1)%gc)+1) where id=teams[i]; end loop; end if;
 for grp in select case when c.format='groups' then t.group_key else '' end from championship_teams t where t.championship_id=p_id and not withdrawn group by 1 order by 1 loop
 select array_agg(t.id order by t.seed nulls last,t.id) into ring from championship_teams t where t.championship_id=p_id and not t.withdrawn and (c.format='league' or t.group_key=grp);
 padded:=array_length(ring,1); if padded%2=1 then ring:=array_append(ring,null::uuid); padded:=padded+1; end if;
 for leg in 1..meetings loop
 for r in 1..padded-1 loop
 for i in 1..padded/2 loop
 h:=ring[i];a:=ring[padded+1-i];if (r+leg)%2=1 then tmp:=h;h:=a;a:=tmp;end if;
 if h is not null and a is not null then seq:=seq+1; insert into championship_matches(championship_id,plan_key,stage,group_key,round,sequence,home_team_id,away_team_id,status) values(p_id,'rr:'||grp||':'||leg||':'||r||':'||i,case when c.format='groups' then 'group' else 'league' end,nullif(grp,''),(leg-1)*(padded-1)+r,seq,h,a,'scheduled'); end if;
 end loop;
 tmp:=ring[padded]; for i in reverse padded..3 loop ring[i]:=ring[i-1]; end loop; ring[2]:=tmp;
 end loop; end loop;
 end loop;
 else raise exception 'Unsupported championship format'; end if;
 schedule:=coalesce(c.settings->'schedule','{}'::jsonb)||coalesce(p_options->'schedule',p_options,'{}'::jsonb);
 perform championship_schedule_fixtures(p_id,schedule);
 perform championship_refresh_competition(p_id);
end $$;

create or replace function public.championship_validate_finish(p_match uuid,p_payload jsonb default '{}') returns void language plpgsql set search_path=public as $$
declare m championship_matches%rowtype; c championships%rowtype; winner uuid; hp int; ap int; hg int; ag int; required boolean; first_leg championship_matches%rowtype; downstream record;
begin
 select * into m from championship_matches where id=p_match for update; if not found then raise exception 'Match not found'; end if;
 select * into c from championships where id=m.championship_id;
 if m.home_team_id is null or m.away_team_id is null then raise exception 'Both teams must be assigned before finishing'; end if;
 hp:=coalesce((p_payload->>'home_penalties')::int,m.home_penalties);ap:=coalesce((p_payload->>'away_penalties')::int,m.away_penalties);
 if (hp is null)<>(ap is null) or hp<0 or ap<0 then raise exception 'Provide valid shootout scores for both teams'; end if;
 hg:=m.home_score;ag:=m.away_score;
 required:=m.stage='knockout' or c.format in ('single_final','best_of') or (c.format<>'two_leg' and not coalesce((c.rules->>'draws_allowed')::boolean,true));
 if c.format='two_leg' and m.round=2 then
 select * into first_leg from championship_matches where championship_id=c.id and round=1;
 if first_leg.status not in ('completed','forfeit') then raise exception 'Finish the first leg before the deciding leg'; end if;
 hg:=hg+first_leg.away_score;ag:=ag+first_leg.home_score;required:=true;
 if hg=ag and coalesce((c.settings->>'away_goals')::boolean,false) then
 -- The second-leg home side was the first-leg away side.
 if first_leg.away_score>m.away_score then hg:=hg+1; elsif first_leg.away_score<m.away_score then ag:=ag+1; end if;
 end if;
 end if;
 if m.forfeit_team_id is not null then winner:=case when m.forfeit_team_id=m.home_team_id then m.away_team_id else m.home_team_id end;
 elsif hg>ag then winner:=m.home_team_id;
 elsif ag>hg then winner:=m.away_team_id;
 elsif required then
 if not coalesce((c.rules->>'penalties')::boolean,true) or hp is null or ap is null or hp=ap then raise exception 'A winner is required: resolve the tie with extra time or a decisive penalty shootout'; end if;
 winner:=case when hp>ap then m.home_team_id else m.away_team_id end;
 else winner:=null; end if;
 if winner is distinct from m.winner_team_id then
 for downstream in
 with recursive deps as (
 select d.id,d.plan_key,d.status from championship_matches d where d.championship_id=c.id and (d.home_source_key=m.plan_key or d.away_source_key=m.plan_key)
 union select d.id,d.plan_key,d.status from championship_matches d join deps x on d.home_source_key=x.plan_key or d.away_source_key=x.plan_key where d.championship_id=c.id
 ) select * from deps loop
 if downstream.status not in ('scheduled','postponed','not_needed','canceled') or exists(select 1 from championship_events where match_id=downstream.id and deleted_at is null) then raise exception 'Cannot change this winner because a dependent knockout match has already begun'; end if;
 end loop;
 if c.format='groups' and m.stage='group' and exists(select 1 from championship_matches d where d.championship_id=c.id and d.stage='knockout' and (d.status not in ('scheduled','postponed','not_needed','canceled') or exists(select 1 from championship_events e where e.match_id=d.id and e.deleted_at is null))) then raise exception 'Cannot change group qualification after knockout play has begun'; end if;
 end if;
 update championship_matches set winner_team_id=winner,home_penalties=hp,away_penalties=ap where id=m.id;
end $$;

create or replace function public.championship_refresh_competition(p_id uuid) returns void language plpgsql set search_path=public as $$
declare c championships%rowtype; m championship_matches%rowtype; source championship_matches%rowtype; h uuid; a uuid; winner uuid; runner uuid; third uuid; teams uuid[]; qualified uuid[]:='{}'; g text; standings jsonb; row_data jsonb; q int; r int; wins int; need int; all_done boolean; unresolved boolean:=false; pass int; changed boolean; stats jsonb; top_value int;
begin
 select * into c from championships where id=p_id for update; if c.status='canceled' then return; end if;
 if c.format='groups' and not exists(select 1 from championship_matches where championship_id=p_id and stage='group' and status not in ('completed','forfeit','canceled')) and exists(select 1 from championship_matches where championship_id=p_id and stage='group') then
 q:=coalesce((c.settings->>'qualifiers')::int,2);
 -- Place winners from different groups apart by alternating group order each qualifying rank.
 for r in 1..q loop
 for g in select distinct group_key from championship_teams where championship_id=p_id order by group_key loop
 standings:=championship_official_standings(p_id,g);
 row_data:=standings->(r-1);
 if row_data is null or coalesce((row_data->>'tied')::boolean,true) then unresolved:=true; else qualified:=array_append(qualified,(row_data->>'team_id')::uuid); end if;
 end loop;end loop;
 if not unresolved then
 if exists(select 1 from championship_matches where championship_id=p_id and stage='knockout') then
 -- Updating the first bracket entries is safe only while their dependent games have not begun.
 select array_agg(id order by round,sequence) into teams from championship_matches where championship_id=p_id and stage='knockout' and home_source_key is null;
 q:=2;while q<array_length(qualified,1) loop q:=q*2;end loop;
 for r in 1..array_length(teams,1) loop
 h:=qualified[r];a:=qualified[q+1-r]; select * into m from championship_matches where id=teams[r];
 if m.home_team_id is distinct from h or m.away_team_id is distinct from a then
 if exists(select 1 from championship_matches where championship_id=p_id and stage='knockout' and status not in ('scheduled','postponed','not_needed','canceled')) then raise exception 'Group correction would change a bracket that has already begun'; end if;
 update championship_matches set home_team_id=h,away_team_id=a,winner_team_id=case when h is null or a is null then coalesce(h,a) end,status=case when h is null or a is null then 'not_needed' else 'scheduled' end where id=m.id;
 end if;
 end loop;
 else
 select coalesce(max(round),0) into q from championship_matches where championship_id=p_id;
 perform championship_build_bracket(p_id,qualified,'gko',q);
 perform championship_schedule_fixtures(p_id,coalesce(c.settings->'schedule','{}'::jsonb));
 end if;
 end if;
 end if;
 -- Repeated passes propagate byes and changed sources through every depth of the tree.
 for pass in 1..32 loop
 changed:=false;
 for m in select * from championship_matches where championship_id=p_id and stage='knockout' and (home_source_key is not null or away_source_key is not null) order by round,sequence loop
 h:=m.home_team_id;a:=m.away_team_id;
 if m.home_source_key is not null then
 select * into source from championship_matches where championship_id=p_id and plan_key=m.home_source_key;
 h:=case when source.status in ('completed','forfeit','not_needed') then case when m.home_source_kind='loser' then case when source.winner_team_id=source.home_team_id then source.away_team_id when source.winner_team_id=source.away_team_id then source.home_team_id end else source.winner_team_id end end;
 end if;
 if m.away_source_key is not null then
 select * into source from championship_matches where championship_id=p_id and plan_key=m.away_source_key;
 a:=case when source.status in ('completed','forfeit','not_needed') then case when m.away_source_kind='loser' then case when source.winner_team_id=source.home_team_id then source.away_team_id when source.winner_team_id=source.away_team_id then source.home_team_id end else source.winner_team_id end end;
 end if;
 if h is distinct from m.home_team_id or a is distinct from m.away_team_id then
 if m.status not in ('scheduled','postponed','not_needed','canceled') or exists(select 1 from championship_events where match_id=m.id and deleted_at is null) then raise exception 'Cannot change participants after a dependent match has begun'; end if;
 update championship_matches set home_team_id=h,away_team_id=a,winner_team_id=null,status=case when status='not_needed' then 'scheduled' else status end,version=version+1,updated_at=now() where id=m.id;changed:=true;
 end if;
 if (h is null or a is null) and exists(select 1 from championship_matches where championship_id=p_id and plan_key=m.home_source_key and status in ('completed','forfeit','not_needed')) and exists(select 1 from championship_matches where championship_id=p_id and plan_key=m.away_source_key and status in ('completed','forfeit','not_needed')) then
 update championship_matches set status='not_needed',winner_team_id=coalesce(h,a) where id=m.id and (status<>'not_needed' or winner_team_id is distinct from coalesce(h,a));
 if found then changed:=true;end if;
 end if;
 end loop;
 exit when not changed;
 end loop;
 if c.format in ('knockout','groups') then
 select * into m from championship_matches where championship_id=p_id and stage='knockout' and plan_key not like '%:third' order by round desc,sequence limit 1;
 if found and m.status in ('completed','forfeit') then winner:=m.winner_team_id;runner:=case when winner=m.home_team_id then m.away_team_id else m.home_team_id end; end if;
 select winner_team_id into third from championship_matches where championship_id=p_id and plan_key like '%:third' and status in ('completed','forfeit','not_needed');
 if exists(select 1 from championship_matches where championship_id=p_id and plan_key like '%:third' and status not in ('completed','forfeit','not_needed','canceled')) then winner:=null;end if;
 elsif c.format='best_of' then
 need:=coalesce((c.settings->>'best_of')::int,3)/2+1;
 select winner_team_id,count(*) into winner,wins from championship_matches where championship_id=p_id and status in ('completed','forfeit') and winner_team_id is not null group by winner_team_id having count(*)>=need order by count(*) desc limit 1;
 if winner is not null then
 if exists(with tally as (select sequence,sum(case when winner_team_id=winner then 1 else 0 end) over(order by sequence) wins from championship_matches where championship_id=p_id and status in ('completed','forfeit')),clinch as (select min(tally.sequence) seq from tally where tally.wins>=need) select 1 from championship_matches x cross join clinch where x.championship_id=p_id and x.sequence>clinch.seq and x.status in ('completed','forfeit')) then raise exception 'Correction would end the series before an already played later game';end if;
 if exists(select 1 from championship_matches where championship_id=p_id and status in ('first_half','second_half','halftime','extra_time','penalties','paused')) then raise exception 'Finish or correct the later live series game before changing the series winner';end if;
 update championship_matches set status='not_needed',version=version+1,updated_at=now() where championship_id=p_id and status in ('scheduled','postponed');
 select id into runner from championship_teams where championship_id=p_id and id<>winner limit 1;
 else update championship_matches set status='scheduled',version=version+1,updated_at=now() where championship_id=p_id and status='not_needed'; end if;
 elsif c.format in ('single_final','two_leg') then
 if c.format='two_leg' then
 for m in select * from championship_matches where championship_id=p_id and round=2 and status in ('completed','forfeit') loop perform championship_validate_finish(m.id); end loop;
 end if;
 select * into m from championship_matches where championship_id=p_id order by round desc limit 1;
 if m.status in ('completed','forfeit') then winner:=m.winner_team_id;runner:=case when winner=m.home_team_id then m.away_team_id else m.home_team_id end;end if;
 elsif c.format in ('league','rivalry','custom') then
 select exists(select 1 from championship_matches where championship_id=p_id) and not exists(select 1 from championship_matches where championship_id=p_id and status not in ('completed','forfeit','canceled','not_needed')) into all_done;
 if all_done then standings:=championship_official_standings(p_id); if not coalesce((standings->0->>'tied')::boolean,true) then winner:=(standings->0->>'team_id')::uuid;runner:=(standings->1->>'team_id')::uuid;third:=(standings->2->>'team_id')::uuid;end if;end if;
 end if;
 -- Automatic awards are recomputed from official records after corrections; organizer awards survive.
 delete from championship_awards where championship_id=p_id and kind in ('champion','runner_up','third_place','golden_boot','top_assists','best_goalkeeper');
 if winner is not null then
 update championships set winner_team_id=winner,status='completed',updated_at=now() where id=p_id;
 insert into championship_awards(championship_id,kind,team_id,label) values(p_id,'champion',winner,'Champion');
 if runner is not null then insert into championship_awards(championship_id,kind,team_id,label) values(p_id,'runner_up',runner,'Runner-up');end if;
 if third is not null then insert into championship_awards(championship_id,kind,team_id,label) values(p_id,'third_place',third,'Third Place');end if;
 stats:=championship_statistics(p_id);
 select max((x->>'goals')::int) into top_value from jsonb_array_elements(stats) x;
 if top_value>0 then insert into championship_awards(championship_id,kind,player_id,label) select p_id,'golden_boot',(x->>'player_id')::uuid,'Golden Boot' from jsonb_array_elements(stats) x where (x->>'goals')::int=top_value;end if;
 select max((x->>'assists')::int) into top_value from jsonb_array_elements(stats) x;
 if top_value>0 then insert into championship_awards(championship_id,kind,player_id,label) select p_id,'top_assists',(x->>'player_id')::uuid,'Top Assists' from jsonb_array_elements(stats) x where (x->>'assists')::int=top_value;end if;
 select max((x->>'clean_sheets')::int) into top_value from jsonb_array_elements(stats) x;
 if top_value>0 then insert into championship_awards(championship_id,kind,player_id,label) select p_id,'best_goalkeeper',(x->>'player_id')::uuid,'Best Goalkeeper' from jsonb_array_elements(stats) x where (x->>'clean_sheets')::int=top_value;end if;
 elsif c.status='completed' then update championships set winner_team_id=null,status='active',updated_at=now() where id=p_id;end if;
end $$;

revoke execute on function public.championship_official_standings(uuid,text),public.championship_statistics(uuid),public.championship_schedule_fixtures(uuid,jsonb),public.championship_build_bracket(uuid,uuid[],text,integer),public.championship_generate_fixtures(uuid,jsonb),public.championship_validate_finish(uuid,jsonb),public.championship_refresh_competition(uuid) from public,anon,authenticated;

-- Internal helpers and public command surface. All sensitive writes are transactional RPCs.
create function public.championship_elapsed(p_match public.championship_matches) returns integer language sql stable set search_path='' as $$
 select p_match.clock_elapsed_seconds+case when p_match.clock_started_at is null then 0 else greatest(0,floor(extract(epoch from(now()-p_match.clock_started_at)))::int) end;
$$;
create function public.championship_notify(p_id uuid,p_kind text,p_title text,p_body text default '',p_data jsonb default '{}') returns void language plpgsql security definer set search_path='' as $$
begin
 insert into public.championship_notifications(user_id,championship_id,kind,title,body,data)
 select u.user_id,p_id,p_kind,p_title,p_body,p_data from public.championship_members u
 left join public.championship_preferences p on p.user_id=u.user_id
 where u.championship_id=p_id and u.status='active' and coalesce((p.preferences->>p_kind)::boolean,true);
end;$$;
create function public.championship_validate_config(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare c public.championships;begin
 select * into strict c from public.championships where id=p_id;
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=c.timezone) then raise exception 'Choose a valid time zone.';end if;
 if coalesce((c.rules->>'duration_minutes')::int,40) not between 1 and 240 or coalesce((c.rules->>'halves')::int,2) not between 1 and 4 or coalesce((c.rules->>'halftime_minutes')::int,5) not between 0 and 60 then raise exception 'Check the match duration, periods and halftime length.';end if;
 if coalesce((c.settings->>'team_size')::int,5) not between 1 and 50 then raise exception 'Use a team size between 1 and 50.';end if;
 if not(c.rules->'points' ?& array['win','draw','loss']) or jsonb_typeof(c.rules->'points')<>'object' or exists(select 1 from jsonb_each_text(c.rules->'points') x where x.value !~ '^-?[0-9]+$' or x.value::int not between -100 and 100) then raise exception 'Use whole-number win, draw and loss points.';end if;
end;$$;
-- Reject schedule collisions rather than silently double-booking a side or field.
create function public.championship_check_schedule(p_id uuid,p_match uuid,p_home uuid,p_away uuid,p_at timestamptz,p_field text) returns void language plpgsql security definer set search_path='' as $$
declare c public.championships;duration int;rest int;begin
 if p_at is null then return;end if;
 select * into strict c from public.championships where id=p_id;
 duration:=coalesce((c.rules->>'duration_minutes')::int,40)+coalesce((c.rules->>'halftime_minutes')::int,5);
 rest:=coalesce((c.settings->'schedule'->>'rest_minutes')::int,0);
 if exists(select 1 from public.championship_matches x where x.championship_id=p_id and x.id is distinct from p_match and x.status not in ('canceled','not_needed','postponed') and x.kickoff_at is not null and (
 ((x.home_team_id in (p_home,p_away) or x.away_team_id in (p_home,p_away)) and x.kickoff_at<p_at+make_interval(mins=>duration+rest) and x.kickoff_at+make_interval(mins=>duration+rest)>p_at)
 or (nullif(trim(p_field),'') is not null and x.field=p_field and x.kickoff_at<p_at+make_interval(mins=>duration) and x.kickoff_at+make_interval(mins=>duration)>p_at))) then raise exception 'Schedule conflict: this field or a participating team is already booked. Allow the minimum rest time.';end if;
end;$$;
create function public.championship_set_players(p_id uuid,p_team uuid,p_players jsonb,p_unlock text default null) returns void language plpgsql security definer set search_path='' as $$
declare c public.championships;item jsonb;source public.members;existing uuid;keep uuid[]:='{}';actor uuid:=auth.uid();allowed boolean;begin
 select * into strict c from public.championships where id=p_id;
 if not exists(select 1 from public.championship_teams where id=p_team and championship_id=p_id) then raise exception 'Team not found.';end if;
 if c.status<>'draft' and (not public.championship_can_organize(p_id) or nullif(trim(p_unlock),'') is null) then raise exception 'The roster is locked. An organizer must provide an exception reason.';end if;
 if jsonb_typeof(p_players)<>'array' then raise exception 'Choose the roster players.';end if;
 for item in select value from jsonb_array_elements(p_players) loop
  if nullif(item->>'member_id','') is null then raise exception 'Create new players in Players first, then select them for the championship.';end if;
  select * into source from public.members where id=(item->>'member_id')::uuid;
  if not found then raise exception 'A selected player no longer exists.';end if;
  allowed:=(source.team_id is null and source.owner_id=actor) or exists(select 1 from public.teams t where t.id=source.team_id and (t.owner_id=actor or lower(auth.jwt()->>'email')=any(t.owner_emails)));
  select id into existing from public.championship_players where championship_id=p_id and member_id=source.id;
  if not allowed and existing is null then raise exception 'You cannot register a player from a private roster you do not manage.' using errcode='42501';end if;
  if existing is not null and not exists(select 1 from public.championship_players where id=existing and team_id=p_team) then raise exception 'A player cannot belong to two competing teams in this championship.';end if;
  if existing is null then
   insert into public.championship_players(championship_id,team_id,member_id,name,role,avatar_path,is_substitute) values(p_id,p_team,source.id,source.name,source.role,source.avatar_path,coalesce((item->>'is_substitute')::boolean,false)) returning id into existing;
  else update public.championship_players set active=true,is_substitute=coalesce((item->>'is_substitute')::boolean,false) where id=existing;end if;
  keep:=array_append(keep,existing);
 end loop;
 -- Keep snapshot IDs even when an organizer deactivates a player after a match.
 update public.championship_players set active=false where team_id=p_team and not(id=any(keep));
 if c.status<>'draft' then insert into public.championship_activity(championship_id,actor_id,action,details) values(p_id,actor,'roster_exception',jsonb_build_object('team_id',p_team,'reason',p_unlock));end if;
end;$$;
create function public.championship_set_teams(p_id uuid,p_teams jsonb) returns void language plpgsql security definer set search_path='' as $$
declare item jsonb;tid uuid;r public.teams;position int:=0;keep uuid[]:='{}';c public.championships;captain uuid;begin
 select * into strict c from public.championships where id=p_id;
 if c.status<>'draft' or exists(select 1 from public.championship_matches where championship_id=p_id and status not in ('scheduled','postponed','canceled','not_needed')) then raise exception 'Team structure is locked after publishing. Use a roster exception or withdrawal.';end if;
 if jsonb_typeof(p_teams)<>'array' or jsonb_array_length(p_teams)>256 then raise exception 'Choose at most 256 championship teams.';end if;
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
  if captain is not null and not exists(select 1 from auth.users where id=captain) then raise exception 'Captain account not found.';end if;
  insert into public.championship_teams(id,championship_id,roster_id,name,color,logo_path,confirmed,seed,captain_id)
  values(tid,p_id,r.id,trim(item->>'name'),coalesce(item->>'color','#dc3626'),coalesce(nullif(item->>'logo_path',''),r.logo_path),coalesce((item->>'confirmed')::boolean,true),position,captain)
  on conflict(id) do update set name=excluded.name,color=excluded.color,logo_path=excluded.logo_path,confirmed=excluded.confirmed,seed=excluded.seed,captain_id=excluded.captain_id;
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

create function public.championship_state(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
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
create function public.championship_list() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(c)||jsonb_build_object('team_count',(select count(*) from public.championship_teams t where t.championship_id=c.id),
 'next_match',(select to_jsonb(m) from public.championship_matches m where m.championship_id=c.id and m.status in ('scheduled','first_half','second_half','extra_time','halftime','paused','penalties') order by case when m.status<>'scheduled' then 0 else 1 end,m.kickoff_at nulls last,m.sequence limit 1),
 'user_role',case when c.organizer_id=auth.uid() then 'organizer' else (select role from public.championship_members where championship_id=c.id and user_id=auth.uid() and status='active') end,
 'leader',coalesce((select jsonb_build_object('team_id',t.id,'name',t.name) from public.championship_teams t where t.id=c.winner_team_id),public.championship_official_standings(c.id,null)->0)) order by c.created_at desc),'[]')
 from public.championships c where public.championship_can_view(c.id);
$$;
create function public.championship_create(p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();rid uuid:=coalesce(nullif(p_payload->>'request_id','')::uuid,gen_random_uuid());previous public.championship_requests;cid uuid;fingerprint text:=md5(p_payload::text);begin
 if actor is null then raise exception 'Sign in to create a championship.' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text||rid::text,0));
 select * into previous from public.championship_requests where actor_id=actor and request_id=rid;
 if found then if previous.action<>'create' or previous.payload_hash<>fingerprint then raise exception 'This request ID was already used for another operation.';end if;return public.championship_state(previous.championship_id);end if;
 if nullif(trim(p_payload->>'name'),'') is null then raise exception 'Enter a championship name.';end if;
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

create function public.championship_recalculate_score(p_match uuid) returns void language plpgsql security definer set search_path='' as $$
declare m public.championship_matches;h int;a int;begin
 select * into strict m from public.championship_matches where id=p_match;
 if m.status='forfeit' then return;end if;
 select coalesce(sum(case when e.team_id=m.home_team_id and (e.kind in ('goal','own_goal') or (e.kind='penalty_scored' and not coalesce((e.data->>'shootout')::boolean,false))) then 1 else 0 end)+sum(case when e.kind='score_correction' then coalesce((e.data->>'home_delta')::int,0) else 0 end),0),
 coalesce(sum(case when e.team_id=m.away_team_id and (e.kind in ('goal','own_goal') or (e.kind='penalty_scored' and not coalesce((e.data->>'shootout')::boolean,false))) then 1 else 0 end)+sum(case when e.kind='score_correction' then coalesce((e.data->>'away_delta')::int,0) else 0 end),0)
 into h,a from public.championship_events e where e.match_id=p_match and e.deleted_at is null;
 if h<0 or a<0 then raise exception 'A correction would make the score negative. Correct the related score adjustment first.';end if;
 update public.championship_matches set home_score=h,away_score=a,updated_at=now(),version=version+1 where id=p_match;
end;$$;

create function public.championship_command(p_id uuid,p_action text,p_payload jsonb,p_request_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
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
 if not found or not public.championship_can_view(p_id) then raise exception 'Championship unavailable.' using errcode='42501';end if;
 isorg:=c.organizer_id=actor;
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
  update public.championships set name=coalesce(p_payload->>'name',name),description=coalesce(p_payload->>'description',description),logo_path=case when p_payload ? 'logo_path' then nullif(p_payload->>'logo_path','') else logo_path end,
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

-- Secure invitation redemption and in-app notifications; no outbound delivery.
create or replace function public.championship_join(p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();invite public.championship_invitations;c public.championships;membership public.championship_members;actor_email text:=lower(auth.jwt()->>'email');
begin
 if actor is null then raise exception 'Sign in to accept this invitation.' using errcode='42501';end if;
 if nullif(trim(p_code),'') is null then raise exception 'Enter an invitation code.';end if;
 select * into invite from public.championship_invitations where code=trim(p_code);
 if not found then raise exception 'This invitation is unavailable.' using errcode='42501';end if;
 if invite.email is not null and lower(invite.email) is distinct from actor_email then raise exception 'Sign in with the email address on this invitation.' using errcode='42501';end if;
 select * into strict c from public.championships where id=invite.championship_id for update;
 select * into strict invite from public.championship_invitations where id=invite.id for update;
 if c.status='canceled' then raise exception 'This championship has been canceled.';end if;
 -- A retried redemption never consumes another use, even once the invitation is exhausted.
 if exists(select 1 from public.championship_activity where championship_id=c.id and actor_id=actor and action='invitation_joined' and details->>'invitation_id'=invite.id::text) then return public.championship_state(c.id);end if;
 if invite.status<>'pending' or invite.expires_at<=now() or invite.use_count>=invite.use_limit then raise exception 'This invitation has expired, was revoked, or has no uses remaining.' using errcode='42501';end if;
 if invite.team_id is not null and not exists(select 1 from public.championship_teams where id=invite.team_id and championship_id=c.id and not withdrawn) then raise exception 'The invited team is unavailable.';end if;
 if invite.role='captain' and invite.team_id is null then raise exception 'The organizer must assign a team to a captain invitation.';end if;
 select * into membership from public.championship_members where championship_id=c.id and user_id=actor;
 if membership.status='active' and membership.role in ('player','captain') and membership.team_id is not null and invite.role in ('player','captain') and invite.team_id is not null and membership.team_id<>invite.team_id then raise exception 'You already participate on a competing team. Ask the organizer to update your registration.';end if;
 if membership.role='organizer' or (membership.status='active' and membership.role='player' and (invite.role='spectator' or (invite.role='player' and invite.team_id is null))) then
  null; -- Joining an invitation must never replace championship ownership.
 elsif membership.role in ('captain','scorekeeper') and membership.status='active' then
  if invite.role in ('captain','scorekeeper') and (membership.role<>invite.role or membership.team_id is distinct from invite.team_id) then raise exception 'Ask the organizer to change your existing championship role.';end if;
 else
  insert into public.championship_members(championship_id,user_id,role,team_id,can_score,status)
  values(c.id,actor,invite.role,invite.team_id,invite.role='scorekeeper','active')
  on conflict(championship_id,user_id) do update set role=excluded.role,team_id=excluded.team_id,can_score=excluded.can_score,status='active';
 end if;
 if invite.role='captain' and membership.role is distinct from 'organizer' then
  if exists(select 1 from public.championship_teams where id=invite.team_id and captain_id is not null and captain_id<>actor) then raise exception 'This team already has a captain. Ask the organizer to change its captain.';end if;
  update public.championship_teams set captain_id=actor,confirmed=true where id=invite.team_id;
  perform public.championship_notify(c.id,'team_participation_confirmed','Team participation confirmed',c.name,jsonb_build_object('team_id',invite.team_id));
 end if;
 -- Link an already registered historical player snapshot only through the invitation team
 -- and a matching verified account email. This never creates a second base player.
 if invite.role in ('player','captain') and invite.team_id is not null and actor_email is not null then
  update public.championship_players p set account_id=actor from public.members m
  where p.member_id=m.id and p.championship_id=c.id and p.team_id=invite.team_id and lower(m.email)=actor_email and (p.account_id is null or p.account_id=actor);
 end if;
 update public.championship_invitations set use_count=use_count+1,status=case when use_count+1>=use_limit then 'accepted' else 'pending' end where id=invite.id;
 insert into public.championship_activity(championship_id,actor_id,action,details) values(c.id,actor,'invitation_joined',jsonb_build_object('invitation_id',invite.id,'role',invite.role,'team_id',invite.team_id));
 update public.championships set version=version+1,updated_at=now() where id=c.id;
 return public.championship_state(c.id);
end $$;

create or replace function public.championship_notification_feed() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();begin
 if actor is null then raise exception 'Sign in to view notifications.' using errcode='42501';end if;
 return jsonb_build_object('notifications',(select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at desc,n.id),'[]') from (select * from public.championship_notifications where user_id=actor order by created_at desc,id limit 200)n),
 'preferences',coalesce((select preferences from public.championship_preferences where user_id=actor),'{}'::jsonb));
end $$;

create or replace function public.championship_notification_command(p_action text,p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();allowed text[]:=array['championship_invitation','team_participation_confirmed','upcoming_match_reminder','match_rescheduled','match_started','final_result_available','knockout_advancement','championship_completed','champion_announced'];
begin
 if actor is null then raise exception 'Sign in to manage notifications.' using errcode='42501';end if;
 if p_action='preferences' then
 if jsonb_typeof(p_payload)<>'object' or exists(select 1 from jsonb_each(p_payload) x where not(x.key=any(allowed)) or jsonb_typeof(x.value)<>'boolean') then raise exception 'Notification preferences must contain supported notification kinds and true/false values.';end if;
 insert into public.championship_preferences(user_id,preferences) values(actor,p_payload) on conflict(user_id) do update set preferences=excluded.preferences,updated_at=now();
 elsif p_action='mark_read' then
 if coalesce((p_payload->>'all')::boolean,false) then update public.championship_notifications set read_at=coalesce(read_at,now()) where user_id=actor;
 elsif nullif(p_payload->>'id','') is not null then
 update public.championship_notifications set read_at=coalesce(read_at,now()) where id=(p_payload->>'id')::uuid and user_id=actor;
 if not found then raise exception 'Notification not found.' using errcode='42501';end if;
 else raise exception 'Choose a notification or mark all read.';end if;
 else raise exception 'Unknown notification action.';end if;
 return public.championship_notification_feed();
end $$;

-- Schedule with pg_cron as SELECT public.championship_send_reminders(); every five minutes.
create or replace function public.championship_send_reminders(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path='' as $$
declare sent int;begin
 perform pg_advisory_xact_lock(hashtextextended('championship upcoming match reminders',0));
 insert into public.championship_notifications(user_id,championship_id,kind,title,body,data)
 select u.user_id,c.id,'upcoming_match_reminder','Upcoming championship match',c.name,
 jsonb_build_object('match_id',m.id,'kickoff_at',m.kickoff_at,'field',m.field)
 from public.championship_matches m join public.championships c on c.id=m.championship_id
 join public.championship_members u on u.championship_id=c.id and u.status='active'
 left join public.championship_preferences p on p.user_id=u.user_id
 where m.status='scheduled' and c.status in ('upcoming','active') and m.kickoff_at>=p_now and m.kickoff_at<=p_now+interval '1 hour'
 and coalesce((p.preferences->>'upcoming_match_reminder')::boolean,true)
 and not exists(select 1 from public.championship_notifications n where n.user_id=u.user_id and n.kind='upcoming_match_reminder' and n.data->>'match_id'=m.id::text and (n.data->>'kickoff_at')::timestamptz=m.kickoff_at);
 get diagnostics sent=row_count;return sent;
end $$;

create or replace function public.championship_rivalry(p_id uuid) returns jsonb language sql stable set search_path=public as $$
with pair as (
 select roster_id,name from championship_teams where championship_id=p_id
), history as (
 select c.* from championships c where championship_can_view(c.id)
 and (select count(*) from pair)=2 and (select count(distinct roster_id) from pair)=2
 and (select count(*) from championship_teams where championship_id=c.id)=2
 and (select count(*) from championship_teams t join pair p on p.roster_id=t.roster_id where t.championship_id=c.id)=2
), games as (
 select m.*,h.roster_id home_roster,a.roster_id away_roster,w.roster_id winner_roster from championship_matches m
 join history c on c.id=m.championship_id join championship_teams h on h.id=m.home_team_id join championship_teams a on a.id=m.away_team_id
 left join championship_teams w on w.id=m.winner_team_id where m.status in ('completed','forfeit')
), totals as (
 select p.roster_id,p.name,
 (select count(*) from history c join championship_teams w on w.id=c.winner_team_id where c.status='completed' and w.roster_id=p.roster_id) championships_won,
 (select count(*) from games) total_matches,
 (select count(*) from games where winner_roster=p.roster_id) wins,
 (select count(*) from games where winner_roster is null) draws,
 (select count(*) from games where winner_roster is not null and winner_roster<>p.roster_id) losses,
 coalesce((select sum(case when home_roster=p.roster_id then home_score else away_score end) from games),0) goals_for,
 coalesce((select sum(case when home_roster=p.roster_id then away_score else home_score end) from games),0) goals_against
 from pair p
)
select jsonb_build_object('teams',coalesce((select jsonb_agg(to_jsonb(t)||jsonb_build_object('titles',t.championships_won,'matches',t.total_matches,'goals',t.goals_for) order by name) from totals t),'[]'),
 'championships',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'winner_team_id',c.winner_team_id,'winner_name',w.name,'status',c.status,'format',c.format,'start_at',c.start_at) order by c.start_at desc nulls last,c.id) from history c left join championship_teams w on w.id=c.winner_team_id),'[]'))
$$;

revoke execute on function public.championship_join(text),public.championship_notification_feed(),public.championship_notification_command(text,jsonb),public.championship_send_reminders(timestamptz),public.championship_rivalry(uuid) from public,anon,authenticated;
grant execute on function public.championship_join(text),public.championship_notification_feed(),public.championship_notification_command(text,jsonb) to authenticated;

-- Restrict every newly created function before exposing the intentional RPCs.
do $$declare f record;begin
 for f in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'championship_%' loop
  execute format('revoke all on function %s from public,anon,authenticated',f.signature);
 end loop;
end$$;
grant execute on function public.championship_can_view(uuid),public.championship_can_organize(uuid),public.championship_state(uuid),public.championship_list() to anon,authenticated;
grant execute on function public.championship_can_score(uuid,uuid),public.championship_create(jsonb),public.championship_command(uuid,text,jsonb,uuid),public.championship_join(text),public.championship_notification_feed(),public.championship_notification_command(text,jsonb) to authenticated;
-- A private avatar remains private unless its owner deliberately publishes it in a visible championship.
create policy "Visible championship images" on storage.objects for select to anon,authenticated using (
 bucket_id='avatars' and (
 exists(select 1 from public.championships c where c.logo_path=storage.objects.name and public.championship_can_view(c.id))
 or exists(select 1 from public.championship_teams t where t.logo_path=storage.objects.name and public.championship_can_view(t.championship_id))
 or exists(select 1 from public.championship_players p where p.avatar_path=storage.objects.name and public.championship_can_view(p.championship_id))
 ));
-- Clients subscribe to inserts/updates and reload authoritative state on reconnect.
do $$declare t text;begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
  foreach t in array array['championships','championship_teams','championship_players','championship_matches','championship_events','championship_awards','championship_members','championship_notifications'] loop
   if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then execute format('alter publication supabase_realtime add table public.%I',t);end if;
  end loop;
 end if;
end$$;

create extension if not exists pg_cron;
select cron.schedule('championship-match-reminders','*/5 * * * *','select public.championship_send_reminders();');
notify pgrst,'reload schema';
commit;
