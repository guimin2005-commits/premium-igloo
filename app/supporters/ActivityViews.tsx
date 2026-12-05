"use client";

import React, { useEffect, useRef, useState } from "react";
import { tone, BLUE, fmtDate, type Post } from "./NoticeDetail";

// 📌 2026-11-07 서포터즈 「홈」 · 「활동」 — 운영자 시안(상자 없음, 흰 바탕에 글자 크기와 여백으로만 나눈다).
//    📌 2026-11-10 홈 = 서버 일정 달력(관리자가 쓴 일정) — 시안 home v2: PC 는 [달력 | 오른쪽 440px(고른 날 + 예정)],
//       그 아래 같은 두 칸에 [공지 | 평가 + 제재]. 폰은 위에서 아래로 한 줄씩(아래 창 없이 그 자리에).
//       내 활동 숫자는 「활동」 탭이 맡는다.
//    「제재」 탭 = 관리자가 쓴 제재 기록(공개한 것만).
//    활동 = 채팅 | 음성 + 이번 달 | 지난 달, PC 는 한 판에 전부, 폰은 항목 탭으로 하나씩.

// 📌 2026-12-05 점수 내역 — /api/supporters/me 의 sheet(lib/supporterScore.js sheetOf). 평가표 전 줄은 null
export type EvalSheet = {
  activeDays: number | null;
  monthDays: number;
  chat: { value: number; goal: number; pts: number };
  voice: { value: number; goal: number; pts: number };
  care: { level: string; pts: number };
  event: { n: number; pts: number };
  notice: { acked: number; total: number; pts: number };
  manner: { pts: number };
  base: number;
  report: { n: number; pts: number };
  adjust: { pts: number; note: string };
  sanction: { warns: number; timeouts: number; removed: boolean; pts: number };
  total: number | null;
};
export type EvalRow = {
  month: string;
  grade?: string;
  xp?: number;
  point?: number;
  note?: string;
  status: "draft" | "paid";
  paidAt?: string | null;
  sheet?: EvalSheet | null;
};
export type MeData = {
  month: string;
  activity: { chatCount: number; voiceMin: number };
  prev: { month: string; chatCount: number; voiceMin: number };
  voiceSeasonSec: number;
  daily?: { day: number; chat: number; voiceMin: number }[];
  goals: { chat: number; voiceMin: number };
  baseXp: number;
  evals: EvalRow[];
};
type NameValue = { name: string; v: number };
export type DetailDay = {
  day: number;
  chat: number;
  reply: number;
  react: number;
  chatXp: number;
  voiceMin: number;
  join: number;
  avgN: number;
  voiceXp: number;
  xp: number;
  hours: number[] | null;
  chatCh: NameValue[];
  voiceCh: NameValue[];
};
export type ActivityDetail = {
  month: string;
  days: number;
  chat: { total: number; reply: number; replied: number; react: number; reacted: number; mention: number; cmd: number; xp: number; hours: number[]; week: number[]; channels: NameValue[] };
  voice: { min: number; join: number; avgN: number; liveMin: number; xp: number; hours: number[]; week: number[]; channels: NameValue[] };
  daily: DetailDay[];
};

// 서버 일정 · 제재 — /api/supporters/schedule · /api/supporters/sanctions 응답 그대로
export type ScheduleKind = "sup" | "ev" | "hot" | "srv";
export type ScheduleItem = { id: string; title: string; kind: ScheduleKind; start: string; end: string; time: string; memo: string };
export type ScheduleData = { month: string; today: string; items: ScheduleItem[]; upcoming: ScheduleItem[] };
export type SanctionAction = "warn" | "timeout" | "kick" | "ban";
export type SanctionItem = {
  id: string;
  name: string;
  targetId: string;
  action: SanctionAction;
  label: string;
  from: string;
  until: string | null;
  reason: string;
  status: "on" | "off";
  avatar: string;
};
export type NoticePost = Post & { isPinned?: boolean };

const WD = ["일", "월", "화", "수", "목", "금", "토"];
const pad = (n: number) => String(n).padStart(2, "0");
const num = (n: number) => Number(n || 0).toLocaleString();
export const monthNum = (key: string) => +String(key || "").split("-")[1] || 0;
export const shortDate = (v?: string | null) => fmtDate(v).slice(5);

type Part = { n: number | string; u?: string };
export const hmParts = (min: number): Part[] => {
  const m = Math.max(0, Math.round(min || 0));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return [{ n: r, u: "분" }];
  return r ? [{ n: h, u: "시간" }, { n: r, u: "분" }] : [{ n: h, u: "시간" }];
};
export const fmtHm = (min: number) => hmParts(min).map((p) => `${typeof p.n === "number" ? p.n.toLocaleString() : p.n}${p.u}`).join(" ");
const weekdayOf = (month: string, day: number) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).getUTCDay();
};
const dayLabel = (month: string, day: number) => `${pad(monthNum(month))}.${pad(day)} ${WD[weekdayOf(month, day)]}`;
const daysInMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
// 이번 달이면 오늘(KST) 날짜, 지난 달이면 말일 — 평균 · 표 · 앞날 칸의 기준
const todayOf = (month: string) => {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 7) === month ? kst.getUTCDate() : daysInMonth(month);
};
const isCurrent = (month: string) => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 7) === month;

