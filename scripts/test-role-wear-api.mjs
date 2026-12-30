// 역할 착용 API(app/api/xp/role-wear)를 가짜 디스코드 · 가짜 DB 로 돌려 보는 시험 — node scripts/test-role-wear-api.mjs (진짜 디스코드 · DB 를 부르지 않는다)
import assert from "assert";
import { registerHooks } from "module";
import { pathToFileURL } from "url";
import path from "path";
const root = path.resolve(import.meta.dirname, "..");
const W = (globalThis.W = {});
const stub = (code) => "data:text/javascript," + encodeURIComponent(code);
const STUB = {
  "next/server": stub("export const NextResponse = { json: (b, o) => ({ body: b, status: o?.status || 200 }) };"),
  "@/lib/mongodb": stub("export const connectToDatabase = async () => {};"),
  "@/lib/apiAuth": stub("export const requireUser = async () => ({ userId: 'u', session: {} }); export const denyIfMaintenance = async () => null;"),
  "@/lib/levelAccess": stub("export const denyIfLevelClosed = async () => null;"),
  "@/lib/itemGearServer": stub("export const gearOpen = () => W.open;"),
  "@/lib/discordMember": stub("export const fetchGuildMember = async () => W.absent ? { status: 'absent' } : { status: 'ok', member: { roles: [...W.roles] } }; export const forgetGuildMember = () => {};"),
  "@/lib/catalogDraft": stub("export const catalogFind = async () => W.items;"),
  "@/models/Item": stub("export default {};"),
  "@/models/Purchase": stub("export default { find: () => ({ lean: async () => W.rows }) };"),
  "@/models/BotSetting": stub("export default { findOne: () => ({ lean: async () => ({ supporterRoleId: '500' }) }) };"),
  "@/models/RoleConfig": stub("export default { find: () => ({ lean: async () => [{ roleId: '600' }] }) };"),
  "@/models/UserXp": stub(`export default {
    findOne: () => ({ lean: async () => ({ roleWear: { off: [...W.off], kept: [...W.kept] } }) }),
    updateOne: async (q, u) => {
      if (u.$set?.['roleWear.lock']) { if (W.lock) { const e = new Error('dup'); e.code = 11000; throw e; } W.lock = true; return { matchedCount: 1, upsertedCount: 0 }; }
      if (u.$unset) W.lock = false;
      for (const k of ['off', 'kept']) { for (const id of u.$addToSet?.['roleWear.' + k]?.$each || []) W[k].add(id); for (const id of u.$pull?.['roleWear.' + k]?.$in || []) W[k].delete(id); }
      return { matchedCount: 1 };
    } };`),
};
registerHooks({
  resolve(s, c, next) {
    if (STUB[s]) return { url: STUB[s], shortCircuit: true, format: "module" };
    if (s.startsWith("@/")) return { url: pathToFileURL(path.join(root, s.slice(2) + ".js")).href, shortCircuit: true, format: "module" };
    return next(s, c);
  },
});
process.env.DISCORD_GUILD_ID = "1";
process.env.DISCORD_BOT_TOKEN = "x";
for (const k of ["AUTH", "UNAUTH", "SCRIM", "BOOSTER", "SUPPORTER"]) delete process.env[`DISCORD_${k}_ROLE_ID`];
const R = (id, position, permissions = "0") => ({ id, name: id, position, permissions, managed: false });
globalThis.fetch = async (url, o = {}) => {
  const p = String(url).split("/api/v10")[1], ok = (b) => ({ ok: true, status: 200, json: async () => b });
  if (p === "/guilds/1/roles") return ok([R("1", 0), R("11111", 5, String(1 << 24)), R("22222", 6), R("33333", 7), R("500", 4), R("600", 3), R("77777", 8, "8"), R("99999", 90)]);
  if (p === "/users/@me") return ok({ id: "bot" });
  if (p === "/guilds/1/members/bot") return ok({ roles: ["99999"] });
  const m = p.match(/^\/guilds\/1\/members\/u\/roles\/(\d+)$/);
  assert(m, "모르는 주소 " + p);
  W.calls.push(`${o.method} ${m[1]}`);
  // 떼는 순간 보유 기록이 이미 있어야 한다
  if (o.method === "DELETE") W.savedBefore.push(W.off.has(m[1]) || W.kept.has(m[1]));
  if (W.failOn === `${o.method} ${m[1]}`) return { ok: false, status: 403, json: async () => ({ code: 50013 }) };
  if (o.method === "PUT") W.roles.add(m[1]); else W.roles.delete(m[1]);
  return ok({});
};
const { POST } = await import(pathToFileURL(path.join(root, "app/api/xp/role-wear/route.js")).href);
const reset = (o = {}) => Object.assign(W, { open: true, absent: false, roles: new Set(), items: ["11111", "22222", "33333", "500", "600", "77777"].map((roleId) => ({ type: "role", roleId })), rows: [], off: new Set(), kept: new Set(), lock: false, calls: [], savedBefore: [], failOn: "" }, o);
const send = (roleId, on) => POST({ json: async () => ({ roleId, on }) });
const buy = (roleId, o = {}) => ({ roleId, status: "completed", expiresAt: null, consumedAt: null, ...o });
let n = 0;
const t = async (name, o, f) => { reset(o); await f(); assert.equal(W.lock, false, "잠금이 남았다"); n++; console.log("✓", name); };

