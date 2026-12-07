begin;
create or replace function public.championship_set_teams(p_id uuid,p_teams jsonb) returns void language plpgsql security definer set search_path='' as $$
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
  if nullif(trim(item->>'captain_email'),'') is not null then
   select id into captain from auth.users where lower(email)=lower(trim(item->>'captain_email')) and email_confirmed_at is not null;
   if captain is null then raise exception 'Invite this captain to create and verify an account first.';end if;
  end if;
  if captain is not null and not exists(select 1 from auth.users where id=captain) then raise exception 'Captain account not found.';end if;
  insert into public.championship_teams(id,championship_id,roster_id,name,color,logo_path,confirmed,seed,captain_id)
  values(tid,p_id,r.id,trim(item->>'name'),coalesce(item->>'color','#dc3626'),coalesce(nullif(item->>'logo_path',''),r.logo_path),coalesce((item->>'confirmed')::boolean,true),position,captain)
  on conflict(id) do update set name=excluded.name,color=excluded.color,logo_path=excluded.logo_path,confirmed=excluded.confirmed,seed=excluded.seed,captain_id=excluded.captain_id;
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

revoke all on function public.championship_set_teams(uuid,jsonb) from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