// ⚠️ 그리드는 여기서만 — 이 Tailwind 는 grid-cols-[...] 임의 값을 안 먹는다
//    sp-tabs = 탭 여섯 개가 360 · 320 폰에서도 한 줄에 들도록 화면 폭으로만 간격을 줄인다(탭과 무관한 값이라 탭 줄은 안 움직인다)
export const SP_CSS = `
.sp-tabs{column-gap:clamp(8px,calc((100vw - 271px) / 5),20px)}
@media (min-width:768px){.sp-tabs{column-gap:20px}}
.sp-two{display:grid;grid-template-columns:minmax(0,1fr);row-gap:34px}
.sp-charts{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);column-gap:48px}
.sp-lists{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);column-gap:56px;align-items:start}
.sp-kv{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:22px}
@media (max-width:359px){.sp-kv{grid-template-columns:minmax(0,1fr)}}
.sp-eval{display:grid;grid-template-columns:50px minmax(0,1fr) auto;column-gap:12px}
.sp-gc{display:grid;grid-template-columns:minmax(0,1fr);row-gap:26px}
.sp-gc-b{margin-top:34px;row-gap:34px}
.sp-wh{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));text-align:center;padding-bottom:6px}
.sp-wk{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-template-rows:44px repeat(var(--lanes,2),4px);row-gap:4px;padding-bottom:8px}
.sp-dn{grid-row:1;display:flex;align-items:center;justify-content:center;min-width:0}
.sp-dn>*{display:block;width:36px;height:36px;border-radius:50%;text-align:center;line-height:36px;font-size:16px;font-weight:800;font-variant-numeric:tabular-nums}
.sp-ln{display:block;height:4px;min-width:0}
.sp-sr{display:grid;grid-template-columns:120px 120px minmax(0,1fr) 210px 64px;align-items:center;column-gap:16px;padding:15px 0}
@media (max-width:767px){.sp-nr-x{display:none}}
@media (min-width:768px){
  .sp-two{grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:56px;row-gap:0;align-items:start}
  .sp-eval{grid-template-columns:120px minmax(0,1fr) minmax(0,1fr);column-gap:20px}
  .sp-wk{grid-template-rows:56px repeat(var(--lanes,2),4px);padding-bottom:12px}
  .sp-dn>*{width:44px;height:44px;line-height:44px;font-size:17px}
}
@media (min-width:1024px){
  .sp-gc{grid-template-columns:minmax(0,1fr) 380px;column-gap:56px;row-gap:0;align-items:start}
  .sp-gc-b{margin-top:72px}
}
@media (min-width:1280px){.sp-gc{grid-template-columns:minmax(0,1fr) 440px;column-gap:80px}}
@keyframes spMoN{from{opacity:0;transform:translateX(28px)}}
@keyframes spMoP{from{opacity:0;transform:translateX(-28px)}}
.sp-mo-n{animation:spMoN .2s cubic-bezier(.2,.8,.2,1)}
.sp-mo-p{animation:spMoP .2s cubic-bezier(.2,.8,.2,1)}
.sp-fold{display:grid;grid-template-rows:0fr;transition:grid-template-rows .22s cubic-bezier(.2,.8,.2,1)}
.sp-fold.on{grid-template-rows:1fr}
.sp-fold>div{min-height:0;overflow:hidden}
@keyframes spStamp{0%{opacity:0;transform:rotate(-10deg) scale(1.7)}62%{opacity:1;transform:rotate(-10deg) scale(.93)}100%{opacity:1;transform:rotate(-10deg) scale(1)}}
.sp-stamp{transform:rotate(-10deg);animation:spStamp .38s cubic-bezier(.2,.8,.2,1) .18s both}
@keyframes spPrint{0%{transform:translateY(-100%)}99%,100%{transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){.sp-mo-n,.sp-mo-p,.sp-stamp{animation:none}.sp-fold{transition:none}}
`;
// 📌 2026-11-14 움직임 — sp-mo-n · sp-mo-p: 달을 넘긴 방향(다음 달은 오른쪽에서, 이전 달은 왼쪽에서)으로 달력 칸이 짧게 밀려 들어온다.
//    sp-fold: 펼침 칸이 높이가 늘며 열린다(지난 평가). 움직임 줄이기면 다 꺼진다
//    📌 2026-12-05 sp-stamp: 평가 영수증(EvalReceipt) 합계 줄 도장이 한 번 찍히듯 내려앉는다
//    spPrint: 영수증 종이가 출력구에서 내려온다(EvalReceipt 가 종이 길이로 시간 · steps 칸 수를 붙인다 — ⚠ 끝 값을 99% 에도: steps 끝 단 멈춤)

// 숫자는 크게, 단위는 작게 같은 기준선에
const Num = ({ parts, cls, unit }: { parts: Part[]; cls: string; unit: string }) => (
  <p className={`font-black tracking-[-0.03em] leading-none tabular-nums whitespace-nowrap text-[#131313] ${cls}`}>
    {parts.map((p, i) => (
      <React.Fragment key={i}>
        {i > 0 ? " " : ""}
        {typeof p.n === "number" ? p.n.toLocaleString() : p.n}
        {p.u ? <small className={`ml-[3px] font-extrabold text-[#a3a3a3] tracking-normal ${unit}`}>{p.u}</small> : null}
      </React.Fragment>
    ))}
  </p>
);

const Retry = ({ onClick }: { onClick: () => void }) => (
  <div className="py-10 text-center">
    <p className="text-sm font-bold text-[#131313]">불러오지 못했습니다</p>
    <button
      type="button"
      onClick={() => { tone(); onClick(); }}
      className="mt-5 inline-flex items-center h-9 px-4 rounded-full bg-black/[0.04] hover:bg-black/[0.08] text-[12px] font-bold text-[#5a5a5a] hover:text-[#131313] transition-colors outline-none"
    >
      다시 시도
    </button>
  </div>
);

// ═══════════ 홈 — 서버 일정 ═══════════

// 종류 — 순서 · 색 고정(관리 화면과 같은 넷)
const KINDS: { id: ScheduleKind; name: string; color: string }[] = [
  { id: "sup", name: "서포터즈", color: BLUE },
  { id: "ev", name: "이벤트", color: "#e91e3f" },
  { id: "hot", name: "핫타임", color: "#e8890c" },
  { id: "srv", name: "서버", color: "#131313" },
];
const kindOf = (k: string) => KINDS.find((x) => x.id === k) || KINDS[0];

// 날짜 키 "YYYY-MM-DD" 는 KST 달력 날짜 — 계산은 UTC 자정으로만 해서 시간대가 끼지 않게 한다
const DAY_MS = 86400000;
const KST_MS = 9 * 60 * 60 * 1000;
const utcOf = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d || 1);
};
const addDays = (key: string, n: number) => new Date(utcOf(key) + n * DAY_MS).toISOString().slice(0, 10);
const diffDays = (from: string, to: string) => Math.round((utcOf(to) - utcOf(from)) / DAY_MS);
const wdOfKey = (key: string) => new Date(utcOf(key)).getUTCDay();
const mdOf = (key: string) => `${key.slice(5, 7)}.${key.slice(8, 10)}`;
const dayName = (key: string) => `${mdOf(key)} ${WD[wdOfKey(key)]}`;
const shiftMonth = (month: string, delta: number) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
};
const monthDiff = (a: string, b: string) => {
  const [ay, am] = a.split("-").map(Number);
  const [by, bm] = b.split("-").map(Number);
  return (by - ay) * 12 + (bm - am);
};
const todayKST = () => new Date(Date.now() + KST_MS).toISOString().slice(0, 10);
const MONTH_SPAN = 12; // 이번 달 앞뒤로 넘겨 볼 수 있는 달 수

// 일요일부터 — 앞뒤 칸은 이웃 달 날짜
const weeksOf = (month: string) => {
  const first = `${month}-01`;
  const lead = wdOfKey(first);
  const rows = Math.ceil((lead + daysInMonth(month)) / 7);
  const start = addDays(first, -lead);
  return Array.from({ length: rows }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(start, w * 7 + i)));
};

