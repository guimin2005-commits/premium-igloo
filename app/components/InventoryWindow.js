"use client";

// 📌 2026-12-21 인벤토리 새 창 — 강화 창과 같은 남색 판(운영자 시안 9 + 11 「왼쪽」 → 13). 여기는 모양만: 틀 · 탭 · 칸 · 상세 글 · 단추 · 쪽 넘기기.
//    담는 것 · 저장은 Inventory.js(BagOverlay) 그대로.
//    · PC 1100 × 800 판을 창 크기에 맞춰 통째로 줄인다(낮은 화면은 판 키를 680 까지 줄인 뒤 배율) · 폰은 아래에서 올라오는 판(390 기준 배율). 창 안 세로 스크롤 없음
//    · 목록은 한 쪽씩 옆으로 — 폰은 손가락으로 밀기, PC 는 휠 · 화살표 · 점
//    · 이름 위에는 희귀도 낱말만(운영자 "전설 카드 배경 영구 이렇게 된 거 짜쳐"), 기간은 설명 아래 아이콘 한 줄 — 시계(기간제) · 무한대(영구) · 번개(부스팅)
//    · 큰 그림 · 꾸미기 카드는 위아래로 천천히 떠다닌다(강화 창과 같은 박자 3.6초 · PC 10 · 폰 6 — 운영자 "인벤토리도 위 아래 움직이는 모션")
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { rarityOf } from "@/lib/rarity";
import { effectTileOfLine } from "@/lib/itemEffects";
import { isFoldNow, isWideFoldNow } from "@/lib/foldMedia";
import { usePresence, useFocusTrap } from "./usePresence";
import { HubTabs, HUB_H, useHubSlide } from "./HubNav";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ── 등급 색 — 남색에서 등급 색으로 가는 계단을 미리 골라 둔다(금색을 남색에 바로 섞으면 흙색) ──
const RAMP = {
  relic: ["#12303f", "#154651", "#1a5f66", "#228388"],
  mythic: ["#1f1b3d", "#381c49", "#561f55", "#742562"],
  legendary: ["#1f203b", "#33263f", "#523342", "#7a4b36"],
  epic: ["#1c1f4a", "#281f60", "#382979", "#4a3394"],
  rare: ["#142a4c", "#17375f", "#1a4a78", "#1f5e93"],
  uncommon: ["#132d40", "#164046", "#1b5249", "#226a50"],
  common: ["#1a2439", "#222e47", "#2b3957", "#384a6d"],
};
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mid = (a, b, t) => `rgb(${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t)).join(",")})`;
// 희귀도가 없는 칸(등급 · 레벨 보상)은 제 색과 가까운 계단으로
function rampByColor(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || "")) return RAMP.common;
  const [r, g, b] = rgb(hex).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 0.12) return RAMP.common;
  const h = 60 * (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return h < 14 || h >= 300 ? RAMP.mythic : h < 65 ? RAMP.legendary : h < 160 ? RAMP.uncommon : h < 192 ? RAMP.relic : h < 238 ? RAMP.rare : RAMP.epic;
}
// 칸 · 이름 위 글자가 쓰는 색 한 벌 — { l: 낱말, c: 색, ramp }
export function toneOf(it, accent) {
  if (it?.rarity != null) { const r = rarityOf(it.rarity); return { l: r.l, c: r.c, ramp: RAMP[r.v] || RAMP.common }; }
  return { l: it?.source === "level" || it?.source === "season" ? "등급" : "", c: accent, ramp: rampByColor(accent) };
}
const tileBg = ({ ramp }) => `linear-gradient(to top, ${mid(ramp[1], ramp[2], 0.55)} 0%, ${ramp[1]} 22%, ${ramp[0]} 48%, #17223b 78%)`;
const halfBg = ({ ramp }, k, a, b, top) => `linear-gradient(to top, ${ramp[k]} 0%, ${ramp[0]} ${a}%, ${top} ${b}%)`;

