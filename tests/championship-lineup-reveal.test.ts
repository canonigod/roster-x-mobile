import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { championshipDb, identity } from "./championship-db.ts";

test("captains can pick a lineup without ratings, and scores reveal together after locked submissions", async () => {
  const db = await championshipDb();
  try {
    for (const file of [
      "20261208184013_shared_roster_roles.sql",
      "20261208190118_championship_lineup_reveal.sql",
    ]) {
      await db.exec(await readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8"));
    }
    const owner = "11111111-1111-1111-1111-111111111111";
    const captain = "22222222-2222-2222-2222-222222222222";
    const outsider = "33333333-3333-3333-3333-333333333333";
    await identity(db, owner);
    const { id: roster } = (await db.query<{ id: string }>(
      "insert into public.teams(owner_id,name,owner_emails) values ($1,'Test roster',array['organizer@example.test']) returning id",
      [owner],
    )).rows[0];
    const [first, second, third, fourth] = (await db.query<{ id: string }>(
      "insert into public.members(owner_id,team_id,name,rating) select $1,$2,'Player '||n,n from generate_series(1,4) n returning id",
      [owner, roster],
    )).rows.map(row => row.id);
    await db.exec("set role authenticated");
    const { result: created } = (await db.query<{ result: any }>(
      "select public.championship_create($1) result",
      [JSON.stringify({ name: "Lineup test", format: "single_final", teams: [
        { name: "Red", roster_id: roster, captain_id: captain, players: [] },
        { name: "Blue", roster_id: roster, players: [{ member_id: third }, { member_id: fourth }] },
      ] })],
    )).rows[0];
    const id = created.championship.id;
    const [red, blue] = created.teams.map((side: { id: string }) => side.id);
    const lineup = (...ids: string[]) => ids.map(member_id => ({ member_id }));
    const command = async (action: string, payload: Record<string, unknown>) => (
      await db.query<{ result: any }>("select public.championship_command($1,$2,$3,$4) result", [id, action, JSON.stringify(payload), randomUUID()])
    ).rows[0].result;
    const pool = (side: string) => db.query("select * from public.championship_captain_pool($1,$2)", [id, side]);

    assert.deepEqual(created.lineup_scores, {});
    await identity(db, captain, "player@example.test");
    assert.equal((await db.query("select rating from public.members where team_id=$1", [roster])).rows.length, 0);
    const available = (await pool(red)).rows;
    assert.equal(available.length, 4);
    assert.deepEqual(Object.keys(available[0]).sort(), ["id", "name", "role"]);
    assert.equal((await pool(blue)).rows.length, 0);
    await assert.rejects(command("submit_lineup", { team_id: blue }), /assigned captain/);
    await command("set_roster", { team_id: red, players: lineup(first, second) });
    const submitted = await command("submit_lineup", { team_id: red });
    assert.ok(submitted.teams.find((side: { id: string }) => side.id === red).lineup_submitted_at);
    assert.deepEqual(submitted.lineup_scores, {});
    assert.equal((await pool(red)).rows.length, 0);
    await assert.rejects(command("set_roster", { team_id: red, players: lineup(first) }), /locked/);

    await identity(db, owner);
    await assert.rejects(command("set_roster", { team_id: blue, players: lineup(first, fourth) }), /locked/);
    await assert.rejects(command("set_teams", { teams: [] }), /locked/);
    await assert.rejects(command("publish", {}), /Submit every active lineup/);
    await db.query("update public.members set rating=8 where id=$1", [first]);
    const reveal = await command("submit_lineup", { team_id: blue });
    assert.deepEqual(reveal.lineup_scores, { [red]: 3, [blue]: 7 });

    await identity(db, captain, "player@example.test");
    const state = async () => (await db.query<{ result: any }>("select public.championship_state($1) result", [id])).rows[0].result;
    assert.deepEqual((await state()).lineup_scores, reveal.lineup_scores);
    await assert.rejects(db.query("select * from app_private.championship_lineup_totals"), /permission denied/);
    await identity(db, owner);
    await command("update_settings", { privacy: "public" });
    await command("publish", {});
    await command("set_roster", { team_id: red, players: lineup(first), unlock_reason: "Player unavailable" });
    assert.deepEqual((await state()).lineup_scores, reveal.lineup_scores);
    await identity(db, outsider, "outsider@example.test");
    assert.equal((await pool(red)).rows.length, 0);
    assert.deepEqual((await state()).lineup_scores, {});
  } finally {
    await db.close();
  }
});