// 한 주의 선 — 이 달 날짜 안에서만 긋고, 그 주 안에서 시작 · 끝나는 쪽만 둥글게(이어지는 쪽은 칸 끝까지)
type Lane = { it: ScheduleItem; c0: number; c1: number; lane: number; sh: boolean; eh: boolean };
const lanesOf = (week: string[], month: string, items: ScheduleItem[]): Lane[] => {
  const inMonth = week.filter((k) => k.startsWith(month));
  if (!inMonth.length) return [];
  const a = inMonth[0];
  const b = inMonth[inMonth.length - 1];
  const off = week.indexOf(a);
  const order = (k: string) => KINDS.findIndex((x) => x.id === k);
  const its: Lane[] = items
    .filter((e) => e.start <= b && e.end >= a)
    .map((e) => ({
      it: e,
      c0: off + diffDays(a, e.start > a ? e.start : a),
      c1: off + diffDays(a, e.end < b ? e.end : b),
      lane: 0,
      sh: e.start >= a,
      eh: e.end <= b,
    }));
  its.sort((x, y) => x.c0 - y.c0 || y.c1 - y.c0 - (x.c1 - x.c0) || order(x.it.kind) - order(y.it.kind));
  const lanes: Lane[][] = [];
  for (const l of its) {
    let i = 0;
    while ((lanes[i] || []).some((o) => !(l.c1 < o.c0 || l.c0 > o.c1))) i++;
    if (!lanes[i]) lanes[i] = [];
    lanes[i].push(l);
    l.lane = i;
  }
  return its;
};

// 제재 기간 — KST 로 읽는다. 올해가 아니면 연도를 붙인다
const kstOf = (iso: string | null) => {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (isNaN(t)) return null;
  const s = new Date(t + KST_MS).toISOString();
  return { key: s.slice(0, 10), hm: s.slice(11, 16) };
};
const dateOf = (key: string) => (key.slice(0, 4) === todayKST().slice(0, 4) ? mdOf(key) : `${key.slice(0, 4)}.${mdOf(key)}`);
const periodOf = (s: SanctionItem, withTime: boolean) => {
  const a = kstOf(s.from);
  const b = kstOf(s.until);
  if (!a) return "";
  if (!b) return dateOf(a.key);
  return withTime ? `${dateOf(a.key)} ${a.hm} ~ ${dateOf(b.key)} ${b.hm}` : `${dateOf(a.key)} ~ ${dateOf(b.key)}`;
};
const actionColor = (a: SanctionAction) => (a === "timeout" || a === "ban" ? "#e91e3f" : "#5a5a5a");
const StatusText = ({ s, cls }: { s: SanctionItem; cls: string }) => (
  <span className={`whitespace-nowrap font-black ${cls}`} style={{ color: s.status === "on" ? BLUE : "#a3a3a3" }}>
    {s.status === "on" ? "진행 중" : "종료"}
  </span>
);

const H3 = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <h3 className={`mb-3 text-[19px] md:text-[21px] font-black tracking-[-0.02em] text-[#131313] ${className}`}>{children}</h3>
);
const None = ({ children = "없음" }: { children?: React.ReactNode }) => <p className="py-2.5 text-[14px] font-bold text-[#a3a3a3]">{children}</p>;
const Pulse = ({ rows = 2 }: { rows?: number }) => (
  <div>
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className={`h-11 my-1.5 rounded-lg animate-pulse ${i % 2 ? "bg-black/[0.03]" : "bg-black/[0.045]"}`} />
    ))}
  </div>
);

const Chevron = ({ dir }: { dir: "l" | "r" }) => (
  <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d={dir === "l" ? "M12.5 4.5 7 10l5.5 5.5" : "M7.5 4.5 13 10l-5.5 5.5"} />
  </svg>
);
const PinIcon = () => (
  <svg role="img" aria-label="고정" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#8a8a8a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 -mx-1">
    <path d="M15 4.5l-4 4l-4 1.5l-1.5 1.5l7 7l1.5-1.5l1.5-4l4-4" />
    <path d="M9 15l-4.5 4.5" />
    <path d="M14.5 4l5.5 5.5" />
  </svg>
);

