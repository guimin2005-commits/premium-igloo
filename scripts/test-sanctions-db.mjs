// 📌 관리 › 제재(app/api/admin/sanctions · users/xp-stop · users/voice-stop · lib/sanctions.js · 서포터즈 평가 셈) · 제재 중 첫 확인 시간(lib/afkCheck.js ↔ bot/src/features/afkCheck.js) 시험.
//    시험용 DB "pi_sanctionstest_20261013" 에서만 돈다(실사이트 DB 는 읽지도 쓰지도 않는다). 끝나면 지운다.
//    사용 (저장소 루트에서): node scripts/test-sanctions-db.mjs
import { registerHooks } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEST_DB = "pi_sanctionstest_20261013";
const MOCKS = {
  "/lib/mongodb.js": "export async function connectToDatabase() { return globalThis.__testMongoose; }",
  "/lib/apiAuth.js": "export async function denyIfNotAdmin() { return null; } export async function requireAdmin() { return { session: null, name: 'test', userId: '' }; } export const getSession = async () => null;",
};
registerHooks({
  resolve(specifier, context, nextResolve) {
    const spec = specifier.startsWith("@/") ? pathToFileURL(path.join(ROOT, specifier.slice(2))).href : specifier;
    let r;
    try { r = nextResolve(spec, context); } catch (e) {
      if (e?.code !== "ERR_MODULE_NOT_FOUND" && e?.code !== "ERR_UNSUPPORTED_DIR_IMPORT") throw e;
      for (const ext of [".js", "/index.js"]) { try { r = nextResolve(spec + ext, context); break; } catch { /* 다음 */ } }
      if (!r) throw e;
    }
    const hit = Object.keys(MOCKS).find((k) => r.url.replace(/\\/g, "/").endsWith(k));
    if (hit) return { url: `data:text/javascript,${encodeURIComponent(MOCKS[hit])}`, format: "module", shortCircuit: true };
    return r;
  },
});
const readUri = () => {
  for (const line of fs.readFileSync(path.join(ROOT, ".env.local"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?MONGODB_URI\s*=\s*(.*)$/);
    if (m) { let v = m[1].trim(); if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1); return v; }
  }
  return "";
};

let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log(`  ok   ${name}`); } catch (e) { fail++; console.log(`  FAIL ${name}\n       ${String(e?.message || e).split("\n").slice(0, 6).join("\n       ")}`); } };

