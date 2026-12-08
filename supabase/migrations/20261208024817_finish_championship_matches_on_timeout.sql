begin;
do $$
declare
  definition text := pg_get_functiondef('public.championship_command(uuid,text,jsonb,uuid)'::regprocedure);
  old_guard text := 'if p_action=''record_event'' and m.status in (''completed'',''forfeit'') then';
  new_guard text := 'if p_action=''record_event'' and (m.status=''forfeit'' or (m.status=''completed'' and not isorg)) then';
begin
  if strpos(definition, old_guard) = 0 then
    raise exception 'Expected championship event guard was not found';
  end if;
  execute replace(definition, old_guard, new_guard);
end $$;

create function app_private.finish_expired_championship_matches() returns integer
language plpgsql set search_path='' as $$
declare
  candidate record;
  competition public.championships;
  match public.championship_matches;
  duration_seconds integer;
  previous_actor text := current_setting('request.jwt.claim.sub', true);
  finished integer := 0;
begin
  for candidate in
    select m.id, m.championship_id
    from public.championship_matches m
    join public.championships c on c.id=m.championship_id
    where m.status in ('first_half','second_half')
      and m.clock_started_at is not null
      and public.championship_elapsed(m) >= coalesce((c.rules->>'duration_minutes')::integer,40)*60
    order by m.clock_started_at
    limit 100
  loop
    begin
      -- Use the same lock order and official result checks as manual finishing.
      select * into competition from public.championships where id=candidate.championship_id for update skip locked;
      if not found then continue; end if;
      select * into match from public.championship_matches where id=candidate.id for update skip locked;
      if not found then continue; end if;
      duration_seconds := coalesce((competition.rules->>'duration_minutes')::integer,40)*60;
      if match.status not in ('first_half','second_half') or match.clock_started_at is null
        or public.championship_elapsed(match) < duration_seconds then continue; end if;
      perform set_config('request.jwt.claim.sub',competition.organizer_id::text,true);
      begin
        update public.championship_matches set clock_elapsed_seconds=duration_seconds,clock_started_at=null where id=match.id;
        perform public.championship_command(competition.id,'end_match',
          jsonb_build_object('match_id',match.id,'expected_version',match.version,'confirm',true,'automatic',true),gen_random_uuid());
        finished := finished + 1;
      exception when raise_exception then
        if sqlerrm not like 'A winner is required:%' then raise; end if;
        -- Regulation ended. Keep the fixture open for a decisive result.
        update public.championship_matches
        set status='paused',clock_elapsed_seconds=duration_seconds,clock_started_at=null,
            clock_resume_status='second_half',version=version+1,updated_at=now()
        where id=match.id;
      end;
    exception when others then
      raise warning 'Could not auto-finish championship match %: %',candidate.id,sqlerrm;
    end;
  end loop;
  perform set_config('request.jwt.claim.sub',coalesce(previous_actor,''),true);
  return finished;
end $$;
revoke all on function app_private.finish_expired_championship_matches() from public,anon,authenticated;
select cron.schedule('finish-championship-matches','* * * * *',
  'select app_private.finish_expired_championship_matches()');
commit;
