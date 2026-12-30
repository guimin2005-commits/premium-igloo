"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ItemIcon from "../components/ItemIcon";
import CardArt from "./CardArt";
import BannerSlider from "./BannerSlider";
import { isTimed, durationLabel, cardPick, discountActive, discountPctOf, affordFor, shownPrice, priceText, salePrice, basePrice } from "@/lib/shopPricing";
import { pointToXp } from "@/lib/pointRate";
import { isUnitSale, maxPerOrderOf } from "@/lib/unitSale";
import { isBundle } from "@/lib/bundle";
import { bundleCountOf, itemShortName } from "./ProductCard";
import { SEASON, getSeasonDday } from "@/lib/season";
import { getTier } from "@/lib/voiceTiers";
import { inSaleWindow, releasedMs, saleUntilMs, saleUntilLabel } from "@/lib/saleWindow";
import { productIconOf } from "@/lib/cosmeticArt";
import { HomeCurationSk, HomeFreshSk, HomeWeekSk } from "./skeletons/Home";

// 📌 ARCTIC 홈 — 배너 → 유형 타일 4장 → 두 갈래 큐레이션 → 신상품 줄 → 이번 주.
//    헤더·유형 줄·독·푸터는 ArcticShopBody 가 그린다. 여기는 홈 본문만.
//    상품 카드는 부모의 renderCard 를 그대로 받아 쓴다 (찜·장바구니·구매가 한 벌).
//    📌 무엇을 걸지 · 섹션 제목 · 부제(근거)는 서버 추천(/api/shop/recommend — lib/shopRecommend.js)이 정한다.
//       결과가 오기 전 · 실패하면 아래 기본 규칙(관리자 순서 · 잔액)으로 그린다 — 판매 수(soldCount)는 근거로 쓰지 않는다.

type Props = {
  items: any[];
  isLoading: boolean;
  // 📌 2026-11-14 상품 목록을 못 받았으면 「등록된 상품이 없습니다」 대신 「불러오지 못했습니다」 + 다시 시도(부모 ArcticShopBody 가 다시 받는다)
  failed?: boolean;
  onRetry?: () => void;
  isAdmin: boolean; // 관리자로 보는 중(useAdminView().admin) — 「유저 화면으로 보기」면 false 라 맨 아래 관리 줄이 없다
  isLoggedIn: boolean;
  myXp: number | null;
  myPoint?: number | null; // 빙옥도 결제에 섞어 쓸 수 있다 — 살 수 있는지는 XP + 빙옥으로 본다
  shopPct: number; // 내 ARCTIC 할인 %(아이템 효과) — 살 수 있는지를 결제 때 낼 값으로
  myLevel: number;
  ownedItemIds: Set<string>;
  banners: any[];
  bannersLoaded: boolean;
  bannerIdx: number;
  setBannerIdx: (i: number) => void;
  bannerRatio: number;
  fitRatio: (img: HTMLImageElement) => void;
  renderCard: (it: any) => React.ReactNode;
  goProducts: (type?: string) => void;
  openEdit: () => void;
  adminTools?: React.ReactNode;
  feature?: React.ReactNode; // 메인 배너 바로 아래 — 신화의 새해 벽 · 시즌 두 칸(./MythWall)
};

// 이번 주 월요일 ~ 일요일 (M.D – M.D)
function weekRange() {
  const now = new Date();
  const day = (now.getDay() + 6) % 7;
  const mon = new Date(now);
  mon.setDate(now.getDate() - day);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  const f = (d: Date) => `${d.getMonth() + 1}.${d.getDate()}`;
  return `${f(mon)} – ${f(sun)}`;
}

const created = (it: any) => releasedMs(it);
// 📌 작은 칸 아이콘 — 꾸미기는 상품 그림과 같은 고르기(productIconOf). 세트는 상품 아이콘이 비면 첫 구성 아이콘(2026-10-11 운영자 "이 상자에 아이템 상자로 나오는 버그")
const iconOfProduct = (it: any): string => {
  const own = productIconOf(it)?.icon ?? it?.icon;
  if (own || !isBundle(it)) return String(own || "");
  const first = Array.isArray(it?.bundleItems) ? it.bundleItems[0] : null;
  return String((first && (productIconOf(first)?.icon ?? first.icon)) || "");
};
// 날짜 번호(KST) — 이번 주 둘째 칸을 날마다 돌린다
const dayNo = () => Math.floor((Date.now() + 9 * 3600e3) / 86400e3);
// 📌 2026-11-14 뼈대 → 내용은 처음 한 번 4px 떠오르며(ux-in), 끝나면 class 를 뗀다(transform 이 남지 않게)
const endIn = (e: React.AnimationEvent<HTMLElement>) => { if (e.target === e.currentTarget) e.currentTarget.classList.remove("ux-in"); };

