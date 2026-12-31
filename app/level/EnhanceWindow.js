"use client";

// 📌 2026-12-21 강화 창 리뉴얼(운영자 "강화창의 UI/UX 대격변" → 시안 5 「장비가 바뀌는 진화」 "좀 낫네" · 채팅은 "키보드로" → "일단 ㄱ")
//    틀은 새 시즌 패스 창과 같은 결: 위 밤 얼음 벌판 + 고른 쪽 색 도트 오로라 · 큰 탭 「채팅 음성」 | 왼쪽 +N · 1회 XP · 단계 칸 · 강화 단추 · 빙옥 단추
//    | 가운데 진화 그림(lib/enhanceEvo — 키보드 · 마이크가 단계마다 좋은 기종으로, 강조 부품만 단계 색) | 오른쪽 다음 단계
//    아래: 단계 카드 한 줄 + 마름모 단계 줄(마친 칸 짙게 + 크림 체크 · 다음 칸 그쪽 색 · 남은 칸 크림 · 마지막 칸 호박색)
//    강화 연출 3박자: 모으기(떨림 · 밝아짐 · 빨려 드는 불티, 서버 답까지) → 터짐(흰 실루엣 · 번쩍 · 흔들림 · 빛줄기 · 불티) → 차오름(새 장비가 아래에서 위로 · 흰 경계 줄) · 떠오르는 반짝이
//    장비는 늘 위아래로 천천히 떠다닌다(시즌 패스 상품과 같은 박자 3.6초 · PC 10 · 폰 6), 그림자는 땅에 남아 작아졌다 커진다
//    PC 는 1100 × 800 판을 창 크기에 맞춰 통째로 줄인다(창 안 스크롤 없음), 폰(640 미만)은 아래에서 올라오는 판. 비용은 서버와 같은 식(lib/enhance)
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { evoMap, evoSvg, evoShadow, evoTierOf, evoStage } from "@/lib/enhanceEvo";
import { enhanceCost } from "@/lib/enhance";
import { discountedCost } from "@/lib/itemEffects";
import { xpToPoint } from "@/lib/pointRate";
import { usePresence, useFocusTrap, OUT_ANIM, OUT_DOWN } from "../components/usePresence";
import ItemIcon from "../components/ItemIcon";
import { useStageFit } from "../components/InventoryWindow";
import { HubHold } from "../components/HubNav";
import EnhanceItemPane from "./EnhanceItemPane";

const KIND = {
  chat: { label: "채팅", c: "#7dd8ff", aur: ["#0f3550", "#1f6f96", "#3fb4e0", "#a8ecff"], seed: 7 },
  voice: { label: "음성", c: "#c4b0ff", aur: ["#2a1d52", "#5a3fa8", "#9a7ef0", "#e2d6ff"], seed: 11 },
  // 📌 2026-12-27 아이템 강화(장착하는 아이템 — ./EnhanceItemPane) · 시즌 3부터
  item: { label: "아이템", c: "#c0a6ff", aur: ["#3b2e50", "#6f5796", "#a682e0", "#bd94ff"], seed: 7 },
};
const fmt = (n) => (Number(n) || 0).toLocaleString();
const clamp = (v) => Math.max(0, Math.min(1, v));
const stepq = (p, n) => Math.floor(p * n) / n;
const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const XMARK = <svg aria-hidden width="20" height="20" viewBox="0 0 20 20"><path d="M4 4l12 12M16 4L4 16" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>;
const ARROW = <svg aria-hidden viewBox="0 0 12 12"><path d="M1.5 6h8M6.5 2.8L9.8 6 6.5 9.2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const NO_COUPONS = [];
const CHECK = <svg aria-hidden viewBox="0 0 12 12"><path d="M2 6.3l2.6 2.6L10 3.4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;

// ── 장면: 밤하늘(계단 디더) · 별 · 도트 오로라(고른 쪽 색) · 얼음 벌판 지평선 ──
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function drawSky(cv, { W, skyH, PX, hor, kind, pc, wide }) {
  const LW = Math.ceil(W / PX), LH = Math.ceil(skyH / PX), LHOR = Math.round(hor / PX);
  cv.width = LW;
  cv.height = LH;
  cv.style.width = `${LW * PX}px`;
  cv.style.height = `${LH * PX}px`;
  const g = cv.getContext("2d");
  if (!g) return;
  const img = g.createImageData(LW, LH);
  const put = (x, y, c) => { if (x < 0 || y < 0 || x >= LW || y >= LH) return; const i = (y * LW + x) * 4; img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255; };
  const SKYC = ["#05080f", "#070b16", "#0a1020", "#0e162b", "#132038", "#192a47"].map(hexRgb);
  for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
    const t = Math.min(1, y / LHOR) * (SKYC.length - 1);
    const i0 = Math.floor(t), f = t - i0;
    put(x, y, f * 16 > BAYER[y % 4][x % 4] + 0.5 && i0 + 1 < SKYC.length ? SKYC[i0 + 1] : SKYC[i0]);
  }
  let seed = KIND[kind].seed;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const AC = KIND[kind].aur.map(hexRgb);
  const aTop = pc ? 14 : 18, aAmp = pc ? 1 : 0.6, aLen = pc ? 18 : 12;
  for (let x = 0; x < LW; x++) {
    const u = x / LW;
    const fade = pc ? clamp((u - (wide ? 0.38 : 0.3)) / 0.2) : clamp((u - (wide ? 0.64 : 0.46)) / 0.24);
    if (fade <= 0) continue;
    const top = Math.round(aTop + (5 * Math.sin(x * 0.045) + 3 * Math.sin(x * 0.11 + 1.3)) * aAmp + u * (pc ? 6 : 2));
    const ray = 0.7 + 0.3 * Math.sin(x * 0.9 + Math.sin(x * 0.2) * 3);
    const L = Math.max(2, Math.round(aLen * (0.6 + 0.4 * Math.sin(x * 0.06 + 0.5) ** 2) * ray));
    for (let y = 0; y < L; y++) {
      const yy = top + y, p = y / L;
      if (yy >= LHOR - 8) break;
      if (fade < 1 && BAYER[yy % 4][x % 4] >= fade * 16) continue;
      let c = null;
      if (y === 0) c = ray > 0.88 ? AC[3] : AC[2];
      else if (p < 0.25) c = AC[2];
      else if (p < 0.55) c = AC[1];
      else if (BAYER[yy % 4][x % 4] < ((1 - p) / 0.45) * 16) c = AC[0];
      if (c) put(x, yy, c);
    }
  }
  const STAR = hexRgb("#cfe0ff"), STAR2 = hexRgb("#7f93bd");
  for (let i = 0; i < (pc ? 70 : 26); i++) {
    const x = Math.floor(rnd() * LW), y = Math.floor(rnd() * (LHOR - 14));
    const big = rnd() < 0.12;
    put(x, y, big ? STAR : STAR2);
    if (big) { put(x - 1, y, STAR2); put(x + 1, y, STAR2); put(x, y - 1, STAR2); put(x, y + 1, STAR2); }
  }
  const FAR = hexRgb("#16243f"), FARH = hexRgb("#22365a"), FACE = hexRgb("#1d2e4f"), TOPC = hexRgb("#3c5a88"), TOPL = hexRgb("#5f82b4"), GRD = hexRgb("#0d1526"), GRL = hexRgb("#132039");
  const ridge = [];
  for (let x = 0, h = 3; x < LW; x++) { if (rnd() < 0.18) h = Math.max(1, Math.min(6, h + (rnd() < 0.5 ? -1 : 1) * (1 + Math.floor(rnd() * 2)))); ridge.push(h); }
  for (let x = 0; x < LW; x++) for (let y = LHOR - ridge[x]; y < LHOR; y++) put(x, y, y === LHOR - ridge[x] ? FARH : FAR);
  const cliffs = pc ? [[0, 9, 9], [9, 16, 5], [LW - 49, LW - 37, 4], [LW - 37, LW - 19, 7], [LW - 19, LW, 10]] : [[0, 10, 7], [10, 18, 4], [108, 118, 5], [118, 130, 9]];
  for (const [xa, xb, h] of cliffs) for (let x = xa; x < xb; x++) for (let y = LHOR - h; y < LHOR; y++) put(x, y, y === LHOR - h ? TOPL : y === LHOR - h + 1 ? TOPC : (x === xa && xa > 0) ? FARH : FACE);
  for (let y = LHOR; y < LH; y++) for (let x = 0; x < LW; x++) put(x, y, GRD);
  for (let i = 0; i < (pc ? 26 : 10); i++) {
    const y = LHOR + 2 + Math.floor(rnd() * Math.max(1, LH - LHOR - 3)), x = Math.floor(rnd() * LW), l = 3 + Math.floor(rnd() * 8);
    for (let k = 0; k < l; k++) put(x + k, y, GRL);
  }
  g.putImageData(img, 0, 0);
}
const Sky = memo(function Sky({ W, skyH, PX, hor, kind, pc, wide = false }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) drawSky(ref.current, { W, skyH, PX, hor, kind, pc, wide }); }, [W, skyH, PX, hor, kind, pc, wide]);
  return <canvas ref={ref} aria-hidden className="ew-sky" />;
});

