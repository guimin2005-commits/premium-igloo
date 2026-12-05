// 📌 평생 활동 횟수 옮기기(bot/src/features/activityTotals.js) 실제 MongoDB 흐름 점검 — 시험용 DB "pi_acttotals_20261107" 에서만 돈다.
//    .env.local 의 MONGODB_URI 로 붙되 dbName 을 시험용으로 바꾼다(실사이트 DB 는 읽지도 쓰지도 않는다).
//    붙은 DB 이름이 시험용이 아니면 바로 끝내고, 끝나면(성공 · 실패 모두) 시험용 DB 를 지운 뒤 지워졌는지 확인한다.
//    사용 (저장소 루트에서): node scripts/test-activity-totals-db.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEST_DB = "pi_acttotals_20261107";
const line = fs.readFileSync(path.join(ROOT, ".env.local"), "utf8").split(/\r?\n/).find((l) => l.startsWith("MONGODB_URI="));
const uri = line.slice("MONGODB_URI=".length).trim().replace(/^["']|["']$/g, "");

// 봇 코드 그대로 — 봇의 mongoose(8)로 붙는다
const botRequire = createRequire(path.join(ROOT, "bot/package.json"));
const mongoose = botRequire("mongoose");
const { ActivityStat, UserXp } = await import(pathToFileURL(path.join(ROOT, "bot/src/db.js")).href);
const { rollupActivityTotals, rollCutOf } = await import(pathToFileURL(path.join(ROOT, "bot/src/features/activityTotals.js")).href);

let code = 0;
await mongoose.connect(uri, { dbName: TEST_DB, maxPoolSize: 2 });
const db = mongoose.connection.db;
if (db.databaseName !== TEST_DB) {
  console.error("시험용 DB 가 아닙니다:", db.databaseName);
  process.exit(1);
}

const NOW = Date.parse("2026-11-07T12:00:00+09:00");
const CUT = rollCutOf(NOW);
const row = (u, d, h, k, n, ch = "c") => ({ u, d, h, k, ch, pc: "", n });
try {
  assert.equal(CUT, "2026-11-04");
  await UserXp.create([{ userId: "a" }, { userId: "b" }, { userId: "c", actRolledDay: "2026-11-02", msgTotal: 100, reactedTotal: 5, dawnTotal: 1 }]);
  await ActivityStat.insertMany([
    row("a", "2026-10-03", 4, "msg", 10), // 새벽
    row("a", "2026-10-03", 12, "msg", 20),
    row("a", "2026-11-04", 12, "reacted", 3), // 옮기는 끝 날
    row("a", "2026-11-05", 5, "msg", 7), // 아직 안 옮김
    row("a", "2026-10-03", 12, "reply", 99), // 다른 종류는 안 셈
    row("c", "2026-11-02", 12, "msg", 50), // 이미 옮긴 날
    row("c", "2026-11-03", 5, "msg", 2),
  ]);

  const first = await rollupActivityTotals(NOW);
  assert.equal(first.cut, CUT);
  const get = (id) => UserXp.findOne({ userId: id }).lean();
  let a = await get("a");
  assert.deepEqual([a.msgTotal, a.reactedTotal, a.dawnTotal, a.actRolledDay], [30, 3, 10, CUT]);
  const b = await get("b");
  assert.deepEqual([b.msgTotal, b.actRolledDay], [0, CUT]); // 기록 없는 사람은 날짜만
  const c = await get("c");
  assert.deepEqual([c.msgTotal, c.reactedTotal, c.dawnTotal, c.actRolledDay], [102, 5, 3, CUT]); // 이미 옮긴 날은 다시 안 더함

  // 다시 돌아도 그대로
  const again = await rollupActivityTotals(NOW);
  assert.equal(again.moved, 0);
  a = await get("a");
  assert.equal(a.msgTotal, 30);

  // 다음 날 — 이어서 하루치만
  const next = await rollupActivityTotals(NOW + 86400000);
  assert.equal(next.cut, "2026-11-05");
  a = await get("a");
  assert.deepEqual([a.msgTotal, a.dawnTotal, a.actRolledDay], [37, 17, "2026-11-05"]);

  // 같은 판단으로 두 번 써도(겹쳐 돈 경우) 한 번만 — 조건부 쓰기가 막는다
  await ActivityStat.create(row("a", "2026-11-06", 12, "msg", 1));
  const both = await Promise.all([rollupActivityTotals(NOW + 2 * 86400000), rollupActivityTotals(NOW + 2 * 86400000)]);
  a = await get("a");
  assert.equal(a.msgTotal, 38, JSON.stringify(both));
  console.log("ok — 옮기기 · 다시 돌기 · 이어서 · 겹쳐 돌기 모두 맞음");
} catch (e) {
  code = 1;
  console.error("FAIL", e?.message || e);
} finally {
  await db.dropDatabase();
  const left = (await db.admin().listDatabases()).databases.some((d) => d.name === TEST_DB);
  console.log(left ? "⚠ 시험용 DB 가 남아 있음" : "시험용 DB 지움 확인");
  await mongoose.disconnect();
  process.exit(code);
}
