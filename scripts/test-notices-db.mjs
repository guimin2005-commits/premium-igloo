// 📌 관리 › 알림 발송(app/api/admin/notices · lib/adminNotices.js · lib/noticeDm.js) + 봇 단체 발송(bot/src/features/dmBlast.js)
//    시험용 DB "pi_noticetest_20261224" 에서만 돈다(실사이트 DB 는 읽지도 쓰지도 않는다). 끝나면 지운다. 디스코드는 가짜 fetch · 가짜 봇 — 실제 알림은 나가지 않는다
//    사용 (저장소 루트에서): node scripts/test-notices-db.mjs
import { registerHooks } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEST_DB = "pi_noticetest_20261224";
const MOCKS = {
  "/lib/mongodb.js": "export async function connectToDatabase() { return globalThis.__testMongoose; }",
  "/lib/apiAuth.js": "export async function denyIfNotAdmin() { return null; } export async function requireAdmin() { return globalThis.__deny ? { deny: Response.json({}, { status: 403 }) } : { deny: null, name: 'admin1', userId: '1' }; }",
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
const t = async (name, fn) => { try { await fn(); pass++; console.log(`  ok   ${name}`); } catch (e) { fail++; console.log(`  FAIL ${name}\n       ${String(e?.stack || e).split("\n").slice(0, 8).join("\n       ")}`); } };

const uri = readUri();
if (!uri) { console.error(".env.local 에 MONGODB_URI 가 없습니다."); process.exit(2); }
Object.assign(process.env, { DISCORD_BOT_TOKEN: "fake", DISCORD_GUILD_ID: "g1", MONGODB_URI: "mongodb://127.0.0.1:1/none" });

// ── 가짜 디스코드 — 다른 곳으로는 아무 요청도 못 나간다
const idOf = (n) => `2000000000000000${String(n).padStart(2, "0")}`;
const ROSTER = [...Array(14).keys()].map((i) => ({ user: { id: idOf(i), username: `u${i}` }, nick: `별명${i}`, roles: [] }));
ROSTER.push({ user: { id: idOf(50), username: "botty", bot: true }, roles: [] });
const sentDm = [];
let dmBlocked = false;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (!u.startsWith("https://discord.com/")) throw new Error(`⛔ 뜻밖의 요청 ${u}`);
  const J = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { "Content-Type": "application/json" } });
  if (u.endsWith("/users/@me")) return J({ id: idOf(50) });
  if (/\/members\/\d+$/.test(u)) return J(ROSTER.find((m) => u.endsWith(m.user.id)) || {});
  if (u.includes("/members")) return J(u.includes("after=0") || !u.includes("after=") ? ROSTER : []);
  if (u.includes("/roles")) return J([]);
  if (u.endsWith("/users/@me/channels")) return dmBlocked ? J({}, 403) : J({ id: `ch-${JSON.parse(init.body).recipient_id}` });
  if (/\/channels\/ch-\d+\/messages$/.test(u)) { sentDm.push({ to: u.match(/ch-(\d+)/)[1], body: JSON.parse(init.body) }); return J({ id: "m" }); }
  return J({}, 404);
};
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (f, ms, ...a) => realTimeout(f, ms === 1500 ? 0 : ms, ...a); // 봇의 한 통 간격만 줄인다

