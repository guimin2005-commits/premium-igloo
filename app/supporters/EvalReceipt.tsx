"use client";

import React, { useLayoutEffect, useRef, useState } from "react";
import { BLUE, fmtDate } from "./NoticeDetail";
import { monthNum, type EvalRow } from "./ActivityViews";
import { ACT_MAX, MANNER_MAX, CARE_LEVELS, EVENT_LEVELS } from "@/lib/supporterScore";
import { playTone, sfxOut, sfxMuted } from "@/lib/sfx";

// 📌 2026-12-05 서포터즈 본인 「평가」 탭 — 영수증 결(운영자 "점수도 보여 줘 · 명세서 같은 느낌" → 시안 B "이거 괜찮네").
//    ⚠ 「명세서」라는 낱말은 쓰지 않는다("단어를 쓰라는 게 아니라 느낌을 내라는 거야") — 제목은 「11월 평가」.
//    가운데 좁은 기둥(최대 480px) · 점선 칸막이 · 점 이음 줄 · 합계 줄 도장(지급 완료 + 날짜 / 평가 중).
//    compact = 지난 달 줄을 펼쳤을 때(머리 없이 내역부터).
//    값은 저장 스냅샷(sheet)만 — 평가표 전 줄(sheet 없음)은 합계 줄 · 지급 · 코멘트만.
// 📌 2026-12-05 인쇄 연출(운영자 "딱 그 종이 영수증이 나오는 느낌") — 위 검은 출력구에서 종이(감열지 색 · 아래 톱니)가
//    한 칸씩 끊기며 내려오고(steps — 프린터 모터처럼) 드르륵 소리, 다 나오면 도장이 쿵. 종이 길이에 맞춰 시간 · 칸 수를 정한다.
//    최근 달은 이 페이지에서 한 번만 찍는다(탭을 오가도 다시 안 찍음), 지난 달은 펼칠 때마다. 움직임 줄이기면 찍지 않고 바로 보인다

const INK = "#131313";
const G8 = "#8a8a8a";
const GA = "#a3a3a3";
const RED = "#e91e3f";
const PAPER = "#f6f5f1"; // 감열지 — 흰 바탕 위에서 종이로 보이게 아주 옅은 따뜻한 회색(그림자 없이 평평하게)
const DASH: React.CSSProperties = { borderBottom: `1.5px dashed ${GA}` };
const LEADER: React.CSSProperties = { borderBottom: "1.5px dotted #cfcfcf", transform: "translateY(-4px)", minWidth: 16 };
// 아래 끝 톱니(뜯은 자국) — 칸마다 위로 벌어진 직각 부채꼴만 남겨 아래 7px 이 톱니가 된다
const TEETH = "conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) 50% / 14px 100%";
const ZIG: React.CSSProperties = { WebkitMask: TEETH, mask: TEETH };
const pad = (n: number) => String(n).padStart(2, "0");
const sgn = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
const won = (n: number) => Number(n || 0).toLocaleString();
const plus = (n: number) => (n > 0 ? `+${won(n)}` : "0");

// 이 페이지에서 이미 찍은 최근 달 — 탭을 다시 열면 바로 보인다
const PRINTED = new Set<string>();

