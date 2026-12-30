// 📌 시즌 2 → 3 넘김 시험(2026-12-24) — 시계를 12/31 · 1/1 · 6/30 으로 돌려 봇(지급 · 결산)과 사이트(패스 조회)를 실제 함수로 돌려 본다.
//    시험용 DB "premium_igloo_scratch_season3" 에서만 돈다(실사이트 DB 는 읽지도 쓰지도 않는다). 끝나면 지운다. 봇을 켜지 않고 디스코드에도 묻지 않는다.
//    사용 (저장소 루트에서): node scripts/test-season3-db.mjs
import { registerHooks } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEST_DB = "premium_igloo_scratch_season3";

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

// ── 시계 — Date 를 통째로 밀어 둔다(문서 _id · createdAt 도 같은 시각으로 찍힌다)
const RealDate = Date;
let shift = 0;
globalThis.Date = class Date extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + shift); }
  static now() { return RealDate.now() + shift; }
};
const setClock = (kst) => { shift = RealDate.parse(`${kst}+09:00`) - RealDate.now(); };

const uri = (fs.readFileSync(path.join(ROOT, ".env.local"), "utf8").match(/^\s*MONGODB_URI\s*=\s*(.*)$/m)?.[1] || "").trim().replace(/^["']|["']$/g, "");
if (!uri) { console.error("MONGODB_URI 가 없습니다."); process.exit(1); }
// 밖으로 나가는 요청은 전부 막는다. 봇 설정 파일은 칸이 있어야 열리므로 빈말을 넣어 둔다(로그인하지 않는다)
globalThis.fetch = async () => { throw new Error("시험 중에는 밖으로 나가지 않습니다"); };
process.env.DISCORD_BOT_TOKEN = "test"; process.env.DISCORD_GUILD_ID = "test"; process.env.MONGODB_URI = "test";

setClock("2026-12-20T12:00:00");
const siteMg = (await import("mongoose")).default;
const botMg = (await import(pathToFileURL(path.join(ROOT, "bot/node_modules/mongoose/index.js")).href)).default;
const opt = { dbName: TEST_DB, maxPoolSize: 2 };
await Promise.all([siteMg.connect(uri, opt), botMg.connect(uri, opt)]);
for (const m of [siteMg, botMg]) if (m.connection.db.databaseName !== TEST_DB) { console.error("시험용 DB 가 아닙니다."); process.exit(1); }
await siteMg.connection.db.dropDatabase();

let ok = 0, bad = 0;
const test = async (name, fn) => {
  try { await fn(); ok++; console.log("  ✓", name); } catch (e) { bad++; console.log("  ✗", name, "\n     ", String(e?.stack || e).split("\n").slice(0, 6).join("\n      ")); }
};

try {
  const bot = (f) => import(pathToFileURL(path.join(ROOT, "bot/src", f)).href);
  const D = await bot("db.js");
  const BL = await bot("leveling.js");
  const { grantXp } = await bot("xp.js");
  const { refreshItemEffects } = await bot("itemEffects.js");
  const { refreshBotSettings } = await bot("botSettings.js");
  const BP = await bot("views/pass.js");
  const { startSeasonSettle } = await bot("features/seasonSettle.js");
  delete process.env.DISCORD_BOT_TOKEN; delete process.env.DISCORD_GUILD_ID; // 사이트 쪽 부스터 확인이 묻지 않게
  const S = await import("@/lib/season");
  const P = await import("@/lib/seasonPass");
  const X = await import("@/lib/passXp");
  const UserXp = (await import("@/models/UserXp")).default;
  const QuestClaim = (await import("@/models/QuestClaim")).default;
  const SeasonPass = (await import("@/models/SeasonPass")).default;
  const { unsettledSeason } = await import("@/lib/seasonSettled");
  const col = (n) => siteMg.connection.db.collection(n);

  // ── 준비 — 가속 15% 아이템을 가진 사람(a) · 없는 사람(b) · 패스를 연 사람(c)
  const itemId = new siteMg.Types.ObjectId();
  await col("items").insertOne({ _id: itemId, name: "시험 바람개비", type: "item", visible: true, effects: [{ id: "e1", on: "passBoost", mode: "percent", amount: 15 }], createdAt: new Date() });
  const own = (userId, until) => ({ userId, userName: userId, itemRef: String(itemId), itemId: String(itemId), itemName: "시험 바람개비", itemType: "item", status: "completed", days: 30, expiresAt: new Date(`${until}T00:00:00+09:00`), createdAt: new Date() });
  await col("purchases").insertMany([own("a", "2027-02-01"), own("c", "2027-02-01")]);
  await col("botsettings").insertOne({ key: "main", levelPublic: true });
  const tier = (n) => ({ tid: `t${n}`, need: n * 1000, free: [{ kind: "xp", amount: 100 }], paid: [] });
  await SeasonPass.create({ key: "main", enabled: true, unlockPrice: 0, tiers: [1, 2, 3, 4, 5].map(tier), nextTid: 6 });
  await SeasonPass.create({ key: "season-3", enabled: true, unlockPrice: 300000, tiers: [1, 2, 3, 4, 5].map(tier), nextTid: 6 });
  await refreshBotSettings(); await refreshItemEffects();
  const { Collection } = await import(pathToFileURL(path.join(ROOT, "bot/node_modules/discord.js/src/index.js")).href);
  const guild = { id: "test", memberCount: 3, channels: { cache: new Collection() }, members: { cache: new Collection(), fetch: async () => null }, roles: { cache: new Collection() } };
  const member = (id) => ({ id, displayName: id, user: { id, username: id, bot: false }, guild, roles: { cache: new Map() } });
  const voice = async (id, sec, xp = 1000) => { await grantXp(member(id), xp, { reason: "voice", logSec: sec }); await D.UserXp.updateOne({ userId: id }, { $inc: { voiceSeconds: sec } }); };
  const attend = async (id) => { await grantXp(member(id), 7000, { reason: "attend" }); await D.UserXp.updateOne({ userId: id }, { $inc: { attendCount: 1 } }); };
  const flush = () => new Promise((r) => setTimeout(r, 400)); // 지급 로그는 기다리지 않고 쓴다
  const row = (id) => UserXp.findOne({ userId: id }).lean();

  console.log("시즌 표");
  await test("사이트와 봇의 시즌 표 · 패스 식이 같다", async () => {
    assert.deepEqual(BL.SEASONS, S.SEASONS);
    assert.equal(fs.readFileSync(path.join(ROOT, "lib/passXp.js"), "utf8"), fs.readFileSync(path.join(ROOT, "bot/src/passXp.js"), "utf8"));
  });
  await test("12/31 자정에 시즌 3 으로 넘어가고 6/30 까지 이어진다", async () => {
    const at = (t) => S.currentSeason(RealDate.parse(`${t}+09:00`)).number;
    assert.deepEqual([at("2026-12-31T23:59:59"), at("2027-01-01T00:00:00"), at("2027-06-30T23:59:59")], [2, 3, 3]);
    const s3 = S.seasonByNumber(3);
    assert.deepEqual([s3.name, s3.start, s3.end], ["TOTALITY", "2027-01-01", "2027-06-30"]);
    assert.equal(Math.round((S.seasonEndMs(s3) - S.seasonStartMs(s3)) / 864e5), 181);
    assert.equal(S.getSeasonDday(RealDate.parse("2027-07-01T00:00:00+09:00")).ended, true);
  });

  console.log("시즌 2 (12/31)");
  setClock("2026-12-31T23:40:00");
  await test("시즌 2 는 그대로 — 가속은 시즌 XP 에만 붙는다", async () => {
    for (const id of ["a", "b", "c"]) { await attend(id); await voice(id, 600, 3000); }
    await flush();
    const a = await row("a");
    assert.equal(a.xp, 10000); assert.equal(a.passBaseXp, -1500); assert.equal(a.passBoostXp, 0);
    assert.equal(await col("xplogs").countDocuments({ passXp: { $exists: true } }), 0);
    await UserXp.updateMany({}, { $set: { passSeason: 2 } });
    await UserXp.updateOne({ userId: "c" }, { $set: { passUnlocked: true, passClaimedFree: ["t1"] } });
    assert.equal((await P.getPassState("a")).progress, 11500);
  });

  console.log("자정 — 결산과 자동 초기화");
  const client = { guilds: { cache: new Map([["test", guild]]) }, channels: { cache: new Map() } };
  const settle = async (tag) => (await import(pathToFileURL(path.join(ROOT, "bot/src/features/seasonSettle.js")).href + "?" + tag)).startSeasonSettle(client); // 봇을 새로 켠 것처럼
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await test("시즌이 끝나기 전에는 시즌 1 결산 기록이 있어도 지우지 않는다", async () => {
    await UserXp.updateOne({ userId: "b" }, { $set: { xp: 90000000, level: 300, maxLevel: 300 } });
    setClock("2026-12-31T23:59:54");
    startSeasonSettle(client);
    await wait(2500);
    const s1 = await col("seasonresults").findOne({ season: 1 });
    assert.ok(s1, "시즌 1 결산 기록"); assert.equal(s1.resetAt, null);
    assert.equal((await row("a")).xp, 10000); assert.equal((await row("b")).xp, 90000000);
  });
  await test("자정이 지나면 몇 초 안에 결산을 적고 모두 0 · Lv.1 로 — 등급 테두리 · 지난 시즌 기록은 남는다", async () => {
    for (let i = 0; i < 60 && !(await col("seasonresults").findOne({ season: 2, resetAt: { $ne: null } })); i++) await wait(250);
    const res = await col("seasonresults").findOne({ season: 2 });
    assert.ok(res?.framesAt, "결산 기록"); assert.ok(res.resetAt, "초기화 시각"); assert.equal(res.resetCount, 3); assert.equal(res.top[0].userId, "b");
    const late = res.resetAt - S.seasonStartMs(S.seasonByNumber(3));
    assert.ok(late > 0 && late < 15000, `자정 뒤 ${late}ms`); assert.ok(res.resetAt >= res.framesAt);
    assert.equal(await unsettledSeason(), null);
    const b = await row("b");
    assert.deepEqual([b.xp, b.level, b.maxLevel, b.needsRoleSync], [0, 1, 0, true]);
    assert.equal(b.seasonFrame.season, 2); assert.ok(b.seasonFrame.frame, "등급 테두리");
    assert.deepEqual([b.seasonHistory[0].season, b.seasonHistory[0].level, b.seasonHistory[0].passMax], [2, 300, 5]);
    assert.deepEqual([b.seasonReset.season, b.seasonReset.xp], [2, 90000000]);
    assert.deepEqual([(await row("a")).xp, (await row("a")).seasonReset.xp, (await row("c")).xp], [0, 10000, 0]);
    const pays = await col("payouts").find({ kind: "reset" }).sort({ userId: 1 }).toArray();
    assert.deepEqual(pays.map((p) => [p.userId, p.amount, p.status, p.by, p.grantDm]), [["a", -10000, "paid", "bot", false], ["b", -90000000, "paid", "bot", false], ["c", -10000, "paid", "bot", false]]);
  });

  console.log("시즌 3 첫날 (1/1)");
  setClock("2027-01-01T00:03:00");
  await test("아무도 패스를 열기 전에 번 것 — 음성은 5분마다 50, 가속은 음성 5분 7.5 · 출석 240 이 따로 쌓인다", async () => {
    for (const id of ["a", "b", "c"]) { await voice(id, 300); await attend(id); }
    await flush();
    assert.equal((await row("a")).passBoostXp, 247.5);
    assert.equal((await row("b")).passBoostXp || 0, 0);
    // 봇은 아직 넘어가지 않은 문서도 로그로 되짚는다
    const d = await D.UserXp.findOne({ userId: "a" }).lean();
    assert.equal(await BP.passXpFor("a", d, BL.currentSeason(), false), 50 + 1600 + 247);
  });
  await test("누적 · 이번 달 순위는 시즌 3 에 번 것만 센다", async () => {
    const B = await bot("rankBoards.js");
    const Mo = { UserXp: D.UserXp, XpLog: D.XpLog, Payout: D.Payout, Purchase: D.Purchase, WalletLog: D.WalletLog, ObjectId: botMg.Types.ObjectId };
    const since = new Date(S.seasonStartMs(S.seasonByNumber(3)));
    const xp = (await row("a")).xp; assert.ok(xp >= 8000 && xp < 20000);
    for (const f of ["totalBoard", "monthBoard"]) {
      const list = await B[f](Mo, since);
      assert.deepEqual(list.map((x) => [x.userId, x.xp]).sort(), [["a", xp], ["b", (await row("b")).xp], ["c", (await row("c")).xp]], f);
    }
  });
  await test("첫 조회가 모두의 출발점을 찍는다 — 시즌 2 몫은 안 넘어오고 가속은 남는다", async () => {
    const a = await P.getPassState("a");
    assert.equal(a.season.number, 3); assert.equal(a.progress, 50 + 1600 + 247);
    // 화면이 「+N 패스 XP」를 적을 재료 — 20% 더 받는지 · 시즌 시작 뒤에 번 것만
    assert.deepEqual(a.gain, { premium: false, from: S.seasonStartMs(S.seasonByNumber(3)) });
    const [ra, rb, rc] = [await row("a"), await row("b"), await row("c")];
    assert.deepEqual([ra.passSeason, rb.passSeason, rc.passSeason], [3, 3, 3]);
    assert.deepEqual([ra.passVoiceBase, ra.passAttendBase, ra.passBoostXp], [600, 1, 247.5]);
    assert.deepEqual([rc.passUnlocked, rc.passClaimedFree.length], [false, 0]);
    assert.equal((await P.getPassState("b")).progress, 1650);
  });
  await test("그 뒤로 번 것도 바로 더해진다 — 짧은 음성이 새지 않는다", async () => {
    for (let i = 0; i < 6; i++) { await voice("a", 250); await voice("b", 250); }
    await flush();
    // 음성 300 + 1500 = 1800초 → 300. 가속은 300초 7.5 + 1500초 37.5
    assert.equal((await row("a")).passBoostXp, 285);
    assert.equal((await P.getPassState("a")).progress, 1900 + 285);
    assert.equal((await P.getPassState("b")).progress, 1900);
  });
  await test("퀘스트는 받을 때 붙어 있던 %만큼", async () => {
    await QuestClaim.create({ userId: "a", date: "2027-01-01", questId: "q1", passPct: 15 });
    await QuestClaim.create({ userId: "a", date: "2026-W1228", questId: "q2" });
    await QuestClaim.create({ userId: "b", date: "2027-01-01", questId: "q1" });
    assert.equal((await P.getPassState("a")).progress, 1900 + 285 + 1200 + 180 + 5000);
    assert.equal((await P.getPassState("b")).progress, 1900 + 1200);
  });
  await test("패스를 연 사람은 20% 더 — 가속은 그 위에 더한다, 봇 /시즌패스도 같은 값", async () => {
    await UserXp.updateOne({ userId: "c" }, { $set: { passUnlocked: true } });
    const c = await P.getPassState("c");
    assert.equal(c.progress, Math.floor(1650 * 1.2) + 247);
    assert.equal(c.gain.premium, true);
    for (const id of ["a", "b", "c"]) {
      const d = await D.UserXp.findOne({ userId: id }).lean();
      assert.equal(await BP.passXpFor(id, d, BL.currentSeason(), !!d.passUnlocked), (await P.getPassState(id)).progress, id);
    }
  });
  await test("아이템 기간이 끝나도 쌓인 값은 줄지 않고, 그 뒤로는 안 붙는다", async () => {
    setClock("2027-02-02T12:00:00");
    const before = (await P.getPassState("a")).progress;
    await refreshItemEffects(); await attend("a"); await flush();
    assert.equal((await P.getPassState("a")).progress, before + 1600);
    assert.equal((await row("a")).passBoostXp, 285);
  });

  console.log("초기화는 한 번만");
  const count = () => col("payouts").countDocuments({ kind: "reset" });
  await test("봇을 다시 켜도 또 지우지 않는다", async () => {
    setClock("2027-01-01T09:00:00");
    const before = await row("a"); assert.ok(before.xp > 0, "시즌 3 에 번 XP");
    await settle("again"); await wait(2500);
    assert.equal((await row("a")).xp, before.xp); assert.equal(await count(), 3);
  });
  await test("도중에 멈췄으면 남은 사람만 — 시즌 3 에 처음 온 사람은 건드리지 않는다", async () => {
    // 봇이 upsert 로 만들면 _id 를 DB 서버의 진짜 시각으로 매긴다(돌린 시계가 안 닿는다) — 돌린 시각의 _id 로 먼저 만든다
    await col("userxps").insertOne({ _id: siteMg.Types.ObjectId.createFromTime(Math.floor(Date.now() / 1000)), userId: "d", xp: 0, level: 1 });
    await voice("d", 300, 5000); await flush();
    const [b, d] = [await row("b"), await row("d")];
    await col("seasonresults").updateOne({ season: 2 }, { $set: { resetAt: null } });
    await UserXp.updateOne({ userId: "a" }, { $set: { xp: 777 }, $unset: { seasonReset: 1 } });
    await settle("resume");
    for (let i = 0; i < 40 && !(await col("seasonresults").findOne({ season: 2, resetAt: { $ne: null } })); i++) await wait(250);
    assert.deepEqual([(await row("a")).xp, (await row("a")).seasonReset.xp], [0, 777]);
    assert.equal((await row("b")).xp, b.xp); assert.equal((await row("d")).xp, d.xp); assert.ok(d.xp > 0);
    assert.equal(await count(), 3);
  });
  await test("새 시즌이 하루 넘게 지났으면 하지 않는다", async () => {
    setClock("2027-01-02T00:10:00");
    await col("seasonresults").updateOne({ season: 2 }, { $set: { resetAt: null } });
    await UserXp.updateMany({}, { $unset: { seasonReset: 1 } });
    const b = await row("b"); assert.ok(b.xp > 0);
    await settle("late"); await wait(2500);
    assert.equal((await row("b")).xp, b.xp);
    assert.equal((await col("seasonresults").findOne({ season: 2 })).resetAt, null);
  });
} finally {
  await siteMg.connection.db.dropDatabase().catch(() => {});
  console.log(`\n${ok}개 통과, ${bad}개 실패 (시험용 DB 지움)`);
  process.exit(bad ? 1 : 0);
}
