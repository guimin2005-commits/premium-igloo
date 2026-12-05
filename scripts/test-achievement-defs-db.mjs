// 📌 업적 관리 저장 · 초안 · 반영 실제 MongoDB 흐름 점검 — 시험용 DB "pi_achdefstest_20261107" 에서만 돈다(scripts/test-catalog-draft-db.mjs 와 같은 방식).
//    .env.local 의 MONGODB_URI 로 붙되 dbName 을 시험용으로 바꾼다(실사이트 DB 는 읽지도 쓰지도 않는다).
//    붙은 DB 이름이 시험용이 아니면 바로 끝내고, 끝나면(성공 · 실패 모두) 시험용 DB 를 지운다.
//    사용 (저장소 루트에서): node scripts/test-achievement-defs-db.mjs
import { registerHooks } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEST_DB = "pi_achdefstest_20261107";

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

const ENV_KEYS = ["CATALOG_DRAFT", "NEXTAUTH_URL", "VERCEL"];
const setEnv = (vals) => { for (const k of ENV_KEYS) { if (vals[k] == null) delete process.env[k]; else process.env[k] = vals[k]; } };
const DRAFT_ENV = { CATALOG_DRAFT: "1", NEXTAUTH_URL: "http://localhost:3000" };
const LIVE_ENV = { VERCEL: "1" };
setEnv({});

function readMongoUri() {
  const text = fs.readFileSync(path.join(ROOT, ".env.local"), "utf8");
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?MONGODB_URI\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[1].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    return v;
  }
  return "";
}

const mongoose = (await import("mongoose")).default;
const conn = mongoose.connection;
const onTestDb = () => conn?.db?.databaseName === TEST_DB && conn.name === TEST_DB;
const uri = readMongoUri();
if (!uri) {
  console.error(".env.local 에 MONGODB_URI 가 없습니다.");
  process.exit(2);
}
await mongoose.connect(uri, { dbName: TEST_DB, serverSelectionTimeoutMS: 20000 });
if (!onTestDb()) {
  console.error(`⛔ 붙은 DB 가 ${TEST_DB} 가 아님 — 아무것도 하지 않고 끝냄`);
  await mongoose.disconnect().catch(() => {});
  process.exit(2);
}
console.log(`붙은 DB: ${conn.db.databaseName}`);

let pass = 0;
const fails = [];
const test = async (name, fn) => {
  if (!onTestDb()) throw new Error("⛔ 시험용 DB 가 아님 — 중단");
  try { await fn(); pass++; console.log(`  ok   ${name}`); }
  catch (e) { fails.push(name); console.log(`  FAIL ${name}\n       ${String(e?.message || e).split("\n").join("\n       ")}`); }
};