// ── 사이트 · 봇 같은 식(DB 없이)
const L = await import("../lib/afkCheck.js");
await t("제재 중 첫 확인 — 30 → 25 → 20 → 15 → 10 → 10(바닥)", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map((n) => L.afkSanctionWaitMin(30, n)), [30, 25, 20, 15, 10, 10, 10]);
  assert.equal(L.afkSanctionWaitMin(8, 3), 8, "기본이 10분보다 짧으면 그 값이 바닥");
  assert.equal(L.afkSanctionWaitMin(undefined, 0), 30, "설정 없음 → 30분");
});
await t("24시간 안 반복 — 첫 확인 혼자 15 → 10(바닥) · 마이크 끔 30 → 25 → 20 → 15 → 10(바닥)", () => {
  const S = { afkCheckFirstMin: 15, afkCheckMutedMin: 30, afkCheckSanctionMin: 30 };
  assert.deepEqual([0, 1, 2, 5].map((n) => L.afkFirstMin(S, "alone", null, n)), [15, 10, 10, 10]);
  assert.deepEqual([0, 1, 2, 3, 4, 9].map((n) => L.afkFirstMin(S, "muted", null, n)), [30, 25, 20, 15, 10, 10]);
  assert.equal(L.afkFirstMin(S, "alone", null), 15, "횟수를 안 주면 예전 그대로");
  assert.equal(L.afkFirstMin(S, "muted", 1, 3), 15, "제재 중 25분 · 반복 15분 → 짧은 쪽");
  assert.equal(L.afkFirstMin(S, "muted", 4, 1), 10, "제재 중 10분 · 반복 25분 → 짧은 쪽");
  assert.equal(L.afkFirstMin({ afkCheckFirstMin: 6 }, "alone", null, 3), 6, "기본이 10분보다 짧으면 그 값이 바닥");
});
await t("24시간 안 반복 — 응답 시간 5 → 4 → 3 → 2(바닥)", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 9].map((n) => L.afkReplyMin({ afkCheckReplyMin: 5 }, n)), [5, 4, 3, 2, 2, 2]);
  assert.equal(L.afkReplyMin({}, 0), 5, "설정 없음 → 5분");
  assert.equal(L.afkReplyMin({ afkCheckReplyMin: 1 }, 3), 1, "기본이 2분보다 짧으면 그 값이 바닥");
});
await t("24시간 안 이동 횟수 — 24시간이 지난 것은 빼고, 관리자가 횟수를 지우면 0", () => {
  const now = Date.now(), H = 3600e3, times = [now - 30 * H, now - 24 * H, now - 23 * H, now - H];
  assert.equal(L.afkRecentMoves(times, 11, now), 2);
  assert.equal(L.afkRecentMoves(times, 0, now), 0, "횟수 지우기 → 0");
  assert.equal(L.afkRecentMoves(times, 1, now), 1, "지운 뒤 다시 한 번 옮겨짐 → 1");
  assert.equal(L.afkRecentMoves(times, null, now), 2, "XP 기록이 없는 사람은 기록 수대로");
  assert.equal(L.afkRecentMoves(undefined, 3, now), 0);
});
await t("봇 afkCheck.js 의 식이 사이트와 글자 그대로 같다", () => {
  const body = (src) => ["afkSanctionWaitMin", "afkFirstMin", "afkReplyMin", "afkRecentMoves"].map((n) => {
    const a = src.indexOf(`export function ${n}(`);
    assert.ok(a >= 0, n);
    return src.slice(a, src.indexOf("\n}", a) + 2).replace(/\r/g, "");
  }).join("\n");
  const site = fs.readFileSync(path.join(ROOT, "lib/afkCheck.js"), "utf8");
  const bot = fs.readFileSync(path.join(ROOT, "bot/src/features/afkCheck.js"), "utf8");
  assert.equal(body(bot), body(site));
  for (const k of ["SANCTION_STEP_MIN = 5", "SANCTION_FLOOR_MIN = 10", "REPEAT_HOURS = 24", "REPLY_STEP_MIN = 1", "REPLY_FLOOR_MIN = 2"]) assert.ok(site.includes(k) && bot.includes(k), k);
});
await t("봇 · 사이트 UserXp 칸 · AfkLog 칸이 같다", () => {
  const site = fs.readFileSync(path.join(ROOT, "models/UserXp.js"), "utf8") + fs.readFileSync(path.join(ROOT, "models/AfkLog.js"), "utf8");
  const bot = fs.readFileSync(path.join(ROOT, "bot/src/db.js"), "utf8");
  for (const k of ["afkMoves: { type: Number, default: 0 }", "afkSanctionMoves: { type: Number, default: 0 }", "afkMovedAt: { type: Date, default: null }",
    "sanctioned: { type: Boolean, default: false }", "waitMin: { type: Number, default: 0 }", "nextWaitMin: { type: Number, default: 0 }", "expires: 60 * 60 * 24 * 365"]) {
    assert.ok(site.includes(k), "사이트 " + k);
    assert.ok(bot.includes(k), "봇 " + k);
  }
});