// ── 아이콘 ──
const S = (p) => ({ fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", ...p });
const XMARK = <svg aria-hidden width="19" height="19" viewBox="0 0 20 20"><path d="M4 4l12 12M16 4L4 16" {...S({ strokeWidth: 2.6 })} /></svg>;
const CHECK = <svg aria-hidden viewBox="0 0 12 12"><path d="M2 6.3l2.6 2.6L10 3.4" {...S({ strokeWidth: 2.4 })} /></svg>;
const PLUS = <svg aria-hidden width="16" height="16" viewBox="0 0 16 16"><path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="2.6" /></svg>;
const RESET = <svg aria-hidden width="14" height="14" viewBox="0 0 24 24"><path d="M4 4v6h6M4.6 10A8.5 8.5 0 1 1 3.5 14" {...S({ strokeWidth: 2.4 })} /></svg>;
const DOWN = <svg aria-hidden width="9" height="6" viewBox="0 0 9 6"><path d="M1 1l3.5 3.5L8 1" {...S({ strokeWidth: 1.8 })} /></svg>;
const PREV = <svg aria-hidden width="8" height="13" viewBox="0 0 14 22"><path d="M11 3L3 11l8 8" {...S({ strokeWidth: 3.4 })} /></svg>;
const NEXT = <svg aria-hidden width="8" height="13" viewBox="0 0 14 22"><path d="M3 3l8 8-8 8" {...S({ strokeWidth: 3.4 })} /></svg>;
const Clock = ({ s = 18, w = 2.2 }) => <svg aria-hidden width={s} height={s} viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth={w} /><path d="M12 6.8V12l3.6 2.2" {...S({ strokeWidth: w })} /></svg>;
const TERM_ICON = {
  clock: <Clock />,
  inf: <svg aria-hidden width="25" height="16" viewBox="0 0 30 18"><path d="M15 9c-2.2-3.4-4.3-5.4-7.2-5.4a5.4 5.4 0 0 0 0 10.8c2.9 0 5-2 7.2-5.4s4.3-5.4 7.2-5.4a5.4 5.4 0 0 1 0 10.8c-2.9 0-5-2-7.2-5.4z" {...S({ strokeWidth: 2.7 })} /></svg>,
  bolt: <svg aria-hidden width="18" height="18" viewBox="0 0 24 24"><path d="M13 2.5L5 13.5h5.6L10 21.5l8.4-11.4h-5.8z" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>,
  stack: <svg aria-hidden width="18" height="18" viewBox="0 0 24 24"><path d="M12 3.5l8.5 4.6L12 12.7 3.5 8.1zM3.5 12.4L12 17l8.5-4.6M3.5 16.6l8.5 4.6 8.5-4.6" {...S({ strokeWidth: 2.1 })} /></svg>,
  wait: <svg aria-hidden width="18" height="18" viewBox="0 0 24 24"><path d="M7 3.5h10M7 20.5h10M8 3.5c0 5 8 5.6 8 8.5s-8 3.5-8 8.5M16 3.5c0 5-8 5.6-8 8.5s8 3.5 8 8.5" {...S({ strokeWidth: 2.1 })} /></svg>,
  alert: <svg aria-hidden width="18" height="18" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.2" /><path d="M12 7v6M12 16.6v.1" {...S({ strokeWidth: 2.5 })} /></svg>,
};
const STAR_D = "M11.1 4.52Q12 2.7 12.9 4.52L14.52 7.8Q15 8.77 16.07 8.93L19.69 9.46Q21.7 9.75 20.25 11.17L17.63 13.72Q16.85 14.48 17.03 15.54L17.65 19.15Q18 21.15 16.2 20.21L12.96 18.5Q12 18 11.04 18.5L7.8 20.21Q6 21.15 6.35 19.15L6.97 15.54Q7.15 14.48 6.37 13.72L3.75 11.17Q2.3 9.75 4.31 9.46L7.93 8.93Q9 8.77 9.48 7.8Z";
const Star = ({ on, s = 19, rim = false }) => (
  <svg aria-hidden width={s} height={s} viewBox="0 0 24 24"><path d={STAR_D} fill={on ? "currentColor" : "none"} stroke={rim ? "#0a1120" : "currentColor"} strokeWidth={rim ? 4 : 2} strokeLinejoin="round" paintOrder="stroke" /></svg>
);

// ── 기간 — 남은 만큼. 하루가 안 남으면 시간으로 ──
const leftOf = (it) => {
  if (!it.expiresAt || it.provisional) return null;
  const ms = Math.max(0, new Date(it.expiresAt).getTime() - Date.now()), h = Math.ceil(ms / 3600000), d = Math.ceil(ms / 86400000);
  return { t: h < 24 ? `${h}시간` : `${d}일`, red: d <= 3 };
};
const untilOf = (it, time) => new Date(it.expiresAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", ...(time ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}) });
// 칸 이름 아래 작은 줄 — [{ t, clock, red }]
export function tileSubOf(it) {
  const out = it.gear?.lv > 0 ? [{ t: `+${it.gear.lv}`, up: true }] : [];
  if (it.status === "pending") out.push({ t: "지급 대기" });
  if (it.status === "missing") out.push({ t: "확인 필요", red: true });
  const left = leftOf(it);
  if (left) out.push({ ...left, clock: true });
  if (it.count != null) out.push({ t: `×${Number(it.count).toLocaleString()}` });
  return out;
}
// 설명 아래 아이콘 줄 — [{ icon, t, sub, cls }]
function termsOf(it) {
  const out = [];
  if (it.status === "missing") return [{ icon: "alert", t: "확인 필요", cls: "red" }];
  if (it.status === "pending") out.push({ icon: "wait", t: "지급 대기" });
  if (it.count != null) out.push({ icon: "stack", t: `${Number(it.count).toLocaleString()}개`, sub: it.pendingCount > 0 ? `지급 대기 ${it.pendingCount}` : "" });
  const left = leftOf(it);
  if (left) out.push({ icon: "clock", t: `${left.t} 남음`, sub: `${untilOf(it, left.red)}까지`, cls: left.red ? "red" : "" });
  else if (it.expiresAt) out.push({ icon: "clock", t: it.days > 0 ? `${it.days}일` : "기간제" });
  else if (it.source === "season") out.push({ icon: "clock", t: "다음 시즌까지" });
  else if (it.source === "booster") out.push({ icon: "bolt", t: "부스팅 중", cls: "bst" });
  else if (it.count == null && it.status !== "pending") out.push({ icon: "inf", t: "영구", cls: "inf" });
  return out;
}

// ── 화면 크기 → 판 크기 · 배율 ──
const subResize = (cb) => { window.addEventListener("resize", cb); return () => window.removeEventListener("resize", cb); };
// 폭은 세로 막대를 뺀 실제 자리(꽉 찬 창 오른쪽에 틈이 생기지 않게)
const readSize = () => `${document.documentElement.clientWidth || window.innerWidth}x${window.innerHeight}`;
// 📌 2026-12-27 gear(PC 만): 0 장착 없음 · 1 장착 창 닫힘(손잡이 60) · 2 열림(옆 292 + 12) — 그만큼 배율을 다시 잡는다. 폰 · 폴드는 창 안에서 바뀌어(2027-01-01) 창 크기가 같다
//    tight: 옆에 놓으면 너무 작아지는 화면(폴더블 등) — 배율 대신 인벤토리 폭을 줄인다(「전체」 탭 모양만 버틴다)
// 옆 장착 창 폭 + 틈 12 — 화면이 좁으면(tight) 칸을 덜 넓힌다. 장착 칸 가로 76 → 92(운영자 12/27 "장착칸 가로로 좀만 더")
const SIDE = 352, SIDE_S = 304, HAND = 60;
export const isTightW = (w) => (w - 48) / (1100 + SIDE) < 0.84;
// hub: 창 위에 이동 탭이 서는 창(네 창이 같은 자리 · 같은 크기를 쓴다 — 탭 줄이 안 움직이게). 꽉 찬 화면은 탭이 화면 맨 위 줄
const SHEET_NEED = 564; // 폰 판의 안쪽 최소 키(시즌 패스 · 강화가 겹치지 않는 값 — 600 아래는 low: 보상 줄 · 그림 칸이 낮아진다)
const WIDE = 600;       // 펼쳐서 세로로 든 폴드 · 세로 태블릿 — 폰 판을 늘리지 않고 두 칸(왼쪽 고른 것 · 오른쪽 목록)
export function useInvFit(gear = 0, hub = false) {
  const s = useSyncExternalStore(subResize, readSize, () => "1440x900");
  return useMemo(() => {
    const [w, h] = s.split("x").map(Number);
    // 펼친 폴더블 · 눕힌 폰은 화면을 꽉 채운다(글자가 덜 작아지게)
    const full = isFoldNow() || isWideFoldNow() || (w >= 640 && h < 560);
    // 📌 2027-01-01 운영자 "지금 폴드 보니까 ㅈㄴ 비정상 배치구만" · "pc 사이트 기준으로 화면만 줄여서 만드는 거면 뒤진다" —
    //    펼친 폴드(폭 600~1023)는 글자 크기를 폰 그대로 두고 자리를 두 칸으로 나눈다(wide). PC 판을 줄여 넣지 않는다
    if (hub && !full && w >= WIDE && w < 1024 && h >= 560) {
      const tab = HUB_H.m, z = Math.min(clamp(w / 673, 0.92, 1.3), (h - tab - 8) / 640);
      const winH = Math.round(h * 0.94) - tab - 8;
      return { pc: false, wide: true, low: false, full: false, tight: false, tab, z, winW: "100%", winH, W: Math.floor(w / z), H: Math.floor(winH / z) };
    }
    if (w < 640 || (!full && h > w && w < 900)) {
      let z = clamp(w / 390, 0.8, 1.4);
      const tab = hub ? HUB_H.m : 0;
      // 📌 2027-01-01 짧은 화면(주소 줄이 보이는 폰 · 접은 폴드 · 펼쳐서 세로로 든 폴드) — 운영자 "이상하게 나와" · "폴드 같은 화면이면 비율이 안 맞기도 해".
      //    네 창 모두 안쪽 키가 SHEET_NEED 는 돼야 그림 · 글자가 안 겹친다. 모자라면 먼저 보상 줄 · 그림 칸을 낮추고(low), 그래도 모자란 아주 짧은 화면만 조금 줄인다
      if (hub) z = Math.max(0.6, Math.min(z, (h - tab - 8) / (SHEET_NEED + 60), (h * 0.94 - tab - 8) / SHEET_NEED));
      const low = h / z < 780;
      const winH = hub ? Math.round(h * 0.94) - tab - 8 : Math.round(h * (low ? 0.94 : 0.9));
      return { pc: false, wide: false, low: hub && winH / z < 600, full: false, tight: false, tab, z, winW: "100%", winH, W: Math.floor(w / z), H: Math.floor(winH / z) };
    }
    const tab = !hub ? 0 : h < 560 ? HUB_H.m : HUB_H.pc;
    const ah = full ? h - tab : hub ? Math.min(h * 0.92, h - tab - 16) : h * 0.92, side = gear === 2, tight = side && (full || isTightW(w));
    const aw = full ? w : side && tight ? w - 24 : w - 48;
    const z = Math.min(full ? 1.2 : 1, aw / (side && !tight ? 1100 + SIDE : 1100), gear === 1 && !full ? (w - 24) / (1100 + HAND) : 9, ah / 680);
    const H = full ? Math.floor(ah / z) : Math.min(800, Math.floor(ah / z)), W = tight ? Math.min(1100, Math.floor(aw / z) - SIDE_S) : full ? Math.floor(aw / z) : 1100;
    // 창을 정수 px 에 앉힌다(가운데 맞춤이 반 픽셀에 떨어지면 글자가 번진다)
    const even = (v, all) => v - ((all - v) % 2 ? 1 : 0);
    const winW = full && !tight ? w : even(Math.round(W * z), w);
    // 손잡이가 화면 밖으로 나가지 않게 창을 그만큼 오른쪽으로
    const push = gear === 1 && !full ? Math.max(0, Math.ceil(HAND * z + 8 - (w - winW) / 2)) * 2 : 0;
    return { pc: true, full, tight, tab, z, winW, winH: full ? h - tab : even(Math.round(H * z), h), W, H, push, sideW: (tight ? SIDE_S : SIDE) - 12 };
  }, [s, gear, hub]);
}

// 강화 · 시즌 패스 창의 크기 — 인벤토리와 같은 자리 · 같은 크기(탭 줄이 안 움직이게). 두 창의 판은 1100 × 800 한 장이라 그 안에 배율로 앉히고, 남는 폭 · 키는 바탕이 채운다:
//    z 배율 · SW × SH 판 크기(배율 전) · ox oy 1100 × 800 이 앉는 자리. 폰은 sheetH(창 키)만 같다. hub 가 아니면 예전 계산 그대로
export function useStageFit(hub) {
  const f = useInvFit(1, true);
  const s = useSyncExternalStore(subResize, readSize, () => "1440x900");
  return useMemo(() => {
    const [w, h] = s.split("x").map(Number);
    // 폰 판은 네 창이 같은 배율 · 같은 키(펼쳐서 세로로 든 폴드 · 태블릿 세로도 — 예전엔 패스 · 강화만 작은 PC 창이었다)
    if (hub && !f.pc) return { pc: false, full: false, tab: f.tab, push: 0, z: f.z, winW: "100%", winH: f.winH, W: f.W, wide: f.wide, low: f.low };
    if (w < 640) return { pc: false, full: false, tab: f.tab, push: 0, z: clamp(w / 390, 0.8, 1.12), winW: "100%", winH: Math.round(h * 0.9), W: 390 };
    if (hub && f.pc) {
      const z = Math.min(f.winW / 1100, f.winH / 800), SW = Math.ceil(f.winW / z), SH = Math.ceil(f.winH / z);
      return { pc: true, full: f.full, tab: f.tab, push: f.push, z, winW: f.winW, winH: f.winH, SW, SH, ox: Math.floor((SW - 1100) / 2), oy: Math.floor((SH - 800) / 2) };
    }
    const z = clamp(Math.min((w - 48) / 1100, (hub ? Math.min(h * 0.92, h - 58) : h * 0.92) / 800), 0.4, 1);
    return { pc: true, full: false, tab: HUB_H.pc, push: 0, z, winW: Math.round(1100 * z), winH: Math.round(800 * z), SW: 1100, SH: 800, ox: 0, oy: 0 };
  }, [f, s, hub]);
}

const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// ══ 창 틀 ══ side: 옆 장착 창(PC 왼쪽 · 폰 위) · handle: 닫힌 장착 창의 손잡이(PC 바깥) · headBtn: 머리 단추(꽉 찬 화면). tabs: [{ id, label }] · avail: 탭 줄이 쓸 폭(넘치면 모든 탭 글자를 같이 줄인다 — 탭마다 다르지 않게)
export function InvShell({ open, onClose, nav = null, fit, count, warn = "", tabs, tab, onTab, avail, side = null, handle = null, headBtn = null, sideKey = "", sub = null, children }) {
  const swap = !!nav?.swap;
  const { shown, leaving } = usePresence(open, 220, swap);
  const panelRef = useRef(null), closeRef = useRef(null), bodyRef = useRef(null), holdRef = useRef(null), heldX = useRef(null);
  useFocusTrap(panelRef, !!open);
  useEffect(() => { if (open) closeRef.current?.focus({ preventScroll: true }); }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape" && !e.defaultPrevented) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  // 탭을 바꾸면 본문만 0.12초 흐리게 들어온다
  const seen = useRef(tab);
  useEffect(() => {
    if (seen.current === tab) return;
    seen.current = tab;
    if (open && !reduced()) bodyRef.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: "ease-out" });
  }, [tab, open]);
  // 폰 · 폴드 장비 화면(sub) — 들어갈 땐 오른쪽에서, 나올 땐 왼쪽에서
  const subOn = !!sub, subWas = useRef(subOn);
  useEffect(() => {
    if (subWas.current === subOn) return;
    subWas.current = subOn;
    if (open && !reduced()) bodyRef.current?.animate?.([{ opacity: 0, transform: `translateX(${subOn ? 28 : -28}px)` }, { opacity: 1, transform: "none" }], { duration: 220, easing: "cubic-bezier(.16,1,.3,1)" });
  }, [subOn, open]);
  // 장착 창을 여닫으면 인벤토리가 옆으로 미끄러진다(PC) — 자리는 이미 새 자리, 옛 자리에서 당겨 온다
  useLayoutEffect(() => {
    const el = holdRef.current;
    if (!el || !open || !fit.pc) { heldX.current = null; return; }
    const x = el.getBoundingClientRect().left, old = heldX.current;
    heldX.current = { x, sideKey };
    if (old && old.sideKey !== sideKey && Math.abs(old.x - x) > 1 && !reduced()) el.animate?.([{ transform: `translateX(${old.x - x}px)` }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.16,1,.3,1)" });
  }, [open, sideKey, fit]);
  useHubSlide(holdRef, { open: !!nav && open, swap, pc: fit.pc, sig: `${sideKey}|${fit.winW}|${fit.winH}` });
  if (!shown) return null;
  const { pc, full, z, W, H, winW, winH, tab: tabH } = fit;
  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label="인벤토리"
      className={`fixed inset-0 z-[120] flex justify-center ${pc ? "items-center" : "items-end"}${leaving ? " ux-out-bg out" : ""}`}
      style={{ background: "rgba(10,10,10,0.55)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
      onClick={leaving ? undefined : onClose}
    >
      <style dangerouslySetInnerHTML={{ __html: INV_WINDOW_CSS }} />
      {side}
      {nav && full && <HubTabs nav={nav} id="bag" fit={fit} />}
      <div ref={holdRef} className={`iv-hold${pc ? "" : " m"}${nav && !leaving ? (swap ? " swap" : " in") : ""}${nav && leaving ? " out" : ""}`} style={{ marginLeft: fit.push || undefined, marginTop: nav && full ? tabH : undefined }} onClick={(e) => { if (e.target !== e.currentTarget) e.stopPropagation(); }}>
      {nav && !full && <HubTabs nav={nav} id="bag" fit={fit} />}
      {!leaving && handle}
      <div
        data-no-fit
        onClick={(e) => e.stopPropagation()}
        className={`iv-win ${pc ? "pc" : "m"}${full ? " full" : ""}${leaving ? " out" : ""}`}
        style={{ width: winW, height: winH }}
      >
        <div className={`iv ${pc ? "pc" : "m"}${swap ? " hn-in" : ""}`} style={{ width: pc ? W : "100%", height: H, zoom: z === 1 ? undefined : String(z) }}>
          <div ref={bodyRef} className="iv-body">{children}</div>
          {!pc && <i aria-hidden className="iv-grip"></i>}
          {/* sub { title, note, back } — 창 안의 다른 화면(폰 · 폴드 장비). 머리가 「‹ 장비 4 / 9」로 바뀐다 */}
          {sub && (
            <button type="button" className="iv-back" aria-label={`${sub.title} 닫고 인벤토리로`} onClick={sub.back}>{BADGE_BACK}<span>{sub.title}</span><b>{sub.note}</b></button>
          )}
          <div className="iv-head" style={sub ? { display: "none" } : undefined}>
            <p className="iv-ttl"><span>{nav ? "보유" : "인벤토리"}</span><b>{count}</b>{warn && <em>{warn}</em>}</p>
            <TabRow tabs={tabs} tab={tab} onTab={onTab} avail={avail} />
          </div>
          {headBtn}
          <button ref={closeRef} type="button" className="iv-x" aria-label="닫기" onClick={onClose}>{XMARK}</button>
        </div>
      </div>
      </div>
    </div>
  );
}
// 탭 줄 — 고른 탭만 크림, 밑줄 하나가 미끄러져 간다. 글자 크기는 모든 탭이 다 들어가는 한 값(고른 탭과 상관없다)
function TabRow({ tabs, tab, onTab, avail }) {
  const rowRef = useRef(null);
  const [x, setX] = useState(null);
  const sig = tabs.map((t) => t.label).join("|");
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return undefined;
    const fit = () => {
      const last = row.lastElementChild?.previousElementSibling;
      row.style.setProperty("--tk", "1");
      if (last?.tagName === "BUTTON") {
        const w = last.offsetLeft + last.offsetWidth;
        if (w > avail) row.style.setProperty("--tk", String(Math.floor((avail / w) * 100) / 100));
      }
      const on = row.querySelector('[aria-pressed="true"]');
      setX(on ? on.offsetLeft : null);
    };
    fit();
    let alive = true;
    document.fonts?.ready?.then(() => { if (alive) fit(); });
    return () => { alive = false; };
  }, [sig, tab, avail]);
  const [glide, setGlide] = useState(false);
  useEffect(() => {
    if (x == null || glide) return undefined;
    const id = requestAnimationFrame(() => setGlide(true));
    return () => cancelAnimationFrame(id);
  }, [x, glide]);
  return (
    <div ref={rowRef} className="iv-tabs">
      {tabs.map((t) => <button key={t.id} type="button" className="iv-tab" aria-pressed={t.id === tab} onClick={() => onTab(t.id)}>{t.label}</button>)}
      <i aria-hidden className={`iv-ln${glide ? " go" : ""}`} style={x == null ? { opacity: 0 } : { transform: `translateX(${x + 1}px)` }}></i>
    </div>
  );
}

// ══ 글이 정해진 높이를 넘으면 글자를 고르게 줄인다(잘림 · 스크롤 없음) ══ 안쪽 글자 크기는 모두 calc(N px * var(--k))
export function FitText({ dep, className = "", style, children, min = 0.7 }) {
  const box = useRef(null), inner = useRef(null);
  useLayoutEffect(() => {
    const b = box.current, el = inner.current;
    if (!b || !el) return undefined;
    const fit = () => {
      const h = b.clientHeight;
      if (!h) return;
      let k = 1;
      el.style.setProperty("--k", "1");
      while (k > min && (el.offsetHeight > h + 0.5 || el.scrollWidth > b.clientWidth + 1)) { k = Math.max(min, k - 0.04); el.style.setProperty("--k", k.toFixed(2)); }
    };
    fit();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(b);
    let alive = true;
    document.fonts?.ready?.then(() => { if (alive) fit(); });
    return () => { alive = false; ro?.disconnect(); };
  }, [dep, min]);
  return <div ref={box} className={`iv-fit ${className}`} style={style}><div ref={inner}>{children}</div></div>;
}
// 이름 글자 맞춤 — lines 줄에 안 들면 0.5px 씩 줄인다. 그래도 넘치면 줄을 늘린다(말줄임 없음)
function useLines(ref, lines, min, key) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.fontSize = "";
    const cs = getComputedStyle(el);
    let fs = parseFloat(cs.fontSize) || 12;
    const ratio = (parseFloat(cs.lineHeight) || fs * 1.2) / fs;
    while (fs > min && (el.scrollHeight > fs * ratio * lines + 2 || el.scrollWidth > el.clientWidth + 1)) { fs = Math.max(min, fs - 0.5); el.style.fontSize = `${fs}px`; }
  }, [ref, lines, min, key]);
}