// ── 진화 그림 + 강화 연출(모으기 · 터짐 · 차오름 · 여운). 움직이는 동안만 한 장면씩 다시 그린다 ──
const GATHER = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2 + (i % 2 ? 0.25 : 0), r = i % 2 ? 19 : 25; return { dx: Math.cos(a) * r, dy: Math.sin(a) * r, n: i % 3 === 0 ? 2 : 1, d: (i * 47) % 560 }; });
const BURST = Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2 + ((i * 7) % 5) * 0.05, r = [12, 17, 23][i % 3]; return { dx: Math.cos(a) * r, dy: Math.sin(a) * r, tw: i % 4 === 0, n: i % 3 === 2 ? 2 : 1, d: (i % 4) * 35, c: i % 3 }; });
const RAYS = Array.from({ length: 8 }, (_, i) => ({ deg: i * 45, len: i % 2 ? 9 : 14 }));
const DRIFT = Array.from({ length: 10 }, (_, i) => ({ x: [-11, -6, -2, 3, 8, 12, -9, 5, -4, 10][i], y: [2, -3, 4, -1, 3, -2, -6, -5, 6, 0][i], tw: i % 3 === 0, d: i * 70 }));
const B = { white: 80, wipe: 420, settle: 200, end: 2200 }; // 터짐 뒤 시간표(ms)
const twinkle = (u1, col) => `${u1}px 0 0 ${col},-${u1}px 0 0 ${col},0 ${u1}px 0 ${col},0 -${u1}px 0 ${col}`;

