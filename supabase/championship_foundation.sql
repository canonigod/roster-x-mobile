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
