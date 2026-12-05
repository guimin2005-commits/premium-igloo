"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { Reveal } from "../components/Lux";
import { useAdminView } from "../components/AdminView";
import { tone, useToasts, fmtDate, BLUE, CheckMark, ArrowRight, type Post, type AckStats } from "./NoticeDetail";
import {
  HomeView, ActivityView, SanctionsView, SP_CSS, monthNum, shortDate,
  type ActivityDetail, type EvalRow, type MeData, type ScheduleData, type SanctionItem,
} from "./ActivityViews";
import { openLogin } from "../components/LoginPrompt";

// 📌 서포터즈 전용 — 홈 · 활동 · 평가 · 공지 · 신고 · 제재 여섯 탭(2026-11-07 리뉴얼 — 상자 없이 글자 크기와 여백으로만 나눈다).
//    입장은 세션 플래그(isSupporter)로 먼저 가르고, 서버(/api/supporters/*)가 다시 막는다.
//    관리자는 운영 확인용으로 통과한다 (서버도 같은 기준).
//    탭은 URL(?tab=)이 기준 — 디스코드 안내에서 /supporters?tab=reports 로 바로 들어올 수 있어야 한다.
//    공지 한 건은 창이 아니라 제 주소(/supporters/notice/[id])로 연다 — 효과음·토스트·아이콘은 그 파일에서 가져와 나눠 쓴다.
//    📌 2026-11-10 머리줄(사진 · 이름 · SUPPORTERS 알약 · 달)을 걷었다 — 맨 위 바가 「고급 이글루 | SUPPORTERS」로 알려 준다(app/ClientLayout.tsx).
//       바깥 틀은 맨 위 바와 같은 1280 · 같은 좌우 여백이라 내용 왼쪽 끝이 로고와 맞는다.
//    ⚠️ 탭 줄은 어떤 탭에서도 움직이지 않는다 — 탭 줄 위에는 아무것도 없고, 고른 탭도 굵기가 같다.

type ReportType = "report" | "feedback";
type Report = {
  _id: string;
  type: ReportType;
  target: string;
  content: string;
  status: "open" | "done";
  adminReply?: string;
  repliedAt?: string | null;
  createdAt: string;
  editable?: boolean; // 서버가 계산 — open 이고 답변 전
};
const CONTENT_MAX = 2000;
const TARGET_MAX = 80;

