"use client";

// 📌 세션(방) 화면 공용 조각 — 상태 알약 · 부품 고르기 줄 · 부품 아이콘
import Dropdown from "../components/Dropdown";
import type { IconName } from "../components/Icons";
import { PARTS } from "@/lib/levelSessions";
import { PeriodText, PickMark, dayLabel } from "./ui";
import { useAdminRoom, type CopySources } from "./useAdminRoom";

export const PART_ICON: Record<string, IconName> = {
  eventPass: "ticket",
  goedam: "ticket",
  coin: "gift",
  invite: "gift",
  seasonPass: "star",
  banner: "image",
  voyage: "sparkles",
  shop: "bag",
  seasonSwitch: "arrowRight",
};

// 📌 2026-11-15 상자 걷기(운영자 "박스 UI 남발") — 알약 바탕 · 테 없이 색 글자(진행 중만 빨강)
const PILL: Record<string, string> = {
  "준비 중": "text-[#8a8a8a]",
  "진행 중": "text-[#e91e3f]",
  종료: "text-[#a3a3a3]",
};
export function StatePill({ state, className = "" }: { state: string; className?: string }) {
  return <span className={`inline-flex items-center h-6 text-[12px] leading-6 font-black whitespace-nowrap ${PILL[state] || PILL["준비 중"]} ${className}`}>{state}</span>;
}

// ── 부품 기간 = 세션 기간(2026-11-14 기획안 정하실 것 4 「묶음」) ─────────────
//    세션 날짜 [시작, 끝](끝 날 포함) ↔ 부품 칸 글자(KST datetime-local) [시작 0시, 끝 다음 날 0시).
//    부품 기간이 세션 기간과 같으면 칸 대신 「세션 기간」 한 줄(따로 정하기로 칸을 편다), 다르면 칸 + 「세션 기간으로」.
//    세션 기간을 고치면 같은 기간이던 부품도 함께 옮겨진다(lib/levelSessionStore syncPartPeriods). 이벤트 세션만
const DAY = 24 * 60 * 60 * 1000;
const shiftDay = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export type SessionSpan = { from: string; until: string; s: string; e: string };
export const spanOfSession = (room: { kind: string; start: string; end: string } | null | undefined): SessionSpan | null =>
  room?.kind === "event" && room.start && room.end ? { from: room.start, until: room.end, s: `${room.start}T00:00`, e: `${shiftDay(room.end, 1)}T00:00` } : null;
// 지금 화면이 든 세션의 기간(세션 밖 · 시즌 · 날짜가 비면 null)
export function useSessionSpan(): SessionSpan | null {
  return spanOfSession(useAdminRoom());
}
// ISO → KST 칸 글자(YYYY-MM-DDTHH:mm)
export const kstInputOf = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t + 9 * 60 * 60 * 1000).toISOString().slice(0, 16) : "";
};
// 부품 기간 한 줄(끝은 들어가지 않는 시각) — 「10.25(일) 20:00 ~ 11.5(목)」. 0시는 시각을 뺀다
export function spanLabel(s: string, e: string) {
  if (!s || !e) return "";
  const [sd, st] = s.split("T");
  const [ed, et] = e.split("T");
  const left = `${dayLabel(sd)}${st && st !== "00:00" ? ` ${st}` : ""}`;
  const right = !et || et === "00:00" ? dayLabel(shiftDay(ed, -1)) : `${dayLabel(ed)} ${et}`;
  return `${left} ~ ${right}`;
}
// 세션 기간을 따르는 부품의 기간 칸 자리
export function SessionPeriodLine({ span, onOwn }: { span: SessionSpan; onOwn: () => void }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-10">
      <span className="text-[12px] font-bold text-[#8a8a8a]">세션 기간</span>
      <PeriodText from={span.from} until={span.until} />
      <button type="button" onClick={onOwn} className="ml-auto h-8 text-[12px] font-extrabold text-[#5a5a5a] hover:text-[#131313] hover:underline underline-offset-2 outline-none focus-visible:underline">
        따로 정하기
      </button>
    </span>
  );
}
export function FollowSessionBtn({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mt-2 h-8 text-[12px] font-extrabold text-[#5a5a5a] hover:text-[#131313] hover:underline underline-offset-2 outline-none focus-visible:underline">
      세션 기간으로
    </button>
  );
}

export type PartPick = { on: boolean; copyFrom: string };
export type PartPicks = Record<string, PartPick>;
// 이벤트 패스 · 괴담회 화면과 같은 높이의 펼침 단추
const DROPDOWN_BTN = "!px-3 !py-2 min-h-10 !border-[#a3a3a3] hover:!border-[#131313] focus-visible:!border-[#131313]";

const partName = (type: string) => (PARTS as Record<string, { label: string }>)[type]?.label || type;
const canCopy = (type: string) => !!(PARTS as Record<string, { copy?: boolean }>)[type]?.copy;

// 넣을 것 고르기 — 이벤트 패스 · 추첨은 지난 세션에서 복사해 시작할 수 있다(가장 먼저 찾은 것이 기본)
export function PartPicker({ types, picks, onChange, sources }: { types: string[]; picks: PartPicks; onChange: (next: PartPicks) => void; sources: CopySources }) {
  const sourceOf = (type: string) => (type === "eventPass" ? sources.eventPass : type === "goedam" ? sources.goedam : []);
  return (
    <div>
      {types.map((type) => {
        const pick = picks[type] || { on: false, copyFrom: "" };
        const list = sourceOf(type);
        return (
          <div key={type} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-1.5">
            <button
              type="button"
              aria-pressed={pick.on}
              onClick={() => onChange({ ...picks, [type]: { on: !pick.on, copyFrom: pick.on ? "" : canCopy(type) ? list[0]?.key || "" : "" } })}
              className={`group/pick shrink-0 w-[132px] flex items-center gap-2.5 h-10 text-left text-[14px] outline-none focus-visible:underline ${pick.on ? "font-bold text-[#131313]" : "text-[#5a5a5a]"}`}
            >
              <PickMark on={pick.on} />
              {partName(type)}
            </button>
            {pick.on && canCopy(type) && (
              <div className="flex-1 min-w-[220px]">
                <Dropdown
                  theme="light"
                  value={pick.copyFrom}
                  placeholder="처음부터"
                  buttonClassName={DROPDOWN_BTN}
                  onChange={(v: string) => onChange({ ...picks, [type]: { on: true, copyFrom: v } })}
                  options={[{ value: "", label: "처음부터" }, ...list.map((s) => ({ value: s.key, label: `${s.title}에서 복사` }))]}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