// 제재 대상 사진 — 없거나 못 불러오면 이름 첫 글자
const Avatar = ({ src, name }: { src: string; name: string }) => {
  const [bad, setBad] = useState(false);
  if (!src || bad) {
    return (
      <span className="w-9 h-9 rounded-full bg-[#3b4150] flex items-center justify-center text-[15px] font-black text-white/70">
        {String(name || "?").slice(0, 1)}
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" onError={() => setBad(true)} className="w-9 h-9 rounded-full object-cover bg-[#ededed]" />;
};

const NavButton = ({ dir, disabled, onClick }: { dir: "l" | "r"; disabled: boolean; onClick: () => void }) => (
  <button
    type="button"
    aria-label={dir === "l" ? "이전 달" : "다음 달"}
    disabled={disabled}
    onClick={onClick}
    className="w-[34px] h-[34px] rounded-full flex items-center justify-center text-[#131313] enabled:hover:bg-[#f4f4f5] transition-colors outline-none disabled:opacity-25 disabled:cursor-default"
  >
    <Chevron dir={dir} />
  </button>
);

const ScheduleCalendar = ({ month, dir, items, today, sel, stale, canPrev, canNext, onPrev, onNext, onPick }: {
  month: string;
  dir: number; // 마지막으로 넘긴 방향 — 1 다음 달 · -1 이전 달 · 0 처음(움직임 없음)
  items: ScheduleItem[];
  today: string;
  sel: string;
  stale: boolean;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onPick: (key: string) => void;
}) => {
  const [y, m] = month.split("-").map(Number);
  const weeks = weeksOf(month);
  const laned = weeks.map((wk) => lanesOf(wk, month, items));
  // 선 칸 수는 달 전체에서 하나로 — 주마다 높이가 달라지지 않게(두 줄 기본, 많아도 세 줄)
  const lanes = Math.min(3, Math.max(2, ...laned.map((ls) => ls.reduce((n, l) => Math.max(n, l.lane + 1), 0))));
  const vars = { "--lanes": lanes } as React.CSSProperties;
  return (
    <div>
      <div className="flex items-center justify-between mb-[18px]">
        <div className="flex items-baseline gap-2.5 tabular-nums">
          <h2 className="text-[36px] font-black tracking-[-0.03em] leading-none text-[#131313]">{m}월</h2>
          <span className="text-[16px] font-black text-[#a3a3a3]">{y}</span>
        </div>
        <div className="flex items-center gap-0.5">
          <NavButton dir="l" disabled={!canPrev} onClick={onPrev} />
          <NavButton dir="r" disabled={!canNext} onClick={onNext} />
        </div>
      </div>
      <div className="sp-wh text-[12px] font-extrabold text-[#a3a3a3]">
        {WD.map((w, i) => (
          <span key={w} className={i === 0 ? "text-[#e91e3f]" : ""}>{w}</span>
        ))}
      </div>
      {/* 달마다 새로 그려(key) 넘긴 방향으로 밀려 들어온다 — 밀리는 동안 옆으로 삐져나가지 않게 바깥을 자른다 */}
      <div className="overflow-hidden">
      <div key={month} className={`transition-opacity ${stale ? "opacity-40" : ""} ${dir > 0 ? "sp-mo-n" : dir < 0 ? "sp-mo-p" : ""}`}>
        {weeks.map((wk, wi) => (
          <div key={wk[0]} className="sp-wk" style={vars}>
            {wk.map((key, i) => {
              const d = Number(key.slice(8, 10));
              if (!key.startsWith(month)) {
                return (
                  <span key={key} className="sp-dn" style={{ gridColumn: i + 1 }}>
                    <b aria-hidden style={{ color: "#dcdce0" }}>{d}</b>
                  </span>
                );
              }
              const picked = key === sel;
              const color = picked ? "#fff" : i === 0 ? "#e91e3f" : key < today ? "#a3a3a3" : "#131313";
              return (
                <span key={key} className="sp-dn" style={{ gridColumn: i + 1 }}>
                  <button
                    type="button"
                    aria-pressed={picked}
                    aria-label={`${m}월 ${d}일`}
                    onClick={() => onPick(key)}
                    className={`outline-none transition-colors ${picked ? "" : "hover:bg-[#f4f4f5]"}`}
                    style={{
                      color,
                      background: picked ? "#131313" : undefined,
                      boxShadow: key === today && !picked ? "inset 0 0 0 2px #131313" : undefined,
                    }}
                  >
                    {d}
                  </button>
                </span>
              );
            })}
            {laned[wi]
              .filter((l) => l.lane < 3)
              .map((l) => (
                <i
                  key={l.it.id}
                  aria-hidden
                  className="sp-ln"
                  style={{
                    gridColumn: `${l.c0 + 1} / span ${l.c1 - l.c0 + 1}`,
                    gridRow: l.lane + 2,
                    background: kindOf(l.it.kind).color,
                    marginLeft: l.sh ? 10 : 0,
                    marginRight: l.eh ? 10 : 0,
                    borderRadius: `${l.sh ? 3 : 0}px ${l.eh ? 3 : 0}px ${l.eh ? 3 : 0}px ${l.sh ? 3 : 0}px`,
                    opacity: l.it.end < today ? 0.38 : 1,
                  }}
                />
              ))}
          </div>
        ))}
      </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3 text-[13px] font-extrabold text-[#5a5a5a]">
        {KINDS.map((k) => (
          <span key={k.id} className="flex items-center gap-1.5">
            <i className="w-2 h-2 rounded-full" style={{ background: k.color }} />
            {k.name}
          </span>
        ))}
      </div>
    </div>
  );
};

// 고른 날 — 오늘 · D-n(앞날) · 지난 날은 비움
const DayPanel = ({ day, today, items, failed, onRetry }: {
  day: string;
  today: string;
  items: ScheduleItem[] | null;
  failed: boolean;
  onRetry: () => void;
}) => {
  const dd = day === today ? "오늘" : day > today ? `D-${diffDays(today, day)}` : "";
  const list = items ? items.filter((e) => e.start <= day && e.end >= day) : null;
  return (
    <>
      <div className="flex items-baseline justify-between gap-3 mb-2">
        <h3 className="text-[24px] font-black tracking-[-0.02em] tabular-nums text-[#131313]">{dayName(day)}</h3>
        {dd && <span className="shrink-0 text-[13px] font-black tabular-nums" style={{ color: BLUE }}>{dd}</span>}
      </div>
      {list ? (
        list.length ? (
          list.map((e) => {
            const k = kindOf(e.kind);
            return (
              <div key={e.id} className="grid py-2.5" style={{ gridTemplateColumns: "4px minmax(0,1fr)", columnGap: 14 }}>
                <i className="rounded-[2px]" style={{ background: k.color }} />
                <div className="min-w-0">
                  <p className="text-[18px] font-black tracking-[-0.02em] text-[#131313] break-keep [overflow-wrap:anywhere]">{e.title}</p>
                  <p className="mt-1 flex flex-wrap gap-x-2.5 text-[13.5px] font-extrabold text-[#8a8a8a] tabular-nums">
                    {e.start !== e.end && <span>{mdOf(e.start)} ~ {mdOf(e.end)}</span>}
                    {e.time && <span>{e.time}</span>}
                    <span>{k.name}</span>
                  </p>
                  {e.memo && <p className="mt-1.5 text-[14px] font-bold text-[#5a5a5a] break-keep [overflow-wrap:anywhere]">{e.memo}</p>}
                </div>
              </div>
            );
          })
        ) : (
          <None>일정 없음</None>
        )
      ) : failed ? (
        <Retry onClick={onRetry} />
      ) : (
        <Pulse rows={2} />
      )}
    </>
  );
};

// 예정 한 줄 — 앞날은 D-n, 오늘 시작은 오늘, 이미 시작한 건 진행 중
const UpcomingRow = ({ e, today, onClick }: { e: ScheduleItem; today: string; onClick: () => void }) => {
  const k = kindOf(e.kind);
  const dd = e.start > today ? `D-${diffDays(today, e.start)}` : e.start === today ? "오늘" : "진행 중";
  const sub = e.time || (e.start !== e.end ? `~ ${mdOf(e.end)}` : "");
  return (
    <button type="button" onClick={onClick} className="group w-full flex items-center gap-2.5 py-2.5 text-left tabular-nums outline-none text-[14.5px] md:text-[15px]">
      <span className="w-[68px] shrink-0 text-[13px] font-extrabold text-[#8a8a8a]">{dayName(e.start)}</span>
      <i className="shrink-0 w-[7px] h-[7px] rounded-full" style={{ background: k.color }} />
      <b className="min-w-0 truncate font-extrabold text-[#131313] transition-colors group-hover:text-[#e91e3f]">{e.title}</b>
      {sub && <em className="shrink-0 not-italic text-[13px] font-extrabold text-[#a3a3a3]">{sub}</em>}
      <span className="ml-auto shrink-0 pl-2 text-[13px] font-black" style={{ color: e.start > today ? "#a3a3a3" : BLUE }}>{dd}</span>
    </button>
  );
};

export function HomeView({
  me, posts, acks, acksReady, isAdmin, openPost, openEvals, openSanctions,
  schedules, scheduleFailed, ensureSchedule, sanctions, sanctionsFailed, retrySanctions,
}: {
  me: MeData;
  posts: NoticePost[];
  acks: Set<string>;
  acksReady: boolean;
  isAdmin: boolean;
  openPost: (id: string) => void;
  openEvals: () => void;
  openSanctions: () => void;
  schedules: Record<string, ScheduleData>;
  scheduleFailed: Record<string, boolean>;
  ensureSchedule: (month: string) => void;
  sanctions: SanctionItem[] | null;
  sanctionsFailed: boolean;
  retrySanctions: () => void;
}) {
  const base = me.month; // 이번 달(KST) — 서버가 준 값
  const [month, setMonth] = useState(base);
  // 직접 고른 날만 담는다. 안 골랐으면 그 달의 오늘(서버 날짜), 오늘이 없는 달은 1일 — 고른 날은 늘 보이는 달 안
  const [picked, setPicked] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // 달을 넘긴 방향 — 달력 칸이 그쪽에서 밀려 들어온다(처음엔 0 = 움직임 없음)
  const [dir, setDir] = useState(0);
  const moveTo = (next: string) => {
    if (next !== month) setDir(next > month ? 1 : -1);
    setMonth(next);
  };

  useEffect(() => { ensureSchedule(base); }, [base, ensureSchedule]);
  useEffect(() => { ensureSchedule(month); }, [month, ensureSchedule]);

  const baseData = schedules[base];
  const today = baseData?.today || schedules[month]?.today || todayKST();
  const sel = picked && picked.startsWith(month) ? picked : today.startsWith(month) ? today : `${month}-01`;

  // 달을 넘기면 그 달 칸을 바로 그리고, 받기 전까지만 흐리게 둔다
  const view = schedules[month];
  const stale = !view && !scheduleFailed[month];
  const span = monthDiff(base, month);

  const goMonth = (delta: number) => {
    const next = shiftMonth(month, delta);
    if (Math.abs(monthDiff(base, next)) > MONTH_SPAN) return;
    tone();
    moveTo(next);
    setPicked(null);
  };
  const pick = (key: string) => {
    tone();
    moveTo(key.slice(0, 7));
    setPicked(key);
  };
  // 예정 한 줄 → 그날을 고른다(이미 시작한 건 오늘). 고른 날이 화면 위로 밀려 있으면 보이게 내린다
  const goTo = (e: ScheduleItem) => {
    const key = e.start < today ? today : e.start;
    tone();
    moveTo(key.slice(0, 7));
    setPicked(key);
    requestAnimationFrame(() => {
      const el = panelRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      if (top < 80) window.scrollBy({ top: top - 96, behavior: "smooth" });
    });
  };

  const selMonth = sel.slice(0, 7);
  const selData = schedules[selMonth];
  const upcoming = baseData ? baseData.upcoming : null;

  // 공지 — 확인 안 한 글 → 고정 글 → 나머지(같은 묶음 안은 최신순 그대로). PC 다섯 줄, 폰 세 줄
  const unreadOf = (p: NoticePost) => !isAdmin && acksReady && !acks.has(p._id);
  const rank = (p: NoticePost) => (unreadOf(p) ? 0 : p.isPinned ? 1 : 2);
  // 관리자는 예약 · 가림 글까지 받으므로 홈에는 서포터즈가 보는 글만
  const live = posts.filter((p) => !p.hidden && !(p.publishAt && new Date(p.publishAt).getTime() > Date.now()));
  const notices = live.sort((a, b) => rank(a) - rank(b)).slice(0, 5);
  const evals = (Array.isArray(me.evals) ? me.evals : []).slice(0, 2);
  const recent = sanctions ? sanctions.slice(0, 3) : null;

  return (
    <>
      <div className="sp-gc">
        <div className="min-w-0">
          <ScheduleCalendar
            month={month}
            dir={dir}
            items={view?.items || []}
            today={today}
            sel={sel}
            stale={stale}
            canPrev={span > -MONTH_SPAN}
            canNext={span < MONTH_SPAN}
            onPrev={() => goMonth(-1)}
            onNext={() => goMonth(1)}
            onPick={pick}
          />
        </div>
        <div className="min-w-0 lg:pt-1.5">
          {/* 고른 날이 바뀌면 일정 칸을 새로 그려 짧게 나타난다(ux-fade) */}
          <div ref={panelRef} key={sel} className="ux-fade">
            <DayPanel day={sel} today={today} items={selData ? selData.items : null} failed={!!scheduleFailed[selMonth]} onRetry={() => ensureSchedule(selMonth)} />
          </div>
          <H3 className="mt-[34px] md:mt-11">예정</H3>
          {upcoming ? (
            upcoming.length ? upcoming.map((e) => <UpcomingRow key={e.id} e={e} today={today} onClick={() => goTo(e)} />) : <None>일정 없음</None>
          ) : scheduleFailed[base] ? (
            // 고른 날이 이번 달이면 위 칸에 이미 다시 시도가 있다 — 하나만 둔다
            selMonth === base ? null : <Retry onClick={() => ensureSchedule(base)} />
          ) : (
            <Pulse rows={3} />
          )}
        </div>
      </div>

      <div className="sp-gc sp-gc-b">
        <section className="min-w-0">
          <H3>공지</H3>
          {notices.length === 0 ? (
            <None />
          ) : (
            notices.map((p, i) => {
              const unread = unreadOf(p);
              const dim = !isAdmin && acksReady && !unread;
              return (
                <button
                  key={p._id}
                  type="button"
                  onClick={() => openPost(p._id)}
                  className={`group w-full flex items-center gap-2.5 md:gap-3 py-[13px] border-b border-[#f0f0f2] text-left tabular-nums outline-none text-[14.5px] md:text-[15.5px] ${i >= 3 ? "sp-nr-x" : ""}`}
                >
                  {unread ? <i aria-label="확인 안 함" className="shrink-0 w-[7px] h-[7px] rounded-full bg-[#e91e3f]" /> : p.isPinned ? <PinIcon /> : <i aria-hidden className="shrink-0 w-[7px] h-[7px]" />}
                  <b className={`min-w-0 truncate font-extrabold transition-colors group-hover:text-[#e91e3f] ${dim ? "text-[#5a5a5a]" : "text-[#131313]"}`}>{p.title}</b>
                  <em className="ml-auto shrink-0 pl-2 not-italic text-[12.5px] font-extrabold text-[#a3a3a3]">{shortDate(p.publishAt || p.createdAt)}</em>
                </button>
              );
            })
          )}
        </section>

        <section className="min-w-0">
          <H3>평가</H3>
          {evals.length === 0 ? (
            <None />
          ) : (
            evals.map((e, i) => {
              const dim = i > 0;
              return (
                <button
                  key={e.month}
                  type="button"
                  onClick={() => { tone(); openEvals(); }}
                  className="group w-full flex items-center gap-2.5 md:gap-3 py-[13px] border-b border-[#f0f0f2] text-left tabular-nums outline-none text-[14.5px] md:text-[15.5px]"
                >
                  <b className={`shrink-0 font-extrabold ${dim ? "text-[#5a5a5a]" : "text-[#131313]"}`}>{monthNum(e.month)}월</b>
                  <strong className="shrink-0 text-[17px] font-black" style={{ color: dim ? "#8a8a8a" : BLUE }}>{e.grade || "—"}</strong>
                  {(e.xp || 0) > 0 && <span className="shrink-0 font-extrabold text-[#131313] whitespace-nowrap">+{num(e.xp || 0)} XP</span>}
                  {(e.point || 0) > 0 && <span className="min-w-0 truncate font-bold text-[#5a5a5a]">+{num(e.point || 0)} 빙옥</span>}
                  <em className="ml-auto shrink-0 pl-2 not-italic text-[12.5px] font-extrabold text-[#a3a3a3]">{e.status === "paid" ? `${shortDate(e.paidAt)} 지급` : "평가 중"}</em>
                </button>
              );
            })
          )}

          <H3 className="mt-[34px] md:mt-11">제재</H3>
          {recent ? (
            recent.length === 0 ? (
              <None>기록 없음</None>
            ) : (
              recent.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => { tone(); openSanctions(); }}
                  className="group w-full grid items-center py-3 border-b border-[#f0f0f2] text-left outline-none"
                  style={{ gridTemplateColumns: "36px minmax(0,1fr) auto", columnGap: 12 }}
                >
                  <Avatar key={s.avatar} src={s.avatar} name={s.name} />
                  <span className="block min-w-0">
                    <span className="flex items-baseline gap-[9px] min-w-0 text-[15.5px]">
                      <b className="min-w-0 truncate font-black text-[#131313] transition-colors group-hover:text-[#e91e3f]">{s.name}</b>
                      <span className="shrink-0 font-extrabold" style={{ color: actionColor(s.action) }}>{s.label}</span>
                    </span>
                    <span className="mt-1 flex gap-[9px] min-w-0 text-[12.5px] font-extrabold text-[#a3a3a3] tabular-nums">
                      <span className="shrink-0">{periodOf(s, false)}</span>
                      <span className="min-w-0 truncate">{s.reason}</span>
                    </span>
                  </span>
                  <StatusText s={s} cls="pl-2 text-[12.5px]" />
                </button>
              ))
            )
          ) : sanctionsFailed ? (
            <Retry onClick={retrySanctions} />
          ) : (
            <Pulse rows={2} />
          )}
        </section>
      </div>
    </>
  );
}

// ═══════════ 제재 ═══════════

// PC 는 한 줄(대상 · 조치 · 사유 · 기간 · 상태), 폰은 두 줄 + 기간
export function SanctionsView({ items, failed, onRetry }: { items: SanctionItem[] | null; failed: boolean; onRetry: () => void }) {
  if (!items) return failed ? <Retry onClick={onRetry} /> : <Pulse rows={3} />;
  if (items.length === 0) return <None>기록 없음</None>;
  return (
    <>
      <div className="hidden md:block">
        {items.map((s) => (
          <div key={s.id} className="sp-sr text-[15px] tabular-nums">
            <b className="min-w-0 truncate font-black text-[#131313]">{s.name}</b>
            <span className="min-w-0 truncate font-extrabold" style={{ color: actionColor(s.action) }}>{s.label}</span>
            <span className="min-w-0 truncate font-semibold text-[#5a5a5a]" title={s.reason}>{s.reason}</span>
            <em className="not-italic text-right text-[13px] font-extrabold text-[#8a8a8a] whitespace-nowrap">{periodOf(s, true)}</em>
            <span className="text-right"><StatusText s={s} cls="text-[12px]" /></span>
          </div>
        ))}
      </div>
      <div className="md:hidden">
        {items.map((s) => (
          <div key={s.id} className="py-[13px] tabular-nums">
            <div className="flex items-baseline justify-between gap-3">
              <b className="min-w-0 truncate text-[16px] font-black text-[#131313]">{s.name}</b>
              <StatusText s={s} cls="shrink-0 text-[12px]" />
            </div>
            <p className="mt-1 flex gap-2.5 min-w-0 text-[14px]">
              <span className="shrink-0 font-extrabold" style={{ color: actionColor(s.action) }}>{s.label}</span>
              <span className="min-w-0 font-semibold text-[#5a5a5a] break-keep [overflow-wrap:anywhere]">{s.reason}</span>
            </p>
            <p className="mt-1 text-[13px] font-extrabold text-[#8a8a8a]">{periodOf(s, true)}</p>
          </div>
        ))}
      </div>
    </>
  );
}

// ═══════════ 활동 ═══════════

// 막대 — 평소엔 가장 큰 막대 값, 가져다 대거나 누르면 그 막대 값
const Bars = ({ vals, h, axis, fmt, today = -1, future = 1e9 }: {
  vals: number[];
  h: number;
  axis: (i: number) => string;
  fmt: (v: number, i: number) => string;
  today?: number;
  future?: number;
}) => {
  const [on, setOn] = useState<number | null>(null);
  const top = Math.max(0, ...vals);
  const max = Math.max(1, top);
  const show = on ?? (top > 0 ? vals.indexOf(top) : -1);
  const n = vals.length;
  return (
    <div className="flex items-end gap-[2px] md:gap-1 mt-[34px] mb-7 md:mt-[26px] md:mb-6" style={{ height: h }} onMouseLeave={() => setOn(null)}>
      {vals.map((v, i) => {
        const pos: React.CSSProperties = i < n * 0.1 ? { left: 0 } : i >= n * 0.85 ? { right: 0 } : { left: "50%", transform: "translateX(-50%)" };
        const color = i >= future ? "#f0f0f2" : !v ? "#ededed" : i === on ? "#2f6f9f" : i === today ? "#131313" : BLUE;
        return (
          <button
            key={i}
            type="button"
            aria-label={fmt(v, i)}
            onMouseEnter={() => setOn(i)}
            onClick={() => { tone(); setOn(i); }}
            className="relative flex-1 min-w-0 h-full flex items-end outline-none"
          >
            <span className="relative block w-full rounded-[3px]" style={{ height: v ? `${Math.max(4, Math.round((v / max) * 100))}%` : 3, background: color }} />
            {/* 📌 값 글자는 막대 위가 아니라 그래프 맨 위 줄에 — 낮은 막대를 고르면 옆의 높은 막대에 가려 잘리던 것(2026-11-10) */}
            {i === show && (
              <b className="absolute z-10 whitespace-nowrap text-[13px] md:text-[12px] font-black tabular-nums text-[#131313] pointer-events-none" style={{ bottom: "calc(100% + 5px)", ...pos }}>{fmt(v, i)}</b>
            )}
            {axis(i) && (
              <em className="absolute left-1/2 -translate-x-1/2 not-italic whitespace-nowrap text-[12px] md:text-[11px] font-extrabold text-[#a3a3a3]" style={{ top: "calc(100% + 7px)" }}>{axis(i)}</em>
            )}
          </button>
        );
      })}
    </div>
  );
};

const Channels = ({ rows, fmt }: { rows: NameValue[]; fmt: (v: number) => string }) => {
  if (!rows.length) return <p className="py-3 text-[14px] font-bold text-[#a3a3a3]">없음</p>;
  const max = Math.max(1, ...rows.map((r) => r.v));
  return (
    <>
      {rows.map((r) => (
        <div key={r.name} className="py-3 md:py-2.5">
          <div className="flex justify-between gap-3 text-[15px] md:text-[14px] font-extrabold tabular-nums">
            <span className="min-w-0 truncate">{r.name}</span>
            <span className="shrink-0 font-black">{fmt(r.v)}</span>
          </div>
          <span className="block mt-2 md:mt-[7px] h-2 md:h-1.5 rounded-full bg-[#ededed] overflow-hidden">
            <span className="block h-full" style={{ width: `${Math.round((r.v / max) * 100)}%`, background: BLUE }} />
          </span>
        </div>
      ))}
    </>
  );
};

const More = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={() => { tone(); onClick(); }} className="block mx-auto mt-2 px-4 py-2 text-[14px] md:text-[13px] font-black text-[#8a8a8a] hover:text-[#131313] transition-colors outline-none">
    더 보기
  </button>
);

