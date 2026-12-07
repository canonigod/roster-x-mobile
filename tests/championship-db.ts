import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
export async function championshipDb() {
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema storage;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz default now());
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create function storage.foldername(text) returns text[] language sql immutable as $$select (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1]$$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;
 grant usage on schema public,auth,storage to anon,authenticated;grant select,insert,update,delete on storage.objects to authenticated;
 insert into auth.users(id,email) values('11111111-1111-1111-1111-111111111111','organizer@example.test'),('22222222-2222-2222-2222-222222222222','player@example.test'),('33333333-3333-3333-3333-333333333333','outsider@example.test');`);
 for(const file of ['schema.sql','migrations/20261206034202_multiple_rosters_unassigned_players.sql','championship_foundation.sql','championship_competition.sql','championship_commands.sql','championship_notifications.sql','championship_platform.sql','championship_seasons.sql']) {
  try {await db.exec(await readFile(new URL(`../supabase/${file}`,import.meta.url),'utf8'));}
  catch(e){await db.close();throw e;}
 }
 return db;
}
export async function identity(db:PGlite,user='11111111-1111-1111-1111-111111111111',email='organizer@example.test') {
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[user,JSON.stringify({email})]);
}