// ── 라우트(시험용 DB)
const mongoose = (await import("mongoose")).default;
globalThis.__testMongoose = mongoose;
const conn = mongoose.connection;
const guard = () => { if (conn?.db?.databaseName !== TEST_DB) throw new Error(`⛔ 붙은 DB 가 ${TEST_DB} 가 아님`); };
const uri = readUri();
if (!uri) { console.error(".env.local 에 MONGODB_URI 가 없습니다."); process.exit(2); }
await mongoose.connect(uri, { dbName: TEST_DB, serverSelectionTimeoutMS: 20000 });
try {
  guard();
  const UserXp = (await import("../models/UserXp.js")).default;
  const AfkLog = (await import("../models/AfkLog.js")).default;
  const BotSetting = (await import("../models/BotSetting.js")).default;
  const now = Date.now(), H = 3600e3;
  await BotSetting.collection.insertOne({ key: "main", afkCheckSanctionMin: 30, afkCheckFirstMin: 60, afkCheckReplyMin: 5, afkCheckOn: true });
  await UserXp.collection.insertMany([
    { userId: "100000000000000001", displayName: "서냥", username: "suj03", voiceXpOff: false, xpStopFrom: new Date(now - 30 * H), xpStopUntil: new Date(now - 2 * H), xpStopBy: "elahw.06", xpStopReason: "도배", afkMoves: 3, afkSanctionMoves: 3, afkMovedAt: new Date(now - H) },
    { userId: "100000000000000002", displayName: "정지", username: "stop", voiceXpOff: true, voiceXpOffAt: new Date(now - 5 * H), voiceXpOffBy: "elahw.06", xpStopUntil: null },
    { userId: "100000000000000003", displayName: "예약", username: "resv", xpStopFrom: new Date(now + 5 * H), xpStopUntil: new Date(now + 50 * H) },
    { userId: "100000000000000004", displayName: "일반", username: "norm", afkMoves: 2, afkSanctionMoves: 0, afkMovedAt: new Date(now - 3 * H) },
    { userId: "100000000000000005", displayName: "깨끗", username: "clean" },
  ]);
  await AfkLog.insertMany([
    { userId: "100000000000000001", displayName: "서냥", channelName: "수다방", sanctioned: true, waitMin: 20, moves: 3, sanctionMoves: 3, nextWaitMin: 15, createdAt: new Date(now - H) },
    { userId: "100000000000000004", displayName: "일반", channelName: "게임방", sanctioned: false, waitMin: 60, moves: 2, sanctionMoves: 0, nextWaitMin: 60, createdAt: new Date(now - 3 * H) },
  ]);
  const Sanction = (await import("../models/Sanction.js")).default;
  const { GET, POST, PATCH, DELETE } = await import("../app/api/admin/sanctions/route.js");
  const xpStop = (await import("../app/api/admin/users/xp-stop/route.js")).POST;
  const voiceStop = (await import("../app/api/admin/users/voice-stop/route.js")).POST;
  const { listSanctions } = await import("../lib/supporterSanctions.js");
  const { getEvalAuto } = await import("../lib/supporters.js");
  const url = "http://localhost/api/admin/sanctions";
  const get = async (qs = "") => { guard(); const r = await GET(new Request(url + qs)); const j = await r.json(); assert.equal(r.status, 200, JSON.stringify(j)); return j.data; };
  const send = async (fn, method, body, qs = "") => { guard(); const r = await fn(new Request(url + qs, { method, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, ...(await r.json()) }; };
  const post = (body) => send(POST, "POST", body);
  const [A, B, C, D, E] = [1, 2, 3, 4, 5].map((n) => `10000000000000000${n}`);
  const brief = (rows) => rows.map((r) => `${r.name} ${r.kind} ${r.state}`);

  await t("목록 — 기록이 없던 레벨 제재도 UserXp 에서 줄이 된다(끝났지만 해제 안 함 · 정지 · 예약)", async () => {
    const d = await get();
    assert.deepEqual(brief(d.live), ["예약 xpstop reserved", "정지 voice on", "서냥 xpstop ended"]);
    assert.ok(d.live.every((r) => r.active));
    assert.deepEqual(d.past, []);
    assert.equal(d.next, "");
    assert.equal(d.live[2].reason, "도배");
    assert.equal(d.live[2].id, `xpstop:${A}`);
  });
  await t("한 유저 — 다음 첫 확인 · 이동 기록 · 제재 기록", async () => {
    const d = await get(`?userId=${A}`);
    assert.equal(d.user.nextWaitMin, 15, "3회 → 15분");
    assert.equal(d.user.xpStop.status, "ended");
    assert.equal(d.logs.length, 1);
    assert.deepEqual(brief(d.mod), ["서냥 xpstop ended"]);
    assert.equal(d.rule.floorMin, 10);
    assert.deepEqual([d.user.recentMoves, d.user.replyMin], [1, 4], "24시간 안 1회 → 응답 4분");
    const n = (await get(`?userId=${D}`)).user;
    assert.deepEqual([n.recentMoves, n.nextWaitMin, n.nextWaitMutedMin, n.replyMin], [1, 55, 25, 4], "제재 중이 아니어도 24시간 안에 옮겨졌으면 줄어든다");
    const c = (await get(`?userId=${E}`)).user;
    assert.deepEqual([c.recentMoves, c.nextWaitMin, c.nextWaitMutedMin, c.replyMin], [0, 60, 30, 5]);
    assert.equal((await get(`?userId=${E}`)).mod.length, 0);
  });
  await t("서포터즈에게 보이기 — 줄만 있던 제재는 이때 기록이 되고 id 가 바뀐다, 다시 눌러도 한 줄", async () => {
    const r = await send(PATCH, "PATCH", { id: `xpstop:${A}`, visible: true });
    assert.equal(r.status, 200, JSON.stringify(r));
    assert.ok(mongoose.isValidObjectId(r.data.id));
    const again = await send(PATCH, "PATCH", { id: `xpstop:${A}`, visible: true });
    assert.equal(again.data.id, r.data.id);
    assert.equal(await Sanction.countDocuments({}), 1);
    const live = (await get()).live;
    assert.equal(live.length, 3, "줄이 겹치지 않는다");
    assert.equal(live.find((x) => x.userId === A).visible, true);
    const pub = await listSanctions({ limit: 50 });
    assert.deepEqual(pub.map((p) => [p.name, p.action, p.status]), [["서냥", "xpstop", "off"]]);
    assert.equal((await send(PATCH, "PATCH", { id: "없음", visible: true })).status, 404);
    assert.equal((await send(PATCH, "PATCH", { id: r.data.id })).status, 400);
  });
  await t("XP 획득 중단 해제 — 기록은 「끝남」으로 남고 제재 중에서 빠진다", async () => {
    const r = await send(xpStop, "POST", { userId: A, on: false });
    assert.equal(r.status, 200, JSON.stringify(r));
    const d = await get();
    assert.deepEqual(brief(d.live), ["예약 xpstop reserved", "정지 voice on"]);
    assert.deepEqual(brief(d.past), ["서냥 xpstop over"]);
    assert.equal(d.past[0].liftedBy, "test");
    assert.equal((await UserXp.findOne({ userId: A }).lean()).xpStopUntil, null);
  });
  await t("XP 획득 중단 걸기 — 다시 걸면 앞 줄은 해제, 새 줄 하나만 진행", async () => {
    const a = await send(xpStop, "POST", { userId: D, on: true, from: "now", days: 3, reason: "첫 번째" });
    assert.ok(mongoose.isValidObjectId(a.data.sanctionId));
    await send(xpStop, "POST", { userId: D, on: true, from: "now", days: 5, reason: "두 번째" });
    const d = await get(`?userId=${D}`);
    assert.deepEqual(d.mod.map((m) => [m.reason, m.state]), [["두 번째", "on"], ["첫 번째", "lifted"]]);
    await send(xpStop, "POST", { userId: D, on: false });
    assert.deepEqual((await get(`?userId=${D}`)).mod.map((m) => m.state), ["lifted", "lifted"]);
  });
  await t("음성 XP 정지 — 기록 없던 옛 정지를 풀면 해제한 줄로 남는다", async () => {
    await send(voiceStop, "POST", { userId: B, off: false });
    const d = await get(`?userId=${B}`);
    assert.deepEqual(brief(d.mod), ["정지 voice lifted"]);
    assert.equal(d.user.voiceOff, null);
    const on = await send(voiceStop, "POST", { userId: B, off: true, reason: "잠수" });
    assert.ok(mongoose.isValidObjectId(on.data.sanctionId));
    assert.deepEqual((await get(`?userId=${B}`)).mod.map((m) => [m.reason, m.state]), [["잠수", "on"], ["", "lifted"]]);
    await send(voiceStop, "POST", { userId: B, off: false });
  });
  await t("기록만 — 시작 시각 그대로, 디스코드 조치 없이. 타임아웃은 지난 줄 · 차단은 제재 중", async () => {
    const to = await post({ userId: E, action: "timeout", record: true, from: "2026-11-08T03:30:00+09:00", minutes: 3 * 1440, reason: "허가 없는 홍보글" });
    assert.equal(to.status, 200, JSON.stringify(to));
    assert.equal(to.data.sanction.from, "2026-11-07T18:30:00.000Z");
    assert.equal(to.data.sanction.until, "2026-11-10T18:30:00.000Z");
    const ban = await post({ userId: C, action: "ban", record: true, from: "2026-11-13T19:27:00+09:00", reason: "음란물 유포", visible: true });
    assert.equal(ban.status, 200, JSON.stringify(ban));
    const d = await get();
    const b = d.live.find((r) => r.kind === "ban");
    assert.deepEqual([b.userId, b.record, b.visible, b.state, b.notice.sent], [C, true, true, "on", false]);
    assert.equal(d.past.find((r) => r.kind === "timeout").state, "over");
    for (const bad of [{ from: "" }, { from: new Date(now + 5 * H).toISOString() }, { from: "2019-01-01T00:00:00Z" }, { action: "vcban", days: 1, from: "2026-11-08T03:30:00+09:00" }, { reason: "" }]) {
      assert.equal((await post({ userId: E, action: "warn", record: true, reason: "r", from: "2026-11-08T03:30:00+09:00", ...bad })).status, 400, JSON.stringify(bad));
    }
  });
  await t("경고 · 음성채널 제재 — 걸고 풀기", async () => {
    assert.equal((await post({ userId: E, action: "warn", reason: "도배" })).status, 200);
    assert.equal((await post({ userId: E, action: "vcban", days: 0, reason: "금칙어" })).status, 200);
    assert.deepEqual((await get()).live.filter((r) => r.userId === E).map((r) => r.kind), ["vcban"]);
    assert.equal((await post({ userId: E, action: "unvcban" })).status, 200);
    const m = (await get(`?userId=${E}`)).mod;
    assert.deepEqual(m.map((r) => [r.kind, r.state]), [["vcban", "lifted"], ["warn", ""], ["timeout", "over"]]);
  });
  await t("서포터즈 평가 — 경고 · 타임아웃 셈, 레벨 · 음성채널 제재는 세지 않음, 해제한 차단은 빠짐", async () => {
    const dec = (await getEvalAuto([A, C, E], "2026-11"));
    assert.deepEqual([dec.get(E).warns, dec.get(E).timeouts, dec.get(E).removed], [0, 1, false]);
    assert.equal(dec.get(C).removed, true);
    assert.deepEqual([dec.get(A).warns, dec.get(A).timeouts, dec.get(A).removed], [0, 0, false]);
    await Sanction.updateOne({ userId: C, kind: "ban" }, { $set: { liftedAt: new Date() } });
    assert.equal((await getEvalAuto([C], "2026-11")).get(C).removed, false);
  });
  await t("지우기 — 「기록만」 줄만, 사이트가 건 제재는 404", async () => {
    const m = (await get(`?userId=${E}`)).mod;
    const only = m.find((r) => r.record), real = m.find((r) => r.kind === "warn");
    assert.equal((await send(DELETE, "DELETE", null, `?id=${only.id}`)).status, 200);
    assert.equal((await send(DELETE, "DELETE", null, `?id=${real.id}`)).status, 404);
    assert.equal((await send(DELETE, "DELETE", null, "?id=x")).status, 400);
    assert.equal((await get(`?userId=${E}`)).mod.length, m.length - 1);
  });
  await t("이어 읽기 — 300줄씩, 겹치거나 빠지지 않는다(같은 시각 포함)", async () => {
    await Sanction.deleteMany({});
    await Sanction.insertMany(Array.from({ length: 650 }, (_, i) => ({ userId: D, name: "일반", kind: "warn", from: new Date(now - Math.floor(i / 7) * H), reason: `r${i}`, by: "t" })));
    const seen = [];
    let d = await get();
    seen.push(...d.past);
    while (d.next) { d = await get(`?before=${encodeURIComponent(d.next)}`); assert.equal(d.live, undefined); seen.push(...d.past); }
    assert.equal(seen.length, 650);
    assert.equal(new Set(seen.map((r) => r.id)).size, 650);
  });
  await t("POST resetAfk — 횟수만 0 · 기록은 남음 · 잘못된 요청 400 · 없는 유저 404", async () => {
    assert.equal((await post({ userId: A, action: "resetAfk" })).status, 200);
    const u = await UserXp.findOne({ userId: A }).lean();
    assert.deepEqual([u.afkMoves, u.afkSanctionMoves], [0, 0]);
    assert.equal(await AfkLog.countDocuments({ userId: A }), 1);
    const a = (await get(`?userId=${A}`)).user; // 앞에서 XP 획득 중단을 풀었다 — 제재 중이 아니니 일반 값(혼자 60)
    assert.deepEqual([a.sanctioned, a.recentMoves, a.nextWaitMin, a.replyMin], [false, 0, 60, 5], "지우면 24시간 안 이동도 0 — 기록은 남아 있어도 처음 값");
    assert.equal((await post({ userId: "abc", action: "resetAfk" })).status, 400);
    assert.equal((await post({ userId: A, action: "x" })).status, 400);
    assert.equal((await post({ userId: "199999999999999999", action: "resetAfk" })).status, 404);
  });
} catch (e) {
  fail++;
  console.log("FAIL (준비 중)", e);
} finally {
  try { guard(); await conn.db.dropDatabase(); console.log("시험용 DB 지움"); } catch (e) { console.log("⚠ 시험용 DB 지우기 실패:", e?.message); }
  await mongoose.disconnect().catch(() => {});
}
console.log(`\n${pass} 통과 · ${fail} 실패`);
process.exit(fail ? 1 : 0);
