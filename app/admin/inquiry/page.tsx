"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ADMIN_COUNTS_EVENT } from "../adminIndex";
import { useAdminGuard, AdminPage, Btn, ConfirmDialog, DefRow, DetailPane, SwapLabel, inputClass, sfxTick, useToast } from "../ui";
import { DayBar, ListBar, ListBody, ListEmpty, ListRow, ListSearch, ListSkeleton, PaneLabel, PillMenu, WRAP, dt, monthsOf, navOf } from "../listParts";

/* 📌 2026-12-24 관리 › 운영 › 1:1 문의(운영자 "1:1 문의랑 지원도 개선해줘") — 유저 문의 화면(/support?admin=1)에 얹혀 있던 답변 화면을 관리자 틀로 옮겼다.
   미답변은 맨 위에 모으고 답한 것은 달마다, 줄을 누르면 옆 칸에서 읽고 바로 답한다. 옛 주소는 next.config.ts 가 여기로 넘긴다.
   쓰던 답변은 문의마다 따로 남는다 — 다른 문의로 넘기거나 칸을 닫아도 그대로(줄에 「작성 중」). 답변 저장 · DM 규칙은 app/api/inquiry PUT */

type Inq = {
  _id: string; user: string; userId?: string; mainType: string; subType?: string; errorDesc?: string; reportDate?: string; reportType?: string;
  productName?: string; refundType?: string; title?: string; content: string; notifyDiscord?: boolean; email?: string; answer?: string; answeredAt?: string | null; status?: string; createdAt: string;
};

const GUEST = "비회원 문의";
const TYPES: { v: string; l: string; c: string }[] = [
  { v: "일반", l: "일반", c: "text-[#1f6fb2]" },
  { v: "오류", l: "오류", c: "text-[#9a6a00]" },
  { v: "신고", l: "신고", c: "text-[#d01634]" },
  { v: "환불 및 교환", l: "환불 및 교환", c: "text-[#7a3ea8]" },
  { v: GUEST, l: "비회원", c: "text-[#5a5a5a]" },
];
// 줄에 쓰는 짧은 이름 — 환불 및 교환은 고른 쪽만
const kindOf = (q: Inq) => {
  const t = TYPES.find((x) => x.v === q.mainType);
  return { l: q.mainType === "환불 및 교환" ? q.refundType || "환불" : t?.l || q.mainType || "문의", c: t?.c || "text-[#5a5a5a]" };
};
// 유형별 세부 항목 — 고른 유형의 것만(옛 문의는 다른 유형 칸이 남아 있을 수 있다)
const DETAIL: [string, keyof Inq, string][] = [
  ["일반", "subType", "분류"], ["오류", "errorDesc", "발생 오류"], ["신고", "reportType", "신고 유형"], ["신고", "reportDate", "발생 일시"], ["환불 및 교환", "productName", "구매 상품"],
];
// 자주 쓰는 답변 서식
const TEMPLATES = [
  { l: "접수 완료", t: "안녕하세요, 고급 이글루 운영진입니다.\n문의하신 내용이 정상적으로 접수되었습니다. 확인 후 순차적으로 처리해 드리겠습니다.\n감사합니다." },
  { l: "버그 확인", t: "안녕하세요, 고급 이글루 운영진입니다.\n제보해 주신 오류를 확인하였으며, 현재 수정 작업을 진행하고 있습니다. 빠른 시일 내에 해결하겠습니다.\n소중한 제보 감사드립니다." },
  { l: "환불 안내", t: "안녕하세요, 고급 이글루 운영진입니다.\n환불 및 교환은 기프트 상품을 제외한 모든 상품에 한해 구매 후 30분 이내 신청 시 처리가 가능합니다.\n요청하신 건은 확인 후 처리 결과를 안내드리겠습니다." },
  { l: "처리 완료", t: "안녕하세요, 고급 이글루 운영진입니다.\n문의하신 사항이 정상적으로 처리 완료되었습니다. 이용에 불편을 드려 죄송하며, 추가 문의 사항이 있으시면 언제든지 1:1 문의를 이용해 주세요.\n감사합니다." },
];
const DM_MAX = 1500; // DM 에 싣는 답변 길이 — app/api/inquiry DM_ANSWER_MAX 와 같은 값

