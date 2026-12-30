// 📌 2026-12-27 장착 창 · 강화 창에 적는 능력 글 — 값은 lib/itemGear.js(강화 계산), 문구는 lib/itemEffects.js(효과 조각). 화면 전용
import { effectParts, CANDY_TIERS } from "@/lib/itemEffects";
import { GEAR_ON, boostEffect } from "@/lib/itemGear";

const num = (v) => Number(v).toLocaleString("ko-KR", { maximumFractionDigits: 1 });
const at = (on) => { const i = GEAR_ON.indexOf(on); return i < 0 ? 99 : i; };

// 능력 하나 → { k: 이름(조건 먼저), v: 값(숫자 · 더할 수 없으면 null), u: 단위, t: 값 글자 }
function rowOf(e) {
  const p = effectParts(e);
  if (!p) return null;
  const cond = p.cond || [];
  if (e.on === "voiceStay") return { k: [...cond.filter((c) => !/^최대/.test(c)), "음성 XP 최대"].join(" "), v: Number(e.maxPct) || 0, u: "%" };
  if (e.on === "voiceCandy") return { k: [...cond, p.label].join(" "), v: null, u: "", t: `${p.amount} XP` };
  const label = e.on === "wispHunt" ? `채팅 ${num(e.chance)}% 도깨비불` : p.label;
  // 확률마다 따로 굴리는 것은 더하지 않는다(한 줄씩)
  const one = e.on === "wispHunt" || e.on === "chatJackpot";
  return { k: [...cond, label].join(" "), v: Number(e.amount) || 0, u: e.mode === "percent" ? "%" : p.unit === "XP" ? " XP" : "", one };
}
// 「+3으로」 「+4로」 — 단계 뒤 조사
export const toLv = (n) => `+${n}${[0, 3, 6].includes(n % 10) ? "으로" : "로"}`;
const textOf = (r) => r.t || `+${num(r.v)}${r.u}`;

// 장착한 것들의 능력 합 — list: [{ fx: 강화 전 효과, lv }]. 같은 이름 · 같은 단위는 더한다. 반환 [{ k, t }]
export function gearSumRows(list) {
  const rows = new Map();
  for (const { fx, lv } of list || []) for (const e of fx || []) {
    const r = rowOf(boostEffect(e, lv, CANDY_TIERS));
    if (!r) continue;
    const key = r.v == null || r.one ? `${r.k}|${rows.size}` : `${r.k}|${r.u}`;
    const cur = rows.get(key);
    if (cur) cur.v += r.v; else rows.set(key, { ...r, o: at(e.on) });
  }
  return [...rows.values()].sort((a, b) => a.o - b.o).map((r) => ({ k: r.k, t: textOf(r) }));
}

// 강화 창 — 능력마다 지금 → 다음 단계 { k, a, b(최대면 ""), u }. 「음성 1회 510 ▸ 540 XP」 꼴
export function gearStepRows(fx, lv, max) {
  return (fx || []).map((e) => {
    const plain = (e.on === "chat" || e.on === "voice") && e.mode !== "percent";
    const read = (n) => rowOf(boostEffect(e, n, CANDY_TIERS));
    const a = read(lv), b = lv < max ? read(lv + 1) : null;
    if (!a) return null;
    const v = (r) => (r ? (r.v == null ? r.t.replace(/ XP$/, "") : num(r.v)) : "");
    return { k: plain ? a.k.replace(/ XP$/, " 1회") : a.k, a: v(a), b: v(b), u: a.u === "%" ? "%" : " XP" };
  }).filter(Boolean);
}
