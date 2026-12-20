"use client";

// 📌 2026-11-15 보상 목록 편집 · 보상 보이기 한 벌(운영자 "시즌 패스 · 항해 · 아이템 고르기 … 디자인 변화가 시급") —
//    시즌 패스(무료 · 프리미엄) · 이벤트 패스 · 친구 초대가 화면마다 복사해 두던 편집 칸(보상 n 머리 + ↑↓× + 종류 알약 + 값 칸, 한 줄에 150px)을
//    한 줄 보상으로 줄였다: [⠿ 끌어 순서] [종류 ▾] [값 칸] [×]. 빈 목록은 회색 칸 대신 「비어 있음」 글자.
//    표에는 RewardChips — 「아이템 · 섬」 글자 대신 아이콘 + 이름 + 기간, XP · 빙옥은 숫자 + 작은 단위.
import React, { useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import Dropdown from "../components/Dropdown";
import ItemPicker, { itemIconOf, type PickItem } from "./ItemPicker";
import { inputClass } from "./ui";

// 📌 11/15 「fuel」 시즌 3 항해 연료 · 「tank」 연료 탱크 업그레이드(늘리는 칸). 시즌 패스 · 관리 › 항해만 kinds 로 연다(다른 화면 기본 목록에는 없음)
// 📌 12/17 「coin」 이벤트 코인(크리스마스 코인) — 이벤트 패스만 kinds 로 연다
export type RewardKind = "xp" | "point" | "fuel" | "tank" | "coin" | "role" | "item";
// 화면마다 고를 수 있는 종류가 다르다(시즌 패스만 연료 · 탱크) — K 로 그 화면의 종류를 받는다
export type BaseRewardKind = "xp" | "point" | "role" | "item";
export type DraftReward<K extends RewardKind = RewardKind> = { key: string; kind: K; amount: string; roleId: string; roleName: string; itemId: string; itemName: string; days: string };
export type RewardRole = { id: string; name: string; color?: string };
// 저장된 보상(표에 보일 것)
export type ShownReward = { kind: string; amount?: number; roleId?: string; roleName?: string; itemId?: string; itemName?: string; days?: number };

const KIND_LABEL: Record<RewardKind, string> = { xp: "XP", point: "빙옥", fuel: "연료", tank: "탱크", coin: "코인", role: "역할", item: "아이템" };
// 숫자 칸 종류 — 단위 · 예시
const AMOUNT_KIND: Partial<Record<RewardKind, { unit: string; hint: string }>> = { xp: { unit: "XP", hint: "예: 1만" }, point: { unit: "빙옥", hint: "예: 5" }, fuel: { unit: "연료", hint: "예: 2" }, tank: { unit: "칸", hint: "예: 2" }, coin: { unit: "코인", hint: "예: 10" } };
// 종류 고르기 — 상자 없이 글자 + ▾(눌렀을 때만 목록)
const KIND_BTN = "!border-transparent !bg-transparent hover:!border-[#ededed] !px-2 !py-2 min-h-10 !rounded-lg !text-[13px] !gap-1.5";
const ROLE_BTN = "!px-3 !py-2 min-h-10 !border-[#a3a3a3] hover:!border-[#131313] focus-visible:!border-[#131313]";

const imeBusy = (e: ReactKeyboardEvent) => e.nativeEvent.isComposing || e.keyCode === 229;
const enterKey = (e: ReactKeyboardEvent<HTMLInputElement>, fn?: () => void) => {
  if (!fn || e.key !== "Enter" || imeBusy(e)) return;
  e.preventDefault();
  if (!e.repeat) fn();
};

// 숫자 칸 + 안쪽 단위(XP · 빙옥 · 일)
export function UnitInput({
  value,
  onChange,
  unit,
  placeholder,
  label,
  onEnter,
  numeric = false,
  disabled = false,
  invalid = false,
  blankUnit = false,
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  unit: string;
  placeholder?: string;
  label: string;
  onEnter?: () => void;
  numeric?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  // 비었을 때 단위를 숨긴다(「무기한」 자리 글자와 겹치지 않게)
  blankUnit?: boolean;
  className?: string;
}) {
  const hideUnit = blankUnit && !value;
  return (
    <span className={`relative block min-w-0 ${className}`}>
      <input
        type="text"
        inputMode={numeric ? "numeric" : undefined}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => enterKey(e, onEnter)}
        placeholder={placeholder}
        aria-label={label}
        className={`${inputClass} tabular-nums text-right ${invalid ? "!border-[#e91e3f]" : ""}`}
        style={{ paddingRight: unit.length * 13 + 20 }}
      />
      <span aria-hidden className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] font-bold ${disabled ? "text-[#c4c4c4]" : "text-[#8a8a8a]"} ${hideUnit ? "invisible" : ""}`}>
        {unit}
      </span>
    </span>
  );
}

// 기간 칸 — 비우면 무기한(실물은 잠금)
function DaysInput({ value, onChange, disabled, label, onEnter }: { value: string; onChange: (v: string) => void; disabled: boolean; label: string; onEnter?: () => void }) {
  return (
    <span className="relative shrink-0 w-[84px]">
      <input
        type="text"
        inputMode="numeric"
        value={disabled ? "" : value}
        disabled={disabled}
        // 숫자만 — "7일" 을 쳐도 7. 0 은 무기한(빈칸)과 같다
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 4))}
        onKeyDown={(e) => enterKey(e, onEnter)}
        placeholder="무기한"
        aria-label={label}
        className={`${inputClass} !pr-7 text-right tabular-nums`}
      />
      <span aria-hidden className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] font-bold text-[#8a8a8a] ${value && !disabled ? "" : "invisible"}`}>
        일
      </span>
    </span>
  );
}

