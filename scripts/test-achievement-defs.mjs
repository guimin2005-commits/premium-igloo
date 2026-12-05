// 업적 관리 화면 규칙 검사(DB 없음) — node scripts/test-achievement-defs.mjs
//    코드 표 + 저장 값 덧씌우기 · 꺼짐 · 새 업적 · 검사 · 받기 판정이 같은 목록을 쓰는지
import assert from "node:assert/strict";
import {
  ACHIEVEMENTS, ACHIEVEMENT_STATS, achievementOf, activeAchievementDefs, buildAchievementView, isUnlocked, mergeAchievementDefs,
  normalizeAchievementItem, rarityCounts, savedAchievementItems, statsFromParts,
} from "../lib/achievements.js";

let pass = 0;
const fails = [];
const test = (name, fn) => {
  try { fn(); pass++; console.log(`  ok   ${name}`); }
  catch (e) { fails.push(name); console.log(`  FAIL ${name}\n       ${String(e?.message || e).split("\n").join("\n       ")}`); }
};
const S = (over = {}) => ({ ...statsFromParts({}), ...over });
const ITEM = { key: "a_test0001", group: "voice", title: "새 업적", desc: "누적 음성 {n}분", icon: "music-earbuds", stat: "voiceMin", goal: 5000, xp: 1234, point: 2 };

