"use client";

// 📌 2026-12-23 관리 › 운영 › 지급(운영자 「이대로 만들기」 — 시안 .claude/mockups/admin-tidy/draft-grant/1-지급.png · 4-폰.png).
//    레벨 설정 › 지급·내역, 유저 조회 「지급」, 상점 › 쿠폰 「지급」, 시즌/이벤트 › 코인 › 지급에 흩어져 있던 지급을 한 곳으로.
//    왼쪽 운영진 지급 내역(유저 · 종류 · 기간 · 날짜 묶음), 오른쪽 지급 칸(1280 이상은 늘 붙어 있고 그보다 좁으면 「＋ 지급」으로 연다).
//    줄에서 다시 지급 · 되돌리기를 누르면 지급 칸이 채워진다. 이름을 누르면 그 유저만.
//    봇이 준 것(봇 자동)은 2026-12-24 내역 › 봇 자동으로 옮겼다 — 옛 주소 ?view=bot · ?filter=chat|voice|attend|effect 는 그리로 넘긴다
//    주소: ?filter=<종류>(대기열은 pending · failed) · ?open=grant. 옛 주소 /admin/bot?tab=ledger… 는 레벨 설정이 이리로 넘긴다
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AdminPage, Btn, ConfirmDialog, DetailPane, FormSheet, MenuBtn,
  sfxTick, useAdminGuard, useMedia, useNotice, useToast, type MenuItem,
} from "../ui";
import { GrantButton, GrantConfirm, GrantFields, GRANT_INPUT, PresetMenu, PresetSheet } from "./GrantFields";
import { FILTER_PILL, LedgerItem, PeriodMenu, byDay, dayHead, daySum, pillLabel, useTail, type GrantLite, type LBatch, type LRow, type PayoutLite, type PeriodV, type StatusOf } from "./ledgerParts";
import { useGrantForm } from "./useGrantForm";
import { useLedger, type LedgerUser } from "./useLedger";
import { UserLine, UserPick } from "./UserPick";

const KINDS = [["", "전체"], ["xp", "XP"], ["point", "빙옥"], ["item", "아이템"], ["coupon", "쿠폰"], ["coin", "코인"], ["pending", "대기"], ["failed", "실패"]] as const;
const BOT_KINDS = ["chat", "voice", "attend", "effect"];
const kindOf = (filter: string) => (KINDS.some(([v]) => v === filter) ? filter : "");
const GRANT_STATUS: Record<string, { l: string; tone: "ok" | "warn" | "neutral" }> = {
  pending: { l: "지급 대기", tone: "warn" },
  expired: { l: "만료", tone: "neutral" },
  refunded: { l: "회수", tone: "neutral" },
  cancelled: { l: "취소", tone: "neutral" },
};
const PAY_STATUS: Record<string, { l: string; tone: "warn" | "bad" | "info" }> = {
  pending: { l: "대기", tone: "warn" }, processing: { l: "처리 중", tone: "info" }, failed: { l: "실패", tone: "bad" },
};
// 완료 · 보유는 표시하지 않는다(거의 모든 줄이라 눈에 걸리기만 한다)
const statusOf: StatusOf = (r) =>
  r.payout ? (r.payout.status === "paid" ? null : PAY_STATUS[r.payout.status || "pending"] || PAY_STATUS.pending)
  : r.grant ? (r.grant.status === "completed" ? null : GRANT_STATUS[r.grant.status] || { l: r.grant.status, tone: "neutral" })
  : r.coupon?.status === "used" ? { l: "사용함", tone: "neutral" }
  : null;