await t("벗기 — 기록 없는 역할은 보관 기록부터 남기고 뗀다", { roles: new Set(["11111", "600"]) }, async () => {
  const r = await send("11111", false);
  assert.deepEqual([r.status, r.body.worn, [...W.kept], [...W.off], W.calls, W.savedBefore, [...W.roles]], [200, [], ["11111"], [], ["DELETE 11111"], [true], ["600"]]);
});
await t("다시 착용 — 보관 기록이 근거가 되고, 붙은 뒤 지워진다", { kept: new Set(["11111"]) }, async () => {
  const r = await send("11111", true);
  assert.deepEqual([r.status, r.body.worn, [...W.kept], [...W.roles]], [200, ["11111"], [], ["11111"]]);
});
await t("하나만 — 새 역할을 붙인 뒤 앞의 것을 뗀다 · 등급과 서포터즈는 그대로", { roles: new Set(["11111", "500", "600"]), rows: [buy("22222")], off: new Set(["22222"]) }, async () => {
  const r = await send("22222", true);
  assert.deepEqual([W.calls, r.body.worn, [...W.kept], [...W.off], [...W.roles].sort()], [["PUT 22222", "DELETE 11111"], ["22222"], ["11111"], [], ["22222", "500", "600"]]);
});
await t("못 붙이면 앞의 것은 그대로 · 기록도 되돌린다", { roles: new Set(["11111"]), rows: [buy("22222")], failOn: "PUT 22222" }, async () => {
  const r = await send("22222", true);
  assert.deepEqual([r.status, W.calls, [...W.kept], [...W.roles]], [502, ["PUT 22222"], [], ["11111"]]);
});
await t("못 떼면 아직 착용 중으로 남는다", { roles: new Set(["11111"]), failOn: "DELETE 11111" }, async () => {
  const r = await send("11111", false);
  assert.deepEqual([r.status, r.body.worn, [...W.kept]], [502, ["11111"], []]);
});
await t("산 역할은 off 로 적힌다", { roles: new Set(["22222"]), rows: [buy("22222")] }, async () => {
  await send("22222", false);
  assert.deepEqual([[...W.off], [...W.kept]], [["22222"], []]);
});
await t("기간이 끝났거나 환불된 역할은 벗어도 영구로 남지 않는다", { roles: new Set(["22222", "33333"]), rows: [buy("22222", { expiresAt: new Date(Date.now() - 1000) }), buy("33333", { status: "refunded" })] }, async () => {
  await send("22222", false);
  await send("33333", false);
  assert.deepEqual([[...W.off], [...W.kept], [...W.roles]], [[], [], []]);
});
await t("안 가진 역할 · 서포터즈 · 등급 · 운영 권한 역할은 거절", { roles: new Set(["500", "600", "77777"]) }, async () => {
  for (const [id, on] of [["11111", true], ["500", false], ["600", false], ["77777", false], ["88888", true]]) assert.equal((await send(id, on)).status, 400, id);
  assert.deepEqual(W.calls, []);
});
await t("시즌 3 전 · 서버에 없는 사람 · 이상한 요청은 거절", {}, async () => {
  W.open = false; assert.equal((await send("11111", true)).status, 403);
  W.open = true; W.absent = true; assert.equal((await send("11111", true)).status, 400);
  W.absent = false; assert.equal((await send("abc", true)).status, 400); assert.equal((await send("11111", "yes")).status, 400);
});
reset({ lock: true, kept: new Set(["11111"]) });
assert.equal((await send("11111", true)).status, 409);
assert.deepEqual([W.calls, W.lock], [[], true]);
console.log("✓ 겹쳐 누르면 하나만 처리한다");
console.log(`${n + 1}개 통과`);
