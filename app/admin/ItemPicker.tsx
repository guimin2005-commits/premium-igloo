"use client";

// 📌 2026-11-15 공용 아이템 고르기(운영자 "아이템 선택하는 거나 그런 사소한 것들의 기능 · 디자인 변화가 시급") —
//    아이템 130여 개를 한 줄 목록(펼침 단추)으로 내려 보던 것을 찾기 · 그룹 · 종류로 고르게 한다.
//    PC = 단추 아래(모자라면 위) 뜨는 판(문서에 붙여 상세 칸 스크롤에 잘리지 않는다) / 폰 = 아래에서 올라오는 판.
//    왼쪽 그룹(상점 그룹 순서 그대로) · 위 찾기(이름 · 그룹 · 종류) · 종류 글자 거르기 · 최근 고른 것(이 브라우저) · ↑↓ Enter Esc
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ItemIcon from "../components/ItemIcon";
import { itemTypeLabel, itemTypeColor } from "@/lib/items";
import { rarityOf } from "@/lib/rarity";
import { CloseBtn, sfxTick, useBackdrop, useMedia } from "./ui";

export type PickItem = {
  _id: string;
  name: string;
  shortName?: string;
  icon?: string;
  imageUrl?: string;
  color?: string;
  type?: string;
  group?: string;
  categoryLabel?: string;
  rarity?: string;
  _draft?: string | boolean;
};

const RECENT_KEY = "admin:itemPicker:recent";
const RECENT_MAX = 8;
const ALL = "__all";
const RECENT = "__recent";
const NO_GROUP = "기타";

const readRecent = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
};
const pushRecent = (id: string) => {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...readRecent().filter((x) => x !== id)].slice(0, RECENT_MAX)));
  } catch {}
};

const nameOf = (it: PickItem) => it.shortName || it.name || "";
const catOf = (it: PickItem) => it.categoryLabel || itemTypeLabel(it.type || "") || "";
const groupOf = (it: PickItem) => (it.group || "").trim() || NO_GROUP;
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, "");
const isDraft = (it: PickItem) => it._draft === "new" || it._draft === true;

export const itemIconOf = (it: PickItem | null | undefined, size: number, dim = false) =>
  it ? <ItemIcon icon={it.icon} imageUrl={it.imageUrl} type={it.type} size={size} dim={dim} color={it.color || itemTypeColor(it.type || "")} /> : null;

// 찾은 글자 굵게 — 공백을 무시하고 찾았으므로 원문에서 그 자리를 다시 짚는다
function Mark({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const map: number[] = [];
  let flat = "";
  for (let i = 0; i < text.length; i++) {
    if (/\s/.test(text[i])) continue;
    map.push(i);
    flat += text[i].toLowerCase();
  }
  const at = flat.indexOf(q);
  if (at < 0) return <>{text}</>;
  const s = map[at];
  const e = map[at + q.length - 1] + 1;
  return (
    <>
      {text.slice(0, s)}
      <span className="text-[#e91e3f]">{text.slice(s, e)}</span>
      {text.slice(e)}
    </>
  );
}

function RarityTag({ v }: { v?: string }) {
  if (!v) return null;
  const r = rarityOf(v);
  return (
    <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-extrabold text-[#5a5a5a]">
      <span aria-hidden className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: r.c }} />
      {r.l}
    </span>
  );
}

