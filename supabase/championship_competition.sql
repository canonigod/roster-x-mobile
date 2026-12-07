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
 if unresolved and exists(select 1 from championship_matches where championship_id=p_id and stage='knockout') then
  if exists(select 1 from championship_matches k where k.championship_id=p_id and k.stage='knockout' and (k.status not in ('scheduled','postponed','not_needed','canceled') or exists(select 1 from championship_events e where e.match_id=k.id and e.deleted_at is null))) then
   raise exception 'Group correction leaves qualification tied after knockout play has begun';
  end if;
  -- Unresolved qualification must never leave the previous qualifiers eligible to start.
  update championship_matches set home_team_id=null,away_team_id=null,winner_team_id=null,
   status=case when status='not_needed' then 'scheduled' else status end,
   version=version+1,updated_at=now()
  where championship_id=p_id and stage='knockout' and (home_team_id is not null or away_team_id is not null or winner_team_id is not null or status='not_needed');
 end if;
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
 -- Newly assigned knockout participants can have withdrawn while their source was a bye.
 for m in update championship_matches x set status='forfeit',forfeit_team_id=case when h.withdrawn then h.id else a.id end,
 home_score=case when h.withdrawn then 0 else coalesce((c.rules->>'forfeit_score')::int,3) end,
 away_score=case when a.withdrawn then 0 else coalesce((c.rules->>'forfeit_score')::int,3) end,
 completed_at=now(),clock_started_at=null,version=x.version+1,updated_at=now()
 from championship_teams h,championship_teams a
 where x.championship_id=p_id and x.home_team_id=h.id and x.away_team_id=a.id and h.withdrawn<>a.withdrawn and x.status in ('scheduled','postponed')
 returning x.* loop
 perform championship_validate_finish(m.id);changed:=true;
 end loop;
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
 if exists(with tally as (select sequence,sum(case when winner_team_id=winner then 1 else 0 end) over(order by sequence) wins from championship_matches where championship_id=p_id and status in ('completed','forfeit')),clinch as (select min(tally.sequence) seq from tally where tally.wins>=need) select 1 from championship_matches x cross join clinch where x.championship_id=p_id and x.sequence>clinch.seq and x.status='completed') then raise exception 'Correction would end the series before an already played later game';end if;
 if exists(select 1 from championship_matches where championship_id=p_id and status in ('first_half','second_half','halftime','extra_time','penalties','paused')) then raise exception 'Finish or correct the later live series game before changing the series winner';end if;
 update championship_matches set status='not_needed',version=version+1,updated_at=now() where championship_id=p_id and status in ('scheduled','postponed');
 -- A withdrawal settles only the necessary series games; later automatic forfeits were never played.
 with tally as (select sequence,sum(case when winner_team_id=winner then 1 else 0 end) over(order by sequence) wins from championship_matches where championship_id=p_id and status in ('completed','forfeit')),clinch as (select min(tally.sequence) seq from tally where tally.wins>=need)
 update championship_matches x set status='not_needed',winner_team_id=null,version=version+1,updated_at=now() from clinch where x.championship_id=p_id and x.sequence>clinch.seq and x.status='forfeit' and exists(select 1 from championship_teams t where t.id=x.forfeit_team_id and t.withdrawn);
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
