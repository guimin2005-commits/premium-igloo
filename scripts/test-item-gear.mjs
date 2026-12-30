// 아이템 「장착」 · 강화 규칙(lib/itemGear.js ↔ bot/src/itemGear.js) 시험 — node scripts/test-item-gear.mjs (DB 없음)
import fs from "fs";
import assert from "assert";
import * as G from "../lib/itemGear.js";
const root = new URL("..", import.meta.url);
let n = 0;
const t = (name, f) => { f(); n++; console.log("✓", name); };

t("사이트와 봇 파일이 글자 그대로 같다", () => assert.equal(fs.readFileSync(new URL("lib/itemGear.js", root), "utf8"), fs.readFileSync(new URL("bot/src/itemGear.js", root), "utf8")));
t("장착 대상 — 채팅 · 음성 능력만, 역할 유형 제외", () => {
  assert(G.isGearItem({ type: "item", effects: [{ on: "voice" }] }));
  assert(G.isGearItem({ type: "item", chatBuffXp: 50 }));
  assert(!G.isGearItem({ type: "role", effects: [{ on: "voice" }] }));
  assert(!G.isGearItem({ type: "item", effects: [{ on: "enhanceDiscount" }, { on: "attend" }, { on: "questBonus" }] }));
});
t("횟수 · 값 · 확률", () => {
  assert.deepEqual(["uncommon", "rare", "epic", "legendary", null, "common", "mythic", "relic"].map(G.gearMaxOf), [3, 5, 7, 10, 3, 3, 10, 10]);
  assert.equal(G.gearCostOf("legendary", 9), 2390000);
  assert.equal(G.gearCostOf("rare", 5), null);
  assert.deepEqual([0, 7, 9, 10].map((l) => G.gearOddsOf(l)), [100, 40, 20, null]);
  assert.equal(G.gearOddsOf(9, 16), 20); // 실패해도 확률은 그대로
});
t("단계 하락 — 모든 등급, 단계가 높을수록 커지고, 하락은 실패 안에서만", () => {
  assert.equal(G.GEAR_DROP.length, G.GEAR_ODDS.length);
  assert.deepEqual([0, 1, 9, 10].map(G.gearDropOf), [0, 1, 15, 0]);
  for (let l = 0; l < 10; l++) {
    const got = { 1: 0, 0: 0, "-1": 0 };
    for (let r = 0; r < 100; r++) got[G.gearRoll(l, r)]++;
    assert.deepEqual([got[1], got["-1"]], [G.gearOddsOf(l), G.gearDropOf(l)], `+${l}`);
    if (l) assert(G.gearDropOf(l) > G.gearDropOf(l - 1));
  }
  for (const r of ["uncommon", "rare", "epic", "legendary"]) assert(G.gearDropOf(G.gearMaxOf(r) - 1) > 0, r);
});
t("강화한 능력", () => {
  assert.equal(G.boostEffect({ on: "voice", mode: "add", amount: 300 }, 7).amount, 510);
  assert.equal(G.boostEffect({ on: "voice", mode: "add", amount: 300 }, 10).amount, 600);
  assert.equal(G.boostEffect({ on: "voice", mode: "percent", amount: 15 }, 1).amount, 16.5);
  const s = G.boostEffect({ on: "voiceStay", mode: "percent", amount: 1, minMinutes: 30, maxPct: 10 }, 3);
  assert.deepEqual([s.amount, s.maxPct, s.minMinutes], [1.3, 13, 30]);
  const c = G.boostEffect({ on: "voiceCandy", minMinutes: 60, amount: 1 }, 5, [{ w: 100, min: 100, max: 800 }]);
  assert.deepEqual(c.candyTiers, [{ w: 100, min: 150, max: 1200 }]);
  const j = G.boostEffect({ on: "chatJackpot", mode: "add", chance: 1, amount: 5000 }, 10);
  assert.deepEqual([j.amount, j.chance], [10000, 1]);
  assert.equal(G.boostEffect({ on: "attend", mode: "add", amount: 100 }, 5).amount, 100);
});
t("장착 여부에 따른 효과", () => {
  const list = [{ on: "voice", mode: "add", amount: 100 }, { on: "attend", mode: "add", amount: 50 }];
  assert.deepEqual(G.gearEffects(list, { gear: true, on: false, lv: 5 }).map((e) => e.on), ["attend"]);
  assert.deepEqual(G.gearEffects(list, { gear: true, on: false, base: true, lv: 5 }).map((e) => e.amount), [100, 50]);
  assert.deepEqual(G.gearEffects(list, { gear: true, on: true, lv: 5 }).map((e) => e.amount), [150, 50]);
  assert.equal(G.gearEffects(list, null), list);
});
const own = (k) => new Map(Array.from({ length: k }, (_, i) => ["i" + i, 100 + i]));
t("칸 — 처음 4칸, 시즌 3 전에 7개면 7칸, 그 뒤 얻은 건 안 센다", () => {
  assert.equal(G.gearStateOf({ own: own(2), from: 1e9 }).slots, 4);
  assert.equal(G.gearStateOf({ own: own(7), from: 1e9 }).slots, 7);
  assert.equal(G.gearStateOf({ own: own(12), from: 1e9 }).slots, 9);
  assert.equal(G.gearStateOf({ own: own(7), from: 103 }).slots, 4);
  const s = G.gearStateOf({ own: own(7), from: 1e9, gear: { slots: 1 } });
  assert.deepEqual([s.slots, s.nextCost], [8, 11900000]);
  assert.equal(G.gearStateOf({ own: own(1), from: 0 }).nextCost, 790000);
  assert.equal(G.gearStateOf({ own: own(1), from: 0, gear: { slots: 5 } }).nextCost, null);
});
t("저절로 장착 · 고른 것 유지 · 새 아이템은 빈 칸에만", () => {
  assert.deepEqual(G.gearStateOf({ own: own(6), from: 0 }).on, ["i0", "i1", "i2", "i3"]);
  assert.deepEqual(G.gearStateOf({ own: own(6), from: 0, gear: { on: ["i5"], off: ["i0", "i1", "i2", "i3"] } }).on, ["i5", "i4"]);
  assert.deepEqual(G.gearStateOf({ own: own(3), from: 0, gear: { on: [], off: ["i0", "i1", "i2"] } }).on, []);
  assert.deepEqual(G.gearStateOf({ own: own(2), from: 0, gear: { on: ["없음", "i1", "i1"], off: [] } }).on, ["i1", "i0"]);
});
t("영구 · 기간제 나누기", () => {
  const { perm, timed } = G.splitOwned([{ id: "a", exp: 0, at: 5 }, { id: "a", exp: 0, at: 3 }, { id: "a", exp: 99, at: 1 }, { id: "b", exp: 10, at: 1 }], 50);
  assert.deepEqual([[...perm], [...timed]], [[["a", 3]], ["a"]]);
});
console.log(`${n}개 통과`);
