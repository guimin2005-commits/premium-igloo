"use client";

// 📌 일정 달력 — 날짜 칸은 정사각형(운영자 "달력 1:1 비율로"), 일정이 많은 주만 아래로 늘어난다. 이름은 자르지 않고 줄을 바꾼다.
//    여러 날은 막대로 잇고, 시즌은 시작하는 날과 끝나는 날에만. 끝이 없는 것은 긋지 않는다(목록에만). 폰은 글자 없이 가는 줄
import { dayNum, dayOf, KINDS, type Item } from "./bits";

type Bar = { key: string; item: Item; label: string; s: number; e: number };
const barsOf = (items: Item[]) => {
  const out: Bar[] = [];
  for (const i of items) {
    if (!i.start || !i.end) continue;
    const s = dayNum(i.start), e = dayNum(i.end);
    if (i.kind === "season") {
      const n = i.room?.season ? `시즌${i.room.season}` : i.title;
      out.push({ key: `${i.id}:s`, item: i, label: `${n} 시작`, s, e: s }, { key: `${i.id}:e`, item: i, label: `${n} 끝`, s: e, e });
    } else out.push({ key: i.id, item: i, label: i.title, s, e });
  }
  return out;
};

export default function MonthCalendar({ month, items, today, selId, wide, onDay, onItem }: {
  month: string; items: Item[]; today: string; selId: string; wide: boolean;
  onDay: (day: string, at: Item[]) => void; onItem: (id: string) => void;
}) {
  const [y, m] = [Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1];
  const first = dayNum(`${month}-01`);
  const last = Math.round(Date.UTC(y, m + 1, 0) / 864e5);
  const weeks: number[] = [];
  for (let w = first - new Date(first * 864e5).getUTCDay(); w <= last; w += 7) weeks.push(w);
  const bars = barsOf(items);
  const now = dayNum(today);
  const cols = { gridTemplateColumns: "repeat(7, minmax(0, 1fr))" };
  return (
    <div className="rounded-2xl border border-[#e4e4e4] overflow-hidden select-none">
      <div className="grid bg-[#fafafa] border-b border-[#ededed]" style={cols}>
        {[..."일월화수목금토"].map((w) => <span key={w} className="py-[7px] text-center text-[12px] font-extrabold leading-[18px] text-[#8a8a8a]">{w}</span>)}
      </div>
      {weeks.map((w) => {
        // 이 주에 걸친 막대 — 앞 막대와 안 겹치는 가장 위 줄에. 긴 것이 먼저
        const lanes: number[] = [];
        const segs = bars
          .map((b) => ({ ...b, a: Math.max(b.s, w), z: Math.min(b.e, w + 6) }))
          .filter((b) => b.a <= b.z)
          .sort((p, q) => p.a - q.a || q.z - q.a - (p.z - p.a))
          .map((b) => {
            let lane = lanes.findIndex((end) => end < b.a);
            if (lane < 0) lane = lanes.push(b.z) - 1; else lanes[lane] = b.z;
            return { ...b, lane };
          });
        return (
          <div key={w} className="relative border-b border-[#ededed] last:border-b-0" style={{ aspectRatio: "7 / 1" }}>
            <div className="absolute inset-0 grid" style={cols}>
              {Array.from({ length: 7 }, (_, i) => {
                const n = w + i, day = dayOf(n), inMonth = n >= first && n <= last;
                return (
                  <button key={n} type="button" aria-label={`${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일`} onClick={() => onDay(day, items.filter((x) => x.start && x.end && x.start <= day && x.end >= day && (x.kind !== "season" || x.start === day || x.end === day)))}
                    className={`flex items-start text-left pl-2 md:pl-[9px] pt-1.5 border-r border-[#f0f0f0] last:border-r-0 outline-none transition-colors hover:bg-[#fafafa] focus-visible:bg-[#f2f2f2] ${inMonth ? "" : "bg-[#fcfcfc]"}`}>
                    <span className={`inline-flex items-center justify-center h-[22px] text-[12px] font-extrabold tabular-nums ${n === now ? "min-w-[22px] -ml-[5px] rounded-full bg-[#e91e3f] text-white" : !inMonth ? "text-[#c8c8c8]" : n < now ? "text-[#a3a3a3]" : "text-[#131313]"}`}>{Number(day.slice(8))}</span>
                  </button>
                );
              })}
            </div>
            <div className="relative grid pointer-events-none" style={{ ...cols, rowGap: wide ? 4 : 3, paddingTop: wide ? 34 : 29, paddingBottom: wide ? 7 : 5 }}>
              {segs.map((b) => {
                const k = KINDS[b.item.kind], head = b.s === b.a, tail = b.e === b.z, on = b.item.id === selId;
                const box: React.CSSProperties = {
                  gridColumn: `${b.a - w + 1} / ${b.z - w + 2}`, gridRow: b.lane + 1, alignSelf: "start",
                  marginLeft: head ? (wide ? 4 : 3) : 0, marginRight: tail ? (wide ? 4 : 3) : 0,
                  borderRadius: [head, tail, tail, head].map((r) => (r ? (wide ? 8 : 2) : 0)).join("px ") + "px",
                  background: wide ? k.bg : k.line, opacity: b.item.on ? 1 : 0.45,
                };
                if (!wide) return <span key={`${b.key}:${w}`} aria-hidden style={{ ...box, height: 4 }} />;
                return (
                  <button key={`${b.key}:${w}`} type="button" aria-pressed={on} onClick={() => onItem(b.item.id)}
                    className="relative pointer-events-auto min-w-0 px-[9px] py-[3px] text-left text-[12px] font-extrabold leading-4 break-keep [overflow-wrap:anywhere] outline-none transition-[filter] hover:brightness-95 focus-visible:ring-2 focus-visible:ring-[#131313]"
                    style={{ ...box, color: k.fg, ...(on ? { boxShadow: "0 0 0 2px #fff, 0 0 0 4px #131313", zIndex: 1 } : {}) }}>
                    {b.label}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
