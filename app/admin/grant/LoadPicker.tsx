"use client";

// 📌 받는 사람 「불러오기」 — 관리 › 지급 · 알림 발송이 같이 쓴다(시안 .claude/mockups/admin-level/ledger/시안-지급칸-1-3.png)
//    대상 칸 위 단추 → 역할 · 음성 채널 · 활동(최근 30일 활동 · 괴담회 참여자) · 지난 지급 탭. 고르면 그 사람들(유저 ID)을 대상 칸에 더한다(이미 든 사람은 그대로 — 부르는 쪽이 합친다).
//    PC 는 단추 아래 작은 판(대상 칸 폭 — 부르는 쪽 칸 묶음이 relative), 폰은 아래에서 한 장 더 올라오는 판.
//    everyone — 알림은 XP 기록이 없는 서버 멤버도 받는다(지급은 XP 기록이 있는 사람만). max — 한 번에 넣을 수 있는 사람
//    역할 · 음성 · 활동은 app/api/admin/grant-sources, 지난 지급은 내역 목록(/api/xp/grant · /api/admin/items/grant)을 한 번에 준 묶음(batchRows)으로
import { useEffect, useRef, useState } from "react";
import { groupOrders } from "@/lib/orderGroups";
import { MAX_TARGETS } from "@/lib/adminTargetKeys";
import { Segmented, dayLabel, useMedia, useBackdrop } from "../ui";
import { batchRows, kstDayOf, type LRow } from "./ledgerParts";

type Role = { id: string; name: string; color: string; count: number };
type Ch = { id: string; name: string; users: { userId: string; name: string }[] };
type Past = { k: string; label: string; count: number; at: string; ids: string[] };
type Group = { id: string; name: string; count: number };
type Tab = "role" | "voice" | "group" | "past";
const KST = 9 * 3600e3;
const hhmm = (at: string) => new Date(new Date(at).getTime() + KST).toISOString().slice(11, 16);
const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))];

