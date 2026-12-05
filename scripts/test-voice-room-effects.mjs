// 음성채널 「권한」 효과 시험 — node scripts/test-voice-room-effects.mjs
//   사이트 lib/itemEffects.js 의 새 묶음 access(음성채널 이름 · 인원 · 잠금 · 숨김)와 봇 사본(bot/src/itemEffects.js)이 같은지
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  EFFECT_KINDS, TRIGGER_OF, ACCESS_KEYS, normalizeEffects, describeEffect, perksOfItems, effectTilesOf,
} from "../lib/itemEffects.js";

let n = 0;
const ok = (name, fn) => { fn(); n++; console.log("  ✓", name); };

const KEYS = ["voiceRoomName", "voiceRoomLimit", "voiceRoomLock", "voiceRoomHide"];
const TEXT = { voiceRoomName: "음성채널 이름 바꾸기", voiceRoomLimit: "음성채널 인원 정하기", voiceRoomLock: "음성채널 잠금", voiceRoomHide: "음성채널 숨김" };

ok("묶음 「권한」 · 키 4개", () => {
  assert.ok(EFFECT_KINDS.some((k) => k.v === "access" && k.l === "권한"));
  assert.deepEqual(ACCESS_KEYS, KEYS);
  for (const k of KEYS) assert.equal(TRIGGER_OF[k].kind, "access");
});

ok("크기 없이 정리", () => {
  const [e] = normalizeEffects([{ on: "voiceRoomLock", amount: 50 }]);
  assert.equal(e.on, "voiceRoomLock");
  assert.equal(e.mode, "add");
  assert.equal(e.amount, 1);
});

ok("효과 문구는 이름 그대로", () => {
  for (const k of KEYS) assert.equal(describeEffect({ on: k, mode: "add", amount: 1 }), TEXT[k]);
});

ok("타일", () => {
  const tiles = effectTilesOf({ type: "item", effects: [{ on: "voiceRoomHide" }] });
  assert.ok(tiles.some((t) => t.label === "음성채널" && t.amount === "숨김"), JSON.stringify(tiles));
});

ok("가진 권한 모으기(중복 없음)", () => {
  const p = perksOfItems([
    { type: "item", effects: [{ on: "voiceRoomLock" }, { on: "voiceRoomHide" }] },
    { type: "item", effects: [{ on: "voiceRoomLock" }] },
  ]);
  assert.deepEqual(p.access, ["voiceRoomLock", "voiceRoomHide"]);
  assert.deepEqual(perksOfItems([]).access, []);
});

ok("봇 사본에 같은 키 · 묶음", () => {
  const src = fs.readFileSync(new URL("../bot/src/itemEffects.js", import.meta.url), "utf8");
  for (const k of KEYS) assert.match(src, new RegExp(`${k}: \\{ kind: "access"`));
  assert.match(src, /access: \[\]/);
});

console.log(`음성채널 권한 효과 ${n}개 통과`);
