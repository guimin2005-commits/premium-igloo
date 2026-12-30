// 아이템 강화 처리(app/api/xp/gear/enhance) 시험 — 성공 · 그대로 · 하락이 한 번에 맞게 적히는지. DB 없음(기록은 메모리 안 가짜) · node scripts/test-item-gear-api.mjs
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const X = "globalThis.__x";
const MOCKS = {
  "next/server": "export const NextResponse = { json: (o, i) => ({ status: i?.status || 200, body: o }) };",
  "next-auth/next": "export const getServerSession = async () => ({ user: { id: 'u1' } });",
  crypto: `export const randomInt = () => ${X}.roll;`,
  "@/lib/mongodb": "export const connectToDatabase = async () => {};",
  "@/lib/authOptions": "export const authOptions = {};",
  "@/lib/levelAccess": "export const denyIfLevelClosed = async () => null;",
  "@/lib/apiAuth": "export const denyIfMaintenance = async () => null;",
  "@/lib/leveling": "export const getLevelByXp = () => 1;",
  "@/lib/wallet": `export const logWallet = async (w) => { ${X}.logs.push(w); };`,
  "@/lib/itemPerks": "export const getPerks = async () => ({});",
  "@/lib/enhanceCoupon": "export const enhanceCouponsOf = async () => []; export const pickCoupon = () => null; export const useEnhanceCoupon = async () => null; export const returnEnhanceCoupon = async () => {}; export const withCoupon = (p) => p;",
  "@/lib/itemGearServer": `export const gearOpen = () => true; export const loadGear = async () => ({ own: new Map([[${X}.id, 1]]), itemOf: new Map([[${X}.id, { name: '새벽 등대', rarity: ${X}.rarity }]]) });`,
  "@/models/UserXp": `export default ${X}.model;`,
};
registerHooks({
  resolve(spec, ctx, next) {
    if (MOCKS[spec] && ctx.parentURL?.includes("/gear/enhance/")) return { url: `data:text/javascript,${encodeURIComponent(MOCKS[spec])}`, format: "module", shortCircuit: true };
    const s = spec.startsWith("@/") ? pathToFileURL(path.join(ROOT, spec.slice(2))).href : spec;
    try { return next(s, ctx); } catch (e) { if (e?.code !== "ERR_MODULE_NOT_FOUND") throw e; return next(s + ".js", ctx); }
  },
});

// 가짜 기록 — 점 경로 $inc · $set 과 조건($in · $gte · 같음)만. 같은 칸을 두 번 고치면 몽고처럼 거부
const get = (o, k) => k.split(".").reduce((a, b) => a?.[b], o);
const put = (o, k, v) => { const p = k.split("."), l = p.pop(); p.reduce((a, b) => (a[b] ??= {}), o)[l] = v; };
const x = (globalThis.__x = { id: "a".repeat(24), rarity: "legendary", roll: 0, logs: [], doc: null, before: null });
const q = (v) => ({ lean: async () => v });
x.model = {
  findOne: () => q(structuredClone(x.doc)),
  updateOne: async (_, u) => { for (const [k, v] of Object.entries(u.$set || {})) put(x.doc, k, v); },
  findOneAndUpdate(f, u) {
    x.before?.();
    const both = Object.keys(u.$inc).filter((k) => k in (u.$set || {}));
    assert.deepEqual(both, [], "같은 칸을 $inc 와 $set 에 같이 씀");
    const ok = Object.entries(f).every(([k, c]) => { const v = get(x.doc, k) ?? null; return c?.$in ? c.$in.includes(v) : c?.$gte != null ? v >= c.$gte : v === c; });
    if (!ok) return q(null);
    for (const [k, v] of Object.entries(u.$inc)) put(x.doc, k, (get(x.doc, k) || 0) + v);
    for (const [k, v] of Object.entries(u.$set || {})) put(x.doc, k, v);
    return q(structuredClone(x.doc));
  },
};
const { POST } = await import(pathToFileURL(path.join(ROOT, "app/api/xp/gear/enhance/route.js")).href);
const { gearCostOf } = await import(pathToFileURL(path.join(ROOT, "lib/itemGear.js")).href);
const go = (lv, roll, pay = "xp") => { x.roll = roll; return POST({ json: async () => ({ id: x.id, payMethod: pay, expectedLevel: lv }) }); };
const reset = (lv, fail = 0) => { x.logs = []; x.before = null; x.doc = { userId: "u1", xp: 9e7, point: 9000, gear: { lv: { [x.id]: lv }, fail: { [x.id]: fail } } }; };
const now = () => [x.doc.gear.lv[x.id], x.doc.gear.fail[x.id]];
let n = 0;
const t = async (name, f) => { await f(); n++; console.log("✓", name); };

await t("하락 — 단계 -1 · 실패 수 +1 · 값은 한 번만", async () => {
  reset(8, 2);
  const r = await go(8, 88); // 88 이상이 하락(12%)
  assert.deepEqual([r.body.success, r.body.up, r.body.down, r.body.item.lv], [true, false, true, 7]);
  assert.deepEqual(now(), [7, 3]);
  assert.equal(x.doc.xp, 9e7 - gearCostOf("legendary", 8));
  assert.equal(x.doc.gear.paid.xp, gearCostOf("legendary", 8));
  assert.equal(x.logs[0].label, "강화 · 새벽 등대 +9 실패, +7로 하락");
});
await t("그대로 실패 · 성공", async () => {
  reset(8, 2);
  let r = await go(8, 87);
  assert.deepEqual([r.body.up, r.body.down, ...now()], [false, false, 8, 3]);
  assert.equal(x.logs[0].label, "강화 · 새벽 등대 +9 실패");
  r = await go(8, 29);
  assert.deepEqual([r.body.up, r.body.down, ...now()], [true, false, 9, 0]);
  assert.equal(x.logs[1].label, "강화 · 새벽 등대 +9");
});
await t("고급도 떨어지고 +1 에서 떨어지면 +0 · 0단계는 늘 성공", async () => {
  x.rarity = "uncommon";
  reset(1);
  assert.deepEqual([(await go(1, 99)).body.down, ...now()], [true, 0, 1]);
  reset(0);
  assert.deepEqual([(await go(0, 99)).body.up, ...now()], [true, 1, 0]);
  x.rarity = "legendary";
});
await t("빙옥으로 내도 같다", async () => {
  reset(5);
  const r = await go(5, 99, "point");
  assert.deepEqual([r.body.down, now()[0], x.doc.xp, x.doc.point < 9000], [true, 4, 9e7, true]);
});
await t("그 사이 단계가 바뀌면 값도 단계도 안 건드린다", async () => {
  reset(8);
  x.before = () => { x.doc.gear.lv[x.id] = 7; };
  const r = await go(8, 99);
  assert.deepEqual([r.status, now()[0], x.doc.xp, x.logs.length], [409, 7, 9e7, 0]);
});
console.log(`${n}개 통과`);