// 아이템 강화 단계 — 이름 옆 「+3」(0단계면 없음)
export const GearLv = ({ gear }) => (gear?.lv > 0 ? <em className="iv-lv">{"\u00a0"}+{gear.lv}</em> : null);
// ══ 상세 글 — 희귀도 · 이름 · 설명 · 기간 ══
export function DetailText({ it, tone, name, desc }) {
  return (
    <>
      {tone.l && <p className="iv-rar" style={{ color: tone.c }}>{tone.l}</p>}
      <p className="iv-nm">{name}<GearLv gear={it.gear} /></p>
      {desc && <p className="iv-ds">{desc}</p>}
      {termsOf(it).map((t) => (
        <p key={t.icon} className={`iv-tm ${t.cls || ""}`}>{TERM_ICON[t.icon]}<b>{t.t}</b>{t.sub && <span>{t.sub}</span>}</p>
      ))}
      {it.status === "missing" && <p className="iv-ds red">디스코드 역할이 확인되지 않습니다.<br />운영진에게 문의해 주세요.</p>}
    </>
  );
}
// 효과 — 「채팅 XP +100」은 이름 위 · 크기 아래, 글만 있는 효과는 짧으면 두 칸 · 길면 한 줄. rows: [이름, 값] 줄(적용 범위 · 레벨 …)
export function Facts({ rows = [], lines = [] }) {
  const cells = lines.map((l) => {
    const t = effectTileOfLine(l);
    if (t.amount && !/[:：]$/.test(t.label) && t.label.length < 14) return { a: t.label, v: `${t.amount}${t.unit && t.unit !== "XP" ? t.unit : ""}${t.unit === "XP" && !/XP/.test(t.label) ? " XP" : ""}`, c: t.cond.join(", ") };
    const s = String(l).split(" · ").join(", ");
    return { t: s, w: s.length > 13 };
  });
  if (!rows.length && !cells.length) return null;
  return (
    <>
      {rows.length > 0 && <div className="iv-rows">{rows.map(([a, b]) => <p key={a}><span>{a}</span><b>{b}</b></p>)}</div>}
      {cells.length > 0 && (
        <div className={`iv-fx${rows.length ? " in" : ""}`}>
          {cells.map((x, i) => (x.t ? <p key={i} className={`tx${x.w ? " w" : ""}`}>{x.t}</p> : <p key={i}><span>{x.a}{x.c && <small>{x.c}</small>}</span><b>{x.v}</b></p>))}
        </div>
      )}
    </>
  );
}

