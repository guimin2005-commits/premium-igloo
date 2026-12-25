"use client";

// 📌 시즌/이벤트(세션) 화면 공용 조각 — 상태 글자 · 부품 고르기 줄 · 부품 아이콘 · 부품 기간
import { useEffect, useRef } from "react";
import Dropdown from "../components/Dropdown";
import type { IconName } from "../components/Icons";
import { PARTS, sessionState } from "@/lib/levelSessions";
import { PeriodText, PickMark, dayLabel, kstToday } from "./ui";
import { useAdminRoom, type CopySources, type LevelSession } from "./useAdminRoom";

const DAY = 24 * 60 * 60 * 1000;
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
//    📌 2026-12-23 「준비 중」 하나로 뭉쳐 있던 것을 까닭으로 가른다 — 기간 미정 · 예정 D-n · 비공개(기간인데 공개 전)
export type SessionStatus = { text: string; tone: "live" | "warn" | "muted" };
export function sessionStatus(s: LevelSession, today = kstToday()): SessionStatus {
  const state = sessionState(s);
  if (state === "진행 중") return { text: "진행 중", tone: "live" };
  if (state === "종료") return { text: "종료", tone: "muted" };
  if (!s.start) return { text: "기간 미정", tone: "muted" };
  if (s.start > today) return { text: `예정 D-${Math.round((Date.parse(s.start) - Date.parse(today)) / DAY)}`, tone: "muted" };
  return { text: "비공개", tone: "warn" };
}
const STATE_TONE = { live: "text-[#e91e3f]", warn: "text-[#b45309]", muted: "text-[#8a8a8a]" };
export function StateText({ status, className = "" }: { status: SessionStatus; className?: string }) {
  return <span className={`text-[13px] font-black whitespace-nowrap ${STATE_TONE[status.tone]} ${className}`}>{status.text}</span>;
}

// ── 머리에서 바꾼 것 알리기 ─────────────────────────────
//    공개 · 이름 · 기간은 방 머리(RoomHead)에서 바꾸고, 그때 서버가 든 것의 값도 함께 바꾼다 → 열려 있는 부품 화면이 다시 읽는다
//    (저장하지 않은 것이 있으면 머리가 먼저 묻는다)
const ROOM_CHANGED_EVENT = "admin-room-changed";
export const announceRoomChange = (key: string) => window.dispatchEvent(new CustomEvent(ROOM_CHANGED_EVENT, { detail: key }));
export function useRoomChange(reload: () => void) {
  const live = useRef(reload);
  useEffect(() => { live.current = reload; });
  useEffect(() => {
    const on = () => live.current();
    window.addEventListener(ROOM_CHANGED_EVENT, on);
    return () => window.removeEventListener(ROOM_CHANGED_EVENT, on);
  }, []);
}
// 부품의 「사용」 줄을 보일까 — 방 안에서는 머리의 공개 스위치 하나가 맡는다. 공개와 어긋나 있을 때(옛 값)만 보여 바로잡게 한다
export const useShowsUse = () => {
  const room = useAdminRoom();
  return (enabled: boolean, changed = false) => !room || room.kind !== "event" || changed || enabled !== room.published;
};

// ── 부품 기간 = 이벤트 기간(2026-11-14 기획안 정하실 것 4 「묶음」) ─────────────
//    세션 날짜 [시작, 끝](끝 날 포함) ↔ 부품 칸 글자(KST datetime-local) [시작 0시, 끝 다음 날 0시).
//    부품 기간이 이벤트 기간과 같으면 칸 대신 「이벤트 기간」 한 줄(따로 정하기로 칸을 편다), 다르면 칸 + 「이벤트 기간으로」.
//    세션 기간을 고치면 같은 기간이던 부품도 함께 옮겨진다(lib/levelSessionStore syncPartPeriods). 이벤트 세션만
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
      <span className="text-[12px] font-bold text-[#8a8a8a]">이벤트 기간</span>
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
      이벤트 기간으로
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
          <div key={type} className="flex items-center gap-x-3 min-h-[46px]">
            <button
              type="button"
              aria-pressed={pick.on}
              onClick={() => onChange({ ...picks, [type]: { on: !pick.on, copyFrom: pick.on ? "" : canCopy(type) ? list[0]?.key || "" : "" } })}
              className={`group/pick shrink-0 w-[112px] flex items-center gap-2.5 h-10 text-left text-[14px] outline-none focus-visible:underline ${pick.on ? "font-bold text-[#131313]" : "text-[#5a5a5a]"}`}
            >
              <PickMark on={pick.on} />
              {partName(type)}
            </button>
            {pick.on && canCopy(type) && (
              <div className="flex-1 min-w-0">
                <Dropdown
                  theme="light"
                  value={pick.copyFrom}
                  placeholder="처음부터"
                  buttonClassName={DROPDOWN_BTN}
                  onChange={(v: string) => onChange({ ...picks, [type]: { on: true, copyFrom: v } })}
                  options={[{ value: "", label: "처음부터" }, ...list.map((s) => ({ value: s.key, label: `${s.title} 복사` }))]}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