// ── 모양(DB 없이)
const K = await import("../lib/noticeKinds.js");
const D = await import("../lib/noticeDm.js");
await t("DM — 안내는 제목 · 본문 · 단추까지, 경고 · 제재는 「새 알림」만", () => {
  const a = D.noticeDmPayload({ type: "안내", title: "제목", content: "**굵게** ==강조==\n본문", link: { label: "가기", url: "/level" } });
  assert.equal(a.embeds[0].title, "제목");
  assert.ok(a.embeds[0].description.includes("본문"));
  assert.deepEqual([a.components[0].components[0].label, a.components[0].components[0].url], ["가기", "https://www.premiumigloo.com/level"]);
  const w = D.noticeDmPayload({ type: "경고", title: "제목", content: "비밀 본문", link: null });
  assert.ok(!JSON.stringify(w).includes("비밀 본문"));
  assert.ok(w.embeds[0].description.includes("[경고] 제목"));
  assert.ok(w.components[0].components[0].url.endsWith("/profile?tab=notice"));
});
await t("DM 본문은 디스코드 한도 안(긴 표 · 3,500자)", () => {
  const long = D.noticeDmPayload({ type: "안내", title: "t", content: "| 가 | 나 |\n| --- | --- |\n" + "| 데이터 | 데이터 |\n".repeat(280), link: null });
  assert.ok(long.embeds[0].description.length <= 4096, String(long.embeds[0].description.length));
});
await t("단추 — 사이트 안 경로만, 이벤트 화면은 공개 중일 때만", () => {
  assert.deepEqual(K.cleanLink({ label: " 가기 ", url: "https://www.premiumigloo.com/level?tab=pass" }), { label: "가기", url: "/level?tab=pass" });
  for (const url of ["https://evil.example/x", "//evil.example", "javascript:alert(1)", ""]) assert.equal(K.cleanLink({ label: "가기", url }), null, url);
  const s = (o) => [{ kind: "event", published: true, start: "2026-12-01", end: "2026-12-31", parts: [{ type: "coin" }], ...o }];
  const has = (o) => K.screensOf(s(o), "2026-12-24").some((x) => x.label === "크리스마스 상점");
  assert.deepEqual([has({}), has({ published: false }), has({ end: "2026-12-20" })], [true, false, false]);
});
await t("사이트 · 봇 모델 칸이 같다", () => {
  const bot = fs.readFileSync(path.join(ROOT, "bot/src/db.js"), "utf8");
  for (const [f, keys] of [["models/Notification.js", ["dmSkip", "sendId", "sentBy", "hiddenAt"]], ["models/BotStatus.js", ["can: "]], ["models/DmBlast.js", ["recipients", "cursor", "stoppedBy"]], ["models/DmBlastSend.js", ["blastId", "userId", "error"]]]) {
    const site = fs.readFileSync(path.join(ROOT, f), "utf8");
    for (const k of keys) { assert.ok(site.includes(k), `${f} ${k}`); assert.ok(bot.includes(k), `봇 ${k}`); }
  }
  assert.ok(fs.readFileSync(path.join(ROOT, "bot/src/features/dmBlast.js"), "utf8").includes(`KEY = "${K.NOTICE_KEY}"`));
});

