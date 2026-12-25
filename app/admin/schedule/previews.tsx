"use client";

// 📌 일정 창 오른쪽 「유저가 보는 모습」 — 레벨 화면 띠는 진짜 부품(app/level/HotTime HotTimeStrip), 서포터즈 홈은 app/supporters/ActivityViews.tsx DayPanel(고른 날) 그대로,
//    부스트는 레벨 안내(app/level/SystemGuide.js 「보너스」) 한 줄 그대로
import { hotDayEnd, hotDayStart, hotTimeOutlook } from "@/lib/hotTime";
import { HotTimeStrip } from "../../level/HotTime";
import { WRAP } from "../listParts";
import { dayNum, KINDS, weekday, type Hot, type Kind } from "./bits";

const mmdd = (d: string) => `${d.slice(5, 7)}.${d.slice(8, 10)}`;
export const Where = ({ dot, children }: { dot: string; children: React.ReactNode }) => (
  <p className="flex items-center gap-2 mb-2.5 text-[13px] font-black"><i aria-hidden className="w-1.5 h-1.5 rounded-full" style={{ background: dot }} />{children}</p>
);
export const Off = ({ children }: { children: React.ReactNode }) => <p className="rounded-xl border border-[#ededed] bg-white px-5 py-6 text-center text-[13px] font-bold text-[#8a8a8a] break-keep">{children}</p>;

// 레벨 화면 핫타임 띠 — 이 일정 하나만 있다고 보고 지금 어떻게 보이는지
export function HotPreview({ hot, now }: { hot: Hot; now: number }) {
  const h = hotTimeOutlook({ hotTimes: [{ ...hot, on: true, from: hotDayStart(hot.from), until: hotDayEnd(hot.until) }] }, now) as any;
  if (h.state === "none") return <Off>{hot.from ? "기간이 지나 보이지 않습니다." : "기간을 고르면 보입니다."}</Off>;
  const live = h.state === "live";
  const strip = { on: live, state: h.state, mult: h.mult, name: hot.name, from: live ? h.windowFrom ?? h.from : h.from, until: live ? h.windowUntil ?? h.until : h.until, next: h.next };
  return <div inert><HotTimeStrip hot={strip} onOpen={() => {}} className="flex" /></div>;
}

export function CalendarPreview({ kind, title, start, end, time, memo, today }: { kind: Kind; title: string; start: string; end: string; time: string; memo: string; today: string }) {
  const last = end || start;
  const left = start ? dayNum(start) - dayNum(today) : 0;
  const dd = !start || last < today ? "" : left > 0 ? `D-${left}` : left === 0 ? "오늘" : "";
  return (
    <div className="rounded-xl border border-[#ededed] bg-white p-5 text-[#131313]">
      <div className="flex items-baseline justify-between gap-3 mb-2">
        <p className={`text-[24px] font-black tracking-[-0.02em] tabular-nums ${start ? "" : "text-[#c4c4c4]"}`}>{start ? `${mmdd(start)} ${weekday(start)}` : "날짜"}</p>
        {dd && <span className="shrink-0 text-[13px] font-black tabular-nums text-[#3f83b8]">{dd}</span>}
      </div>
      <div className="grid py-2.5" style={{ gridTemplateColumns: "4px minmax(0,1fr)", columnGap: 14 }}>
        <i className="rounded-[2px]" style={{ background: KINDS[kind].line }} />
        <div className="min-w-0">
          <p className={`text-[18px] font-black tracking-[-0.02em] ${WRAP} ${title ? "" : "text-[#c4c4c4]"}`}>{title || "이름"}</p>
          <p className="mt-1 flex flex-wrap gap-x-2.5 text-[13.5px] font-extrabold text-[#8a8a8a] tabular-nums">
            {start && last !== start && <span>{mmdd(start)} ~ {mmdd(last)}</span>}
            {time && <span>{time}</span>}
            <span>{KINDS[kind].l}</span>
          </p>
          {memo && <p className={`mt-1.5 text-[14px] font-bold text-[#5a5a5a] ${WRAP}`}>{memo}</p>}
        </div>
      </div>
    </div>
  );
}

export function BoostPreview({ name, who, xp, left }: { name: string; who: string; xp: number; left: string }) {
  return (
    <div className="rounded-xl border border-[#ededed] bg-white p-5 text-[#131313]">
      <p className="mb-2 text-[12px] font-black">보너스</p>
      <div className="flex items-baseline">
        <span className={`min-w-0 text-[13px] font-extrabold ${WRAP} ${name ? "text-[#5a5a5a]" : "text-[#c4c4c4]"}`}>{name || "이름"}<span className="ml-1.5 text-[11px] font-bold text-[#8a8a8a]">{who}</span></span>
        <span aria-hidden className="flex-1 min-w-4 mx-2 border-b-2 border-dotted border-[#d6d6d6] -translate-y-1" />
        <span className="shrink-0 text-right text-[15px] font-black tabular-nums whitespace-nowrap">+{xp.toLocaleString()} XP{left && <span className="ml-1.5 text-[12px] font-extrabold text-[#8a8a8a]">{left}</span>}</span>
      </div>
    </div>
  );
}