export function ActivityView({ me, details, failed, ensureDetail, retryDetail }: {
  me: MeData;
  details: Record<string, ActivityDetail>;
  failed: Record<string, boolean>;
  ensureDetail: (month: string) => void;
  retryDetail: (month: string) => void;
}) {
  const months = [me.month, me.prev?.month].filter(Boolean) as string[];
  const [month, setMonth] = useState(me.month);
  const [mode, setMode] = useState<"chat" | "voice">("chat");
  const [sec, setSec] = useState("일별");
  const [limit, setLimit] = useState(10);

  useEffect(() => { ensureDetail(month); }, [month, ensureDetail]);

  // 달을 바꾸는 동안 앞 달을 흐리게 두어 화면 높이가 튀지 않게 한다
  const last = useRef<ActivityDetail | null>(null);
  const loaded = details[month];
  if (loaded) last.current = loaded;
  const view = loaded || (failed[month] ? null : last.current);
  const stale = !loaded;

  const toggle = (
    <div className="flex items-baseline justify-between mb-5 md:mb-[26px]">
      <div className="flex gap-4 text-[19px] md:text-[18px] font-black tracking-[-0.02em]">
        {([["chat", "채팅"], ["voice", "음성"]] as const).map(([k, t]) => (
          <button key={k} type="button" aria-pressed={mode === k} onClick={() => { if (mode !== k) { tone(); setMode(k); setLimit(10); } }} className={`outline-none transition-colors ${mode === k ? "text-[#131313]" : "text-[#c4c4c4] hover:text-[#8a8a8a]"}`}>{t}</button>
        ))}
      </div>
      <div className="flex gap-3.5 text-[16px] md:text-[15px] font-black tabular-nums">
        {months.map((m) => (
          <button key={m} type="button" aria-pressed={month === m} onClick={() => { if (month !== m) { tone(); setMonth(m); setLimit(10); } }} className={`outline-none transition-colors ${month === m ? "text-[#131313]" : "text-[#c4c4c4] hover:text-[#8a8a8a]"}`}>{monthNum(m)}월</button>
        ))}
      </div>
    </div>
  );

  if (!view) {
    return (
      <>
        {toggle}
        {failed[month] ? <Retry onClick={() => retryDetail(month)} /> : (
          <div>
            <div className="h-24 rounded-lg bg-black/[0.03] animate-pulse" />
            <div className="mt-8 h-56 rounded-lg bg-black/[0.025] animate-pulse" />
          </div>
        )}
      </>
    );
  }

  const m = view.month;
  const today = todayOf(m);
  const elapsed = Math.max(1, today);
  const current = isCurrent(m);
  const shownDays = view.daily.filter((d) => d.day <= today).reverse();
  const chat = view.chat;
  const voice = view.voice;
  const isChat = mode === "chat";

  const peakOf = (key: "chat" | "voiceMin") => view.daily.reduce((best, d) => (d[key] > best.v ? { v: d[key], day: d.day } : best), { v: 0, day: 0 });
  const peak = peakOf(isChat ? "chat" : "voiceMin");
  const peakDate = peak.day ? `${pad(monthNum(m))}.${pad(peak.day)}` : "";
  const unit = (v: number) => (isChat ? `${num(v)}회` : fmtHm(v));

  const dayVals = view.daily.map((d) => (isChat ? d.chat : d.voiceMin));
  const hourVals = isChat ? chat.hours : voice.hours;
  const weekVals = isChat ? chat.week : voice.week;
  const channelRows = isChat ? chat.channels : voice.channels;
  const avg = Math.round((isChat ? chat.total : voice.min) / elapsed);

  const dayBars = (h: number) => <Bars vals={dayVals} h={h} axis={(i) => (i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : "")} fmt={(v, i) => `${i + 1}일 ${unit(v)}`} today={current ? today - 1 : -1} future={current ? today : 1e9} />;
  const hourBars = (h: number) => <Bars vals={hourVals} h={h} axis={(i) => (i % 6 === 0 ? `${i}시` : "")} fmt={(v, i) => `${i}시 ${unit(v)}`} />;
  const weekBars = (h: number) => <Bars vals={weekVals} h={h} axis={(i) => WD[i]} fmt={(v, i) => `${WD[i]} ${unit(v)}`} />;

  // 숫자 칸 — PC 네 칸 두 줄
  const pcCells: { l: string; parts: Part[]; s?: string }[] = isChat
    ? [
        { l: "메시지", parts: [{ n: chat.total, u: "회" }] },
        { l: "하루 평균", parts: [{ n: avg, u: "회" }] },
        { l: "최고 기록", parts: [{ n: peak.v, u: "회" }], s: peakDate },
        { l: "XP", parts: [{ n: chat.xp }] },
        { l: "답글", parts: [{ n: chat.reply, u: "회" }], s: `받은 답글 ${num(chat.replied)}회` },
        { l: "반응", parts: [{ n: chat.react, u: "회" }], s: `받은 반응 ${num(chat.reacted)}회` },
        { l: "멘션", parts: [{ n: chat.mention, u: "회" }] },
        { l: "명령어", parts: [{ n: chat.cmd, u: "회" }] },
      ]
    : [
        { l: "시간", parts: hmParts(voice.min) },
        { l: "하루 평균", parts: hmParts(avg) },
        { l: "최고 기록", parts: hmParts(peak.v), s: peakDate },
        { l: "XP", parts: [{ n: voice.xp }] },
        { l: "입장", parts: [{ n: voice.join, u: "회" }] },
        { l: "평균 인원", parts: [{ n: voice.avgN, u: "명" }] },
        { l: "화면 공유/캠", parts: hmParts(voice.liveMin) },
      ];
  // 폰 — 큰 숫자 하나 + 이름 값 두 칸씩
  const heroLabel = isChat ? "메시지" : "시간";
  const heroParts: Part[] = isChat ? [{ n: chat.total, u: "회" }] : hmParts(voice.min);
  const kv: [string, string][] = isChat
    ? [["하루 평균", `${num(avg)}회`], ["최고 기록", `${num(peak.v)}회`], ["답글", `${num(chat.reply)}회`], ["받은 답글", `${num(chat.replied)}회`], ["반응", `${num(chat.react)}회`], ["받은 반응", `${num(chat.reacted)}회`], ["멘션", `${num(chat.mention)}회`], ["명령어", `${num(chat.cmd)}회`], ["XP", num(chat.xp)]]
    : [["하루 평균", fmtHm(avg)], ["최고 기록", fmtHm(peak.v)], ["XP", num(voice.xp)], ["입장", `${num(voice.join)}회`], ["평균 인원", `${voice.avgN}명`], ["화면 공유/캠", fmtHm(voice.liveMin)]];

  // 내역 — 최신 날부터, 열 개씩
  const rows = shownDays.slice(0, limit);
  const hasMore = shownDays.length > limit;
  const zeroOf = (d: DetailDay) => (isChat ? !d.chat : !d.voiceMin);
  const tableCols = isChat ? ["날짜", "메시지", "답글", "반응", "XP"] : ["날짜", "시간", "입장", "평균 인원", "XP"];
  const tableCells = (d: DetailDay) => isChat
    ? [`${num(d.chat)}회`, `${num(d.reply)}회`, `${num(d.react)}회`, num(d.chatXp)]
    : [fmtHm(d.voiceMin), `${num(d.join)}회`, `${d.avgN}명`, num(d.voiceXp)];

  return (
    <>
      {toggle}
      <div className={`transition-opacity ${stale ? "opacity-40" : ""}`}>
        {/* ── PC ── */}
        <div className="hidden md:block">
          <div className="grid grid-cols-4 mb-4" style={{ columnGap: 24, rowGap: 32 }}>
            {pcCells.map((c) => (
              <div key={c.l} className="min-w-0">
                <p className="text-[13px] font-extrabold text-[#5a5a5a]">{c.l}</p>
                <Num parts={c.parts} cls="mt-2 text-[26px] lg:text-[32px]" unit="text-[13px] lg:text-[14px]" />
                {c.s && <p className="mt-1.5 text-[12px] font-extrabold text-[#a3a3a3] tabular-nums">{c.s}</p>}
              </div>
            ))}
          </div>
          <section className="pt-7">
            <h3 className="text-[20px] font-black tracking-[-0.02em]">일별</h3>
            {dayBars(150)}
          </section>
          <div className="sp-charts">
            <section className="pt-7 min-w-0">
              <h3 className="text-[20px] font-black tracking-[-0.02em]">시간대</h3>
              {hourBars(120)}
            </section>
            <section className="pt-7 min-w-0">
              <h3 className="text-[20px] font-black tracking-[-0.02em]">요일</h3>
              {weekBars(120)}
            </section>
          </div>
          <div className="sp-lists">
            <section className="pt-7 min-w-0">
              <h3 className="mb-3 text-[20px] font-black tracking-[-0.02em]">채널</h3>
              <Channels rows={channelRows} fmt={unit} />
            </section>
            <section className="pt-7 min-w-0">
              <h3 className="mb-3 text-[20px] font-black tracking-[-0.02em]">내역</h3>
              <div className="grid py-0 pb-2 text-[12px] font-extrabold text-[#a3a3a3]" style={{ gridTemplateColumns: "82px repeat(4,minmax(0,1fr))", columnGap: 8 }}>
                {tableCols.map((c, i) => <span key={c} className={i ? "text-right" : ""}>{c}</span>)}
              </div>
              {rows.map((d) => (
                <div key={d.day} className={`grid py-[9px] text-[14px] font-extrabold tabular-nums ${zeroOf(d) ? "text-[#c4c4c4]" : "text-[#131313]"}`} style={{ gridTemplateColumns: "82px repeat(4,minmax(0,1fr))", columnGap: 8 }}>
                  <span>{dayLabel(m, d.day)}</span>
                  {tableCells(d).map((c, i) => <span key={i} className="text-right whitespace-nowrap">{c}</span>)}
                </div>
              ))}
              {hasMore && <More onClick={() => setLimit((v) => v + 10)} />}
            </section>
          </div>
        </div>

        {/* ── 폰 — 큰 숫자 + 항목 탭으로 하나씩 ── */}
        <div className="md:hidden">
          <p className="text-[14px] font-extrabold text-[#5a5a5a]">{heroLabel}</p>
          <Num parts={heroParts} cls="mt-1.5 text-[46px]" unit="text-[16px]" />
          <div className="sp-kv mt-[18px]">
            {kv.map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between py-1.5 text-[14px] font-extrabold text-[#5a5a5a] whitespace-nowrap">
                <span>{k}</span>
                <b className="text-[15px] font-black text-[#131313] tabular-nums">{v}</b>
              </div>
            ))}
          </div>
          <div className="flex justify-between mt-7 mb-2 text-[17px] font-black tracking-[-0.02em]">
            {["일별", "시간대", "요일", "채널", "내역"].map((t) => (
              <button key={t} type="button" aria-pressed={sec === t} onClick={() => { if (sec !== t) { tone(); setSec(t); } }} className={`py-1 outline-none transition-colors ${sec === t ? "text-[#131313]" : "text-[#c4c4c4]"}`}>{t}</button>
            ))}
          </div>
          {sec === "일별" && dayBars(220)}
          {sec === "시간대" && hourBars(220)}
          {sec === "요일" && weekBars(220)}
          {sec === "채널" && <div className="mt-1.5"><Channels rows={channelRows} fmt={unit} /></div>}
          {sec === "내역" && (
            <>
              {rows.map((d) => (
                <div key={d.day} className={`py-[11px] tabular-nums ${zeroOf(d) ? "text-[#c4c4c4]" : "text-[#131313]"}`}>
                  <div className="flex items-baseline justify-between font-black">
                    <b className="text-[16px] font-black">{dayLabel(m, d.day)}</b>
                    <strong className="text-[17px] font-black">{isChat ? `${num(d.chat)}회` : fmtHm(d.voiceMin)}</strong>
                  </div>
                  <div className={`mt-1 flex gap-2.5 text-[13px] font-extrabold ${zeroOf(d) ? "text-[#c4c4c4]" : "text-[#8a8a8a]"}`}>
                    {isChat ? (
                      <>
                        <span>답글 {num(d.reply)}회</span>
                        <span>반응 {num(d.react)}회</span>
                      </>
                    ) : (
                      <>
                        <span>입장 {num(d.join)}회</span>
                        <span>평균 인원 {d.avgN}명</span>
                      </>
                    )}
                    <span className="ml-auto">{num(isChat ? d.chatXp : d.voiceXp)} XP</span>
                  </div>
                </div>
              ))}
              {hasMore && <More onClick={() => setLimit((v) => v + 10)} />}
            </>
          )}
        </div>
      </div>
    </>
  );
}
