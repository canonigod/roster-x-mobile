begin;
revoke all on public.pickup_matches from anon,authenticated;
grant select,insert,update on public.pickup_matches to authenticated;
commit;