// 끌어서 순서 바꾸기 — 마우스 · 손가락 둘 다(pointer). 키보드는 손잡이에서 ↑↓
function useReorder(count: number, move: (from: number, to: number) => void) {
  const lines = useRef<(HTMLDivElement | null)[]>([]);
  const cur = useRef<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const handle = (j: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (count < 2 || e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      cur.current = j;
      setDrag(j);
    },
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
      const c = cur.current;
      if (c == null) return;
      let to = c;
      lines.current.forEach((el, i) => {
        if (!el || i === c) return;
        const r = el.getBoundingClientRect();
        const mid = r.top + r.height / 2;
        if (i < c && e.clientY < mid) to = Math.min(to, i);
        if (i > c && e.clientY > mid) to = Math.max(to, i);
      });
      if (to !== c) {
        move(c, to);
        cur.current = to;
        setDrag(to);
      }
    },
    onPointerUp: () => {
      cur.current = null;
      setDrag(null);
    },
    onPointerCancel: () => {
      cur.current = null;
      setDrag(null);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      const to = j + (e.key === "ArrowUp" ? -1 : 1);
      if (to >= 0 && to < count) move(j, to);
    },
  });
  return { lines, drag, handle };
}

export function RewardLines<K extends RewardKind = BaseRewardKind>({
  title,
  tone,
  rows,
  max = 4,
  kinds = ["xp", "point", "role", "item"] as K[],
  roles = [],
  items,
  nextKey,
  onChange,
  onEnter,
  lostOf,
  className = "mt-5 pt-4 border-t border-[#ededed]",
}: {
  title: string;
  tone?: string;
  rows: DraftReward<K>[];
  max?: number;
  kinds?: K[];
  roles?: RewardRole[];
  items: PickItem[];
  nextKey: () => string;
  onChange: (next: DraftReward<K>[]) => void;
  onEnter?: () => void;
  // 저장된 아이템을 목록에서 못 찾는가(초안을 버렸거나 지움)
  lostOf?: (r: DraftReward<K>) => boolean;
  className?: string;
}) {
  const set = (j: number, v: DraftReward<K>) => onChange(rows.map((r, i) => (i === j ? v : r)));
  const move = (from: number, to: number) => {
    const next = [...rows];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    onChange(next);
  };
  const add = () => {
    if (rows.length >= max) return;
    onChange([...rows, { key: nextKey(), kind: kinds[0], amount: "", roleId: "", roleName: "", itemId: "", itemName: "", days: "" }]);
  };
  const { lines, drag, handle } = useReorder(rows.length, move);
  const kindOptions = kinds.map((k) => ({ value: k, label: KIND_LABEL[k] }));

  return (
    <div className={className}>
      <div className="flex items-center gap-2 min-h-9">
        {tone && <span aria-hidden className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: tone }} />}
        <span className="text-[14px] font-black">{title}</span>
        <span className="text-[12px] font-bold text-[#8a8a8a] tabular-nums">
          {rows.length}/{max}
        </span>
        <button
          type="button"
          onClick={add}
          disabled={rows.length >= max}
          className="ml-auto h-9 text-[13px] font-extrabold text-[#131313] hover:underline underline-offset-[3px] outline-none focus-visible:underline disabled:text-[#c4c4c4] disabled:no-underline"
        >
          ＋ 보상
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="py-2 text-[13px] font-bold text-[#a3a3a3]">비어 있음</p>
      ) : (
        <div className="mt-1 flex flex-col gap-2">
          {rows.map((r, j) => {
            const name = `${title} 보상 ${j + 1}`;
            const it = r.kind === "item" ? items.find((x) => x._id === r.itemId) : undefined;
            const noDays = it?.type === "physical";
            const lost = r.kind === "item" && !!r.itemId && !!lostOf?.(r);
            return (
              <div key={r.key} ref={(el) => { lines.current[j] = el; }} className={`rounded-lg transition-colors ${drag === j ? "bg-[#f5f5f5]" : ""}`}>
                {/* 폰(좁은 칸)에서 아이템 줄은 값 칸(아이템 + 기간)을 아랫줄로 내린다 — 한 줄에 넣으면 아이템 이름이 안 보였다 */}
                <div className={`flex items-center gap-1 ${r.kind === "item" ? "flex-wrap sm:flex-nowrap gap-y-1.5" : ""}`}>
                  <button
                    type="button"
                    aria-label={`${name} 순서 바꾸기`}
                    title="끌어서 순서 바꾸기"
                    disabled={rows.length < 2}
                    {...handle(j)}
                    className="shrink-0 w-6 h-10 flex items-center justify-center text-[#a3a3a3] hover:text-[#131313] cursor-grab active:cursor-grabbing touch-none outline-none focus-visible:text-[#131313] disabled:opacity-30 disabled:cursor-default"
                  >
                    <svg aria-hidden viewBox="0 0 10 16" className="w-2.5 h-4" fill="currentColor">
                      {[2, 8, 14].map((y) => (
                        <React.Fragment key={y}>
                          <circle cx="2.5" cy={y} r="1.4" />
                          <circle cx="7.5" cy={y} r="1.4" />
                        </React.Fragment>
                      ))}
                    </svg>
                  </button>
                  <Dropdown
                    theme="light"
                    className="shrink-0 w-[76px]"
                    value={r.kind}
                    buttonClassName={KIND_BTN}
                    options={kindOptions}
                    onChange={(v) => set(j, { ...r, kind: v as K })}
                  />
                  <div className={`min-w-0 flex items-center gap-2 ${r.kind === "item" ? "order-last basis-full pl-7 sm:order-none sm:basis-0 sm:flex-1 sm:pl-0" : "flex-1"}`}>
                    {AMOUNT_KIND[r.kind] ? (
                      <UnitInput
                        className="flex-1"
                        value={r.amount}
                        onChange={(v) => set(j, { ...r, amount: v })}
                        unit={AMOUNT_KIND[r.kind]!.unit}
                        placeholder={AMOUNT_KIND[r.kind]!.hint}
                        label={`${name} 수량`}
                        onEnter={onEnter}
                      />
                    ) : r.kind === "role" ? (
                      <Dropdown
                        theme="light"
                        className="min-w-0 flex-1"
                        value={r.roleId}
                        placeholder="역할 고르기"
                        buttonClassName={ROLE_BTN}
                        onChange={(v) => set(j, { ...r, roleId: v, roleName: roles.find((x) => x.id === v)?.name || "" })}
                        options={roles.map((x) => ({ value: x.id, label: x.name, color: x.color }))}
                      />
                    ) : (
                      <>
                        <div className="min-w-0 flex-1">
                          <ItemPicker
                            items={items}
                            value={r.itemId}
                            invalid={lost}
                            label={`${name} 아이템`}
                            onChange={(id, x) => set(j, { ...r, itemId: id, itemName: x?.name || "", days: x?.type === "physical" ? "" : r.days })}
                          />
                        </div>
                        <DaysInput value={r.days} disabled={!!noDays} label={`${name} 기간(일)`} onEnter={onEnter} onChange={(v) => set(j, { ...r, days: v })} />
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`${name} 지우기`}
                    onClick={() => onChange(rows.filter((_, i) => i !== j))}
                    className={`shrink-0 w-8 h-10 flex items-center justify-center rounded-lg ${r.kind === "item" ? "ml-auto sm:ml-0" : ""} text-[#a3a3a3] hover:text-[#d01634] outline-none focus-visible:text-[#d01634]`}
                  >
                    <svg aria-hidden viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2}>
                      <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </div>
                {lost && (
                  <p role="alert" className="mt-1 ml-[118px] text-[12px] font-bold text-[#d01634] break-keep">
                    찾을 수 없는 아이템입니다{r.itemName ? ` (${r.itemName})` : ""}. 다시 고르거나 지워 주십시오.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── 표에 보이는 보상 ────────────────────────────────────────
//    아이템 = 아이콘 + 이름 + 기간, XP · 빙옥 = 굵은 숫자 + 작은 단위, 역할 = 색 점 + 이름. 여러 개는 줄바꿈하며 옆으로
export function RewardChips({
  list,
  itemOf,
  roleOf,
  empty = "—",
  tail,
  className = "",
}: {
  list: ShownReward[];
  itemOf: (id: string) => PickItem | null | undefined;
  roleOf?: (id: string) => RewardRole | null | undefined;
  empty?: React.ReactNode;
  // 아이템 뒤에 붙일 것(반영 전 등)
  tail?: (r: ShownReward) => React.ReactNode;
  className?: string;
}) {
  if (!list.length) return <span className={`text-[13px] font-bold text-[#c4c4c4] ${className}`}>{empty}</span>;
  return (
    <span className={`inline-flex flex-wrap items-center gap-x-4 gap-y-1.5 min-w-0 ${className}`}>
      {list.map((r, j) => {
        if (r.kind === "tank")
          return (
            <span key={j} className="inline-flex items-baseline gap-1 whitespace-nowrap">
              <span className="text-[11px] font-extrabold text-[#8a8a8a]">연료 탱크</span>
              <b className="text-[14px] font-black tabular-nums text-[#14708f]">+{Number(r.amount || 0).toLocaleString()}</b>
              <span className="text-[11px] font-extrabold text-[#8a8a8a]">칸</span>
            </span>
          );
        if (r.kind === "xp" || r.kind === "point" || r.kind === "fuel" || r.kind === "coin")
          return (
            <span key={j} className="inline-flex items-baseline gap-1 whitespace-nowrap">
              <b className={`text-[14px] font-black tabular-nums ${r.kind === "point" ? "text-[#2d7f75]" : r.kind === "fuel" ? "text-[#14708f]" : r.kind === "coin" ? "text-[#b4232f]" : "text-[#131313]"}`}>{Number(r.amount || 0).toLocaleString()}</b>
              <span className="text-[11px] font-extrabold text-[#8a8a8a]">{AMOUNT_KIND[r.kind as RewardKind]?.unit}</span>
            </span>
          );
        if (r.kind === "role") {
          const role = roleOf?.(r.roleId || "");
          return (
            <span key={j} className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
              <span aria-hidden className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: role?.color || "#a3a3a3" }} />
              <b className="truncate text-[13px] font-bold text-[#131313]">{role?.name || r.roleName || "역할 없음"}</b>
              <span className="shrink-0 text-[11px] font-extrabold text-[#8a8a8a]">역할</span>
            </span>
          );
        }
        if (r.kind === "item") {
          const it = itemOf(r.itemId || "");
          return (
            <span key={j} className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
              {it ? <span className="shrink-0 inline-flex">{itemIconOf(it, 22)}</span> : <span aria-hidden className="shrink-0 w-[22px] h-[22px] rounded-md border border-dashed border-[#d01634]" />}
              <b className={`truncate text-[13px] font-bold ${it ? "text-[#131313]" : "text-[#d01634]"}`}>{it?.shortName || it?.name || r.itemName || "아이템 없음"}</b>
              {r.days ? <span className="shrink-0 text-[11px] font-extrabold text-[#8a8a8a] tabular-nums">{Number(r.days).toLocaleString()}일</span> : null}
              {tail?.(r)}
            </span>
          );
        }
        return null;
      })}
    </span>
  );
}