// 📌 섹션 머리 — 홈 큐레이션 · 시즌 탭(ArcticSeason)이 같은 모양을 쓴다
export const secHead = "flex items-baseline justify-between gap-4 mb-5";
export const secTitle = "text-xl md:text-2xl font-black text-[#131313] tracking-tight";
export const secLink = "text-[12px] font-bold text-[#8a8a8a] hover:text-[#131313] transition-colors shrink-0";

// 📌 추천 결과 — 서버가 고른 상품 id 와 제목만 온다
//    hotTitle: 왼쪽 제목(근거가 있을 때만 "지금 잘 나가는") · forMe.sub: 오른쪽 부제(실제로 쓴 근거) · forMe.days: 카드에 걸 기간
type Rec = {
  hot: string[];
  hotTitle?: string;
  forMe: { title: string; ids: string[]; basis?: string; sub?: string; days?: Record<string, number> };
  deal: { id: string; kind: "sale" | "new" } | null;
  renewSoon?: { id: string; expiresAt: string }[];
};
// 📌 한 번 받은 추천은 모듈에 둔다 — 홈 ↔ 상품 화면을 오갈 때마다 카드가 다시 바뀌지 않게.
//    5분(서버 집계 캐시와 같은 주기)이 지나면 둔 것을 먼저 그리고 뒤에서 새로 받는다
const REC_TTL = 5 * 60 * 1000;
// 상품 목록이 먼저 와도 추천을 이만큼은 기다렸다 그린다 — 기본 규칙으로 그렸다가 곧바로 바뀌는 깜빡임을 없앤다
const REC_WAIT = 800;
let recMemo: { at: number; data: Rec } | null = null;
const freshRec = () => (recMemo && Date.now() - recMemo.at < REC_TTL ? recMemo.data : null);

