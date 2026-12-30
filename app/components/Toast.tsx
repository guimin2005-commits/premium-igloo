"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ICON_PATHS } from "./Icons";

// 📌 알림 토스트 한 벌 — LEVEL · ARCTIC 이 같이 쓴다.
//    2026-11-14 운영자 "LEVLE 탭 알림 토스트 UI로 변경 · 자연스러운 애니메이션까지 · 인앤아웃 애니메이션을 확실히" → 시안 "굿",
//    ARCTIC 지금/개선 시안 → "개선 방향으로 진행" (.claude/mockups/toast)
//    흰 판 + 왼쪽 종류 동그라미 + 아래 남은 시간 줄.
//      들어옴: 자리가 열리며(높이 0 → 제 높이) 위에서 내려와 살짝 튕기며 멈춘다
//      나감: 위로 들리며 흐려지고, 자리가 닫혀 아래 알림이 부드럽게 올라온다
//    알림은 쌓인다(최대 4장 — 넘치면 오래된 장부터 나감). 누르면 바로 닫힌다.
//    저장소는 이 모듈 하나 — 어느 화면 · 카드에서 불러도 같은 줄에 쌓인다(ARCTIC 은 layout 의 <Toaster />, LEVEL 은 제 자리의 <ToastItems />)
export type ToastKind = "ok" | "err" | "info" | "cart" | "heart";
// 📌 2026-11-14 action — 스낵바처럼 오른쪽에 단추 하나(장바구니 삭제 → 「되돌리기」). 누르면 그 일을 하고 바로 닫힌다. 단추가 있으면 조금 더 오래(5초) 떠 있다
export type ToastAction = { label: string; onClick: () => void };
type Item = { id: number; msg: string; kind: ToastKind; ms: number; strong?: string; action?: ToastAction; out?: boolean };

const OUT_MS = 420; // 나감(0.26s) + 자리 닫힘(0.1s 늦게 0.3s) — 이 뒤에 목록에서 뺀다
const MAX = 4;
const NONE: Item[] = [];
let items: Item[] = NONE;
let seq = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const sub = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };

export function dismissToast(id: number) {
  if (!items.some((t) => t.id === id && !t.out)) return;
  items = items.map((t) => (t.id === id ? { ...t, out: true } : t));
  emit();
  setTimeout(() => { items = items.filter((t) => t.id !== id); emit(); }, OUT_MS);
}

// kind — ok(보상 · 성공, 빨강 체크) · err(실패 · 막힘, 먹 느낌표) · info(그 밖, 회색 번개) · cart(담기, 먹 장바구니) · heart(찜, 빨강 하트)
// strong — 굵게 보일 부분(상품 이름 등). 없으면 숫자 덩어리(+15,000 XP · Lv.12 · 3개)를 굵게
export function toast(msg: string, kind: ToastKind = "info", opt: { ms?: number; strong?: string; action?: ToastAction } = {}) {
  if (!msg || typeof window === "undefined") return 0;
  // 같은 문구가 떠 있으면 그 장을 내보내고 새로 — 같은 줄이 두 장 쌓이지 않게
  for (const t of items) if (!t.out && t.msg === msg) dismissToast(t.id);
  const live = items.filter((t) => !t.out);
  for (const t of live.slice(0, Math.max(0, live.length - (MAX - 1)))) dismissToast(t.id);
  const id = ++seq, ms = opt.ms ?? (opt.action ? 5000 : 2600);
  items = [...items, { id, msg, kind, ms, strong: opt.strong, action: opt.action }];
  emit();
  setTimeout(() => dismissToast(id), ms);
  return id;
}

// 문구로 종류 짐작 — 실패 · 막힘 문장은 err
export const toastKindOf = (msg: string): ToastKind => (/못했|못 |실패|오류|없습니다|부족|이미 /.test(msg) ? "err" : "info");

const TIME: Record<ToastKind, string> = { ok: "#e91e3f", heart: "#e91e3f", err: "#131313", cart: "#131313", info: "#d6d6d6" };

function KindIcon({ kind }: { kind: ToastKind }) {
  if (kind === "ok") return (
    <span className="ui-toast-ic" style={{ background: "#e91e3f" }}>
      <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
    </span>
  );
  if (kind === "heart") return (
    <span className="ui-toast-ic" style={{ background: "#e91e3f" }}>
      <svg viewBox="0 0 24 24" fill="#fff"><path d={ICON_PATHS.heart} /></svg>
    </span>
  );
  if (kind === "cart") return (
    <span className="ui-toast-ic" style={{ background: "#131313" }}>
      <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d={ICON_PATHS.cart} /></svg>
    </span>
  );
  if (kind === "err") return (
    <span className="ui-toast-ic" style={{ background: "#131313" }}>
      <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round"><path d="M12 6.5v7" /><path d="M12 17.6v.1" /></svg>
    </span>
  );
  return (
    <span className="ui-toast-ic" style={{ background: "#f2f2f2" }}>
      <svg viewBox="0 0 24 24" fill="#131313"><path d="M13.2 2.8 5.5 13.4h5.3l-1.1 7.8 7.8-10.7h-5.4z" /></svg>
    </span>
  );
}