// ══ 단추 ══ list: [{ label, main, href, onClick, disabled }] — 둘씩 한 줄, 홀수면 마지막 하나가 한 줄 전체
// noEnh: 장착 · 강화 없이 늘 적용되는 아이템(서버 부스터 · 서포터즈 같은 역할까지) — 단추 자리에 같은 크기로(단추 하나면 반반 · 둘이면 왼쪽에 작게 · 셋부터는 윗줄) 「상시 적용」 한 마디만(아랫줄은 "개짜치다" — 설명 줄 붙이지 말 것 · 운영자 12/27 이 준 후보에서 고름 — 「항상 적용되는 아이템」 · 「고정 효과」 · 「보유 효과」는 반려)
export function Actions({ list, fav = null, onFav, stack = false, favSize, noEnh = false }) {
  if (!list.length && fav == null && !noEnh) return null;
  return (
    <div className="iv-act">
      {fav != null && <FavBtn on={fav} onClick={onFav} size={favSize} />}
      {(list.length > 0 || noEnh) && (
        <div className={`iv-btns${stack || list.length + (noEnh ? 1 : 0) === 1 ? " one" : noEnh && list.length === 2 ? " no2" : ""}`}>
          {noEnh && <p className="iv-no" style={list.length > 2 ? { gridColumn: "1 / -1" } : undefined}>상시 적용</p>}
          {list.map((b, i) => {
            const cls = `iv-bn${b.main ? " p" : ""}${list.length > 1 && list.length % 2 && i === list.length - 1 ? " w" : ""}`;
            return b.href
              ? <Link key={b.label} href={b.href} onClick={b.onClick} className={cls}>{b.label}</Link>
              : <button key={b.label} type="button" disabled={b.disabled} onClick={b.onClick} className={cls}>{b.label}</button>;
          })}
        </div>
      )}
    </div>
  );
}
export const FavBtn = ({ on, onClick, size, style }) => (
  <button type="button" className={`iv-fav${on ? " on" : ""}`} aria-pressed={!!on} aria-label="즐겨찾기" title="즐겨찾기" onClick={onClick} style={{ ...(size ? { width: size, height: size } : null), ...style }}><Star on={!!on} /></button>
);
export const FavFilter = ({ on, onClick }) => <button type="button" className={`iv-tl${on ? " fav" : ""}`} aria-pressed={on} onClick={onClick}><Star on={on} s={16} />즐겨찾기</button>;
export const ClearBtn = ({ off, onClick }) => <button type="button" className="iv-tl" disabled={off} onClick={onClick}>{RESET}모두 해제</button>;
export const SortWords = ({ list, value, onPick }) => (
  <span role="radiogroup" aria-label="정렬" className="iv-srt">
    {list.map((o) => <button key={o.v} type="button" role="radio" aria-checked={value === o.v} onClick={() => onPick(o.v)}>{o.l}</button>)}
  </span>
);
// 펼침 단추 「기본 ▾」 — 바깥을 누르면 닫힌다. 여닫음은 부모가 든다(Esc 도 부모)
export function Drop({ name, label, list, value, onPick, open, onOpen, right = false }) {
  const ref = useRef(null);
  const openRef = useRef(onOpen);
  useEffect(() => { openRef.current = onOpen; });
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => { if (!ref.current?.contains(e.target)) openRef.current(false); };
    document.addEventListener("pointerdown", out, true);
    return () => document.removeEventListener("pointerdown", out, true);
  }, [open]);
  return (
    <span ref={ref} className="iv-drop">
      <button type="button" className={`iv-tl${open ? " open" : ""}`} aria-haspopup="listbox" aria-expanded={open} aria-label={`${name} ${label}`} onClick={() => onOpen(!open)}>{label}{DOWN}</button>
      {open && (
        <span role="listbox" aria-label={name} className={`iv-pop${right ? " r" : ""}`}>
          {list.map((o) => <button key={o.v} type="button" role="option" aria-selected={value === o.v} onClick={() => onPick(o.v)}>{o.l}{value === o.v && CHECK}</button>)}
        </span>
      )}
    </span>
  );
}

// ══ 칸 ══ 아래에서 은은한 등급 색 · 아래 등급 줄 · 착용은 오른쪽 위 크림 세모 · 즐겨찾기는 왼쪽 위 별
export function Tile({ uid, title, name, tone, on, worn, fav, dead, sub = [], plate = 38, art, onPick, onWear, bare = false, mark = "", off = false }) {
  const nameRef = useRef(null);
  useLines(nameRef, sub.length ? 1 : 2, 9.5, `${name}|${sub.length}`);
  // 창을 연 뒤 새로 착용한 칸만 세모가 톡
  const born = useRef(false);
  useEffect(() => { born.current = true; }, []);
  return (
    <button type="button" data-inv-uid={uid} title={title} aria-label={bare ? name : undefined} aria-pressed={!!on}
      className={`iv-t${on ? " sel" : ""}${dead ? " dead" : ""}${off ? " off" : ""}`} style={{ background: dead ? "#141d33" : tileBg(tone) }}
      onClick={(e) => { if (e.detail > 1 && onWear) return; onPick?.(); }} onDoubleClick={onWear}>
      <span aria-hidden className="pic" style={{ bottom: bare ? 3 : plate }}>{art}</span>
      {!bare && (
        <span className="pl" style={{ minHeight: plate }}>
          <b ref={nameRef}>{name}</b>
          {sub.length > 0 && <i>{sub.map((x) => <u key={x.t} className={x.red ? "red" : x.up ? "up" : ""}>{x.clock && <Clock s={11} w={2.8} />}{x.t}</u>)}</i>}
        </span>
      )}
      {!dead && <span aria-hidden className="bt" style={{ color: tone.c }}></span>}
      {mark && <em className="mk">{mark}</em>}
      {fav && <span aria-hidden className="fv"><Star on s={13} rim /></span>}
      {worn && !dead && <WornCheck born={born} />}
    </button>
  );
}
function WornCheck({ born }) {
  const [pop] = useState(() => born.current);
  return <span aria-hidden className={`ck${pop ? " pop" : ""}`}>{CHECK}</span>;
}

