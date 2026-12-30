// 📌 항행 중 초고속 전환 시험(2026-12-30) — 출발 → 도중 전환 → 도착을 실제 함수로 돌려 본다.
//    시험용 DB "premium_igloo_scratch_hyper" 에서만 돈다(실사이트 DB 는 읽지도 쓰지도 않는다). 끝나면 지운다.
//    사용 (저장소 루트에서): node scripts/test-explore-hyper-db.mjs
import { registerHooks } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEST_DB = "premium_igloo_scratch_hyper";

registerHooks({
  resolve(specifier, context, nextResolve) {
    const spec = specifier.startsWith("@/") ? pathToFileURL(path.join(ROOT, specifier.slice(2))).href : specifier;
    try {
      return nextResolve(spec, context);
    } catch (e) {
      if (e?.code !== "ERR_MODULE_NOT_FOUND" && e?.code !== "ERR_UNSUPPORTED_DIR_IMPORT") throw e;
      for (const ext of [".js", "/index.js"]) {
        try { return nextResolve(spec + ext, context); } catch { /* 다음 후보 */ }
      }
      throw e;
    }
  },
});

const RealDate = Date;
let shift = 0;
globalThis.Date = class Date extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + shift); }
  static now() { return RealDate.now() + shift; }
};
const pass = (min) => { shift += min * 60000; };
const uri = (fs.readFileSync(path.join(ROOT, ".env.local"), "utf8").match(/^\s*MONGODB_URI\s*=\s*(.*)$/m)?.[1] || "").trim().replace(/^["']|["']$/g, "");
if (!uri) { console.error("MONGODB_URI 가 없습니다."); process.exit(1); }
globalThis.fetch = async () => { throw new Error("시험 중에는 밖으로 나가지 않습니다"); };
process.env.DISCORD_BOT_TOKEN = "test"; process.env.DISCORD_GUILD_ID = "test"; process.env.MONGODB_URI = "test"; // 칸이 있어야 열리는 파일용 빈말

const mg = (await import("mongoose")).default;
await mg.connect(uri, { dbName: TEST_DB, maxPoolSize: 2 });
if (mg.connection.db.databaseName !== TEST_DB) { console.error("시험용 DB 가 아닙니다."); process.exit(1); }
await mg.connection.db.dropDatabase();
let ok = 0, bad = 0;
const test = async (name, fn) => {
  try { await fn(); ok++; console.log("  ✓", name); } catch (e) { bad++; console.log("  ✗", name, "\n     ", String(e?.stack || e).split("\n").slice(0, 5).join("\n      ")); }
};
try {
  const X = await import("@/lib/explore");
  const State = (await import("@/models/ExploreState")).default;
  await X.writeExploreConfig({ enabled: true, run: "t1", startsAt: null, endsAt: null, travel: { minPerFuel: 60, hyperExtra: 2, hyperDiv: 6 }, fuel: { tank: 12, regenMin: 0 }, craft: { silverTravel: 0, shadowXp: 0 }, weather: { good: 0, bad: 0 } });
  const who = (n) => ({ userId: "90000000000000000" + n, userName: "시험", isAdmin: false });
  const start = async (n, at, fuel = 12) => { await X.getExploreView(who(n)); await State.updateOne({ userId: who(n).userId }, { $set: { at, fuel, visited: ["base", "obs", "gem", "rogue", "moons", "dawn", "meteor", "eclipse", "crystal", "lens", "swirl"] } }); };
  const doc = (n) => State.findOne({ userId: who(n).userId }).lean();

  await test("항행 중이 아니면 거절", async () => {
    await start(1, "base");
    const r = await X.exploreHyper(who(1));
    assert.equal(r.ok, false); assert.equal(r.status, 409);
  });
  await test("도중에 바꾸면 연료 2칸 · 남은 시간 1/6 · 지나온 몫은 그대로", async () => {
    const m = await X.exploreMove({ ...who(1), to: "gem", mode: "base" });
    assert.ok(m.ok, m.error);
    const a = await doc(1), full = a.travel.endAt - a.travel.startAt;
    assert.equal(full, 120 * 60000); assert.equal(a.fuel, 10);
    pass(30); // 네 토막 가운데 한 토막
    const r = await X.exploreHyper(who(1));
    assert.ok(r.ok, r.error);
    const b = await doc(1), now = Date.now(), left = b.travel.endAt - now;
    assert.equal(b.fuel, 8); assert.equal(b.travel.mode, "hyper"); assert.equal(b.travel.cost, 4);
    assert.ok(Math.abs(left - 15 * 60000) < 5000, `남은 ${left}`);
    const p = (now - b.travel.startAt) / (b.travel.endAt - b.travel.startAt);
    assert.ok(Math.abs(p - 0.25) < 0.01, `진행 ${p}`);
    assert.equal(b.stats.fuelUsed, 4); assert.ok(Math.abs(b.stats.travelMs - 45 * 60000) < 5000, `항행 시간 ${b.stats.travelMs}`);
    assert.equal(r.view.travel.mode, "hyper"); assert.equal(r.view.fuel, 8); assert.equal(r.view.log[0].k, "hyper");
  });
  await test("한 번 더 누르면 거절 · 연료 그대로", async () => {
    const r = await X.exploreHyper(who(1));
    assert.equal(r.ok, false); assert.equal((await doc(1)).fuel, 8);
  });
  await test("줄어든 시각에 도착", async () => {
    pass(14); assert.ok((await X.getExploreView(who(1))).travel);
    pass(2); const v = await X.getExploreView(who(1));
    assert.equal(v.travel, null); assert.equal(v.at, "gem"); assert.equal(v.arrive.key, "gem");
  });
  await test("동시에 세 번 눌러도 연료는 한 번", async () => {
    await start(2, "base"); assert.ok((await X.exploreMove({ ...who(2), to: "gem", mode: "base" })).ok);
    const rs = await Promise.all([1, 2, 3].map(() => X.exploreHyper(who(2))));
    assert.equal(rs.filter((r) => r.ok).length, 1); assert.equal((await doc(2)).fuel, 8);
  });
  await test("연료가 모자라면 거절", async () => {
    await start(3, "base", 3); assert.ok((await X.exploreMove({ ...who(3), to: "gem", mode: "base" })).ok);
    const r = await X.exploreHyper(who(3));
    assert.equal(r.ok, false); assert.match(r.error, /연료/); const d = await doc(3); assert.equal(d.fuel, 1); assert.equal(d.travel.mode, "base");
  });
  await test("처음부터 초고속이면 거절", async () => {
    await start(4, "base"); assert.ok((await X.exploreMove({ ...who(4), to: "gem", mode: "hyper" })).ok);
    assert.equal((await X.exploreHyper(who(4))).ok, false);
  });
  await test("사건의 지평선으로 가는 길은 거절", async () => {
    await start(5, "swirl"); const m = await X.exploreMove({ ...who(5), to: "horizon", mode: "base" }); assert.ok(m.ok, m.error);
    const r = await X.exploreHyper(who(5)); assert.equal(r.ok, false); assert.equal(r.status, 400);
  });
  await test("휘어진 렌즈에서 떠난 길은 연료 1칸", async () => {
    await start(6, "lens"); assert.ok((await X.exploreMove({ ...who(6), to: "dawn", mode: "base" })).ok);
    const f = (await doc(6)).fuel; assert.ok((await X.exploreHyper(who(6))).ok); assert.equal(f - (await doc(6)).fuel, 1);
  });
  await test("1분도 안 남았으면 거절 · 도착 처리는 그대로 남음", async () => {
    await start(7, "base"); assert.ok((await X.exploreMove({ ...who(7), to: "obs", mode: "base" })).ok);
    pass(59.5); assert.equal((await X.exploreHyper(who(7))).ok, false);
    pass(1); assert.equal((await X.exploreHyper(who(7))).ok, false);
    assert.equal((await X.getExploreView(who(7))).arrive?.key, "obs");
  });
} finally {
  await mg.connection.db.dropDatabase();
  await mg.disconnect();
}
console.log(`\n${ok}개 통과 · ${bad}개 실패`);
process.exit(bad ? 1 : 0);
