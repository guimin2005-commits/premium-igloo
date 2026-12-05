"use client";

import React, { useState, useEffect } from "react";
import BackLink from "../../components/BackLink";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { RenderFormattedText } from "../../components/FormattedText";
import { BracketView } from "../../components/BracketView";
import { EsportsStyles, STATUS_META } from "../../components/Esports";
import { PHASES, phaseOf, phaseMeta, phaseShows, bracketVisible, statusOf } from "@/lib/tournamentPhase";
import { useAdminView } from "../../components/AdminView";
import { toast } from "../../components/Toast";
import { podiumOf } from "../podium";

/* 📌 대회 상세 — 팝업이 아니라 페이지.
   대진표를 팝업 안에 넣으면 좁아서 '크게 보기' 전체화면을 또 띄워야 했다.
   페이지로 빼면 폭이 생겨 대진표가 제자리에서 읽힌다. */

const G = "#00e07b";
const fmtDate = (v: string) => (v || "").replace(/-/g, ".");
// 팀표 포지션 약자 — 게임마다 다르면 원래 이름 그대로
const AB: Record<string, string> = { "탑": "TOP", "정글": "JGL", "미드": "MID", "원딜": "ADC", "서폿": "SUP", "탱커": "TNK", "딜러": "DPS", "힐러": "HLR" };
const CUT12 = "polygon(12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%,0 12px)";
const TROPHY = "M16.5 18.75h-9m9 0a3 3 0 013 3h-15a3 3 0 013-3m9 0v-3.375c0-.621-.503-1.125-1.125-1.125h-.871M7.5 18.75v-3.375c0-.621.504-1.125 1.125-1.125h.872m5.007 0H9.497m5.007 0a7.454 7.454 0 01-.982-3.172M9.497 14.25a7.454 7.454 0 00.981-3.172M5.25 4.236c-.982.143-1.954.317-2.916.52A6.003 6.003 0 007.73 9.728M5.25 4.236V4.5c0 2.108.966 3.99 2.48 5.228M5.25 4.236V2.721C7.456 2.41 9.71 2.25 12 2.25c2.291 0 4.545.16 6.75.47v1.516M7.73 9.728a6.726 6.726 0 002.748 1.35m8.272-6.842V4.5c0 2.108-.966 3.99-2.48 5.228m2.48-5.492a46.32 46.32 0 012.916.52 6.003 6.003 0 01-5.395 4.972m0 0a6.726 6.726 0 01-2.749 1.35";

