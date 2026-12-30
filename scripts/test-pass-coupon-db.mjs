// 📌 시즌 패스 할인권 시험(2026-12-30) — 패스 보상 지급 → 쿠폰함 → ARCTIC 결제 → 환불, 강화 할인권 소모를 실제 함수로.
//    시험용 DB "premium_igloo_scratch_passcoupon" 에서만 돈다(실사이트 DB 는 읽지도 쓰지도 않는다). 끝나면 지운다.
//    사용 (저장소 루트에서): node scripts/test-pass-coupon-db.mjs
import { registerHooks } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEST_DB = "premium_igloo_scratch_passcoupon";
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
  const { grantReward } = await import("@/lib/seasonPass");
  const checkout = (await import("@/app/api/shop/checkout/route")).POST;
  const wallet = await import("@/app/api/shop/my-coupons/route");
  const { returnOrderCoupon } = await import("@/lib/orderRefund");
  const EC = await import("@/lib/enhanceCoupon");
  const UserCoupon = (await import("@/models/UserCoupon")).default;
  const Coupon = (await import("@/models/Coupon")).default;
  const it = { type: "item", visible: true, roleId: "", createdAt: new Date() };
  const [c10, forge, thing] = [0, 1, 2].map(() => new mg.Types.ObjectId());
  await col("items").insertMany([
    { ...it, _id: c10, name: "ARCTIC 할인권 10%", effects: [{ id: "a", on: "shopCoupon", mode: "percent", amount: 10 }] },
    { ...it, _id: forge, name: "강화 할인권", effects: [{ id: "b", on: "enhanceCoupon", mode: "percent", amount: 20 }] },
    { ...it, _id: thing, name: "시험 상품", effects: [] },
  ]);
  const shop = new mg.Types.ObjectId();
  await col("shopitems").insertOne({ _id: shop, name: "시험 소모권", type: "item", itemId: "", price: 100000, active: true, unitSale: true, createdAt: new Date() });
  for (const u of ["a", "b"]) await col("userxps").insertOne({ userId: u, xp: 1000000, point: 0, passBaseXp: 0 });
  const give = (u, id) => grantReward(u, { kind: "item", itemId: String(id), days: 0 }, "시즌 패스 21티어 · 프리미엄", u, 21);
  let n = 0;
  const buy = async (u, code, orderId = `order-${u}-${++n}`) => { globalThis.UID = u; const r = await checkout({ json: async () => ({ items: [{ itemId: String(shop), qty: 1 }], couponCode: code, orderId }) }); return { ...r, orderId }; };
  const xp = async (u) => (await col("userxps").findOne({ userId: u })).xp;
  const left = (u) => UserCoupon.countDocuments({ userId: u, status: "unused" });
  const code = `PASS-${String(c10).toUpperCase()}`;

  await test("동시에 받아도 쿠폰 문서는 하나, 쿠폰함에는 받은 만큼", async () => {
    await Promise.all([give("a", c10), give("a", c10)]);
    assert.equal(await Coupon.countDocuments({}), 1); assert.equal(await left("a"), 2);
    assert.equal(await col("purchases").countDocuments({}), 0);
    const c = await Coupon.findOne({}).lean(); assert.deepEqual([c.code, c.value, c.ownedOnly, c.perUserLimit], [code, 10, true, 0]);
  });
  await test("쿠폰함 목록에 두 장 다 쓸 수 있게 나온다", async () => {
    globalThis.UID = "a"; const r = await wallet.GET({ url: "http://x/?total=100000" });
    assert.equal(r.body.data.length, 2); assert.ok(r.body.data.every((x) => x.usable && x.discount === 10000));
  });
  await test("받지 않은 사람은 코드를 알아도 못 담고 못 쓴다", async () => {
    globalThis.UID = "b"; const r = await wallet.POST({ json: async () => ({ code }) });
    assert.equal(r.status, 404); const p = await buy("b", code);
    assert.equal(p.status, 409); assert.equal(await xp("b"), 1000000);
    assert.equal((await Coupon.findOne({}).lean()).usedCount, 0);
  });
  let first;
  await test("결제 1번에 한 장 — 10% 깎인다", async () => {
    first = await buy("a", code); assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(await xp("a"), 910000); assert.equal(await left("a"), 1);
  });
  await test("환불하면 안 쓴 장이 있어도 쓴 장을 돌려준다", async () => {
    await col("purchases").updateMany({ orderId: first.orderId }, { $set: { status: "refunded" } });
    const c = await Coupon.findOne({}).lean();
    assert.equal(await returnOrderCoupon({ userId: "a", orderId: first.orderId, couponId: String(c._id) }), true);
    assert.equal(await left("a"), 2);
  });
  await test("XP 가 모자라면 쿠폰을 돌려받는다", async () => {
    await col("userxps").updateOne({ userId: "a" }, { $set: { xp: 10 } });
    const r = await buy("a", code); assert.equal(r.status, 400); assert.equal(await left("a"), 2);
    await col("userxps").updateOne({ userId: "a" }, { $set: { xp: 1000000 } });
  });
  await test("두 장을 쓰고 나면 세 번째 결제는 막힌다", async () => {
    assert.equal((await buy("a", code)).status, 200); assert.equal((await buy("a", code)).status, 200);
    const r = await buy("a", code); assert.equal(r.status, 409); assert.equal(await xp("a"), 820000);
  });
  await test("강화 할인권은 받은 만큼 쌓이고 하나씩 사라진다", async () => {
    for (let i = 0; i < 3; i++) await give("a", forge);
    let l = await EC.enhanceCouponsOf("a"); assert.deepEqual([l[0].pct, l[0].have], [20, 3]);
    assert.ok(await EC.useEnhanceCoupon("a", l[0].id)); l = await EC.enhanceCouponsOf("a"); assert.equal(l[0].have, 2);
  });
} finally {
  await mg.connection.db.dropDatabase(); await mg.disconnect();
}
console.log(`통과 ${ok} · 실패 ${bad}`); process.exit(bad ? 1 : 0);
