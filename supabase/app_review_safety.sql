-- Apply after championship foundation. All writes go through authenticated RPCs.
alter table public.championships add column if not exists moderation_hidden boolean not null default false;
create table public.app_user_blocks (
 blocker_id uuid not null references auth.users(id) on delete cascade,
 blocked_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(), primary key(blocker_id,blocked_id),check(blocker_id<>blocked_id)
);
create table public.app_content_reports (
 id uuid primary key default gen_random_uuid(), reporter_id uuid references auth.users(id) on delete cascade,
 championship_id uuid references public.championships(id) on delete set null,
 target_user_id uuid references auth.users(id) on delete set null,
 reason text not null check(reason in ('harassment','hate','sexual','violence','photo','spam','other')),
 details text not null default '' check(length(details)<=2000),status text not null default 'pending' check(status in ('pending','dismissed','hidden','restored')),
 created_at timestamptz not null default now(),resolved_at timestamptz
);
alter table public.app_user_blocks enable row level security;
alter table public.app_content_reports enable row level security;
create function public.app_is_moderator() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users where id=auth.uid() and raw_app_meta_data->>'role'='rosterx_moderator');
$$;
create policy own_blocks on public.app_user_blocks for select to authenticated using(blocker_id=(select auth.uid()));
create policy own_reports on public.app_content_reports for select to authenticated using(reporter_id=(select auth.uid()) or public.app_is_moderator());
revoke all on public.app_user_blocks,public.app_content_reports from anon,authenticated;
grant select on public.app_user_blocks,public.app_content_reports to authenticated;
create or replace function public.championship_can_view(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.championships c where c.id=p_id and
 (c.organizer_id=auth.uid() or (public.app_is_moderator() and exists(select 1 from public.app_content_reports r where r.championship_id=c.id)) or
 (not c.moderation_hidden and not exists(select 1 from public.app_user_blocks b where b.blocker_id=auth.uid() and b.blocked_id=c.organizer_id)
 and ((c.privacy='public' and c.status<>'draft') or exists(select 1 from public.championship_members m where m.championship_id=c.id and m.user_id=auth.uid() and m.status='active')))));
$$;
create function public.app_report_content(p_championship_id uuid,p_reason text,p_details text default '') returns uuid language plpgsql security definer set search_path='' as $$
declare target uuid;result uuid;begin
 if auth.uid() is null then raise exception 'Sign in to report content';end if;
 if not public.championship_can_view(p_championship_id) then raise exception 'Content unavailable';end if;
 select organizer_id into target from public.championships where id=p_championship_id;
 if target is null then raise exception 'Content unavailable';end if;
 insert into public.app_content_reports(reporter_id,championship_id,target_user_id,reason,details) values(auth.uid(),p_championship_id,target,p_reason,trim(coalesce(p_details,''))) returning id into result;return result;
end;$$;
create function public.app_block_organizer(p_user_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in to block an organizer';end if;
 if not exists(select 1 from public.championships c where c.organizer_id=p_user_id and public.championship_can_view(c.id)) then raise exception 'Organizer unavailable';end if;
 insert into public.app_user_blocks values(auth.uid(),p_user_id,now()) on conflict do nothing;
end;$$;
create function public.app_unblock_organizer(p_user_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin if auth.uid() is null then raise exception 'Sign in required';end if;
 delete from public.app_user_blocks where blocker_id=auth.uid() and blocked_id=p_user_id;end;$$;
create function public.app_safety_state() returns jsonb language plpgsql security definer set search_path='' as $$
begin if auth.uid() is null then raise exception 'Sign in required';end if;
 return jsonb_build_object('blocks',coalesce((select jsonb_agg(b) from public.app_user_blocks b where blocker_id=auth.uid()),'[]'::jsonb),'reports',coalesce((select jsonb_agg(r) from public.app_content_reports r where reporter_id=auth.uid()),'[]'::jsonb),'is_moderator',public.app_is_moderator(),'queue',case when public.app_is_moderator() then coalesce((select jsonb_agg(r) from public.app_content_reports r),'[]'::jsonb) else '[]'::jsonb end);
end;$$;
create function public.app_moderate_report(p_report_id uuid,p_action text) returns void language plpgsql security definer set search_path='' as $$
declare target uuid;begin
 if not public.app_is_moderator() then raise exception 'Moderator access required';end if;
 if p_action not in ('dismiss','hide','restore') then raise exception 'Invalid action';end if;
 select championship_id into target from public.app_content_reports where id=p_report_id for update;
 if not found then raise exception 'Report unavailable';end if;
 if p_action<>'dismiss' then update public.championships set moderation_hidden=(p_action='hide') where id=target;end if;
 update public.app_content_reports set status=case p_action when 'dismiss' then 'dismissed' when 'hide' then 'hidden' else 'restored' end,resolved_at=now() where id=p_report_id;
end;$$;
create function public.app_filter_public_content() returns trigger language plpgsql set search_path='' as $$
begin
 if TG_OP='UPDATE' and new.moderation_hidden is distinct from old.moderation_hidden and not public.app_is_moderator() then raise exception 'Moderator access required';end if;
 if new.privacy='public' and new.status<>'draft' and (new.name||' '||new.description) ~* '\m(fuck|shit|nigger|faggot|cunt)\M' then raise exception 'Please remove abusive language before publishing';end if;
 return new;end;$$;
create trigger app_filter_public_content before insert or update on public.championships for each row execute function public.app_filter_public_content();
revoke all on function public.app_is_moderator(),public.app_report_content(uuid,text,text),public.app_block_organizer(uuid),public.app_unblock_organizer(uuid),public.app_safety_state(),public.app_moderate_report(uuid,text),public.app_filter_public_content() from public,anon,authenticated;
grant execute on function public.app_is_moderator() to anon,authenticated;
grant execute on function public.app_report_content(uuid,text,text),public.app_block_organizer(uuid),public.app_unblock_organizer(uuid),public.app_safety_state(),public.app_moderate_report(uuid,text) to authenticated;
