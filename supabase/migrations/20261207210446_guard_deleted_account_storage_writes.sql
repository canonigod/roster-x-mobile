-- Signed access tokens can outlive Auth account deletion. Check fresh account state
-- before Storage writes, including any future permissive UPDATE policy.
create schema if not exists app_private;
revoke all on schema app_private from public,anon;
grant usage on schema app_private to authenticated;
create function app_private.current_account_exists() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users where id=(select auth.uid()));
$$;
revoke all on function app_private.current_account_exists() from public,anon,authenticated;
grant execute on function app_private.current_account_exists() to authenticated;
create policy "Existing account avatar inserts" on storage.objects as restrictive
 for insert to authenticated
 with check (bucket_id<>'avatars' or (select app_private.current_account_exists()));
create policy "Existing account avatar updates" on storage.objects as restrictive
 for update to authenticated
 using (bucket_id<>'avatars' or (select app_private.current_account_exists()))
 with check (bucket_id<>'avatars' or (select app_private.current_account_exists()));