export default function LoadPicker({ onPick, disabled = false, everyone = false, max = MAX_TARGETS }: { onPick: (ids: string[], label: string) => void; disabled?: boolean; everyone?: boolean; max?: number }) {
  const [open, setOpen] = useState(false);
  const wide = useMedia("(min-width: 768px)");
  const [tab, setTab] = useState<Tab>("role");
  const [roles, setRoles] = useState<Role[] | null>(null);
  const [chs, setChs] = useState<Ch[] | null>(null);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [past, setPast] = useState<Past[] | null>(null);
  const [err, setErr] = useState<Partial<Record<Tab, string>>>({});
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const wrap = useRef<HTMLSpanElement>(null);
  const close = () => setOpen(false);
  const src = `/api/admin/grant-sources?${everyone ? "members=1&" : ""}`;
  const sheetBackdrop = useBackdrop(close);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (wide && wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); setOpen(false); } };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); window.removeEventListener("keydown", onKey); };
  }, [open, wide]);

  // 탭마다 처음 열 때 읽는다 — 음성은 지금 있는 사람이라 열 때마다 새로
  useEffect(() => {
    if (!open) return;
    let alive = true;
    const fail = (t: Tab, m: string) => alive && setErr((e) => ({ ...e, [t]: m }));
    if (tab === "role" && roles === null) {
      fetch(`${src}kind=roles`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => { if (!alive) return; if (d?.success) setRoles(d.data.roles || []); else fail("role", d?.message || "역할을 불러오지 못했습니다."); })
        .catch(() => fail("role", "역할을 불러오지 못했습니다."));
    }
    if (tab === "voice") {
      setChs(null);
      fetch(`${src}kind=voice`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => { if (!alive) return; if (d?.success) setChs(d.data.channels || []); else fail("voice", d?.message || "음성 채널을 불러오지 못했습니다."); })
        .catch(() => fail("voice", "음성 채널을 불러오지 못했습니다."));
    }
    if (tab === "group" && groups === null) {
      fetch(`${src}kind=groups`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => { if (!alive) return; if (d?.success) setGroups(d.data.groups || []); else fail("group", d?.message || "목록을 불러오지 못했습니다."); })
        .catch(() => fail("group", "목록을 불러오지 못했습니다."));
    }
    if (tab === "past" && past === null) {
      Promise.all([
        fetch("/api/xp/grant?limit=200", { cache: "no-store" }).then((r) => r.json()),
        // 아이템은 사람 × 수량만큼 건이 있어(추첨권 ×20 을 148명 = 2,960건) 넉넉히 — 적게 읽으면 한 번에 준 묶음이 잘려 사람 수가 줄어든다
        fetch("/api/admin/items/grant?limit=3000", { cache: "no-store" }).then((r) => r.json()),
      ])
        .then(([m, it]) => {
          if (!alive) return;
          const rows: LRow[] = [
            ...(Array.isArray(m?.data) ? m.data : []).filter((g: any) => g.kind !== "reset").map((g: any) => ({
              k: "m" + g._id, src: "manual" as const, kind: "수동", at: g.createdAt, userId: g.userId || "", name: g.userName || "",
              amount: g.amount || 0, unit: (g.currency === "point" ? "빙옥" : "XP") as "XP" | "빙옥", note: g.reason || "관리자 지급",
            })),
            ...(groupOrders(Array.isArray(it?.data) ? it.data : []) as any[]).map((g) => ({
              k: "i" + g._id, src: "item" as const, kind: "아이템", at: g.createdAt, userId: g.userId || "", name: g.userName || "",
              qty: g.qty || 1, note: g.itemName || "아이템", grant: g,
            })),
          ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
          setPast(
            batchRows(rows).slice(0, 40).map((b) => {
              const r0 = b.rows[0];
              const label = r0.src === "item" ? r0.grant?.bundleName || `${r0.grant?.itemName || "아이템"} ×${r0.qty || 1}` : `${r0.note} ${r0.unit}`;
              return { k: b.k, label, count: b.rows.length, at: r0.at, ids: uniq(b.rows.map((r) => r.userId)) };
            })
          );
        })
        .catch(() => fail("past", "지난 지급을 불러오지 못했습니다."));
    }
    return () => { alive = false; };
  }, [open, tab, roles, groups, past, src]);

  // 역할 · 활동 — 고르면 그때 명단을 읽는다
  const pickList = async (kind: "role" | "group", r: { id: string; name: string }) => {
    if (busy) return;
    setBusy(r.id);
    const d = await fetch(`${src}kind=${kind}&id=${encodeURIComponent(r.id)}`, { cache: "no-store" }).then((x) => x.json()).catch(() => null);
    setBusy("");
    if (!d?.success) { setErr((e) => ({ ...e, [kind]: d?.message || "명단을 불러오지 못했습니다." })); return; }
    onPick(uniq((d.data.users || []).map((u: { userId: string }) => u.userId)), r.name);
    close();
  };
  const pick = (ids: string[], label: string) => { onPick(ids, label); close(); };

  const shownRoles = (roles || []).filter((r) => !q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase()));
  const rowCls = "group/pk w-full flex items-center gap-2.5 min-h-11 px-2.5 py-2 rounded-xl text-left outline-none transition-colors hover:bg-[#f7f7f7] focus-visible:bg-[#f2f2f2] disabled:opacity-40 disabled:hover:bg-transparent";
  // 📌 2026-11-15 상자 걷기 — 「넣기」는 검정 알약 대신 밑줄 글자
  const put = <span aria-hidden className="shrink-0 text-[12px] font-black text-[#131313] underline underline-offset-[3px] opacity-0 group-hover/pk:opacity-100 group-focus-visible/pk:opacity-100">넣기</span>;
  const count = (n: number, pre = "") => <em className="not-italic shrink-0 text-[12px] font-extrabold text-[#8a8a8a] tabular-nums">{pre}{n.toLocaleString()}명</em>;
  const tooMany = <em className="not-italic shrink-0 text-[12px] font-extrabold text-[#d01634]">{max}명 넘음</em>;
  const loading = <div className="space-y-1.5 py-1">{[0, 1, 2, 3].map((i) => <div key={i} className="h-10 rounded-xl bg-[#f7f7f7] animate-pulse" />)}</div>;
  const empty = (t: string) => <p className="py-8 text-center text-[13px] font-bold text-[#8a8a8a]">{t}</p>;
  const errLine = (t?: string) => (t ? <p className="py-8 text-center text-[13px] font-bold text-[#d01634]">{t}</p> : null);

  const body = (
    <div className="flex flex-col gap-2.5 min-h-0">
      <Segmented
        className="gap-x-5 border-b border-[#ededed] w-full"
        options={[{ v: "role", l: "역할" }, { v: "voice", l: "음성 채널" }, { v: "group", l: "활동" }, { v: "past", l: "지난 지급" }]}
        value={tab}
        onChange={(v) => setTab(v as Tab)}
      />
      {tab === "role" && (
        <>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="역할 이름" aria-label="역할 이름"
            className="w-full h-9 px-3.5 rounded-full border border-[#d4d4d4] bg-white text-[13px] outline-none placeholder:text-[#a3a3a3] focus:border-[#131313]" />
          <ul className="max-h-[300px] md:max-h-[300px] overflow-y-auto overscroll-contain -mx-1 px-1">
            {err.role ? errLine(err.role) : roles === null ? loading : shownRoles.length === 0 ? empty("맞는 역할이 없습니다.") : shownRoles.map((r) => {
              const over = r.count > max;
              return (
                <li key={r.id}>
                  <button type="button" disabled={over || !!busy} onClick={() => pickList("role", r)} className={rowCls} title={over ? `한 번에 ${max}명까지` : undefined}>
                    <i aria-hidden className="shrink-0 w-2.5 h-2.5 rounded-full" style={{ background: r.color || "#c4c4c4" }} />
                    <b className="min-w-0 flex-1 break-keep [overflow-wrap:anywhere] text-[14px] font-black">{r.name}</b>
                    {busy === r.id ? <span className="shrink-0 text-[12px] font-bold text-[#8a8a8a]">불러오는 중</span> : over ? tooMany : <>{count(r.count)}{put}</>}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {tab === "voice" && (
        <ul className="max-h-[340px] overflow-y-auto overscroll-contain -mx-1 px-1">
          {err.voice ? errLine(err.voice) : chs === null ? loading : chs.length === 0 ? empty("지금 음성 채널에 있는 사람이 없습니다.") : chs.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => pick(uniq(c.users.map((u) => u.userId)), c.name)} className={rowCls} title={c.users.map((u) => u.name).join(", ")}>
                <span aria-hidden className="shrink-0 text-[13px]">🔊</span>
                <span className="min-w-0 flex-1">
                  <b className="block break-keep [overflow-wrap:anywhere] text-[14px] font-black">{c.name}</b>
                  <small className="block break-keep [overflow-wrap:anywhere] text-[11px] font-bold text-[#a3a3a3]">{c.users.map((u) => u.name).join(", ")}</small>
                </span>
                {count(c.users.length, "지금 ")}{put}
              </button>
            </li>
          ))}
        </ul>
      )}
      {tab === "group" && (
        <ul className="-mx-1 px-1">
          {err.group ? errLine(err.group) : groups === null ? loading : groups.map((g) => {
            const over = g.count > max;
            return (
              <li key={g.id}>
                <button type="button" disabled={over || !g.count || !!busy} onClick={() => pickList("group", g)} className={rowCls}>
                  <b className="min-w-0 flex-1 break-keep [overflow-wrap:anywhere] text-[14px] font-black">{g.name}</b>
                  {busy === g.id ? <span className="shrink-0 text-[12px] font-bold text-[#8a8a8a]">불러오는 중</span> : over ? tooMany : <>{count(g.count)}{put}</>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {tab === "past" && (
        <ul className="max-h-[340px] overflow-y-auto overscroll-contain -mx-1 px-1">
          {err.past ? errLine(err.past) : past === null ? loading : past.length === 0 ? empty("지난 지급이 없습니다.") : past.map((p) => {
            const over = p.ids.length > max;
            return (
              <li key={p.k}>
                <button type="button" disabled={over || !p.ids.length} onClick={() => pick(p.ids, p.label)} className={rowCls}>
                  <span className="min-w-0 flex-1">
                    <b className="block break-keep [overflow-wrap:anywhere] text-[14px] font-black">{p.label}</b>
                    <small className="block text-[11px] font-bold text-[#a3a3a3] tabular-nums">{dayLabel(kstDayOf(p.at))} {hhmm(p.at)}</small>
                  </span>
                  {over ? tooMany : <>{count(p.count)}{put}</>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  return (
    <span ref={wrap} className="inline-flex">
      <button
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
        // 📌 2026-11-15 상자 걷기 — 테 알약 대신 글자 단추(열리면 밑줄)
        className={`inline-flex items-center gap-1 h-5 text-[12px] font-bold text-[#5a5a5a] hover:text-[#131313] outline-none transition-colors focus-visible:underline disabled:opacity-40 ${open ? "underline underline-offset-[3px]" : "hover:underline underline-offset-[3px]"}`}
      >
        불러오기
      </button>
      {open &&
        (wide ? (
          // 대상 칸 묶음(relative) 기준 — 칸 폭 그대로 단추 줄 아래
          <div data-admin-layer role="dialog" aria-label="대상 불러오기" className="absolute left-0 right-0 top-7 z-[70] rounded-2xl border border-[#ededed] bg-white p-3 shadow-[0_28px_56px_-28px_rgba(0,0,0,0.3)] overlay-in">
            {body}
          </div>
        ) : (
          <div data-admin-layer className="fixed inset-0 z-[130] flex items-end bg-black/40 overlay-in" {...sheetBackdrop}>
            <div role="dialog" aria-modal="true" aria-label="대상 불러오기" onClick={(e) => e.stopPropagation()} className="w-full max-h-[70dvh] flex flex-col rounded-t-2xl bg-white text-[#131313] pb-[env(safe-area-inset-bottom)]">
              <div className="shrink-0 flex items-center gap-3 px-4 pt-4 pb-3 border-b border-[#ededed]">
                <h2 className="min-w-0 flex-1 text-[17px] font-black tracking-tight">대상 불러오기</h2>
                <button type="button" aria-label="닫기" onClick={close} className="w-9 h-9 rounded-full bg-[#f2f2f2] text-[#5a5a5a] inline-flex items-center justify-center">
                  <svg aria-hidden viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2}><path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3">{body}</div>
            </div>
          </div>
        ))}
    </span>
  );
}