const NUM = /([+\-−]?\d[\d,]*(?:\.\d+)?\s?(?:패스 XP|XP|빙옥|개|일|%)?|Lv\.\s?\d+)/;
function ToastText({ t }: { t: Item }) {
  const red = t.kind === "ok";
  if (t.strong && t.msg.includes(t.strong)) {
    const i = t.msg.indexOf(t.strong);
    return <>{t.msg.slice(0, i)}<b>{t.strong}</b>{t.msg.slice(i + t.strong.length)}</>;
  }
  return <>{t.msg.split(NUM).map((s, i) => (i % 2 ? <b key={i} style={red ? { color: "#e91e3f" } : undefined}>{s}</b> : s))}</>;
}

const CSS = `
.ui-toast-slot{display:grid;grid-template-rows:0fr;animation:uiToastOpen .34s cubic-bezier(.2,.8,.2,1) forwards}
.ui-toast-slot>div{min-height:0}
.ui-toast-slot.is-out{grid-template-rows:1fr;animation:uiToastClose .3s cubic-bezier(.4,0,.2,1) .1s forwards}
@keyframes uiToastOpen{to{grid-template-rows:1fr}}
@keyframes uiToastClose{from{grid-template-rows:1fr}to{grid-template-rows:0fr}}
.ui-toast{margin-bottom:8px;position:relative;display:flex;align-items:center;gap:10px;min-width:220px;max-width:420px;padding:11px 16px 13px 11px;border-radius:14px;background:#fff;color:#131313;text-align:left;
  box-shadow:0 0 0 1px rgba(0,0,0,.07),0 14px 30px -14px rgba(0,0,0,.28);overflow:hidden;cursor:pointer;pointer-events:auto;animation:uiToastIn .5s cubic-bezier(.34,1.45,.64,1) both}
.ui-toast-slot.is-out .ui-toast{animation:uiToastOut .26s cubic-bezier(.4,0,1,1) forwards;pointer-events:none}
@keyframes uiToastIn{0%{opacity:0;transform:translateY(-18px) scale(.94)}60%{opacity:1}100%{opacity:1;transform:none}}
@keyframes uiToastOut{to{opacity:0;transform:translateY(-12px) scale(.96)}}
.ui-toast-ic{flex:none;width:26px;height:26px;border-radius:9999px;display:flex;align-items:center;justify-content:center}
.ui-toast-ic svg{width:15px;height:15px}
.ui-toast-tx{font-size:13px;font-weight:800;line-height:1.35;letter-spacing:-.01em;font-variant-numeric:tabular-nums;word-break:keep-all;overflow-wrap:anywhere}
.ui-toast-tx b{font-weight:900}
.ui-toast-act{flex:none;margin-left:4px;height:28px;padding:0 11px;border-radius:9999px;background:#fff1f3;color:#e91e3f;font-size:12px;font-weight:900;letter-spacing:-.01em;cursor:pointer;transition:background-color .15s}
.ui-toast-act:hover{background:#ffe1e6}
.ui-toast-time{position:absolute;left:0;right:0;bottom:0;height:2px;transform-origin:left;animation:uiToastTime linear forwards}
@keyframes uiToastTime{from{transform:scaleX(1)}to{transform:scaleX(0)}}
@media (max-width:420px){.ui-toast{min-width:0}}
@media (prefers-reduced-motion:reduce){.ui-toast-slot,.ui-toast-slot.is-out,.ui-toast,.ui-toast-slot.is-out .ui-toast{animation-duration:.01s}}
`;

// 쌓인 알림만 — 자리(fixed 줄)는 부르는 쪽이 정한다(LEVEL 은 업적 알림과 한 줄)
export function ToastItems() {
  const list = useSyncExternalStore(sub, () => items, () => NONE);
  return (
    <>
      <style href="ui-toast" precedence="default">{CSS}</style>
      {list.map((t) => (
        <div key={t.id} className={`ui-toast-slot${t.out ? " is-out" : ""}`}>
          <div>
            <div className="ui-toast" onClick={() => dismissToast(t.id)}>
              <KindIcon kind={t.kind} />
              <p className="ui-toast-tx"><ToastText t={t} /></p>
              {t.action && (<button type="button" className="ui-toast-act" onClick={(e) => { e.stopPropagation(); t.action?.onClick(); dismissToast(t.id); }}>{t.action.label}</button>)}
              <span aria-hidden className="ui-toast-time" style={{ background: TIME[t.kind], animationDuration: `${t.ms}ms` }} />
            </div>
          </div>
        </div>
      ))}
    </>
  );
}

// 위 가운데 한 줄 — body 로 뺀다(카드 @container · transform 이 fixed 기준을 바꾸지 않게)
export function Toaster({ className = "top-20" }: { className?: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(true), []);
  if (!on) return null;
  return createPortal(
    <div role="status" aria-live="polite" className={`fixed left-1/2 -translate-x-1/2 z-[150] w-max max-w-[calc(100vw-32px)] flex flex-col items-center pointer-events-none ${className}`}>
      <ToastItems />
    </div>,
    document.body
  );
}
