begin;
-- Runs in the Auth deletion transaction; API clients cannot invoke this cleanup.
create or replace function public.cleanup_deleted_account() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 delete from public.championships where organizer_id=old.id;
 update public.championship_events set actor_id=null where actor_id=old.id;
 update public.championship_activity set actor_id=null where actor_id=old.id;
 update public.championship_invitations set created_by=null where created_by=old.id;
 update public.championship_invitations set email=null,status='revoked' where lower(email)=lower(old.email);
 -- Email-based co-owner access must not survive account recreation.
 update public.teams t set owner_emails=coalesce(
  (select array_agg(address) from unnest(t.owner_emails) address where lower(trim(address))<>lower(old.email)),
  array[coalesce(nullif((select email from auth.users where id=t.owner_id),''),t.owner_id::text||'@account.invalid')]
 ) where t.owner_id<>old.id and exists(select 1 from unnest(t.owner_emails) address where lower(trim(address))=lower(old.email));
 -- Keep other organizers' historical results while removing personal identity.
 update public.championship_players set name='Deleted player',avatar_path=null,account_id=null where account_id=old.id or member_id in (select m.id from public.members m where m.owner_id=old.id);
 return old;
end $$;
revoke all on function public.cleanup_deleted_account() from public,anon,authenticated;
drop trigger if exists cleanup_deleted_account on auth.users;
create trigger cleanup_deleted_account before delete on auth.users for each row execute function public.cleanup_deleted_account();
commit;