// ══ 목록 — 한 쪽씩 옆으로. 폰은 밀기(스냅), PC 는 휠 · 화살표 · 점 ══
//    옆 쪽까지만 그린다(카드 그림이 무겁다). list 가 비면 빈 칸 위에 note
export function TilePages({ pc, box, padX, cols, rows, h, gap, list, page, onPage, cell, note = "" }) {
  const ref = useRef(null);
  const per = cols * rows, pages = Math.max(1, Math.ceil(list.length / per)), cur = Math.min(page, pages - 1);
  const at = useRef(0), born = useRef(false), goal = useRef(null), timer = useRef(0);
  const pageCb = useRef(onPage);
  useEffect(() => { pageCb.current = onPage; });
  // 밖에서 쪽이 바뀌면(점 · 화살표 · 꾸미기에서 보기) 그쪽으로 — 옆 쪽은 미끄러지고 먼 쪽은 바로
  useLayoutEffect(() => {
    const el = ref.current;
    const first = !born.current;
    born.current = true;
    if (!el || at.current === cur) return;
    const near = !first && Math.abs(at.current - cur) === 1 && !reduced();
    at.current = cur;
    goal.current = cur;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { goal.current = null; }, near ? 700 : 60);
    el.scrollTo({ left: cur * el.clientWidth, behavior: near ? "smooth" : "instant" });
  }, [cur]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onScroll = () => {
    const el = ref.current;
    if (!el || !el.clientWidth) return;
    const i = clamp(Math.round(el.scrollLeft / el.clientWidth), 0, pages - 1);
    if (goal.current != null) { if (i === goal.current) goal.current = null; return; }
    if (i !== at.current) { at.current = i; pageCb.current(i); }
  };
  // 휠 — 한 번 굴리면 한 쪽
  useEffect(() => {
    const el = ref.current;
    if (!el || !pc || pages < 2) return undefined;
    let last = 0;
    const onWheel = (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      if (Math.abs(e.deltaY) < 8 || e.timeStamp - last < 380) return;
      const n = clamp(at.current + (e.deltaY > 0 ? 1 : -1), 0, pages - 1);
      if (n === at.current) return;
      last = e.timeStamp;
      pageCb.current(n);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [pc, pages]);
  const gridH = rows * (h + gap) - gap;
  return (
    <>
      <div ref={ref} className="iv-pages" onScroll={onScroll} style={{ left: box.left, top: box.top - 8, width: box.width, height: gridH + 16 }}>
        {Array.from({ length: pages }, (_, p) => (
          <div key={p} className={`iv-page${p === cur ? "" : " off"}`} style={{ padding: `8px ${padX}px`, gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: `${h}px`, gap }}>
            {Math.abs(p - cur) < 2 && Array.from({ length: per }, (_, i) => (list[p * per + i] ? cell(list[p * per + i]) : <span key={`e${i}`} aria-hidden className="iv-t empty"></span>))}
          </div>
        ))}
      </div>
      {note && <p className="iv-note" style={{ left: box.left, top: box.top, width: box.width, height: gridH }}>{note}</p>}
      {pages > 1 && (
        <div className="iv-dots" style={{ left: box.left, width: box.width, top: box.top + gridH + (pc ? 7 : 8) }}>
          {pc && <button type="button" aria-label="이전 쪽" disabled={cur <= 0} className="ar" onClick={() => onPage(cur - 1)}>{PREV}</button>}
          {pages > 20
            ? <b>{cur + 1} / {pages}</b>
            : Array.from({ length: pages }, (_, i) => <button key={i} type="button" aria-label={`${i + 1}쪽`} aria-current={i === cur || undefined} className={i === cur ? "on" : ""} onClick={() => onPage(i)}><i></i></button>)}
          {pc && <button type="button" aria-label="다음 쪽" disabled={cur >= pages - 1} className="ar" onClick={() => onPage(cur + 1)}>{NEXT}</button>}
        </div>
      )}
    </>
  );
}

// ══ 그림 반쪽 — 등급 색이 아래에서 은은하게 · 그림은 떠다닌다 ══
export function PictureHalf({ tone, box, round = false, k = 2, a = 34, b = 78, top = "#141f38", children }) {
  return (
    <div className="iv-half" style={{ ...box, borderRadius: round ? 11 : 0, background: tone ? halfBg(tone, k, a, b, top) : "#141f38" }}>
      {children}
      {tone && <i aria-hidden className={round ? "rd" : undefined} style={round ? { color: tone.c } : { background: tone.c }}></i>}
    </div>
  );
}
export const Bob = ({ id, children, className = "" }) => <span key={id} className={`iv-bob ${className}`}>{children}</span>;

// ══ 장착 칸(카드 둘레) ══ slot: { kind, name, empty, tone, art(size) } — grow: 그림을 칸보다 얼마나 크게 부를지(LookArt 는 0.8배로 그린다)
const GROW = { scene: 1.2, skin: 1.2, bar: 1.15, frame: 1.8, icon: 1, badge: 1.08 };
export function EquipSlot({ id, slot, on, size, width, onClick, label, showName = false, lines = 2 }) {
  const { kind, name, empty, tone, art } = slot;
  const nameRef = useRef(null), kindRef = useRef(null);
  useLines(nameRef, lines, 9.5, `${name}|${width}|${lines}`);
  useLines(kindRef, 1, 8.5, `${label}|${width}`);
  return (
    <span className="iv-slot" style={{ width }}>
      <button type="button" aria-pressed={on} aria-label={`${kind} ${empty ? "비어 있음" : name}`} title={empty ? kind : name} onClick={onClick}
        className={`bx${empty ? " none" : ""}${on ? " sel" : ""}`} style={{ width: size, height: size, ...(empty ? null : { background: tileBg(tone) }) }}>
        {empty ? PLUS : <span aria-hidden className="in">{art(Math.round(size * (slot.flat ? 1.1 : GROW[id] || 1)))}</span>}
        {!empty && <span aria-hidden className="bt" style={{ color: tone.c }}></span>}
      </button>
      {label && <span ref={kindRef} className="k">{label}</span>}
      {showName && !empty && <span ref={nameRef} className="v">{name}</span>}
    </span>
  );
}

// ══ 배지 칸 셋 ══ 📌 2026-12-27 배지 창을 없애고 여기서(운영자 "배지 착용도 굳이 창을 띄워야 할까" → 시안 「이대로 만들기」). 순서 = 이름 옆 순서.
//    cells: [{ tone, name, art, worn } | null] · on: 고른 칸 · onTap(i) · onMove(from, to): 끌어서 자리 바꾸기(마우스 · 손가락 같이) · z: 판 배율(끄는 거리를 배율만큼 나눈다)
export function BadgeSlots({ cells, on = -1, size = 46, z = 1, busy = false, onTap, onMove }) {
  const box = useRef(null), drag = useRef(null), ate = useRef(false);
  const [mv, setMv] = useState(null); // 끄는 중 { i, dx, to }
  // 가장 가까운 칸 — 잡은 순간의 칸 가운데로 잰다(끄는 동안 비켜난 칸 자리에 흔들리지 않게)
  const near = (x) => drag.current.cs.reduce((a, c, i, cs) => (Math.abs(x - c) < Math.abs(x - cs[a]) ? i : a), 0);
  const down = (i) => (e) => {
    if (busy || e.button > 0 || !cells[i]?.worn) return;
    const cs = [...box.current.children].map((el) => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; });
    drag.current = { i, id: e.pointerId, x: e.clientX, cs, on: false };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.on) {
      if (Math.abs(e.clientX - d.x) < 6) return;
      d.on = true;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    }
    const to = near(e.clientX);
    setMv({ i: d.i, dx: (e.clientX - d.x) / z, to, back: (d.cs[d.i] - d.cs[to]) / z }); // back: 밑에 깔린 배지가 비켜 갈 거리(내 빈자리로)
  };
  const up = (e) => {
    const d = drag.current;
    if (!d) return;
    const to = d.on && e.type === "pointerup" ? near(e.clientX) : d.i;
    drag.current = null;
    if (!d.on) return;
    setMv(null);
    ate.current = true;
    setTimeout(() => { ate.current = false; }, 0);
    if (to !== d.i) onMove(d.i, to);
  };
  return (
    <span ref={box} className={`iv-bgs${mv ? " dr" : ""}`}>
      {cells.map((c, i) => (
        <button key={i} type="button" aria-label={`배지 ${i + 1}번 칸 ${c ? c.name : "비어 있음"}`} aria-pressed={i === on} title={c?.name || ""} disabled={busy && !c}
          className={`bx${c ? "" : " none"}${(mv ? mv.i === i : i === on) ? " sel" : ""}${mv?.i === i ? " mv" : ""}${c?.worn ? " mvb" : ""}`}
          style={{ width: size, height: size, ...(c ? { background: tileBg(c.tone) } : null), ...(mv?.i === i ? { transform: `translateX(${mv.dx}px)` } : mv?.to === i ? { transform: `translateX(${mv.back}px)` } : null) }}
          onPointerDown={down(i)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          onClick={() => { if (!ate.current) onTap(i); }}>
          {c ? <span key={c.key} aria-hidden className="in">{c.art(Math.round(size * 0.8))}</span> : PLUS}
          {c && <span aria-hidden className="bt" style={{ color: c.tone.c }}></span>}
        </button>
      ))}
    </span>
  );
}
export const BADGE_BACK = <svg aria-hidden viewBox="0 0 16 16" width="16" height="16"><path d="M10.5 2.5L5 8l5.5 5.5" {...S({ strokeWidth: 2.4 })} /></svg>;

// ── 모양 ─────────────────────────────────────────────────────────────────
//    색: 바닥 #0d1526 · 목록 판 #0a1120 · 칸 #17223b · 크림 #fff4dc · 보조 글자 #9fb0d0 · 줄 #1f2d4c · 어두운 단추 #24345a
export const INV_WINDOW_CSS = `
.iv-win{position:relative;overflow:hidden;background:#0d1526;box-shadow:0 40px 90px -30px rgba(0,0,0,.7);animation:ivIn .32s cubic-bezier(.16,1,.3,1)}
.iv-win.pc{border-radius:18px}
.iv-win.m{border-radius:20px 20px 0 0}
.iv-win.full{border-radius:0}
.iv-win.pc.out{animation:uxOut .18s cubic-bezier(.4,0,1,1) forwards;pointer-events:none}
.iv-win.m.out{animation:uxOutDown .22s cubic-bezier(.4,0,1,1) forwards;pointer-events:none}
@keyframes ivIn{from{opacity:0;transform:translateY(16px) scale(.985)}}
.iv{position:relative;overflow:hidden;color:#fff4dc;font-variant-numeric:tabular-nums;--k:1}
.iv button{font-family:inherit;color:inherit;border:0;background:none;padding:0;cursor:pointer}
.iv button:disabled{cursor:default}
.iv svg{display:block;flex:none}
.iv :focus{outline:none}
.iv :focus-visible{outline:2px solid #fff4dc;outline-offset:2px}
.iv-body{position:absolute;inset:0}
.iv-ab{position:absolute;z-index:4}
.iv-col{position:absolute;z-index:4;display:flex;flex-direction:column;gap:12px}
.iv-fit{flex:1;min-height:0;overflow:visible}
.iv-panel{position:absolute;top:108px;right:0;bottom:0;z-index:1;background:#0a1120;box-shadow:inset 1px 0 0 #1c2a46}
.iv-grip{position:absolute;left:50%;top:7px;width:40px;height:5px;margin-left:-20px;border-radius:3px;background:#34486c;z-index:20}
.iv-x{position:absolute;z-index:20;width:32px;height:32px;display:grid;place-items:center;border-radius:8px}
.iv.pc .iv-x{top:14px;right:20px}.iv.m .iv-x{top:14px;right:10px}
.iv-x:hover{background:rgba(255,244,220,.1)}
.iv-head{position:absolute;z-index:6}
.iv.pc .iv-head{left:36px;top:26px}.iv.m .iv-head{left:16px;top:22px}
.iv-ttl{display:flex;align-items:baseline;gap:8px;font-size:14px;line-height:17px;font-weight:900;color:#9fb0d0;white-space:nowrap}
.iv-ttl b{color:#fff4dc;font-weight:900}
.iv-ttl em{font-style:normal;font-size:11.5px;color:#f2b544}
.iv.m .iv-ttl{position:relative;font-size:12px;line-height:15px;gap:6px}.iv.m .iv-ttl em{position:absolute;left:0;top:15px;line-height:16px}
.iv-back{position:absolute;z-index:20;left:8px;top:12px;height:36px;padding:0 10px 0 6px!important;display:flex;align-items:center;gap:7px;border-radius:10px;font-size:20px;line-height:28px;font-weight:900;white-space:nowrap}
.iv-back b{margin-left:2px;font-size:14px;font-weight:900;color:#9fb0d0}
.iv button.iv-back:hover{background:rgba(255,244,220,.08)}
.iv-tabs{position:relative;display:flex;align-items:flex-end;--tk:1}
.iv.pc .iv-tabs{margin-top:8px;height:43px}.iv.m .iv-tabs{margin-top:16px;height:27px}
.iv-tab{flex:none;font-weight:900;letter-spacing:-.02em;white-space:nowrap;color:rgba(173,190,222,.55);transition:color .15s}
.iv button.iv-tab{color:rgba(173,190,222,.55)}
.iv button.iv-tab:hover{color:rgba(255,244,220,.8)}
.iv button.iv-tab[aria-pressed="true"]{color:#fff4dc}
.iv.pc .iv-tab{font-size:calc(28px*var(--tk));line-height:34px;margin-right:calc(24px*var(--tk));padding-bottom:9px}
.iv.m .iv-tab{font-size:calc(16px*var(--tk));line-height:20px;margin-right:calc(11px*var(--tk));padding-bottom:7px}
.iv-ln{position:absolute;left:0;bottom:0;height:4px;width:28px;background:#fff4dc;pointer-events:none}
.iv.m .iv-ln{height:3px;width:18px}
.iv-ln.go{transition:transform .2s ease-out}
.iv-tools{position:absolute;z-index:8;display:flex;align-items:center}
.iv.pc .iv-tools{right:24px;top:70px;gap:16px}.iv.m .iv-tools{left:16px;gap:18px}
.iv-tl{display:inline-flex;align-items:center;gap:6px;font-size:13.5px;line-height:20px;font-weight:800;white-space:nowrap;transition:color .15s,opacity .15s}
.iv button.iv-tl{color:#aebcdb}.iv button.iv-tl:enabled:hover,.iv button.iv-tl.open{color:#fff4dc}.iv button.iv-tl.fav{color:#ffd35a}
.iv button.iv-tl:disabled{opacity:.35}
.iv-tl.open>svg:last-child{transform:rotate(180deg)}
.iv-srt{display:flex;gap:16px;font-size:13.5px;line-height:20px;font-weight:800}
.iv-srt button{font-weight:800;transition:color .15s}
.iv .iv-srt button{color:#7f8fb4}.iv .iv-srt button:hover{color:#c3d0ea}.iv .iv-srt button[aria-checked="true"]{color:#fff4dc}
.iv-sp{width:1px;height:13px;background:#31436b}
.iv-drop{position:relative;display:inline-flex}
.iv-pop{position:absolute;left:-12px;top:28px;z-index:30;min-width:128px;padding:6px;border-radius:14px;background:#1b2947;box-shadow:0 18px 40px -12px rgba(0,0,0,.7);display:flex;flex-direction:column;animation:ivDrop .12s ease-out both}
.iv-pop.r{left:auto;right:-10px}
@keyframes ivDrop{from{opacity:0;transform:translateY(-4px)}}
.iv-pop button{display:flex;align-items:center;justify-content:space-between;gap:16px;height:34px;padding:0 10px;border-radius:9px;font-size:13px;font-weight:800;white-space:nowrap}
.iv .iv-pop button{color:#aebcdb}.iv .iv-pop button:hover{background:#24345a;color:#fff4dc}.iv .iv-pop button[aria-selected="true"]{color:#fff4dc}
.iv-pop button{padding:0 10px!important}
.iv-pop svg{width:11px;height:11px}
/* 상세 글 */
.iv-rar{font-size:calc(12.5px*var(--k));line-height:calc(16px*var(--k));font-weight:900}
.iv-nm{margin-top:calc(4px*var(--k));font-size:calc(26px*var(--k));line-height:calc(32px*var(--k));font-weight:900;letter-spacing:-.02em;word-break:keep-all;overflow-wrap:anywhere}
.iv-ds{margin-top:calc(8px*var(--k));font-size:calc(12.5px*var(--k));line-height:calc(18px*var(--k));font-weight:700;color:#b4c2e0;word-break:keep-all;overflow-wrap:anywhere;white-space:pre-line}
.iv-ds.red{color:#ff8a9c}
.iv-tm{display:flex;flex-wrap:wrap;align-items:center;gap:0 7px;margin-top:calc(11px*var(--k));font-size:calc(14px*var(--k));line-height:calc(18px*var(--k));font-weight:900}
.iv-tm b{font-weight:900}
.iv-tm span{color:#9fb0d0;font-size:calc(12.5px*var(--k));font-weight:800}
.iv.pc .iv-tm span{margin-left:3px}
.iv-tm.inf svg{color:#ffd35a}.iv-tm.bst svg{color:#ff8ad8}.iv-tm.red{color:#ff7d90}
.iv-rows{border-top:1px solid #1f2d4c}
.iv-rows p{display:flex;justify-content:space-between;align-items:center;gap:14px;min-height:calc(36px*var(--k));padding:calc(6px*var(--k)) 0;border-bottom:1px solid #1f2d4c;font-size:calc(12.5px*var(--k));font-weight:900}
.iv-rows span{color:#9fb0d0;flex:none}
.iv-rows b{font-weight:900;text-align:right;line-height:1.45;word-break:keep-all;text-wrap:balance}
.iv-fx{display:grid;grid-template-columns:1fr 1fr;gap:calc(10px*var(--k)) 14px}
.iv-fx p{font-weight:900;min-width:0;word-break:keep-all}
.iv-fx span{display:block;font-size:calc(12px*var(--k));line-height:calc(15px*var(--k));color:#9fb0d0}
.iv-fx small{margin-left:5px;font-size:.92em;color:#7f8fb4}
.iv-fx b{display:block;font-size:calc(19px*var(--k));line-height:calc(23px*var(--k));font-weight:900}
.iv-fx .tx{font-size:calc(13.5px*var(--k));line-height:calc(20px*var(--k))}
.iv-fx .w{grid-column:1/-1}
.iv-lv{font-style:normal;color:#ffd35a}
/* 폰 · 폴드 장비 화면 — 고른 아이템 한 줄(그림 60 · 이름 · 능력) */
.iv-mini .iv-nm{font-size:calc(18px*var(--k))!important;line-height:calc(23px*var(--k))!important}
.iv-mini .iv-fx{margin-top:calc(5px*var(--k))!important;gap:calc(1px*var(--k)) 10px!important}
.iv-mini .iv-fx p:not(.tx){justify-content:flex-start!important;gap:6px;white-space:nowrap}
.iv-mini .iv-fx span,.iv-mini .iv-fx b,.iv-mini .iv-fx .tx{font-size:calc(13px*var(--k))!important;line-height:calc(18px*var(--k))!important}
.iv-fx.in{margin-top:calc(12px*var(--k))}
.iv-more{margin-top:calc(16px*var(--k))}
.iv-more>.iv-fx:first-child{padding-top:calc(14px*var(--k));border-top:1px solid #1f2d4c}
/* 좁은 자리(폰 · PC 꾸미기) — 이름 왼쪽 · 크기 오른쪽 한 줄 */
.iv.m .iv-fx,.iv-tight .iv-fx{gap:calc(5px*var(--k)) 18px}
.iv.m .iv-fx p:not(.tx),.iv-tight .iv-fx p:not(.tx){display:flex;justify-content:space-between;align-items:center}
.iv.m .iv-fx span,.iv-tight .iv-fx span{font-size:calc(12.5px*var(--k));line-height:calc(18px*var(--k))}
.iv.m .iv-fx b,.iv-tight .iv-fx b{font-size:calc(14.5px*var(--k));line-height:calc(18px*var(--k))}
.iv.m .iv-fx .tx,.iv-tight .iv-fx .tx{font-size:calc(12.5px*var(--k));line-height:calc(17px*var(--k))}
.iv.m .iv-rows{border-top:0}.iv.m .iv-rows p{min-height:0;justify-content:flex-start;border-bottom:0;padding:calc(2px*var(--k)) 0;font-size:calc(12px*var(--k))}.iv.m .iv-rows b{text-align:left}
.iv.m .iv-fx.in{margin-top:calc(5px*var(--k))}
.iv.m .iv-rar{font-size:calc(12px*var(--k));line-height:calc(15px*var(--k))}
.iv.m .iv-nm{margin-top:calc(2px*var(--k));font-size:calc(19px*var(--k));line-height:calc(24px*var(--k))}
.iv.m .iv-ds{margin-top:calc(5px*var(--k));font-size:calc(12px*var(--k));line-height:calc(17px*var(--k))}
.iv.m .iv-tm{margin-top:calc(9px*var(--k));font-size:calc(13.5px*var(--k))}.iv.m .iv-tm span{font-size:calc(12px*var(--k))}
/* 단추 — 둥근 면 하나, 테두리 없음 */
.iv-act{display:flex;align-items:flex-end;gap:10px;flex:none}
.iv.m .iv-act{gap:8px}
.iv-fav{flex:none;width:42px;height:42px;display:grid;place-items:center;border-radius:50%;transition:background .15s,transform .12s}
.iv.m .iv-fav{width:40px;height:40px}
.iv button.iv-fav{background:#24345a;color:#d5dff2}.iv button.iv-fav.on{color:#ffd35a}.iv button.iv-fav:hover{background:#2d406d}
.iv-btns{flex:1;min-width:0;display:grid;grid-template-columns:1fr 1fr;gap:8px}
.iv-btns.one{grid-template-columns:1fr}
.iv-no{min-width:0;height:42px;border-radius:21px;background:#16203a;color:#9fb0d0;font-size:14px;line-height:42px;font-weight:800;text-align:center;white-space:nowrap}
.iv.m .iv-no{height:40px;border-radius:20px;line-height:40px}
.iv.m .slim .iv-no{height:34px;border-radius:17px;line-height:34px}
.iv-btns.no2{grid-template-columns:auto minmax(0,1fr) minmax(0,1fr);gap:6px}
.no2 .iv-no{padding:0 12px}
.iv.m .no2 .iv-no,.iv.m .no2 .iv-bn{font-size:13px}
.iv.m .no2 .iv-no{padding:0 10px}
.iv-bn{min-width:0;height:42px;border-radius:21px;display:flex;align-items:center;justify-content:center;font-size:14px;line-height:20px;font-weight:800;white-space:nowrap;transition:background .15s,transform .12s}
.iv.m .iv-bn{height:40px;border-radius:20px}
.iv button.iv-bn,.iv a.iv-bn{background:#24345a;color:#fff4dc}
.iv button.iv-bn:enabled:hover,.iv a.iv-bn:hover{background:#2d406d}
.iv button.iv-bn.p,.iv a.iv-bn.p{background:#fff4dc;color:#0e1630;font-weight:900}
.iv button.iv-bn.p:enabled:hover,.iv a.iv-bn.p:hover{background:#fff}
.iv-bn:active,.iv-fav:active{transform:scale(.96)}
.iv button.iv-bn:disabled{opacity:.55}
.iv-bn.w{grid-column:1/-1}
/* 등급 고르기(9종 묶음) */
.iv-grade{flex:none;display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.iv-grade button{height:38px;border-radius:10px;display:grid;place-items:center;font-size:11px;font-weight:900;transition:background .15s}
.iv .iv-grade button{background:#17223b}.iv .iv-grade button:hover{background:#24345a}
.iv .iv-grade button[aria-pressed="true"]{box-shadow:0 0 0 2px #fff4dc}
.iv-grade.three{grid-template-columns:repeat(3,1fr)}
.iv-grade.low{gap:4px}.iv-grade.low button{height:30px}
/* 폰 꾸미기 — 단추가 셋이거나 화면이 낮으면 조금 낮은 단추 */
.iv.m .slim .iv-bn{height:34px;border-radius:17px}.iv.m .slim .iv-fav{width:34px;height:34px}.iv.m .slim .iv-act{gap:6px}.iv.m .slim{gap:6px!important}
/* 칸 */
.iv-t{position:relative;min-width:0;border-radius:11px;display:block;text-align:center;transition:filter .15s,transform .12s,opacity .18s;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
button.iv-t:hover{filter:brightness(1.14)}button.iv-t:active{transform:scale(.96)}
.iv-t.empty{background:#0d1629}.iv.m .iv-t.empty{background:#111b30}
.iv-t.sel,.iv button.iv-t.sel:focus-visible{outline:3px solid #fff4dc;outline-offset:2px}
.iv-t .pic{position:absolute;left:0;right:0;top:0;display:grid;place-items:center;overflow:hidden;border-radius:11px 11px 0 0;pointer-events:none}
.iv-t.dead .pic{opacity:.4}
.iv-t.off:not(.sel){opacity:.28}
.iv-t .pl{position:absolute;left:0;right:0;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:0 5px 6px;pointer-events:none}
.iv-t .pl b{width:100%;font-size:11.5px;line-height:1.18;font-weight:900;word-break:keep-all;overflow-wrap:anywhere;text-wrap:balance}
.iv.m .iv-t .pl b{font-size:11px}
.iv-t .pl i{display:flex;justify-content:center;gap:7px;font-style:normal;font-size:11px;line-height:13px;font-weight:900;color:#c0cde8;white-space:nowrap}
.iv-t .pl u{display:inline-flex;align-items:center;gap:3px;text-decoration:none}.iv-t .pl u.red{color:#ff8a9c}.iv-t .pl u.up{color:#ffd35a}
/* 아래 색 줄 — 둥근 모서리를 따라가며 끝이 얇아진다(띠를 잘라 내면 양 끝이 뭉툭하다 · 2026-12-23) */
.iv-t .bt,.iv-slot .bt,.iv-bgs .bt,.iv-half>i.rd{position:absolute;left:0;right:0;bottom:0;height:22px;box-sizing:border-box;border-bottom:3px solid currentColor;border-radius:0 0 11px 11px;pointer-events:none}
.iv-t .mk{position:absolute;right:7px;top:6px;font-style:normal;font-size:12.5px;line-height:15px;font-weight:900;color:#ffd35a;pointer-events:none}.iv.m .iv-t .mk{left:0;right:0;top:auto;bottom:6px;font-size:12px;text-align:center;text-shadow:0 0 3px #0d1526,0 0 3px #0d1526}
.iv-t .fv{position:absolute;left:7px;top:7px;color:#ffd35a;pointer-events:none}
.iv-t .ck{position:absolute;right:0;top:0;width:24px;height:24px;border-radius:0 11px 0 0;background:#fff4dc;color:#1a2440;clip-path:polygon(0 0,100% 0,100% 100%);pointer-events:none}
.iv-t .ck svg{position:absolute;right:3px;top:3px;width:9px;height:9px}
.iv-t .ck.pop{animation:ivCk .26s cubic-bezier(.3,1.5,.5,1) both;transform-origin:100% 0}
@keyframes ivCk{from{transform:scale(0)}}
/* 쪽 */
.iv-pages{position:absolute;z-index:4;display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:none}
.iv-pages::-webkit-scrollbar{display:none}
.iv-page{flex:0 0 100%;min-width:0;display:grid;align-content:start;scroll-snap-align:start;scroll-snap-stop:always}
/* 옆 쪽 그림은 멈춰 둔다(움직이는 카드가 한꺼번에 돌지 않게) */
.iv-page.off *{animation-play-state:paused!important}
.iv-dots{position:absolute;z-index:5;display:flex;align-items:center;justify-content:center}
.iv-dots button{width:13px;height:18px;display:grid;place-items:center}
.iv-dots i{width:6px;height:6px;border-radius:50%;background:#31436b;transition:background .15s}
.iv-dots .on i{background:#fff4dc}
.iv-dots .ar{width:30px;color:#aebcdb}.iv-dots .ar:hover{color:#fff4dc}.iv-dots .ar:disabled{opacity:.25}
.iv-dots b{min-width:52px;text-align:center;font-size:12.5px;line-height:18px;font-weight:900;color:#aebcdb}
.iv-note{position:absolute;z-index:5;display:grid;place-items:center;font-size:14px;font-weight:800;color:#8ea3cf;pointer-events:none}
/* 그림 반쪽 · 떠다님 */
.iv-half{position:absolute;z-index:1;overflow:hidden;display:grid;place-items:center}
.iv-half>i:not(.rd){position:absolute;left:0;right:0;bottom:0;height:3px}
.iv-bob{display:block;animation:ivBob 3.6s ease-in-out infinite}
.iv.m .iv-bob{animation-name:ivBobM}
@keyframes ivBob{0%,100%{transform:translateY(5px)}50%{transform:translateY(-5px)}}
@keyframes ivBobM{0%,100%{transform:translateY(3px)}50%{transform:translateY(-3px)}}
.iv-hop{animation:ivHop .3s cubic-bezier(.16,1,.3,1)}
@keyframes ivHop{from{opacity:0;transform:translateY(10px) scale(.96)}}
/* 장착 칸 */
.iv-slot{display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none}
.iv-slot .bx{position:relative;flex:none;display:grid;place-items:center;border-radius:11px;pointer-events:auto;transition:filter .15s,transform .12s}
.iv-slot .bx:hover{filter:brightness(1.14)}.iv-slot .bx:active{transform:scale(.95)}
.iv .iv-slot .bx.none{background:#22304f;color:#8ea3cf}
.iv-slot .bx.sel{outline:2.5px solid #fff4dc;outline-offset:2px}
.iv-slot .in{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden;border-radius:11px;pointer-events:none}
.iv-slot .in>*{flex:none}
.iv-slot .k{display:block;width:100%;margin-top:7px;font-size:12px;line-height:15px;font-weight:900;color:#b9c7e4;white-space:nowrap}
.iv.m .iv-slot .k{margin-top:4px;font-size:10.5px;line-height:13px;letter-spacing:-.05em}
.iv-slot .v{display:block;width:100%;margin-top:2px;font-size:13px;line-height:1.25;font-weight:900;word-break:keep-all;overflow-wrap:anywhere;text-wrap:balance}
.iv-wire{position:absolute;z-index:3;height:1.5px;background:#3b4f7c}
.iv-bgs{flex:none;display:flex;gap:8px}
.iv-bgs .bx{position:relative;flex:none;display:grid;place-items:center;border-radius:11px;transition:filter .15s}
.iv-bgs.dr .bx:not(.mv){transition:transform .16s ease-out}
.iv-bgs .bx:hover{filter:brightness(1.14)}
.iv .iv-bgs .bx.none{background:#131e37;color:#8ea3cf}
.iv-bgs .bx.none svg{width:13px;height:13px;opacity:.75}
.iv-bgs .bx.sel{outline:2.5px solid #fff4dc;outline-offset:2px}
.iv-bgs .bx.mvb{touch-action:none}
.iv .iv-bgs .bx.mv{z-index:2;filter:brightness(1.14);cursor:grabbing}
.iv-bgs .in{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden;border-radius:11px;pointer-events:none;animation:ivBg .16s ease-out}
.iv-bgs .in>*{flex:none}
@keyframes ivBg{from{transform:scale(.8);opacity:.4}}
.iv-bgm{position:absolute;z-index:4;display:flex;align-items:center;gap:9px}
.iv .iv-bgm .bk{flex:none;width:34px;height:46px;display:grid;place-items:center;color:#fff4dc}
.iv-bgm .iv-pill{padding:0 13px;gap:7px}
.iv-bgm .iv-pill .u{font-size:14px}
.iv-badge{position:absolute;z-index:4;display:flex;align-items:center;gap:12px}
.iv-badge .n{flex:none;font-size:12px;line-height:1.35;font-weight:900;color:#9fb0d0}.iv-badge .n b{display:block;font-size:13px;font-weight:900;color:#fff4dc}
.iv-badge .w{flex:none;width:20px;height:1.5px;margin:0 4px;background:#3b4f7c}
.iv-pill{flex:1;min-width:0;height:46px;display:flex;align-items:center;gap:10px;padding:0 18px;border-radius:23px;background:#17223b;font-weight:900}
.iv-pill .s{flex:none;font-size:12.5px;color:#9fb0d0}
.iv-pill .u{min-width:0;font-size:15px;line-height:1.15;word-break:break-all}
.iv-pill .bd{flex:none;display:flex;gap:3px}
.iv-pill img{flex:none}
@media (prefers-reduced-motion: reduce){.iv-win,.iv-win.out,.iv-pop,.iv-bob,.iv.m .iv-bob,.iv-hop,.iv-t .ck.pop,.iv-bgs .in{animation:none!important}.iv-ln.go,.iv-t,.iv-bn,.iv-fav,.iv-slot .bx{transition:none}}
/* 겹쳐 뜨는 창(배지 · 아이콘 · 유물)이 쓰는 움직임 · 기본 카드 격자 — 이 창이 열려 있는 동안 싣는다 */
@keyframes tierIn{from{opacity:0;transform:translateY(16px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}
.pop-anim{animation:tierIn .32s cubic-bezier(.16,1,.3,1)}
.pop-anim.pop-out{animation:uxOutDown .22s cubic-bezier(.4,0,1,1) forwards;pointer-events:none}
@media (width >= 40rem){.pop-anim.pop-out{animation:uxOut .18s cubic-bezier(.4,0,1,1) forwards}}
@media (prefers-reduced-motion: reduce){.pop-anim,.pop-anim.pop-out{animation:none}}
.lux-grid-bg-dark{background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);background-size:46px 46px;-webkit-mask-image:radial-gradient(ellipse 90% 70% at 30% 0%,black 30%,transparent 100%);mask-image:radial-gradient(ellipse 90% 70% at 30% 0%,black 30%,transparent 100%)}
.pop-scroll{scrollbar-gutter:stable;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.22) transparent}
`;
