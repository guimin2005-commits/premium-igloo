// 📌 ARCTIC 할인(아이템 효과 shopDiscount) 결제 시험(2026-12-30) — 바로 구매 · 장바구니 · 쿠폰 · 세트 · 연장을 실제 결제 함수로.
//    시험용 DB "premium_igloo_scratch_shopdiscount" 에서만 돈다(실사이트 DB 는 읽지도 쓰지도 않는다). 끝나면 지운다.
//    사용 (저장소 루트에서): node scripts/test-shop-discount-db.mjs
import { registerHooks } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEST_DB = "premium_igloo_scratch_shopdiscount";
const stub = (code) => "data:text/javascript," + encodeURIComponent(code);
const STUB = {
  "next/server": stub("export const NextResponse = { json: (b, o) => ({ body: b, status: o?.status || 200 }) };"),
  "next-auth/next": stub("export const getServerSession = async () => ({ user: { id: globalThis.UID, name: globalThis.UID } });"),
  "@/lib/mongodb": stub("export const connectToDatabase = async () => {};"),
  "@/lib/authOptions": stub("export const authOptions = {}; export const isVerifiedNow = async () => true;"),
  "@/lib/shopAccess": stub("export const getShopAccess = async () => ({ canView: true });"),
  "@/lib/apiAuth": stub("export const denyIfMaintenance = async () => null; export const requireAdmin = async () => ({ deny: true }); export const requireUser = async () => ({});"),
  "@/lib/adminViewServer": stub("export const isAdminViewer = async () => false;"),
};
registerHooks({
  resolve(s, c, next) {
    if (STUB[s]) return { url: STUB[s], shortCircuit: true, format: "module" };
    const spec = s.startsWith("@/") ? pathToFileURL(path.join(ROOT, s.slice(2))).href : s;
    try { return next(spec, c); } catch (e) {
      if (e?.code !== "ERR_MODULE_NOT_FOUND" && e?.code !== "ERR_UNSUPPORTED_DIR_IMPORT") throw e;
      for (const ext of [".js", "/index.js"]) { try { return next(spec + ext, c); } catch { /* 다음 후보 */ } }
      throw e;
    }
  },
});
const uri = (fs.readFileSync(path.join(ROOT, ".env.local"), "utf8").match(/^\s*MONGODB_URI\s*=\s*(.*)$/m)?.[1] || "").trim().replace(/^["']|["']$/g, "");
globalThis.fetch = async () => { throw new Error("시험 중에는 밖으로 나가지 않습니다"); };
const mg = (await import("mongoose")).default;
await mg.connect(uri, { dbName: TEST_DB, maxPoolSize: 5 });
if (mg.connection.db.databaseName !== TEST_DB) { console.error("시험용 DB 가 아닙니다."); process.exit(1); }
let ok = 0, bad = 0;
const test = async (name, fn) => { try { await fn(); ok++; console.log("  ✓", name); } catch (e) { bad++; console.log("  ✗", name, "\n     ", String(e?.stack || e).split("\n").slice(0, 5).join("\n      ")); } };
try {
  await mg.connection.db.dropDatabase();
  const col = (n) => mg.connection.db.collection(n);
  const checkout = (await import("@/app/api/shop/checkout/route")).POST;
  const purchase = (await import("@/app/api/shop/purchase/route")).POST;
  const oid = () => new mg.Types.ObjectId();
  const it = { type: "item", visible: true, roleId: "", createdAt: new Date() };
  const [ranker, A, C, D] = [oid(), oid(), oid(), oid()];
  await col("items").insertMany([
    { ...it, _id: ranker, name: "RANKER", effects: [{ id: "a", on: "shopDiscount", mode: "percent", amount: 3 }, { id: "b", on: "enhanceDiscount", mode: "percent", amount: 3 }] },
    { ...it, _id: A, name: "구성 가", effects: [] }, { ...it, _id: C, name: "구성 나", effects: [] }, { ...it, _id: D, name: "기간제 물건", effects: [] },
  ]);
  const P = { xp: oid(), po: oid(), poUnit: oid(), dual: oid(), set: oid(), timed: oid() };
  const s = { type: "item", itemId: "", active: true, stock: -1, createdAt: new Date() };
  await col("shopitems").insertMany([
    { ...s, _id: P.xp, name: "XP 상품", price: 6500000, unitSale: true },
    { ...s, _id: P.po, name: "빙옥 상품", price: 1300000, pointOnly: true, unitSale: true },
    { ...s, _id: P.poUnit, name: "작은 빙옥 상품", price: 30000, pointOnly: true, unitSale: true },
    { ...s, _id: P.dual, name: "값 둘", price: 14900000, pointPrice: 225, unitSale: true },
    { ...s, _id: P.set, name: "세트", type: "bundle", price: 1300000, pointOnly: true, bundle: [{ itemId: String(A), days: 0, qty: 1, value: 0 }, { itemId: String(C), days: 0, qty: 1, value: 0 }] },
    { ...s, _id: P.timed, name: "기간제", itemId: String(D), price: 100000, durations: [{ days: 7, price: 100000 }, { days: 30, price: 300000 }] },
  ]);
  await col("coupons").insertOne({ code: "TEN", name: "10%", type: "percent", value: 10, active: true, usedCount: 0, usedBy: [], maxUses: 0, perUserLimit: 0, minTotal: 0, payScope: "both", createdAt: new Date() });
  const own = (u, item, extra = {}) => col("purchases").insertOne({ userId: u, itemId: "grant", itemRef: String(item), itemName: "x", itemType: "item", roleId: "", status: "completed", price: 0, paidXp: 0, paidPoint: 0, billed: false, expiresAt: null, createdAt: new Date(), ...extra });
  const reset = (u) => col("userxps").updateOne({ userId: u }, { $set: { xp: 100000000, point: 1000, passBaseXp: 0 } }, { upsert: true });
  for (const u of ["r", "n"]) await reset(u);
  await own("r", ranker);
  let n = 0;
  const as = async (u, f) => { globalThis.UID = u; await reset(u); const r = await f(); const w = await col("userxps").findOne({ userId: u }); return { ...r, xp: 100000000 - w.xp, point: 1000 - w.point, base: -w.passBaseXp }; };
  const cart = (u, items, more = {}) => as(u, () => checkout({ json: async () => ({ items, orderId: `order-${u}-${++n}`, ...more }) }));
  const now = (u, itemId, more = {}) => as(u, () => purchase({ json: async () => ({ itemId: String(itemId), ...more }) }));
  const line = (id, qty = 1, days) => ({ itemId: String(id), qty, ...(days != null ? { days } : {}) });
  const good = (r) => assert.equal(r.status, 200, JSON.stringify(r.body));

  await test("바로 구매 — RANKER 는 6,305,000 XP, 아닌 사람은 6,500,000 XP", async () => {
    const a = await now("r", P.xp, { expectedPrice: 6305000 }); good(a); assert.deepEqual([a.xp, a.point, a.base], [6305000, 0, 6305000]);
    const b = await now("n", P.xp, { expectedPrice: 6500000 }); good(b); assert.equal(b.xp, 6500000);
    const d = await col("purchases").findOne({ userId: "r", itemId: String(P.xp) }); assert.deepEqual([d.price, d.paidXp, d.perkPct], [6305000, 6305000, 3]);
    assert.equal((await col("purchases").findOne({ userId: "n", itemId: String(P.xp) })).perkPct, 0);
  });
  await test("할인을 모르는 옛 화면 값은 받고(깎인 값만 빠짐), 틀린 값은 막는다", async () => {
    const a = await now("r", P.xp, { expectedPrice: 6500000 }); good(a); assert.equal(a.xp, 6305000);
    const b = await now("r", P.xp, { expectedPrice: 6000000 }); assert.deepEqual([b.status, b.body.code, b.xp], [409, "PRICE_CHANGED", 0]);
    const c = await now("n", P.xp, { expectedPrice: 6305000 }); assert.deepEqual([c.status, c.xp], [409, 0]);
  });
  await test("장바구니 — XP · 빙옥 상품 섞어서, 작은 빙옥 상품은 그대로", async () => {
    const r = await cart("r", [line(P.xp, 2), line(P.po), line(P.poUnit)], { expectedSubtotal: 6305000 * 2 + 1270000 + 30000, pointOnlyIds: [String(P.po), String(P.poUnit)] });
    good(r); assert.deepEqual([r.xp, r.point], [12610000, 130]);
    const b = await cart("n", [line(P.po)], { expectedSubtotal: 1300000 }); good(b); assert.equal(b.point, 130);
  });
  await test("쿠폰은 깎인 값에서 — 10% 쿠폰이면 5,674,500 XP", async () => {
    const r = await cart("r", [line(P.xp)], { couponCode: "TEN", expectedSubtotal: 6305000 }); good(r); assert.equal(r.xp, 5674500);
  });
  await test("값이 둘인 상품 — XP 14,453,000 또는 빙옥 219", async () => {
    const a = await cart("r", [line(P.dual)], { payBy: "xp", expectedSubtotal: 14453000 }); good(a); assert.deepEqual([a.xp, a.point], [14453000, 0]);
    const b = await cart("r", [line(P.dual)], { payBy: "point", expectedSubtotal: 2190000 }); good(b); assert.deepEqual([b.xp, b.point], [0, 219]);
  });
  await test("기간제 — 사고 나서 연장해도 매번 깎인다", async () => {
    const a = await now("r", P.timed, { days: 7, expectedPrice: 97000 }); good(a); assert.equal(a.xp, 97000);
    const b = await now("r", P.timed, { days: 7, expectedPrice: 97000 }); good(b); assert.equal(b.xp, 97000); assert.ok(b.body.data.renewOf);
  });
  await test("세트 — 다 사면 127, 하나 가졌으면 64 빙옥 · 나눠 적은 합이 낸 값과 같다", async () => {
    const a = await now("r", P.set, { expectedPrice: 1270000 }); good(a); assert.equal(a.point, 127);
    const rows = await col("purchases").find({ userId: "r", itemId: String(P.set) }).toArray();
    assert.deepEqual([rows.length, rows.reduce((t, x) => t + x.price, 0), rows.reduce((t, x) => t + x.paidPoint, 0), rows[0].perkPct], [2, 1270000, 127, 3]);
    await col("purchases").deleteMany({ userId: "r", itemId: String(P.set) }); await own("r", A);
    const b = await now("r", P.set, { expectedPrice: 640000 }); good(b); assert.equal(b.point, 64);
  });
  await test("RANKER 기간이 끝나면 할인도 끝난다", async () => {
    await col("purchases").updateOne({ userId: "r", itemRef: String(ranker) }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const r = await now("r", P.xp, { expectedPrice: 6500000 }); good(r); assert.equal(r.xp, 6500000);
  });
} finally {
  await mg.connection.db.dropDatabase(); await mg.disconnect();
}
console.log(`통과 ${ok} · 실패 ${bad}`); process.exit(bad ? 1 : 0);