export default function ArcticHome({
  items, isLoading, failed = false, onRetry, isAdmin, isLoggedIn, myXp, myPoint, shopPct, myLevel, ownedItemIds,
  banners, bannersLoaded, bannerIdx, setBannerIdx, bannerRatio, fitRatio, renderCard, goProducts, openEdit, adminTools, feature,
}: Props) {
  const dday = getSeasonDday();

  // 홈 큐레이션은 유저가 보는 상품만 — 관리자 목록(?all=1)에 실린 숨김 · 판매 종료(lib/saleWindow) 상품은 빼고 고른다
  const active = useMemo(() => items.filter((it) => it.active !== false && inSaleWindow(it)), [items]);
  const byId = useMemo(() => new Map(active.map((it) => [String(it._id), it])), [active]);

  // ── 서버 추천 — 상품 목록과 나란히 받는다(대개 목록보다 먼저 와서 첫 카드부터 추천으로 그려진다) ──
  const [rec, setRec] = useState<Rec | null>(() => recMemo?.data ?? null);
  // 추천을 기다리는 중인가 — 둔 추천이 있으면 기다리지 않는다. 목록이 온 뒤 REC_WAIT 가 지나면 기본 규칙으로 그린다
  const [recWait, setRecWait] = useState(() => !recMemo);
  const ready = !isLoading && !recWait;
  const curRef = useRef<HTMLElement>(null);
  const shownRef = useRef(false); // 카드가 이미 그려졌는가 — 그 뒤에 결과가 오면 높이를 잡아 두고 바꾼다
  const [lockH, setLockH] = useState(0);
  const recRef = useRef(rec); // 지금 그려진 추천 — 새로 받은 것과 같으면 다시 그리지 않는다
  useEffect(() => { recRef.current = rec; }, [rec]);
  useEffect(() => { shownRef.current = ready && active.length > 0; }, [ready, active.length]);
  useEffect(() => {
    if (freshRec()) return;
    let alive = true;
    fetch("/api/shop/recommend", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j?.success || !j.data) return;
        recMemo = { at: Date.now(), data: j.data }; // 그새 화면을 떠났어도 둔다 — 돌아오면 바로 쓴다
        if (!alive || JSON.stringify(recRef.current) === JSON.stringify(j.data)) return;
        // 📌 이미 그려 둔 뒤라면 지금 높이를 최소 높이로 잡는다 — 바뀐 카드가 짧아도 아래 칸이 끌려 올라오지 않게
        if (shownRef.current && curRef.current) setLockH(curRef.current.offsetHeight);
        setRec(j.data);
      })
      .catch(() => {}) // 실패하면 기본 규칙 그대로
      .finally(() => { if (alive) setRecWait(false); });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (isLoading || !recWait) return;
    const t = setTimeout(() => setRecWait(false), REC_WAIT);
    return () => clearTimeout(t);
  }, [isLoading, recWait]);
  // 화면 폭이 바뀌면(가로 · 세로 전환 등) 잡아 둔 높이는 풀어 준다 — 모바일 주소창이 접히는 세로 변화는 무시
  useEffect(() => {
    if (!lockH) return;
    const w0 = window.innerWidth;
    const onResize = () => { if (window.innerWidth !== w0) setLockH(0); };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [lockH]);

  // 왼쪽 — 추천(30일 구매자 · 시간 감쇠 · 2명 이상)이 오면 그 순서와 제목, 기본은 관리자 추천 순서 · 최신("추천 상품")
  const hotTitle = rec?.hotTitle || "추천 상품";
  const hot = useMemo(() => {
    // 📌 기본 규칙도 가진 상품은 뒤로 — 추천이 늦거나 실패해도 이미 산 것이 맨 앞에 뜨지 않게
    const all = [...active].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || created(b) - created(a));
    const ordered = [...all.filter((it) => !ownedItemIds.has(it._id)), ...all.filter((it) => ownedItemIds.has(it._id))];
    if (!rec) return ordered.slice(0, 2);
    const out = rec.hot.map((id) => byId.get(id)).filter(Boolean);
    // 목록에 없는 id(그새 내려간 상품 등)로 모자라면 기본 규칙으로 채운다 — 칸 수가 줄지 않게.
    //    📌 오른쪽 · 이번 주에 뽑힌 상품은 건너뛴다(칸끼리 겹치지 않게). 상품이 아주 적을 때만 겹쳐서라도 채운다
    const skip = new Set([...(rec.forMe?.ids || []), ...(rec.deal ? [rec.deal.id] : [])]);
    for (const it of ordered) if (out.length < 2 && !out.some((o) => o._id === it._id) && !skip.has(it._id)) out.push(it);
    for (const it of ordered) if (out.length < 2 && !out.some((o) => o._id === it._id)) out.push(it);
    return out.slice(0, 2);
  }, [active, byId, rec, ownedItemIds]);

  // ○○에게 맞는 — 기본 규칙: 내 등급·소지 XP 기준. 안 산 것, 살 수 있는 것, 권한·아이템·꾸미기 우선.
  //    추천: 함께 산 · 등급 인기 · 활동 · 등급 유지 예산 · 곧 끝나는 내 기간제 (제목 · 부제도 서버가 근거에 맞춰 내려 준다)
  const tier = isLoggedIn ? getTier(myLevel || 0) : null;
  const forMe = useMemo(() => {
    // 📌 위 칸 · 이번 주(추천이 고른 것)에 나온 상품은 이 칸에서 뺀다 — 채움 단계에서도 겹치지 않게
    const hotIds = new Set([...hot.map((h) => h._id), ...(rec?.deal ? [rec.deal.id] : [])]);
    const cands = active.filter((it) => !hotIds.has(it._id) && !ownedItemIds.has(it._id) && Number(it.stock) !== 0); // 품절은 권하지 않는다
    const budget = typeof myXp === "number" ? myXp + pointToXp(myPoint ?? 0) : null;
    // 어느 기간이든 살 수 있으면 — 카드에는 그 살 수 있는 기간(무제한 > 가장 긴 기간)이 걸린다(목록 필터와 같은 규칙)
    //    📌 빙옥 전용 상품은 빙옥만으로 산다 (affordFor — 상점 목록 필터와 같은 기준)
    const okFor = (it: any) => affordFor(it, myXp ?? 0, myPoint ?? 0, shopPct);
    const afford = isLoggedIn && budget != null
      ? cands.flatMap((it) => { const pick = cardPick(it, okFor(it)); return pick ? [{ ...it, _pick: pick }] : []; })
      : cands;
    const pool = [...(afford.length >= 2 ? afford : cands)];
    const score = (it: any) => (it.type === "perk" || it.type === "item" || it.type === "cosmetic" ? 1 : 0);
    pool.sort((a, b) => score(b) - score(a) || (a.sortOrder || 0) - (b.sortOrder || 0));
    let picks = pool.slice(0, 2);
    let title = tier ? `${tier.name}에게 맞는` : "처음이라면";
    let sub = isLoggedIn ? "내 잔액 기준" : "";
    if (picks.length < 2) {
      const pickIds = new Set(picks.map((p) => p._id));
      const timed = active.filter((it) => isTimed(it) && !pickIds.has(it._id) && !hotIds.has(it._id) && Number(it.stock) !== 0);
      if (timed.length) { picks = [...picks, ...timed].slice(0, 2); title = "기간제만 모아보기"; sub = ""; }
    }
    if (!rec) return { picks, title, sub, basis: "" };

    // 📌 추천이 오면 그 순서 — 카드에 걸 기간은 서버가 고른 것(예산에 맞춘 기간 · 연장 기간 · 가장 싼 기간),
    //    없으면 기본 규칙과 같이 예산 안의 기간으로. 그새 산 상품 · 위 칸과 겹치는 상품은 빼고, 모자라면 기본 규칙으로 채운다
    const withPick = (it: (typeof active)[number]) => {
      const d = rec.forMe.days?.[it._id];
      if (d != null && isTimed(it)) return { ...it, _pick: { days: d, price: salePrice(it, d), list: basePrice(it, d) } };
      if (!isLoggedIn || budget == null) return it;
      const pick = cardPick(it, okFor(it));
      return pick ? { ...it, _pick: pick } : it;
    };
    // 기간제 채움 · 마지막 채움(거의 다 가졌을 때)은 가진 상품도 들어온다 — 빼면 아래 기본 규칙이 다른 칸 상품으로 채워 겹친다
    const timedFill = rec.forMe.basis === "timed" || rec.forMe.basis === "fill";
    const renewIds = new Set((rec.renewSoon || []).map((r) => r.id)); // 곧 끝나는 내 기간제 — 연장 후보라 가져도 들어온다
    const out = rec.forMe.ids
      .map((id) => byId.get(id))
      .filter((it) => it && !hotIds.has(it._id) && (timedFill || renewIds.has(it._id) || !ownedItemIds.has(it._id)))
      .map(withPick);
    for (const it of picks) if (out.length < 2 && !out.some((o) => o._id === it._id)) out.push(it);
    return { picks: out.slice(0, 2), title: rec.forMe.title || title, sub: rec.forMe.sub ?? sub, basis: rec.forMe.basis || "" };
  }, [active, byId, rec, hot, ownedItemIds, isLoggedIn, myXp, myPoint, shopPct, tier]);

  // 📌 신상품(2026-10-11 운영자 "지금 잘나가는 · ~에게 맞는 그 아래에 신상품 해서 주르륵") — 등록이 늦은 차례로 10개, 가로로 밀어 본다
  const fresh = useMemo(() => [...active].sort((a, b) => created(b) - created(a)).slice(0, 10), [active]);

  // 📌 이번 주 칸 오른쪽 큰 상품 그림(2026-10-11 운영자 "감다뒤냐" — 작은 아이콘 상자가 밋밋했다) — 상점 카드와 같은 그림(CardArt stage)
  const artTile = (it: any, cls = "") => (
    <span className={`absolute block overflow-hidden rounded-xl bg-[#f2f2f2] ring-1 ring-white/20 shadow-[0_10px_24px_rgba(0,0,0,0.35)] ${cls}`}>
      <CardArt it={it} imgClass="pz-zoom" stage />
    </span>
  );
  const TILE = "w-[118px] h-[118px] md:w-[148px] md:h-[148px]";

  // 이번 주 — 할인 상품(없으면 최신) 한 장 + 시즌 한 장. 추천은 종료 임박 · 할인율 · 요즘 인기를 섞어 고른다
  const deal = useMemo(() => {
    if (!ready) return null; // 추천을 기다리는 동안은 두 갈래와 같이 비워 둔다 — 기본 규칙 카드가 잠깐 떴다 바뀌지 않게
    if (rec?.deal) {
      const it = byId.get(rec.deal.id);
      // 그새 할인이 끝났으면 기본 규칙으로
      if (it && (rec.deal.kind === "new" || discountActive(it))) return { it, kind: rec.deal.kind };
    }
    // 📌 추천이 '이번 주'를 비웠으면(남은 상품이 없음) 그대로 비운다 — 위 칸 상품을 한 번 더 걸지 않게(시즌 카드가 넓게 그려진다)
    if (rec && !rec.deal) return null;
    // 기본 규칙도 위 두 칸에 나온 상품은 건너뛴다
    const shown = new Set([...hot.map((h) => h._id), ...forMe.picks.map((p) => p._id)]);
    const left = active.filter((it) => !shown.has(it._id));
    // 할인이 살아 있는 것만(종료 시각이 지난 할인은 빼고)
    const sale = left.filter((it) => discountActive(it))
      .sort((a, b) => (b.discountPct || 0) - (a.discountPct || 0) || (a.sortOrder || 0) - (b.sortOrder || 0))[0];
    if (sale) return { it: sale, kind: "sale" as const };
    const fresh = [...left].sort((a, b) => created(b) - created(a))[0];
    return fresh ? { it: fresh, kind: "new" as const } : null;
  }, [active, byId, rec, ready, hot, forMe]);

  // 📌 이번 주 둘째 칸(2026-10-11 운영자 "좀 내용좀 바뀌게 해봐 하나는 맨날 시즌 패스 내용이고") — 날마다 돌린다:
  //    시즌 패스 · 켜진 이벤트 테마(상품이 있을 때 — 그 탭으로) · 곧 판매가 끝나는 상품(14일 안 — 그 상품으로). 고르기는 날짜 번호(KST)로 — 같은 날엔 같은 칸
  const [themes, setThemes] = useState<{ key: string; name: string }[]>([]);
  useEffect(() => {
    let alive = true;
    fetch("/api/shop/themes", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (alive && j?.success && Array.isArray(j.data)) setThemes(j.data.filter((t: any) => t && t.on !== false && t.key)); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  const [today] = useState(dayNo);
  const [nowMs] = useState(() => Date.now());
  type Side = { kind: "season" } | { kind: "theme"; key: string; name: string; count: number; until: string; icon: string; picks: any[] } | { kind: "ending"; it: any; until: string };
  const side: Side = useMemo(() => {
    const cands: Side[] = [{ kind: "season" }];
    for (const t of themes) {
      const list = active.filter((it) => it.theme === t.key);
      if (!list.length) continue;
      const ends = list.map((it) => saleUntilMs(it)).filter((v): v is number => v != null).sort((a, b) => a - b);
      const until = ends.length ? saleUntilLabel({ saleUntil: new Date(ends[0]).toISOString() }) : "";
      cands.push({ kind: "theme", key: t.key, name: t.name, count: list.length, until, icon: iconOfProduct(list[0]), picks: list.slice(0, 3) });
    }
    const shown = new Set([...hot.map((h) => h._id), ...forMe.picks.map((p) => p._id), ...(deal ? [deal.it._id] : [])]);
    const ending = active
      .filter((it) => !shown.has(it._id) && !it.theme)
      .map((it) => ({ it, at: saleUntilMs(it) }))
      .filter((x) => x.at != null && x.at > nowMs && x.at - nowMs < 14 * 86400e3)
      .sort((a, b) => (a.at as number) - (b.at as number))[0];
    if (ending) cands.push({ kind: "ending", it: ending.it, until: saleUntilLabel(ending.it) });
    return cands[today % cands.length];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themes, active, hot, forMe, today, nowMs]);


  return (
    <>
      {/* ── 배너 (관리자 등록 · 노출 위치 '홈') — 등록된 배너가 없으면 이 자리는 아예 없다.
             모양 · 넘김은 시즌 탭과 한 벌(BannerSlider) ── */}
      <BannerSlider banners={banners} bannerIdx={bannerIdx} setBannerIdx={setBannerIdx} bannerRatio={bannerRatio} fitRatio={fitRatio} isAdmin={isAdmin} loaded={bannersLoaded} />

      {feature}

      {/* ── 두 갈래 큐레이션 ── */}
      <section ref={curRef} className="max-w-7xl mx-auto px-5 md:px-8 pt-12 md:pt-14" style={lockH ? { minHeight: lockH } : undefined}>
        {failed ? (
          <div role="alert" className="py-16 flex flex-col items-center text-center break-keep">
            <p className="text-[15px] font-black text-[#131313]">불러오지 못했습니다</p>
            <button type="button" onClick={onRetry}
              className="mt-5 h-10 px-5 inline-flex items-center rounded-full border border-[#e0e0e0] bg-white hover:border-[#131313] text-[13px] font-bold text-[#131313] transition-colors">
              다시 시도
            </button>
          </div>
        ) : !ready ? (
          // 📌 로딩 뼈대 — 다 불러온 두 갈래와 같은 틀 · 같은 크기(./skeletons/Home.tsx)
          <HomeCurationSk />
        ) : active.length === 0 ? (
          <div className="py-16 text-center text-sm text-[#8a8a8a]">등록된 상품이 없습니다.</div>
        ) : (
          // 📌 넓은 화면(xl)은 가운데 여백을 넓혀 카드 폭을 상점 목록(약 225px)과 비슷하게 — 반반에 두 장씩이면 270px 넘게 커졌다
          <div className="ux-in grid md:grid-cols-2 gap-10 md:gap-0" onAnimationEnd={endIn}>
            <div className="md:pr-10 xl:pr-28">
              <div className={secHead}>
                <h2 className={secTitle}>{hotTitle}</h2>
                <button onClick={() => goProducts("all")} className={secLink}>전체 ›</button>
              </div>
              {/* 📌 2026-11-15 운영자 점검 5번 — 링크는 섹션마다 머리 「전체 ›」 하나(아래 「다른 상품 보기 →」 · 「추천 더 보기 →」는 같은 곳으로 가는 겹친 링크라 뺐다) */}
              <div className="grid grid-cols-2 gap-3 md:gap-5">{hot.map((it) => renderCard(it))}</div>
            </div>
            <div className="md:border-l md:border-[#ededed] md:pl-10 xl:pl-28">
              <div className={secHead}>
                <h2 className={secTitle}>{forMe.title}</h2>
                {/* 📌 부제 = 서버가 실제로 쓴 근거(내 아이템 · 등급 · 활동 · 잔액 기준 등) — 화면에 고정 문구를 두지 않는다 */}
                <span className="text-[12px] font-bold text-[#8a8a8a] shrink-0">{forMe.sub}</span>
              </div>
              {forMe.picks.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#a3a3a3]">준비 중</p>
              ) : (
                <div className="grid grid-cols-2 gap-3 md:gap-5">{forMe.picks.map((it) => renderCard(it))}</div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ── 신상품 — 가로로 밀어 본다(폰 두 장 반 · PC 다섯 장) ── */}
      {/* 📌 기다리는 동안은 같은 자리에 뼈대 — 다 불러온 뒤 이 줄이 끼어들어 「이번 주」가 밀려 내려가지 않게 */}
      {!ready && !failed && <HomeFreshSk />}
      {ready && !failed && fresh.length > 0 && (
        <section className="ux-in max-w-7xl mx-auto px-5 md:px-8 pt-12 md:pt-14" onAnimationEnd={endIn}>
          <div className={secHead}>
            <h2 className={secTitle}>신상품</h2>
            <button onClick={() => goProducts("all")} className={secLink}>전체 ›</button>
          </div>
          <div className="-mx-5 px-5 md:mx-0 md:px-0 flex overflow-x-auto no-bar snap-x snap-mandatory scroll-px-5 md:scroll-px-0 pb-1">
            {fresh.map((it, i) => (
              <div key={it._id} className={`shrink-0 w-[42%] sm:w-[30%] md:w-[calc((100%-80px)/5)] snap-start ${i ? "ml-3 md:ml-5" : ""}`}>{renderCard(it)}</div>
            ))}
          </div>
        </section>
      )}

      {/* ── 이번 주 — 기간이 있는 것만 두 장 ──
             📌 2026-11-14 운영자 "로딩화면에도 스켈레톤이 아니라 이렇게 나오는데" — 추천을 기다리는 동안 위 칸은 다 뼈대인데
                이 칸만 제목 · 날짜 · 시즌 카드가 진짜로 먼저 그려졌다. 기다리는 동안은 칸째 뼈대(./skeletons/Home HomeWeekSk — 같은 틀 · 같은 높이) */}
      {/* 목록을 못 받았으면(failed) 이 칸도 비운다 — 위 「불러오지 못했습니다」 하나만 */}
      {failed ? null : !ready ? <HomeWeekSk /> : (
      <section className="ux-in max-w-7xl mx-auto px-5 md:px-8 pt-12 md:pt-14 pb-14" onAnimationEnd={endIn}>
        <div className={secHead}>
          <h2 className={secTitle}>이번 주</h2>
          <span className="text-[12px] font-bold text-[#8a8a8a] tabular-nums shrink-0">{weekRange()}</span>
        </div>
        <div className="grid md:grid-cols-2 gap-4 md:gap-5">
          {deal && (
            <Link href={`/arctic/item/${deal.it._id}`}
              className="group relative overflow-hidden rounded-md h-[180px] md:h-[200px] p-6 md:p-7 pr-[150px] md:pr-[190px] text-white block bg-[#131313] hover:bg-[#262626] transition-colors">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black opacity-85"><span className="w-1.5 h-1.5 rounded-full bg-current"></span>{deal.kind === "sale" ? "할인" : "새로 들어온"}</span>
              <h3 className="mt-3 text-[20px] md:text-[26px] font-black tracking-tight leading-tight break-keep line-clamp-2">
                {/* 할인율은 상품 카드(ProductCard)와 같은 값 · 같은 꼴 「30%」(discountPctOf) */}
                {deal.kind === "sale" ? <>{itemShortName(deal.it)} <span className="text-[#ff5c77]">{discountPctOf(deal.it)}%</span></> : itemShortName(deal.it)}
              </h3>
              <p className="mt-1.5 text-[12px] md:text-[13px] opacity-85 tabular-nums line-clamp-2">
                {deal.kind === "sale"
                  // 카드와 같은 값(cardPick — 기본 무제한) — 한 상품이 곳마다 다른 값으로 보이지 않게
                  //    빙옥 전용 상품은 단위만 빙옥 (priceText — 올림)
                  //    폰은 오른쪽 큰 그림 때문에 글 칸이 좁다 — 구성 수 · 수량 줄은 PC 만(가격 줄이 두 줄로 내려와 아래 줄과 겹쳤다)
                  ? <>{`${shownPrice(deal.it, cardPick(deal.it)?.list ?? 0).toLocaleString()} → ${priceText(deal.it, cardPick(deal.it)?.price ?? 0)}${isTimed(deal.it) ? ` / ${durationLabel(cardPick(deal.it)?.days ?? 0)}` : ""}`}
                    {/* 📌 2026-11-14 「 · 」로 잇지 않고 여백으로 나눈다 */}
                    <span className="hidden md:inline ml-2.5">{isBundle(deal.it) ? `아이템 ${bundleCountOf(deal.it)}개` : isUnitSale(deal.it) ? `1회 최대 ${maxPerOrderOf(deal.it)}개` : "1인 1개"}</span></>
                  : priceText(deal.it, cardPick(deal.it)?.price ?? 0)}
              </p>
              <span className="hidden md:block absolute left-6 md:left-7 bottom-6 text-[11px] font-bold opacity-80 tabular-nums">
                {/* 남은 수량 0 은 상품 카드와 같은 말 「품절」 */}
                {deal.it.stock === -1 || deal.it.stock == null ? "수량 무제한" : Number(deal.it.stock) === 0 ? "품절" : `남은 수량 ${deal.it.stock}`}
              </span>
              {artTile(deal.it, `right-5 md:right-7 top-1/2 -translate-y-1/2 rotate-[3deg] ${TILE}`)}
            </Link>
          )}
          {side.kind === "theme" ? (
            <Link href={`/arctic?type=${side.key}`}
              className={`group relative overflow-hidden rounded-md h-[180px] md:h-[200px] p-6 md:p-7 pr-[170px] md:pr-[220px] text-white block bg-[#4a2370] hover:bg-[#55297f] transition-colors ${deal ? "" : "md:col-span-2"}`}>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black opacity-85"><span className="w-1.5 h-1.5 rounded-full bg-current"></span>이벤트</span>
              <h3 className="mt-3 text-[22px] md:text-[26px] font-black tracking-tight leading-tight break-keep">{side.name}</h3>
              <p className="mt-1.5 text-[13px] opacity-85 tabular-nums">상품 {side.count}개</p>
              <span className="absolute left-6 md:left-7 bottom-6 text-[11px] font-bold opacity-80 tabular-nums">{side.until ? `~ ${side.until}` : ""}</span>
              {/* 부채꼴 — 뒤 둘은 양옆으로 기울이고 앞 하나가 가운데. 상품이 하나 · 둘이면 있는 만큼 */}
              {side.picks[1] && artTile(side.picks[1], `right-[88px] md:right-[118px] top-1/2 -translate-y-1/2 -rotate-[9deg] scale-[0.86] ${TILE}`)}
              {side.picks[2] && artTile(side.picks[2], `-right-3 md:right-0 top-1/2 -translate-y-1/2 rotate-[9deg] scale-[0.86] ${TILE}`)}
              {side.picks[0] && artTile(side.picks[0], `right-[40px] md:right-[58px] top-1/2 -translate-y-1/2 ${TILE}`)}
            </Link>
          ) : side.kind === "ending" ? (
            <Link href={`/arctic/item/${side.it._id}`}
              className={`group relative overflow-hidden rounded-md h-[180px] md:h-[200px] p-6 md:p-7 pr-[150px] md:pr-[190px] text-white block bg-[#2c4157] hover:bg-[#34506a] transition-colors ${deal ? "" : "md:col-span-2"}`}>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black opacity-85"><span className="w-1.5 h-1.5 rounded-full bg-current"></span>곧 판매 종료</span>
              <h3 className="mt-3 text-[20px] md:text-[26px] font-black tracking-tight leading-tight break-keep line-clamp-2">{itemShortName(side.it)}</h3>
              <p className="mt-1.5 text-[13px] opacity-85 tabular-nums">{priceText(side.it, cardPick(side.it)?.price ?? 0)}</p>
              <span className="absolute left-6 md:left-7 bottom-6 text-[11px] font-bold opacity-80 tabular-nums">~ {side.until}</span>
              {artTile(side.it, `right-5 md:right-7 top-1/2 -translate-y-1/2 rotate-[3deg] ${TILE}`)}
            </Link>
          ) : (
            <Link href="/level?tab=pass"
              className={`relative overflow-hidden rounded-md h-[180px] md:h-[200px] p-6 md:p-7 text-white block bg-[#e91e3f] hover:bg-[#d01634] transition-colors ${deal ? "" : "md:col-span-2"}`}>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black opacity-85"><span className="w-1.5 h-1.5 rounded-full bg-current"></span>시즌 {SEASON.number}</span>
              <h3 className="mt-3 pr-16 text-[22px] md:text-[26px] font-black tracking-tight leading-tight break-keep">{SEASON.name}</h3>
              <p className="mt-1.5 text-[13px] opacity-85">시즌 패스와 티어 보상</p>
              <span className="absolute left-6 md:left-7 bottom-6 text-[11px] font-bold opacity-80 tabular-nums">
                {dday.ended ? "시즌 종료" : `종료까지 D-${Math.max(0, dday.days)}`}
              </span>
              <span className="absolute right-6 md:right-7 bottom-6 w-9 h-9 rounded-full border border-white/50 grid place-items-center font-black">›</span>
              <span className="absolute right-6 md:right-7 top-6 w-12 h-12 rounded-2xl bg-white/15 grid place-items-center">
                <ItemIcon type="role" size={24} color="#ffffff" />
              </span>
            </Link>
          )}
        </div>
      </section>
      )}

      {/* 관리자 진입 */}
      {isAdmin && (
        <div className="max-w-7xl mx-auto px-5 md:px-8 pb-10 flex flex-wrap items-center gap-3">
          <button onClick={openEdit}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#131313] hover:bg-black text-white text-[12px] font-bold rounded-full transition-colors">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.4} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
            상품 추가
          </button>
          <Link href="/admin/shop?tab=products" className="text-[12px] font-bold text-[#5a5a5a] hover:text-[#131313] underline underline-offset-4">전체 상품 관리</Link>
          <Link href="/admin/shop?tab=items" className="text-[12px] font-bold text-[#5a5a5a] hover:text-[#131313] underline underline-offset-4">아이템 등록</Link>
          <Link href="/admin/ledger" className="text-[12px] font-bold text-[#5a5a5a] hover:text-[#131313] underline underline-offset-4">구매 관리</Link>
          <Link href="/admin/shop?tab=banners" className="text-[12px] font-bold text-[#5a5a5a] hover:text-[#131313] underline underline-offset-4">배너 관리</Link>
          {adminTools}
        </div>
      )}
    </>
  );
}