export default function ItemPicker({
  items,
  value,
  onChange,
  label = "아이템 고르기",
  placeholder = "아이템 고르기",
  emptyLabel,
  emptyText = "등록된 아이템이 없습니다",
  invalid = false,
  disabled = false,
  hint,
  className = "",
}: {
  // 목록이 비었을 때 단추 글자(불러오는 중 등)
  emptyText?: string;
  items: PickItem[];
  value: string;
  onChange: (id: string, item: PickItem | null) => void;
  label?: string;
  placeholder?: string;
  // 있으면 맨 위에 「없음」 줄 — 비워 둘 수 있는 칸(항해 선택지 등)
  emptyLabel?: string;
  invalid?: boolean;
  disabled?: boolean;
  // 줄 오른쪽 작은 글자(반영 전 등) — 없으면 희귀도
  hint?: (it: PickItem) => React.ReactNode;
  className?: string;
}) {
  const wide = useMedia("(min-width: 768px)");
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<string>(ALL);
  const [cat, setCat] = useState<string>("");
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; height: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);

  const picked = useMemo(() => items.find((it) => it._id === value) || null, [items, value]);
  const groups = useMemo(() => {
    const order: string[] = [];
    const count: Record<string, number> = {};
    for (const it of items) {
      const g = groupOf(it);
      if (!(g in count)) {
        order.push(g);
        count[g] = 0;
      }
      count[g]++;
    }
    // 그룹 없는 것은 맨 끝
    const i = order.indexOf(NO_GROUP);
    if (i >= 0) order.push(order.splice(i, 1)[0]);
    return order.map((g) => ({ g, n: count[g] }));
  }, [items]);
  const recentItems = useMemo(() => recent.map((id) => items.find((it) => it._id === id)).filter((x): x is PickItem => !!x), [recent, items]);

  const qn = norm(q);
  // 찾기 중이면 그룹을 넘어 전체에서
  const scope = useMemo(() => {
    if (qn) return items.filter((it) => [nameOf(it), it.name, it.group || "", catOf(it)].some((s) => norm(s).includes(qn)));
    if (group === RECENT) return recentItems;
    if (group === ALL) return items;
    return items.filter((it) => groupOf(it) === group);
  }, [qn, group, items, recentItems]);
  const cats = useMemo(() => {
    const m = new Map<string, number>();
    for (const it of scope) m.set(catOf(it), (m.get(catOf(it)) || 0) + 1);
    return [...m.entries()].filter(([c]) => c);
  }, [scope]);
  const list = useMemo(() => (cat && cats.some(([c]) => c === cat) ? scope.filter((it) => catOf(it) === cat) : scope), [scope, cat, cats]);
  // 「없음」 줄은 찾기 · 거르기가 없을 때 전체 맨 위에만
  const showEmpty = !!emptyLabel && !qn && !cat && group === ALL;
  const rows: (PickItem | null)[] = showEmpty ? [null, ...list] : list;
  const subOf = (it: PickItem) => (qn || group === ALL || group === RECENT ? [groupOf(it), catOf(it)] : [catOf(it)]).filter(Boolean);

  const place = useCallback(() => {
    const b = btn.current;
    if (!b) return;
    const r = b.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(600, vw - 32);
    const left = Math.min(Math.max(16, r.right - width), vw - width - 16);
    const want = Math.min(460, vh - 32);
    const below = vh - r.bottom - 16;
    const above = r.top - 16;
    if (below >= want || below >= above) setPos({ left, width, top: r.bottom + 6, height: Math.min(want, below - 6) });
    else setPos({ left, width, bottom: vh - r.top + 6, height: Math.min(want, above - 6) });
  }, []);

  const show = () => {
    if (disabled) return;
    setRecent(readRecent());
    setQ("");
    setCat("");
    // 고른 것이 있으면 그 그룹을 연다
    setGroup(picked ? groupOf(picked) : readRecent().some((id) => items.some((it) => it._id === id)) ? RECENT : ALL);
    setActive(0);
    if (wide) place();
    setOpen(true);
  };
  const close = useCallback((focus = true) => {
    setOpen(false);
    if (focus) requestAnimationFrame(() => btn.current?.focus());
  }, []);
  const pick = (it: PickItem | null) => {
    sfxTick();
    if (it) pushRecent(it._id);
    onChange(it ? it._id : "", it);
    close();
  };

  // 고른 줄을 처음 열 때 보이게
  useLayoutEffect(() => {
    if (!open) return;
    const i = rows.findIndex((it) => (it ? it._id === value : value === ""));
    if (i >= 0) setActive(i);
    requestAnimationFrame(() => {
      search.current?.focus({ preventScroll: true });
      listRef.current?.querySelector<HTMLElement>('[data-on="1"]')?.scrollIntoView({ block: "center" });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => setActive(0), [qn, group, cat]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-row="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  // PC 판 — 바깥 누르기 · Esc 로 닫고, 스크롤 · 창 크기에 따라 자리를 다시 잡는다
  useEffect(() => {
    if (!open || !wide) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (panel.current?.contains(t) || btn.current?.contains(t)) return;
      close(false);
    };
    const onScroll = (e: Event) => {
      if (panel.current && e.target instanceof Node && panel.current.contains(e.target)) return;
      place();
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, wide, place, close]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(rows.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (rows.length) pick(rows[Math.min(active, rows.length - 1)]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };
  const sheetBackdrop = useBackdrop(() => close());

  const groupBtn = (key: string, text: string, n: number | null, vertical: boolean) => {
    const on = !qn && group === key;
    return (
      <button
        key={key}
        type="button"
        onClick={() => {
          setQ("");
          setCat("");
          setGroup(key);
        }}
        aria-pressed={on}
        className={
          vertical
            ? `w-full flex items-center gap-1.5 h-9 pl-3 pr-2 text-left text-[13px] whitespace-nowrap outline-none focus-visible:underline transition-colors ${
                on ? "font-black text-[#131313] shadow-[inset_2px_0_0_#131313]" : "font-bold text-[#5a5a5a] hover:text-[#131313]"
              }`
            : `shrink-0 inline-flex items-center gap-1 h-9 text-[13px] whitespace-nowrap outline-none focus-visible:underline transition-colors ${
                on ? "font-black text-[#131313] shadow-[inset_0_-2px_0_#131313]" : "font-bold text-[#5a5a5a]"
              }`
        }
      >
        <span className="min-w-0 truncate">{text}</span>
        {n != null && <span className="shrink-0 text-[11px] font-extrabold text-[#a3a3a3] tabular-nums">{n}</span>}
      </button>
    );
  };
  const groupButtons = (vertical: boolean) => (
    <>
      {recentItems.length > 0 && groupBtn(RECENT, "최근", null, vertical)}
      {groupBtn(ALL, "전체", items.length, vertical)}
      {groups.map(({ g, n }) => groupBtn(g, g, n, vertical))}
    </>
  );

  const body = (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* 찾기 */}
      <div className={`shrink-0 ${wide ? "p-3 pb-2" : "px-5 pt-3 pb-2"}`}>
        <label className="flex items-center gap-2 h-10 px-3 rounded-lg border border-[#131313] bg-white">
          <svg aria-hidden viewBox="0 0 24 24" className="w-4 h-4 shrink-0 text-[#8a8a8a]" fill="none" stroke="currentColor" strokeWidth={2.2}>
            <circle cx="11" cy="11" r="7" />
            <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
          </svg>
          <input
            ref={search}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="이름, 그룹, 종류"
            aria-label={`${label} 찾기`}
            className="min-w-0 flex-1 h-full bg-transparent text-[14px] font-bold outline-none placeholder:font-medium placeholder:text-[#a3a3a3]"
          />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label="찾기 지우기" className="shrink-0 w-6 h-6 rounded-full text-[#8a8a8a] hover:text-[#131313] text-[13px] font-black">
              ×
            </button>
          )}
        </label>
      </div>
      {/* 폰은 그룹을 가로 글자 줄로 */}
      {!wide && <div className="shrink-0 flex gap-4 px-5 overflow-x-auto overscroll-contain border-b border-[#ededed] [scrollbar-width:none]">{groupButtons(false)}</div>}
      <div className="flex-1 min-h-0 flex">
        {wide && <div className="shrink-0 w-[152px] py-1 overflow-y-auto overscroll-contain border-r border-[#ededed]">{groupButtons(true)}</div>}
        <div className="flex-1 min-w-0 flex flex-col">
          {cats.length > 1 && (
            <div className={`shrink-0 flex gap-3.5 overflow-x-auto overscroll-contain [scrollbar-width:none] ${wide ? "px-4" : "px-5"} border-b border-[#f2f2f2]`}>
              {[["", scope.length] as [string, number], ...cats].map(([c, n]) => {
                const on = cat === c;
                return (
                  <button
                    key={c || "all"}
                    type="button"
                    onClick={() => setCat(c)}
                    aria-pressed={on}
                    className={`shrink-0 inline-flex items-center gap-1 h-9 text-[12px] whitespace-nowrap outline-none focus-visible:underline ${
                      on ? "font-black text-[#131313] shadow-[inset_0_-2px_0_#131313]" : "font-bold text-[#5a5a5a] hover:text-[#131313]"
                    }`}
                  >
                    {c || "모든 종류"}
                    <span className="text-[11px] font-extrabold text-[#a3a3a3] tabular-nums">{n}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div ref={listRef} role="listbox" aria-label={label} className="flex-1 min-h-0 overflow-y-auto overscroll-contain py-1">
            {rows.length === 0 ? (
              <p className="px-4 py-10 text-center text-[13px] font-bold text-[#8a8a8a]">{items.length ? "찾는 아이템이 없습니다" : "등록된 아이템이 없습니다"}</p>
            ) : (
              rows.map((it, i) => {
                const on = it ? it._id === value : value === "";
                const act = i === active;
                return (
                  <button
                    key={it ? it._id : "__none"}
                    type="button"
                    role="option"
                    aria-selected={on}
                    data-row={i}
                    data-on={on ? "1" : undefined}
                    onMouseMove={() => active !== i && setActive(i)}
                    onClick={() => pick(it)}
                    className={`w-full flex items-center gap-3 ${wide ? "h-12 px-4" : "h-14 px-5"} text-left outline-none ${act ? "bg-[#f5f5f5]" : ""}`}
                  >
                    {it ? (
                      <span className={`shrink-0 inline-flex items-center justify-center ${wide ? "w-8 h-8" : "w-9 h-9"}`}>{itemIconOf(it, wide ? 30 : 34)}</span>
                    ) : (
                      <span aria-hidden className={`shrink-0 ${wide ? "w-8 h-8" : "w-9 h-9"} rounded-full border border-dashed border-[#c4c4c4]`} />
                    )}
                    <span className="min-w-0 flex-1 flex flex-col">
                      <span className={`truncate text-[14px] ${on ? "font-black" : "font-bold"} text-[#131313]`}>{it ? <Mark text={nameOf(it)} q={qn} /> : emptyLabel}</span>
                      {it && (
                        <span className="truncate text-[12px] font-bold text-[#8a8a8a]">
                          {subOf(it).map((s, k) => (
                            <span key={k} className={k ? "ml-2" : ""}>
                              {s}
                            </span>
                          ))}
                          {isDraft(it) && <span className="ml-2 text-[#b45309]">반영 전</span>}
                        </span>
                      )}
                    </span>
                    {it && (hint ? hint(it) : <RarityTag v={it.rarity} />)}
                    <span aria-hidden className={`shrink-0 w-4 text-[14px] font-black ${on ? "text-[#131313]" : "text-transparent"}`}>
                      ✓
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button
        ref={btn}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={picked ? `${label}: ${nameOf(picked)}` : label}
        onClick={() => (open ? close(false) : show())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            show();
          }
        }}
        className={`w-full min-w-0 flex items-center gap-2.5 min-h-10 px-3 rounded-lg border bg-white text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/10 disabled:opacity-50 disabled:cursor-default ${
          open ? "border-[#131313]" : invalid ? "border-[#e91e3f]" : "border-[#a3a3a3] hover:border-[#131313]"
        } ${className}`}
      >
        {picked ? (
          <>
            <span className="shrink-0 inline-flex">{itemIconOf(picked, 24)}</span>
            {/* 좁은 칸(보상 한 줄)에서는 종류가 먼저 줄고 이름은 남는다 */}
            <span className="min-w-0 flex-1 flex items-baseline gap-2 overflow-hidden">
              <span className="shrink-0 max-w-full truncate text-[14px] font-bold text-[#131313]">{nameOf(picked)}</span>
              <span className="min-w-0 truncate text-[12px] font-bold text-[#8a8a8a]">{catOf(picked)}</span>
            </span>
          </>
        ) : (
          <span className={`min-w-0 flex-1 truncate text-[14px] ${value === "" && emptyLabel ? "font-bold text-[#131313]" : "font-medium text-[#a3a3a3]"}`}>
            {value === "" && emptyLabel ? emptyLabel : items.length ? placeholder : emptyText}
          </span>
        )}
        <svg aria-hidden viewBox="0 0 24 24" className={`w-4 h-4 shrink-0 text-[#8a8a8a] transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          wide ? (
            pos && (
              <div
                ref={panel}
                data-admin-layer
                role="dialog"
                aria-label={label}
                className="fixed z-[128] flex flex-col rounded-2xl border border-[#ededed] bg-white text-[#131313] shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)] overflow-hidden overlay-in"
                style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, height: pos.height }}
              >
                {body}
              </div>
            )
          ) : (
            <div data-admin-layer className="fixed inset-0 z-[126] flex items-end bg-black/40 overlay-in" {...sheetBackdrop}>
              <div
                ref={panel}
                role="dialog"
                aria-modal="true"
                aria-label={label}
                onClick={(e) => e.stopPropagation()}
                className="w-full h-[86dvh] flex flex-col rounded-t-2xl bg-white text-[#131313] pb-[env(safe-area-inset-bottom)]"
              >
                <div className="shrink-0 flex items-center gap-3 px-5 pt-5 pb-1">
                  <h2 className="min-w-0 flex-1 text-[17px] font-black tracking-tight">아이템 고르기</h2>
                  <CloseBtn onClick={() => close()} />
                </div>
                {body}
              </div>
            </div>
          ),
          document.body,
        )}
    </>
  );
}
