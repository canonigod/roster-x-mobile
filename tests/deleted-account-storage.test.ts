import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { championshipDb, identity } from './championship-db.ts';
test('expired account UID cannot insert or replace avatars with a still-valid access token',async()=>{
 const db=await championshipDb();try{
 const owner='11111111-1111-1111-1111-111111111111',other='22222222-2222-2222-2222-222222222222';
 await db.exec(await readFile(new URL('../supabase/migrations/20261207210446_guard_deleted_account_storage_writes.sql',import.meta.url),'utf8'));
 // Production has no UPDATE policy today; ensure a future owner-upsert policy
 // cannot accidentally allow a deleted account to replace residual objects.
 await db.exec(`create policy test_owner_upsert on storage.objects for update to authenticated using ((storage.foldername(name))[1]=auth.uid()::text) with check ((storage.foldername(name))[1]=auth.uid()::text)`);
 await identity(db,owner);await db.exec('set role authenticated');
 await db.query("insert into storage.objects(bucket_id,name) values('avatars',$1)",[`${owner}/before.jpg`]);
 await db.query("update storage.objects set name=$1 where name=$2",[`${owner}/updated.jpg`,`${owner}/before.jpg`]);
 await assert.rejects(()=>db.query("insert into storage.objects(bucket_id,name) values('avatars',$1)",[`${other}/other.jpg`]),/row-level security/);
 await db.exec('reset role');await db.query('delete from auth.users where id=$1',[owner]);
 // Keep auth.uid() unchanged to model a cryptographically valid stale JWT.
 await db.exec('set role authenticated');
 await assert.rejects(()=>db.query("insert into storage.objects(bucket_id,name) values('avatars',$1)",[`${owner}/after.jpg`]),/row-level security/);
 assert.deepEqual((await db.query("update storage.objects set name=$1 where name=$2 returning name",[`${owner}/replaced.jpg`,`${owner}/updated.jpg`])).rows,[]);
 await db.exec('reset role');assert.equal((await db.query<{name:string}>('select name from storage.objects')).rows[0].name,`${owner}/updated.jpg`);
 await identity(db,other);await db.exec('set role authenticated');await db.query("insert into storage.objects(bucket_id,name) values('avatars',$1)",[`${other}/valid.jpg`]);
 }finally{await db.close();}
});