// 첫 탭은 URL 에 남기지 않는다 (/level 과 같은 규칙)
const TABS = [
  { id: "home", name: "홈" },
  { id: "activity", name: "활동" },
  { id: "evals", name: "평가" },
  { id: "notice", name: "공지" },
  { id: "reports", name: "신고" },
  { id: "sanctions", name: "제재" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const field =
  "w-full rounded-xl bg-[#f4f4f5] focus:bg-[#ededed] text-base md:text-[14px] text-[#131313] outline-none transition-colors placeholder:text-[#a3a3a3]";
const Empty = () => <p className="text-[14px] font-bold text-[#a3a3a3]">없음</p>;

export default function SupportersPage() {
  const { data: session, status: authStatus } = useSession();
  const user = session?.user as any;

  // 하이드레이션 불일치 방지 — 첫 페인트는 항상 스켈레톤, 마운트 후에만 세션으로 가른다
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const authReady = mounted && authStatus !== "loading";

  // 📌 관리자로 보는 중일 때만 — 「유저 화면으로 보기」 켜면 역할 없는 관리자는 막힌 화면, 예약 · 가림 글 · 글쓰기 · 확인 현황 없이 유저와 같게
  const { admin: isAdmin } = useAdminView();
  const allowed = !!user && (!!user.isSupporter || isAdmin);

  // 탭 — URL 이 기준. 첫 탭은 파라미터를 지운다
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tabParam = searchParams.get("tab") || "";
  const tab: TabId = (TABS.find((t) => t.id === tabParam)?.id ?? "home") as TabId;

  // 탭 전환은 replace — 뒤로 가기가 탭 사이를 오가지 않도록
  const setTab = useCallback(
    (id: TabId) => {
      const q = new URLSearchParams(Array.from(searchParams.entries()));
      if (id === "home") q.delete("tab");
      else q.set("tab", id);
      const qs = q.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [searchParams, router, pathname]
  );
  // 공지 한 건은 제 주소로 — 뒤로 가기가 곧 목록
  const openPost = useCallback(
    (id: string) => {
      tone();
      router.push(`/supporters/notice/${id}`);
    },
    [router]
  );

  const [me, setMe] = useState<MeData | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false); // 세션은 통과했지만 서버가 403 — 역할이 빠진 직후
  const [failed, setFailed] = useState(false);
  const [openEval, setOpenEval] = useState<string | null>(null);

  // 토스트 — 복사·제출 결과 피드백(사이트 공통 토스트 — app/ClientLayout 의 <Toaster /> 가 그린다)
  const { pushToast } = useToasts();

  // 신고·피드백 — 탭을 열 때만 부른다
  const [reports, setReports] = useState<Report[] | null>(null);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportsError, setReportsError] = useState("");
  const [rType, setRType] = useState<ReportType>("report");
  const [rTarget, setRTarget] = useState("");
  const [rContent, setRContent] = useState("");
  const [sending, setSending] = useState(false);

  // 📌 2026-11-10 홈 서버 일정 — 달마다 한 번만 받는다(탭을 오가도 다시 안 부른다). 실패한 달만 다시 부른다
  const [schedules, setSchedules] = useState<Record<string, ScheduleData>>({});
  const [scheduleFailed, setScheduleFailed] = useState<Record<string, boolean>>({});
  const scheduleState = useRef<Record<string, "loading" | "ok">>({});

  const ensureSchedule = useCallback(async (month: string) => {
    if (!month || scheduleState.current[month]) return;
    scheduleState.current[month] = "loading";
    setScheduleFailed((p) => (p[month] ? { ...p, [month]: false } : p));
    try {
      const r = await fetch(`/api/supporters/schedule?month=${encodeURIComponent(month)}`, { cache: "no-store" });
      const body = await r.json().catch(() => null);
      if (body?.success && Array.isArray(body.items)) {
        scheduleState.current[month] = "ok";
        const data: ScheduleData = {
          month,
          today: typeof body.today === "string" ? body.today : "",
          items: body.items,
          upcoming: Array.isArray(body.upcoming) ? body.upcoming : [],
        };
        setSchedules((p) => ({ ...p, [month]: data }));
        return;
      }
    } catch {}
    delete scheduleState.current[month];
    setScheduleFailed((p) => ({ ...p, [month]: true }));
  }, []);

  // 제재 기록 — 홈(최근 셋)과 「제재」 탭이 같은 목록을 쓴다. 들어올 때 한 번
  const [sanctions, setSanctions] = useState<SanctionItem[] | null>(null);
  const [sanctionsFailed, setSanctionsFailed] = useState(false);
  const sanctionsAsked = useRef(false);

  const loadSanctions = useCallback(async () => {
    sanctionsAsked.current = true;
    setSanctionsFailed(false);
    try {
      const r = await fetch("/api/supporters/sanctions", { cache: "no-store" });
      const body = await r.json().catch(() => null);
      if (body?.success && Array.isArray(body.items)) {
        setSanctions(body.items as SanctionItem[]);
        return;
      }
    } catch {}
    setSanctionsFailed(true);
  }, []);

  // 활동 상세 — 활동 탭을 열 때만 부르고, 달마다 한 번만 받는다(서버 호출 줄임)
  const [details, setDetails] = useState<Record<string, ActivityDetail>>({});
  const [detailFailed, setDetailFailed] = useState<Record<string, boolean>>({});
  const detailState = useRef<Record<string, "loading" | "ok">>({});

  const ensureDetail = useCallback(async (month: string) => {
    if (!month || detailState.current[month]) return;
    detailState.current[month] = "loading";
    setDetailFailed((p) => (p[month] ? { ...p, [month]: false } : p));
    try {
      const r = await fetch(`/api/supporters/activity?month=${encodeURIComponent(month)}`, { cache: "no-store" });
      const body = await r.json().catch(() => null);
      if (body?.success) {
        detailState.current[month] = "ok";
        setDetails((p) => ({ ...p, [month]: body as ActivityDetail }));
        return;
      }
    } catch {}
    delete detailState.current[month];
    setDetailFailed((p) => ({ ...p, [month]: true }));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      // 관리자는 예약·가림 글까지 받아 상태를 표시한다 (서버가 관리자 아니면 all 을 무시한다)
      const postUrl = `/api/posts?category=${encodeURIComponent("서포터즈")}${isAdmin ? "&all=1" : ""}`;
      const [meRes, postRes] = await Promise.all([
        fetch("/api/supporters/me", { cache: "no-store" })
          .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))
          .catch(() => null),
        fetch(postUrl, { cache: "no-store" })
          .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))
          .catch(() => null),
      ]);
      if (meRes?.body?.success) {
        setMe(meRes.body as MeData);
        setDenied(false);
      } else if (meRes && (meRes.status === 401 || meRes.status === 403)) {
        setDenied(true);
      } else {
        setFailed(true);
      }
      if (postRes?.body?.success && Array.isArray(postRes.body.data)) setPosts(postRes.body.data);
    } catch {
      setFailed(true);
    }
    setLoading(false);
  }, [isAdmin]);

  useEffect(() => {
    if (authReady && allowed) load();
  }, [authReady, allowed, load]);

  useEffect(() => {
    if (authReady && allowed && !denied && !sanctionsAsked.current) loadSanctions();
  }, [authReady, allowed, denied, loadSanctions]);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    setReportsError("");
    try {
      const r = await fetch("/api/supporters/reports", { cache: "no-store" });
      const body = await r.json().catch(() => null);
      if (body?.success && Array.isArray(body.reports)) setReports(body.reports);
      else setReportsError(body?.error || "불러오지 못했습니다");
    } catch {
      setReportsError("불러오지 못했습니다");
    }
    setReportsLoading(false);
  }, []);

  useEffect(() => {
    if (tab === "reports" && authReady && allowed && !denied) loadReports();
  }, [tab, authReady, allowed, denied, loadReports]);

  // 공지 확인 체크 — 목록 행의 체크 표시용. 확인 버튼 자체는 상세 페이지에 있다. 관리자는 전체 확인 현황(ackStats)을 본다
  const [acks, setAcks] = useState<Set<string>>(() => new Set<string>());
  const [acksReady, setAcksReady] = useState(false); // 확인 목록을 받기 전엔 탭 빨간 점을 띄우지 않는다
  const acksLoadedRef = useRef(false);
  const [ackStats, setAckStats] = useState<AckStats | null>(null);

  const loadAcks = useCallback(async () => {
    try {
      const r = await fetch("/api/supporters/acks", { cache: "no-store" });
      const body = await r.json().catch(() => null);
      if (body?.success && Array.isArray(body.postIds)) {
        setAcks(new Set<string>(body.postIds.map(String)));
        setAcksReady(true);
      }
    } catch {}
    acksLoadedRef.current = true;
  }, []);

  const loadAckStats = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/supporters/acks", { cache: "no-store" });
      const body = await r.json().catch(() => null);
      if (body?.success) {
        setAckStats({ total: Number(body.total) || 0, byPost: body.byPost && typeof body.byPost === "object" ? body.byPost : {} });
      }
    } catch {}
  }, []);

  // 마운트 때 한 번, 공지 탭에 들어올 때마다 다시 — 상세 페이지에서 누른 확인이 목록에 반영되도록
  useEffect(() => {
    if (!(authReady && allowed && !denied)) return;
    if (tab !== "notice" && acksLoadedRef.current) return;
    if (!isAdmin) loadAcks();
    if (tab === "notice" && isAdmin) loadAckStats();
  }, [tab, authReady, allowed, denied, isAdmin, loadAcks, loadAckStats]);

  // 댓글 수 — 공지 탭에 들어올 때 한 번. 댓글 자체는 상세 페이지가 받는다
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});

  const loadCommentCounts = useCallback(async () => {
    try {
      const r = await fetch("/api/supporters/comments?counts=1", { cache: "no-store" });
      const body = await r.json().catch(() => null);
      if (body?.success && body.counts && typeof body.counts === "object") {
        const next: Record<string, number> = {};
        for (const [k, v] of Object.entries(body.counts)) next[k] = Number(v) || 0;
        setCommentCounts(next);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (tab === "notice" && authReady && allowed && !denied) loadCommentCounts();
  }, [tab, authReady, allowed, denied, loadCommentCounts]);

  // 내 제출 수정·삭제 — 답변 전(editable)에만. 한 번에 한 건만 편집한다
  const [editId, setEditId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState("");
  const [editContent, setEditContent] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [delId, setDelId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // 구버전 응답(editable 없음)이어도 같은 기준으로 판단한다
  const canEdit = (r: Report) => (typeof r.editable === "boolean" ? r.editable : r.status === "open" && !r.adminReply);

  const startEdit = (r: Report) => {
    setDelId(null);
    setEditId(r._id);
    setEditTarget(r.target || "");
    setEditContent(r.content || "");
    tone();
  };
  const cancelEdit = () => {
    setEditId(null);
    tone();
  };

  const editing = editId ? reports?.find((x) => x._id === editId) || null : null;
  const editContentTrim = editContent.trim();
  const editTargetTrim = editTarget.trim();
  const canSaveEdit =
    !!editing &&
    !editSaving &&
    editContentTrim.length > 0 &&
    editContentTrim.length <= CONTENT_MAX &&
    (editing.type === "feedback" || (editTargetTrim.length > 0 && editTargetTrim.length <= TARGET_MAX)) &&
    (editContentTrim !== (editing.content || "") || (editing.type === "report" && editTargetTrim !== (editing.target || "")));

  const saveEdit = async () => {
    if (!editing || !canSaveEdit) return;
    setEditSaving(true);
    try {
      const payload: Record<string, string> = { id: editing._id, content: editContentTrim };
      if (editing.type === "report") payload.target = editTargetTrim;
      const r = await fetch("/api/supporters/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await r.json().catch(() => null);
      if (body?.success) {
        tone(820, 0.06);
        pushToast("수정했습니다", true);
        setEditId(null);
        const next: Partial<Report> = body.report && typeof body.report === "object" ? body.report : { content: editContentTrim, target: payload.target };
        setReports((prev) => (prev ? prev.map((x) => (x._id === editing._id ? { ...x, ...next, _id: x._id } : x)) : prev));
      } else {
        // 409(답변 뒤)·404 는 목록이 이미 낡은 것 — 서버 기준으로 다시 맞춘다
        pushToast(body?.error || "수정하지 못했습니다");
        if (r.status === 409 || r.status === 404) {
          setEditId(null);
          loadReports();
        }
      }
    } catch {
      pushToast("수정하지 못했습니다");
    }
    setEditSaving(false);
  };

  const deleteReport = async (id: string) => {
    if (deleting) return;
    setDeleting(true);
    try {
      const r = await fetch(`/api/supporters/reports?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const body = await r.json().catch(() => null);
      if (body?.success) {
        tone(520, 0.06);
        pushToast("삭제했습니다", true);
        setDelId(null);
        if (editId === id) setEditId(null);
        setReports((prev) => (prev ? prev.filter((x) => x._id !== id) : prev));
      } else {
        pushToast(body?.error || "삭제하지 못했습니다");
        setDelId(null);
        if (r.status === 409 || r.status === 404) loadReports();
      }
    } catch {
      pushToast("삭제하지 못했습니다");
    }
    setDeleting(false);
  };

  const toggleEval = (month: string) => {
    setOpenEval((cur) => (cur === month ? null : month));
    tone();
  };

  // 제출 — 길이·대상 검증은 서버가 다시 한다. 여기서는 버튼을 잠그는 용도로만 본다
  const contentTrim = rContent.trim();
  const targetTrim = rTarget.trim();
  const canSend =
    !sending &&
    contentTrim.length > 0 &&
    contentTrim.length <= CONTENT_MAX &&
    (rType === "feedback" || (targetTrim.length > 0 && targetTrim.length <= TARGET_MAX));

  const submitReport = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      const r = await fetch("/api/supporters/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: rType, target: rType === "report" ? targetTrim : "", content: contentTrim }),
      });
      const body = await r.json().catch(() => null);
      if (body?.success) {
        tone(820, 0.06);
        pushToast(rType === "report" ? "신고를 보냈습니다" : "피드백을 보냈습니다", true);
        setRContent("");
        setRTarget("");
        loadReports();
      } else {
        // 하루 10건 제한 등 서버 400 메시지를 그대로 띄운다
        pushToast(body?.error || "보내지 못했습니다");
      }
    } catch {
      pushToast("보내지 못했습니다");
    }
    setSending(false);
  };

  // 탭 줄과 같은 높이에서 시작 — 불러온 뒤 탭 줄이 내려앉지 않게
  const skeleton = (
    <div>
      <div className="h-[54px] md:h-16 pb-3 md:pb-4 flex items-center">
        <div className="h-7 md:h-8 w-80 max-w-full rounded-lg bg-black/[0.05] animate-pulse"></div>
      </div>
      <div className="mt-[22px] md:mt-6 h-10 w-40 rounded-lg bg-black/[0.04] animate-pulse"></div>
      <div className="mt-6 h-80 rounded-lg bg-black/[0.03] animate-pulse"></div>
      <div className="mt-8 h-48 rounded-lg bg-black/[0.02] animate-pulse"></div>
    </div>
  );

  let body: React.ReactNode;
  if (!authReady) {
    body = skeleton;
  } else if (!user) {
    body = (
      <div className="py-24 md:py-32 max-w-sm mx-auto text-center">
        <p className="text-sm font-bold text-[#131313] mb-6">로그인이 필요합니다</p>
        <button
          onClick={() => openLogin()}
          className="w-full py-3.5 bg-[#e91e3f] hover:bg-[#d01634] text-white text-sm font-bold rounded-xl transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/25"
        >
          Discord로 로그인
        </button>
      </div>
    );
  } else if (!allowed || denied) {
    body = (
      <div className="py-24 md:py-32 text-center">
        <p className="text-sm font-bold text-[#131313]">서포터즈 전용 페이지입니다</p>
        <Link href="/" className="inline-flex mt-6 text-[12px] font-bold text-[#8a8a8a] hover:text-[#131313] underline underline-offset-4 transition-colors">
          홈으로
        </Link>
      </div>
    );
  } else if (loading) {
    body = skeleton;
  } else if (failed || !me) {
    body = (
      <div className="py-24 md:py-32 text-center">
        <p className="text-sm font-bold text-[#131313]">불러오지 못했습니다</p>
        <button
          onClick={() => { tone(); load(); }}
          className="mt-6 inline-flex items-center h-9 px-4 rounded-full bg-black/[0.04] hover:bg-black/[0.08] text-[12px] font-bold text-[#5a5a5a] hover:text-[#131313] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/25"
        >
          다시 시도
        </button>
      </div>
    );
  } else {
    const evals: EvalRow[] = Array.isArray(me.evals) ? me.evals : [];
    const latest = evals[0] || null;
    const older = evals.slice(1);
    const hasUnread = !isAdmin && acksReady && posts.some((p) => !acks.has(p._id));
    // 공지 — 확인 안 한 글이 위로(같은 묶음 안에서는 최신순 그대로)
    const sortedPosts = isAdmin ? posts : [...posts].sort((a, b) => Number(acks.has(a._id)) - Number(acks.has(b._id)));
    const evalLine = (e: EvalRow) => (e.status === "paid" ? `${shortDate(e.paidAt)} 지급` : "평가 중");

    body = (
      <>
        <h1 className="sr-only">서포터즈</h1>

        {/* 탭 줄 — 페이지 맨 위. 고른 탭도 굵기가 같아 옆 탭이 밀리지 않는다. 빨간 점은 자리를 차지하지 않는다 */}
        <div role="tablist" className="sp-tabs flex items-center h-[54px] md:h-16 pb-3 md:pb-4 mb-[22px] md:mb-6 border-b border-[#131313]">
          {TABS.map((t) => {
            const on = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => { if (!on) { tone(); setTab(t.id); } }}
                className={`relative shrink-0 text-[21px] md:text-[24px] font-black tracking-[-0.02em] outline-none transition-colors ${on ? "text-[#131313]" : "text-[#c4c4c4] hover:text-[#8a8a8a]"}`}
              >
                {t.name}
                {t.id === "notice" && hasUnread && <i aria-label="확인 안 한 공지" className="absolute top-0.5 -right-2 w-1.5 h-1.5 rounded-full bg-[#e91e3f]" />}
              </button>
            );
          })}
        </div>

        {/* 탭 내용 칸 — 짧은 탭으로 옮길 때 문서가 줄어 스크롤이 당겨지면 탭 줄이 화면에서 밀리므로 최소 높이를 둔다 */}
        <div style={{ minHeight: "calc(100dvh - 120px)" }}>
        {/* ══ 홈 ══ */}
        {tab === "home" && (
          <Reveal>
            <HomeView
              me={me}
              posts={posts}
              acks={acks}
              acksReady={acksReady}
              isAdmin={isAdmin}
              openPost={openPost}
              openEvals={() => { setTab("evals"); window.scrollTo({ top: 0 }); }}
              openSanctions={() => { setTab("sanctions"); window.scrollTo({ top: 0 }); }}
              schedules={schedules}
              scheduleFailed={scheduleFailed}
              ensureSchedule={ensureSchedule}
              sanctions={sanctions}
              sanctionsFailed={sanctionsFailed}
              retrySanctions={loadSanctions}
            />
          </Reveal>
        )}

        {/* ══ 활동 ══ */}
        {tab === "activity" && (
          <Reveal>
            <ActivityView me={me} details={details} failed={detailFailed} ensureDetail={ensureDetail} retryDetail={ensureDetail} />
          </Reveal>
        )}

        {/* ══ 평가 — 최근 달은 크게, 이전 달은 줄로 ══ */}
        {tab === "evals" && (
          <Reveal>
            {!latest ? (
              <Empty />
            ) : (
              <>
                <p className="text-[20px] font-black tracking-[-0.02em] text-[#131313]">{monthNum(latest.month)}월</p>
                <div className={`sp-eval mt-3 ${latest.status === "paid" ? "" : "opacity-60"}`}>
                  {[
                    { l: "등급", v: latest.grade || "—", c: BLUE },
                    { l: "XP", v: (latest.xp || 0) > 0 ? `+${(latest.xp || 0).toLocaleString()}` : "—" },
                    { l: "빙옥", v: (latest.point || 0) > 0 ? `+${(latest.point || 0).toLocaleString()}` : "—" },
                  ].map((c) => (
                    <div key={c.l} className="min-w-0">
                      <p className="text-[13px] md:text-[12px] font-extrabold text-[#8a8a8a]">{c.l}</p>
                      <p className="mt-1.5 text-[26px] md:text-[44px] font-black tracking-[-0.03em] leading-none tabular-nums whitespace-nowrap" style={{ color: c.c || "#131313" }}>{c.v}</p>
                    </div>
                  ))}
                </div>
                {latest.note && <p className="mt-[18px] max-w-[760px] text-[15px] font-semibold text-[#5a5a5a] leading-[1.7] whitespace-pre-wrap break-keep [overflow-wrap:anywhere]">{latest.note}</p>}
                <p className="mt-2 text-[13px] md:text-[12px] font-extrabold tabular-nums" style={{ color: latest.status === "paid" ? BLUE : "#8a8a8a" }}>
                  {latest.status === "paid" ? `${shortDate(latest.paidAt)} 지급 완료` : "평가 중"}
                </p>

                {older.length > 0 && (
                  <div className="mt-10">
                    {older.map((e) => {
                      const open = openEval === e.month;
                      const hasNote = !!e.note;
                      return (
                        <div key={e.month}>
                          <button
                            type="button"
                            disabled={!hasNote}
                            aria-expanded={hasNote ? open : undefined}
                            onClick={() => toggleEval(e.month)}
                            className="relative w-full flex flex-wrap md:flex-nowrap items-center gap-x-3 gap-y-0.5 py-3 pr-5 text-left tabular-nums outline-none disabled:cursor-default"
                          >
                            <b className="w-11 shrink-0 text-[15px] font-black text-[#131313]">{monthNum(e.month)}월</b>
                            <strong className="w-[22px] shrink-0 text-[15px] font-black" style={{ color: BLUE }}>{e.grade || "—"}</strong>
                            {(e.xp || 0) > 0 && <span className="text-[14px] font-extrabold text-[#131313] whitespace-nowrap">+{(e.xp || 0).toLocaleString()} XP</span>}
                            {(e.point || 0) > 0 && <span className="text-[14px] font-extrabold text-[#5a5a5a] whitespace-nowrap">+{(e.point || 0).toLocaleString()} 빙옥</span>}
                            <em className="basis-full md:basis-auto ml-14 md:ml-auto not-italic text-[12px] font-extrabold text-[#a3a3a3]">{evalLine(e)}</em>
                            {hasNote && (
                              <ArrowRight className={`absolute right-0 top-3.5 w-4 h-4 text-[#a3a3a3] transition-transform ${open ? "rotate-90" : ""}`} />
                            )}
                          </button>
                          {/* 📌 2026-11-14 펼침은 높이가 늘며 열린다(sp-fold — grid-template-rows 0fr → 1fr, ActivityViews SP_CSS) */}
                          {hasNote && (
                            <div className={`sp-fold${open ? " on" : ""}`} aria-hidden={!open}>
                              <div>
                                <p className="pb-4 pl-14 max-w-[760px] text-[14px] font-semibold text-[#5a5a5a] leading-[1.7] whitespace-pre-wrap break-keep [overflow-wrap:anywhere]">{e.note}</p>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </Reveal>
        )}

        {/* ══ 공지 — 확인 안 한 글이 위로, 확인한 글은 흐리게 ══ */}
        {tab === "notice" && (
          <Reveal>
            {isAdmin && (
              <div className="flex justify-end mb-3">
                <Link
                  href={`/write?category=${encodeURIComponent("서포터즈")}`}
                  className="shrink-0 inline-flex items-center h-8 px-3.5 rounded-full bg-[#131313] hover:bg-[#2a2a2a] text-white text-[11px] font-bold transition-colors"
                >
                  글쓰기
                </Link>
              </div>
            )}
            {sortedPosts.length === 0 ? (
              <Empty />
            ) : (
              sortedPosts.map((p) => {
                // 관리자만 받는 상태 — 예약(발행 전)·가림
                const scheduled = !!p.publishAt && new Date(p.publishAt).getTime() > Date.now();
                const acked = acks.has(p._id);
                const stat = ackStats?.byPost?.[p._id];
                const n = commentCounts[p._id] || 0;
                const dim = !isAdmin && acked;
                return (
                  <button
                    key={p._id}
                    type="button"
                    onClick={() => openPost(p._id)}
                    className="group w-full flex items-center gap-3.5 py-[15px] text-left tabular-nums outline-none"
                  >
                    {!isAdmin && (
                      <span
                        aria-label={acked ? "확인함" : "미확인"}
                        className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-white"
                        style={acked ? { background: BLUE } : { boxShadow: "inset 0 0 0 2px #d4d4d8" }}
                      >
                        {acked && <CheckMark className="w-3.5 h-3.5" />}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <b className={`block text-[15px] font-extrabold break-keep [overflow-wrap:anywhere] transition-colors group-hover:text-[#e91e3f] ${dim ? "text-[#a3a3a3]" : "text-[#131313]"}`}>{p.title}</b>
                      {(scheduled || p.hidden || (isAdmin && ackStats)) && (
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[11px] font-extrabold">
                          {scheduled && <span className="inline-flex items-center h-4 px-1.5 rounded-full text-[9px] font-black text-white" style={{ background: BLUE }}>예약</span>}
                          {p.hidden && <span className="inline-flex items-center h-4 px-1.5 rounded-full bg-black/[0.08] text-[9px] font-black text-[#5a5a5a]">가림</span>}
                          {isAdmin && ackStats && <span style={{ color: BLUE }}>확인 {stat?.count ?? 0} / {ackStats.total}</span>}
                        </span>
                      )}
                    </span>
                    {n > 0 && <span className="shrink-0 text-[12px] font-extrabold text-[#8a8a8a]">댓글 {n}</span>}
                    <em className="shrink-0 not-italic text-[12px] font-extrabold text-[#a3a3a3]">{shortDate(p.publishAt || p.createdAt)}</em>
                    <ArrowRight className="shrink-0 w-4 h-4 text-[#a3a3a3] group-hover:text-[#131313] transition-colors" />
                  </button>
                );
              })
            )}
          </Reveal>
        )}

        {/* ══ 신고 — 왼쪽 쓰기, 오른쪽 내 제출(폰은 위아래) ══ */}
        {tab === "reports" && (
          <Reveal>
            <div className="sp-two">
              <div className="min-w-0">
                <div className="flex gap-3.5 mb-3.5 text-[16px] font-black">
                  {(
                    [
                      { id: "report", name: "유저 신고" },
                      { id: "feedback", name: "피드백" },
                    ] as { id: ReportType; name: string }[]
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={rType === s.id}
                      onClick={() => { if (rType !== s.id) { setRType(s.id); tone(); } }}
                      className={`outline-none transition-colors ${rType === s.id ? "text-[#131313]" : "text-[#c4c4c4] hover:text-[#8a8a8a]"}`}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
                {rType === "report" && (
                  <input
                    value={rTarget}
                    onChange={(e) => setRTarget(e.target.value)}
                    maxLength={TARGET_MAX}
                    placeholder="대상"
                    className={`${field} h-11 px-3.5 font-bold mb-2.5`}
                  />
                )}
                <textarea
                  value={rContent}
                  onChange={(e) => setRContent(e.target.value.slice(0, CONTENT_MAX))}
                  rows={7}
                  maxLength={CONTENT_MAX}
                  placeholder="내용"
                  className={`${field} block px-3.5 py-3 leading-relaxed resize-y`}
                />
                <div className="flex items-center justify-between gap-4 mt-2.5">
                  <span className={`text-[12px] font-extrabold tabular-nums ${rContent.length >= CONTENT_MAX ? "text-[#e91e3f]" : "text-[#a3a3a3]"}`}>
                    {rContent.length.toLocaleString()} / {CONTENT_MAX.toLocaleString()}
                  </span>
                  <button
                    type="button"
                    onClick={submitReport}
                    disabled={!canSend}
                    className="h-10 px-5 rounded-full bg-[#131313] enabled:hover:bg-[#2a2a2a] text-white text-[13px] font-extrabold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/25 focus-visible:ring-offset-2 disabled:opacity-35 disabled:cursor-default"
                  >
                    {sending ? "보내는 중…" : "보내기"}
                  </button>
                </div>
              </div>

              <div className="min-w-0">
                <h3 className="mb-3 text-[19px] md:text-[20px] font-black tracking-[-0.02em] text-[#131313]">내 제출</h3>
                {reportsLoading && !reports ? (
                  <div>
                    <div className="h-20 rounded-lg bg-black/[0.04] animate-pulse"></div>
                    <div className="mt-3 h-20 rounded-lg bg-black/[0.03] animate-pulse"></div>
                  </div>
                ) : reportsError && !reports ? (
                  <div className="py-10 text-center">
                    <p className="text-sm font-bold text-[#131313]">{reportsError}</p>
                    <button
                      onClick={() => { tone(); loadReports(); }}
                      className="mt-5 inline-flex items-center h-9 px-4 rounded-full bg-black/[0.04] hover:bg-black/[0.08] text-[12px] font-bold text-[#5a5a5a] hover:text-[#131313] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/25"
                    >
                      다시 시도
                    </button>
                  </div>
                ) : !reports || reports.length === 0 ? (
                  <Empty />
                ) : (
                  reports.map((r) => {
                    const done = r.status === "done";
                    const isReport = r.type === "report";
                    const editable = canEdit(r);
                    const isEditing = editId === r._id;
                    const confirming = delId === r._id;
                    return (
                      <div key={r._id} className="pt-3 pb-5">
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-[13px] font-black tabular-nums">
                          <b className="font-black" style={{ color: isReport ? "#131313" : BLUE }}>{isReport ? "유저 신고" : "피드백"}</b>
                          {isReport && r.target && !isEditing && <span className="font-extrabold text-[#8a8a8a] break-all">{r.target}</span>}
                          <span className="text-[12px] font-extrabold text-[#a3a3a3]">{fmtDate(r.createdAt)}</span>
                          <em className="ml-auto not-italic whitespace-nowrap" style={{ color: done ? BLUE : "#a3a3a3" }}>{done ? "처리됨" : "미처리"}</em>
                        </div>
                        {isEditing ? (
                          <div className="mt-3">
                            {isReport && (
                              <input
                                value={editTarget}
                                onChange={(e) => setEditTarget(e.target.value)}
                                maxLength={TARGET_MAX}
                                placeholder="대상"
                                className={`${field} h-10 px-3.5 font-bold mb-2.5`}
                              />
                            )}
                            <textarea
                              value={editContent}
                              onChange={(e) => setEditContent(e.target.value.slice(0, CONTENT_MAX))}
                              rows={5}
                              maxLength={CONTENT_MAX}
                              className={`${field} block px-3.5 py-3 leading-relaxed resize-y`}
                            />
                            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mt-2.5">
                              <span className={`text-[12px] font-extrabold tabular-nums ${editContent.length >= CONTENT_MAX ? "text-[#e91e3f]" : "text-[#a3a3a3]"}`}>
                                {editContent.length.toLocaleString()} / {CONTENT_MAX.toLocaleString()}
                              </span>
                              <span className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={cancelEdit}
                                  disabled={editSaving}
                                  className="h-9 px-4 rounded-full bg-black/[0.04] hover:bg-black/[0.08] text-[12px] font-bold text-[#5a5a5a] hover:text-[#131313] transition-colors outline-none focus:outline-none disabled:opacity-50"
                                >
                                  취소
                                </button>
                                <button
                                  type="button"
                                  onClick={saveEdit}
                                  disabled={!canSaveEdit}
                                  className="h-9 px-4 rounded-full bg-[#131313] enabled:hover:bg-[#2a2a2a] text-white text-[12px] font-bold transition-colors outline-none focus:outline-none disabled:opacity-35 disabled:cursor-default"
                                >
                                  {editSaving ? "저장 중…" : "저장"}
                                </button>
                              </span>
                            </div>
                          </div>
                        ) : (
                          <p className="mt-2 text-[14.5px] font-semibold text-[#5a5a5a] leading-[1.7] whitespace-pre-wrap break-keep [overflow-wrap:anywhere]">{r.content}</p>
                        )}
                        {r.adminReply && (
                          <div className="mt-2.5">
                            <p className="text-[12px] font-black" style={{ color: BLUE }}>답변</p>
                            <p className="mt-1 text-[14px] font-semibold text-[#131313] leading-[1.7] whitespace-pre-wrap break-keep [overflow-wrap:anywhere]">{r.adminReply}</p>
                          </div>
                        )}
                        {/* 답변 전에만 수정 · 삭제 */}
                        {!isEditing && editable && (
                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-extrabold">
                            {confirming ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => deleteReport(r._id)}
                                  disabled={deleting}
                                  className="text-[#e91e3f] hover:underline underline-offset-4 transition-colors outline-none focus:outline-none disabled:opacity-50"
                                >
                                  {deleting ? "삭제 중…" : "삭제 확인"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { setDelId(null); tone(); }}
                                  disabled={deleting}
                                  className="text-[#8a8a8a] hover:text-[#131313] transition-colors outline-none focus:outline-none disabled:opacity-50"
                                >
                                  취소
                                </button>
                              </>
                            ) : (
                              <>
                                <button type="button" onClick={() => startEdit(r)} className="text-[#8a8a8a] hover:text-[#131313] transition-colors outline-none focus:outline-none">
                                  수정
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { setEditId(null); setDelId(r._id); tone(); }}
                                  className="text-[#8a8a8a] hover:text-[#e91e3f] transition-colors outline-none focus:outline-none"
                                >
                                  삭제
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </Reveal>
        )}

        {/* ══ 제재 — 관리자가 쓴 기록(공개한 것만), 최신순 ══ */}
        {tab === "sanctions" && (
          <Reveal>
            <SanctionsView items={sanctions} failed={sanctionsFailed} onRetry={loadSanctions} />
          </Reveal>
        )}
        </div>
      </>
    );
  }

  return (
    <main className="w-full flex-1 flex flex-col relative bg-white text-[#131313]">
      <style dangerouslySetInnerHTML={{ __html: SP_CSS }} />
      {/* 맨 위 바(max-w-7xl · px-5 md:px-6)와 같은 틀 — 내용 왼쪽 끝이 로고와 맞는다 */}
      <div className="w-full mx-auto px-5 md:px-6 pt-[18px] md:pt-9 pb-28 md:pb-[72px] flex-1" style={{ maxWidth: 1280 }}>{body}</div>
    </main>
  );
}