export default function TournamentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { status } = useSession();
  // 📌 관리자로 보는 중일 때만 — 수정 · 설문 결과 · 숨김 띠 · 공개 전 대진표(「유저 화면으로 보기」를 켜면 일반 유저와 같다)
  const { admin: isAdmin } = useAdminView();

  const [post, setPost] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [myTeam, setMyTeam] = useState<any>(null);
  // 📌 대회 ⊃ 경매(A안, 2026-11-29) — 이 대회에 묶인 경매 요약 + 팀표(api/tournament/[id]/draft)
  const [draft, setDraft] = useState<any>(null);
  const [draftTick, setDraftTick] = useState(0);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    fetch(`/api/posts/${id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (d?.success) setPost(d.data); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id, draftTick]);

  // 경매가 묶인 대회만 부른다. 진행 중이면 10초마다(화면이 보일 때만) 다시 받아 팀표가 채워진다
  const linkedAuction = post?.tournamentAuctionId || "";
  useEffect(() => {
    if (!linkedAuction) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const pull = () => {
      if (document.visibilityState !== "visible") { timer = setTimeout(pull, 10000); return; }
      fetch(`/api/tournament/${id}/draft`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => {
          if (!alive || !d?.success) return;
          setDraft(d);
          if (d.auction?.status === "진행중") timer = setTimeout(pull, 10000);
        })
        .catch(() => {});
    };
    pull();
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, [id, draftTick, linkedAuction]);

  // 관리자 「팀 확정」 — 끝난 경매로 대회 룸 팀을 만들고 단계를 연습 주간으로
  const confirmTeams = async () => {
    if (confirming) return;
    setConfirming(true);
    try {
      const d = await fetch(`/api/tournament/${id}/draft`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "confirm" }) }).then((r) => r.json());
      if (d?.success) { toast(d.message || "팀을 확정했습니다.", "ok"); setDraftTick((n) => n + 1); }
      else toast(d?.message || "팀을 확정하지 못했습니다.", "err");
    } catch {
      toast("서버와 통신하지 못했습니다.", "err");
    } finally {
      setConfirming(false);
    }
  };

  // 이 대회에 내 팀이 있으면 룸으로 바로 보낸다
  useEffect(() => {
    fetch("/api/room", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!d?.success) return;
        const mine = (d.teams || []).find((t: any) => (t.members || []).some((m: any) => m.discordId && m.discordId === d.me));
        if (mine) setMyTeam(mine);
      })
      .catch(() => {});
  }, [draftTick]); // 「팀 확정」 뒤에도 다시 읽어 바로 「팀 룸」 단추로

  if (loading || status === "loading") return <div className="min-h-[60vh] flex items-center justify-center text-gray-500 text-sm">로딩 중...</div>;
  // 📌 가린 글 · 공개 전 예약 글은 관리자로 볼 때만 열린다(서버는 관리자 계정에 원문을 주므로 유저 화면에선 여기서 막는다)
  const closedPost = !!post && (post.hidden || (!!post.publishAt && new Date(post.publishAt) > new Date()));
  if (!post || (closedPost && !isAdmin)) {
    return (
      <main className="w-full max-w-lg mx-auto px-6 py-40 text-center">
        <EsportsStyles />
        <h2 className="text-xl font-black text-white mb-2">대회를 찾을 수 없습니다</h2>
        <p className="text-gray-500 text-sm mb-6">삭제되었거나 잘못된 주소입니다.</p>
        <button onClick={() => router.push("/tournament")} className="esp-cut-sm bg-white/[0.06] text-gray-300 text-xs font-black px-5 py-3">대회 목록으로</button>
      </main>
    );
  }

  const cur = phaseOf(post);
  const idx = PHASES.findIndex((p) => p.id === cur);
  const show = phaseShows(cur);
  /* 대진표는 연습 주간에 미리 짜둘 수 있다. 공개는 관리자가 따로 켠다.
     관리자에게는 숨긴 상태에서도 보여야 편성 결과를 확인할 수 있다. */
  const bracketOpen = bracketVisible(post);
  const showBracket = bracketOpen || (isAdmin && !!post.tournamentBracket);
  const st = statusOf(post); // 저장된 상태가 아니라 단계·날짜에서 파생 (종료된 대회가 진행중으로 남지 않게)
  const meta = STATUS_META[st];

  // ── 대회 ⊃ 경매(A안) ──
  const A = (linkedAuction && draft?.auction) || null;
  const confirmed = !!draft?.confirmed;
  const teams: any[] = draft?.teams || [];
  const showTeams = !!A && teams.length > 0 && (A.status !== "준비중" || confirmed);
  const podium = cur === "종료" ? podiumOf(post) : null;
  const cut6 = "polygon(6px 0,100% 0,100% calc(100% - 6px),calc(100% - 6px) 100%,0 100%,0 6px)";

  // 팀 배정 칸 — 경매 진행(경매장 입장) · 경매 끝(관리자 팀 확정) · 관리자 경매 만들기 · 팀 배정 날 안내. 폰은 본문 맨 위, 넓은 화면은 오른쪽 맨 위
  const draftSlot = cur === "종료" ? null : (() => {
    if (A && !confirmed) {
      const live = A.status === "진행중", ended = A.status === "종료";
      return (
        <div className="esp-cut relative border border-[#00e07b]/45 px-[18px] pt-[18px] pb-4" style={{ background: "linear-gradient(180deg, rgba(0,224,123,.08), rgba(0,224,123,.02))" }}>
          <p className="flex items-center gap-[7px] text-[10px] font-black esp-mono" style={{ color: G }}>
            {live && <span className="w-[7px] h-[7px] rounded-full bg-[#ff3b5c] esp-blink" />}
            {live ? "DRAFT LIVE" : "DRAFT"}
          </p>
          <p className="mt-2.5 text-[19px] font-black text-white tracking-tight">{ended ? "팀 배정 경매 종료" : "팀 배정 경매"}</p>
          {!ended && (
            <div className="mt-3 pt-3 border-t border-white/[0.08]">
              <p className="text-[10px] font-extrabold text-gray-500">지금 매물</p>
              <p className="mt-1.5 flex items-baseline justify-between gap-3 text-[15px] font-black text-white">
                <span className="truncate">{A.current?.alias || (A.status === "준비중" ? "경매 준비 중" : "다음 매물 대기")}</span>
                {A.current && <span className="shrink-0 text-[17px] tabular-nums" style={{ color: G }}>{A.current.price.toLocaleString()} Pt</span>}
              </p>
            </div>
          )}
          <div className="flex gap-[18px] mt-3">
            <div><p className="text-[10px] font-extrabold text-gray-500">낙찰</p><p className="mt-[3px] text-base font-black text-white tabular-nums">{A.sold} / {A.total}</p></div>
            <div><p className="text-[10px] font-extrabold text-gray-500">리더</p><p className="mt-[3px] text-base font-black text-white tabular-nums">{A.leaders}</p></div>
          </div>
          {ended && isAdmin ? (
            <button onClick={confirmTeams} disabled={confirming} className="mt-4 w-full h-[50px] flex items-center justify-center gap-2 text-sm font-black transition-all active:scale-[.99] disabled:opacity-50" style={{ background: G, color: "#04120b", clipPath: CUT12 }}>
              {confirming ? "확정하는 중…" : "팀 확정"}
            </button>
          ) : (
            <Link href={`/auction/${A._id}`} className="mt-4 w-full h-[50px] flex items-center justify-center gap-2 text-sm font-black transition-all active:scale-[.99]"
              style={ended ? { background: "rgba(255,255,255,.06)", color: "#d4d4d4", clipPath: CUT12 } : { background: G, color: "#04120b", clipPath: CUT12 }}>
              {ended ? "경매 기록 보기 →" : "경매장 입장 →"}
            </Link>
          )}
        </div>
      );
    }
    if (!A && isAdmin && (cur === "접수" || cur === "팀배정")) {
      return (
        <div className="esp-cut border border-white/12 bg-white/[0.03] px-5 py-4">
          <p className="text-[9px] font-black esp-mono text-gray-500 mb-3">DRAFT</p>
          <button onClick={() => router.push(`/admin/auction?tab=new&tournament=${post._id}`)} className="w-full h-[46px] flex items-center justify-center text-[13px] font-black transition-all active:scale-[.99]" style={{ background: G, color: "#04120b", clipPath: CUT12 }}>
            경매 만들기
          </button>
        </div>
      );
    }
    if (!A && cur === "팀배정") {
      return (
        <div className="esp-cut border border-white/12 bg-white/[0.03] px-5 py-4">
          <p className="text-[9px] font-black esp-mono text-gray-500 mb-1">DRAFT DAY</p>
          <p className="text-[13px] font-black text-white">경매 준비 중</p>
        </div>
      );
    }
    return null;
  })();

  // 끝난 대회 — 우승(대진표 결승) · 2 · 3위
  const winnerBox = podium ? (
    <div className="esp-cut relative border px-[18px] pt-[18px] pb-4" style={{ borderColor: "rgba(250,204,21,.35)", background: "linear-gradient(180deg, rgba(250,204,21,.08), rgba(250,204,21,.01))" }}>
      <p className="flex items-center gap-[7px] text-[10px] font-black esp-mono" style={{ color: "#facc15" }}>
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d={TROPHY} /></svg>
        WINNER
      </p>
      <p className="mt-3 text-[21px] font-black text-white tracking-tight break-keep">{podium.first}</p>
      {(podium.second || podium.third) && (
        <div className="flex gap-[18px] mt-3.5 pt-3 border-t border-white/[0.08]">
          {podium.second && <div className="min-w-0"><p className="text-[10px] font-extrabold text-gray-500">2위</p><p className="mt-1 text-[13px] font-black text-gray-300 truncate">{podium.second}</p></div>}
          {podium.third && <div className="min-w-0"><p className="text-[10px] font-extrabold text-gray-500">3위</p><p className="mt-1 text-[13px] font-black text-gray-300 truncate">{podium.third}</p></div>}
        </div>
      )}
    </div>
  ) : null;
  const topSlot = cur === "종료" ? winnerBox : draftSlot;

  // 팀표 — 경매로 채워지는 팀(리더 이름 · 남은 포인트) → 확정 뒤엔 대회 룸 팀
  const teamsSection = showTeams ? (
    <section>
      <div className="flex items-center gap-3 mb-3.5">
        <span className="text-[10px] font-black esp-mono shrink-0" style={{ color: G }}>TEAMS</span>
        <span className="text-[11px] font-extrabold text-gray-500 shrink-0">{confirmed ? "경매로 나뉜 팀" : A.status === "진행중" ? "경매로 채워지는 중" : "경매 결과"}</span>
        <span className="h-px flex-1 bg-gradient-to-r from-[#00e07b]/30 to-transparent" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {teams.map((t, ti) => (
          <div key={t._id || ti} className="relative border border-white/[0.08] bg-white/[0.02] pl-4 pr-4 pt-3.5 pb-2.5">
            <span className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: t.color }} />
            <div className="flex items-center gap-[9px] min-w-0">
              <span className="w-[30px] h-[30px] shrink-0 grid place-items-center text-[10px] font-black" style={{ background: `${t.color}22`, color: t.color, clipPath: cut6 }}>{String(t.name || "").slice(0, 2)}</span>
              <b className="min-w-0 truncate text-[15px] font-black text-white">{confirmed ? t.name : `${t.name} 팀`}</b>
              {t.mine && <span className="shrink-0 text-[10px] font-black px-1.5 py-0.5" style={{ background: G, color: "#04120b" }}>내 팀</span>}
              {!confirmed && <span className="ml-auto shrink-0 text-[11px] font-extrabold text-gray-500 tabular-nums">{Number(t.left || 0).toLocaleString()} Pt 남음</span>}
            </div>
            <div className="mt-2.5">
              {(t.rows || []).map((r: any, ri: number) => (
                <div key={ri} className="flex items-center gap-2.5 py-[7px] border-t border-white/[0.05]">
                  <span className="w-[38px] shrink-0 text-[10px] font-black esp-mono text-gray-500 truncate">{AB[r.slot] || r.slot || "—"}</span>
                  {r.empty ? (
                    <span className="flex-1 min-w-0 text-[13px] font-extrabold text-gray-600">{confirmed ? "—" : "배정 전"}</span>
                  ) : (
                    <>
                      <span className="flex-1 min-w-0 truncate text-[13px] font-extrabold text-gray-200">
                        {r.name}
                        {r.leader && <span className="ml-1.5 text-[10px] font-black" style={{ color: G }}>리더</span>}
                      </span>
                      {r.price != null && !r.leader && <span className="shrink-0 text-[11px] font-extrabold text-gray-500 tabular-nums">{Number(r.price).toLocaleString()}</span>}
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  ) : null;

  return (
    <main className="flex-1 w-full flex flex-col">
      <EsportsStyles />

      {/* ── 헤더 ── */}
      <section className="relative w-full overflow-hidden">
        {post.bannerUrl && (
          <div className="absolute inset-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={post.bannerUrl} alt="" className="w-full h-full object-cover opacity-25" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090909] via-[#090909]/80 to-[#090909]/40" />
          </div>
        )}
        <div className="absolute inset-0 esp-mesh pointer-events-none" />
        <div className="absolute inset-0 esp-scan pointer-events-none opacity-30" />

        <div className="relative max-w-[1180px] mx-auto px-5 md:px-8 pt-9 pb-7">
          <div className="flex items-center gap-3 mb-5">
            <BackLink href="/tournament" label="대회" tone="dark" inline className="shrink-0" />
            <span className="w-2 h-2 esp-blink" style={{ background: G, clipPath: "polygon(50% 0,100% 50%,50% 100%,0 50%)" }} />
            <span className="text-[10px] font-black esp-mono uppercase truncate" style={{ color: G }}>{post.tournamentGame || "TOURNAMENT"}</span>
            <span className={`h-px flex-1 min-w-0 ${isAdmin ? "" : "max-w-[200px]"} bg-gradient-to-r from-[#00e07b]/40 to-transparent`} />
            {isAdmin && (
              <span className="ml-auto flex gap-2 shrink-0">
                <button onClick={() => router.push(`/write?id=${post._id}`)} className="esp-cut-sm px-3 py-1.5 text-[10px] font-black bg-white/[0.06] text-gray-300 hover:text-white transition-colors">수정</button>
                {post.survey?.enabled && (
                  <button onClick={() => router.push(`/tournament/survey/${post._id}`)} className="esp-cut-sm px-3 py-1.5 text-[10px] font-black text-[#04120b]" style={{ background: G }}>설문 결과</button>
                )}
              </span>
            )}
          </div>

          {isAdmin && post.hidden && (
            <div className="mb-3 esp-cut-sm inline-block px-3 py-1.5 text-[11px] font-black bg-amber-400/12 text-amber-300 border border-amber-400/30">숨김 상태 — 관리자에게만 보입니다</div>
          )}
          <div className="flex flex-wrap items-center gap-2.5 mb-3">
            <span className={`px-2.5 py-1 text-[11px] font-black esp-cut-sm ${meta.badge}`}>{meta.label}</span>
            {post.tournamentDate && <span className="text-[11px] font-bold text-gray-400 tabular-nums">{fmtDate(post.tournamentDate)}</span>}
          </div>
          <h1 className="text-[26px] md:text-[38px] font-black tracking-tighter leading-[1.05] break-keep">{post.title}</h1>

          {/* 진행 띠 */}
          <div className="flex gap-1 mt-7">
            {PHASES.map((p, i) => {
              const done = i < idx, on = i === idx;
              return (
                <div key={p.id} className="flex-1 min-w-0">
                  <div className="h-1" style={{ background: on ? G : done ? "rgba(0,224,123,.35)" : "rgba(255,255,255,.08)" }} />
                  <p className={`mt-2 text-[9px] font-black esp-mono truncate ${on ? "text-[#00e07b]" : done ? "text-gray-500" : "text-gray-700"}`}>{p.code}</p>
                  <p className={`text-[10px] font-bold truncate ${on ? "text-white" : "text-gray-600"}`}>{p.label}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── 본문 — 좌: 대진표·내용 / 우: 정보·행동 ── */}
      <div className="w-full px-5 md:px-8 py-8">
        <div className="max-w-[1180px] mx-auto grid gap-8 xl:grid-cols-[minmax(0,1fr)_320px] items-start">

          <div className="min-w-0 space-y-9">
            {topSlot && <div className="xl:hidden">{topSlot}</div>}
            {teamsSection}
            {/* 대진표 — 페이지 폭을 그대로 쓴다 */}
            {/* 셋 중 하나만 뜬다: 대진표 · 아직 편성 안 됨 · 아직 공개 전 */}
            {!showBracket && show.bracket && (
              <section className="esp-cut border border-dashed border-white/10 px-6 py-12 text-center">
                <p className="text-[13px] font-black text-gray-400">대진표가 아직 없습니다</p>
                <p className="mt-2 text-[11px] text-gray-600">운영진이 대진을 편성하면 여기에 올라옵니다</p>
              </section>
            )}
            {!showBracket && !show.bracket && (
              <section className="esp-cut border border-dashed border-white/10 px-6 py-12 text-center">
                <p className="text-[9px] font-black esp-mono text-gray-600 mb-2">BRACKET</p>
                <p className="text-[13px] font-black text-gray-400">대진은 대회 당일에 공개됩니다</p>
                <p className="mt-2 text-[11px] text-gray-600">
                  {post.tournamentEventDay ? `${fmtDate(post.tournamentEventDay)} 예정` : "날짜가 정해지면 알려드립니다"}
                </p>
              </section>
            )}
            {showBracket && (
              <section>
                <div className="flex items-center gap-4 mb-4">
                  <span className="text-[10px] font-black esp-mono shrink-0" style={{ color: G }}>BRACKET</span>
                  {!bracketOpen && (
                    <span className="shrink-0 esp-cut-sm px-2 py-1 text-[10px] font-black bg-amber-400/15 text-amber-300 border border-amber-400/30">비공개 — 관리자에게만 보임</span>
                  )}
                  <span className="h-px flex-1 bg-gradient-to-r from-[#00e07b]/30 to-transparent" />
                </div>
                <div className="esp-cut border border-white/[0.08] bg-white/[0.015] p-4">
                  <BracketView text={post.tournamentBracket} showHeader={false} maxScale={1.6} />
                </div>
              </section>
            )}

            {!post.content && (
              <section className="esp-cut border border-dashed border-white/10 px-6 py-10 text-center">
                <p className="text-[12px] font-bold text-gray-500">대회 소개가 아직 등록되지 않았습니다</p>
              </section>
            )}
            {post.content && (
              <section>
                <div className="flex items-center gap-4 mb-4">
                  <span className="text-[10px] font-black esp-mono shrink-0" style={{ color: G }}>ABOUT</span>
                  <span className="h-px flex-1 bg-gradient-to-r from-[#00e07b]/30 to-transparent" />
                </div>
                <div className="text-gray-300 text-[15px] leading-[1.9] break-keep">
                  <RenderFormattedText text={post.content} dark />
                </div>
              </section>
            )}
          </div>

          {/* 우측 정보 */}
          <aside className="xl:sticky xl:top-5 space-y-5">
            {draftSlot && <div className="hidden xl:block">{draftSlot}</div>}
            <div className="esp-cut border border-white/[0.08] bg-white/[0.02]">
              {[
                { k: "PRIZE", l: "보상", v: post.tournamentPrize || "미정" },
                { k: "DRAFT", l: "팀 배정일", v: post.tournamentTeamDay ? fmtDate(post.tournamentTeamDay) : "미정" },
                { k: "MATCHDAY", l: "대회 당일", v: post.tournamentEventDay ? fmtDate(post.tournamentEventDay) : "미정" },
              ].map((m, i) => (
                <div key={m.k} className={`px-5 py-4 ${i > 0 ? "border-t border-white/[0.07]" : ""}`}>
                  <p className="text-[9px] font-black esp-mono text-gray-600 mb-1.5">{m.k}</p>
                  <p className="text-[14px] font-black text-white break-keep tabular-nums">{m.v}</p>
                  <p className="text-[10px] font-bold text-gray-600 mt-0.5">{m.l}</p>
                </div>
              ))}
            </div>

            {/* 지금 할 일 — 단계에 따라 하나만 */}
            {show.survey && (
              <button
                onClick={() => router.push(post.survey?.enabled ? (isAdmin ? `/tournament/survey/${post._id}` : `/tournament?apply=${post._id}`) : post.tournamentLink || "/tournament")}
                disabled={!!post.survey?.closed}
                className="w-full esp-cut-sm py-4 text-[13px] font-black transition-all active:scale-[.99] disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: G, color: "#04120b" }}>
                {post.survey?.closed ? "접수 마감" : "참가 신청하기"}
              </button>
            )}
            {show.scrim && (
              <button
                onClick={() => router.push(myTeam ? `/tournament/team/${myTeam._id}` : "/tournament")}
                className="w-full esp-cut-sm py-4 text-[13px] font-black transition-all active:scale-[.99]"
                style={{ background: G, color: "#04120b" }}>
                {myTeam ? "팀 룸에서 스크림 잡기" : "연습 주간 진행 중"}
              </button>
            )}
            {cur === "종료" && (winnerBox ? <div className="hidden xl:block">{winnerBox}</div> : (
              <div className="esp-cut border border-white/12 bg-white/[0.03] px-5 py-4 text-center">
                <p className="text-[13px] font-black text-gray-400">종료된 대회입니다</p>
              </div>
            ))}
            {A && (confirmed || cur === "종료") && (
              <Link href={`/auction/${A._id}`} className="block esp-cut-sm border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.05] transition-colors px-4 py-3">
                <span className="block text-[9px] font-black esp-mono text-gray-600 mb-1">DRAFT</span>
                <span className="block text-[12px] font-black text-gray-300">팀 배정 경매 기록 보기 →</span>
              </Link>
            )}

            <Link href="/tournament/notice" className="block esp-cut-sm border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.05] transition-colors px-4 py-3">
              <span className="block text-[9px] font-black esp-mono text-gray-600 mb-1">NOTICE</span>
              <span className="block text-[12px] font-black text-gray-300">대회 공지 보기 →</span>
            </Link>
          </aside>
        </div>
      </div>

    </main>
  );
}