const EvoStage = memo(function EvoStage({ kind, stage, S, kc, charge, boom }) {
  const [now, setNow] = useState(0); // 지금 시각(ms) — 움직이는 동안 한 장면마다 갱신
  const live = !!charge || (!!boom && !reducedMotion());
  useEffect(() => {
    if (!live) return undefined;
    let raf = 0;
    const loop = () => {
      const t = performance.now();
      setNow(t);
      if (charge || (boom && t - boom.t0 < B.end)) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [live, charge, boom]);

  const u = (n) => n * S;
  let o = { map: evoMap(kind, stage) };
  let dx = 0, scale = 1, filter;
  const fx = [], fxb = [];
  if (charge) {
    const tc = Math.max(0, now - charge.t0);
    o = { map: evoMap(kind, charge.stage ?? stage) };
    dx = (Math.floor(tc / 50) % 2 ? 1 : -1) * S * 0.5;
    filter = `brightness(${(1 + 0.9 * stepq(clamp(tc / 480), 6)).toFixed(2)})`;
    GATHER.forEach((g, i) => {
      const q = ((tc + 560 - g.d) % 560) / 560, qs = stepq(q, 6);
      if (q < 0.1) return;
      fx.push({ k: `g${i}`, x: u(g.dx) * (1 - qs), y: u(g.dy) * (1 - qs), w: u(g.n), h: u(g.n), c: g.n === 2 ? "#ffffff" : kc, o: q > 0.85 ? 0.5 : 1 });
    });
  } else if (boom && live) {
    const tb = Math.max(0, now - boom.t0);
    const mapA = evoMap(kind, boom.from), mapB = evoMap(kind, boom.to), newC = evoTierOf(boom.to).c;
    if (tb < B.white) { o = { map: mapA, white: true }; scale = 1.04; }
    else if (tb < B.white + B.wipe) {
      const p = (tb - B.white) / B.wipe;
      const rows = [];
      for (let y = 0; y < mapA.length; y++) if (mapA[y].some(Boolean) || mapB[y].some(Boolean)) rows.push(y);
      const top = rows[0], bot = rows[rows.length - 1];
      o = { map: mapA, mapB, cut: bot - Math.floor(p * (bot - top + 2)) };
      scale = 1.04;
    } else {
      const p = clamp((tb - B.white - B.wipe) / B.settle);
      o = { map: mapB };
      scale = 1.04 - 0.04 * stepq(p, 4);
    }
    if (tb < 420) {
      const p = stepq(tb / 420, 5);
      const k = p < 0.35 ? p / 0.35 : 1 + (0.25 * (p - 0.35)) / 0.65, op = p < 0.35 ? 1 : 1 - (p - 0.35) / 0.65;
      RAYS.forEach((r, i) => fxb.push({ k: `r${i}`, x: 0, y: -u(4 + r.len / 2), w: u(2), h: u(r.len), c: i % 2 ? "#ffffff" : newC, o: op, tf: `rotate(${r.deg}deg) scaleY(${k.toFixed(2)})`, to: `50% calc(100% + ${u(4)}px)` }));
    }
    BURST.forEach((b, i) => {
      const p0 = (tb - b.d) / 700;
      if (p0 < 0 || p0 >= 1) return;
      const p = stepq(p0, 8), col = b.c === 0 ? "#ffffff" : b.c === 1 ? newC : "#ffd27a", sz = u(b.n) * (p > 0.65 ? 0.7 : 1);
      fx.push({ k: `b${i}`, x: u(b.dx) * p, y: u(b.dy) * p, w: sz, h: sz, c: col, o: p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35, bs: b.tw ? twinkle(u(1), col) : "" });
    });
    DRIFT.forEach((d, i) => {
      const p0 = (tb - B.white - B.wipe - d.d) / 1000;
      if (p0 < 0 || p0 >= 1) return;
      const p = stepq(p0, 10), col = i % 2 ? "#ffffff" : newC;
      fx.push({ k: `d${i}`, x: u(d.x), y: u(d.y) - u(16) * p, w: u(1), h: u(1), c: col, o: p < 0.15 ? p / 0.15 : 1 - p, bs: d.tw ? twinkle(u(1), col) : "" });
    });
  }
  const svg = evoSvg(o);
  const cy = (o.map.cy || 22) * S;
  const dots = (arr) => arr.map((p) => (
    <i
      key={p.k}
      style={{
        left: p.x - p.w / 2, top: p.y - p.h / 2, width: p.w, height: p.h, background: p.c, opacity: p.o,
        ...(p.tf ? { transform: p.tf, transformOrigin: p.to } : null),
        ...(p.bs ? { boxShadow: p.bs } : null),
      }}
    ></i>
  ));
  return (
    <div className="ew-icw" style={{ width: 48 * S, height: 52 * S }}>
      <div className="ew-shd" aria-hidden dangerouslySetInnerHTML={{ __html: evoShadow(o.mapB || o.map) }} />
      <div className="ew-flt">
        <div className="ew-fx" style={{ top: cy }}>{dots(fxb)}</div>
        <div
          className="ew-evo"
          role="img"
          aria-label={`${KIND[kind].label} 장비 +${stage}`}
          style={{ transform: `translate(${dx}px,0) scale(${scale})`, filter }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <div className="ew-fx" style={{ top: cy }}>{dots(fx)}</div>
      </div>
    </div>
  );
});

// 📌 2026-12-21 강화 쿠폰 줄(운영자가 이 꼴 화면을 보내며 "여기서 좀 다듬으면 되잖아") — 단추 바로 아래, 쿠폰 종류마다 한 줄. 누르면 쓰고 다시 누르면 안 쓴다(한 번에 하나).
//    체크 · 그림 · 이름 · −N% · 「1장 → 0장」. 쓰는 순간 그림이 반으로 찢어진다. 단추 값은 줄 그은 원래 값 + 할인 값.
//    ⚠ 반려: 단추 옆 작은 칸 + 펼침 상자("구리다") · 쿠폰 펼쳐 놓기 / 단추에 붙이기 / 장비 옆 큰 쿠폰("다 난잡") · 누른 뒤 고르는 화면("누르기 전 선택이 가능해야지") · 단추 위 칸 막대("장난하냐")
const CP_ROWS = 3; // PC 한 열에 세 줄, 넘치면 옆 열로
const CouponRows = ({ list, sel, used, idle, disabled, rows, onPick }) => (
  <div className={`ew-cps ${list.length > rows ? "more" : ""}`} style={{ gridTemplateRows: `repeat(${Math.min(rows, list.length)}, 34px)` }}>
    {list.map((c) => {
      const on = !idle && c.id === sel;
      const torn = on && used;
      const icon = <ItemIcon icon={c.icon} imageUrl={c.imageUrl} type={c.type} color={c.color || undefined} size={24} />;
      const left = Math.max(0, c.have - 1);
      return (
        <button key={c.id} type="button" aria-pressed={on} disabled={disabled || idle} className={`ew-cp ${on ? "on" : ""} ${idle ? "idle" : ""}`} aria-label={`${c.name} ${fmt(c.pct)}% 할인, ${fmt(c.have)}장`} onClick={() => onPick(on ? "" : c.id)}>
          {idle ? null : <span className="bx" aria-hidden>{on ? CHECK : null}</span>}
          <span className="ic" aria-hidden>{torn ? <><i className="l">{icon}</i><i className="r">{icon}</i></> : icon}</span>
          <span className="nm">{c.name}</span>
          <b className="pt">−{fmt(c.pct)}%</b>
          <span className="ct">{torn ? <b className="dn">{fmt(left)}장</b> : on ? <><b>{fmt(c.have)}장</b>{ARROW}<b>{fmt(left)}장</b></> : <b>{fmt(c.have)}장</b>}</span>
        </button>
      );
    })}
  </div>
);

export default function EnhanceWindow({ open, onClose, nav = null, enh, balance, busy, onEnhance, voiceMin = 5, policy, onTone, onFanfare, discount = 0, coupons, items = null, itemPick = null, onEnhanceItem, onItemResult }) {
  // items: 강화할 수 있는 아이템(인벤토리 칸 — null 이면 「아이템」 탭 없음 · 시즌 3 전) · itemPick: 인벤토리의 「강화」로 왔을 때 { id }(누를 때마다 새 값)
  const kinds = ["chat", "voice"].filter((k) => enh?.[k]?.max > 0);
  if (items) kinds.push("item");
  const [pick, setPick] = useState("chat");
  const [itemSel, setItemSel] = useState("");
  const [seenPick, setSeenPick] = useState(null);
  if (itemPick && itemPick !== seenPick) { setSeenPick(itemPick); setPick("item"); setItemSel(itemPick.id); }
  const kind = kinds.includes(pick) ? pick : kinds[0];
  const ready = !!open && !!kind;
  const { shown, leaving } = usePresence(ready, 180, !!nav?.swap);
  const fit = useStageFit(!!nav);
  const { pc, z } = fit;

  // 📌 보이는 단계 — 단계가 오르면 모으기를 마저 채운 뒤(최소 0.48초) 터짐과 함께 바뀐다(그 전엔 옛 장비 그대로)
  const lvChat = enh?.chat?.level || 0, lvVoice = enh?.voice?.level || 0;
  const [disp, setDisp] = useState({ chat: lvChat, voice: lvVoice });
  const prevLv = useRef({ chat: lvChat, voice: lvVoice });
  const [charge, setCharge] = useState(null);
  const chargeRef = useRef(null);
  const [boom, setBoom] = useState(null);
  const boomRef = useRef(false);
  const boomN = useRef(0);
  const cpList = Array.isArray(coupons) ? coupons : NO_COUPONS;
  const [cpPick, setCpPick] = useState(null); // null 아직 안 고름 · "" 사용 안 함 · 쿠폰 id
  const coupon = (cpPick == null ? cpList[0] : cpList.find((c) => c.id === cpPick)) || null;
  const [torn, setTorn] = useState(null); // 방금 쓴 쿠폰 { id, list } — 찢어지는 동안(1.2초) 쓰기 전 칸들을 붙잡아 둔다
  const fanRef = useRef(onFanfare);
  useEffect(() => { fanRef.current = onFanfare; });
  useEffect(() => {
    const cur = { chat: lvChat, voice: lvVoice };
    const prev = prevLv.current;
    prevLv.current = cur;
    const up = ["chat", "voice"].find((k) => cur[k] > prev[k]);
    if (!up || !ready) { setDisp(cur); return undefined; }
    const c = chargeRef.current;
    const wait = c && c.k === up ? Math.max(0, 480 - (performance.now() - c.t0)) : 0;
    boomRef.current = true;
    const max = enh[up].max;
    let fired = false;
    const ts = [];
    ts.push(setTimeout(() => {
      fired = true;
      chargeRef.current = null;
      setCharge(null);
      setDisp(cur);
      boomN.current += 1;
      setBoom({ k: up, n: boomN.current, from: evoStage(prev[up], max), to: evoStage(cur[up], max), t0: performance.now() });
      if (c?.k === up && c.cp) setTorn({ id: c.cp.id, list: c.list });
      if (cur[up] >= max) fanRef.current?.();
    }, wait));
    ts.push(setTimeout(() => setTorn(null), wait + 1200));
    ts.push(setTimeout(() => { setBoom(null); boomRef.current = false; }, wait + B.end + 100));
    return () => {
      ts.forEach(clearTimeout);
      setTorn(null);
      if (!fired) setDisp(cur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lvChat, lvVoice]);
  const doEnhance = (k, how, cost) => {
    const c = { k, t0: performance.now(), stage: evoStage(disp[k], enh[k].max), cp: coupon, list: cpList };
    chargeRef.current = c;
    setCharge(c);
    if (coupon) setCpPick(coupon.id);
    Promise.resolve(onEnhance?.(k, how, cost, coupon?.id || "")).finally(() => {
      setTimeout(() => {
        if (chargeRef.current === c && !boomRef.current) { chargeRef.current = null; setCharge(null); }
      }, 80);
    });
  };

  // 쓸 쿠폰 — 처음엔 할인 가장 큰 것, 고른 뒤엔 그것만(「사용 안 함」도 창을 다시 열 때까지 그대로). 한 종류를 다 쓰면 빈 칸이 된다(다른 쿠폰이 저절로 끼워지지 않게)
  // 폰은 쿠폰 줄만큼 진행 칸을 올린다 — 마지막 장을 써서 줄이 사라져도 창을 닫을 때까지는 그 자리를 둔다(단추가 튀지 않게)
  const [cpMost, setCpMost] = useState(0);
  if (ready && cpList.length > cpMost) setCpMost(cpList.length);
  if (!shown && !ready && cpMost) setCpMost(0);

  // 닫기 · Esc · 초점
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  useFocusTrap(dialogRef, ready);
  useEffect(() => { if (ready) closeRef.current?.focus({ preventScroll: true }); }, [ready]);
  useEffect(() => {
    if (!ready) return undefined;
    const onKey = (e) => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, onClose]);

  // 크기 — PC 판 배율 · 폰 판 높이(위 장면은 남는 키만큼, 진행 칸 · 카드 줄은 고정)
  const mH = Math.round(fit.winH / z);
  const wide = !pc && !!fit.wide, low = !pc && !!fit.low; // wide: 펼친 폴드(왼쪽 단계 · 단추, 오른쪽 그림) · low: 짧은 폰(카드 줄을 낮춘다)
  const cpRowsM = wide ? Math.max(1, Math.min(4, Math.floor((mH - 520) / 37))) : Math.max(1, Math.min(4, Math.floor((mH - 620) / 37))); // 폰에서 한 번에 보일 줄 수 — 장면이 너무 작아지지 않게
  const cpLift = cpMost ? Math.min(cpRowsM, cpMost) * 37 - 3 : 0;
  const M = useMemo(() => {
    const trackTop = mH - (low ? 196 : 220), progTop = wide ? 124 : trackTop - 128 - cpLift, descTop = wide ? trackTop - 92 : progTop - 74, hor = descTop - 6;
    const showH = hor - 64;
    return { trackTop, progTop, descTop, hor, showH, wide, low, S: Math.max(2, Math.min(wide ? 5 : 4, Math.floor(showH / 52))) };
  }, [mH, cpLift, wide, low]);

  // 카드 줄 — PC 는 한 줄에 다(최대 단계 수만큼 폭을 나눔), 폰은 옆으로 밀어 보는 줄(다음 칸을 가운데로)
  const isItem = kind === "item";
  const v = kind && !isItem ? enh[kind] : null;
  const max = v?.max || 0;
  const lv = v ? Math.min(max, disp[kind]) : 0;
  const cw = pc ? Math.min(94, Math.floor((1012 - (max - 1) * 8) / Math.max(1, max))) : 84;
  const gap = 8;
  const x0 = pc ? Math.max(0, Math.floor((1012 - (max * cw + (max - 1) * gap)) / 2)) : 16;
  const vpRef = useRef(null);
  const firstScroll = useRef(true);
  useLayoutEffect(() => { if (!ready) firstScroll.current = true; }, [ready]);
  useEffect(() => {
    const el = vpRef.current;
    if (!el || pc || !shown) return undefined;
    const target = Math.max(0, x0 + Math.min(lv, max - 1) * (cw + gap) + cw / 2 - el.clientWidth / 2);
    if (firstScroll.current) { el.scrollLeft = target; firstScroll.current = false; return undefined; }
    const t = setTimeout(() => el.scrollTo({ left: target, behavior: reducedMotion() ? "auto" : "smooth" }), 190);
    return () => clearTimeout(t);
  }, [pc, shown, kind, lv, max, cw, x0]);

  if (!shown || !kind || (!v && !isItem)) return null;
  const close = () => { if (!leaving) onClose?.(); };
  const isChat = kind === "chat";
  const kc = KIND[kind].c;
  const perLabel = isChat ? "채팅 1회" : `음성 ${voiceMin}분`;
  const atMax = lv >= max;
  const next = lv + 1;
  const stepXp = (isChat ? policy?.chatEnhanceStep : policy?.voiceEnhanceStep) || 0;
  // 📌 강화는 '기본 XP'를 올리는 것 — 기본 + 강화만(등급 · 역할 · 부스트 · 아이템 효과는 빼고). 서버 단계가 보이는 단계보다 앞서 있어도(연출 대기) 보이는 단계 기준으로
  const realLv = v?.level || 0;
  const gainAt = (n) => {
    const add = (n - realLv) * stepXp;
    return isChat ? `${fmt(v.range?.[0] + add)}~${fmt(v.range?.[1] + add)}` : fmt((policy?.voiceXp || 0) + (v.bonus || 0) + add);
  };
  const base = isChat ? policy?.chatEnhanceBaseCost : policy?.voiceEnhanceBaseCost;
  const growth = isChat ? policy?.chatEnhanceCostGrowthPct : policy?.voiceEnhanceCostGrowthPct;
  const costAt = (n) => discountedCost(enhanceCost(base, growth, n), n === realLv + 1 ? Math.min(50, discount + (coupon?.pct || 0)) : discount);
  // 할인 전 값 — 할인이 걸려 있으면 단추에 줄 그어 같이 보인다
  const fullCost = realLv < max ? enhanceCost(base, growth, realLv + 1) : 0;
  const fullPoint = xpToPoint(fullCost);
  // 실제로 낼 값 — 쿠폰을 끼웠으면 상시 할인과 합쳐 50% 까지(서버 lib/enhanceCoupon withCoupon 과 같은 식)
  const cost = coupon && realLv < max ? costAt(realLv + 1) : v?.nextCost || 0;
  const pointCost = xpToPoint(cost);
  const charging = charge?.k === kind;
  const popped = boom?.k === kind;
  const lock = busy || charging || lv !== realLv;
  const canXp = !atMax && !lock && (balance?.xp || 0) >= cost;
  const canPoint = !atMax && !lock && (balance?.point || 0) >= pointCost;
  const tick = popped ? `${kind}-${lv}-${boom.n}` : `${kind}-still`;
  const pickKind = (k) => { if (k === kind) return; setPick(k); onTone?.(k); };

  const head = (
    <div className="ew-head">
      <p className="ew-lb">{nav ? null : <span>강화</span>}<span className="xp">{fmt(balance?.xp)} XP</span><span className="pt">빙옥 {fmt(balance?.point)}</span></p>
      <div className="ew-tabs" role="tablist" aria-label="강화 종류">
        {kinds.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={k === kind} className={`ew-tab ${k === kind ? "on" : ""}`} onClick={() => pickKind(k)}>{KIND[k].label}</button>
        ))}
      </div>
    </div>
  );
  const shell = (body) => (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div
        className={`fixed inset-0 z-[120] flex justify-center ${pc ? "items-center p-6" : "items-end"} ${leaving ? "ux-out-bg" : ""}`}
        style={{ background: "rgba(10,10,10,0.55)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
        onClick={close}
      >
        <HubHold boxRef={dialogRef} nav={nav} id="enh" fit={fit} open={ready} leaving={leaving} label="강화" animation={leaving ? (pc ? OUT_ANIM : OUT_DOWN) : "tierIn .32s cubic-bezier(0.16,1,0.3,1)"}>
        <div
          data-no-fit
          onClick={(e) => e.stopPropagation()}
          className={`ew-win ${pc ? "pc" : "m"}${fit.full ? " full" : ""}${wide ? " w" : low ? " low" : ""}`}
          style={{ "--kc": kc, width: fit.winW, height: fit.winH }}
        >
          <div
            className={`ew-stage ${pc ? "pc" : "m"}${nav?.swap ? " hn-in" : ""}`}
            style={{
              zoom: z === 1 ? undefined : String(z),
              ...(pc ? { width: fit.SW, height: fit.SH } : { width: fit.W, height: mH, "--W": `${fit.W}px` }),
              ...(popped && !reducedMotion() ? { animation: `ewShake${boom.n % 2} .38s step-end both` } : null),
            }}
          >
            {pc ? <Sky W={fit.SW} skyH={460 + fit.oy} PX={4} hor={416 + fit.oy} kind={kind} pc wide={!!items} /> : <Sky W={fit.W} skyH={M.hor + 62} PX={3} hor={M.hor} kind={kind} pc={false} wide={!!items} />}
            {pc ? null : <i aria-hidden className="ew-grip"></i>}
            <button ref={closeRef} type="button" className="ew-x" aria-label="닫기" onClick={close}>{XMARK}</button>
            {pc ? <div className="ew-mid" style={{ left: fit.ox, top: fit.oy }}>{head}{body}</div> : <>{head}{body}</>}
            {popped ? <span key={`fl-${boom.n}`} className="ew-flash" aria-hidden></span> : null}
          </div>
        </div>
        </HubHold>
      </div>
    </>
  );
  if (isItem) return shell(
    <EnhanceItemPane pc={pc} W={fit.W} M={M} kc={kc} list={items} sel={itemSel} onSel={setItemSel} balance={balance} discount={discount} busy={busy} Rows={CouponRows} cpRowsM={cpRowsM}
      cp={{ coupon, list: cpList, torn, pick: setCpPick, tear: (id, list) => { setTorn({ id, list }); setTimeout(() => setTorn(null), 1200); } }}
      onEnhance={onEnhanceItem} onResult={onItemResult} onTone={onTone}
      onBoom={() => { boomN.current += 1; const b = { k: "item", n: boomN.current, t0: performance.now() }; setBoom(b); setTimeout(() => setBoom((x) => (x === b ? null : x)), 500); }} />
  );
  const lvNum = (
    <span className={`ew-lvW ${atMax ? "max" : ""}`}>
      {popped && boom.from !== boom.to ? <span key={`o-${tick}`} className="ew-num out" aria-hidden>+{lv - 1}</span> : null}
      <span key={`n-${tick}`} className={`ew-num ${popped ? "in" : ""}`}>+{lv}</span>
    </span>
  );
  const seg = (
    <div className="ew-seg" aria-hidden>
      {Array.from({ length: max }, (_, i) => {
        const fresh = popped && i === lv - 1;
        return <i key={fresh ? `s${i}-${tick}` : `s${i}`} className={i < lv && !fresh ? "on" : ""}>{fresh ? <b></b> : null}</i>;
      })}
    </div>
  );
  // 모으는 동안 · 찢어지는 동안은 쓰기 전 줄들을 그대로 둔다
  const cpHold = charging ? { id: charge.cp?.id || "", list: charge.list } : torn;
  const cpRows = cpHold?.list || cpList;
  const cpRow = cpRows.length ? (
    <CouponRows list={cpRows} rows={pc ? CP_ROWS : cpRowsM} sel={cpHold ? cpHold.id : coupon?.id || ""} used={!charging && !!torn} idle={atMax && !torn} disabled={lock || !!torn} onPick={(id) => { setCpPick(id); onTone?.(kind); }} />
  ) : null;
  const btns = atMax ? (
    <div className="ew-btns"><p className="ew-maxb">최대 단계</p></div>
  ) : (
    <div className="ew-btns">
      <button type="button" className="ew-go" disabled={!canXp} onClick={() => doEnhance(kind, "xp", cost)} aria-label={`${KIND[kind].label} 강화 ${fmt(cost)} XP`}>
        강화 <span key={coupon?.id || "none"} className="pr">{fullCost > cost ? <s>{fmt(fullCost)}</s> : null}{fmt(cost)} XP</span>
      </button>
      <button type="button" className="ew-alt" disabled={!canPoint} onClick={() => doEnhance(kind, "point", cost)} aria-label={`${KIND[kind].label} 강화 ${fmt(pointCost)} 빙옥`}>
        <span key={coupon?.id || "none"} className="pr">{fullPoint > pointCost ? <s>{fmt(fullPoint)}</s> : null}{fmt(pointCost)} 빙옥</span>
      </button>
    </div>
  );
  const desc = (
    <div key={`d-${tick}`} className={`ew-desc ${popped ? "in" : ""}`}>
      {atMax ? (
        <>
          <p className="tl gold">MAX</p>
          <p className="nm">{gainAt(lv)}<small>XP</small></p>
        </>
      ) : (
        <>
          <p className="tl">+{next}</p>
          <p className="nm">{gainAt(next)}<small>XP</small></p>
          <p className="rr">{perLabel}<b>+{fmt(stepXp)}</b></p>
        </>
      )}
    </div>
  );
  const show = (
    <div className="ew-show" style={pc ? undefined : { height: M.showH }}>
      <EvoStage kind={kind} stage={evoStage(lv, max)} S={pc ? 6 : M.S} kc={kc} charge={charging ? charge : null} boom={popped ? boom : null} />
    </div>
  );
  const cards = [];
  const nodes = [];
  for (let n = 1; n <= max; n++) {
    const x = x0 + (n - 1) * (cw + gap);
    const got = n <= lv, nx = n === next, fin = n === max && !got && !nx;
    const flash = popped && n === lv;
    cards.push(
      <div key={n} className={`ew-t ${got ? "got" : ""} ${nx ? "nx sel" : ""} ${fin ? "fin" : ""}`} style={{ left: x, width: cw }}>
        <b className="n">+{n}</b>
        <b className={`v ${isChat ? "rg" : ""}`}>{gainAt(n)}</b>
        <span className="u">XP</span>
        {got ? <span className="ck">{CHECK}</span> : <span className="c">{fmt(costAt(n))}</span>}
        {flash ? <span key={`f-${tick}`} className="fl" aria-hidden></span> : null}
      </div>
    );
    nodes.push(<span key={n} className={`ew-nd ${n < next ? "on" : n === next ? "cur" : ""}`} style={{ left: x + cw / 2 }}></span>);
  }
  const railW = (max - 1) * (cw + gap);
  const railFill = lv ? Math.min(railW, (lv - 1) * (cw + gap) + (lv < max ? (cw + gap) / 2 : 0)) : 0;
  const track = (
    <div className="ew-track" style={pc ? undefined : { top: M.trackTop }}>
      <div ref={vpRef} className="ew-vp">
        <div className="ew-row" style={{ width: x0 + max * (cw + gap) - gap + (pc ? 0 : 16) }}>
          {cards}
          <div className="ew-rail" style={{ left: x0 + cw / 2, width: railW }}><i style={{ width: railFill }}></i></div>
          {nodes}
        </div>
      </div>
    </div>
  );

  return shell(
    <>
      {show}
      {pc ? desc : <div className="ew-descM" style={{ top: M.descTop }}>{desc}</div>}
      {pc ? (
        <div className="ew-info">
          {lvNum}
          <div className="ew-barT"><span>{perLabel}</span><b>{gainAt(lv)}<small>XP</small></b></div>
          {seg}
          {btns}
          {cpRow}
        </div>
      ) : (
        <div className="ew-prog" style={{ top: M.progTop }}>
          <div className="ew-progT">{lvNum}<span className="xp">{perLabel}<b>{gainAt(lv)} XP</b></span></div>
          {seg}
          {btns}
          {cpRow}
        </div>
      )}
      {track}
    </>
  );
}

// ── 모양 ─────────────────────────────────────────────────────────────────
//    색: 바닥 #0d1526 · 크림 #fff4dc · 보조 글자 #9fb0d0 · 줄 #243553 · 빙옥 #5fe0c8 · 금 #f2b544, 고른 쪽 색 = --kc(채팅 하늘 · 음성 라벤더)
const SHAKE = [[-4, 2], [4, -2], [-3, -1], [3, 1], [-2, 0], [1, 0], [0, 0]];
const shakeKf = (name) => `@keyframes ${name}{${SHAKE.map(([x, y], i) => `${((i / SHAKE.length) * 100).toFixed(1)}%{transform:translate(${x}px,${y}px)}`).join("")}100%{transform:none}}`;
const CSS = `
.ew-win{position:relative;overflow:hidden;background:#0d1526;color:#fff4dc;box-shadow:0 40px 90px -30px rgba(0,0,0,.7);font-variant-numeric:tabular-nums}
.ew-win.pc{border-radius:18px}
.ew-win.m{border-radius:20px 20px 0 0}
.ew-win.full{border-radius:0}
.ew-mid{position:absolute;width:1100px;height:800px}
.ew-win button{font-family:inherit}
.ew-stage{position:relative;overflow:hidden}
.ew-stage.pc{width:1100px;height:800px}
.ew-stage.m{width:390px}
.ew-sky{position:absolute;left:0;top:0;image-rendering:pixelated;pointer-events:none}
.ew-x{position:absolute;z-index:20;width:36px;height:36px;display:grid;place-items:center;color:#fff4dc;border:0;border-radius:10px;background:none;cursor:pointer}
.ew-x:hover{background:rgba(255,244,220,.1)}
.ew-x:focus-visible{outline:2px solid #fff4dc;outline-offset:1px}
.pc .ew-x{top:12px;right:18px}
.m .ew-x{top:12px;right:8px}
.ew-grip{position:absolute;left:50%;top:7px;width:40px;height:5px;margin-left:-20px;border-radius:3px;background:#34486c;z-index:20}
.ew-flash{position:absolute;inset:0;background:#fff;z-index:30;pointer-events:none;opacity:0;animation:ewFlash .38s linear both}
.ew-head{position:absolute;z-index:3}
.pc .ew-head{left:46px;top:40px}
.m .ew-head{left:16px;top:22px}
.ew-lb{font-size:15px;font-weight:900;color:#9fb0d0;display:flex;gap:12px;line-height:20px}
.ew-lb .xp{color:#fff4dc}
.ew-lb .pt{color:#5fe0c8}
.m .ew-lb{font-size:12px;gap:8px;line-height:16px}
.ew-tabs{display:flex;margin-top:8px}
.ew-tab{position:relative;font-weight:900;letter-spacing:-.02em;color:rgba(159,176,208,.38);padding:0 0 10px;border:0;background:none;text-align:left;cursor:pointer;transition:color .15s}
.ew-tab:hover{color:rgba(255,244,220,.7)}
.ew-tab:focus-visible{outline:2px solid #fff4dc;outline-offset:2px}
.pc .ew-tab{font-size:48px;line-height:52px;width:124px}
.m .ew-tab{font-size:30px;line-height:34px;width:78px;padding-bottom:7px}
.ew-tab:nth-child(3){width:auto;white-space:nowrap}
.ew-tab.on{color:#fff4dc;cursor:default}
.ew-tab.on::after{content:"";position:absolute;left:2px;bottom:0;height:5px;width:44px;background:var(--kc)}
.m .ew-tab.on::after{height:4px;width:28px}
.ew-info{position:absolute;z-index:3;left:46px;top:186px;width:312px}
.ew-lvW{position:relative;overflow:hidden;display:block}
.pc .ew-lvW{height:78px}
.m .ew-lvW{height:30px;width:96px}
.ew-num{position:absolute;left:0;bottom:0;white-space:nowrap;font-weight:900;transform-origin:0 100%}
.pc .ew-num{font-size:84px;line-height:76px;letter-spacing:-.03em}
.m .ew-num{font-size:28px;line-height:30px;letter-spacing:-.02em}
.ew-lvW.max .ew-num:not(.out){color:#f2b544}
.ew-num.out{animation:ewNumOut .22s cubic-bezier(.2,.8,.2,1) .04s both}
.ew-num.in{animation:ewNumIn .42s cubic-bezier(.16,1,.3,1) .16s both}
.ew-barT{display:flex;justify-content:space-between;align-items:baseline;font-size:13px;font-weight:700;color:#9fb0d0;margin:18px 0 8px}
.ew-barT b{color:#fff4dc;font-weight:900;font-size:15px}
.ew-barT b small{font-size:11px;color:#9fb0d0;margin-left:5px}
.ew-seg{display:flex;gap:3px;height:12px;background:#070c17;box-shadow:0 0 0 2px #070c17;border-radius:3px;overflow:hidden}
.m .ew-seg{height:9px;margin-top:10px}
.ew-seg i{flex:1;background:#1b2843;position:relative}
.ew-seg i.on{background:var(--kc)}
.ew-seg i b{position:absolute;inset:0;transform-origin:0 50%;animation:ewSeg .32s steps(8,end) .04s both}
.ew-btns{display:flex;gap:8px;margin-top:22px}
.m .ew-btns{margin-top:16px}
.ew-go{flex:1;min-width:0;height:44px;border-radius:3px;border:0;background:var(--kc);color:#0e1630;font-size:15px;font-weight:900;display:flex;align-items:center;justify-content:center;gap:8px;white-space:nowrap;cursor:pointer;transition:filter .12s,transform .12s}
.ew-go span{font-size:13px;opacity:.75}
.ew-go:enabled:hover{filter:brightness(1.06)}
.ew-go:enabled:active{transform:scale(.97);filter:brightness(.92)}
.ew-alt{flex:none;width:92px;height:44px;border-radius:3px;border:0;background:none;box-shadow:inset 0 0 0 2px rgba(255,244,220,.5);color:#fff4dc;font-size:14px;font-weight:900;white-space:nowrap;cursor:pointer;transition:background .12s}
.ew-alt:enabled:hover{background:rgba(255,244,220,.08)}
.ew-go:disabled,.ew-alt:disabled{opacity:.35;cursor:default}
.ew-go:focus-visible,.ew-alt:focus-visible{outline:2px solid #fff4dc;outline-offset:2px}
.m .ew-go{height:42px;font-size:14px}
.m .ew-alt{height:42px;width:88px;font-size:13px}
.ew-btns .pr{display:block;line-height:15px;text-align:center;animation:ewDescIn .24s ease-out both}
.ew-btns .pr s{display:block;font-size:11px;line-height:13px;font-weight:800;opacity:.62;text-decoration-thickness:1px}
.ew-go .pr{opacity:1;color:rgba(14,22,48,.8)}
.ew-cps{display:grid;grid-auto-flow:column;grid-auto-columns:312px;gap:3px 12px;width:max-content;margin-top:10px}
.m .ew-cps{grid-auto-columns:calc(var(--W) - 32px);margin-top:8px}
.m .ew-cps.more{grid-auto-columns:calc(var(--W) - 68px);width:auto;margin-right:-16px;padding-right:16px;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;overscroll-behavior-x:contain}
.m .ew-cps.more::-webkit-scrollbar{display:none}
.ew-cp{display:flex;align-items:center;gap:8px;min-width:0;height:34px;padding:0 10px 0 8px;border:0;border-radius:3px;background:#16213b;color:#9fb0d0;font-size:13px;font-weight:800;text-align:left;cursor:pointer;transition:background .12s,color .12s}
.ew-cp:enabled:hover{background:#1e2c4c}
.ew-cp:disabled{cursor:default}
.ew-cp:focus-visible{outline:2px solid #fff4dc;outline-offset:1px}
.ew-cp .bx{flex:none;width:18px;height:18px;display:grid;place-items:center;border-radius:3px;box-shadow:inset 0 0 0 2px #4a5d86;color:#0e1630}
.ew-cp .bx svg{width:12px;height:12px}
.ew-cp .ic{position:relative;flex:none;width:24px;height:24px}
.ew-cp .ic i{position:absolute;inset:0;display:block}
.ew-cp .ic .l{clip-path:polygon(0 0,46% 0,58% 34%,42% 66%,54% 100%,0 100%);animation:ewTearL .9s steps(9,end) .1s both}
.ew-cp .ic .r{clip-path:polygon(46% 0,100% 0,100% 100%,54% 100%,42% 66%,58% 34%);animation:ewTearR .9s steps(9,end) .1s both}
.ew-cp .nm{flex:1;min-width:0;line-height:14px;letter-spacing:-.02em;word-break:keep-all}
.ew-cp .pt{flex:none;font-weight:900}
.ew-cp .ct{flex:none;display:flex;align-items:center;justify-content:flex-end;gap:4px;min-width:30px}
.ew-cp .ct b{font-weight:900}
.ew-cp .ct svg{width:11px;height:11px}
.ew-cp.on{background:#1f3156;color:#fff4dc}
.ew-cp.on .bx{background:var(--kc);box-shadow:none}
.ew-cp.on .bx svg{animation:ewTick .18s steps(4,end) both}
.ew-cp.on .pt{color:var(--kc)}
.ew-cp.on .ct svg,.ew-cp.on .ct b:first-child:not(:last-child){color:#9fb0d0}
.ew-cp.on .ct .dn{display:block;animation:ewDescIn .3s ease-out .1s both}
.ew-cp.idle{color:#9fb0d0}
.ew-maxb{flex:1;height:44px;border-radius:3px;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:900;color:#f2b544;box-shadow:inset 0 0 0 2px rgba(242,181,68,.55)}
.m .ew-maxb{height:42px}
.ew-show{position:absolute;z-index:4;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;pointer-events:none}
.pc .ew-show{left:350px;top:60px;width:400px;height:356px}
.m .ew-show{left:calc((var(--W) - 310px) / 2);top:64px;width:310px}
.ew-icw{position:relative;flex:none}
.ew-flt{position:absolute;inset:0;animation:ewBob 3.6s ease-in-out infinite}
.m .ew-flt{animation-name:ewBobM}
.ew-shd{position:absolute;inset:0;transform-origin:50% 98%;animation:ewBobSh 3.6s ease-in-out infinite}
.ew-evo{width:100%;height:100%;transform-origin:50% 100%}
.ew-fx{position:absolute;left:50%;top:50%;width:0;height:0;overflow:visible;pointer-events:none;z-index:2}
.ew-fx i{position:absolute;display:block}
.ew-desc{position:relative}
.pc .ew-desc{position:absolute;z-index:5;left:792px;top:244px;width:270px}
.ew-descM{position:absolute;z-index:5;left:16px;right:16px;text-align:center}
.ew-desc.in{animation:ewDescIn .3s ease-out .1s both}
.ew-desc .tl{font-size:14px;font-weight:900;color:var(--kc)}
.ew-desc .tl.gold{color:#f2b544}
.ew-desc .nm{font-size:30px;font-weight:900;line-height:1.15;margin-top:2px;letter-spacing:-.01em;white-space:nowrap}
.ew-desc .nm small{font-size:15px;color:#9fb0d0;margin-left:4px}
.ew-desc .rr{font-size:14px;font-weight:800;margin-top:6px;color:#9fb0d0}
.ew-desc .rr b{color:var(--kc);font-weight:900;margin-left:6px}
.m .ew-desc .tl{font-size:11px}
.m .ew-desc .nm{font-size:20px;margin-top:0}
.m .ew-desc .nm small{font-size:11px}
.m .ew-desc .rr{font-size:12px;margin-top:2px}
.ew-prog{position:absolute;left:16px;right:16px;z-index:5}
.ew-progT{display:flex;align-items:flex-end;justify-content:space-between}
.ew-progT .xp{font-size:12px;font-weight:700;color:#9fb0d0;white-space:nowrap}
.ew-progT .xp b{color:#fff4dc;font-weight:900;font-size:13px;margin-left:4px}
.ew-track{position:absolute;left:0;right:0;z-index:5}
.pc .ew-track{top:510px;bottom:0}
.m .ew-track{height:220px}
.ew-vp{position:absolute;top:0;bottom:0}
.pc .ew-vp{left:44px;width:1012px}
.m .ew-vp{left:0;right:0;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}
.m .ew-vp::-webkit-scrollbar{display:none}
.ew-row{position:relative;height:100%}
.ew-t{position:absolute;top:6px;border-radius:12px;overflow:hidden;display:flex;flex-direction:column;align-items:center;text-align:center;--cb:#fff4dc;--cc:#1a2440;background:linear-gradient(to top,var(--cc) var(--ch),var(--cb) var(--ch));color:#1a1530}
.pc .ew-t{--ch:30px;height:196px;padding-top:30px}
.m .ew-t{--ch:25px;height:150px;padding-top:18px}
.ew-t .n{font-size:28px;font-weight:900;line-height:1;letter-spacing:-.03em}
.m .ew-t .n{font-size:22px}
.ew-t .v{font-weight:900;margin-top:22px;line-height:1.1;white-space:nowrap}
.pc .ew-t .v{font-size:17px}
.pc .ew-t .v.rg{font-size:15px;letter-spacing:-.02em}
.m .ew-t .v{font-size:14px;margin-top:16px}
.m .ew-t .v.rg{font-size:12.5px;letter-spacing:-.02em}
.ew-t .u{font-size:11px;font-weight:800;margin-top:3px;color:#7a6f8f}
.m .ew-t .u{font-size:10px}
.ew-t .c{position:absolute;left:0;right:0;bottom:0;height:var(--ch);display:grid;place-items:center;color:#fff4dc;font-weight:900;white-space:nowrap}
.pc .ew-t .c{font-size:12px}
.m .ew-t .c{font-size:10.5px}
.ew-t.nx{--cb:var(--kc);color:#0e1630}
.ew-t.nx .u{color:rgba(14,22,48,.6)}
.ew-t.fin{--cb:#ffb020;--cc:#2a1206;color:#2a1206}
.ew-t.fin .u{color:#6a3c06}
.ew-t.fin .c{color:#ffd27a}
.ew-t.got{--cb:#18233c;color:#71809f}
.ew-t.got .u{color:#56637f}
.ew-t .ck{position:absolute;right:0;top:0;width:34px;height:34px;background:#fff4dc;color:#1a2440;clip-path:polygon(0 0,100% 0,100% 100%)}
.ew-t .ck svg{position:absolute;right:5px;top:5px;width:12px;height:12px}
.ew-t .fl{position:absolute;inset:0;background:#fff;pointer-events:none;opacity:0;animation:ewCardFl .6s ease-out .04s both}
.ew-t.sel{outline:3px solid #fff4dc;outline-offset:2px;overflow:visible}
.ew-rail{position:absolute;height:6px;border-radius:3px;background:#243553}
.pc .ew-rail{top:226px}
.m .ew-rail{top:176px}
.ew-rail i{position:absolute;left:0;top:0;bottom:0;background:var(--kc);border-radius:3px;transition:width .5s cubic-bezier(.16,1,.3,1) .1s}
.ew-nd{position:absolute;width:14px;height:14px;margin-left:-7px;transform:rotate(45deg);background:#1a2742;border:2px solid #243553;transition:background .2s .3s,border-color .2s .3s}
.pc .ew-nd{top:222px}
.m .ew-nd{top:172px;width:12px;height:12px;margin-left:-6px}
.m.low .ew-track{height:196px}.m.low .ew-t{height:128px;padding-top:10px}.m.low .ew-t .v{margin-top:8px}.m.low .ew-rail{top:152px}.m.low .ew-nd{top:148px}
.m.w .ew-head{left:20px}
.m.w .ew-prog{left:20px;right:auto;width:240px}
.m.w .ew-progT{flex-direction:column;align-items:flex-start;gap:10px}
.m.w .ew-lvW{height:62px;width:180px}.m.w .ew-num{font-size:66px;line-height:60px;letter-spacing:-.03em}
.m.w .ew-progT .xp{font-size:13px}.m.w .ew-progT .xp b{font-size:15px}
.m.w .ew-cps{grid-auto-columns:240px}.m.w .ew-cps.more{grid-auto-columns:204px;margin-right:0;padding-right:0}
.m.w .ew-show{left:calc(268px + (var(--W) - 284px - 390px) / 2);width:390px}
.m.w .ew-descM{left:268px}
.m.w .ew-desc .tl{font-size:13px}.m.w .ew-desc .nm{font-size:26px}.m.w .ew-desc .nm small{font-size:13px}.m.w .ew-desc .rr{font-size:13px}
.ew-nd.on{background:var(--kc);border-color:var(--kc)}
.ew-nd.cur{background:#fff4dc;border-color:#fff4dc}
@keyframes ewBob{0%,100%{translate:0 0}50%{translate:0 -10px}}
@keyframes ewBobM{0%,100%{translate:0 0}50%{translate:0 -6px}}
@keyframes ewBobSh{0%,100%{scale:1;opacity:1}50%{scale:.84;opacity:.55}}
@keyframes ewFlash{0%{opacity:.45}100%{opacity:0}}
@keyframes ewNumOut{0%{transform:translateY(0);opacity:1}100%{transform:translateY(-100%);opacity:0}}
@keyframes ewNumIn{0%{transform:translateY(100%)}60%{transform:translateY(-3%) scale(1.1)}100%{transform:none}}
@keyframes ewSeg{0%{transform:scaleX(0);background:#fff}99%{transform:scaleX(1);background:#fff}100%{transform:scaleX(1);background:var(--kc)}}
@keyframes ewCardFl{0%{opacity:.75}100%{opacity:0}}
@keyframes ewTearL{0%{transform:none;opacity:1}55%{opacity:1}100%{transform:translate(-8px,12px) rotate(-28deg);opacity:0}}
@keyframes ewTearR{0%{transform:none;opacity:1}55%{opacity:1}100%{transform:translate(8px,12px) rotate(28deg);opacity:0}}
@keyframes ewTick{0%{transform:scale(0)}100%{transform:none}}
@keyframes ewDescIn{0%{transform:translateY(6px);opacity:0}100%{transform:none;opacity:1}}
${shakeKf("ewShake0")}
${shakeKf("ewShake1")}
@media (prefers-reduced-motion: reduce){.ew-win *{animation:none !important;transition:none !important}.ew-stage{animation:none !important}}
`;