test("저장 값이 없으면 코드 표와 같다", () => {
  for (const v of [null, undefined, {}, { items: [] }, { items: "x" }]) {
    const m = mergeAchievementDefs(v);
    assert.equal(m.length, ACHIEVEMENTS.length);
    m.forEach((d, i) => {
      const a = ACHIEVEMENTS[i];
      for (const k of ["key", "group", "title", "desc", "icon", "stat", "goal", "unit", "xp", "point", "hidden", "cmp"]) assert.equal(d[k], a[k], `${a.key}.${k}`);
    });
  }
});
test("코드 표 업적의 stat · unit · cmp 가 조건 목록과 맞는다", () => {
  const of = new Map(ACHIEVEMENT_STATS.map((s) => [s.stat, s]));
  for (const a of ACHIEVEMENTS) {
    const s = of.get(a.stat);
    assert.ok(s, `${a.key} 조건 ${a.stat} 이 목록에 없다`);
    assert.equal(a.unit, s.unit, `${a.key} 단위`);
    assert.equal(a.cmp, s.cmp === "le" ? "le" : "ge", `${a.key} 비교`);
  }
});
test("코드 표 업적을 그대로 저장해도 같은 뜻이다(왕복)", () => {
  const value = { items: ACHIEVEMENTS.map((a) => ({ key: a.key, group: a.group, title: a.title, desc: a.tpl, icon: a.icon, stat: a.stat, goal: a.goal, xp: a.xp, point: a.point })) };
  assert.equal(savedAchievementItems(value).length, ACHIEVEMENTS.length, "검사에서 빠진 줄이 있다");
  const m = mergeAchievementDefs(value);
  m.forEach((d, i) => {
    const a = ACHIEVEMENTS[i];
    for (const k of ["key", "group", "title", "desc", "icon", "stat", "goal", "unit", "xp", "point", "hidden", "cmp"]) assert.equal(d[k], a[k], `${a.key}.${k}`);
  });
});
test("코드 표 업적 고치기 — 목표를 바꾸면 설명도 바뀐다", () => {
  const a = ACHIEVEMENTS.find((x) => x.key === "voice_100");
  const m = mergeAchievementDefs({ items: [{ key: a.key, group: a.group, title: "바꾼 이름", desc: a.tpl, icon: a.icon, stat: a.stat, goal: 200, xp: 7, point: 0 }] });
  const d = m.find((x) => x.key === a.key);
  assert.equal(d.title, "바꾼 이름");
  assert.equal(d.desc, "누적 음성 200분");
  assert.equal(d.edited, true);
  assert.equal(m.length, ACHIEVEMENTS.length);
  assert.equal(m.findIndex((x) => x.key === a.key), ACHIEVEMENTS.findIndex((x) => x.key === a.key), "자리가 그대로");
});
test("새 업적은 뒤에 붙고 판정된다", () => {
  const defs = activeAchievementDefs({ items: [ITEM] });
  assert.equal(defs.length, ACHIEVEMENTS.length + 1);
  const d = defs[defs.length - 1];
  assert.equal(d.key, ITEM.key);
  assert.equal(d.unit, "분");
  assert.equal(d.desc, "누적 음성 5,000분");
  assert.equal(isUnlocked(d, S({ voiceMin: 4999 })), false);
  assert.equal(isUnlocked(d, S({ voiceMin: 5000 })), true);
  assert.equal(achievementOf(ITEM.key, defs).key, ITEM.key);
  assert.equal(achievementOf(ITEM.key), null, "코드 표에는 없다");
});
test("꺼진 업적은 유저 목록 · 받기 · 희귀도에서 빠진다", () => {
  const a = ACHIEVEMENTS[0];
  const value = { items: [{ key: a.key, group: a.group, title: a.title, desc: a.tpl, icon: a.icon, stat: a.stat, goal: a.goal, xp: a.xp, point: a.point, off: true }] };
  const defs = activeAchievementDefs(value);
  assert.equal(defs.length, ACHIEVEMENTS.length - 1);
  assert.equal(achievementOf(a.key, defs), null);
  assert.equal(mergeAchievementDefs(value).find((d) => d.key === a.key).off, true, "관리 목록에는 남는다");
  const v = buildAchievementView({ stats: S({ level: 1000 }), records: [{ key: a.key, unlockedAt: new Date(), claimedAt: null }], rarity: null, live: true, defs });
  assert.ok(!v.items.some((i) => i.key === a.key));
  assert.ok(!v.newly.includes(a.key), "새로 깬 알림에도 안 뜬다");
  assert.ok(!(a.key in rarityCounts([], new Map(), defs).counts));
});
test("숨겨진 분류는 잠겨 있는 동안 가린다", () => {
  const defs = activeAchievementDefs({ items: [{ ...ITEM, group: "hidden" }] });
  const v = buildAchievementView({ stats: S(), records: [], rarity: null, live: false, defs });
  const it = v.items.find((i) => i.key === ITEM.key);
  assert.equal(it.hidden, true);
  assert.equal(it.desc, "");
  assert.equal(it.reward.xp, 0);
});
test("순위 조건은 값이 있고 목표 이하일 때만", () => {
  const d = activeAchievementDefs({ items: [{ ...ITEM, stat: "rank", desc: "랭킹 {n}위 안", goal: 5 }] }).at(-1);
  assert.equal(d.cmp, "le");
  assert.equal(isUnlocked(d, S({ rank: 0 })), false);
  assert.equal(isUnlocked(d, S({ rank: 5 })), true);
  assert.equal(isUnlocked(d, S({ rank: 6 })), false);
});
test("한 번이면 되는 조건은 목표가 늘 1", () => {
  assert.equal(normalizeAchievementItem({ ...ITEM, stat: "skinOn", goal: 99 }).value.goal, 1);
});
test("잘못된 값은 돌려보낸다", () => {
  const bad = [
    { title: "" }, { desc: "" }, { group: "nope" }, { stat: "nope" }, { goal: 0 }, { goal: 1.5 }, { goal: "x" }, { goal: null },
    { icon: "no-such-art" }, { icon: "" }, { xp: -1 }, { xp: 1000001 }, { point: 1001 }, { xp: 1.5 }, { title: "가".repeat(41) }, { desc: "가".repeat(61) },
    { stat: "badges", goal: 4 }, { stat: "level", goal: 1001 },
  ];
  for (const o of bad) assert.ok(normalizeAchievementItem({ ...ITEM, ...o }).error, JSON.stringify(o));
  assert.ok(normalizeAchievementItem({ ...ITEM, key: "" }).error);
  assert.ok(normalizeAchievementItem(ITEM).value);
  assert.equal(normalizeAchievementItem({ ...ITEM, icon: "art:music-earbuds" }).value.icon, "music-earbuds");
});
test("모르는 아이콘 줄도 꺼짐 · 보상 · 새 업적이 유지된다(저장할 때만 검사)", () => {
  const a = ACHIEVEMENTS.find((x) => x.key === "lv_1000");
  const value = { items: [
    { key: a.key, group: a.group, title: a.title, desc: a.tpl, icon: "no-such-art", stat: a.stat, goal: a.goal, xp: 50000, point: 0, off: true },
    { ...ITEM, icon: "no-such-art" },
  ] };
  assert.ok(normalizeAchievementItem(value.items[1]).error, "저장은 거절");
  const m = mergeAchievementDefs(value);
  const d = m.find((x) => x.key === a.key);
  assert.equal(d.off, true, "꺼 둔 업적이 살아나면 안 된다");
  assert.equal(d.xp, 50000, "보상이 코드 표 값으로 돌아가면 안 된다");
  assert.ok(m.some((x) => x.key === ITEM.key), "새 업적이 사라지면 안 된다");
  assert.equal(activeAchievementDefs(value).some((x) => x.key === a.key), false);
});
test("저장 값이 깨져 있어도 유저 화면은 안 깨진다", () => {
  const m = mergeAchievementDefs({ items: [null, 3, { key: "x" }, { ...ITEM, stat: "gone" }, ITEM, { ...ITEM, title: "겹침" }] });
  assert.equal(m.length, ACHIEVEMENTS.length + 1);
  assert.equal(m.at(-1).title, "새 업적", "겹치면 앞의 것");
});

console.log(`\n통과 ${pass} · 실패 ${fails.length}`);
if (fails.length) process.exit(1);
