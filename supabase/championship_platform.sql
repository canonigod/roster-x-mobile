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
