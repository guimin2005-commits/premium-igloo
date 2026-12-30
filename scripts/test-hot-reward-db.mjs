// 📌 핫타임 참여 보상 시험(2026-12-31) — 세기 · 받기 · 두 번 받기 · 마감을 실제 함수로. 시험용 DB 에서만 돌고 끝나면 지운다.
//    사용 (저장소 루트에서): node scripts/test-hot-reward-db.mjs
import { registerHooks } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEST_DB = "premium_igloo_scratch_hotreward";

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
globalThis.mongoose = { conn: mg, promise: Promise.resolve(mg) }; // lib/mongodb 이 시험용 연결을 그대로 쓰게(실제 DB 로 붙지 않게)
await mg.connection.db.dropDatabase();
let ok = 0, bad = 0;
const test = async (name, fn) => { try { await fn(); ok++; console.log("✓", name); } catch (e) { bad++; console.log("✗", name, e.message); } };
const { claimHotReward, hotRewardState, hotPending, hotTodayPending, hotClaimEntry } = await import("@/lib/hotReward");
const { hotTimeEntries } = await import("@/lib/hotTime");
const { HOT_REWARDS } = await import("@/lib/hotRewardRules"); const stepOf = (min) => HOT_REWARDS["newyear-2027"].steps.find((s) => s.min === min).amount; // 양은 규칙에서 읽는다
const XpLog = (await import("@/models/XpLog")).default, UserXp = (await import("@/models/UserXp")).default, ExploreState = (await import("@/models/ExploreState")).default, WalletLog = (await import("@/models/WalletLog")).default;
const U = "u1", ID = "newyear-2027", T = (s) => RealDate.parse(s + "+09:00");
const setting = { hotTimes: [{ id: ID, name: "새해 핫타임", on: true, from: new RealDate(T("2027-01-01T00:00:00")).toISOString(), until: new RealDate(T("2027-01-08T00:00:00")).toISOString(), weekdayMult: 2, weekendMult: 2, time: null }] };
const entry = hotTimeEntries(setting)[0];
const at = (s) => { shift = T(s) - RealDate.now(); };
const log = (s, min) => XpLog.collection.insertOne({ userId: U, reason: "voice", sec: min * 60, amount: 1, createdAt: new RealDate(T(s)) });
const take = (ymd, min, hotId = ID) => claimHotReward({ userId: U, setting, hotId, ymd, min });
await log("2026-12-31T23:59:00", 300); await log("2027-01-01T00:20:00", 20); await log("2027-01-01T20:00:00", 45); await log("2027-01-02T10:00:00", 200); await log("2027-01-08T00:00:01", 500);
at("2027-01-02T12:00:00");
const st = await hotRewardState(U, entry);
await test("기간 밖 음성은 빼고 날마다 센다", () => { assert.equal(st.days["2026-12-31"], undefined); assert.equal(st.days["2027-01-01"].min, 65); assert.equal(st.days["2027-01-02"].min, 200); assert.equal(st.days["2027-01-08"], undefined); });
await test("받을 칸 6개(첫날 2 · 둘째 날 4)", () => assert.equal(hotPending(st), 6));
await test("오늘 받을 칸 4개", async () => assert.equal(await hotTodayPending(U, entry, 200), 4));
await test("시간이 모자라면 거절", async () => assert.equal((await take("2027-01-01", 120)).ok, false));
await test("없는 단계 · 없는 일정 거절", async () => { assert.equal((await take("2027-01-01", 45)).ok, false); assert.equal((await take("2027-01-01", 30, "x")).ok, false); });
await test("동시에 다섯 번 눌러도 빙옥은 한 번", async () => { const r = await Promise.all([1, 2, 3, 4, 5].map(() => take("2027-01-01", 60))); assert.equal(r.filter((x) => x.ok).length, 1); assert.equal((await UserXp.findOne({ userId: U }).lean()).point, stepOf(60)); assert.equal(await WalletLog.countDocuments({ userId: U, kind: "hot-time-point" }), 1); });
await test("연료가 들어간다", async () => { const { grantExploreFuel } = await import("@/lib/explore"); const a = (await grantExploreFuel(U, 1)).fuel; assert.equal((await take("2027-01-02", 120)).ok, true); const b = (await ExploreState.findOne({ userId: U }).lean()).fuel; assert.equal(b - a, 4); });
await test("연료가 99면 거절하고 기록은 안 남는다", async () => { await ExploreState.updateMany({ userId: U }, { $set: { fuel: 99 } }); assert.equal((await take("2027-01-02", 30)).ok, false); assert.equal((await hotRewardState(U, entry)).days["2027-01-02"].got.includes(30), false); });
await test("끝난 다음 날에도 받는다", async () => { at("2027-01-08T12:00:00"); assert.equal(hotClaimEntry(setting)?.id, ID); assert.equal((await take("2027-01-02", 180)).ok, true); });
await test("1월 9일부터는 거절", async () => { at("2027-01-09T00:00:01"); assert.equal(hotClaimEntry(setting), null); assert.equal((await take("2027-01-02", 60)).ok, false); });
await mg.connection.db.dropDatabase(); await mg.disconnect();
console.log(`${ok}개 통과 · ${bad}개 실패`); process.exit(bad ? 1 : 0);