try {
  const { default: Setting } = await import("../models/Setting.js");
  const { catalogFindOne, forWrite, hasDraftSetting, publishDraftSetting, discardDraftSetting, draftModel, draftSummary, publishAll } = await import("../lib/catalogDraft.js");
  const { ACH_DEFS_KEY: KEY, mergeAchievementDefs } = await import("../lib/achievements.js");

  const row = (key, title, extra = {}) => ({ key, group: "voice", title, desc: "누적 음성 {n}분", icon: "music-earbuds", stat: "voiceMin", goal: 100, xp: 10, point: 0, off: false, ...extra });
  const write = async (items) => {
    const W = await forWrite(Setting, { key: KEY });
    await W.updateOne({ key: KEY }, { $set: { value: { items }, updatedAt: new Date() } }, { upsert: true });
  };
  const live = async () => (await Setting.findOne({ key: KEY }, { value: 1 }).lean())?.value?.items || null;
  const seen = async () => (await catalogFindOne(Setting, { key: KEY }, { select: { value: 1 } }))?.value?.items || null;
  const titles = (items) => Object.fromEntries((items || []).map((s) => [s.key, s.title]));
  const reset = async () => {
    await Setting.deleteMany({ key: KEY });
    await draftModel(Setting).deleteMany({ key: KEY });
  };

  setEnv(DRAFT_ENV);
  await test("테스트 사이트 저장은 초안에만 — 실사이트 문서는 생기지 않는다", async () => {
    await reset();
    await write([row("a_1", "새 업적")]);
    assert.equal(await live(), null);
    assert.deepEqual(titles(await seen()), { a_1: "새 업적" }, "테스트 사이트에서는 보인다");
    assert.equal(await hasDraftSetting(KEY), true);
  });
  await test("실사이트 모드는 초안을 모른다", async () => {
    setEnv(LIVE_ENV);
    assert.equal(await seen(), null);
    assert.equal(await hasDraftSetting(KEY), false);
    setEnv(DRAFT_ENV);
  });
  await test("반영하면 실사이트로 옮겨지고 초안이 사라진다", async () => {
    assert.deepEqual(await publishDraftSetting(KEY), { applied: 1 });
    assert.deepEqual(titles(await live()), { a_1: "새 업적" });
    assert.equal(await hasDraftSetting(KEY), false);
    assert.deepEqual(await publishDraftSetting(KEY), { applied: 0 }, "다시 눌러도 아무 일 없다");
  });
  await test("버리면 초안만 사라지고 실사이트는 그대로", async () => {
    await write([row("a_1", "초안에서 고침")]);
    assert.equal((await seen())[0].title, "초안에서 고침");
    assert.equal((await live())[0].title, "새 업적");
    assert.deepEqual(await discardDraftSetting(KEY), { removed: 1 });
    assert.equal((await seen())[0].title, "새 업적");
  });
  await test("반영은 줄 단위 — 그 사이 본 사이트에서 고친 다른 줄을 되돌리지 않는다", async () => {
    await reset();
    setEnv(LIVE_ENV);
    await write([row("a", "A"), row("b", "B"), row("c", "C")]);
    setEnv(DRAFT_ENV);
    // 테스트 사이트: a 를 고치고 c 를 지우고 d 를 추가
    await write([row("a", "A 초안"), row("b", "B"), row("d", "D 초안")]);
    // 그 사이 본 사이트: b 를 고치고 e 를 추가
    setEnv(LIVE_ENV);
    await write([row("a", "A"), row("b", "B 본 사이트"), row("c", "C"), row("e", "E 본 사이트")]);
    setEnv(DRAFT_ENV);
    await publishDraftSetting(KEY);
    assert.deepEqual(titles(await live()), { a: "A 초안", b: "B 본 사이트", d: "D 초안", e: "E 본 사이트" });
  });
  await test("상점 관리 「실사이트 반영」도 같은 합치기를 쓰고 요약에 「업적」으로 뜬다", async () => {
    await reset();
    setEnv(LIVE_ENV);
    await write([row("a", "A"), row("b", "B")]);
    setEnv(DRAFT_ENV);
    await write([row("a", "A 초안"), row("b", "B")]);
    const sum = await draftSummary();
    assert.ok(sum.rows.some((r) => r.kind === "setting" && r.name === "업적"), JSON.stringify(sum.rows));
    setEnv(LIVE_ENV);
    await write([row("a", "A"), row("b", "B 본 사이트")]);
    setEnv(DRAFT_ENV);
    const r = await publishAll();
    assert.equal(r.skipped.length, 0, JSON.stringify(r.skipped));
    assert.deepEqual(titles(await live()), { a: "A 초안", b: "B 본 사이트" });
    assert.equal(await hasDraftSetting(KEY), false);
  });
  await test("저장된 값으로 유저 목록이 만들어진다(왕복)", async () => {
    await reset();
    await write([row("a_x", "새 업적", { goal: 5000 }), row("lv_50", "고친 이름", { group: "level", stat: "level", desc: "레벨 {n} 달성", goal: 60, icon: "xp-bolt" })]);
    const m = mergeAchievementDefs({ items: await seen() });
    assert.equal(m.find((d) => d.key === "lv_50").title, "고친 이름");
    assert.equal(m.find((d) => d.key === "lv_50").desc, "레벨 60 달성");
    assert.equal(m.at(-1).key, "a_x");
  });
} finally {
  setEnv({});
  if (onTestDb()) {
    await conn.db.dropDatabase();
    const left = await mongoose.connection.client.db().admin().listDatabases({ nameOnly: true }).then((r) => r.databases.some((d) => d.name === TEST_DB)).catch(() => null);
    console.log(`시험용 DB 지움 — 남음: ${left}`);
  }
  await mongoose.disconnect().catch(() => {});
}
console.log(`\n통과 ${pass} · 실패 ${fails.length}`);
process.exit(fails.length ? 1 : 0);