// 지급 취소 — 아직 지급되지 않은 XP(대기 · 실패)만(app/api/payout DELETE 와 같은 조건), 지급 완료 — 대기로 남은 빙옥 기록만(PUT)
const cancelable = (p?: PayoutLite) => !!p && p.currency !== "point" && (p.status === "pending" || p.status === "failed");
const completable = (p?: PayoutLite) => !!p && p.currency === "point" && p.status === "pending";
// 역할 이전 · 환불 · 정리 기록은 그 도구가 다룬다 — 사유 · 회수를 두지 않는다(API 도 막는다)
const toolNote = (g?: GrantLite) => /^역할 (이전|환불|정리)/.test(String(g?.adminNote || ""));
const live = (g?: GrantLite) => !!g && (g.status === "pending" || g.status === "completed");
const idsOf = (g: GrantLite) => g.ids || [String(g._id)];

export default function GrantPage() {
  const { isAdmin, gate } = useAdminGuard();
  const { notify, noticeEl } = useNotice();
  const { toast, toastEl } = useToast();
  const params = useSearchParams();
  const router = useRouter();
  const wide = useMedia("(min-width: 1280px)");

  // ── 보기 · 거르기 — 주소가 바뀌면(기능 검색 · 뒤로) 따라간다 ──
  const pf = params.get("filter") || "", po = params.get("open") || "";
  const movedTo = BOT_KINDS.includes(pf) ? `/admin/ledger?tab=bot&filter=${pf}` : params.get("view") === "bot" ? "/admin/ledger?tab=bot" : "";
  useEffect(() => { if (movedTo) router.replace(movedTo); }, [movedTo, router]);
  const urlKey = `${pf}|${po}`;
  const [seen, setSeen] = useState(urlKey);
  const [at, setAt] = useState(() => kindOf(pf));
  const [user, setUser] = useState<LedgerUser | null>(null);
  const [period, setPeriod] = useState<PeriodV>("all");
  const [query, setQuery] = useState("");
  const [openRows, setOpenRows] = useState<Set<string>>(() => new Set());
  const [paneOpen, setPaneOpen] = useState(po === "grant");
  if (urlKey !== seen) {
    setSeen(urlKey);
    setAt(kindOf(pf));
    if (po === "grant") setPaneOpen(true);
  }
  const go = (filter: string) => {
    sfxTick();
    setAt(filter);
    setOpenRows(new Set());
    window.history.replaceState(null, "", `/admin/grant${filter ? `?filter=${filter}` : ""}`);
  };

  const led = useLedger({ on: isAdmin && !movedTo, filter: at, user, period, query, notify });

  // 방금 지급한 줄 강조 — 서버 시각과 몇 초 어긋나도 잡히게 여유를 두고 6초 뒤 끈다
  const [freshFrom, setFreshFrom] = useState(0);
  const freshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (freshTimer.current) clearTimeout(freshTimer.current); }, []);
  const f = useGrantForm({
    presetsOn: isAdmin,
    say: (m, bad) => (bad ? notify(m, true) : toast(m)), // 됐으면 짧은 알림, 안 됐으면 읽고 닫는 창
    toast,
    onDone: (sentAt) => {
      setFreshFrom(sentAt - 15e3);
      if (freshTimer.current) clearTimeout(freshTimer.current);
      freshTimer.current = setTimeout(() => setFreshFrom(0), 6000);
      led.reload();
    },
  });

  // 끝이 보이면 이어 읽는다
  const tail = useTail(led.hasMore && !led.busy, () => void led.more(), led.rows.length);

  // ── 줄에서 하는 일 ──
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ids: string[]; text: string } | null>(null);
  const [revoke, setRevoke] = useState<GrantLite | null>(null);
  const [cancel, setCancel] = useState<PayoutLite | null>(null);
  const act = async (url: string, init: RequestInit, done: string) => {
    if (busy) return false;
    setBusy(true);
    try {
      const r = await fetch(url, { headers: { "Content-Type": "application/json" }, ...init });
      const d = await r.json().catch(() => null);
      const ok = r.ok && !!d?.success;
      toast(ok ? d.message || done : d?.message || d?.error || "처리하지 못했습니다.", !ok);
      led.reload();
      return ok;
    } catch {
      toast("서버와 통신 중 오류가 발생했습니다.", true);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const patchItem = (body: Record<string, unknown>, done: string) => act("/api/admin/items/grant", { method: "PATCH", body: JSON.stringify(body) }, done);
  const saveNote = async () => {
    if (!note) return;
    if (!note.text.trim()) return toast("사유를 입력해 주십시오.", true);
    if (await patchItem({ ids: note.ids, adminNote: note.text }, "사유를 고쳤습니다.")) setNote(null);
  };

  // 다시 지급 · 되돌리기 — 지급 칸을 채우기만 한다(보내는 건 칸의 단추)
  const refill = async (rows: LRow[], undo: boolean) => {
    const r0 = rows[0];
    const g = r0.grant;
    const people = [...new Set(rows.map((r) => r.userId).filter(Boolean))].map((key) => ({ key, amount: "" }));
    const plain = (s?: string) => (s && !/^관리자 (지급|회수)$/.test(s) ? s : "");
    const amts = rows.map((r) => Math.abs(r.amount || 0));
    const amount = amts.every((a) => a === amts[0]) ? String(amts[0]) : "";
    let ok: boolean;
    if (r0.src === "item" && g?.bundleName) {
      ok = await f.fill({ kind: "set", rows: people, setId: g.bundleRef, reason: plain(g.adminNote) });
    } else if (r0.src === "item") {
      const days = String(g?.days || 0);
      const mode = ["0", "7", "30"].includes(days) ? days : "custom";
      ok = await f.fill({ kind: "item", rows: people, itemId: g?.itemRef, daysMode: mode, days: mode === "custom" ? days : "", qty: String(r0.qty || 1), reason: plain(g?.adminNote) });
    } else if (r0.src === "coupon") {
      ok = await f.fill({ kind: "coupon", rows: people, couponId: r0.coupon?.couponId, reason: plain(r0.coupon?.reason) });
    } else if (r0.src === "coin") {
      ok = await f.fill({ kind: "coin", rows: people, eventKey: r0.coin?.eventKey, amount, reason: plain(r0.coin?.reason) });
    } else {
      const neg = (r0.amount || 0) < 0;
      const why = plain(r0.note);
      // 사람마다 달랐던 건은 그 금액 그대로 사람마다 채운다(지급만 — 회수는 한 금액씩이라 금액을 비워 둔다)
      const each = !amount && neg === undo;
      ok = await f.fill({
        kind: r0.unit === "빙옥" ? "point" : "xp", dir: neg === undo ? "give" : "take", each, amount,
        rows: each ? rows.filter((r) => r.userId).map((r) => ({ key: r.userId, amount: String(Math.abs(r.amount || 0)) })) : people,
        reason: undo ? (why ? `${why} 되돌리기` : "되돌리기") : why,
      });
    }
    if (!ok) return;
    setPaneOpen(true);
    toast(undo ? "되돌릴 내용을 지급 칸에 채웠습니다." : "지급 칸에 채웠습니다.");
  };
  const payActs = (p?: PayoutLite): MenuItem[] => [
    ...(p && completable(p) ? [{ key: "paid", label: "지급 완료", disabled: busy, onSelect: () => void act("/api/payout", { method: "PUT", body: JSON.stringify({ id: p._id, status: "paid" }) }, "지급 완료로 바꿨습니다.") }] : []),
    ...(p && cancelable(p) ? [{ key: "cancel", label: "지급 취소", danger: true, onSelect: () => setCancel(p) }] : []),
  ];
  const itemActs = (rows: LRow[]): MenuItem[] => {
    const g = rows[0].grant;
    if (!g || toolNote(g)) return [];
    return [
      { key: "note", label: "사유", disabled: busy, onSelect: () => setNote({ ids: rows.flatMap((r) => (r.grant ? idsOf(r.grant) : [])), text: g.adminNote || "" }) },
      ...(rows.length === 1 && live(g) ? [{ key: "revoke", label: "회수", danger: true, disabled: busy, onSelect: () => setRevoke(g) }] : []),
    ];
  };
  const rowActs = (b: LBatch): MenuItem[] => {
    const r0 = b.rows[0];
    if (r0.src === "pending") return payActs(r0.payout);
    return [
      { key: "again", label: "다시 지급", onSelect: () => void refill(b.rows, false) },
      ...(r0.src === "manual" ? [{ key: "undo", label: "되돌리기", onSelect: () => void refill(b.rows, true) }, ...(b.rows.length === 1 ? payActs(r0.payout) : [])] : []),
      ...(r0.src === "item" ? itemActs(b.rows) : []),
    ];
  };
  const subActs = (r: LRow): MenuItem[] => (r.src === "manual" ? payActs(r.payout) : r.src === "item" ? itemActs([r]) : []);

  if (gate) return gate;

  const waits = [["pending", "대기", led.waitCount], ["failed", "실패", led.failCount]] as const;
  const kindItems: MenuItem[] = KINDS.map(([v, l]) => {
    const n = waits.find(([w]) => w === v)?.[2] || 0;
    return { key: v || "all", label: l, on: at === v, hint: n ? n.toLocaleString() : undefined, divider: v === "pending", onSelect: () => go(v) };
  });
  return (
    <AdminPage
      section="운영"
      title="지급"
    >
      {/* 폰은 검색 칸이 한 줄, 그 아래 알약 둘 */}
      <div className="flex flex-wrap items-center gap-2">
        <UserPick user={user} onClear={() => setUser(null)} query={query} onQuery={setQuery} />
        <MenuBtn size="md" width={160} label={pillLabel("종류", KINDS.find(([v]) => v === at)?.[1] || "전체")} active={at !== ""} items={kindItems} className={FILTER_PILL} />
        <PeriodMenu value={period} onChange={(v) => { sfxTick(); setPeriod(v); setOpenRows(new Set()); }} />
        {/* 봇이 아직 못 넣은 지급이 있을 때만 */}
        {waits.map(([v, l, n]) => n > 0 && at !== v && (
          <button key={v} type="button" onClick={() => go(v)} className={`h-10 px-1.5 text-[13px] font-extrabold underline underline-offset-[3px] tabular-nums outline-none ${v === "failed" ? "text-[#d01634]" : "text-[#a66400]"}`}>{l} {n.toLocaleString()}</button>
        ))}
        {!paneOpen && <span className="hidden md:inline-flex xl:hidden ml-auto"><Btn onClick={() => setPaneOpen(true)}>＋ 지급</Btn></span>}
      </div>

      <UserLine user={user} />

      {led.loading ? (
        <div aria-busy="true" className="mt-5">
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-[52px] mb-1.5 rounded-xl bg-[#f7f7f7] animate-pulse" />)}
        </div>
      ) : led.batches.length === 0 && !led.hasMore ? (
        <p className="py-14 text-center text-[13px] font-bold text-[#8a8a8a]">{at === "pending" ? "대기 중인 지급이 없습니다." : at === "failed" ? "실패한 지급이 없습니다." : "지급 내역이 없습니다."}</p>
      ) : (
        <div className="@container">
          {byDay(led.batches).map((d) => (
            <section key={d.day}>
              <div className="flex items-baseline justify-between gap-3 px-2 pt-6 pb-2 border-b border-[#ededed]">
                <b className="shrink-0 text-[13px] font-black">{dayHead(d.day)}</b>
                <span className="text-right text-[12px] font-extrabold text-[#8a8a8a] tabular-nums break-keep">{daySum(d.items)}</span>
              </div>
              <ul>
                {d.items.map((b) => (
                  <LedgerItem key={b.k} batch={b} open={openRows.has(b.k)} statusOf={statusOf} actions={rowActs(b)} subActions={subActs}
                    onToggle={() => setOpenRows((s) => { const n = new Set(s); if (!n.delete(b.k)) n.add(b.k); return n; })}
                    onUser={(userId, name) => { sfxTick(); setUser({ userId, name }); setQuery(""); setOpenRows(new Set()); }}
                    fresh={!!freshFrom && b.rows.some((r) => new Date(r.at).getTime() >= freshFrom)} />
                ))}
              </ul>
            </section>
          ))}
          {led.hasMore && (
            <div ref={tail} className="py-4 flex items-center justify-center gap-3">
              <Btn variant="ghost" size="sm" busy={led.busy} onClick={() => void led.more()}>더 보기</Btn>
            </div>
          )}
        </div>
      )}

      {!paneOpen && (
        <button type="button" onClick={() => setPaneOpen(true)}
          className="md:hidden fixed right-4 bottom-[96px] z-30 h-12 px-5 rounded-full bg-[#131313] text-white text-[14px] font-black shadow-[0_18px_44px_-14px_rgba(0,0,0,0.26)] active:scale-95 transition-transform">
          ＋ 지급
        </button>
      )}

      <DetailPane open={wide || paneOpen} onClose={() => setPaneOpen(false)} docked dockKey="ledger-grant" width={440} hideClose={wide ? "gone" : false} title="지급"
        headerRight={<span className={wide ? "inline-flex -mt-1 mr-2.5" : "inline-flex"}><PresetMenu f={f} /></span>} footer={<GrantButton f={f} />}>
        {/* 폰 아래 판은 늘 다 올라온 높이 — 종류를 바꿀 때 탭 줄이 위아래로 밀리지 않게(머리 · 아래 줄 · 안쪽 여백 180) */}
        <div className="max-md:min-h-[calc(88dvh-180px-env(safe-area-inset-bottom))]"><GrantFields f={f} recent={led.recentReasons} /></div>
      </DetailPane>
      <PresetSheet f={f} />
      <GrantConfirm f={f} />

      <FormSheet open={!!note} onClose={() => setNote(null)} title="지급 사유" width={560} busy={busy} onSubmit={() => void saveNote()}
        footer={<><Btn variant="ghost" onClick={() => setNote(null)}>취소</Btn><Btn type="submit">저장</Btn></>}>
        <input autoFocus maxLength={100} aria-label="사유" placeholder="사유" value={note?.text || ""} onChange={(e) => setNote((n) => (n ? { ...n, text: e.target.value } : n))} className={GRANT_INPUT} />
      </FormSheet>
      <ConfirmDialog open={!!revoke} danger title="아이템 회수" confirmLabel="회수" busy={busy} onCancel={() => setRevoke(null)}
        onConfirm={() => { if (revoke) void patchItem({ ids: idsOf(revoke), revoke: true }, "회수했습니다.").then((ok) => { if (ok) setRevoke(null); }); }}
        body={revoke ? `${revoke.userName || revoke.userId}, ${revoke.bundleName ? `${revoke.bundleName}의 아이템 ${idsOf(revoke).length}개` : `${revoke.itemName}${(revoke.qty || 1) > 1 ? ` ×${revoke.qty}` : ""}`}` : null} />
      <ConfirmDialog open={!!cancel} danger title="지급 취소" confirmLabel="지급 취소" cancelLabel="닫기" busy={busy} onCancel={() => setCancel(null)}
        onConfirm={() => { if (cancel) void act(`/api/payout?id=${encodeURIComponent(cancel._id)}`, { method: "DELETE" }, "지급을 취소했습니다.").then(() => setCancel(null)); }}
        body={cancel ? `${cancel.userName || cancel.userId}, ${(cancel.amount || 0).toLocaleString()} XP${cancel.reason ? `, ${cancel.reason}` : ""}` : null} />

      {noticeEl}
      {toastEl}
    </AdminPage>
  );
}
