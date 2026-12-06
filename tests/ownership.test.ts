import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

// Real PostgreSQL RLS evaluation; only Supabase's platform schemas are stubbed.
test("database policies isolate accounts and allow only invited co-owners to manage the same players", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select current_setting('request.jwt.claims',true)::jsonb $$;
    create function storage.foldername(text) returns text[] language sql immutable as $$ select (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1] $$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant usage on schema public,auth,storage to authenticated,anon;
    grant select,insert,update,delete on storage.objects to authenticated;
    insert into auth.users values ('11111111-1111-1111-1111-111111111111'),('22222222-2222-2222-2222-222222222222'),('33333333-3333-3333-3333-333333333333');`);
    await db.exec(
      await readFile(
        new URL("../supabase/schema.sql", import.meta.url),
        "utf8",
      ),
    );
    await db.exec(await readFile(new URL("../supabase/migrations/20261206034202_multiple_rosters_unassigned_players.sql", import.meta.url), "utf8"));
    await db.exec("set role authenticated");
    async function identity(id: string, email: string) {
      await db.query(
        "select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",
        [id, JSON.stringify({ email })],
      );
    }
    const owner = "11111111-1111-1111-1111-111111111111",
      other = "22222222-2222-2222-2222-222222222222",
      invitee = "33333333-3333-3333-3333-333333333333";
    await identity(owner, "owner@test");
    const freePlayer = (await db.query<{id: string}>("insert into members(name,rating) values ('Free agent',6) returning id")).rows[0].id;
    for (let i=0; i<4; i++) await db.query("insert into teams(owner_id,name,owner_emails) values ($1,$2,array['owner@test'])",[owner,`Roster ${i}`]);
    const team = (
      await db.query<{ id: string }>(
        "insert into teams(owner_id,name,owner_emails) values ($1,'Regulars',array['owner@test','invited@test']) returning id",
        [owner],
      )
    ).rows[0].id;
    const member = (
      await db.query<{ id: string }>(
        "insert into members(team_id,name,rating) values ($1,'Alex',8) returning id",
        [team],
      )
    ).rows[0].id;
    await db.query("insert into profiles(id,name) values ($1,'Owner')", [
      owner,
    ]);
    await db.query(
      "insert into storage.objects(bucket_id,name) values ('avatars',$1)",
      [`${owner}/photo.jpg`],
    );
    await db.query("update members set avatar_path=$1 where id=$2", [
      `${owner}/photo.jpg`,
      member,
    ]);
    await assert.rejects(db.query("insert into teams(owner_id,name,owner_emails) values ($1,'Sixth',array['owner@test'])",[owner]), /up to five/);
    await db.query("update members set team_id=$1 where id=$2",[team,freePlayer]);
    await db.query("update members set team_id=null where id=$1",[freePlayer]);
    await db.query("delete from members where id=$1",[freePlayer]);
    await db.query("delete from teams where owner_id=$1 and id<>$2",[owner,team]);
    await identity(other, "other@test");
    assert.equal((await db.query("select * from teams")).rows.length, 0);
    assert.equal((await db.query("select * from members")).rows.length, 0);
    assert.equal((await db.query("select * from profiles")).rows.length, 0);
    assert.equal(
      (await db.query("select * from storage.objects")).rows.length,
      0,
    );
    await assert.rejects(
      db.query(
        "insert into members(team_id,name,rating) values ($1,'Intruder',8)",
        [team],
      ),
      /row-level security/,
    );
    await assert.rejects(
      db.query(
        "insert into storage.objects(bucket_id,name) values ('avatars',$1)",
        [`${owner}/attack.jpg`],
      ),
      /row-level security/,
    );
    const attackerTeam = (
      await db.query<{ id: string }>(
        "insert into teams(owner_id,name,owner_emails) values ($1,'Other team',array['other@test']) returning id",
        [other],
      )
    ).rows[0].id;
    await assert.rejects(
      db.query("update teams set logo_path=$1 where id=$2", [
        `${owner}/photo.jpg`,
        attackerTeam,
      ]),
      /own uploaded image/,
    );
    await assert.rejects(
      db.query(
        "insert into members(team_id,name,rating,avatar_path) values ($1,'Forged image',5,$2)",
        [attackerTeam, `${owner}/photo.jpg`],
      ),
      /own uploaded image/,
    );
    const privatePlayer=(await db.query<{id:string}>("insert into members(name,rating) values ('Unassigned private',5) returning id")).rows[0].id;
    await assert.rejects(db.query("update members set owner_id=$1 where id=$2",[owner,privatePlayer]), /ownership cannot be changed/);
    await assert.rejects(db.query("update members set team_id=$1 where id=$2",[team,privatePlayer]), /row-level security/);
    await db.query("update members set team_id=$1 where id=$2",[attackerTeam,privatePlayer]);
    await db.query("delete from teams where id=$1",[attackerTeam]);
    assert.equal((await db.query<{team_id:string|null}>("select team_id from members where id=$1",[privatePlayer])).rows[0].team_id,null);
    await identity(owner, "owner@test");
    assert.equal((await db.query("select * from members")).rows.length,1);
    await identity(invitee, "invited@test");
    assert.equal((await db.query("select * from teams")).rows.length, 1);
    assert.equal((await db.query("select * from members")).rows.length, 1);
    assert.equal(
      (await db.query("select * from storage.objects")).rows.length,
      1,
    );
    assert.equal((await db.query("select * from profiles")).rows.length, 0);
    assert.equal(
      (
        await db.query("update members set rating=7 where id=$1 returning id", [
          member,
        ])
      ).rows.length,
      1,
    );
    assert.equal(
      (
        await db.query(
          "update teams set owner_id=$1 where id=$2 returning id",
          [invitee, team],
        )
      ).rows.length,
      0,
    );
    const collaboratorPlayer=(await db.query<{id:string}>("insert into members(team_id,name,rating) values ($1,'Invited creation',6) returning id",[team])).rows[0].id;
    const detached=(await db.query<{owner_id:string}>("update members set team_id=null where id=$1 returning owner_id",[member])).rows[0];
    assert.equal(detached.owner_id,invitee);
    await identity(owner,"owner@test");
    await db.query("update teams set owner_emails=array['owner@test'] where id=$1",[team]);
    await identity(invitee,"invited@test");
    assert.equal((await db.query("select id from members where id=$1",[collaboratorPlayer])).rows.length,0);
    assert.equal((await db.query("delete from members where id=$1 returning id",[collaboratorPlayer])).rows.length,0);
    assert.equal((await db.query("select id from members where id=$1",[member])).rows.length,1);
    await db.exec("reset role; set role anon");
    await assert.rejects(
      db.query("select * from members"),
      /permission denied/,
    );
  } finally {
    await db.close();
  }
});
