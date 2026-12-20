"use client";

import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from "react";
import { useSession } from "next-auth/react";
import ItemIcon from "../components/ItemIcon";
import { ProfileCardPreview, FitBox, whoOf } from "../arctic/CosmeticPreview";
import { CARD_ICON_KINDS, cardIconArtOf } from "@/lib/cardIcons";
import { ICON_PATHS } from "../components/Icons";
import { itemTypeColor } from "@/lib/items";
import { rarityOf, RARITIES } from "@/lib/rarity";
import { CURRENCY_PIXEL } from "@/lib/currencyIcons";
import { playTone } from "@/lib/sfx";
import { createPouchStage } from "./xmasPouchFx";
import { playPouchSfx } from "./xmasPouchSfx";
import { FOLD_MQ } from "@/lib/foldMedia";
import { sceneMetaOf } from "@/lib/cardScenes";
import { createPortal } from "react-dom";
import { BuyFxStyle, DoneModal, sfxPaid } from "../arctic/checkout/BuyFx";

// 📌 2026-12-17 크리스마스 코인 이벤트 창 — 이벤트 창(./EventTabs.js EventHub) 안 탭 셋(embedded): view "quest" 이벤트 퀘스트 · "shop" 크리스마스 상점 · "pouch" 산타 주머니.
//    서버 app/api/event-coin(GET 상태 · POST quest · shop · pouch — lib/eventCoin.js). 진행도 · 받기 · 잔액 · 확률은 전부 서버가 센다.
//    약속 .claude/mockups/xmas-event/SPEC.md · 운영자 결정 memory xmas-coin-event-2026-12.
//    📌 세 탭이 상태 하나를 나눠 쓴다(아래 store) — 한 탭에서 받거나 쓰면 다른 탭 잔액도 같이 바뀐다
//    📌 결 — 홀리 나이트 짙은 남색 단색 판(그라데이션 · 흐린 빛 없음), 코인은 도트(lib/currencyIcons xmasCoin). 창 안 스크롤 없음 — 넘치면 쪽 넘기기

const API = "/api/event-coin";
const fmt = (n) => Math.max(0, Math.floor(Number(n) || 0)).toLocaleString("ko-KR");
const kstDay = (iso, endExclusive = false) => {
  const t = Date.parse(iso || "");
  if (!Number.isFinite(t)) return "";
  const d = new Date(t - (endExclusive ? 1 : 0) + 9 * 3600000);
  return `${d.getUTCMonth() + 1}. ${d.getUTCDate()}.`;
};

// ── 나눠 쓰는 상태 ─────────────────────────────────────
let snap = { data: null, loading: false, at: 0 };
const subs = new Set();
const emit = (next) => {
  snap = { ...snap, ...next };
  subs.forEach((f) => f());
};
const subscribe = (f) => {
  subs.add(f);
  return () => subs.delete(f);
};
let job = null;
export function loadCoinState() {
  if (job) return job;
  emit({ loading: true });
  job = fetch(API, { cache: "no-store" })
    .then((r) => r.json())
    .then((j) => {
      if (j?.ok) emit({ data: j, at: Date.now() });
      return j;
    })
    .catch(() => null)
    .finally(() => {
      job = null;
      emit({ loading: false });
    });
  return job;
}
const setCoinState = (d) => d?.ok && emit({ data: d, at: Date.now() });
const useCoinState = () => useSyncExternalStore(subscribe, () => snap, () => snap);

// ── 효과음 — 다른 이벤트 창과 같은 playTone 어휘 ─────────────────────
const sfxGet = () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => playTone(f, 0.16, "triangle", 0.05), i * 110));
const sfxNo = () => playTone(330, 0.12, "sine", 0.03);
const sfxTick = () => playTone(660, 0.05, "sine", 0.025);
// 📌 12/20 운영자 "구매 닫을 때 그냥 확 닫히는 문제" — 창 안 뜬 판(구매 · 상세)은 .out(흐려지며 내려감) 뒤에 뺀다
const LEAVE_MS = 170;
function useLeave(onClose) {
  const [out, setOut] = useState(false);
  const t = useRef(0);
  const fn = useRef(onClose);
  fn.current = onClose;
  useEffect(() => () => clearTimeout(t.current), []);
  const leave = useCallback(() => {
    setOut((was) => {
      if (!was) t.current = setTimeout(() => fn.current(), LEAVE_MS);
      return true;
    });
  }, []);
  return [out, leave];
}

