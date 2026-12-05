"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { siteHref } from "@/lib/siteLink";
import { useShowHidden, bannerShownToUser } from "./hiddenView";

// 📌 ARCTIC 상단 이미지 배너 — 홈 맨 위 · 스토어 시즌 탭 맨 위 · 테마 탭 맨 위가 이 한 벌을 같이 쓴다.
//    배너는 관리자가 노출 위치(홈 · 시즌 탭 · 테마 탭)를 골라 등록한다 (관리자 → 상점 관리 → 배너, app/api/shop/banners).
//    상태(목록 · 지금 장 · 틀 비율)는 useBanners 로 ArcticShopBody 가 위치마다 한 벌씩 들고 있다 —
//    홈 ↔ 상품 화면을 오가도 보던 장 · 비율이 그대로 남게. 여기는 그리기만.

// 📌 "home" · "season" · 테마 키(lib/shopThemes.js — ARCTIC 그 테마 탭 맨 위, "halloween" 등). 테마는 관리자가 만들어 문자열이다
export type BannerPlacement = string;

// 📌 768px 미만(모바일)인가 — 배너는 클라이언트에서 받아 오므로 첫 화면(SSR)과 어긋나 번쩍일 일이 없다.
//    컨테이너 단위 · round() 는 일부 브라우저에서 안 먹었다 — 폭 판정은 matchMedia 로만 한다.
//    (옛 Safari 는 MediaQueryList.addEventListener 가 없어 addListener 로 받는다)
const NARROW_MQ = "(max-width: 767.98px)";
const subNarrow = (cb: () => void) => {
  const mq = window.matchMedia(NARROW_MQ);
  if (mq.addEventListener) { mq.addEventListener("change", cb); return () => mq.removeEventListener("change", cb); }
  mq.addListener(cb);
  return () => mq.removeListener(cb);
};
const useNarrow = () => useSyncExternalStore(subNarrow, () => window.matchMedia(NARROW_MQ).matches, () => false);
// 모바일 배너 틀 비율 범위 (관리자 배너 편집의 모바일 미리보기와 같은 값)
const M_RATIO_MIN = 0.8;
const M_RATIO_MAX = 3;
// 📌 이미지를 불러오기 전 틀 비율 — 관리자 배너 편집의 권장 크기와 같다(PC 2400×600 = 4:1 · 모바일 1080×720 = 3:2).
//    목록을 받는 동안 잡아 두는 자리도 이 비율이라, 받은 뒤 · 이미지가 뜬 뒤에도 높이가 그대로다
const PC_RATIO = 4;
const M_RATIO_DEFAULT = 1.5;
const hasMobileArt = (b: any) => typeof b?.mobileImageUrl === "string" && b.mobileImageUrl.trim() !== "";
// 위치마다 지난번에 받은 배너 수 — 모듈에 둔다(화면을 떠났다 돌아와도 남는다). 클라이언트에서 받은 뒤에만 채워진다
const lastCount: Record<BannerPlacement, number> = {};
// 바탕 · 바깥 여백은 배너와 자리(불러오는 중)가 한 벌 — 둘의 높이가 어긋나지 않게
const BOX = "max-w-7xl mx-auto px-5 md:px-8 pt-5 md:pt-6";
const FRAME = "relative overflow-hidden bg-[#f2f2f2]";
// 📌 2026-11-15 장 넘김 — 옆으로 미끄러지는 시간(자동 · 점 · 화살표 · 끌기 놓은 뒤 모두). 움직임 줄이기 설정이면 바로 바뀐다
const SLIDE_MS = 480;
const reduceMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// ── 배너 상태 한 벌 (위치 하나) ──
//    status 는 next-auth 세션 상태 — 세션이 정해진 뒤에 받는다(관리자는 숨김 배너까지 ?all=1).
//    📌 isAdmin 은 부모가 넘기는 「관리자로 보는 중」(useAdminView().admin) — 「유저 화면으로 보기」면 켜진 배너만 · 「배너 관리」 알약 없음
//    홈은 주소에 위치를 붙이지 않는다(서버 기본 = 홈) — 예전과 같은 요청 그대로.
//    playing 이 false 면 자동 넘김을 멈춘다(시즌 탭이 안 보일 때 뒤에서 넘기며 다시 그리지 않게)
//    📌 위치가 바뀔 수 있다(테마 탭 자리 — 테마 목록을 받은 뒤 정해진다). 받은 목록은 그 위치 것일 때만 쓴다 —
//       다른 위치로 바뀐 순간 옛 위치 배너가 한 번 비치지 않게(그 사이는 '받는 중' — 지난번 0개였던 위치면 자리 없음)
const NO_BANNERS: never[] = [];
//    withDefaults — 받은 목록에 기본 배너를 얹는 함수(할로윈 탭 — 켜진 배너가 없으면 기본 두 장). 모듈 바깥에 둔 한 함수를 넘긴다(매번 새 함수면 다시 계산).
//       📌 자동 넘김 · 점은 얹은 뒤 목록 기준 — 예전엔 받은 목록(0장)만 세서 기본 배너 둘째 장(검은 고양이)이 영영 안 넘어왔다(2026-10-11 "적용한 거 맞아?")
export function useBanners(placement: BannerPlacement, status: string, isAdmin: boolean, playing = true, withDefaults?: (list: any[]) => any[]) {
  // 받은 목록 — 어느 위치 것인지 함께(받기 실패도 그 위치는 받음으로 친다 — 빈 목록)
  const [got, setGot] = useState<{ place: BannerPlacement; list: any[] } | null>(null);
  const mine = got?.place === placement;
  // 📌 관리자도 기본은 켜진 배너만 — 「관리 도구」 「숨김 상품 보기」를 켰을 때만 숨김 배너까지(./hiddenView).
  //    기본 배너(withDefaults)는 거른 뒤에 얹는다 — 손님과 똑같이(숨김으로 등록된 그림이면 손님에겐 기본 배너가 돈다)
  const showHidden = useShowHidden();
  const seeHidden = isAdmin && showHidden;
  const fetched = useMemo(() => {
    const list = mine && got ? got.list : NO_BANNERS;
    return seeHidden || !isAdmin ? list : list.filter(bannerShownToUser);
  }, [mine, got, seeHidden, isAdmin]);
  // 지난번 배너 수는 보이는 것 기준 — 숨김뿐인 자리는 다음에 들어올 때 자리를 잡지 않는다
  useEffect(() => { if (mine) lastCount[placement] = fetched.length; }, [mine, fetched, placement]);
  // 📌 목록을 받기 전에는 배너 자리를 미리 잡아 둔다(BannerSlider) — 받은 뒤 배너가 생기며 아래 내용이 밀리지 않게.
  //    지난번에 받아 보니 0개였던 자리는 처음부터 '받음'으로 쳐 자리를 잡지 않는다(잡았다 없애면 한 번 줄어든다) — 기본 배너가 있으면 그때도 기본 배너를 바로 보인다
  const loaded = mine || lastCount[placement] === 0;
  const banners = useMemo(() => (withDefaults && loaded ? withDefaults(fetched) : fetched), [withDefaults, loaded, fetched]);
  const [idx, setIdx] = useState(0);
  /* 📌 배너 틀 비율 — 이미지가 실제로 가진 비율에 맞춘다.
     틀을 3/1(모바일)·4/1(PC) 로 고정해 두면 object-cover 가 남는 쪽을 잘라내
     같은 배너가 기기마다 다르게 보인다(모바일에서 좌우가 잘렸다).
     여러 장이면 가장 넓은 비율에 맞춰 어느 것도 좌우가 잘리지 않게 한다. */
  const [ratio, setRatio] = useState(PC_RATIO);
  const fitRatio = (img: HTMLImageElement) => {
    const r = img.naturalWidth / img.naturalHeight;
    if (!Number.isFinite(r) || r <= 0) return;
    setRatio((prev) => Math.min(8, Math.max(2.5, Math.max(prev, r))));
  };

  useEffect(() => {
    // status "loading" — 세션을 기다리는 중 · 아직 부를 위치가 아님(테마 탭이 숨어 있으면 부르지 않는다)
    if (status === "loading" || !placement) return;
    let live = true;
    const qs = [isAdmin ? "all=1" : "", placement !== "home" ? `placement=${encodeURIComponent(placement)}` : ""].filter(Boolean).join("&");
    fetch(`/api/shop/banners${qs ? `?${qs}` : ""}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!live) return;
        const list = Array.isArray(d?.data) ? d.data : [];
        setRatio(PC_RATIO);
        setGot({ place: placement, list });
        // 📌 다시 받아 장 수가 줄면(관리자 '유저 화면' 미리보기 → 숨김 배너 빠짐) 보던 장 번호가 목록 밖이라 틀이 회색으로 비었다 — 첫 장으로
        setIdx((i) => (i < list.length ? i : 0));
      })
      // 실패 — 그 위치는 받음으로(자리를 영영 잡고 있지 않게). 같은 위치에서 받아 둔 목록이 있으면 그대로
      .catch(() => { if (live) setGot((g) => (g?.place === placement ? g : { place: placement, list: [] })); });
    return () => { live = false; };
  }, [status, isAdmin, placement]);

  // 📌 배너 자동 넘김 — 한 장에 7초(2026-10-01 "교체 시간이 짧다": 5초 → 8초, 2026-10-03 8초 → 7초).
  //    지금 장이 바뀔 때마다 새로 잰다 — 점을 눌러 넘긴 직후 바로 다음 장으로 튀지 않게
  useEffect(() => {
    if (!playing || banners.length < 2) return;
    const t = setTimeout(() => setIdx((i) => (i + 1) % banners.length), 7000);
    return () => clearTimeout(t);
  }, [playing, banners.length, idx]);

  // 숨김을 끄며 장 수가 줄면 보던 장 번호가 목록 밖일 수 있다 — 첫 장으로(틀이 회색으로 비지 않게)
  return { banners, loaded, idx: idx < banners.length ? idx : 0, setIdx, ratio, fitRatio };
}

type Props = {
  banners: any[];
  bannerIdx: number;
  setBannerIdx: (i: number) => void;
  bannerRatio: number;
  fitRatio: (img: HTMLImageElement) => void;
  isAdmin: boolean;
  loaded: boolean; // useBanners 의 loaded — 목록을 받기 전이면 배너 자리만 잡아 둔다
};

export default function BannerSlider({ banners, bannerIdx, setBannerIdx, bannerRatio, fitRatio, isAdmin, loaded }: Props) {
  // 📌 모바일 배너 — 폰에서는 모바일 이미지가 있는 배너만 돈다(2026-10-01 "모바일에서 모바일 배너 적용이 안 된다":
  //    예전엔 한 장이라도 모바일 이미지가 없으면 전부 PC 이미지로 돌아가, 배너 하나 때문에 다 PC 로 보였다).
  //    모바일 이미지가 하나도 없으면 PC 이미지 그대로(4:1 이미지를 폰 틀에 억지로 넣으면 위아래가 크게 비거나 잘린다).
  //    틀 비율은 PC(fitRatio)와 같은 규칙 — 불러온 모바일 이미지 중 가장 넓은 비율에 맞춰 어느 것도 좌우가 잘리지 않게.
  const narrow = useNarrow();
  const mobileArt = narrow && banners.some(hasMobileArt);
  // 보여 줄 배너인가 — 폰(모바일 이미지 모드)에서는 모바일 이미지가 있는 것만
  const shows = (b: any) => !mobileArt || hasMobileArt(b);
  const shownCount = banners.filter(shows).length;
  // 자동 넘김(useBanners)은 전체 목록 기준이라, 폰에서 안 보이는 배너 차례가 오면 다음 보이는 배너로 바로 넘긴다
  useEffect(() => {
    if (!mobileArt || !banners[bannerIdx] || shows(banners[bannerIdx])) return;
    const next = banners.findIndex((b, i) => i > bannerIdx && shows(b));
    setBannerIdx(next >= 0 ? next : banners.findIndex(shows));
  }, [mobileArt, bannerIdx, banners]); // eslint-disable-line react-hooks/exhaustive-deps
  const [mRatios, setMRatios] = useState<Record<string, number>>({}); // 이미지 주소 → 실제 비율
  const fitMobile = (url: string, img: HTMLImageElement) => {
    const r = img.naturalWidth / img.naturalHeight;
    if (!Number.isFinite(r) || r <= 0) return;
    setMRatios((prev) => (prev[url] === r ? prev : { ...prev, [url]: r }));
  };
  const mRatio = useMemo(() => {
    const rs = banners.map((b) => mRatios[String(b.mobileImageUrl || "").trim()]).filter((r): r is number => !!r);
    // 아직 한 장도 안 불러왔으면 권장 비율(3:2) 자리를 잡아 둔다 — 목록을 받는 동안의 자리와 같은 높이
    return rs.length ? Math.min(M_RATIO_MAX, Math.max(M_RATIO_MIN, Math.max(...rs))) : M_RATIO_DEFAULT;
  }, [banners, mRatios]);

  // 📌 2026-11-15 운영자 "배너 넘기는 거 좀 개선해줘" — 예전엔 장이 겹쳐 흐려지며(0.7초) 바뀌었고, 폰은 손을 뗄 때까지 아무것도 안 움직였다(40px 넘게 밀면 그제야 흐려짐).
  //    이제 장이 옆으로 미끄러져 넘어간다(자동 · 점 · 화살표 · 끌기 모두). 손가락 · 마우스로 끌면 배너가 손을 따라오고 옆 장이 함께 들어온다.
  //    폭의 18% 넘게 또는 빠르게 튕기면 넘기고, 아니면 제자리로. 세로 스크롤은 그대로(touch-action: pan-y — 가로로 먼저 움직였을 때만 끌기).
  //    끈 뒤엔 링크가 열리지 않는다. PC 는 마우스를 올리면 양옆에 ‹ › 단추. 보이는 배너(shows)끼리 돈다
  const order = banners.map((b, i) => (shows(b) ? i : -1)).filter((i) => i >= 0);
  const count = order.length;
  const pos = Math.max(0, order.indexOf(bannerIdx));
  const neighborOf = (d: 1 | -1) => order[(pos + d + count) % count];
  // 다음에 바뀌는 장의 방향 — 화살표 · 끌기는 그 방향, 자동 · 점은 가까운 쪽(아래 효과가 정한다)
  const navDir = useRef<1 | -1 | 0>(0);
  const fromDrag = useRef(false);
  const stepBy = (d: 1 | -1, viaDrag = false) => {
    if (count < 2) return;
    navDir.current = d;
    fromDrag.current = viaDrag;
    setBannerIdx(neighborOf(d));
  };
  const goTo = (i: number) => {
    if (i === bannerIdx) return;
    navDir.current = 0;
    fromDrag.current = false;
    setBannerIdx(i);
  };
  // 움직임 — a: 가운데로 오는 장, b: 비켜 나가는 장(bEnd %). go 가 false 면 출발 자리에 먼저 세워 두고(옮김 없음) 다음 화면에 움직인다
  type Move = { a: number; aStart: number; b: number; bEnd: number; go: boolean; key: number };
  const [move, setMove] = useState<Move | null>(null);
  const [drag, setDrag] = useState<{ dx: number; dir: 1 | -1 } | null>(null);
  const prevIdx = useRef(bannerIdx);
  const moveSeq = useRef(0);
  useLayoutEffect(() => {
    const prev = prevIdx.current;
    prevIdx.current = bannerIdx;
    if (prev === bannerIdx || !order.includes(prev) || !order.includes(bannerIdx)) { setMove(null); return; }
    const from = order.indexOf(prev);
    const to = order.indexOf(bannerIdx);
    const fwd = (to - from + count) % count;
    const dir: 1 | -1 = navDir.current || (fwd <= count / 2 ? 1 : -1);
    navDir.current = 0;
    const key = ++moveSeq.current;
    if (fromDrag.current) {
      // 끈 자리에서 이어서 — 들어오던 옆 장이 가운데로, 보던 장은 반대쪽으로
      fromDrag.current = false;
      setMove({ a: bannerIdx, aStart: dir * 100, b: prev, bEnd: -dir * 100, go: true, key });
    } else {
      setMove({ a: bannerIdx, aStart: dir * 100, b: prev, bEnd: -dir * 100, go: false, key });
      requestAnimationFrame(() => requestAnimationFrame(() => setMove((m) => (m && m.key === key ? { ...m, go: true } : m))));
    }
    const t = setTimeout(() => setMove((m) => (m && m.key === key ? null : m)), SLIDE_MS + 60);
    return () => clearTimeout(t);
  }, [bannerIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  // 끌기 — 포인터 하나(손가락 · 마우스 왼쪽). 6px 안쪽은 아직 탭, 가로로 먼저 움직이면 끌기 · 세로면 놓아 준다(스크롤)
  const frameRef = useRef<HTMLDivElement>(null);
  const ptr = useRef<{ id: number; x: number; y: number; t: number; on: boolean; lastX: number; lastT: number } | null>(null);
  const dragged = useRef(false); // 방금 끌었는가 — 그 뒤 따라오는 click 은 링크를 열지 않는다
  const onPointerDown = (e: React.PointerEvent) => {
    if (count < 2 || (e.pointerType === "mouse" && e.button !== 0)) return;
    ptr.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, on: false, lastX: e.clientX, lastT: e.timeStamp };
    dragged.current = false;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const p = ptr.current;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (!p.on) {
      if (Math.abs(dy) > 6 && Math.abs(dy) >= Math.abs(dx)) { ptr.current = null; return; }
      if (Math.abs(dx) <= 6) return;
      p.on = true;
      dragged.current = true;
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch {}
      setMove(null);
    }
    p.lastX = e.clientX;
    p.lastT = e.timeStamp;
    setDrag({ dx, dir: dx < 0 ? 1 : -1 });
  };
  const endDrag = (e: React.PointerEvent, cancel = false) => {
    const p = ptr.current;
    ptr.current = null;
    if (!p || p.id !== e.pointerId || !p.on) return;
    const dx = e.clientX - p.x;
    const w = frameRef.current?.clientWidth || 1;
    const dt = Math.max(1, e.timeStamp - p.t);
    const fast = Math.abs(dx) > 24 && Math.abs(dx) / dt > 0.45; // 짧게 튕김
    const dir: 1 | -1 = dx < 0 ? 1 : -1;
    setDrag(null);
    if (!cancel && (Math.abs(dx) > w * 0.18 || fast)) { stepBy(dir, true); return; }
    // 제자리로 — 보던 장은 가운데로, 들어오던 옆 장은 제 쪽으로 돌아간다
    const key = ++moveSeq.current;
    setMove({ a: bannerIdx, aStart: 0, b: neighborOf(dir), bEnd: dir * 100, go: true, key });
    setTimeout(() => setMove((m) => (m && m.key === key ? null : m)), SLIDE_MS + 60);
  };
  // 끈 뒤 따라오는 click 은 삼킨다(링크 열림 · 점 눌림 없게)
  const onClickCapture = (e: React.MouseEvent) => {
    if (!dragged.current) return;
    dragged.current = false;
    e.preventDefault();
    e.stopPropagation();
  };
  // 장 하나의 자리 · 움직임(인라인) — 가운데 0, 옆 장은 ±100%. 끄는 중엔 손을 따라(옮김 없음)
  const slideStyle = (i: number): React.CSSProperties => {
    const ease = reduceMotion() ? "none" : `transform ${SLIDE_MS}ms cubic-bezier(.22,.8,.2,1)`;
    if (drag) {
      if (i === bannerIdx) return { transform: `translate3d(${drag.dx}px,0,0)`, transition: "none" };
      if (i === neighborOf(drag.dir)) return { transform: `translate3d(calc(${drag.dir * 100}% + ${drag.dx}px),0,0)`, transition: "none" };
      return { transform: "translate3d(100%,0,0)", visibility: "hidden", transition: "none" };
    }
    if (move) {
      if (i === move.a) return { transform: `translate3d(${move.go ? 0 : move.aStart}%,0,0)`, transition: move.go ? ease : "none" };
      if (i === move.b) return { transform: `translate3d(${move.go ? move.bEnd : 0}%,0,0)`, transition: move.go ? ease : "none" };
      return { transform: "translate3d(100%,0,0)", visibility: "hidden", transition: "none" };
    }
    return i === bannerIdx ? { transform: "translate3d(0,0,0)", transition: ease } : { transform: "translate3d(100%,0,0)", visibility: "hidden", transition: "none" };
  };

  /* 📌 목록을 받는 동안 — 배너와 같은 바탕 · 여백 · 비율(모바일 3:2 · PC 4:1)의 빈 자리.
        폭 판정은 CSS(md) 로 한다 — 첫 화면(SSR)에서도 폰은 폰 비율로 잡히게(useNarrow 는 서버에서 늘 PC). */
  if (!loaded) {
    return (
      <section aria-hidden className={BOX}>
        <div className={`${FRAME} animate-pulse`}>
          <div className="md:hidden" style={{ aspectRatio: String(M_RATIO_DEFAULT) }}></div>
          <div className="hidden md:block" style={{ aspectRatio: String(PC_RATIO) }}></div>
        </div>
      </section>
    );
  }
  /* ── 받아 보니 등록된 배너가 없으면 이 자리는 아예 없다.
        예전엔 시즌 히어로(민트 화면)를 대신 깔았는데 들어올 때마다 튀어나와 없앴다.
        모서리는 각지게, 폭은 본문 폭 안에 (화면 끝까지 채우면 너무 꽉 찬다) ── */
  if (banners.length === 0) return null;
  return (
    <section className={BOX}>
      <div className={`${FRAME} group/banner`}>
        <div ref={frameRef} className={`relative ${shownCount > 1 ? "touch-pan-y select-none" : ""} ${drag ? "cursor-grabbing" : ""}`} style={{ aspectRatio: String(mobileArt ? mRatio : bannerRatio) }}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove}
          onPointerUp={(e) => endDrag(e)} onPointerCancel={(e) => endDrag(e, true)} onClickCapture={onClickCapture}
          onDragStart={(e) => e.preventDefault()}>
          {banners.map((b, i) => {
            if (!shows(b)) return null;
            const mUrl = String(b.mobileImageUrl || "").trim();
            const inner = (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={mobileArt ? mUrl : b.imageUrl} alt={b.title || ""} draggable={false}
                  onLoad={(e) => (mobileArt ? fitMobile(mUrl, e.currentTarget) : fitRatio(e.currentTarget))}
                  className="absolute inset-0 w-full h-full object-cover" />
                {(b.title || b.subtitle) && (
                  <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/20 to-transparent flex flex-col justify-center px-5 sm:px-10 md:px-12">
                    {b.title && <h2 className="text-base sm:text-2xl md:text-3xl font-black tracking-tight text-white mb-0.5 sm:mb-1 break-keep line-clamp-2">{b.title}</h2>}
                    {b.subtitle && <p className="text-[11px] sm:text-sm text-white/85 break-keep line-clamp-1 sm:line-clamp-2">{b.subtitle}</p>}
                  </div>
                )}
              </>
            );
            return (
              <div key={b._id} aria-hidden={i !== bannerIdx || undefined}
                className={`absolute inset-0 will-change-transform ${i === bannerIdx ? "" : "pointer-events-none"}`} style={slideStyle(i)}>
                {/* 우리 사이트 전체 주소로 넣은 링크도 지금 화면 안에서 연다(siteHref) */}
                {b.link ? <Link href={siteHref(b.link)} draggable={false} tabIndex={i === bannerIdx ? undefined : -1} className="block w-full h-full relative">{inner}</Link> : inner}
              </div>
            );
          })}
        </div>
        {/* 📌 2026-11-15 PC 양옆 ‹ › — 마우스를 올렸을 때만(폰은 끌기). 흰 동그라미 · 그림 위에서도 보이게 그림자 */}
        {shownCount > 1 && ([-1, 1] as const).map((d) => (
          <button key={d} type="button" onClick={() => stepBy(d)} aria-label={d < 0 ? "이전 배너" : "다음 배너"}
            className={`hidden md:flex absolute top-1/2 -translate-y-1/2 ${d < 0 ? "left-4" : "right-4"} z-10 w-10 h-10 rounded-full items-center justify-center bg-white/90 text-[#131313] shadow-[0_4px_14px_rgba(0,0,0,0.18)] opacity-0 group-hover/banner:opacity-100 focus-visible:opacity-100 hover:bg-white transition-opacity duration-200`}>
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.6} stroke="currentColor" aria-hidden><path strokeLinecap="round" strokeLinejoin="round" d={d < 0 ? "M15.75 19.5L8.25 12l7.5-7.5" : "M8.25 4.5l7.5 7.5-7.5 7.5"} /></svg>
          </button>
        ))}
        {/* 📌 2026-11-14 점 — 보이는 모양(높이 6px · 사이 6px · 오른쪽 아래 자리)은 그대로, 누르는 칸만 넓혔다(높이 40px · 점 양옆 3px).
               칸이 점보다 커진 만큼 줄 자리를 옮겨 점은 예전 자리에 그대로 선다(아래 -1px · 오른쪽 17px) */}
        {shownCount > 1 && (
          <div className="absolute bottom-[-1px] right-[17px] flex z-10">
            {banners.map((b, i) => !shows(b) ? null : (
              <button key={b._id} type="button" onClick={() => goTo(i)} aria-label={`배너 ${i + 1}`} aria-current={i === bannerIdx || undefined}
                className="group/dot h-10 px-[3px] flex items-center">
                <span aria-hidden className={`block h-1.5 rounded-full transition-all duration-300 ${i === bannerIdx ? "w-6 bg-white" : "w-1.5 bg-white/50 group-hover/dot:bg-white/80"}`}></span>
              </button>
            ))}
          </div>
        )}

        {isAdmin && (
          <Link href="/admin/shop?tab=banners"
            className="absolute top-4 right-4 z-10 px-3 py-1.5 rounded-full text-[11px] font-bold bg-white/95 text-[#131313] border border-[#ededed] hover:bg-white shadow-sm transition-colors">
            배너 관리
          </Link>
        )}
      </div>
    </section>
  );
}