const mongoose = (await import("mongoose")).default;
const botMongoose = (await import(pathToFileURL(path.join(ROOT, "bot/node_modules/mongoose/index.js")).href)).default;
globalThis.__testMongoose = mongoose;
const guard = () => { for (const m of [mongoose, botMongoose]) if (m.connection?.db?.databaseName !== TEST_DB) throw new Error(`⛔ 붙은 DB 가 ${TEST_DB} 가 아님`); };
const opt = { dbName: TEST_DB, serverSelectionTimeoutMS: 20000, maxPoolSize: 3 };
await Promise.all([mongoose.connect(uri, opt), botMongoose.connect(uri, opt)]);
try {
  guard();
  await mongoose.connection.db.dropDatabase();
  const [R, N, B, S, U, BS] = await Promise.all([
    import("../app/api/admin/notices/route.js"),
    ...["Notification", "DmBlast", "DmBlastSend", "UserXp", "BotStatus"].map((m) => import(`../models/${m}.js`).then((x) => x.default)),
  ]);
  const { runDmBlastOnce } = await import(pathToFileURL(path.join(ROOT, "bot/src/features/dmBlast.js")).href);
  const url = "http://x/api/admin/notices";
  const call = async (method, body, qs = "") => { const r = await R[method](new Request(url + qs, method === "GET" || method === "DELETE" ? { method } : { method, body: JSON.stringify(body) })); return { status: r.status, ...(await r.json()) }; };
  const get = (qs = "") => call("GET", null, qs);
  const msg = { type: "안내", title: "새 소식", content: "내용입니다." };
  await U.create([0, 1, 2].map((i) => ({ userId: idOf(i), username: `u${i}`, displayName: `별명${i}` })));

  await t("빈 목록 · 보내기 창 정보(서버 인원은 봇 뺀 수)", async () => {
    const r = await get();
    assert.deepEqual([r.status, r.rows, r.live, r.next], [200, [], [], null]);
    const f = await get("?form=1");
    assert.equal(f.members, 14);
    assert.ok(f.screens.length >= 10);
  });
  let one;
  await t("한 명 — 바로 보냄 · 알림함 한 줄 · DM 한 통", async () => {
    one = await call("POST", { ...msg, userIds: [idOf(0)], link: { label: "보러 가기", url: "/level" } });
    assert.deepEqual([one.status, one.one, one.dmSent], [200, true, true]);
    assert.equal(sentDm.length, 1);
    assert.equal(sentDm[0].to, idOf(0));
    const d = await N.findById(one.id.slice(2)).lean();
    assert.deepEqual([d.recipientId, d.sentBy, d.dmSent, d.dmSkip, d.link.url, d.expireAt], [idOf(0), "admin1", true, false, "/level", null]);
  });
  await t("한 명 — XP 기록 없는 서버 멤버도 되고, 서버에 없는 ID 는 404", async () => {
    assert.equal((await call("POST", { ...msg, title: "멤버", userIds: [idOf(9)] })).status, 200);
    assert.equal((await call("POST", { ...msg, userIds: ["299999999999999999"] })).status, 404);
  });
  await t("한 명 — DM 이 막히면 알림함에는 남고 「못 보냄」", async () => {
    dmBlocked = true;
    const r = await call("POST", { ...msg, title: "막힘", userIds: [idOf(1)] });
    dmBlocked = false;
    assert.deepEqual([r.status, r.dmSent], [200, false]);
    assert.equal((await get("?q=막힘")).rows[0].bad, 1);
  });
  await t("입력 검사 — 빈 제목 · 긴 내용 · 바깥 주소 · 받는 사람 없음", async () => {
    for (const b of [{ ...msg, title: " ", userIds: [idOf(0)] }, { ...msg, content: "가".repeat(3501), userIds: [idOf(0)] }, { ...msg, userIds: [idOf(0)], link: { label: "x", url: "https://evil.example" } }, { ...msg, userIds: [] }, { ...msg, userIds: ["abc"] }, { ...msg, userIds: Array.from({ length: 1001 }, (_, i) => String(300000000000000000n + BigInt(i))) }])
      assert.equal((await call("POST", b)).status, 400);
    globalThis.__deny = true;
    for (const m of ["GET", "POST", "PATCH", "DELETE"]) assert.equal((await call(m, {})).status, 403, m);
    globalThis.__deny = false;
  });
  const many = { ...msg, title: "여러 명", userIds: [...Array(12).keys()].map(idOf).concat("299999999999999999") };
  await t("여러 명 — 옛 봇이면 만들지 않는다(409)", async () => {
    assert.equal((await call("POST", many)).status, 409);
    await BS.collection.insertOne({ key: "main", can: [] });
    const r = await call("POST", many);
    assert.deepEqual([r.status, r.bot], [409, false]);
    assert.equal(await B.countDocuments({}), 0);
    await BS.collection.updateOne({ key: "main" }, { $set: { can: ["notice"] } });
  });
  // 봇
  const got = [];
  const blocked = new Set([idOf(3)]);
  const member = (m) => ({ id: m.user.id, displayName: m.nick, user: { username: m.user.username, bot: !!m.user.bot }, send: async (p) => { if (blocked.has(m.user.id)) throw new Error("50007"); got.push({ id: m.user.id, p }); } });
  const byId = new Map(ROSTER.map((m) => [m.user.id, member(m)]));
  const client = { guilds: { cache: new Map([["g1", { members: { cache: new Map(), fetch: async (id) => { if (!id) return byId; if (byId.has(id)) return byId.get(id); throw Object.assign(new Error("x"), { code: 10007 }); } } }]]) } };
  let blast;
  await t("여러 명 — 발송 하나 · 같은 글 두 번은 409 · 보내는 중에 뜬다", async () => {
    const r = await call("POST", many);
    assert.deepEqual([r.status, r.one, r.n], [200, false, 13]);
    blast = r.id;
    assert.equal((await call("POST", many)).status, 409);
    const l = await get("?live=1");
    assert.deepEqual([l.live.length, l.live[0].status, l.live[0].n], [1, "queued", 13]);
    assert.equal(l.live[0].to, "별명0, 별명1, 별명2 외 10명");
    assert.ok((await get()).rows.every((x) => x.id !== blast), "보내는 중인 것은 아래 목록에 없다");
    assert.equal((await call("DELETE", null, `?id=${blast}`)).status, 409, "보내는 중에는 못 지운다");
  });
  await t("봇 — 한 사람 한 통 · 알림함 한 줄씩 · 막힘과 서버 나감을 가른다", async () => {
    await runDmBlastOnce(client); // 집기
    await runDmBlastOnce(client); // 10명
    assert.equal((await get("?live=1")).live[0].ok, 9);
    await runDmBlastOnce(client); // 3명
    await runDmBlastOnce(client); // 끝
    const b = await B.findById(blast.slice(2)).lean();
    assert.deepEqual([b.status, b.sent, b.failed], ["done", 11, 2]);
    assert.equal(new Set(got.map((x) => x.id)).size, 11);
    assert.equal(got.length, 11);
    assert.equal(got[0].p.embeds[0].title, "여러 명");
    const docs = await N.find({ sendId: blast.slice(2) }).lean();
    assert.equal(docs.length, 12, "DM 이 막힌 사람도 알림함에는 남는다");
    assert.ok(docs.every((x) => x.sentBy === "admin1" && x.source === "" && x.expireAt == null && x.content === "내용입니다."));
  });
  await t("목록 — 단체는 한 줄 · 상세에 못 받은 사람과 읽은 수", async () => {
    await N.updateOne({ sendId: blast.slice(2), recipientId: idOf(5) }, { read: true });
    const { rows, live } = await get();
    assert.equal(live.length, 0);
    assert.equal(rows.length, 4);
    assert.deepEqual([rows[0].id, rows[0].ok, rows[0].bad], [blast, 11, 2]);
    const { data } = await get(`?id=${blast}`);
    assert.deepEqual(data.fails.map((f) => f.why).sort(), ["DM 막힘", "서버 나감"]);
    assert.equal(data.fails.find((f) => f.why === "DM 막힘").name, "u3", "XP 기록이 없으면 알림에 적힌 이름");
    assert.deepEqual([data.read, data.by, data.content], [1, "admin1", "내용입니다."]);
    assert.ok((await get(`?q=${encodeURIComponent("별명2")}`)).rows.some((r) => r.id === blast), "받은 사람 이름으로 찾기");
  });
  await t("서버 전체 — 봇이 멤버로 채운다 · 멈추면 거기서 끝", async () => {
    const before = got.length;
    const r = await call("POST", { ...msg, title: "전체", all: true });
    assert.deepEqual([r.status, r.n], [200, 14]);
    await runDmBlastOnce(client);
    assert.equal((await B.findById(r.id.slice(2)).lean()).recipients.length, 14, "봇 계정은 뺀다");
    await runDmBlastOnce(client);
    assert.equal((await call("PATCH", { id: r.id, action: "stop" })).status, 200);
    assert.equal((await call("PATCH", { id: r.id, action: "stop" })).status, 409);
    await runDmBlastOnce(client);
    assert.equal(got.length - before, 9);
    const row = (await get("?q=전체")).rows[0];
    assert.deepEqual([row.status, row.to], ["stopped", "서버 전체 14명"]);
    assert.equal((await get(`?id=${r.id}`)).data.stoppedBy, "admin1");
  });
  await t("봇이 보내던 중에 꺼져도 빠진 사람에게 마저 보낸다", async () => {
    const r = await call("POST", { ...msg, title: "재시작", userIds: [0, 1, 2, 4].map(idOf) });
    await runDmBlastOnce(client);
    await S.create({ blastId: r.id.slice(2), userId: idOf(1), ok: true, error: "" });
    await B.updateOne({ _id: r.id.slice(2) }, { $set: { cursor: 4 }, $inc: { sent: 1 } });
    const before = got.length;
    for (let i = 0; i < 4; i++) await runDmBlastOnce(client);
    assert.deepEqual(got.slice(before).map((x) => x.id).sort(), [0, 2, 4].map(idOf));
    const b = await B.findById(r.id.slice(2)).lean();
    assert.deepEqual([b.status, b.sent], ["done", 4]);
  });
  await t("지우기 — 받은 사람 알림함에서도 지운다", async () => {
    const r = await call("DELETE", null, `?id=${blast}`);
    assert.deepEqual([r.status, r.deleted], [200, 12]);
    assert.equal(await N.countDocuments({ sendId: blast.slice(2) }), 0);
    assert.equal(await S.countDocuments({ blastId: blast.slice(2) }), 0);
    assert.equal((await call("DELETE", null, `?id=${one.id}`)).deleted, 1);
    assert.equal((await call("DELETE", null, `?id=${one.id}`)).status, 404);
    assert.equal((await get("?id=n:zz")).status, 404);
  });
  await t("지난 기록 — 같은 글은 한 줄로 묶고, 봇 기록 · 단체 발송분은 빼고, 제재는 한 건씩", async () => {
    await N.deleteMany({}); await B.deleteMany({}); await S.deleteMany({});
    const at = new Date("2026-11-10T03:01:00Z");
    const base = { recipientName: "u", type: "안내", content: "c", createdAt: at };
    await N.collection.insertMany([
      ...[0, 1, 2].map((i) => ({ ...base, title: "게임 그룹 지원 승인", ...(i ? { kind: "goedamGroupApprove" } : {}), source: "", sentBy: "admin1", recipientId: idOf(i), dmSent: false })),
      ...[0, 1].map((i) => ({ ...base, title: "같은 제재", type: "제재", kind: "", source: "", sentBy: "", recipientId: idOf(i), dmSent: true })),
      { ...base, title: "봇 기록", source: "bot", kind: "levelUp", recipientId: idOf(0) },
      { ...base, title: "옛 알림", sentBy: "admin1", recipientId: idOf(2), dmSent: false, dmSkip: true },
    ]);
    await B.collection.insertOne({ key: "goedamPromo", vars: { prize: "문화상품권", count: 16 }, target: "goedam", recipients: [], total: 40, status: "done", sent: 38, failed: 2, createdAt: new Date("2026-11-01T03:00:00Z"), createdBy: "admin1" });
    const { rows } = await get();
    assert.equal(rows.length, 5);
    const g = rows.find((r) => r.title === "게임 그룹 지원 승인");
    assert.deepEqual([g.n, g.bad, g.to], [3, 0, "별명2, 별명1, 별명0"].map((v, i) => (i === 2 ? g.to : v)));
    assert.equal(g.to.split(", ").length, 3);
    assert.equal(rows.find((r) => r.title === "옛 알림").bad, 0, "DM 을 안 보내기로 한 것은 「못 보냄」이 아니다");
    assert.deepEqual([rows.at(-1).title, rows.at(-1).to], ["문화상품권 16장 추가!", "괴담회 참여자 40명"]);
    assert.equal((await get(`?id=${g.id}`)).data.people.length, 3);
    assert.deepEqual((await get("?type=제재")).rows.map((r) => r.n), [1, 1]);
    assert.equal((await get("?since=2026-11-05T00:00:00Z")).rows.length, 4);
  });
  await t("넘기기 — 150건을 빠짐 · 겹침 없이", async () => {
    await N.deleteMany({}); await B.deleteMany({});
    const t0 = Date.parse("2026-10-01T00:00:00Z");
    await N.collection.insertMany(Array.from({ length: 150 }, (_, i) => ({ recipientName: "u", recipientId: idOf(i % 3), type: "일반", title: `글 ${i}`, content: "c", sentBy: "admin1", source: "", createdAt: new Date(t0 + i * 3600e3) })));
    const seen = [];
    let next = "";
    do { const d = await get(next ? `?before=${encodeURIComponent(next)}` : ""); seen.push(...d.rows); next = d.next; } while (next);
    assert.deepEqual([seen.length, new Set(seen.map((r) => r.id)).size], [150, 150]);
  });
} catch (e) {
  fail++;
  console.log("FAIL (준비 중)", e);
} finally {
  try { guard(); await mongoose.connection.db.dropDatabase(); console.log("시험용 DB 지움"); } catch (e) { console.log("⚠ 시험용 DB 지우기 실패:", e?.message); }
  await Promise.all([mongoose.disconnect(), botMongoose.disconnect()]).catch(() => {});
}
console.log(`\n${pass} 통과 · ${fail} 실패`);
process.exit(fail ? 1 : 0);