// ── 도트 ─────────────────────────────────────────
const Sprite = ({ rows, pal, size }) => {
  const W = rows[0].length, H = rows.length;
  const rects = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < W;) {
      const ch = row[x];
      if (!pal[ch]) { x++; continue; }
      let e = x;
      while (e + 1 < W && row[e + 1] === ch) e++;
      rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={e - x + 1} height="1" fill={pal[ch]} />);
      x = e + 1;
    }
  });
  return <svg aria-hidden viewBox={`0 0 ${W} ${H}`} width={size} height={size} shapeRendering="crispEdges" className="shrink-0">{rects}</svg>;
};
export const CoinIcon = ({ size = 16 }) => <Sprite rows={CURRENCY_PIXEL.xmasCoin.rows} pal={CURRENCY_PIXEL.xmasCoin.pal} size={size} />;
const CloseMark = () => (
  <svg aria-hidden viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2">
    <path d={ICON_PATHS.close} strokeLinecap="round" />
  </svg>
);
const Chev = ({ left }) => (
  <svg aria-hidden viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4">
    <path d={left ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
// 보상 그림 — XP 번개 · 빙옥 구슬 · 코인 · 아이템 아이콘 · 역할 방패 · 꽝은 빈 상자
const GoodsIcon = ({ v, size }) => {
  if (!v) return null;
  if (v.kind === "xp") return <ItemIcon icon="art:xp-bolt" size={size} />;
  if (v.kind === "point") return <Sprite rows={CURRENCY_PIXEL.point.rows} pal={CURRENCY_PIXEL.point.pal} size={size} />;
  if (v.kind === "coin") return <CoinIcon size={size} />;
  // 📌 12/20 운영자 "아이콘 '팩' 이라는 느낌을 줄 수 있게 · 아이콘 하나만 달랑 있으면 안 되는 거 아니냐" — 아이콘 팩은 단추 넷을 2×2 로(칸이 크면 한 칸 48 · 작으면 24 — 96 그림의 정수 배율)
  if (v.kind === "item" && packOf(v)) {
    const k = packOf(v), each = size >= 72 ? 48 : size >= 36 ? 24 : Math.max(10, Math.floor((size - 2) / 2));
    return (
      <span className="xc-pk" style={{ gridTemplateColumns: `repeat(2, ${each}px)`, gap: size >= 72 ? 4 : 2 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {CARD_ICON_KINDS.map((c) => <img key={c.v} src={cardIconArtOf(k, c.v)} alt="" width={each} height={each} />)}
      </span>
    );
  }
  if (v.kind === "item") return <ItemIcon icon={v.icon} imageUrl={v.imageUrl} type={v.itemType} size={size} color={v.color || (v.itemType ? itemTypeColor(v.itemType) : undefined)} />;
  // 묶음 — 구성 아이콘을 나란히(둘이면 조금 작게)
  if (v.kind === "bundle") {
    const parts = (v.parts || []).slice(0, 4);
    // 작은 칸(폰 목록 56)은 둘이 칸 안에 들게 — 칸 폭(size + 10) 반씩
    const each = parts.length < 2 ? size : size >= 72 ? Math.round(size * 0.78) : Math.floor((size + 8) / parts.length);
    return <span className="xc-bun" style={size < 72 ? { gap: 0 } : undefined}>{parts.map((p, i) => <GoodsIcon key={i} v={p} size={each} />)}</span>;
  }
  if (v.kind === "none") return <span aria-hidden style={{ width: size * 0.6, height: size * 0.6, borderRadius: 6, border: "2px dashed #4a5a7c" }} />;
  return (
    <svg aria-hidden viewBox="0 0 24 24" width={Math.round(size * 0.75)} height={Math.round(size * 0.75)} fill="none" stroke="currentColor" strokeWidth="1.7">
      <path d={ICON_PATHS.shieldCheck} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};
const nameOf = (v) => String(v?.title || v?.name || "").trim() || "보상";
// 📌 12/20 운영자 "황금 종소리 세트 나 [세트] 황금 종소리 이렇게 가던지 · 뭐 자꾸 난잡하게" → 상점 칸 · 상세는 세트를 「황금 종소리 세트」로(아래 회색 구성 줄 없음)
const shopNameOf = (v) => { const n = nameOf(v); return v?.kind === "bundle" && !/세트$/.test(n) ? `${n} 세트` : n; };
// 받침에 맞는 조사 — 「홀리 나이트를」 · 「코인이」(마지막 글자가 한글이 아니면 받침 없음으로 본다)
const josa = (w, withBatchim, without) => { const c = String(w || "").trim().slice(-1).charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 && c % 28 ? withBatchim : without; };


// 기간 · 소모 표시(📌 12/20 운영자 "주머니에서 나오는 건 무제한인 거야? 하나도 모르겠잖아") — 기간제 「7일」 · 쓰면 사라지는 것 「1회」 · 그 밖 아이템 · 세트 「영구」
const tagOf = (v) => (!v ? "" : v.kind === "bundle" ? "영구" : v.kind !== "item" ? "" : v.days > 0 ? `${fmt(v.days)}일` : v.consumable ? "1회" : "영구");
const linesOfView = (v) => (Array.isArray(v?.effectLines) ? v.effectLines.filter(Boolean) : []);
// 무엇인지 한 줄 — 효과가 있으면 효과, 꾸미기는 종류(카드 테두리 등), 세트는 구성 수
const kindOf = (v) => (!v ? "" : v.kind === "bundle" ? `세트 ${(v.parts || []).length}종` : v.kind === "item" ? linesOfView(v).join(", ") || v.categoryLabel || "" : "");
const Sub = ({ v }) => {
  const t = tagOf(v), k = kindOf(v);
  return t || k ? <small className="xc-subl">{t && <i>{t}</i>}{k && <span>{k}</span>}</small> : null;
};

// 📌 몇 줄 들어가나 — 목록 자리(.xc-fill) 높이를 재서 한 쪽에 놓을 수를 정한다(작은 폰에서도 창 안 스크롤 · 잘림 없이 쪽으로 넘긴다).
//    rowH 는 줄 하나 높이 어림(넉넉하게), max 는 넓은 화면에서도 그 이상은 안 놓는 수
function useFit(rowH, gap, max) {
  const [el, setEl] = useState(null);
  const [n, setN] = useState(max);
  useEffect(() => {
    if (!el) return;
    const fit = () => setN(Math.max(1, Math.min(max, Math.floor((el.clientHeight + gap) / (rowH + gap)))));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, rowH, gap, max]);
  return [setEl, n];
}
// 쪽 넘기기 — 창 안 스크롤 대신(넘치면 압축 · 쪽). dir: 넘긴 쪽(1 다음 · -1 이전) — 폰 · 폴드는 밀어서 넘기고 점으로 보인다
function usePager(len, per) {
  const [st, setSt] = useState({ page: 0, dir: 0 });
  const pages = Math.max(1, Math.ceil(len / Math.max(1, per)));
  const p = Math.min(st.page, pages - 1);
  const go = (i) => { const n = Math.max(0, Math.min(pages - 1, i)); if (n !== p) setSt({ page: n, dir: n > p ? 1 : -1 }); };
  return { p, pages, dir: st.dir, from: p * per, to: p * per + per, go, prev: () => go(p - 1), next: () => go(p + 1) };
}
// 📌 12/20 운영자 "모바일은 모바일답게" — 폰 · 폴드는 목록을 손가락으로 밀어 넘긴다(가로로 끌면 따라오고, 40px 넘게 밀면 다음 쪽)
function useSwipe(pg) {
  const st = useRef(null);
  const ref = useRef(null);
  const set = (x, anim) => { const el = ref.current; if (!el) return; el.style.transition = anim ? "transform .18s ease-out" : "none"; el.style.transform = x ? `translateX(${x}px)` : ""; };
  const onTouchStart = (e) => { if (pg.pages < 2) return; const t = e.touches[0]; st.current = { x: t.clientX, y: t.clientY, lock: false }; };
  const onTouchMove = (e) => {
    const s = st.current;
    if (!s) return;
    const t = e.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (!s.lock) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) s.lock = true;
      else if (Math.abs(dy) > 8) { st.current = null; return; }
      else return;
    }
    const edge = (dx > 0 && pg.p === 0) || (dx < 0 && pg.p >= pg.pages - 1);
    set(dx * (edge ? 0.25 : 0.6), false);
  };
  const onTouchEnd = (e) => {
    const s = st.current;
    st.current = null;
    if (!s || !s.lock) return;
    const dx = (e.changedTouches?.[0]?.clientX ?? s.x) - s.x;
    if (dx < -40 && pg.p < pg.pages - 1) { set(0, false); sfxTick(); pg.next(); }
    else if (dx > 40 && pg.p > 0) { set(0, false); sfxTick(); pg.prev(); }
    else set(0, true);
  };
  return { ref, on: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd } };
}
// 한 쪽 — 넘길 때 그쪽에서 밀려 들어온다
const Page = ({ pg, sw, className = "", style, children }) => (
  <div ref={sw?.ref} key={pg.p} style={style} className={`xc-pv${pg.dir < 0 ? " r" : pg.dir > 0 ? " l" : ""}${className ? ` ${className}` : ""}`}>{children}</div>
);
// PC 는 ‹ 1 / 3 ›, 폰 · 폴드는 점(눌러도 넘어간다)
const Pager = ({ pg, dots }) =>
  pg.pages > 1 ? (
    dots ? (
      <div className="xc-dots" role="tablist" aria-label="쪽">
        {Array.from({ length: pg.pages }, (_, i) => (
          <button key={i} type="button" role="tab" aria-selected={i === pg.p} aria-label={`${i + 1}쪽`} className={i === pg.p ? "on" : ""} onClick={() => { sfxTick(); pg.go(i); }}><i /></button>
        ))}
      </div>
    ) : (
      <div className="xc-pg">
        <button type="button" onClick={() => { sfxTick(); pg.prev(); }} disabled={pg.p === 0} aria-label="이전 쪽"><Chev left /></button>
        <span>{pg.p + 1} / {pg.pages}</span>
        <button type="button" onClick={() => { sfxTick(); pg.next(); }} disabled={pg.p >= pg.pages - 1} aria-label="다음 쪽"><Chev /></button>
      </div>
    )
  ) : null;

// 판 — "ph" 폰(640 아래 · 접은 듀오 포함) · "fd" 펼친 폴더블 가로(lib/foldMedia FOLD_MQ) · "pc"
const NARROW_MQ = "(max-width: 639.98px)";
const subMode = (cb) => {
  const ms = [window.matchMedia(NARROW_MQ), window.matchMedia(FOLD_MQ)];
  ms.forEach((m) => m.addEventListener("change", cb));
  return () => ms.forEach((m) => m.removeEventListener("change", cb));
};
const modeNow = () => (window.matchMedia(NARROW_MQ).matches ? "ph" : window.matchMedia(FOLD_MQ).matches ? "fd" : "pc");
const useMode = () => useSyncExternalStore(subMode, modeNow, () => "pc");

// 숫자가 굴러가며 바뀐다(교환 뒤 남은 코인)
function useCountTo(to, ms = 520) {
  const [v, setV] = useState(to);
  const from = useRef(to);
  useEffect(() => {
    const a = from.current, b = to;
    if (a === b) return;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      setV(Math.round(a + (b - a) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = b;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}

const XC_CSS = `
.xc-win { position: relative; display: flex; flex-direction: column; width: 100%; height: 100%; overflow: hidden; background: #101a2e; color: #fff; border-radius: 16px; }
.xc-win.xm-ph, .xc-win.xm-fd { border-radius: 0; }
.xc-win *, .xc-win *::before, .xc-win *::after { box-sizing: border-box; }
.xc-hd { flex: none; display: flex; align-items: center; gap: 12px; padding: 26px 30px 20px; border-bottom: 1px solid #22304d; }
.xc-ttl { flex: 1 1 auto; min-width: 0; display: flex; align-items: baseline; gap: 12px; }
.xc-hd h2 { margin: 0; font-size: 28px; font-weight: 900; line-height: 34px; white-space: nowrap; }
.xc-per { flex: none; font-size: 13px; font-weight: 700; color: #8fa3c7; white-space: nowrap; font-variant-numeric: tabular-nums; }
/* 📌 12/20 운영자 "없어보인다" → 시안 A-1(코인잔액-A1-A2-실제.png · A-2 세로 선 칸 다음 "A-1로 바꿔"): 차분한 금 테 판 안에 동전(2배 32px · 판 밖으로 안 나옴) + 흰 숫자, 오른쪽 판 안에 납작한 금 칸 + 얇은 십자(턱 없음).
   반려: 금 테 + 볼록 턱 + 두꺼운 십자("밤티") · 동전이 판 밖으로 튀어나옴("왜 바깥으로 나와있는 디자인을 고집") · 빨강 칸 + 흰 십자(구급 표시) */
.xc-bal { flex: none; display: inline-flex; align-items: center; gap: 6px; height: 40px; padding: 0 14px 0 4px; border: 2px solid #b9801c; border-radius: 9px; background: #0b1324; }
.xc-bal b { font-size: 20px; font-weight: 900; line-height: 36px; font-variant-numeric: tabular-nums; color: #fff; }
.xc-bal:has(.xc-buy) { padding-right: 0; }
.xc-buy { flex: none; width: 30px; height: 30px; margin: 0 4px 0 8px; display: grid; place-items: center; border: 0; padding: 0; border-radius: 6px; background: #e7b23c; color: #2a1a02; cursor: pointer; transition: background-color .15s; }
.xc-buy:hover { background: #f2c14e; }
.xc-buy:focus-visible { outline: 2px solid #ffe08a; outline-offset: 2px; }
.xc-x { flex: none; width: 40px; height: 40px; display: grid; place-items: center; border: 0; border-radius: 8px; background: transparent; color: #8fa3c7; cursor: pointer; }
.xc-x:hover { background: #1b2944; color: #fff; }
.xc-x:focus-visible { outline: 2px solid #e23d4b; outline-offset: 0; }
.xc-body { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; padding: 22px 30px 24px; }
.xc-note { margin: auto; text-align: center; font-size: 15px; font-weight: 700; color: #8fa3c7; }
.xc-lbl { margin: 0 0 12px; font-size: 15px; font-weight: 900; color: #fff; }
.xc-sub { font-size: 13px; font-weight: 700; color: #8fa3c7; }
.xc-fill { flex: 1 1 auto; min-height: 0; overflow: hidden; touch-action: pan-y; }
.xc-pv { animation: none; }
.xc-pv.l { animation: xcPvL .22s cubic-bezier(.2,.8,.2,1); }
.xc-pv.r { animation: xcPvR .22s cubic-bezier(.2,.8,.2,1); }
@keyframes xcPvL { from { opacity: 0; transform: translateX(28px); } }
@keyframes xcPvR { from { opacity: 0; transform: translateX(-28px); } }
.xc-pg { display: flex; align-items: center; justify-content: center; gap: 14px; margin-top: 14px; font-size: 13px; font-weight: 800; color: #8fa3c7; font-variant-numeric: tabular-nums; }
.xc-pg button { width: 32px; height: 32px; display: grid; place-items: center; border: 0; border-radius: 8px; background: #16223a; color: #fff; cursor: pointer; }
.xc-pg button:hover:not(:disabled) { background: #1d2b47; }
.xc-pg button:disabled { opacity: .3; cursor: default; }
.xc-dots { flex: none; display: flex; justify-content: center; margin-top: 6px; }
.xc-dots button { width: 22px; height: 22px; display: grid; place-items: center; padding: 0; border: 0; background: transparent; cursor: pointer; }
.xc-dots i { display: block; width: 6px; height: 6px; border-radius: 2px; background: #33446a; transition: width .2s, background-color .2s; }
.xc-dots button.on i { width: 16px; background: #ffe08a; }
.xc-btn { flex: none; height: 38px; padding: 0 18px; border: 0; border-radius: 8px; background: #e23d4b; color: #fff; font-size: 14px; font-weight: 900; line-height: 38px; white-space: nowrap; cursor: pointer; }
.xc-btn:hover:not(:disabled) { background: #c92f3c; }
.xc-btn:active:not(:disabled) { transform: translateY(1px); }
.xc-btn:disabled { background: #22304d; color: #6b7d9f; cursor: default; }
.xc-btn.ghost { background: #1b2944; }
.xc-btn.ghost:hover:not(:disabled) { background: #24365a; }
.xc-btn.gold { background: #f2c14e; color: #2a1a02; }
.xc-btn.gold:hover:not(:disabled) { background: #e3b23f; }
.xc-done { flex: none; height: 38px; padding: 0 6px; font-size: 14px; font-weight: 800; line-height: 38px; color: #6fcf97; white-space: nowrap; }
.xc-subl { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 8px; margin-top: 2px; font-size: 12px; font-weight: 700; line-height: 16px; color: #8fa3c7; word-break: keep-all; }
.xc-subl i { flex: none; font-style: normal; font-weight: 900; color: #dfe7f5; }
.xc-price { flex: 1 1 auto; display: inline-flex; align-items: center; gap: 5px; font-size: 16px; font-weight: 900; color: #ffe08a; font-variant-numeric: tabular-nums; }
.xc-price s { font-size: 12px; font-weight: 700; color: #6b7d9f; }
.xc-bun { display: inline-flex; align-items: center; gap: 6px; }
.xc-pk { display: inline-grid; flex: none; }
.xc-pk img { display: block; image-rendering: pixelated; }

/* 뜨는 판(구매 · 상세 · 교환 · 상품 목록) — PC 는 가운데 창, 폰은 아래에서 올라오는 시트 */
.xc-mb-dim { position: absolute; inset: 0; z-index: 30; display: grid; place-items: center; padding: 16px; background: rgba(5, 9, 18, .72); animation: xcMbFade .16s ease-out; }
.xc-mb { position: relative; width: min(400px, 100%); display: flex; flex-direction: column; gap: 16px; padding: 18px 20px 20px; border-radius: 16px; background: #16223a; border: 1px solid #2a3b5e; animation: xcMbUp .22s cubic-bezier(.2,.8,.2,1); }
.xc-mb-hd { display: flex; align-items: center; gap: 8px; }
.xc-mb-hd h3 { flex: 1 1 auto; margin: 0; font-size: 18px; font-weight: 900; line-height: 24px; word-break: keep-all; }
.xc-mb-hd .xc-x { width: 32px; height: 32px; }
.xc-mb-dim.out { animation: xcMbFadeOut ${LEAVE_MS}ms ease-in forwards; pointer-events: none; }
.xc-mb-dim.out .xc-mb { animation: xcMbDown ${LEAVE_MS}ms ease-in forwards; }
@keyframes xcMbFade { from { opacity: 0; } }
@keyframes xcMbUp { from { opacity: 0; transform: translateY(10px) scale(.98); } }
@keyframes xcMbFadeOut { to { opacity: 0; } }
@keyframes xcMbDown { to { transform: translateY(12px) scale(.98); opacity: 0; } }
.xm-ph .xc-mb-dim { place-items: end stretch; padding: 0; }
.xm-ph .xc-mb { width: 100%; max-height: calc(100% - 24px); gap: 14px; padding: 22px 16px calc(16px + env(safe-area-inset-bottom)); border-width: 1px 0 0; border-radius: 18px 18px 0 0; animation: xcSheetUp .28s cubic-bezier(.2,.8,.2,1); }
.xm-ph .xc-mb::before { content: ""; position: absolute; left: 50%; top: 8px; width: 36px; height: 4px; margin-left: -18px; border-radius: 2px; background: #33446a; }
.xm-ph .xc-mb-dim.out .xc-mb { animation: xcSheetDown ${LEAVE_MS}ms ease-in forwards; }
@keyframes xcSheetUp { from { transform: translateY(100%); } }
@keyframes xcSheetDown { to { transform: translateY(100%); } }

/* 코인 사기 */
.xc-bc { width: min(760px, 100%); }
.xc-mb-top { display: block; }
.xc-mb-pay { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.xc-mb-pay button { display: flex; align-items: center; gap: 12px; height: 60px; padding: 0 16px; border: 2px solid #22304d; border-radius: 12px; background: #101a2e; color: #fff; text-align: left; cursor: pointer; }
.xc-mb-pay button:hover:not(:disabled):not(.on) { border-color: #3a4f7a; }
.xc-mb-pay button:active:not(:disabled):not(.on) { transform: scale(.98); }
.xc-mb-pay button:disabled { cursor: default; }
.xc-mb-pay button.on { border-color: #f2c14e; background: #1b2944; }
.xc-pay-t { display: flex; flex-direction: column; min-width: 0; }
.xc-pay-t b { font-size: 15px; font-weight: 900; line-height: 20px; }
.xc-pay-t em { font-style: normal; font-size: 12px; font-weight: 800; line-height: 17px; color: #8fa3c7; font-variant-numeric: tabular-nums; white-space: nowrap; }
.xc-pay-t em strong { display: inline-block; color: #dfe7f5; font-weight: 900; animation: xcNum .2s cubic-bezier(.2,.8,.2,1); }
.xc-mb-pay button.on .xc-pay-t em strong { color: #fff; }
.xm-ph .xc-mb-pay { gap: 8px; }
.xm-ph .xc-mb-pay button { gap: 10px; height: 58px; padding: 0 12px; }
.xc-packs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.xc-pack { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 14px 6px 14px; border: 2px solid #22304d; border-radius: 12px; background: #101a2e; color: #fff; cursor: pointer; transition: border-color .12s, background-color .12s, transform .12s; }
.xc-pack:hover:not(:disabled) { border-color: #3a4f7a; }
.xc-pack:active:not(:disabled) { transform: scale(.97); }
.xc-pack:disabled { cursor: default; }
.xc-pack.on { border-color: #f2c14e; background: #1b2944; }
.xc-pack img { width: 96px; height: 72px; image-rendering: pixelated; }
.xc-pack b { margin-top: 4px; font-size: 17px; font-weight: 900; line-height: 22px; font-variant-numeric: tabular-nums; }
.xc-pack em { font-style: normal; font-size: 12px; font-weight: 800; line-height: 17px; color: #8fa3c7; font-variant-numeric: tabular-nums; white-space: nowrap; }
.xc-pack em strong { font-weight: 900; color: #ffe08a; }
.xc-pack .xc-rib { position: absolute; top: -8px; right: -7px; z-index: 1; margin: 0; }
.xc-pack .xc-rib b { display: block; margin: 0; height: 26px; padding: 0 10px 0 15px; background: #e23d4b; color: #fff; font-size: 14px; font-weight: 900; line-height: 26px; clip-path: polygon(8px 0, 100% 0, 100% 100%, 8px 100%, 0 50%); }
.xc-pack .xc-rib::after { content: ""; position: absolute; right: 0; top: 26px; border-top: 7px solid #8a1626; border-right: 7px solid transparent; }
.xc-pack.on .xc-rib b { background: #f04a58; }
.xc-pack em.no { visibility: hidden; }
.xc-pack span { margin-top: 4px; font-size: 13px; font-weight: 800; line-height: 18px; color: #b8c6e0; font-variant-numeric: tabular-nums; }
.xc-pack.on span { color: #fff; }
.xc-pack.short span { color: #ff7a85; }
.xc-pack, .xc-mb-pay button { transition: border-color .12s, background-color .12s, transform .12s, opacity .22s ease; }
.xc-mb.ask .xc-pack:not(.on), .xc-mb.ask .xc-mb-pay button:not(.on) { opacity: .55; }
@keyframes xcNum { from { opacity: 0; transform: translateY(5px); } }
/* 단추 줄 — 「구매」 하나가 오른쪽 반으로 줄며 왼쪽에 「취소」가 열린다(칸 너비만 움직임 · 높이 그대로) */
.xc-mb-btns { display: grid; grid-template-columns: 0fr 1fr; gap: 0; transition: grid-template-columns .26s cubic-bezier(.2,.8,.2,1), gap .26s cubic-bezier(.2,.8,.2,1); }
.xc-mb-btns.ask { grid-template-columns: 1fr 1fr; gap: 8px; }
.xc-mb-btns .xc-btn { min-width: 0; height: 46px; padding: 0; overflow: hidden; font-size: 15px; line-height: 46px; }
.xc-mb-btns .xc-btn.ghost { opacity: 0; transition: opacity .2s; }
.xc-mb-btns.ask .xc-btn.ghost { opacity: 1; }
.xc-mb-btns .xc-btn > span { display: inline-block; animation: xcNum .2s cubic-bezier(.2,.8,.2,1); }
@media (prefers-reduced-motion: reduce) { .xc-mb-btns, .xc-mb-btns .xc-btn.ghost, .xc-pack { transition: none; } .xc-pay-t em strong, .xc-mb-btns .xc-btn > span { animation: none; } }
.xm-ph .xc-packs { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.xm-ph .xc-pack { padding: 10px 6px 12px; }
/* 키 작은 폰(접은 듀오 466 × 590 · SE 667) — 코인 사기 창이 화면을 넘지 않게 묶음 그림 · 안쪽 여백을 줄인다 */
@media (max-height: 700px) { .xm-ph .xc-pack { padding: 6px 6px 8px; } .xm-ph .xc-pack img { width: 64px; height: 48px; } }
/* 📌 12/20 XP · 빙옥 단추가 36 → 58 로 커진 몫 — 키 작은 폰은 단추 48 · 줄 높이를 줄이고 창 안 틈 14 → 10 · 위 여백 22 → 20 으로 되돌려 「구매」 단추가 안 잘리게 */
@media (max-height: 700px) { .xm-ph .xc-mb { gap: 10px; padding-top: 20px; } .xm-ph .xc-mb-pay button { height: 48px; } .xm-ph .xc-pay-t b { line-height: 18px; } .xm-ph .xc-pay-t em { line-height: 15px; } }

/* 상품 상세 */
.xc-dt { width: min(480px, 100%); gap: 14px; }
.xc-dt-sub { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 10px; margin: -8px 0 0; font-size: 13px; font-weight: 800; line-height: 18px; color: #8fa3c7; }
.xc-dt-sub b { font-weight: 900; color: #dfe7f5; }
.xc-dt-stage { position: relative; display: grid; place-items: center; height: 150px; border-radius: 12px; background: #101a2e; overflow: hidden; }
.xc-dt-stage.card { height: 300px; }
.xm-ph .xc-dt-stage.card { height: 250px; }
.xm-fd .xc-dt-stage.card { height: 210px; }
.xm-fd .xc-dt-stage { height: 120px; }
.xc-dt-icons { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; width: 100%; padding: 0 12px; }
.xc-dt-icons span { display: flex; flex-direction: column; align-items: center; gap: 8px; }
.xc-dt-icons img { image-rendering: pixelated; }
.xc-dt-icons i { font-style: normal; font-size: 12px; font-weight: 800; line-height: 16px; color: #cfd8ea; white-space: nowrap; }
.xc-dt-fx { display: flex; flex-direction: column; gap: 10px; }
.xc-dt-row { display: flex; align-items: flex-start; gap: 10px; }
.xc-dt-ic { flex: none; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 8px; background: #101a2e; }
.xc-dt-row b { display: block; font-size: 14px; font-weight: 900; line-height: 20px; word-break: keep-all; }
.xc-dt-row b small { margin-left: 8px; font-size: 12px; font-weight: 800; color: #8fa3c7; }
.xc-dt-row p { margin: 0; font-size: 14px; font-weight: 800; line-height: 21px; color: #dfe7f5; word-break: keep-all; }
.xc-dt-ft { display: flex; align-items: center; gap: 12px; padding-top: 14px; border-top: 1px solid #22304d; }
.xc-dt-ft .xc-price { font-size: 18px; }
.xc-dt-ft .xc-btn { height: 44px; padding: 0 26px; font-size: 15px; line-height: 44px; }
.xm-ph .xc-dt-ft .xc-btn { flex: 1 1 auto; max-width: 60%; height: 48px; line-height: 48px; }

/* 교환 — 확인 → 받는 연출(칸이 튀어 오르고 등급 색 도트가 터짐 · 남은 코인이 굴러 내려감) */
.xc-ex { width: min(380px, 100%); }
.xc-ex-stage { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 6px 0 2px; text-align: center; }
.xc-ex-slot { position: relative; width: 108px; height: 108px; margin-bottom: 10px; display: grid; place-items: center; border-radius: 14px; background: #101a2e; border: 3px solid var(--rc); }
.xc-ex-slot::after { content: ""; position: absolute; inset: -3px; border: 3px solid var(--rc); border-radius: 14px; opacity: 0; pointer-events: none; }
.xc-ex.got .xc-ex-slot { animation: xcGot .56s steps(7) both; }
.xc-ex.got .xc-ex-slot::after { animation: xcRing .5s steps(5) forwards; }
@keyframes xcGot { 0% { transform: none; } 30% { transform: translateY(-12px) scale(1.08); } 62% { transform: translateY(0) scale(.95); } 100% { transform: none; } }
@keyframes xcRing { 0% { opacity: 1; transform: scale(1); } 100% { opacity: 0; transform: scale(1.5); } }
.xc-ex-fx { position: absolute; left: 50%; top: 50%; width: 0; height: 0; pointer-events: none; }
.xc-ex-fx i { position: absolute; left: -4px; top: -4px; width: 8px; height: 8px; background: var(--rc); opacity: 0; animation: xcSpark .6s steps(6) forwards; animation-delay: .08s; }
.xc-ex-fx i:nth-child(even) { width: 6px; height: 6px; left: -3px; top: -3px; background: #ffe08a; animation-delay: .16s; }
@keyframes xcSpark { 0% { opacity: 1; transform: rotate(var(--a)) translateY(-50px); } 100% { opacity: 0; transform: rotate(var(--a)) translateY(-96px); } }
.xc-ex-stage b { font-size: 17px; font-weight: 900; line-height: 23px; word-break: keep-all; }
.xc-ex-stage .xc-subl { justify-content: center; font-size: 13px; line-height: 18px; }
.xc-dt-pop { display: grid; place-items: center; width: 100%; height: 100%; }
.xc-dt.got .xc-dt-pop { animation: xcGot .56s steps(7) both; }
.xc-dt.got .xc-dt-stage { box-shadow: inset 0 0 0 3px var(--rc); }
.xc-dt-stage .xc-ex-fx { z-index: 2; }
.xc-ex-led { display: flex; flex-direction: column; gap: 8px; padding: 14px 0 2px; border-top: 1px solid #22304d; }
.xc-ex-led p { display: flex; align-items: center; justify-content: space-between; margin: 0; font-size: 14px; font-weight: 800; line-height: 20px; color: #8fa3c7; }
.xc-ex-led p em { display: inline-flex; align-items: center; gap: 5px; font-style: normal; font-weight: 900; color: #dfe7f5; font-variant-numeric: tabular-nums; }
.xc-ex-led p.to { color: #fff; }
.xc-ex-led p.to em { color: #ffe08a; font-size: 16px; }
.xc-ex-led p.cost em { color: #ff9aa3; }
.xc-ex-go { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.xc-ex-go .xc-btn { height: 46px; font-size: 15px; line-height: 46px; }
.xc-ex-go .xc-btn.one { grid-column: 1 / -1; animation: xcMbFade .2s ease-out; }

/* 오늘 적립 — 음성 · 채팅 · 출석 · 퀘스트 */
.xc-today { position: relative; flex: none; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin-bottom: 20px; padding-bottom: 18px; border-bottom: 1px solid #22304d; }
/* 📌 12/20 운영자 "어떻게 얻는지 상세한 내용을 알기가 힘듦" → 네 칸 오른쪽 위 ⓘ → 「코인 획득 방법」 창(제목 운영자 지정 "코인 얻는 방법 X 코인 획득 방법 O", "단어 선택 좀 잘 하자") */
.xc-info { position: absolute; top: 0; right: 0; width: 22px; height: 22px; display: grid; place-items: center; padding: 0; border: 2px solid #3a4d74; border-radius: 50%; background: transparent; color: #8fa3c7; cursor: pointer; transition: border-color .15s, color .15s; }
.xc-info:hover { border-color: #5a6f99; color: #fff; }
.xc-info:focus-visible { outline: 2px solid #ffe08a; outline-offset: 2px; }
.xc-earn-r { display: grid; grid-template-columns: 56px minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 12px 0; border-top: 1px solid #22304d; font-size: 14px; font-weight: 800; line-height: 20px; }
.xc-earn-r i { font-style: normal; color: #8fa3c7; }
.xc-earn-r span { display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; }
.xc-earn-r b { display: inline-flex; align-items: center; gap: 4px; color: #ffe08a; font-weight: 900; font-variant-numeric: tabular-nums; }
.xc-earn-r small { font-size: 13px; font-weight: 800; color: #6b7d9f; white-space: nowrap; }
.xc-tc { min-width: 0; padding: 0 20px; }
.xc-tc:first-child { padding-left: 0; }
.xc-tc + .xc-tc { border-left: 1px solid #22304d; }
.xc-tc i { display: block; font-style: normal; font-size: 13px; font-weight: 800; color: #8fa3c7; }
.xc-tc p { display: flex; align-items: center; gap: 6px; margin: 8px 0 0; font-size: 20px; font-weight: 900; line-height: 24px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.xc-tc p small { font-size: 14px; font-weight: 800; color: #6b7d9f; white-space: nowrap; }
.xc-tc u { display: block; height: 6px; margin-top: 10px; background: #22304d; overflow: hidden; text-decoration: none; }
.xc-tc u s { display: block; height: 100%; background: #f2c14e; }
/* 퀘스트 */
.xc-qcols { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 22px; }
.xc-qcol { min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.xc-q { display: flex; align-items: center; gap: 14px; padding: 14px 0; border-bottom: 1px solid #1d2a44; }
.xc-qt { flex: 1 1 auto; min-width: 0; }
.xc-qt b { display: block; font-size: 15px; font-weight: 900; line-height: 20px; word-break: keep-all; }
.xc-qt span { display: block; margin-top: 3px; font-size: 12px; font-weight: 700; line-height: 17px; color: #8fa3c7; word-break: keep-all; }
.xc-bar { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
.xc-bar u { flex: 1 1 auto; height: 6px; background: #22304d; overflow: hidden; text-decoration: none; }
.xc-bar u s { display: block; height: 100%; background: #2f9e5b; }
.xc-bar em { flex: none; font-style: normal; font-size: 12px; font-weight: 800; color: #8fa3c7; font-variant-numeric: tabular-nums; }
.xc-qa { flex: none; display: flex; align-items: center; gap: 14px; }
.xc-rw { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
.xc-rw span { display: inline-flex; align-items: center; gap: 5px; font-size: 15px; font-weight: 900; line-height: 20px; color: #ffe08a; font-variant-numeric: tabular-nums; }
.xc-rw small { font-size: 12px; font-weight: 800; color: #8fa3c7; }
.xc-seg { flex: none; display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; margin-bottom: 6px; border-radius: 10px; background: #16223a; }
.xc-seg button { height: 36px; border: 0; border-radius: 7px; background: transparent; color: #8fa3c7; font-size: 14px; font-weight: 900; line-height: 36px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.xc-seg button.on { background: #24365a; color: #fff; }
.xc-seg i { min-width: 18px; height: 18px; padding: 0 5px; border-radius: 4px; background: #e23d4b; color: #fff; font-style: normal; font-size: 11px; line-height: 18px; }
.xc-empty { padding: 18px 0; font-size: 13px; font-weight: 700; color: #6b7d9f; }
/* 상점 — 분류 + 칸(칸 하나 = 상자 하나 · 위 그림 자리는 등급 색을 옅게 깐 판 + 아래 등급 색 줄) · 📌 12/20 탭만 ARCTIC 유형 줄(글자 + 밑줄) — 운영자 "카테고리 탭 고르는 거 좀 짜치게" */
.xc-cats { flex: none; display: flex; gap: 26px; height: 42px; margin: -4px 0 18px; border-bottom: 1px solid #22304d; }
.xc-cats button { position: relative; height: 42px; padding: 0 2px; border: 0; background: transparent; color: #6f82a6; font-size: 16px; font-weight: 800; line-height: 42px; cursor: pointer; transition: color .12s; }
.xc-cats button:hover:not(:disabled) { color: #c9d5ea; }
.xc-cats button.on { color: #fff; }
.xc-cats button.on::after { content: ""; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: #fff; }
.xc-cats button:disabled { opacity: .35; cursor: default; }
.xc-cats button:focus-visible { outline: 2px solid #ffe08a; outline-offset: 2px; border-radius: 4px; }
.xm-fd .xc-cats { gap: 22px; height: 34px; margin: -6px 0 12px; }
.xm-fd .xc-cats button { height: 34px; font-size: 14px; line-height: 34px; }
.xm-ph .xc-cats { gap: 0; height: 42px; margin: -4px 0 14px; }
.xm-ph .xc-cats button { flex: 1; font-size: 15px; }
.xc-tiles { display: flex; flex-direction: column; height: 100%; }
.xc-trow { display: grid; min-height: 0; }
.xc-t { position: relative; min-width: 0; min-height: 0; display: flex; flex-direction: column; border-radius: 10px; background: #16223a; overflow: hidden; transition: background-color .12s, transform .12s; }
.xc-t .xc-look { position: absolute; inset: 0; z-index: 3; border: 0; border-radius: 10px; background: transparent; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.xc-t .xc-look:focus-visible { outline: 2px solid #ffe08a; outline-offset: -2px; }
.xc-t:has(.xc-look:hover) { background: #1b2944; }
.xc-t:has(.xc-look:active) { transform: scale(.985); }
.xc-t-art { position: relative; flex: 1 1 auto; min-height: 0; display: grid; place-items: center; background: var(--rt); border-bottom: 3px solid var(--rc); overflow: hidden; pointer-events: none; container-type: size; }
.xc-t-scene { position: absolute; inset: 0; background-repeat: no-repeat; background-position: 80% 27%; background-size: var(--sw) auto; image-rendering: pixelated; }
@container (min-width: 361px) { .xc-t-scene { background-size: calc(var(--sw) * 2) auto; } }
.xc-t-tag { position: absolute; top: 8px; right: 8px; z-index: 1; height: 22px; padding: 0 7px; border-radius: 5px; background: #0b1324; font-style: normal; font-size: 11px; font-weight: 900; line-height: 22px; color: #dfe7f5; }
.xc-t-tx { flex: none; display: flex; flex-direction: column; gap: 2px; padding: 10px 12px 11px; pointer-events: none; }
.xc-t-tx b { font-size: 15px; font-weight: 900; line-height: 20px; word-break: keep-all; }
.xc-t-tx small { font-size: 12px; font-weight: 700; line-height: 16px; color: #8fa3c7; word-break: keep-all; }
.xc-t-tx small span { display: block; }
.xc-t-ft { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 6px; }
.xc-t-ft em { display: inline-flex; align-items: center; gap: 5px; font-style: normal; font-size: 16px; font-weight: 900; line-height: 20px; color: #ffe08a; font-variant-numeric: tabular-nums; white-space: nowrap; }
.xc-t-ft em s { font-size: 12px; font-weight: 700; color: #6b7d9f; }
.xc-t-ft em.st { color: #6b7d9f; font-size: 14px; }
.xc-t-ft u { text-decoration: none; font-size: 12px; font-weight: 800; color: #6b7d9f; font-variant-numeric: tabular-nums; white-space: nowrap; }
.xc-t.end .xc-t-art > :not(.xc-t-tag) { opacity: .4; }
.xm-fd .xc-t-tx, .xm-ph .xc-t-tx { gap: 1px; padding: 8px 9px 9px; }
.xm-fd .xc-t-tx b, .xm-ph .xc-t-tx b { font-size: 13px; line-height: 17px; }
.xm-fd .xc-t-tx small, .xm-ph .xc-t-tx small { font-size: 11px; line-height: 15px; }
.xm-fd .xc-t-ft, .xm-ph .xc-t-ft { margin-top: 4px; }
.xm-fd .xc-t-ft em, .xm-ph .xc-t-ft em { gap: 4px; font-size: 14px; line-height: 18px; }
.xm-fd .xc-t-ft u, .xm-ph .xc-t-ft u { font-size: 11px; }
.xm-fd .xc-t-tag, .xm-ph .xc-t-tag { top: 6px; right: 6px; height: 20px; padding: 0 6px; line-height: 20px; }
/* 산타 주머니 */
.xc-pouch { position: relative; flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 380px; gap: 26px; }
.xc-stage { position: relative; min-width: 0; min-height: 0; border-radius: 16px; background: #0b1324; overflow: hidden; }
.xc-cv { position: absolute; top: 0; image-rendering: pixelated; pointer-events: none; }
.xc-cv.fx { z-index: 4; }
.xc-draw { position: absolute; left: 0; right: 0; bottom: 0; z-index: 2; display: flex; align-items: center; justify-content: center; gap: 0; }
.xc-plist { min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.xc-p { position: relative; display: flex; align-items: center; gap: 12px; height: 58px; border-bottom: 1px solid #1d2a44; }
.xc-p .xc-look { position: absolute; inset: 0; border: 0; background: transparent; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.xc-p .xc-look:hover ~ .xc-pi { background: #1d2b47; }
.xc-pi { flex: none; width: 42px; height: 42px; display: grid; place-items: center; border-radius: 8px; background: #16223a; border: 2px solid #22304d; pointer-events: none; }
.xc-p-tx { flex: 1 1 auto; min-width: 0; pointer-events: none; }
.xc-p-tx b { display: block; font-size: 13px; font-weight: 900; line-height: 17px; word-break: keep-all; }
.xc-p-tx .xc-subl { margin-top: 1px; font-size: 11px; line-height: 15px; }
.xc-p em { flex: none; font-style: normal; text-align: right; font-size: 13px; font-weight: 900; color: #dfe7f5; font-variant-numeric: tabular-nums; pointer-events: none; }
.xc-p em small { display: block; font-size: 11px; font-weight: 700; color: #6b7d9f; }
.xc-odds { position: absolute; top: 10px; right: 10px; z-index: 2; height: 32px; padding: 0 12px; border: 0; border-radius: 8px; background: rgba(11, 19, 36, .78); color: #fff; font-size: 13px; font-weight: 900; cursor: pointer; }
.xc-drawbar { flex: none; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0; }
/* 📌 12/20 뽑기 단추 — 운영자 "개구려" · "1번 뽑기 < 이거 자체가 밤티" → 글자 1(×1 · ×10) + 잔액 칸 A-1 결의 한 판(차분한 금 테 · 왼쪽 남색 · 오른쪽 금 칸).
   반려: 빨강 · 노랑 따로 놓은 단추 + 「1번 뽑기」 글 */
.xc-pull { height: 56px; min-width: 150px; padding: 0 22px; display: inline-flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; line-height: 1; border: 2px solid #b9801c; border-right: 0; border-radius: 12px 0 0 12px; background: #0b1324; color: #fff; }
.xc-pull.ten { border-right: 2px solid #b9801c; border-radius: 0 12px 12px 0; background: #f2c14e; color: #2a1a02; }
.xc-pull b { font-size: 19px; font-weight: 900; line-height: 20px; }
.xc-pull span { display: inline-flex; align-items: center; gap: 5px; font-size: 14px; font-weight: 900; line-height: 16px; color: #ffe08a; font-variant-numeric: tabular-nums; }
.xc-pull.ten span { color: #2a1a02; }
.xc-pull:hover:not(:disabled) { background: #16223a; }
.xc-pull.ten:hover:not(:disabled) { background: #e3b23f; }
.xc-pull:disabled, .xc-pull.ten:disabled { background: #111a2c; color: #5d6d8c; border-color: #2a3756; }
.xc-pull:disabled span { color: #5d6d8c; }
.xc-drawbar .xc-pull { min-width: 0; padding: 0; }
.xc-psh { height: calc(100% - 24px); }
.xc-psh .xc-fill { display: flex; flex-direction: column; }
/* 결과 */
.xc-res { position: absolute; inset: 0; z-index: 3; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; padding: 16px 16px 10%; }
.xc-res .xc-btn { visibility: hidden; height: 42px; padding: 0 30px; font-size: 15px; line-height: 42px; }
.xc-res.done .xc-btn { visibility: visible; animation: xcMbFade .2s ease-out; }
.xc-rg { display: grid; gap: 10px; }
.xc-rg.one { grid-template-columns: 200px; }
.xc-rg.ten { grid-template-columns: repeat(5, minmax(0, 104px)); }
.xc-rc { visibility: hidden; display: flex; flex-direction: column; align-items: center; padding: 12px 8px 10px; border-radius: 12px; background: #16223a; border: 3px solid #4a5a7c; }
.xc-rc[data-st="pop"] { visibility: visible; transform: scale(.86); }
.xc-rc[data-st="on"] { visibility: visible; }
.xc-rg.one .xc-rc { padding: 22px 14px 18px; }
.xc-rc b { margin-top: 8px; font-size: 12px; font-weight: 900; line-height: 16px; text-align: center; word-break: keep-all; }
.xc-rg.one .xc-rc b { font-size: 16px; line-height: 21px; }
.xc-rc i { margin-top: 4px; font-style: normal; font-size: 11px; font-weight: 800; color: #8fa3c7; }
@media (max-width: 1199.98px) { .xc-pouch { grid-template-columns: minmax(0, 1fr) 320px; } }

/* ── 펼친 폴더블 가로(키 540 안팎) — 머리 · 줄을 줄이고 두 칸으로 */
.xm-fd .xc-hd { padding: 12px 18px; }
.xm-fd .xc-hd h2 { font-size: 20px; line-height: 26px; }
.xm-fd .xc-bal { height: 38px; }
.xm-fd .xc-bal b { font-size: 17px; line-height: 34px; }
.xm-fd .xc-buy { width: 28px; height: 28px; margin: 0 4px 0 6px; }
.xm-fd .xc-body { padding: 12px 18px 10px; }
.xm-fd .xc-today { margin-bottom: 10px; padding-bottom: 10px; }
.xm-fd .xc-tc { padding: 0 14px; }
.xm-fd .xc-tc p { margin-top: 4px; font-size: 16px; line-height: 20px; }
.xm-fd .xc-tc p small { font-size: 12px; }
.xm-fd .xc-tc u { margin-top: 6px; height: 4px; }
.xm-fd .xc-lbl { margin-bottom: 4px; font-size: 14px; }
.xm-fd .xc-q { padding: 9px 0; gap: 10px; }
.xm-fd .xc-qt b { font-size: 14px; line-height: 18px; }
.xm-fd .xc-qt span { margin-top: 1px; }
.xm-fd .xc-bar { margin-top: 5px; }
.xm-fd .xc-qa { flex-direction: column; align-items: flex-end; gap: 4px; }
.xm-fd .xc-q .xc-btn, .xm-fd .xc-q .xc-done { height: 30px; line-height: 30px; padding: 0 14px; font-size: 13px; }
.xm-fd .xc-pouch { grid-template-columns: minmax(0, 1fr) 300px; gap: 18px; }
.xm-fd .xc-p { height: 50px; }
.xm-fd .xc-pi { width: 36px; height: 36px; }
.xm-fd .xc-pull { height: 46px; min-width: 124px; padding: 0 16px; gap: 2px; }
.xm-fd .xc-pull b { font-size: 16px; line-height: 17px; }
.xm-fd .xc-pull span { font-size: 13px; }
.xm-fd .xc-rg.ten { grid-template-columns: repeat(5, 76px); gap: 6px; }
.xm-fd .xc-rg.ten .xc-rc { padding: 8px 2px 6px; border-width: 2px; }
.xm-fd .xc-mb { padding: 14px 18px 16px; gap: 12px; }
.xm-fd .xc-pack img { width: 72px; height: 54px; }

/* ── 폰 — 머리 한 줄 · 목록은 줄 · 아래 엄지 자리에 단추 · 뜨는 판은 시트 */
.xm-ph .xc-hd { padding: 12px 8px 12px 16px; gap: 8px; }
.xm-ph .xc-ttl { flex-direction: column; align-items: flex-start; gap: 1px; }
.xm-ph .xc-hd h2 { font-size: 20px; line-height: 26px; }
.xm-ph .xc-per { font-size: 12px; line-height: 16px; }
.xm-ph .xc-bal { height: 38px; gap: 4px; padding: 0 12px 0 2px; }
.xm-ph .xc-bal b { font-size: 17px; line-height: 34px; }
.xm-ph .xc-bal:has(.xc-buy) { padding-right: 0; }
.xm-ph .xc-buy { width: 28px; height: 28px; margin: 0 4px 0 6px; }
.xm-ph .xc-x { width: 36px; height: 36px; }
.xm-ph .xc-body { padding: 14px 16px calc(12px + env(safe-area-inset-bottom)); }
.xm-ph .xc-today { margin-bottom: 12px; padding-bottom: 12px; }
.xm-ph .xc-tc { padding: 0 8px; }
.xm-ph .xc-tc i { font-size: 12px; }
.xm-ph .xc-tc p { gap: 3px; margin-top: 4px; font-size: 15px; line-height: 18px; }
.xm-ph .xc-tc p small { display: none; }
.xm-ph .xc-tc u { margin-top: 6px; height: 4px; }
.xm-ph .xc-q { padding: 11px 0; gap: 10px; }
.xm-ph .xc-qt b { font-size: 15px; }
.xm-ph .xc-qt span { margin-top: 1px; line-height: 16px; }
.xm-ph .xc-bar { margin-top: 6px; }
.xm-ph .xc-qa { flex-direction: column; align-items: flex-end; gap: 6px; }
.xm-ph .xc-q .xc-btn, .xm-ph .xc-q .xc-done { height: 32px; line-height: 32px; padding: 0 16px; font-size: 13px; }
.xm-ph .xc-q .xc-done { padding: 0 4px; }
.xm-ph .xc-pouch { display: flex; flex-direction: column; gap: 10px; }
.xm-ph .xc-stage { flex: 1 1 auto; }
.xm-ph .xc-rg.ten { grid-template-columns: repeat(5, 60px); gap: 6px; }
.xm-ph .xc-rg.ten .xc-rc { padding: 8px 2px 6px; border-width: 2px; }
.xm-ph .xc-rg.ten .xc-rc b { display: none; }
/* 키 작은 폰(접은 듀오 590 등) — 상세 무대를 줄여 시트가 화면 안에 */
@media (max-height: 699.98px) { .xm-ph .xc-dt-stage.card { height: 180px; } .xm-ph .xc-dt-stage { height: 104px; } .xm-ph .xc-mb { gap: 10px; padding-top: 18px; } }
@media (prefers-reduced-motion: reduce) { .xc-mb, .xc-mb-dim, .xc-mb-ask, .xc-pv, .xc-ex-slot, .xc-ex-fx i { animation: none !important; } }
`;

const TITLE = { quest: "산타의 리스트", shop: "크리스마스 상점", pouch: "산타 주머니" }; // 12/20 운영자 "이벤트 퀘스트 보다는 산타의 메모, 산타의 리스트 …" → 산타의 리스트

// onCount — 탭 빨간 숫자(퀘스트: 받을 수 있는 수 · 그 밖 0) · onBusy — 뽑기 연출 중 다른 탭 잠금 · onChanged — 받거나 쓴 뒤(페이지가 XP · 빙옥을 다시 읽는다)
/** @param {{ view: "quest"|"shop"|"pouch"; open: boolean; onClose: () => void; pushToast?: (m: string, accent?: boolean) => void; onCount?: (n: number) => void; onBusy?: (b: boolean) => void; onChanged?: () => void }} props */
export default function XmasCoinWindow({ view, open, onClose, pushToast, onCount, onBusy, onChanged }) {
  const { data } = useCoinState();
  const mode = useMode();
  const narrow = mode === "ph";
  useEffect(() => {
    if (open && Date.now() - snap.at > 15_000) loadCoinState();
  }, [open]);
  useEffect(() => {
    if (!onCount) return;
    onCount(view === "quest" && data && !data.guest ? Math.max(0, Number(data.claimable) || 0) : 0);
  }, [data, view, onCount]);
  // 새로 쌓인 코인 — 「코인 +N」(한 번만: 받은 응답의 added)
  const shownAdd = useRef(0);
  useEffect(() => {
    if (view !== "quest" || !data?.added || shownAdd.current === snap.at) return;
    shownAdd.current = snap.at;
    pushToast?.(`${data.coinName || "코인"} +${fmt(data.added)}`, true);
  }, [data, view, pushToast]);

  const [buyOpen, setBuyOpen] = useState(false);
  useEffect(() => { if (!open) setBuyOpen(false); }, [open]);
  const title = TITLE[view] || "";
  const phase = data?.phase;
  const per = data ? `${kstDay(data.startsAt)} ~ ${kstDay(view === "quest" ? data.endsAt : data.spendUntil, true)}` : "";
  const props = { d: data, mode, narrow, pushToast, onChanged };
  const body = !data ? (
    <p className="xc-note">불러오는 중</p>
  ) : !data.on ? (
    <p className="xc-note">진행 중인 이벤트가 없습니다.</p>
  ) : phase === "before" && !data.preview ? (
    <p className="xc-note">{kstDay(data.startsAt)}에 열립니다.</p>
  ) : view === "quest" ? (
    <QuestView {...props} />
  ) : view === "shop" ? (
    <ShopView {...props} />
  ) : (
    <PouchView {...props} onBusy={onBusy} />
  );
  return (
    <>
      <style>{XC_CSS}</style>
      <div role="group" aria-label={title} className={`xc-win xm-${mode}`} style={open ? undefined : { display: "none" }}>
        <div className="xc-hd">
          <div className="xc-ttl">
            <h2>{title}</h2>
            {per && <span className="xc-per">{per}</span>}
          </div>
          {data?.on && !data.guest && (
            <span className="xc-bal" aria-label={`${data.coinName} ${fmt(data.balance)}개`}>
              <CoinIcon size={32} />
              <b>{fmt(data.balance)}</b>
              {/* 📌 12/20 운영자 "이벤트 창에서 + 누르면 미니 구매창이 떠서 거기서 바로 구매" — 잔액 옆 「+」 = 이 창 안 구매 창(BuyCoin). ARCTIC 상품(같은 결제 API)도 그대로 판다 */}
              {data.buyId && (
                <button type="button" className="xc-buy" aria-label={`${data.coinName} 사기`} title={`${data.coinName} 사기`} onClick={() => { sfxTick(); setBuyOpen(true); }}>
                  <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden><path d="M6 0h2v6h6v2H8v6H6V8H0V6h6z" fill="currentColor" /></svg>
                </button>
              )}
            </span>
          )}
          <button type="button" onClick={onClose} aria-label="닫기" className="xc-x"><CloseMark /></button>
        </div>
        {body}
        {buyOpen && data?.buyId && <BuyCoin d={data} narrow={narrow} pushToast={pushToast} onChanged={onChanged} onClose={() => setBuyOpen(false)} />}
      </div>
    </>
  );
}

async function post(path, body) {
  const r = await fetch(`${API}/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return r.json().catch(() => ({ ok: false, error: "처리하지 못했습니다." }));
}

// 뜨는 판 공용 — Esc · 바탕 누르기로 닫힘(흐려지며 내려감 · 폰은 시트가 내려감)
function useEsc(on, fn) {
  const f = useRef(fn);
  f.current = fn;
  useEffect(() => {
    if (!on) return;
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); f.current(); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [on]);
}

// ── 퀘스트 ─────────────────────────────────────────
function QuestView({ d, mode, narrow, pushToast, onChanged }) {
  const [busy, setBusy] = useState("");
  const [side, setSide] = useState("daily"); // 폰 — 한 번에 한 목록(오늘 · 기간 도전)
  const [info, setInfo] = useState(false); // 코인 획득 방법 창
  const t = d.today || {};
  const R = d.rates || {};
  const earn = d.phase === "earn" || d.preview;
  const daily = (d.quests || []).filter((q) => q.scope === "daily");
  const once = (d.quests || []).filter((q) => q.scope !== "daily");
  const [fitRef, per] = useFit(narrow ? 84 : mode === "fd" ? 74 : 96, 0, narrow ? 8 : 6);
  const pgD = usePager(daily.length, per);
  const pgO = usePager(once.length, per);
  const swD = useSwipe(pgD), swO = useSwipe(pgO);
  const dots = mode !== "pc";
  const canD = daily.filter((q) => q.claimable).length, canO = once.filter((q) => q.claimable).length;
  const claim = async (q) => {
    if (busy) return;
    setBusy(q.qid);
    try {
      const j = await post("quest", { qid: q.qid });
      if (!j?.ok) {
        sfxNo();
        pushToast?.(j?.error || "받지 못했습니다.");
        return;
      }
      sfxGet();
      setCoinState(j.state);
      pushToast?.(`${q.name} 보상 ${d.coinName} ${fmt(j.coin)}${j.xp ? `, ${fmt(j.xp)} XP` : ""}`, true);
      onChanged?.();
    } finally {
      setBusy("");
    }
  };
  const cell = (label, got, max) => (
    <div className="xc-tc">
      <i>{label}</i>
      <p><CoinIcon size={narrow ? 14 : mode === "fd" ? 16 : 18} />{fmt(got)}{max != null && <small>/ {fmt(max)}</small>}</p>
      {max != null && <u><s style={{ width: `${max > 0 ? Math.min(100, (got / max) * 100) : 0}%` }} /></u>}
    </div>
  );
  const row = (q) => (
    <div key={q.qid} className={`xc-q${q.claimable ? " can" : ""}`}>
      <div className="xc-qt">
        <b>{q.name}</b>
        <span>{q.desc || q.cond}</span>
        <div className="xc-bar">
          <u><s style={{ width: `${Math.min(100, (q.current / Math.max(1, q.target)) * 100)}%` }} /></u>
          <em>{fmt(q.current)} / {fmt(q.target)}{q.unit}</em>
        </div>
      </div>
      <div className="xc-qa">
        <div className="xc-rw">
          <span><CoinIcon size={16} />{fmt(q.rewardCoin)}</span>
          {q.rewardXp > 0 && <small>{fmt(q.rewardXp)} XP</small>}
        </div>
        {q.claimed ? <span className="xc-done">받음</span> : <button type="button" className="xc-btn" disabled={!q.claimable || !!busy} onClick={() => claim(q)}>받기</button>}
      </div>
    </div>
  );
  const col = (list, pg, sw, empty, ref) => (
    <>
      <div ref={ref} className="xc-fill" {...(dots ? sw.on : {})}>
        <Page pg={pg} sw={sw}>{list.length ? list.slice(pg.from, pg.to).map(row) : <div className="xc-empty">{empty}</div>}</Page>
      </div>
      <Pager pg={pg} dots={dots} />
    </>
  );
  return (
    <>
    <div className="xc-body">
      {!d.guest && (
        <div className="xc-today" aria-label="오늘 적립">
          <button type="button" className="xc-info" aria-label="코인 획득 방법" title="코인 획득 방법" onClick={() => { sfxTick(); setInfo(true); }}>
            <svg viewBox="0 0 2 8" width="2" height="8" aria-hidden><path d="M0 0h2v2H0zM0 3h2v5H0z" fill="currentColor" /></svg>
          </button>
          {cell("음성", t.voice || 0, R.voiceDayMax)}
          {cell("채팅", t.chat || 0, R.chatDayMax)}
          {cell("출석", t.attend || 0, R.attend)}
          {cell("퀘스트", t.quest || 0, null)}
        </div>
      )}
      {!earn && <p className="xc-sub" style={{ marginBottom: 12 }}>적립 기간이 끝났습니다.</p>}
      {narrow ? (
        <div className="xc-qcol" style={{ flex: "1 1 auto", minHeight: 0 }}>
          <div className="xc-seg" role="tablist">
            {[["daily", "오늘의 퀘스트", canD], ["event", "기간 도전", canO]].map(([k, l, n]) => (
              <button key={k} type="button" role="tab" aria-selected={side === k} className={side === k ? "on" : ""} onClick={() => { sfxTick(); setSide(k); }}>
                {l}{n > 0 && <i>{n}</i>}
              </button>
            ))}
          </div>
          {side === "daily" ? col(daily, pgD, swD, "오늘의 퀘스트가 없습니다.", fitRef) : col(once, pgO, swO, "도전 퀘스트가 없습니다.", fitRef)}
        </div>
      ) : (
        <div className="xc-qcols">
          <div className="xc-qcol">
            <p className="xc-lbl">오늘의 퀘스트</p>
            {col(daily, pgD, swD, "오늘의 퀘스트가 없습니다.", fitRef)}
          </div>
          <div className="xc-qcol">
            <p className="xc-lbl">기간 도전</p>
            {col(once, pgO, swO, "도전 퀘스트가 없습니다.")}
          </div>
        </div>
      )}
    </div>
    {info && <EarnSheet R={R} onClose={() => setInfo(false)} />}
    </>
  );
}
// 코인 획득 방법 — 적립 규칙(rates)을 한 줄씩. 값이 0 인 줄은 뺀다
function EarnSheet({ R, onClose }) {
  const [out, leave] = useLeave(onClose);
  useEsc(true, leave);
  const rows = [
    R.voiceCoin > 0 && ["음성", `${R.voiceMin || 10}분당`, R.voiceCoin, R.voiceDayMax ? `일일 최대 ${fmt(R.voiceDayMax)}` : ""],
    R.chatCoin > 0 && ["채팅", `XP 획득 ${R.chatPer > 1 ? R.chatPer : 1}회당`, R.chatCoin, R.chatDayMax ? `일일 최대 ${fmt(R.chatDayMax)}` : ""],
    R.attend > 0 && ["출석", "1일 1회", R.attend, ""],
    ["퀘스트", "퀘스트별 보상", 0, ""],
  ].filter(Boolean);
  return (
    <div className={`xc-mb-dim${out ? " out" : ""}`} onClick={(e) => { if (e.target === e.currentTarget) leave(); }}>
      <div className="xc-mb" role="dialog" aria-modal="true" aria-label="코인 획득 방법">
        <div className="xc-mb-hd">
          <h3>코인 획득 방법</h3>
          <button type="button" onClick={leave} aria-label="닫기" className="xc-x"><CloseMark /></button>
        </div>
        <div>
          {rows.map(([k, rule, n, cap]) => (
            <div key={k} className="xc-earn-r">
              <i>{k}</i>
              <span>{rule}{n > 0 && <b><CoinIcon size={16} />{fmt(n)}</b>}</span>
              <small>{cap}</small>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── 코인 사기(잔액 옆 「+」) ───────────────────────────────
//    📌 12/20 운영자 "1개 4개가 아니라 100개 1000개 이런 식으로 나눠" — 묶음 카드(buyPacks)를 골라 산다. 결제는 ARCTIC 코인 상품과 같은 길
//    (/api/shop/purchase · lib/eventCoin buyCoinsArctic, qty = 묶음 ÷ buyUnit). 빙옥은 10,000 XP = 1개(올림)
//    📌 12/20 운영자 "PC는 가로 배열" · "비싼 걸 살수록 손해 보지 않게" — PC 는 넷 한 줄, 묶음마다 덤(buyBonus · 서버가 같은 값으로 넣어 줌)
const POINT_XP = 10000;
function BuyCoin({ d, narrow, pushToast, onChanged, onClose }) {
  const per = Math.max(1, Number(d.buyPrice) || 0), unit = Math.max(1, Number(d.buyUnit) || 1);
  const packs = (Array.isArray(d.buyPacks) && d.buyPacks.length ? d.buyPacks : [unit]).slice(0, 4);
  const bonusOf = (n) => Math.max(0, Number(d.buyBonus?.[n] ?? d.buyBonus?.[String(n)]) || 0);
  const anyBonus = packs.some((n) => bonusOf(n) > 0);
  const packImg = (n) => `/xmas-event/coin-pack-${Math.min(4, Math.max(0, packs.indexOf(n)) + 1 + Math.max(0, 4 - packs.length))}.png`; // 묶음 칸 · 완료 창이 같은 그림
  const [pick, setPick] = useState(packs[0]);
  const [pay, setPay] = useState("xp");
  const [me, setMe] = useState(null);
  const [busy, setBusy] = useState(false);
  // 📌 12/20 운영자 "구매 누르고 바로 구매되면 좀 그렇고" — 「구매」는 확인 단계만 연다(고른 묶음 + 남는 양), 결제는 확인의 「구매」에서
  const [ask, setAsk] = useState(false);
  const [done, setDone] = useState(null); // 구매 끝 — ARCTIC 결제 완료 창 모양(DoneSnap)
  const [out, leave] = useLeave(onClose);
  // 📌 12/20 운영자 "상점으로는 뭐고 산타주머니로는 또 뭐야.. 그냥 추가 구매하기 돌아가기" — 추가 구매하기 = 완료 창만 닫고 이 사기 창 그대로 · 돌아가기 = 사기 창까지 닫고 상점으로
  const doneClose = () => { setDone(null); leave(); };
  useEsc(true, () => { if (busy) return; if (done) doneClose(); else if (ask) setAsk(false); else leave(); });
  useEffect(() => {
    let alive = true;
    fetch("/api/xp/me", { cache: "no-store" }).then((r) => r.json()).then((j) => { if (alive && j?.success) setMe({ xp: Number(j.data?.xp) || 0, point: Number(j.data?.point) || 0 }); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const cost = (n) => (pay === "xp" ? per * n : Math.ceil((per * n) / POINT_XP));
  const unitName = pay === "xp" ? "XP" : "빙옥";
  const costText = (n) => (pay === "xp" ? `${fmt(cost(n))} XP` : `빙옥 ${fmt(cost(n))}`);
  const have = me ? (pay === "xp" ? me.xp : me.point) : null;
  const short = (n) => have != null && have < cost(n);
  const buy = async () => {
    if (busy || !me || short(pick)) return;
    setBusy(true);
    try {
      const orderId = (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`).slice(0, 64);
      const body = { itemId: d.buyId, qty: Math.round(pick / unit), pointUse: pay === "point" ? cost(pick) : 0, expectedPrice: per * pick, orderId };
      const r = await fetch("/api/shop/purchase", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => null);
      if (!j?.success) {
        sfxNo();
        pushToast?.(j?.message || "구매하지 못했습니다.");
        setAsk(false);
        return;
      }
      // 📌 12/20 운영자 "구매 후 위에 알람바가 뜨는 게 아니라 … 체크 표시 팝업" → "arctic 화면이랑 다르지 않아? 걍 비슷하게 가져오면 되잖아"
      //    위 토스트 대신 ARCTIC 결제 완료 창(app/arctic/checkout/BuyFx DoneModal) 그대로 — 체크 · 「결제 완료」 · 산 것 한 줄 · 남은 XP(빙옥)가 굴러 내려감 · 단추 둘(추가 구매하기 · 돌아가기)
      const qty = Number(j.data?.coin?.qty) || pick + bonusOf(pick), paid = cost(pick);
      const coinItem = { name: `${d.coinName} ${fmt(qty)}개`, imageUrl: "/xmas-event/coin-product.png", color: "#e7b23c", type: "item", eventCoin: { key: d.key, coinName: d.coinName } };
      sfxPaid();
      setAsk(false);
      setDone({
        // 📌 12/20 운영자 "이 부분 바꿔 이미지" — 줄 그림은 상품 사진(눈 밤 바탕 코인) 대신 산 묶음 그림(사기 창 칸과 같은 것), 남색 칸 위
        rows: [{ id: "coin", item: coinItem, name: coinItem.name, price: `${fmt(paid)} ${pay === "xp" ? "XP" : "빙옥"}`,
          thumb: <span style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", background: "#1b2944" }}><img src={packImg(pick)} alt="" width="40" height="30" style={{ imageRendering: "pixelated" }} /></span> }],
        xp: pay === "xp" && me ? { from: me.xp, to: Math.max(0, me.xp - paid) } : null,
        point: pay === "point" && me ? { from: me.point, to: Math.max(0, me.point - paid) } : null,
        lv: null,
      });
      if (me) setMe(pay === "xp" ? { ...me, xp: Math.max(0, me.xp - paid) } : { ...me, point: Math.max(0, me.point - paid) }); // 추가 구매 때 보유 · 모자람 계산이 맞게
      await loadCoinState();
      onChanged?.();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`xc-mb-dim${out ? " out" : ""}`} onClick={(e) => { if (e.target === e.currentTarget && !busy) leave(); }}>
      <div className={`xc-mb xc-bc${ask ? " ask" : ""}`} role="dialog" aria-modal="true" aria-label={`${d.coinName} 사기`}>
        <div className="xc-mb-hd">
          <h3>{d.coinName}</h3>
          <button type="button" onClick={leave} aria-label="닫기" className="xc-x" disabled={busy}><CloseMark /></button>
        </div>
        {/* 📌 12/20 운영자 "xp 빙옥 고르는 ui 버튼 좀 바꿔라" — 작은 노란 알약 토글 + 오른쪽 「보유」 글 → 묶음 카드와 같은 결의 넓은 단추 둘
            (재화 도트 32 · 이름 · 그 재화 보유량). 고른 쪽은 노란 테, 구매 확인 중에는 고른 쪽 숫자가 「구매 후」로 바뀐다 */}
        <div className="xc-mb-top">
          <div className="xc-mb-pay" role="radiogroup" aria-label="낼 것">
            {[["xp", "XP"], ["point", "빙옥"]].map(([v, l]) => {
              const on = pay === v;
              const own = me ? (v === "xp" ? me.xp : me.point) : null;
              const after = on && ask && own != null ? Math.max(0, own - cost(pick)) : null;
              return (
                <button key={v} type="button" role="radio" aria-checked={on} className={on ? "on" : ""} onClick={() => { if (on) return; sfxTick(); setPay(v); }} disabled={busy || ask}>
                  <GoodsIcon v={{ kind: v }} size={32} />
                  <span className="xc-pay-t">
                    <b>{l}</b>
                    <em aria-live={on ? "polite" : undefined}>{after != null ? "구매 후" : "보유"} <strong key={after != null ? "after" : "have"}>{own == null ? "-" : fmt(after ?? own)}</strong></em>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="xc-packs" role="radiogroup" aria-label="묶음">
          {packs.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={pick === n} className={`xc-pack${pick === n ? " on" : ""}${short(n) ? " short" : ""}`} onClick={() => { sfxTick(); setPick(n); }} disabled={busy || ask}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {/* 📌 12/20 운영자 "뭐 더 주는 느낌 처럼 보여야지 걍 성의없게 아래에 +1250" — 모서리 빨간 리본(+N%) · 받는 총량을 크게 · 그 아래 「기본 + 보너스」(보너스만 금색) */}
              {bonusOf(n) > 0 && <span className="xc-rib"><b>+{Math.round((bonusOf(n) / n) * 100)}%</b></span>}
              <img src={packImg(n)} alt="" width="96" height="72" />
              <b>{fmt(n + bonusOf(n))}개</b>
              {anyBonus && <em className={bonusOf(n) > 0 ? "" : "no"}>{fmt(n)} + <strong>보너스 {fmt(bonusOf(n))}</strong></em>}
              <span>{costText(n)}</span>
            </button>
          ))}
        </div>
        {/* 📌 12/20 운영자 "느닷없이 아래에서 튀어나오고 애니메이션도 없고 부자연스럽고" — 확인 단계는 그대로(예전 "구매 누르고 바로 구매되면 좀 그렇고"),
               「받는 코인」 줄은 반려("받는 코인 어쩌라고" — 카드에 있는 숫자 되풀이), 구매 후 남는 양은 위 「보유」 자리 숫자가 바뀌어 보여 준다 · 단추 줄은 「구매」 하나 → 「취소 · 구매」 둘로 미끄러지며 갈라진다(창 높이 그대로) */}
        <div className={`xc-mb-btns${ask ? " ask" : ""}`}>
          <button type="button" className="xc-btn ghost" tabIndex={ask ? 0 : -1} aria-hidden={!ask} onClick={() => { sfxTick(); setAsk(false); }} disabled={busy || !ask}>취소</button>
          <button type="button" className="xc-btn" onClick={() => { if (ask) buy(); else { sfxTick(); setAsk(true); } }} disabled={busy || !me || short(pick)}>
            <span key={ask ? "y" : "n"}>{short(pick) ? `${unitName} 부족` : ask ? `${costText(pick)} 결제` : "구매"}</span>
          </button>
        </div>
        {/* 결제 완료 — ARCTIC 과 같은 창(PC 가운데 · 폰 아래 시트). 이벤트 창(고정 층) 위로 올리려고 body 에 붙인다 */}
        {done && typeof document !== "undefined" && createPortal(
          <div style={{ position: "relative", zIndex: 400 }}>
            <BuyFxStyle />
            <DoneModal snap={done} onShop={() => setDone(null)} onInventory={doneClose} shopLabel="추가 구매하기" nextLabel="돌아가기" />
          </div>,
          document.body,
        )}
      </div>
    </div>
  );
}

// ── 상품 상세(12/20 운영자 "카드 상품 · 아이콘 팩 미리보기 · 아이템 효력도 볼 수 있게") ─────────────
//    꾸미기 = 내 카드에 입힌 모습(ARCTIC 미리보기와 같은 카드 · 세트는 구성을 함께) · 아이콘 팩 = 카드 단추 넷 · 그 밖 = 큰 아이콘. 아래는 효과 문구(rewardViewsLoader effectLines)
//    산타 주머니 상품도 같은 창(onBuy 없음 = 보기만)
let meSnap = null;
function useMeOnce(on) {
  const [me, setMe] = useState(meSnap);
  useEffect(() => {
    if (!on || meSnap) return;
    let alive = true;
    fetch("/api/xp/me", { cache: "no-store" }).then((r) => r.json()).then((j) => { if (j?.success) { meSnap = j.data; if (alive) setMe(j.data); } }).catch(() => {});
    return () => { alive = false; };
  }, [on]);
  return me;
}
const packOf = (v) => (/^\/card-icons\/([a-z0-9]+)\//i.exec(v?.imageUrl || "") || [])[1] || "";
const cosOfView = (v) => {
  const c = {};
  for (const p of v?.kind === "bundle" ? v.parts || [] : [v]) {
    const x = p?.cosmetic;
    if (!x) continue;
    for (const k of ["skin", "scene", "bar", "frame"]) if (x[k] && !c[k]) c[k] = x[k];
  }
  return c.skin || c.scene || c.bar || c.frame ? c : null;
};
// 📌 12/20 운영자 "교환 버튼 눌렀을 때 상세화면 뜨고 교환 할지 말지 창도 같이 뜨면 되는 거 아니야?" — 상세 + 교환 확인을 한 창으로.
//    칸을 누르면 상세(아래 값 + 「교환」), 「교환」을 누르면(칸의 교환 단추로 열어도) 같은 창 아래가 확인(보유 → 교환 후 · 취소 / 교환)으로 바뀐다.
//    교환하면 그림이 튀어 오르며 등급 색 도트가 터지고 남은 코인이 굴러 내려간 뒤 「확인」. 산타 주머니 상품도 같은 창(교환 없음 = 보기만)
function ShopDetail({ s, d, narrow, st, askFirst = false, onClose, chance, pushToast, onChanged }) {
  const v = s.view || {};
  const [out, leave] = useLeave(onClose);
  const { data: session } = useSession();
  const me = useMeOnce(!!session?.user && !d.guest);
  const who = whoOf(session?.user, me);
  const cos = cosOfView(v);
  const pack = v.kind === "item" ? packOf(v) : "";
  const parts = v.kind === "bundle" ? v.parts || [] : [v];
  const rar = v.rarity ? rarityOf(v.rarity) : null;
  const tag = tagOf(v);
  const canEx = !!st && st.can;
  const [phase, setPhase] = useState(askFirst && canEx ? "ask" : "view"); // view · ask · busy · done
  const start = useRef(Number(d.balance) || 0);
  const after = Math.max(0, start.current - (s.price || 0));
  const shown = useCountTo(phase === "done" ? after : start.current);
  useEsc(true, () => { if (phase !== "busy") leave(); });
  const go = async () => {
    if (phase !== "ask") return;
    setPhase("busy");
    const j = await post("shop", { sid: s.sid });
    if (!j?.ok) {
      sfxNo();
      pushToast?.(j?.error || "교환하지 못했습니다.");
      setPhase("ask");
      return;
    }
    sfxGet();
    setCoinState(j.state);
    onChanged?.();
    setPhase("done");
  };
  const lines = parts.some((p) => linesOfView(p).length || p.desc);
  return (
    <div className={`xc-mb-dim${out ? " out" : ""}`} onClick={(e) => { if (e.target === e.currentTarget && phase !== "busy") leave(); }}>
      <div className={`xc-mb xc-dt${phase === "done" ? " got" : ""}`} role="dialog" aria-modal="true" aria-label={shopNameOf(v)} style={{ "--rc": rar?.c || "#4a5a7c" }}>
        <div className="xc-mb-hd">
          <h3>{shopNameOf(v)}</h3>
          <button type="button" onClick={leave} aria-label="닫기" className="xc-x" disabled={phase === "busy"}><CloseMark /></button>
        </div>
        <p className="xc-dt-sub">
          {rar && <b style={{ color: rar.c }}>{rar.l}</b>}
          <span>{v.kind === "bundle" ? `세트 ${parts.length}종` : v.categoryLabel || ""}</span>
          {tag && <span>{tag}</span>}
          {chance != null && <span>확률 {chance.toFixed(2)}%</span>}
        </p>
        <div className={`xc-dt-stage${cos ? " card" : ""}`}>
          <div className="xc-dt-pop">
            {cos ? (
              <FitBox pad={0.94} max={1}>
                <ProfileCardPreview who={who} skin={cos.skin || ""} scene={cos.scene || ""} bar={cos.bar} frame={cos.frame || ""} />
              </FitBox>
            ) : pack ? (
              <div className="xc-dt-icons">
                {CARD_ICON_KINDS.map((k) => (
                  <span key={k.v}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={cardIconArtOf(pack, k.v)} alt="" width="48" height="48" />
                    <i>{k.l}</i>
                  </span>
                ))}
              </div>
            ) : (
              <GoodsIcon v={v} size={narrow ? 72 : 96} />
            )}
          </div>
          {phase === "done" && (
            <span className="xc-ex-fx" aria-hidden>
              {Array.from({ length: 12 }, (_, i) => <i key={i} style={{ "--a": `${i * 30}deg` }} />)}
            </span>
          )}
        </div>
        {lines && (phase === "view" || phase === "ask") && (
          <div className="xc-dt-fx">
            {parts.map((p, i) => {
              const ls = linesOfView(p);
              return (
                <div key={i} className="xc-dt-row">
                  {v.kind === "bundle" && <span className="xc-dt-ic"><GoodsIcon v={p} size={32} /></span>}
                  <div>
                    {v.kind === "bundle" && <b>{nameOf(p)}<small>{p.categoryLabel}</small></b>}
                    {ls.length ? ls.map((l, j) => <p key={j}>{l}</p>) : p.desc ? <p>{p.desc}</p> : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {st && phase === "view" && (
          <div className="xc-dt-ft">
            <span className="xc-price"><CoinIcon size={18} />{fmt(s.price)}{s.basePrice > s.price && !s.ownedAll && <s>{fmt(s.basePrice)}</s>}</span>
            <button type="button" className="xc-btn" disabled={!canEx} onClick={() => { sfxTick(); setPhase("ask"); }}>{st.label}</button>
          </div>
        )}
        {st && phase !== "view" && (
          <>
            <div className="xc-ex-led">
              {phase === "done" ? (
                <p className="to"><span>교환 완료</span><em><CoinIcon size={16} />{fmt(shown)}</em></p>
              ) : (
                <>
                  <p><span>보유</span><em><CoinIcon size={16} />{fmt(start.current)}</em></p>
                  <p className="cost"><span>교환</span><em>−{fmt(s.price)}</em></p>
                  <p className="to"><span>교환 후</span><em><CoinIcon size={16} />{fmt(after)}</em></p>
                </>
              )}
            </div>
            <div className="xc-ex-go">
              {phase === "done" ? (
                <button type="button" className="xc-btn one" onClick={leave}>확인</button>
              ) : (
                <>
                  <button type="button" className="xc-btn ghost" onClick={() => { sfxTick(); if (askFirst) leave(); else setPhase("view"); }} disabled={phase === "busy"}>취소</button>
                  <button type="button" className="xc-btn" onClick={go} disabled={phase === "busy"}>교환</button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── 상점 ─────────────────────────────────────────
//    📌 12/20 밤 운영자 "모바일 UI 장난하냐" · "디자인 장난이지?" · "카테고리도 만들고 해 상점은 좀" — 줄 목록(같은 빨간 값 단추 열 줄) 걷고
//    카테고리 둘(꾸미기 · 아이템) + 그림이 큰 칸. 칸 그림 = 실제 모습: 카드 배경은 그 장면, 세트는 내 카드에 입힌 모습, 아이콘 팩은 단추 넷, 아이템은 24칸 그림.
//    칸 하나가 상자 하나(안에 상자 없음) — 위 그림 자리(등급 색을 옅게 깐 판 + 아래 등급 색 줄) · 아래 이름 · 효과 · 값.
//    칸을 누르면 상세 + 교환 확인 한 창(바꿀 수 있으면 확인 단계로 바로).
//    자리: 60칸 격자 — PC · 폴드는 꾸미기 ⅓씩(3 × 2 — 카드 배경 장면이 1배 360 폭에 맞는다) · 아이템 ⅕, 폰은 배경 한 줄 · 세트 ½ · 팩 · 아이템 ⅓.
//    줄 높이는 최소값으로 쪽을 나누고(창 안 스크롤 없음), 남는 높이는 줄마다 나눠 늘린다(너무 커지지 않게 위쪽 한도)
const SHOP_CATS = [{ v: "deco", l: "꾸미기" }, { v: "item", l: "아이템" }];
const tileKindOf = (v) => {
  if (v?.kind === "bundle") return "card";
  const c = v?.cosmetic;
  if (c?.scene) return "hero";
  if (c && (c.skin || c.frame || c.bar)) return "card";
  if (packOf(v)) return "pack";
  return "item";
};
const catOfView = (v) => (tileKindOf(v) === "item" ? "item" : "deco");
const SPAN = { pc: { hero: 20, card: 20, pack: 20, item: 12 }, fd: { hero: 20, card: 20, pack: 20, item: 12 }, ph: { hero: 60, card: 30, pack: 20, item: 20 } };
// 줄 최소 높이(px) · 늘어나는 비율 — 폰 아이템은 이름 · 효과가 두 줄까지 간다
const ROWH = {
  pc: { hero: 240, card: 240, pack: 222, item: 214 },
  fd: { hero: 178, card: 178, pack: 178, item: 172 },
  ph: { hero: 190, card: 196, pack: 172, item: 186 },
};
const ROW_GAP = { pc: 14, fd: 10, ph: 10 };
const mixHex = (a, b, t) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(String(h).slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  if (A.some(isNaN) || B.some(isNaN)) return b;
  return `#${A.map((x, i) => Math.round(x * t + B[i] * (1 - t)).toString(16).padStart(2, "0")).join("")}`;
};
// 칸 아래 효과 줄 — 효과마다 한 줄(셋 넘으면 「첫 효과 외 N」 · 전부는 상세에)
//    📌 12/20 "열 똑바로 안 할래?" — 「채팅 XP +30, 음성 XP」 / 「+60」 처럼 쉼표로 이어 붙여 효과 중간에서 꺾였다
const tileSubOf = (v) => {
  if (v?.kind === "bundle") return []; // 세트는 이름에 「세트」(12/20 운영자 "황금 종소리 세트 … 뭐 자꾸 난잡하게")
  const ls = linesOfView(v);
  if (ls.length > 2) return [`${ls[0]} 외 ${ls.length - 1}`];
  return ls.length ? ls : v?.categoryLabel ? [v.categoryLabel] : [];
};
function useBoxH() {
  const [el, setEl] = useState(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    if (!el) return;
    const fit = () => setH(el.clientHeight);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, h];
}
// 칸 그림 — 종류마다 실제 모습
const TileArt = ({ v, kind, mode, who }) => {
  if (kind === "hero") {
    const m = sceneMetaOf(v.cosmetic?.scene);
    if (!m) return <GoodsIcon v={v} size={mode === "ph" ? 72 : 96} />;
    // 1배(360 폭) 그대로 — 칸 폭이 그림 폭 안팎이라 늘리지 않는다(도트가 고르게). 움직이는 겹(눈 · 반짝임)을 위에
    const layers = m.anim ? [m.anim.live, m.anim.base] : [m.src];
    return <span className="xc-t-scene" style={{ backgroundImage: layers.map((u) => `url(${u})`).join(", "), "--sw": `${m.w}px`, backgroundColor: m.foot || m.bg }} />;
  }
  if (kind === "card") {
    const cos = cosOfView(v);
    if (!cos) return <GoodsIcon v={v} size={72} />;
    return (
      <FitBox pad={0.86} max={1}>
        <ProfileCardPreview who={who} skin={cos.skin || ""} scene={cos.scene || ""} bar={cos.bar} frame={cos.frame || ""} />
      </FitBox>
    );
  }
  if (kind === "pack") return <GoodsIcon v={v} size={96} />;
  return <GoodsIcon v={v} size={mode === "pc" ? 96 : 72} />;
};
function ShopView({ d, mode, narrow, pushToast, onChanged }) {
  const [look, setLook] = useState(null); // { s, ask } — 상세 창(ask = 확인 단계로 열기)
  const [cat, setCat] = useState("deco");
  const { data: session } = useSession();
  const me = useMeOnce(!!session?.user && !d.guest);
  const who = whoOf(session?.user, me);
  const all = d.shop || [];
  const has = (c) => all.some((s) => catOfView(s.view) === c);
  const curCat = has(cat) ? cat : SHOP_CATS.find((c) => has(c.v))?.v || "deco";
  const list = all.filter((s) => catOfView(s.view) === curCat);
  const [fillRef, availH] = useBoxH();
  const gap = ROW_GAP[mode];
  // 줄 만들기(60칸 채우면 다음 줄) → 쪽 나누기(최소 높이 합이 자리를 넘으면 다음 쪽)
  const rows = [];
  for (const s of list) {
    const kind = tileKindOf(s.view), span = SPAN[mode][kind];
    let r = rows[rows.length - 1];
    if (!r || r.span + span > 60) { r = { tiles: [], span: 0, h: 0 }; rows.push(r); }
    r.tiles.push({ s, kind, span });
    r.span += span;
    r.h = Math.max(r.h, ROWH[mode][kind]);
  }
  const pages = [];
  let acc = 0;
  for (const r of rows) {
    const cur = pages[pages.length - 1];
    if (!cur || (availH > 0 && acc + gap + r.h > availH)) { pages.push([r]); acc = r.h; }
    else { cur.push(r); acc += gap + r.h; }
  }
  const pg = usePager(pages.length, 1);
  const sw = useSwipe(pg);
  const open = d.phase === "earn" || d.phase === "spend" || d.preview;
  const stateOf = (s) => {
    const soldOut = s.left === 0;
    const capped = s.perUser > 0 && s.bought >= s.perUser;
    const short = !d.guest && (d.balance || 0) < s.price;
    const own = !!s.ownedAll;
    const can = !(d.guest || !open || soldOut || capped || short || own);
    // 📌 12/20 운영자 "완료가 아니라 보유로 바꿔" — 한도까지 바꾼 것도 「보유」
    return { soldOut, capped, short, own, can, label: own || capped ? "보유" : soldOut ? "품절" : short ? `${d.coinName} 부족` : "교환" };
  };
  const openLook = (s, ask) => { sfxTick(); setLook({ s, ask }); };
  const pickCat = (c) => { if (c === curCat) return; sfxTick(); setCat(c); pg.go(0); };
  const page = pages[Math.min(pg.p, pages.length - 1)] || [];
  return (
    <>
      <div className="xc-body">
        {!all.length ? (
          <p className="xc-note">준비 중입니다.</p>
        ) : (
          <>
            <div className="xc-cats" role="tablist" aria-label="분류">
              {SHOP_CATS.map((c) => (
                <button key={c.v} type="button" role="tab" aria-selected={curCat === c.v} className={curCat === c.v ? "on" : ""} disabled={!has(c.v)} onClick={() => pickCat(c.v)}>{c.l}</button>
              ))}
            </div>
            <div ref={fillRef} className="xc-fill" {...(mode !== "pc" ? sw.on : {})}>
              {availH > 0 && (
                <Page pg={pg} sw={sw} className="xc-tiles" style={{ gap }}>
                  {page.map((r, ri) => (
                    <div key={`${curCat}-${pg.p}-${ri}`} className="xc-trow" style={{ flex: `1 1 ${r.h}px`, maxHeight: Math.round(r.h * 1.3), gap, /* 📌 12/20 "모바일 장난하냐" — 한 줄뿐인 쪽(폰 2쪽 아이콘 셋)이 창 높이만큼 늘어나 카드가 세로로 길쭉했다, 줄 하나여도 1.3배까지만 */ gridTemplateColumns: [...r.tiles.map((t) => `minmax(0, ${t.span}fr)`), ...(r.span < 60 ? [`minmax(0, ${60 - r.span}fr)`] : [])].join(" ") }}>
                      {r.tiles.map(({ s, kind }) => {
                        const v = s.view || {};
                        const rar = v.rarity ? rarityOf(v.rarity) : null;
                        const st = stateOf(s);
                        const tag = kind === "item" ? tagOf(v) : "";
                        const sub = tileSubOf(v);
                        const lim = s.perUser > 1 && !d.guest ? `${fmt(s.bought)}/${fmt(s.perUser)}` : "";
                        const end = st.own || st.soldOut || st.capped;
                        return (
                          <div key={s.sid} className={`xc-t k-${kind}${end ? " end" : ""}`} style={{ "--rc": rar?.c || "#4a5a7c", "--rt": mixHex(rar?.c || "#4a5a7c", "#16223a", 0.16) }}>
                            <button type="button" className="xc-look" aria-label={`${shopNameOf(v)} ${st.label}`} onClick={() => openLook(s, st.can)} />
                            <span className="xc-t-art">
                              <TileArt v={v} kind={kind} mode={mode} who={who} />
                              {tag && tag !== "영구" && <i className="xc-t-tag">{tag}</i>}
                            </span>
                            <span className="xc-t-tx">
                              <b>{shopNameOf(v)}</b>
                              {sub.length > 0 && <small>{sub.map((t, i) => <span key={i}>{t}</span>)}</small>}
                              <span className="xc-t-ft">
                                {end ? <em className="st">{st.label}</em> : <em><CoinIcon size={mode === "pc" ? 16 : 14} />{fmt(s.price)}{s.basePrice > s.price && <s>{fmt(s.basePrice)}</s>}</em>}
                                {lim && !end && <u>{lim}</u>}
                              </span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </Page>
              )}
            </div>
            <Pager pg={pg} dots={mode !== "pc"} />
          </>
        )}
      </div>
      {look && (
        <ShopDetail
          key={look.s.sid}
          s={look.s}
          d={d}
          narrow={narrow}
          st={stateOf(look.s)}
          askFirst={look.ask}
          pushToast={pushToast}
          onChanged={onChanged}
          onClose={() => setLook(null)}
        />
      )}
    </>
  );
}

// ── 산타 주머니 ───────────────────────────────────────
//    📌 12/20 운영자 "뽑기창도 만든 거로 적용" — 무대는 캔버스(./xmasPouchFx.js — 시안 pouch-big · pouch-anim 그대로).
//    결과 카드는 무대 안 DOM(상자가 열린 자리에서 나타남) · 연출 중 무대를 누르면 끝으로 건너뜀
//    📌 폰 = 무대가 화면을 채우고 뽑기 단추는 아래 엄지 자리, 상품 · 확률은 무대 위 「확률」 → 시트. PC · 폴드는 오른쪽 목록
const RANK = Object.fromEntries(RARITIES.map((r, i) => [r.v, i]));
// 📌 12/20 운영자 "뽑기 효과음이 다 단조롭냐" — 삑 한 음씩이던 것을 사건마다 다른 소리로(./xmasPouchSfx.js)
function PrizeRows({ prizes, mode, onLook }) {
  const [fitRef, per] = useFit(mode === "fd" ? 50 : 58, 0, 12);
  const pg = usePager(prizes.length, per);
  const sw = useSwipe(pg);
  const dots = mode !== "pc";
  return (
    <>
      <div ref={fitRef} className="xc-fill" {...(dots ? sw.on : {})}>
        <Page pg={pg} sw={sw}>
          {prizes.slice(pg.from, pg.to).map((x) => {
            const rr = rarityOf(x.rarity || "common");
            return (
              <div key={x.pid} className="xc-p">
                <button type="button" className="xc-look" aria-label={`${x.name || nameOf(x.view)} 자세히`} onClick={() => onLook(x)} />
                <span className="xc-pi" style={{ borderColor: rr.c }}><GoodsIcon v={x.view} size={mode === "fd" ? 24 : 28} /></span>
                <span className="xc-p-tx">
                  <b>{x.name || nameOf(x.view)}</b>
                  <Sub v={x.view} />
                </span>
                <em>
                  {x.chance.toFixed(2)}%
                  {x.left != null && <small>남은 수량 {fmt(x.left)}</small>}
                </em>
              </div>
            );
          })}
          {!prizes.length && <div className="xc-empty">준비 중입니다.</div>}
        </Page>
      </div>
      <Pager pg={pg} dots={dots} />
    </>
  );
}
function PrizeSheet({ prizes, mode, onClose, onLook }) {
  const [out, leave] = useLeave(onClose);
  useEsc(true, leave);
  return (
    <div className={`xc-mb-dim${out ? " out" : ""}`} onClick={(e) => { if (e.target === e.currentTarget) leave(); }}>
      <div className="xc-mb xc-psh" role="dialog" aria-modal="true" aria-label="상품">
        <div className="xc-mb-hd">
          <h3>상품</h3>
          <button type="button" onClick={leave} aria-label="닫기" className="xc-x"><CloseMark /></button>
        </div>
        <PrizeRows prizes={prizes} mode={mode} onLook={onLook} />
      </div>
    </div>
  );
}
function PouchView({ d, mode, narrow, pushToast, onChanged, onBusy }) {
  const p = d.pouch || { prizes: [], price: 5, enabled: false };
  const [stage, setStage] = useState("idle"); // idle · run(연출) · show(결과)
  const [res, setRes] = useState(null);
  const [gy, setGy] = useState(0); // 눈 바닥 윗면(px) — 뽑기 단추 자리(PC · 폴드)
  const [sheet, setSheet] = useState(false);
  const [look, setLook] = useState(null);
  const wrap = useRef(null), baseRef = useRef(null), fxRef = useRef(null), resRef = useRef(null);
  const fxApi = useRef(null), pending = useRef(null);
  const can = (d.phase === "earn" || d.phase === "spend" || d.preview) && p.enabled && p.prizes.length > 0 && !d.guest;
  const narrowRef = useRef(narrow);
  narrowRef.current = narrow;
  useEffect(() => {
    const el = wrap.current;
    if (!el || !baseRef.current || !fxRef.current) return;
    const api = createPouchStage(baseRef.current, fxRef.current, {
      onCards: (st) => { const cards = resRef.current?.querySelectorAll(".xc-rc") || []; st.forEach((v, i) => { if (cards[i] && cards[i].dataset.st !== v) cards[i].dataset.st = v; }); },
      onDone: () => {
        const j = pending.current;
        pending.current = null;
        setStage("show");
        if (j) {
          setCoinState(j.state);
          onChanged?.();
          if (j.refund > 0) pushToast?.(`상품이 모자라 ${d.coinName} ${fmt(j.refund)}개를 돌려드렸습니다.`);
        }
      },
    });
    fxApi.current = api;
    const fit = () => { const r = api.layout(el.clientWidth, el.clientHeight, narrowRef.current); if (r) setGy(r.floorPx); };
    fit();
    api.start();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => { ro.disconnect(); api.destroy(); fxApi.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const draw = async (n) => {
    const api = fxApi.current;
    if (stage !== "idle" || !can || !api) return;
    if ((d.balance || 0) < p.price * n) {
      sfxNo();
      pushToast?.(`${d.coinName}${josa(d.coinName, "이", "가")} 부족합니다.`);
      return;
    }
    onBusy?.(true);
    setStage("run");
    let li = 0;
    api.play({ n, onLand: () => playPouchSfx("land", { i: li++ }), onShake: () => playPouchSfx("shake") });
    const j = await post("pouch", { count: n });
    if (!j?.ok) {
      sfxNo();
      pushToast?.(j?.error || "뽑지 못했습니다.");
      api.reset();
      setStage("idle");
      onBusy?.(false);
      return;
    }
    pending.current = j;
    setRes(j.results);
    // 결과 카드가 그려진 뒤 자리를 잰다(카드는 숨긴 채 — 상자가 열리며 하나씩 보인다)
    requestAnimationFrame(() => {
      const box = wrap.current?.getBoundingClientRect();
      const getCards = () => [...(resRef.current?.querySelectorAll(".xc-rc") || [])].map((c) => { const r = c.getBoundingClientRect(); return [r.left - box.left + r.width / 2, r.top - box.top + r.height / 2]; });
      const ranks = j.results.map((r) => RANK[r.rarity || "common"] ?? 0), top = Math.max(...ranks);
      let pi = 0;
      api.resolve(ranks, getCards, { onStep: (k) => playPouchSfx("step", { k, top }), onBurst: () => playPouchSfx("burst", { top }), onPop: (rank) => playPouchSfx("pop", { rank, i: pi++ }), onTop: (rank) => playPouchSfx("top", { rank }) });
    });
  };
  const reset = () => {
    fxApi.current?.reset();
    setRes(null);
    setStage("idle");
    onBusy?.(false);
  };
  const onLook = (x) => { sfxTick(); setLook(x); };
  const drawBtn = (n) => (
    <button key={n} type="button" className={`xc-btn xc-pull${n === 10 ? " ten" : ""}`} aria-label={`${n}번 뽑기 ${d.coinName} ${fmt(p.price * n)}`} disabled={!can || stage !== "idle"} onClick={() => draw(n)}>
      <b>×{n}</b><span><CoinIcon size={16} />{fmt(p.price * n)}</span>
    </button>
  );
  return (
    <div className="xc-body">
      <div className="xc-pouch">
        <div ref={wrap} className="xc-stage" onClick={() => { if (stage === "run" && res) fxApi.current?.skip(); }}>
          <canvas ref={baseRef} className="xc-cv" aria-hidden />
          {res && (
            <div ref={resRef} className={`xc-res${stage === "show" ? " done" : ""}`}>
              <div className={`xc-rg ${res.length > 1 ? "ten" : "one"}`}>
                {res.map((r, i) => {
                  const rr = rarityOf(r.rarity || "common");
                  const v = p.prizes.find((x) => x.pid === r.pid)?.view || { kind: r.kind, name: r.name };
                  return (
                    <div key={i} className="xc-rc" style={{ borderColor: rr.c }}>
                      <GoodsIcon v={v} size={res.length > 1 ? (narrow ? 28 : mode === "fd" ? 34 : 44) : narrow ? 56 : 72} />
                      <b>{r.name || nameOf(v)}</b>
                      <i>{tagOf(v) && tagOf(v) !== "영구" ? `${rr.l}  ${tagOf(v)}` : rr.l}</i>
                    </div>
                  );
                })}
              </div>
              <button type="button" className="xc-btn" onClick={reset} disabled={stage !== "show"}>확인</button>
            </div>
          )}
          <canvas ref={fxRef} className="xc-cv fx" aria-hidden />
          {!res && !narrow && <div className="xc-draw" style={{ top: gy }}>{[1, 10].map((n) => drawBtn(n))}</div>}
          {narrow && stage === "idle" && <button type="button" className="xc-odds" onClick={(e) => { e.stopPropagation(); sfxTick(); setSheet(true); }}>확률</button>}
        </div>
        {narrow ? (
          <div className="xc-drawbar">{[1, 10].map((n) => drawBtn(n))}</div>
        ) : (
          <div className="xc-plist">
            <p className="xc-lbl">상품</p>
            <PrizeRows prizes={p.prizes} mode={mode} onLook={onLook} />
          </div>
        )}
      </div>
      {sheet && <PrizeSheet prizes={p.prizes} mode={mode} onClose={() => setSheet(false)} onLook={onLook} />}
      {look && <ShopDetail s={{ view: look.view }} d={d} narrow={narrow} chance={look.chance} onClose={() => setLook(null)} />}
    </div>
  );
}
