"use client";

import React from "react";
import { BLUE, fmtDate } from "./NoticeDetail";
import { monthNum, type EvalRow } from "./ActivityViews";
import { ACT_MAX, MANNER_MAX, CARE_LEVELS, EVENT_LEVELS } from "@/lib/supporterScore";

// 📌 2026-12-05 서포터즈 본인 「평가」 탭 — 영수증 결(운영자 "점수도 보여 줘 · 명세서 같은 느낌" → 시안 B "이거 괜찮네").
//    ⚠ 「명세서」라는 낱말은 쓰지 않는다("단어를 쓰라는 게 아니라 느낌을 내라는 거야") — 제목은 「11월 평가」.
//    가운데 좁은 기둥(최대 480px) · 점선 칸막이 · 점 이음 줄 · 합계 줄 도장(지급 완료 + 날짜 / 평가 중).
//    상자 없음(서포터즈 화면 규칙). compact = 지난 달 줄을 펼쳤을 때(머리 없이 내역부터).
//    값은 저장 스냅샷(sheet)만 — 평가표 전 줄(sheet 없음)은 합계 줄 · 지급 · 코멘트만.
// ⚠ 2026-12-05 움직임 없음 — 출력구에서 종이가 내려오는 인쇄 연출(+ 드르륵 · 도장 쿵)을 넣어 봤다가 운영자 "좀 맛없넹 … 애니메이션은 없애고 걍 넣자".
//    종이 판 · 출력구도 그 연출용이라 같이 뺐다(시안 B 그대로). 다시 움직임을 넣자고 하기 전엔 넣지 않는다

const INK = "#131313";
const G8 = "#8a8a8a";
const GA = "#a3a3a3";
const RED = "#e91e3f";
const DASH: React.CSSProperties = { borderBottom: `1.5px dashed ${GA}` };
const LEADER: React.CSSProperties = { borderBottom: "1.5px dotted #cfcfcf", transform: "translateY(-4px)", minWidth: 16 };
const pad = (n: number) => String(n).padStart(2, "0");
const sgn = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
const won = (n: number) => Number(n || 0).toLocaleString();
const plus = (n: number) => (n > 0 ? `+${won(n)}` : "0");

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

// 도장 — 지급하면 파란 「지급 완료」 + 날짜, 그 전엔 회색 「평가 중」. 비스듬히 찍힌 모양만(움직임 없음)
const Stamp = ({ paid, date }: { paid: boolean; date: string }) => {
  const c = paid ? BLUE : G8;
  return (
    <span
      className="shrink-0 inline-block rounded-lg px-2.5 py-[5px] text-center leading-[1.25]"
      style={{ border: `2.5px solid ${c}`, color: c, transform: "rotate(-10deg)" }}
    >
      <span className="block text-[13px] md:text-[15px] font-black tracking-[0.08em] whitespace-nowrap">{paid ? "지급 완료" : "평가 중"}</span>
      {paid && date ? <span className="block text-[11px] font-extrabold tabular-nums whitespace-nowrap">{date}</span> : null}
    </span>
  );
};

export default function EvalReceipt({ e, compact = false }: { e: EvalRow; compact?: boolean }) {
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

  return (
    <div className="mx-auto w-full" style={{ maxWidth: 480 }}>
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
        <Stamp paid={paid} date={paid ? fmtDate(e.paidAt) : ""} />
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

      <div className={`py-2.5 ${dim}`} style={DASH}>
        <Line label="XP" value={plus(e.xp || 0)} big />
        <Line label="빙옥" value={plus(e.point || 0)} big />
      </div>

      {e.note ? (
        <p className="mt-4 text-[14px] font-semibold leading-[1.7] whitespace-pre-wrap break-keep [overflow-wrap:anywhere]" style={{ color: "#5a5a5a" }}>{e.note}</p>
      ) : null}
    </div>
  );
}