// ── 소리 — 효과음 크기(lib/sfx) 를 따른다 ──
function ctxOf() {
  const w = window as any;
  const p = playTone as any;
  if (!p.ctx) p.ctx = new (w.AudioContext || w.webkitAudioContext)();
  if (p.ctx.state === "suspended") p.ctx.resume().catch(() => {});
  return p.ctx as AudioContext;
}
let noise: AudioBuffer | null = null;
const noiseOf = (ctx: AudioContext) => {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise;
  const len = Math.floor(ctx.sampleRate * 0.04);
  noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noise;
};
// 드르륵 — 종이가 한 칸 내려올 때마다 짧은 긁는 소리 + 낮은 모터 웅
function printSfx(delay: number, dur: number, n: number) {
  try {
    if (sfxMuted()) return;
    const ctx = ctxOf();
    const out = sfxOut(ctx);
    const buf = noiseOf(ctx);
    const t0 = ctx.currentTime + delay;
    const span = (dur * 0.99) / n;
    for (let i = 1; i <= n; i++) {
      const t = t0 + i * span - 0.006;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 2300 + Math.random() * 900;
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.07, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
      src.connect(bp); bp.connect(g); g.connect(out);
      src.start(t); src.stop(t + 0.04);
    }
    const o = ctx.createOscillator();
    o.type = "square";
    o.frequency.value = 96;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 420;
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0.0001, t0);
    hg.gain.linearRampToValueAtTime(0.018, t0 + 0.04);
    hg.gain.setValueAtTime(0.018, t0 + dur - 0.05);
    hg.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    o.connect(lp); lp.connect(hg); hg.connect(out);
    o.start(t0); o.stop(t0 + dur + 0.02);
  } catch {}
}
// 쿵 — 도장이 종이에 닿는 순간
function stampSfx(at: number) {
  try {
    if (sfxMuted()) return;
    const ctx = ctxOf();
    const out = sfxOut(ctx);
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(170, t);
    o.frequency.exponentialRampToValueAtTime(52, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + 0.22);
    const src = ctx.createBufferSource();
    src.buffer = noiseOf(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1400;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.06, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    src.connect(lp); lp.connect(ng); ng.connect(out);
    src.start(t); src.stop(t + 0.04);
  } catch {}
}

// 한 줄 — 이름 · 근거(흐린 글) · 점 이음 · 값. 근거가 길면 줄을 바꾼다(말줄임 없음)
function Line({ label, sub, value, red = false, big = false }: { label: string; sub?: string; value: React.ReactNode; red?: boolean; big?: boolean }) {
  const size = big ? "text-[16px]" : "text-[15px]";
  return (
    <div className="flex items-baseline gap-2 py-[9px]">
      <span className={`shrink-0 font-extrabold ${size}`} style={{ color: INK }}>{label}</span>
      {sub ? <span className="min-w-0 text-[13px] font-semibold tabular-nums break-keep [overflow-wrap:anywhere]" style={{ color: G8 }}>{sub}</span> : null}
      <span aria-hidden className="flex-1" style={LEADER} />
      <span className={`shrink-0 font-black tabular-nums whitespace-nowrap ${size}`} style={{ color: red ? RED : INK }}>{value}</span>
    </div>
  );
}
const Max = ({ v, max }: { v: number; max: number }) => (
  <>
    {v}
    <span className="text-[12px] font-extrabold" style={{ color: GA }}> / {max}</span>
  </>
);
const Group = ({ children }: { children: React.ReactNode }) => (
  <p className="pt-1.5 text-[12px] font-black" style={{ color: GA }}>{children}</p>
);

// 도장 — 지급하면 파란 「지급 완료」 + 날짜, 그 전엔 회색 「평가 중」. 종이가 다 나온 뒤 한 번 찍히듯 내려앉는다(sp-stamp).
//    go: null = 이미 찍힌 종이(움직임 없음) · false = 아직 안 찍음(숨김) · true = 지금 찍는다
const Stamp = React.forwardRef<HTMLSpanElement, { paid: boolean; date: string; go: boolean | null }>(function Stamp({ paid, date, go }, ref) {
  const c = paid ? BLUE : G8;
  return (
    <span
      ref={ref}
      className="sp-stamp shrink-0 inline-block rounded-lg px-2.5 py-[5px] text-center leading-[1.25]"
      style={{ border: `2.5px solid ${c}`, color: c, ...(go == null ? { animation: "none" } : go ? { animationDelay: "0s" } : { animation: "none", opacity: 0 }) }}
    >
      <span className="block text-[13px] md:text-[15px] font-black tracking-[0.08em] whitespace-nowrap">{paid ? "지급 완료" : "평가 중"}</span>
      {paid && date ? <span className="block text-[11px] font-extrabold tabular-nums whitespace-nowrap">{date}</span> : null}
    </span>
  );
});

type Print = { dur: number; n: number; delay: number; k: number };

export default function EvalReceipt({ e, compact = false, open = true }: { e: EvalRow; compact?: boolean; open?: boolean }) {
  const s = e.sheet || null;
  const paid = e.status === "paid";
  const [y, m] = String(e.month || "").split("-").map(Number);
  const last = s?.monthDays || (y && m ? new Date(Date.UTC(y, m, 0)).getUTCDate() : 30);
  // 지급 전엔 내역을 흐리게(도장은 또렷하게) — 운영자가 아직 고치는 중인 값
  const dim = paid ? "" : "opacity-60";
  const care = s ? CARE_LEVELS.find((c: { v: string; l: string }) => c.v === s.care.level)?.l || "" : "";
  const ev = s ? EVENT_LEVELS.find((x: { v: number; l: string }) => x.v === s.event.n)?.l || "" : "";
  const sanc = s
    ? s.sanction.removed
      ? "추방 또는 차단"
      : [s.sanction.warns ? `경고 ${s.sanction.warns}회` : "", s.sanction.timeouts ? `타임아웃 ${s.sanction.timeouts}회` : ""].filter(Boolean).join(", ") || "없음"
    : "";

  // 인쇄 — 화면에 그리기 전에 종이 길이를 재서 시간 · 칸 수를 정한다(그 전 한 프레임도 다 나온 종이가 보이지 않게 layout effect)
  //    도장은 종이가 다 나온 뒤, 화면에 보일 때 찍는다(폰은 합계 줄이 화면 아래라 내려 볼 때 쿵)
  const paperRef = useRef<HTMLDivElement>(null);
  const stampRef = useRef<HTMLSpanElement>(null);
  const [print, setPrint] = useState<Print | null>(null);
  const [stampGo, setStampGo] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    if (!open) { setPrint(null); setStampGo(null); return; }
    if (!compact && PRINTED.has(e.month)) return;
    if (!compact) PRINTED.add(e.month);
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const h = paperRef.current?.offsetHeight || 600;
    const dur = Math.min(1.9, Math.max(0.7, h / 560));
    const n = Math.max(8, Math.round(h / 26));
    const delay = compact ? 0.12 : 0.2;
    setPrint({ dur, n, delay, k: Date.now() });
    setStampGo(false);
    printSfx(delay, dur, n);
    return () => { window.clearTimeout(waitRef.current); ioRef.current?.disconnect(); ioRef.current = null; };
  }, [open, compact, e.month]);
  // 종이가 다 나오면(애니메이션 끝) 잠깐 뒤 도장 — 화면에 보이면 바로, 아니면 보일 때
  const waitRef = useRef(0);
  const ioRef = useRef<IntersectionObserver | null>(null);
  const afterPrint = () => {
    const go = () => { ioRef.current?.disconnect(); ioRef.current = null; setStampGo(true); stampSfx(0.24); }; // sp-stamp 가 62%(0.24초)에 닿는다
    waitRef.current = window.setTimeout(() => {
      const el = stampRef.current;
      if (!el || typeof IntersectionObserver === "undefined") return go();
      ioRef.current = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) go(); }, { threshold: 0.9 });
      ioRef.current.observe(el);
    }, 120);
  };

  return (
    <div className="mx-auto w-full" style={{ maxWidth: 480 }}>
      {/* 출력구 — 종이가 이 밑에서 나온다 */}
      <div aria-hidden className="relative z-[1] -mx-2 h-[10px] rounded-full" style={{ background: INK }} />
      <div className="-mt-[5px] overflow-hidden">
        <div
          ref={paperRef}
          key={print?.k ?? "still"}
          onAnimationEnd={(ev) => { if (ev.animationName === "spPrint" && ev.target === ev.currentTarget) afterPrint(); }}
          className="px-5 md:px-7 pt-6 pb-9"
          style={{
            background: PAPER,
            ...ZIG,
            ...(print ? { animation: `spPrint ${print.dur}s steps(${print.n}, end) ${print.delay}s both` } : null),
          }}
        >
          {!compact && (
            <div className="text-center pb-4" style={DASH}>
              <p className="text-[11px] font-black tracking-[0.24em]" style={{ color: G8 }}>PREMIUM IGLOO SUPPORTERS</p>
              <p className="mt-2 text-[24px] md:text-[28px] font-black tracking-[-0.02em]" style={{ color: INK }}>{monthNum(e.month)}월 평가</p>
              <p className="mt-1.5 text-[13px] font-bold tabular-nums" style={{ color: G8 }}>
                {y}.{pad(m)}.01 – {pad(m)}.{pad(last)}
                {s?.activeDays != null && <span className="ml-2.5">활동 {s.activeDays}일</span>}
              </p>
            </div>
          )}

          {s && (
            <>
              <div className={`py-2.5 ${dim}`} style={DASH}>
                <Group>기본</Group>
                <Line label="채팅" sub={s.chat.goal > 0 ? `${won(s.chat.value)}회 / 목표 ${won(s.chat.goal)}회` : `${won(s.chat.value)}회`} value={<Max v={s.chat.pts} max={ACT_MAX} />} />
                <Line label="음성" sub={s.voice.goal > 0 ? `${won(s.voice.value)}분 / 목표 ${won(s.voice.goal)}분` : `${won(s.voice.value)}분`} value={<Max v={s.voice.pts} max={ACT_MAX} />} />
                <Line label="유저 응대" sub={care} value={<Max v={s.care.pts} max={10} />} />
                <Line label="행사 참여" sub={ev} value={<Max v={s.event.pts} max={10} />} />
                <Line label="공지 확인" sub={s.notice.total > 0 ? `${s.notice.total}개 중 ${s.notice.acked}개` : "공지 없음"} value={<Max v={s.notice.pts} max={10} />} />
                <Line label="매너" value={<Max v={s.manner.pts} max={MANNER_MAX} />} />
                <Line label="소계" value={s.base} />
              </div>
              <div className={`py-2.5 ${dim}`} style={DASH}>
                <Group>가감</Group>
                <Line label="신고와 피드백" sub={`처리 완료 ${s.report.n}건`} value={sgn(s.report.pts)} />
                <Line label="운영자 가감" sub={s.adjust.note || (s.adjust.pts ? "" : "없음")} value={sgn(s.adjust.pts)} red={s.adjust.pts < 0} />
                <Line label="제재" sub={sanc} value={s.sanction.pts > 0 ? `−${s.sanction.pts}` : "0"} red={s.sanction.pts > 0} />
              </div>
            </>
          )}

          <div className="flex items-center justify-between gap-2.5 py-[18px]" style={DASH}>
            <span className="shrink-0 text-[16px] font-black" style={{ color: INK }}>합계</span>
            <Stamp ref={stampRef} paid={paid} date={paid ? fmtDate(e.paidAt) : ""} go={stampGo} />
            <span className={`shrink-0 tabular-nums whitespace-nowrap ${dim}`}>
              {s?.total != null && (
                <>
                  <b className="text-[32px] md:text-[42px] font-black tracking-[-0.03em] leading-none" style={{ color: INK }}>{s.total}</b>
                  <span className="text-[13px] md:text-[14px] font-extrabold" style={{ color: GA }}> / 100</span>
                </>
              )}
              <b className="ml-3.5 md:ml-[18px] text-[32px] md:text-[42px] font-black leading-none" style={{ color: BLUE }}>{e.grade || "—"}</b>
            </span>
          </div>

          <div className={`py-2.5 ${dim}`} style={e.note ? DASH : undefined}>
            <Line label="XP" value={plus(e.xp || 0)} big />
            <Line label="빙옥" value={plus(e.point || 0)} big />
          </div>

          {e.note ? (
            <p className="mt-4 text-[14px] font-semibold leading-[1.7] whitespace-pre-wrap break-keep [overflow-wrap:anywhere]" style={{ color: "#5a5a5a" }}>{e.note}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
