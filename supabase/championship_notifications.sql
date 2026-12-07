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
