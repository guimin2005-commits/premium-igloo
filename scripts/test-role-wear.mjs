// 역할 「착용」 규칙(lib/roleWear.js ↔ bot/src/roleWear.js) · 보유 판정 시험 — node scripts/test-role-wear.mjs (DB · 디스코드 없음)
import fs from "fs";
import assert from "assert";
import * as R from "../lib/roleWear.js";
const root = new URL("..", import.meta.url);
let n = 0;
const t = (name, f) => { f(); n++; console.log("✓", name); };
const S = (...a) => new Set(a);
const W = S("mom", "adult", "kid");

t("사이트와 봇 파일이 글자 그대로 같다", () => assert.equal(fs.readFileSync(new URL("lib/roleWear.js", root), "utf8"), fs.readFileSync(new URL("bot/src/roleWear.js", root), "utf8")));
t("착용할 수 있는 역할 — 역할 유형만 · 서포터즈 · 등급 · 운영 권한 · 봇보다 높은 역할 제외", () => {
  const roles = { mom: { id: "mom", permissions: String(1 << 24), position: 5 }, sup: { id: "sup", permissions: "0", position: 5 }, gold: { id: "gold", permissions: "0", position: 5 }, staff: { id: "staff", permissions: "8", position: 5 }, high: { id: "high", permissions: "0", position: 50 }, boost: { id: "boost", managed: true, permissions: "0", position: 5 }, weird: { id: "weird", permissions: "abc", position: 5 }, thing: { id: "thing", permissions: "0", position: 5 }, g: { id: "g", permissions: "0", position: 0 } };
  const items = [...Object.keys(roles), "gone"].map((id) => ({ type: id === "thing" ? "item" : "role", roleId: id })).concat([{ type: "role", roleId: "" }, null]);
  assert.deepEqual([...R.wearableRoles({ items, roleOf: (id) => roles[id], exclude: S("sup", "gold"), guildId: "g", botTop: 20 })], ["mom"]);
  assert.equal(R.isStaffPerms(BigInt(8)), true); // 봇(discord.js)은 BigInt 로 준다
});
t("숨긴 아이템뿐인 역할 · 역할이 아닌 아이템으로도 보이는 역할은 뺀다", () => {
  const items = [{ type: "role", roleId: "a", visible: false }, { type: "role", roleId: "b" }, { type: "perk", roleId: "b" }, { type: "role", roleId: "c" }, { type: "perk", roleId: "c", visible: false }];
  assert.deepEqual([...R.wearableRoles({ items, roleOf: (id) => ({ id, permissions: "0", position: 1 }), exclude: S(), guildId: "g", botTop: 20 })], ["c"]);
});
t("하나만 — 다른 것을 착용하면 앞의 것이 빠지고, 빠지는 것은 먼저 적힌다", () => {
  assert.deepEqual(R.wearPlan({ on: true, roleId: "adult", held: S("mom", "gold"), wearable: W, bought: S("adult"), kept: S() }), { add: ["adult"], remove: ["mom"], off: [], kept: ["mom"] });
  assert.deepEqual(R.wearPlan({ on: true, roleId: "mom", held: S("adult"), wearable: W, bought: S("adult"), kept: S("mom") }), { add: ["mom"], remove: ["adult"], off: ["adult"], kept: [] });
});
t("등급 · 서포터즈처럼 착용 대상이 아닌 역할은 건드리지 않는다", () => {
  assert.deepEqual(R.wearPlan({ on: true, roleId: "mom", held: S("gold", "sup"), wearable: W, bought: S(), kept: S("mom") }).remove, []);
  assert.equal(R.wearPlan({ on: false, roleId: "gold", held: S("gold"), wearable: W, bought: S(), kept: S() }), null);
});
t("해제 — 기록이 있으면 off, 없으면 kept · 이미 여럿 가진 사람은 누른 것만 벗는다", () => {
  assert.deepEqual(R.wearPlan({ on: false, roleId: "mom", held: S("mom", "kid"), wearable: W, bought: S(), kept: S() }), { add: [], remove: ["mom"], off: [], kept: ["mom"] });
  assert.deepEqual(R.wearPlan({ on: false, roleId: "mom", held: S("mom"), wearable: W, bought: S("mom"), kept: S() }).off, ["mom"]);
  assert.deepEqual(R.wearPlan({ on: false, roleId: "mom", held: S(), wearable: W, bought: S("mom"), kept: S() }).remove, []);
});
t("가지지 않은 역할은 착용할 수 없다", () => assert.equal(R.wearPlan({ on: true, roleId: "mom", held: S("kid"), wearable: W, bought: S(), kept: S() }), null));
t("새로 받은 역할 — 착용 중인 게 없으면 바로, 있으면 인벤토리에만 · 벗어 둔 역할의 연장은 다시 붙이지 않는다", () => {
  const g = (o) => R.wearOnGrant({ roleId: "mom", held: S(), wearable: W, off: S(), ...o });
  assert.equal(g({}), true);
  assert.equal(g({ held: S("gold") }), true);
  assert.equal(g({ held: S("kid") }), false);
  assert.equal(g({ off: S("mom"), renew: true }), false);
  assert.equal(g({ off: S("mom") }), true); // 옛 기록이 남아 있어도 새로 산 것이면 붙인다
  assert.equal(g({ held: S("mom", "kid"), renew: true }), true);
  assert.equal(g({ roleId: "gold", held: S("kid") }), true); // 착용 대상이 아니면 예전처럼 늘 붙는다
});
t("벗어 둔 목록 — 디스코드에 실제로 있으면 착용 중", () => {
  assert.deepEqual([...R.offNow(["mom", "kid"], S("kid"))], ["mom"]);
  assert.deepEqual([...R.offNow(["mom"], null)], ["mom"]);
  assert.deepEqual([...R.offNow(undefined, S())], []);
});
// 보유 판정 — "@/lib/booster" 는 node 가 못 읽어 그 줄만 바꿔 불러온다
const src = fs.readFileSync(new URL("lib/ownedItems.js", root), "utf8").replace(/import .*booster";/, "const isBoosterPerkItem = () => false;").replace(/"@\/lib\//g, `"${new URL("lib/", root).href}`).replace(/(roleWear)"/, '$1.js"');
const { ownedItems } = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
t("벗어 둔 역할 아이템의 능력은 빠지고, 다시 착용하면 붙는다 · 다른 아이템은 그대로", () => {
  const items = [{ _id: "i1", type: "role", roleId: "mom" }, { _id: "i2", type: "item" }];
  const purchases = [{ status: "completed", itemRef: "i1", roleId: "mom", itemType: "role" }, { status: "completed", itemRef: "i2", itemType: "item" }];
  const ids = (o) => ownedItems({ purchases, items, shopItems: [], ...o }).map((i) => i._id);
  assert.deepEqual(ids({ heldRoles: ["mom"], roleOff: [] }), ["i1", "i2"]);
  assert.deepEqual(ids({ heldRoles: [], roleOff: ["mom"] }), ["i2"]);
  assert.deepEqual(ids({ heldRoles: null, roleOff: ["mom"] }), ["i2"]);
  assert.deepEqual(ids({ heldRoles: ["mom"], roleOff: ["mom"] }), ["i1", "i2"]);
  assert.deepEqual(ids({ heldRoles: [] }), ["i1", "i2"]); // 안 만진 사람은 예전 그대로
});
console.log(`${n}개 통과`);