const isWaiting = (q: Inq) => q.status !== "답변 완료";
const isGuest = (q: Inq) => q.mainType === GUEST || (!q.userId && q.user === "비회원 (게스트)");
const nameOf = (q: Inq) => (isGuest(q) ? "비회원" : q.user);
const mailOf = (q: Inq) => (q.email && q.email !== "미제공" ? q.email : "");
const titleOf = (q: Inq) => q.title || "문의";
// 줄 제목 — 비회원 문의는 제목이 다 같아서 내용 첫 줄(80자 안에서 낱말 단위)
const lineOf = (q: Inq) => {
  if (!isGuest(q)) return titleOf(q);
  const s = (q.content || "").trim().split("\n")[0].trim();
  return (s.length > 80 ? s.slice(0, 80).replace(/\s+\S*$/, "") : s) || titleOf(q);
};
const LINK = "font-extrabold whitespace-nowrap outline-none hover:underline focus-visible:underline underline-offset-[3px]";

// 쓰던 답변(문의마다) — 다른 관리 화면에 다녀와도 남는다
let kept: Record<string, string> = {};
const keep = (id: string, v: string | null) => {
  const next = { ...kept };
  if (v === null) delete next[id]; else next[id] = v;
  kept = next;
  return next;
};

export default function AdminInquiryPage() {
  const { gate } = useAdminGuard();
  const sp = useSearchParams();
  const { toast, toastEl } = useToast();

  // 유형 · 상태 · 연 문의는 주소가 원본(?type= · ?state= · ?id=)
  const typeParam = sp.get("type") || "";
  const type = TYPES.some((t) => t.v === typeParam) ? typeParam : "";
  const stateParam = sp.get("state") || "";
  const state = ["wait", "done"].includes(stateParam) ? stateParam : "";
  const selId = sp.get("id") || "";
  const setParams = (next: { type?: string; state?: string; id?: string }) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ type, state, id: selId, ...next })) if (v) p.set(k, v);
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `/admin/inquiry?${qs}` : "/admin/inquiry");
  };

  const [rows, setRows] = useState<Inq[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>(() => kept);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<Inq | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    const d = await fetch("/api/inquiry", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    const ok = !!d?.success && Array.isArray(d.data);
    if (ok) setRows(d.data);
    setFailed(!ok);
    setLoading(false);
  }, []);
  useEffect(() => { void (async () => { await load(); })(); }, [load]);
  const recount = () => { try { window.dispatchEvent(new Event(ADMIN_COUNTS_EVENT)); } catch {} }; // 왼쪽 메뉴 숫자

  // 검색 → 유형 → 상태
  const q = query.trim().toLowerCase();
  const pool = useMemo(() => (q ? rows.filter((r) => [nameOf(r), r.userId, r.title, r.content, r.answer, r.productName, r.errorDesc, mailOf(r)].some((v) => String(v || "").toLowerCase().includes(q))) : rows), [rows, q]);
  const inType = type ? pool.filter((r) => r.mainType === type) : pool;
  const shown = state ? inType.filter((r) => isWaiting(r) === (state === "wait")) : inType;
  const waits = shown.filter(isWaiting);
  const done = shown.filter((r) => !isWaiting(r));
  const order = [...waits, ...done];
  const sel = selId ? order.find((r) => r._id === selId) || null : null;

  // ── 답변 ──
  const textOf = (r: Inq) => drafts[r._id] ?? r.answer ?? "";
  const isDirty = (r: Inq) => textOf(r).trim() !== (r.answer || "").trim();
  const text = sel ? textOf(sel) : "";
  const dirty = !!sel && isDirty(sel);
  const canSend = dirty && !!text.trim() && !busy;
  const write = (id: string, v: string | null) => setDrafts(keep(id, v));
  const pick = (r: Inq) => { if (r._id === selId) return; sfxTick(); setParams({ id: r._id }); };
  const putTemplate = (t: string) => {
    if (!sel || text === t) return;
    const id = sel._id, before = text;
    sfxTick();
    write(id, t);
    if (before.trim()) toast("쓰던 답변을 서식으로 바꿨습니다", false, { action: { label: "되돌리기", onClick: () => write(id, before) } });
  };
  const send = async () => {
    if (!sel || !canSend) return;
    const id = sel._id, answer = text.trim();
    setBusy(true);
    const r = await fetch("/api/inquiry", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, answer }) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok || !d?.success) return toast("답변을 저장하지 못했습니다", true);
    if (!d.data) { toast("이미 삭제된 문의입니다", true); void load(); return; }
    write(id, null);
    setRows((list) => list.map((x) => (x._id === id ? { ...x, answer, status: d.data.status, answeredAt: d.data.answeredAt } : x)));
    recount();
    toast(d.dm === true ? "답변을 보냈습니다" : d.dm === false ? "답변을 저장했습니다. DM은 보내지 못했습니다" : "답변을 저장했습니다");
  };
  const runDelete = async () => {
    if (!del) return;
    setDeleting(true);
    const r = await fetch(`/api/inquiry?id=${del._id}`, { method: "DELETE" }).catch(() => null);
    setDeleting(false);
    if (!r?.ok) return toast("삭제하지 못했습니다", true);
    write(del._id, null);
    setRows((list) => list.filter((x) => x._id !== del._id));
    if (selId === del._id) setParams({ id: "" });
    setDel(null);
    recount();
    toast("문의를 삭제했습니다");
  };
  const copyMail = (v: string) => { navigator.clipboard.writeText(v).then(() => toast("이메일을 복사했습니다"), () => toast("복사하지 못했습니다", true)); };

  if (gate) return gate;

  const row = (r: Inq) => {
    const k = kindOf(r);
    const writing = isDirty(r) && !!textOf(r).trim();
    return (
      <ListRow key={r._id} on={sel?._id === r._id} onOpen={() => pick(r)}>
        <span className={`hidden @2xl:block w-12 shrink-0 text-[13px] font-black ${k.c}`}>{k.l}</span>
        <span className={`hidden @2xl:block w-[128px] shrink-0 text-[14px] font-black leading-normal ${WRAP}`}>{isGuest(r) ? "" : nameOf(r)}</span>
        <div className="min-w-0 flex-1">
          <p className="@2xl:hidden mb-0.5 flex flex-wrap items-baseline gap-x-2 text-[12px] font-bold text-[#8a8a8a] tabular-nums">
            <b className={`text-[13px] font-black ${k.c}`}>{k.l}</b>
            {!isGuest(r) && <b className={`text-[13px] font-black text-[#131313] ${WRAP}`}>{nameOf(r)}</b>}
            <span>{dt(r.createdAt)}</span>
            {writing && <span className="font-extrabold text-[#1f6fb2]">작성 중</span>}
          </p>
          <p className={`text-[14px] font-bold leading-normal ${WRAP}`}>{lineOf(r)}</p>
        </div>
        <span className="hidden @2xl:block w-12 shrink-0 text-right text-[12px] font-extrabold text-[#1f6fb2]">{writing ? "작성 중" : ""}</span>
        <span className="hidden @2xl:block w-[92px] shrink-0 text-right text-[12px] font-bold text-[#8a8a8a] tabular-nums whitespace-nowrap">{dt(r.createdAt)}</span>
      </ListRow>
    );
  };

  const guest = !!sel && isGuest(sel);
  // 답변이 어디로 가나
  const way = !sel ? "" : guest ? "이메일은 직접 보내야 합니다" : !sel.userId ? "사이트에서만 확인" : sel.notifyDiscord === false ? "DM 수신 안 함, 사이트에서만 확인" : sel.answer ? "수정하면 디스코드 DM도 다시 발송" : "디스코드 DM도 함께 발송";
  const others = sel && sel.userId ? rows.filter((r) => r.userId === sel.userId && r._id !== sel._id) : [];

  return (
    <AdminPage section="운영" title="1:1 문의">
      <ListBar>
        <ListSearch value={query} onChange={setQuery} placeholder="작성자, 제목, 내용" />
        <PillMenu name="상태" width={180} value={state} onChange={(v) => setParams({ state: v })}
          options={[{ v: "", l: "전체" }, { v: "wait", l: "미답변", n: inType.filter(isWaiting).length }, { v: "done", l: "답변 완료", n: inType.filter((r) => !isWaiting(r)).length }]} />
        <PillMenu name="유형" value={type} onChange={(v) => setParams({ type: v })}
          options={[{ v: "", l: "전체" }, ...TYPES.map((t) => ({ v: t.v, l: t.l, n: pool.filter((r) => r.mainType === t.v).length }))]} />
      </ListBar>

      {loading ? <ListSkeleton /> : failed ? (
        <ListEmpty>
          문의를 불러오지 못했습니다.
          <span className="mt-3 block"><Btn variant="secondary" size="sm" onClick={() => { setLoading(true); void load(); }}>다시 불러오기</Btn></span>
        </ListEmpty>
      ) : !shown.length ? <ListEmpty>{q || type ? "검색 결과가 없습니다." : state === "wait" ? "미답변 문의가 없습니다." : "들어온 문의가 없습니다."}</ListEmpty> : (
        <ListBody paneOpen={!!sel}>
          {waits.length > 0 && <section><DayBar bad title={`미답변 ${waits.length}`} />{waits.map(row)}</section>}
          {monthsOf(done, (r) => r.createdAt).map((g) => <section key={g.m}><DayBar title={g.head} sum={`${g.items.length}건`} />{g.items.map(row)}</section>)}
        </ListBody>
      )}

      <DetailPane open={!!sel} onClose={() => setParams({ id: "" })} docked dockKey="inquiry" width={480} dirty={dirty} onSave={() => void send()} title={sel ? titleOf(sel) : ""}
        nav={sel ? navOf(order, order.indexOf(sel), pick) : undefined}
        footer={sel ? (
          <>
            <Btn variant="ghost" className="!h-11" onClick={() => { sfxTick(); setDel(sel); }} disabled={busy}>삭제</Btn>
            <Btn className="!h-11 ml-auto" onClick={() => void send()} disabled={!canSend}>
              <SwapLabel swap={busy} to="저장 중…">{sel.answer ? "답변 수정" : guest ? "답변 저장" : "답변 보내기"}</SwapLabel>
            </Btn>
          </>
        ) : undefined}>
        {sel && (
          <>
            <dl>
              <DefRow k="작성자">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className={WRAP}>{nameOf(sel)}</span>
                  {sel.userId && <Link href={`/admin/users?userId=${encodeURIComponent(sel.userId)}`} className={LINK}>유저 조회 ›</Link>}
                </span>
              </DefRow>
              {mailOf(sel) && (
                <DefRow k="이메일">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className={WRAP}>{mailOf(sel)}</span>
                    <button type="button" className={LINK} onClick={() => copyMail(mailOf(sel))}>복사</button>
                  </span>
                </DefRow>
              )}
              {!guest && <DefRow k="유형"><span className={kindOf(sel).c}>{kindOf(sel).l}</span></DefRow>}
              {DETAIL.filter(([t, k]) => sel.mainType === t && sel[k]).map(([, k, l]) => (
                <DefRow key={k} k={l}>
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className={WRAP}>{String(sel[k])}</span>
                    {k === "productName" && sel.userId && <Link href={`/admin/users?userId=${encodeURIComponent(sel.userId)}&tab=purchase`} className={LINK}>구매 기록 ›</Link>}
                  </span>
                </DefRow>
              ))}
              <DefRow k="받은 때"><span className="tabular-nums">{dt(sel.createdAt)}</span></DefRow>
              {sel.answeredAt && <DefRow k="답변한 때"><span className="tabular-nums">{dt(sel.answeredAt)}</span></DefRow>}
            </dl>
            <PaneLabel>내용</PaneLabel>
            <p className={`text-[14px] font-bold leading-relaxed whitespace-pre-wrap ${WRAP}`}>{sel.content}</p>

            <div className="mt-6 pt-5 border-t border-[#131313]">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <label htmlFor="inquiry-answer" className="text-[13px] font-bold text-[#5a5a5a]">답변</label>
                <span className="text-[12px] font-bold text-[#8a8a8a] break-keep">{way}</span>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[13px]">
                <span className="font-bold text-[#8a8a8a]">서식</span>
                {TEMPLATES.map((t) => (
                  <button key={t.l} type="button" disabled={busy} onClick={() => putTemplate(t.t)}
                    className={`py-1 font-extrabold whitespace-nowrap outline-none transition-colors hover:text-[#131313] focus-visible:underline underline-offset-[3px] ${text === t.t ? "text-[#131313] underline" : "text-[#5a5a5a]"}`}>
                    {t.l}
                  </button>
                ))}
              </div>
              {/* 칸이 글만큼 늘어난다 — 뒤의 안 보이는 글이 높이를 잡는다(칸 안에 스크롤을 만들지 않는다) */}
              <div className="mt-2.5 grid">
                <div aria-hidden style={{ gridArea: "1 / 1" }} className={`${inputClass} !h-auto invisible min-h-[144px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]`}>{`${text}\n`}</div>
                <textarea id="inquiry-answer" style={{ gridArea: "1 / 1" }} value={text} disabled={busy} onChange={(e) => write(sel._id, e.target.value)}
                  className={`${inputClass} !h-auto min-h-[144px] resize-none overflow-hidden leading-relaxed [overflow-wrap:anywhere]`} />
              </div>
              {!guest && !!sel.userId && sel.notifyDiscord !== false && text.trim().length > DM_MAX && (
                <p className="mt-2 text-[12px] font-bold text-[#9a6a00] break-keep">DM에는 앞 {DM_MAX.toLocaleString()}자만 실립니다. 지금 {text.trim().length.toLocaleString()}자</p>
              )}
            </div>

            {others.length > 0 && (
              <>
                <PaneLabel n={others.length}>이 유저의 다른 문의</PaneLabel>
                <div className="border-t border-[#ededed]">
                  {others.map((r) => (
                    <button key={r._id} type="button" onClick={() => { sfxTick(); setQuery(""); setParams({ id: r._id, type: "", state: "" }); }}
                      className="w-full min-h-11 py-2 flex items-baseline gap-3 border-b border-[#ededed] text-left text-[13px] outline-none transition-colors hover:bg-[#f7f7f7] focus-visible:bg-[#f7f7f7]">
                      <b className={`w-9 shrink-0 font-black ${kindOf(r).c}`}>{kindOf(r).l}</b>
                      <span className={`min-w-0 flex-1 font-bold ${WRAP}`}>{titleOf(r)}</span>
                      <span className={`shrink-0 text-[12px] font-bold tabular-nums ${isWaiting(r) ? "text-[#d01634]" : "text-[#8a8a8a]"}`}>{isWaiting(r) ? "미답변" : dt(r.createdAt, false)}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </DetailPane>

      <ConfirmDialog open={!!del} title="문의를 삭제할까요?" danger busy={deleting} confirmLabel="삭제"
        body={del && (
          <>
            <p className="font-bold text-[#131313] break-keep">{titleOf(del)}</p>
            <p className="mt-1">작성자의 문의 내역에서도 사라지고 되돌릴 수 없습니다.</p>
          </>
        )}
        onConfirm={() => void runDelete()} onCancel={() => { if (!deleting) setDel(null); }} />
      {toastEl}
    </AdminPage>
  );
}
