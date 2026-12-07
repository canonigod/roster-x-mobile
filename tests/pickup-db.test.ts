import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFile} from 'node:fs/promises';
test('shared pickup records enforce account isolation and deletion tombstones prevent legacy reimport',async()=>{
 const db=new PGlite();try{
 await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;grant usage on schema auth,public to authenticated;insert into auth.users values('11111111-1111-1111-1111-111111111111'),('22222222-2222-2222-2222-222222222222');");
 const sql=await readFile(new URL('../supabase/migrations/20261207031653_shared_pickup_matches.sql',import.meta.url),'utf8');await db.exec(sql.replace(/select cron\.schedule\([\s\S]*?\$job\$\);/,''));await db.exec(await readFile(new URL('../supabase/migrations/20261207032039_pickup_match_table_privileges.sql',import.meta.url),'utf8'));assert.equal((await db.query("select has_table_privilege('authenticated','public.pickup_matches','truncate') allowed")).rows[0].allowed,false);
 await db.exec("set role authenticated;select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);insert into public.pickup_matches(owner_id,match,expires_at) values(auth.uid(),'{\"teams\":[],\"players\":[]}',now()+interval '1 day');");
 assert.equal((await db.query('select * from public.pickup_matches')).rows.length,1);
 await db.exec("select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false)");assert.equal((await db.query('select * from public.pickup_matches')).rows.length,0);
 await assert.rejects(db.exec("insert into public.pickup_matches(owner_id) values('11111111-1111-1111-1111-111111111111')"),/row-level security/);
 await db.exec("select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);update public.pickup_matches set match=null,expires_at=null where owner_id=auth.uid();insert into public.pickup_matches(owner_id,match,expires_at) values(auth.uid(),'{\"teams\":[],\"players\":[]}',now()+interval '1 day') on conflict(owner_id) do nothing;");assert.equal((await db.query('select match from public.pickup_matches')).rows[0].match,null);
 }finally{await db.close();}
});
