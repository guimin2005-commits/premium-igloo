// lib/pets.js 검사 — node scripts/test-pets.mjs
//    고르기 · 자란 값 · 단계 · 바꿔 끼우기 · 그림 파일을 본다. DB · 서버 없이 돈다.
import assert from "node:assert/strict";
import fs from "node:fs";
import { PETS, PET_NONE, PET_STAGES, pickPet, petGrowthOf, petStageOf, petInfoOf, petArtOf, petWearSet, petsOf } from "../lib/pets.js";

let pass = 0;
const fails = [];
const test = (name, fn) => {
  try { fn(); pass++; console.log(`  ok   ${name}`); }
  catch (e) { fails.push(name); console.log(`  FAIL ${name}\n       ${String(e?.message || e).split("\n").join("\n       ")}`); }
};

test("그림 파일이 네 마리 다 있다 · 눈 깜빡임 겹이 든 원본", () => {
  assert.equal(PETS.length, 4);
  for (const p of PETS) {
    const src = fs.readFileSync(`public${petArtOf(p.v)}`, "utf8");
    assert.ok(src.startsWith("<svg xmlns="), p.v);
    assert.ok(src.includes('class="eo"') && src.includes('class="ec"'), p.v);
  }
  assert.equal(petArtOf("없음"), "");
  assert.deepEqual(petsOf("fox"), ["fox"]);
  assert.deepEqual(petsOf("없음"), []);
});
test("고르기 — 가진 것만, 안 고름 · 끔 · 없어진 펫은 빈 값", () => {
  assert.equal(pickPet(["fox"], "fox"), "fox");
  assert.equal(pickPet(["fox"], "seal"), "");
  assert.equal(pickPet(["fox"], ""), "");
  assert.equal(pickPet(["fox"], PET_NONE), "");
  assert.equal(pickPet(null, "fox"), "");
});
test("자란 값 — 끼고 있는 펫만 낀 뒤로 번 XP 가 붙는다", () => {
  const doc = { petPick: "fox", petBaseXp: 1000, earnedXp: 1500, petGrown: { fox: 200, seal: 70 } };
  assert.equal(petGrowthOf(doc, "fox"), 700);
  assert.equal(petGrowthOf(doc, "seal"), 70);
  assert.equal(petGrowthOf(doc, "bear"), 0);
  assert.equal(petGrowthOf(null, "fox"), 0);
  // 값이 어긋나도(기준이 더 크다) 음수가 되지 않는다
  assert.equal(petGrowthOf({ petPick: "fox", petBaseXp: 900, earnedXp: 100, petGrown: { fox: 5 } }, "fox"), 5);
});
test("단계 경계 · 다음 단계까지 비율", () => {
  const [a, b, c] = PET_STAGES;
  assert.equal(petStageOf(0).stage, 1);
  assert.equal(petStageOf(b.min - 1).stage, 1);
  assert.equal(petStageOf(b.min).stage, 2);
  assert.equal(petStageOf(c.min - 1).stage, 2);
  assert.equal(petStageOf(c.min).stage, 3);
  assert.equal(petStageOf(a.min).pct, 0);
  assert.equal(petStageOf(b.min / 2).pct, 50);
  assert.equal(petStageOf(c.min * 3).pct, 100);
  assert.equal(petStageOf(c.min * 3).next, 0);
  assert.equal(petStageOf(-5).growth, 0);
});
test("화면 값 — 없는 펫은 null", () => {
  assert.equal(petInfoOf({}, "없음"), null);
  const i = petInfoOf({ petPick: "seal", petBaseXp: 0, earnedXp: 500000 }, "seal");
  assert.deepEqual([i.key, i.art, i.stage, i.stageLabel], ["seal", "/pets/seal.svg", 2, "2단계"]);
});
test("바꿔 끼우기 — 자란 값은 펫마다 남고, 다시 끼면 이어서 자란다", () => {
  let doc = { earnedXp: 1000 };
  // 처음 낀다
  let set = petWearSet(doc, "fox");
  assert.deepEqual(set, { petPick: "fox", petBaseXp: 1000 });
  doc = { ...doc, ...set, earnedXp: 1600 };
  assert.equal(petGrowthOf(doc, "fox"), 600);
  // 다른 펫으로
  set = petWearSet(doc, "seal");
  assert.deepEqual(set, { petPick: "seal", petBaseXp: 1600, "petGrown.fox": 600 });
  doc = { earnedXp: 2000, petPick: "seal", petBaseXp: 1600, petGrown: { fox: 600 } };
  assert.equal(petGrowthOf(doc, "seal"), 400);
  assert.equal(petGrowthOf(doc, "fox"), 600);
  // 다시 여우 — 물범 몫을 남기고 여우는 600 에서 이어 간다
  set = petWearSet(doc, "fox");
  assert.deepEqual(set, { petPick: "fox", petBaseXp: 2000, "petGrown.seal": 400 });
  doc = { earnedXp: 2100, petPick: "fox", petBaseXp: 2000, petGrown: { fox: 600, seal: 400 } };
  assert.equal(petGrowthOf(doc, "fox"), 700);
  // 해제 — 번 XP 가 늘어도 더 안 자란다
  set = petWearSet(doc, "");
  assert.deepEqual(set, { petPick: "", petBaseXp: 2100, "petGrown.fox": 700 });
  doc = { earnedXp: 9000, petPick: "", petBaseXp: 2100, petGrown: { fox: 700, seal: 400 } };
  assert.equal(petGrowthOf(doc, "fox"), 700);
});

console.log(`\n${pass} ok · ${fails.length} fail`);
if (fails.length) process.exit(1);
