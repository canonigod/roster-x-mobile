begin;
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

revoke all on function public.championship_command(uuid,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.championship_command(uuid,text,jsonb,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
