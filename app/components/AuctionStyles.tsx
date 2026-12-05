"use client";

import React from "react";

/* 📌 경매 전용 디자인 — 블랙 & 화이트 '초대장 티켓'
   · 티켓 : 절취선 + 노치로 잘린 입장권. 중앙이 본권, 좌우는 뒤에 겹쳐 놓인 초대장.
   · 배경 : POINT / AUCTION 두 줄 워드마크
   · 상태 : LIVE는 흰 테두리로 번지고, CLOSED는 탈색 + 도장 */
export const AuctionStyles = () => (
  <style>{`
    .auc-label { font-size: 10px; font-weight: 800; letter-spacing: .22em; text-transform: uppercase; }
    /* 보조 라벨 — 경매방 라인 레이아웃에서 캡션으로 사용 (utility 로 font-size 를 덮으면 .auc-label 이 이겨서 별도 클래스로 둔다) */
    .auc-label-xs { font-size: 8px; font-weight: 900; letter-spacing: .2em; text-transform: uppercase; }
    /* 한글 캡션 — auc-label-xs 의 자간(.2em)·uppercase 는 영문 전용이다.
       한글에 걸면 '최 고  티 어' 처럼 벌어져 읽기 나쁘므로 자간 없는 별도 클래스를 쓴다. */
    .auc-cap { font-size: 9px; font-weight: 900; letter-spacing: 0; }
    .auc-num   { font-variant-numeric: tabular-nums; letter-spacing: -.02em; }
    .auc-mono  { letter-spacing: .2em; font-variant-numeric: tabular-nums; }

    /* ── 배경 워드마크 ── */
    .auc-ghost {
      position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
      display: flex; flex-direction: column; align-items: center;
      pointer-events: none; user-select: none; white-space: nowrap; line-height: .82;
    }
    .auc-ghost span { font-weight: 900; letter-spacing: -.045em; }
    .auc-ghost .g1 { font-size: clamp(3.6rem, 12vw, 9.5rem); color: rgba(255,255,255,.055); -webkit-text-stroke: 1.5px rgba(255,255,255,.17); }
    .auc-ghost .g2 { font-size: clamp(2.4rem, 8vw, 6.4rem); color: transparent; -webkit-text-stroke: 1px rgba(255,255,255,.10); letter-spacing: .06em; }

    /* ── 티켓 무대 ── */
    .auc-stage { --tw: 460px; --th: 210px; --gap: 210px; position: relative; height: 330px; display: flex; align-items: center; justify-content: center; }
    @media (max-width: 860px) { .auc-stage { --tw: 320px; --th: 170px; --gap: 120px; height: 280px; } }
    @media (max-width: 520px) { .auc-stage { --tw: 270px; --th: 156px; --gap: 78px; height: 250px; } }

    .auc-ticket {
      position: absolute; width: var(--tw); height: var(--th);
      --notch: 13px; --split: 70%;
      cursor: pointer;
      /* ⚠️ 루트에 페이지색 배경 — 노치 구멍·찢긴 틈으로 뒤 티켓이 비치는 것을 차단
         (구멍으로는 페이지 배경색만 보이므로 '뚫린' 연출은 유지된다) */
      background: #090909;
      transform: translateX(calc(var(--gap) * var(--off))) scale(.86) rotate(calc(var(--off) * 4deg));
      transition: transform .6s cubic-bezier(.16,1,.3,1);
    }
    /* ⚠️ 흐리게 하는 처리는 '조각'에만 건다.
       루트까지 어둡게 하면 배경(#090909)이 페이지보다 더 검어져 검은 판으로 보이고,
       조각이 어긋난 틈(찢긴 자국)도 그 검은 판에 묻혀 안 보인다. */
    .auc-ticket .auc-half, .auc-ticket .auc-perf { filter: brightness(.5); }
    .auc-ticket:not(.auc-ticket-focus):hover .auc-half,
    .auc-ticket:not(.auc-ticket-focus):hover .auc-perf { filter: brightness(.8); }

    /* 본권 / 스텁 — 절취선을 기준으로 실제 두 조각이다 (그래야 찢어진다) */
    /* ⚠️ 이음새 쪽 테두리는 그리지 않는다 — 안 그러면 점선 절취선이 실선에 묻힌다 */
    .auc-half {
      position: absolute; top: 0; bottom: 0; overflow: hidden;
      background: linear-gradient(150deg, #17171a 0%, #101012 55%, #08080a 100%);
      border: 1px solid rgba(255,255,255,.16);
      box-shadow: 0 22px 60px -26px #000;
      transition: border-color .45s ease, box-shadow .45s ease, filter .45s ease, transform .45s cubic-bezier(.16,1,.3,1);
    }
    /* 절취선 위 노치 — 배경색과 무관하게 진짜로 뚫는다 */
    .auc-half-l {
      left: 0; width: var(--split); border-right: 0;
      -webkit-mask:
        radial-gradient(circle var(--notch) at 100% 0%,   transparent 97%, #000 100%),
        radial-gradient(circle var(--notch) at 100% 100%, transparent 97%, #000 100%);
      -webkit-mask-composite: source-in;
      mask:
        radial-gradient(circle var(--notch) at 100% 0%,   transparent 97%, #000 100%),
        radial-gradient(circle var(--notch) at 100% 100%, transparent 97%, #000 100%);
      mask-composite: intersect;
    }
    .auc-half-r {
      right: 0; width: calc(100% - var(--split)); border-left: 0;
      -webkit-mask:
        radial-gradient(circle var(--notch) at 0% 0%,   transparent 97%, #000 100%),
        radial-gradient(circle var(--notch) at 0% 100%, transparent 97%, #000 100%);
      -webkit-mask-composite: source-in;
      mask:
        radial-gradient(circle var(--notch) at 0% 0%,   transparent 97%, #000 100%),
        radial-gradient(circle var(--notch) at 0% 100%, transparent 97%, #000 100%);
      mask-composite: intersect;
    }

    /* 절취선 */
    .auc-ticket .auc-perf {
      position: absolute; left: var(--split); top: 15px; bottom: 15px; width: 0;
      border-left: 1px dashed rgba(255,255,255,.22);
      transition: opacity .2s ease, filter .45s ease;
    }
    /* 광택 — 두 조각에 각각 두되, 폭·기준점을 '티켓 전체'로 맞춰 절취선을 가로질러 이어지게 한다
       (조각마다 overflow:hidden 이라 밖으로는 새지 않는다) */
    .auc-shine {
      position: absolute; top: -20%; bottom: -20%; pointer-events: none;
      background: linear-gradient(118deg, transparent 42%, rgba(255,255,255,.11) 50%, transparent 58%);
      transform: translateX(-100%);
    }
    /* split 70/30 기준: 두 조각의 광택이 같은 폭·같은 시작점을 갖도록 환산 */
    .auc-half-l .auc-shine { left: 0;          width: 142.857%; }
    .auc-half-r .auc-shine { left: -233.333%;  width: 333.333%; }
    .auc-ticket-focus .auc-shine { animation: aucShine 5.5s ease-in-out infinite; }
    @keyframes aucShine { 0% { transform: translateX(-100%) } 42%,100% { transform: translateX(100%) } }

    .auc-ticket-focus { transform: translateX(0) scale(1) rotate(0deg); z-index: 20; }
    .auc-ticket-focus .auc-half, .auc-ticket-focus .auc-perf { filter: none; }
    .auc-ticket-focus .auc-half { border-color: rgba(255,255,255,.32); box-shadow: 0 26px 70px -24px #000; }
    .auc-ticket-focus:hover .auc-half { border-color: rgba(255,255,255,.6); box-shadow: 0 26px 80px -20px #000; }

    /* LIVE — 테두리가 밝아지며 바깥으로 번진다 */
    .auc-ticket-live .auc-half { border-color: rgba(255,255,255,.8); animation: aucBeat 2.8s ease-in-out infinite; }
    @keyframes aucBeat {
      0%,100% { box-shadow: 0 0 0 0 rgba(255,255,255,.20), 0 26px 70px -24px #000; }
      60%     { box-shadow: 0 0 0 14px rgba(255,255,255,0), 0 26px 70px -24px #000; }
    }

    /* ── 입장 : 절취선을 따라 찢고 두 조각이 흩어진다 ── */
    .auc-ticket-tear { pointer-events: none; }
    .auc-ticket-tear .auc-perf { opacity: 0; }
    .auc-ticket-tear .auc-half { animation: none; }
    .auc-ticket-tear .auc-half-l { animation: aucTearL .72s cubic-bezier(.34,.02,.2,1) forwards; }
    .auc-ticket-tear .auc-half-r { animation: aucTearR .72s cubic-bezier(.34,.02,.2,1) forwards; }
    @keyframes aucTearL {
      0%   { transform: none; opacity: 1; }
      14%  { transform: translate(-5px, 3px) rotate(-1.2deg); }
      100% { transform: translate(-160px, 54px) rotate(-13deg); opacity: 0; }
    }
    @keyframes aucTearR {
      0%   { transform: none; opacity: 1; }
      14%  { transform: translate(5px, -3px) rotate(1.4deg); }
      100% { transform: translate(170px, 74px) rotate(16deg); opacity: 0; }
    }
    /* 찢기는 순간 절취선에서 번쩍 */
    .auc-ticket-tear::after {
      content: ""; position: absolute; left: var(--split); top: 0; bottom: 0; width: 2px;
      background: #fff; transform: translateX(-1px); animation: aucRip .5s ease-out forwards;
    }
    @keyframes aucRip {
      0%   { opacity: 0; box-shadow: 0 0 0 0 rgba(255,255,255,.5); }
      18%  { opacity: 1; box-shadow: 0 0 26px 5px rgba(255,255,255,.55); }
      100% { opacity: 0; box-shadow: 0 0 0 0 rgba(255,255,255,0); }
    }
    /* CLOSED — 이미 찢겨 어긋난 상태로 놓인다 (다시 찢을 게 없으니 바로 입장) */
    .auc-ticket-closed .auc-half, .auc-ticket-closed .auc-perf { filter: grayscale(1) brightness(.62); }
    .auc-ticket-closed:not(.auc-ticket-focus):hover .auc-half,
    .auc-ticket-closed:not(.auc-ticket-focus):hover .auc-perf { filter: grayscale(1) brightness(.85); }
    .auc-ticket-closed.auc-ticket-focus .auc-half { filter: grayscale(1) brightness(.9); }
    /* 찢긴 조각이 페이지 바닥에서 떠 보이도록 테두리를 조금 살려둔다 */
    .auc-ticket-closed .auc-half { animation: none; border-color: rgba(255,255,255,.2); }
    .auc-ticket-closed .auc-half-l { transform: translate(-7px, 4px) rotate(-1.4deg); }
    .auc-ticket-closed .auc-half-r { transform: translate(10px, 7px) rotate(2.4deg); }
    .auc-ticket-closed:hover .auc-half-l { transform: translate(-11px, 6px) rotate(-2deg); }
    .auc-ticket-closed:hover .auc-half-r { transform: translate(15px, 10px) rotate(3.4deg); }
    .auc-ticket-closed .auc-perf { opacity: 0; }

    /* 종료 도장 */
    .auc-seal {
      position: absolute; right: 14%; top: 50%; transform: translateY(-50%) rotate(-14deg);
      border: 2px solid rgba(255,255,255,.35); color: rgba(255,255,255,.45);
      padding: 4px 10px; font-size: 11px; font-weight: 900; letter-spacing: .2em;
    }

    /* ── 이전 경매 행 ── */
    .auc-past { transition: background-color .25s ease, padding-left .3s cubic-bezier(.16,1,.3,1); }
    .auc-past:hover { background-color: rgba(255,255,255,.03); padding-left: 14px; }

    /* ── 진입 ── */
    .auc-in { opacity: 0; animation: aucIn .6s cubic-bezier(.16,1,.3,1) forwards; }
    @keyframes aucIn { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: none } }

    /* 경매방 공용 */
    .auc-head { border-bottom: 1px solid rgba(255,255,255,.09); box-shadow: 0 2px 0 -1px rgba(233,30,63,.35); }
    .auc-stamp { display:inline-flex; align-items:center; gap:6px; padding:3px 8px; border:1px solid currentColor; font-size:10px; font-weight:800; letter-spacing:.18em; text-transform:uppercase; }

    /* ── 무대 배경 ── */
    /* 📌 여기부터는 '경매 방' 전용 규칙이다 — 흰 톤.
       메인 목록의 티켓(.auc-ticket / .auc-ghost / .auc-past / .auc-seal)은 검은 톤 그대로 둔다. */
    /* 일반 매물 — 흰 판에 얇은 테 */
    .auc-stage-panel { background: #ffffff; }

    /* 올 포지션(황금카드) 매물 — 흰 판이 옅은 금빛으로 물든다 */
    .auc-stage-golden {
      background:
        radial-gradient(ellipse 120% 80% at 50% -10%, rgba(180,83,9,.13) 0%, rgba(245,158,11,.05) 45%, transparent 72%),
        linear-gradient(150deg, #fffaef 0%, #fff7e4 48%, #fffdf8 100%);
      border-color: rgba(180,83,9,.42) !important;
      box-shadow: inset 0 0 90px rgba(245,158,11,.06), 0 0 40px -18px rgba(180,83,9,.2);
    }
    /* 배경 위를 천천히 훑는 금빛 광택 */
    .auc-stage-golden::before {
      content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 0;
      background: linear-gradient(112deg, transparent 34%, rgba(180,83,9,.05) 47%, rgba(146,64,14,.08) 50%, rgba(180,83,9,.05) 53%, transparent 66%);
      background-size: 260% 100%;
      animation: aucGoldSweep 5.2s ease-in-out infinite;
    }
    @keyframes aucGoldSweep {
      0%   { background-position: 130% 0; }
      55%  { background-position: -30% 0; }
      100% { background-position: -30% 0; }
    }
    /* 상단 포인트 라인도 금빛으로 흐른다 */
    .auc-stage-goldline {
      background: linear-gradient(90deg, #b45309, #fde047, #fef9c3, #f59e0b, #b45309);
      background-size: 300% 100%;
      animation: aucGoldLine 3.2s linear infinite;
    }
    @keyframes aucGoldLine { 0% { background-position: 0% 0 } 100% { background-position: 300% 0 } }

    /* 올 포지션 매물 이름 — 금빛으로 흐르는 글자 (기본 lux-shimmer 는 레드 계열이라 별도) */
    /* 흰 판 위에서 읽혀야 하므로 밝은 금색이 아니라 진한 금색으로 흐른다 */
    .auc-gold-text {
      background: linear-gradient(110deg, #92400e 18%, #d97706 38%, #b45309 50%, #d97706 62%, #92400e 82%);
      background-size: 220% auto;
      -webkit-background-clip: text; background-clip: text;
      -webkit-text-fill-color: transparent; color: transparent;
      animation: aucGoldText 5s linear infinite;
    }
    @keyframes aucGoldText { 0% { background-position: 0% center } 100% { background-position: 220% center } }

    /* ══ 골든 티켓 ══
       메인 화면 초대장 티켓(.auc-ticket)과 같은 해부 구조 — 본권 + 스텁, 절취선, 노치 — 를
       금장으로 다시 칠한 것. 올 포지션 매물 등장 연출에 쓴다. */
    .auc-gticket {
      position: relative; --notch: 13px; --split: 70%;
      width: 460px; height: 210px;
      background: #090909; /* 노치 구멍으로 뒤가 비치지 않도록 */
    }
    @media (max-width: 860px) { .auc-gticket { width: 340px; height: 172px; --notch: 11px; } }
    @media (max-width: 520px) { .auc-gticket { width: 282px; height: 152px; --notch: 10px; } }

    .auc-gticket .auc-half {
      background: linear-gradient(150deg, #4d3808 0%, #2b1f05 52%, #150e02 100%);
      border-color: rgba(251,191,36,.7);
      box-shadow: 0 26px 70px -22px #000, 0 0 46px -8px rgba(251,191,36,.45);
    }
    /* 금박 테두리 이중선 */
    .auc-gticket .auc-half::after {
      content: ""; position: absolute; inset: 6px; pointer-events: none;
      border: 1px solid rgba(251,191,36,.28);
    }
    /* 절취선 — .auc-ticket 스코프를 쓰지 않으므로 별도로 둔다 */
    .auc-gticket .auc-perf {
      position: absolute; left: var(--split); top: 15px; bottom: 15px; width: 0;
      border-left: 1px dashed rgba(251,191,36,.55);
    }
    /* 광택 — 본권/스텁을 가로질러 이어지도록 폭을 환산 (메인 티켓과 동일 규칙) */
    .auc-gticket .auc-shine {
      background: linear-gradient(118deg, transparent 40%, rgba(255,244,196,.34) 50%, transparent 60%);
      animation: aucShine 2.6s ease-in-out infinite;
    }

    /* 등장 — 아래에서 떠오르며 자리를 잡고, 임팩트 순간 절취선에서 번쩍 */
    .auc-gt-scene { animation: aucGtIn 4.3s cubic-bezier(.16,1,.3,1) forwards; }
    @keyframes aucGtIn {
      0%   { transform: translate(-50%, -18%) scale(.58) rotate(-7deg); opacity: 0; filter: blur(12px); }
      18%  { opacity: 1; }
      44%  { transform: translate(-50%, -52%) scale(1.04) rotate(1.5deg); opacity: 1; filter: blur(0); }
      50%  { transform: translate(-50%, -50%) scale(1) rotate(0deg); }
      55%  { transform: translate(-50%, -50.5%) scale(1.015) rotate(0deg); }
      60%, 85% { transform: translate(-50%, -50%) scale(1) rotate(0deg); opacity: 1; filter: blur(0); }
      100% { transform: translate(-50%, -52%) scale(1.14) rotate(0deg); opacity: 0; filter: blur(7px); }
    }
    /* 착지 섬광 — 절취선을 따라 흰 빛이 터진다 */
    .auc-gt-flash {
      position: absolute; left: var(--split); top: 0; bottom: 0; width: 2px;
      transform: translateX(-1px); background: #fff; opacity: 0; pointer-events: none; z-index: 6;
      animation: aucGtFlash 4.3s ease-out forwards;
    }
    @keyframes aucGtFlash {
      0%, 44% { opacity: 0; box-shadow: 0 0 0 0 rgba(255,255,255,0); }
      50%     { opacity: 1; box-shadow: 0 0 34px 7px rgba(255,240,190,.7); }
      64%,100%{ opacity: 0; box-shadow: 0 0 0 0 rgba(255,255,255,0); }
    }

    /* ══ 골든 카드 — 홀로그램 포일 ══
       수집가용 트레이딩 카드 질감. 금박 테두리 + 기요셰(지폐 인그레이빙) 음각 위로
       무지개 홀로 시트가 흐르고, 카드가 옆면에서 정면으로 회전하며 착지한다. */
    .auc-gcard-stage { position: absolute; top: 50%; left: 50%; perspective: 1300px; }
    .auc-gcard-outer { animation: aucGcDeal 4.3s cubic-bezier(.18,.86,.28,1) forwards; }
    .auc-gcard-spin  { animation: aucGcFlat 4.3s cubic-bezier(.18,.86,.28,1) forwards; }

    .auc-gcard { position: relative; width: 214px; height: 300px; border-radius: 14px; padding: 3px;
      background: linear-gradient(135deg, #fff7d6, #f59e0b, #fde68a, #b45309, #fde047, #f59e0b);
      background-size: 300% 300%;
      animation: aucGcFoil 3s linear infinite;
      box-shadow: 0 0 62px rgba(250,204,21,.45), 0 30px 60px -20px #000;
    }

    .auc-gcard-face { position: relative; width: 100%; height: 100%; border-radius: 11px; overflow: hidden;
      display: flex; flex-direction: column;
      background: radial-gradient(ellipse at 50% 30%, #3b2b0a 0%, #1b1305 62%, #0d0902 100%); }

    /* 기요셰 음각 — 동심원 + 방사선이 겹쳐 로제트 문양을 만든다 */
    .auc-gcard-guilloche { position: absolute; inset: 0; opacity: .5; mix-blend-mode: screen;
      background:
        repeating-radial-gradient(circle at 50% 40%, transparent 0 4px, rgba(251,191,36,.14) 4px 5px),
        repeating-conic-gradient(from 0deg at 50% 40%, transparent 0 3deg, rgba(251,191,36,.07) 3deg 6deg);
    }
    /* 착지 후 표면을 천천히 지나는 광원 */
    .auc-gcard-light { position: absolute; inset: -30%; pointer-events: none;
      background: radial-gradient(circle at 50% 50%, rgba(255,250,220,.34) 0%, transparent 46%);
      animation: aucGcLight 4.3s ease-in-out forwards; }

    /* 초상 창 — 정체를 감춘 실루엣이 앉는 자리 */
    /* ⚠️ 창/명판을 57%·43% 로 고정하면 좁은 화면에서 명판 글이 카드 밖으로 잘린다.
       명판은 내용만큼만 차지하고 남는 높이를 창이 가져가게 한다. */
    .auc-gcard-window { position: relative; flex: 1 1 auto; min-height: 0; overflow: hidden;
      background: radial-gradient(ellipse at 50% 118%, rgba(251,191,36,.30) 0%, rgba(120,53,15,.12) 42%, transparent 72%), linear-gradient(180deg, #0a0702 0%, #150e03 100%); }
    /* 카드를 가로지르는 거대 워드마크 — 잘려 나갈 만큼 크게 */
    .auc-gcard-word { position: absolute; left: 50%; top: 46%; transform: translate(-50%,-50%);
      font-size: 132px; font-weight: 900; letter-spacing: -.06em; line-height: 1; white-space: nowrap;
      color: transparent; -webkit-text-stroke: 1.5px rgba(251,191,36,.22); user-select: none; }
    /* 실루엣 — 검게 채우고 아래에서 금빛을 받는다 */
    .auc-gcard-figure { position: absolute; left: 50%; bottom: -8%; transform: translateX(-50%);
      width: 74%; color: #05040100; }
    .auc-gcard-figure svg { width: 100%; height: auto; display: block; fill: #07050f;
      filter: drop-shadow(0 -2px 0 rgba(251,191,36,.5)) drop-shadow(0 0 18px rgba(251,191,36,.28)); }
    /* 창 하단 비네트 */
    .auc-gcard-window::after { content: ""; position: absolute; inset: 0; pointer-events: none;
      background: linear-gradient(180deg, rgba(0,0,0,.55) 0%, transparent 32%, transparent 68%, rgba(0,0,0,.6) 100%); }

    /* 명판 — 이름과 능력치 */
    .auc-gcard-plate { position: relative; flex: 0 0 auto; padding: 12px 14px 10px;
      background: linear-gradient(180deg, #1c1405 0%, #0d0902 100%); }
    .auc-gcard-plate::before { content: ""; position: absolute; inset-inline: 10px; top: 0; height: 1px;
      background: linear-gradient(90deg, transparent, rgba(251,191,36,.75), transparent); }
    /* 리플 — 덱에서 튕겨 나온 '일반 카드'들이 화면을 가로질러 스쳐 간다.
       ⚠️ 특징 없는 사각형이면 그래픽 오류로 보인다 → 뒷면 문양·이중 프레임을 넣어 카드로 읽히게 하고,
          흑백으로 칠해 금색 본 카드와 한눈에 구분되게 한다. */
    .auc-gdeal-fly { position: absolute; top: 50%; left: 50%; width: 194px; height: 272px; border-radius: 12px;
      background:
        repeating-linear-gradient(45deg, rgba(255,255,255,.05) 0 6px, transparent 6px 12px),
        linear-gradient(150deg, #1a1b1e 0%, #0e0f11 100%);
      border: 1px solid rgba(255,255,255,.3);
      box-shadow: 0 18px 40px -18px #000;
      opacity: 0; will-change: transform;
      animation: aucGcFly 1.25s cubic-bezier(.28,.6,.42,1) forwards; }
    /* 뒷면 이중 프레임 */
    .auc-gdeal-fly::before { content: ""; position: absolute; inset: 8px; border-radius: 6px;
      border: 1px solid rgba(255,255,255,.16); }
    /* 뒷면 중앙 마름모 문양 — '카드'라는 신호 */
    .auc-gdeal-fly::after { content: ""; position: absolute; left: 50%; top: 50%; width: 28px; height: 28px;
      margin: -14px 0 0 -14px; border: 1px solid rgba(255,255,255,.32); transform: rotate(45deg); }

    /* 착지 스냅 — 테이블에 꽂히는 느낌이라 원이 아니라 납작한 타원 */
    .auc-gcard-snap { position: absolute; top: 50%; left: 50%; width: 340px; height: 122px;
      margin: -61px 0 0 -170px; border-radius: 999px; border: 2px solid rgba(255,244,200,.8);
      opacity: 0; animation: aucGcSnap 4.3s ease-out forwards; }

    @keyframes aucGcFoil { 0% { background-position: 0% 50% } 100% { background-position: 300% 50% } }
    @keyframes aucGcLight {
      0%, 45% { transform: translate(-42%, -32%); opacity: 0; }
      56%     { opacity: 1; }
      86%     { transform: translate(42%, 32%); opacity: .85; }
      100%    { opacity: 0; }
    }
    /* 바깥: 위치·크기·페이드 (3D 평면화를 막기 위해 회전과 분리) */
    @keyframes aucGcDeal {
      0%   { transform: translate(calc(-50% + 640px), calc(-50% + 200px)) scale(.60); opacity: 0; filter: blur(9px); }
      24%  { opacity: 0; }
      31%  { opacity: 1; filter: blur(5px); }
      47%  { transform: translate(-50%, -50%) scale(1.03); opacity: 1; filter: blur(0); }
      52%  { transform: translate(-50%, -50%) scale(.985); }
      58%  { transform: translate(-50%, -50%) scale(1); }
      86%  { transform: translate(-50%, -50%) scale(1); opacity: 1; filter: blur(0); }
      100% { transform: translate(-50%, -54%) scale(1.1); opacity: 0; filter: blur(6px); }
    }
    /* 안쪽: 순수 3D 회전. 착지 뒤 살짝 흔들려 홀로 색이 한 번 더 돈다 */
    @keyframes aucGcFlat {
      0%       { transform: rotate(-535deg); }
      47%      { transform: rotate(0deg); }
      53%      { transform: rotate(2.6deg); }
      62%,100% { transform: rotate(0deg); }
    }
    @keyframes aucGcSnap {
      0%, 45%  { opacity: 0; transform: scale(.3); }
      48%      { opacity: 1; transform: scale(.62); }
      64%,100% { opacity: 0; transform: scale(2.7); }
    }
    @keyframes aucGcFly {
      /* ⚠️ 회전을 크게 주면 지나갈수록 카드가 "눕는" 것처럼 보인다 → 기울기만 살짝 */
      0%   { opacity: 0; transform: translate(calc(-50% + 600px), calc(-50% - 34px)) rotate(9deg) scale(1); }
      12%  { opacity: 1; }
      74%  { opacity: 1; filter: blur(0); }
      100% { opacity: 0; transform: translate(calc(-50% - 640px), calc(-50% + 46px)) rotate(-22deg) scale(.97); filter: blur(3px); }
    }
    @media (prefers-reduced-motion: reduce) {
      .auc-gcard, .auc-gcard-holo { animation: none; }
    }

    /* ── 입찰 순간, 좌측 팀 레일에서 해당 팀이 번쩍인다 ──
       ⚠️ 행 자체의 background 에 애니메이션을 걸면 행이 이미 가진 transition-colors·기본 배경과
          충돌해 잔상이 남는다. 독립된 오버레이 한 겹으로 처리한다. */
    .auc-bidfx { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 4; }
    /* 붉은 섬광 — 행 전체를 덮으면 글자가 묻히므로 왼쪽이 진하고 오른쪽으로 옅어지는 그라디언트 */
    .auc-bidfx::before {
      content: ""; position: absolute; inset: 0; opacity: 0;
      background: linear-gradient(90deg, rgba(233,30,63,.55) 0%, rgba(233,30,63,.16) 45%, transparent 80%);
      animation: aucBidTint 1s ease-out;
    }
    @keyframes aucBidTint {
      0%   { opacity: 1; }
      35%  { opacity: .45; }
      100% { opacity: 0; }
    }
    /* 왼쪽 가장자리에서 가로로 퍼지는 파동 */
    .auc-bidfx::after {
      content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 4px;
      background: linear-gradient(90deg, #e91e3f, rgba(233,30,63,.3));
      transform-origin: left center; animation: aucBidWave .9s ease-out;
    }
    @keyframes aucBidWave {
      0%   { opacity: 1; transform: scaleX(1); }
      55%  { opacity: .45; transform: scaleX(42); }
      100% { opacity: 0; transform: scaleX(75); }
    }
    /* 📌 2026-11-22 입찰이 들어온 팀의 레일 사진이 한 번 튄다.
       같은 팀이 연달아 질러도 다시 튀도록 같은 모양을 이름만 둘로 나눠 번갈아 쓴다 (A/B) */
    @keyframes aucRailHitA { 0% { transform: scale(1); } 35% { transform: scale(1.16); } 100% { transform: scale(1); } }
    @keyframes aucRailHitB { 0% { transform: scale(1); } 35% { transform: scale(1.16); } 100% { transform: scale(1); } }

    /* ══ 상대 로스터 표 (2026-11-22) ══
       줄 = 팀, 칸 = 포지션. 칸마다 상자를 씌우지 않는다 — 줄 사이 얇은 선, 지금 매물 포지션 열만 옅은 띠 한 줄기.
       칸 수는 --mx-n(포지션 수). Tailwind v4 는 임의 grid-template 클래스가 안 먹어 여기서 정한다 */
    .auc-mx-row { display: grid; grid-template-columns: 150px repeat(var(--mx-n, 5), minmax(0, 1fr)) 96px; align-items: stretch; }
    .auc-mx-head { border-bottom: 1px solid #e6e6e7; }
    .auc-mx-col { font-size: 11px; font-weight: 700; color: #b0b0b0; padding: 10px; }
    .auc-mx-col.on { color: #131313; font-weight: 800; background: #f6f6f7; }
    .auc-mx-body { position: relative; border-bottom: 1px solid #f0f0f1; cursor: pointer; transition: background-color .2s ease; outline: none; }
    .auc-mx-body:hover, .auc-mx-body:focus-visible { background: #fafafa; }
    .auc-mx-body.act { background: #fff5f5; }
    .auc-mx-team { position: relative; overflow: hidden; display: flex; align-items: center; gap: 9px; padding: 12px 10px 12px 0; min-width: 0; }
    .auc-mx-tav { width: 30px; height: 30px; border-radius: 9px; object-fit: cover; background: #ebebec; flex: none; }
    .auc-mx-tpt { display: none; }
    .auc-mx-cell { display: flex; align-items: center; padding: 12px 10px; min-width: 0; }
    .auc-mx-cell.hit { background: #f6f6f7; }
    .auc-mx-body:hover .auc-mx-cell.hit { background: #f0f0f1; }
    .auc-mx-av { width: 24px; height: 24px; border-radius: 7px; object-fit: cover; flex: none; background: #ebebec; }
    .auc-mx-nm { font-size: 12px; font-weight: 700; color: #131313; min-width: 0; white-space: normal; word-break: keep-all; overflow-wrap: anywhere; line-height: 1.3; }
    .auc-mx-nm.lead { color: #6b6b6b; }
    .auc-mx-nm.gold { color: #b45309; }
    .auc-mx-tag { font-size: 10px; font-weight: 700; color: #b0b0b0; flex: none; }
    .auc-mx-pt { display: flex; align-items: center; justify-content: flex-end; padding: 12px 4px 12px 10px; }
    .auc-mx-pt span { display: inline-block; font-size: 15px; font-weight: 800; font-variant-numeric: tabular-nums; letter-spacing: -.02em; }
    /* 모바일 — 밀지 않고 한 화면에. 칸에는 사진만, 남은 포인트는 팀 칸 안으로 */
    @media (max-width: 1023px) {
      .auc-mx-row { grid-template-columns: 92px repeat(var(--mx-n, 5), minmax(0, 1fr)); }
      .auc-mx-ptcol, .auc-mx-pt { display: none; }
      .auc-mx-col { text-align: center; padding: 8px 2px; font-size: 10px; }
      .auc-mx-team { flex-direction: column; align-items: flex-start; justify-content: center; gap: 2px; padding: 9px 6px 9px 0; }
      .auc-mx-team > .auc-mx-tav { display: none; }
      .auc-mx-tpt { display: block; font-size: 11px; font-weight: 800; font-variant-numeric: tabular-nums; }
      .auc-mx-cell { justify-content: center; padding: 8px 2px; }
      .auc-mx-nm, .auc-mx-tag { display: none; }
      .auc-mx-av { width: 28px; height: 28px; border-radius: 9px; }
    }

    /* 내 팀 슬롯 보드 — 상대 로스터 표와 같은 칸 나눔(포지션 수만큼, 칸 사이 세로선 없이 간격만) */
    .auc-slots { display: grid; grid-template-columns: repeat(var(--mx-n, 5), minmax(0, 1fr)); column-gap: 18px; }
    /* 📌 2026-11-22 인벤토리 팀 편성판 — 라인업(포지션 자리) · 벤치(보유 선수). 폰은 한 줄씩(왼쪽 포지션 · 가운데 정보 · 오른쪽 값), PC 는 카드 칸(--ln-n 열)
       테 굵기만 정한다 — 테 모양(점선)과 색은 Tailwind 가 맡는다(여기서 border-style 을 주면 층 밖 규칙이라 border-dashed 를 덮는다) */
    .auc-lineup, .auc-bench { display: grid; gap: 10px; grid-template-columns: minmax(0, 1fr); }
    /* 📌 포지션 지정 소켓 — 회색 틀(포지션 이름) 안에 흰 카드. 폰 = 왼쪽 이름 · 오른쪽 카드 한 줄, PC = 위 이름 · 아래 카드(가운데 정렬) */
    .auc-sock { display: flex; align-items: stretch; border-radius: 18px; background: #f4f4f5; padding: 5px; transition: background-color .15s; }
    .auc-sock-head { width: 52px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 800; color: #6b6b6b; letter-spacing: .02em; }
    .auc-sock-in { position: relative; flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 12px; border-width: 1.5px; border-radius: 14px; padding: 11px 14px; min-height: 62px; }
    .auc-sock-main { min-width: 0; flex: 1 1 auto; }
    .auc-sock-chips { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 4px; }
    .auc-sock-av { display: none; }
    .auc-sock-price { flex-shrink: 0; }
    .auc-ln-card { position: relative; display: flex; align-items: center; gap: 12px; border-width: 1.5px; border-radius: 16px; padding: 12px 14px; min-height: 66px; }
    .auc-ln-head { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; flex-shrink: 0; width: 64px; }
    .auc-ln-head.pc-only { display: none; }
    .auc-ln-body { min-width: 0; flex: 1 1 auto; }
    .auc-ln-price { flex-shrink: 0; }
    .auc-ln-empty { flex: 1 1 auto; }
    @media (min-width: 1024px) {
      .auc-lineup, .auc-bench { grid-template-columns: repeat(var(--ln-n, 5), minmax(0, 1fr)); gap: 12px; }
      .auc-ln-card { flex-direction: column; align-items: stretch; gap: 0; min-height: 200px; padding: 12px 14px 14px; }
      .auc-ln-head { width: auto; flex-direction: row; align-items: center; justify-content: space-between; min-height: 20px; }
      .auc-ln-head.pc-only { display: flex; }
      .auc-sock { flex-direction: column; }
      .auc-sock-head { width: auto; height: 32px; font-size: 13px; }
      .auc-sock-in { flex-direction: column; justify-content: center; text-align: center; gap: 0; min-height: 210px; padding: 16px 12px 14px; }
      .auc-sock-main { flex: 0 0 auto; width: 100%; display: flex; flex-direction: column; align-items: center; }
      .auc-sock-chips { justify-content: center; margin-bottom: 10px; }
      .auc-sock-av { display: block; margin-bottom: 10px; }
      .auc-sock-main p.flex { justify-content: center; }
      .auc-sock-price { margin-top: 14px; }
      /* 📌 넓은 화면 — 왼쪽(라인업 + 단추 줄) · 오른쪽(벤치 세로 기둥). 벤치 카드는 높이를 내용만큼 */
      .auc-inv-grid { display: grid; grid-template-columns: minmax(0, 1fr) 320px; grid-template-areas: "main side"; column-gap: 28px; align-content: start; }
      .auc-inv-main { grid-area: main; min-width: 0; }
      .auc-inv-side { grid-area: side; min-width: 0; padding-left: 28px; border-left: 1px solid #f0f0f1; }
      .auc-inv-acts { grid-area: acts; min-width: 0; }
      .auc-inv-side .auc-bench { grid-template-columns: minmax(0, 1fr); gap: 10px; }
      .auc-inv-side .auc-ln-card { min-height: 0; }
      .auc-inv-side .auc-ln-body { margin-top: 8px; }
      .auc-inv-side .auc-ln-empty { margin: 14px 0; }
      .auc-ln-body { margin-top: 12px; flex: 0 0 auto; }
      .auc-ln-price { margin-top: auto; padding-top: 10px; }
      .auc-ln-empty { margin: auto 0; text-align: center; flex: 0 0 auto; }
    }

    /* 금액이 튀어오른다 */
    .auc-bidpop { animation: aucBidPop .55s cubic-bezier(.2,1.4,.4,1); }
    @keyframes aucBidPop {
      0%   { transform: scale(1); }
      28%  { transform: scale(1.28); }
      100% { transform: scale(1); }
    }
    @media (prefers-reduced-motion: reduce) {
      .auc-bidfx::before, .auc-bidfx::after, .auc-bidpop { animation: none; }
      .auc-bidfx { display: none; }
    }

    /* ══ 소소한 동작들 ══
       원칙: 마운트 때 한 번만 재생되는 것과 입력에 반응하는 것만 둔다.
       폴링(0.6~1.5s)마다 다시 재생되면 화면이 떨리므로, 상시 반복 애니메이션은 만들지 않는다. */

    /* 등장 — 목록 항목이 아래에서 살짝 떠오른다 */
    .auc-in { animation: aucIn .4s cubic-bezier(.16,1,.3,1) both; }
    @keyframes aucIn { from { opacity: 0; transform: translateY(7px); } to { opacity: 1; transform: none; } }

    /* 호버 부양 — 마우스가 있는 기기에서만 */
    .auc-lift { transition: transform .22s cubic-bezier(.16,1,.3,1), box-shadow .22s ease, border-color .2s ease; }
    @media (hover: hover) and (pointer: fine) {
      .auc-lift:hover { transform: translateY(-3px); box-shadow: 0 14px 28px -16px rgba(19,19,19,.35); }
    }

    /* 눌림 — 손가락/마우스에 반응이 있다는 신호 */
    .auc-press { transition: transform .13s ease; }
    .auc-press:active { transform: scale(.97); }

    /* 슬롯이 채워지는 순간 */
    .auc-pop { animation: aucPop .5s cubic-bezier(.2,1.5,.4,1); }
    @keyframes aucPop { 0% { transform: scale(.86); } 55% { transform: scale(1.06); } 100% { transform: scale(1); } }

    @media (prefers-reduced-motion: reduce) {
      .auc-in, .auc-pop { animation: none; }
      .auc-lift, .auc-press { transition: none; }
      .auc-lift:hover, .auc-press:active { transform: none; }
    }

    /* ── 인벤토리 팝업: 낮은 화면 대응 ──
          팝업 높이는 내용에 맞추지만(h-auto), 창이 낮으면 90vh 에서 잘려 스크롤이 생긴다.
          그럴 때는 선수 카드와 줄 간격을 줄여 스크롤 없이 담는다. */
    @media (min-width: 1024px) and (max-height: 800px) {
      .auc-inv-detail { height: 150px; }
      .auc-inv-card { width: 105px; }
      .auc-inv-left > * + * { margin-top: 10px; }
    }
    @media (min-width: 1024px) and (max-height: 660px) {
      .auc-inv-detail { height: 122px; }
      .auc-inv-card { width: 85px; }
      .auc-inv-left > * + * { margin-top: 8px; }
    }

    /* ── 주 행동 버튼 광택 ── 버튼 전체를 깜빡이는 animate-pulse 대신,
          표면을 한 줄기 빛이 천천히 지나가게 한다. 시선은 끌되 요란하지 않다. */
    .auc-btn-sheen { position: relative; overflow: hidden; }
    .auc-btn-sheen::after {
      content: ""; position: absolute; top: 0; bottom: 0; width: 45%;
      background: linear-gradient(100deg, transparent 0%, rgba(255,255,255,.32) 50%, transparent 100%);
      transform: skewX(-18deg);
      animation: aucBtnSheen 3.4s cubic-bezier(.4,0,.2,1) infinite;
      pointer-events: none;
    }
    @keyframes aucBtnSheen {
      0%       { left: -60%; }
      34%,100% { left: 130%; }
    }
    @media (prefers-reduced-motion: reduce) { .auc-btn-sheen::after { animation: none; opacity: 0; } }

    /* ── 경매장 공용 팝업 ── 방 안의 모든 모달이 같은 골격을 쓴다 */
    /* 모바일에서도 하단에 꽂지 않고 화면 중앙에 띄운다 */
    .auc-modal-back { position: fixed; inset: 0; z-index: 120; display: flex; align-items: center; justify-content: center; padding: 14px; background: rgba(19,19,19,.52); backdrop-filter: blur(4px); }
    @media (min-width: 640px) { .auc-modal-back { padding: 16px; } }
    .auc-modal {
      position: relative; width: 100%;
      background: #ffffff;
      border: 1px solid #131313;
      box-shadow: 0 30px 90px -28px rgba(19,19,19,.45);
    }
    /* 상단 포인트 라인 — 성격에 따라 색만 갈아끼운다 */
    .auc-modal-line { position: absolute; inset-inline: 0; top: 0; height: 2px; }

    @media (prefers-reduced-motion: reduce) { .auc-gold-text { animation: none; } }

    @media (prefers-reduced-motion: reduce) {
      .auc-stage-golden::before, .auc-stage-goldline { animation: none; }
      .auc-in { animation: none; opacity: 1; }
      .auc-ticket-live .auc-half, .auc-ticket-focus .auc-shine { animation: none; }
      .auc-ticket { transition: none; }
      /* 찢기 연출은 유지하되 짧게 */
      .auc-ticket-tear .auc-half-l, .auc-ticket-tear .auc-half-r { animation-duration: .3s; }
    }

    /* ── 📌 2026-11-28 인벤토리 픽 화면 (운영자 「이대로 만들어」 — .claude/mockups/auction-v2/pick4.html) ──
       왼쪽 보유 · 가운데 지금 놓을 것 · 오른쪽 라인업. 줄 모양 규칙: 테 = 고를 수 있음 · 채움 = 고른 것 · 바탕 = 들어 있는 것.
       ⚠️ 옆에서 밀려 들어오는 움직임은 쓰지 않는다(옅은 바뀜 · 날아가 꽂힘만). 폰 · 태블릿(1023 이하)은 아래 시트 + 세로 순서 */
    /* 📌 2026-11-29 선수 목록 비공개 카드 = 카드 뒷면(시안 A) — 흰 카드 + 안쪽 테 + 자물쇠. 높이는 공개 카드 골격(사진 5:3 + 정보 칸)만큼 */
    .auc-cardback { position: relative; display: flex; flex-direction: column; border-radius: 16px; background: #fff; box-shadow: 0 0 0 1px rgba(19,19,19,.07), 0 10px 22px -16px rgba(19,19,19,.35); overflow: hidden; }
    .auc-cardback::before { content: ""; display: block; aspect-ratio: 5 / 3; }
    .auc-cardback::after { content: ""; display: block; height: 118px; }
    .auc-cardback .fr { position: absolute; inset: 8px; border-radius: 11px; box-shadow: inset 0 0 0 1px #ececec; pointer-events: none; }
    .auc-cardback .em { position: absolute; left: 50%; top: 50%; width: 46px; height: 46px; margin: -23px 0 0 -23px; border-radius: 999px; box-shadow: inset 0 0 0 1.5px #131313; display: flex; align-items: center; justify-content: center; color: #131313; }
    .auc-cardback .em svg { width: 20px; height: 20px; }
    .auc-cardback .st { position: absolute; top: 16px; left: 50%; transform: translateX(-50%); height: 22px; padding: 0 9px; border-radius: 999px; background: #131313; color: #fff; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; white-space: nowrap; }
    /* 📌 2026-11-29 선수 목록 공개 카드(시안 2-가) — 흰 카드 · 사진 꽉 · 사진 위 팀 가격 알약 · 티어 두 칸 + 스카우터 세 칸 */
    .auc-pcard { position: relative; display: flex; flex-direction: column; border-radius: 16px; background: #fff; box-shadow: 0 0 0 1px rgba(19,19,19,.07), 0 10px 22px -16px rgba(19,19,19,.35); overflow: hidden; color: #131313; }
    .auc-pcard.gold { background: #fffaf0; box-shadow: 0 0 0 1.5px #e2b354, 0 10px 22px -16px rgba(120,80,10,.35); }
    .auc-pcard.live { box-shadow: 0 0 0 2px #e91e3f, 0 12px 24px -16px rgba(233,30,63,.45); }
    .auc-pcard .ph { position: relative; aspect-ratio: 5 / 3; overflow: hidden; background: #f3f3f4; display: flex; align-items: center; justify-content: center; }
    .auc-pcard.gold .ph { background: #f8ecd2; }
    .auc-pcard .ph img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .auc-pcard .ph svg { width: 44px; height: 44px; fill: #cfcfd2; }
    .auc-pcard.gold .ph svg { fill: #d9b878; }
    .auc-pcard .ph .sold { position: absolute; left: 10px; bottom: 10px; max-width: calc(100% - 20px); height: 26px; padding: 0 10px; border-radius: 999px; background: #131313; color: #fff; font-size: 11.5px; font-weight: 800; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; overflow: hidden; }
    .auc-pcard .ph .sold b { font-weight: 900; }
    .auc-pcard .ph .gl { position: absolute; left: 10px; top: 10px; height: 22px; padding: 0 9px; border-radius: 999px; background: #b07a1f; color: #fff; font-size: 11px; font-weight: 900; display: inline-flex; align-items: center; }
    .auc-pcard .ph .st { position: absolute; right: 10px; top: 10px; height: 22px; padding: 0 9px; border-radius: 999px; background: #131313; color: #fff; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; }
    .auc-pcard .ph .st.pass { background: #ea580c; }
    .auc-pcard .bd { flex: 1; display: flex; flex-direction: column; min-width: 0; padding: 11px 14px 13px; }
    .auc-pcard .nm { font-size: 15px; font-weight: 900; letter-spacing: -.02em; word-break: keep-all; overflow-wrap: anywhere; line-height: 1.3; }
    .auc-pcard.gold .nm { color: #9a5b0b; }
    .auc-pcard .al { font-size: 11px; font-weight: 700; color: #8a8a8a; margin-top: 2px; word-break: keep-all; overflow-wrap: anywhere; }
    .auc-pcard .tr, .auc-pcard .sc { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 10px; }
    .auc-pcard .sc .wide { grid-column: 1 / -1; }
    .auc-pcard .tr { margin-top: 10px; }
    .auc-pcard .sc { margin-top: 9px; }
    .auc-pcard dl div { min-width: 0; }
    .auc-pcard dt { font-size: 10.5px; font-weight: 700; color: #a3a3a3; white-space: nowrap; }
    .auc-pcard dd { font-size: 13.5px; font-weight: 900; margin-top: 2px; line-height: 1.3; word-break: keep-all; overflow-wrap: anywhere; }
    .auc-pcard dd.sub { color: #8a8a8a; }
    .auc-pcard dd.q { color: #c8c8c8; }
    .auc-pcard .act { margin-top: auto; padding-top: 12px; display: flex; gap: 6px; }
    .auc-pcard .act button { flex: 1; height: 32px; border-radius: 10px; font-size: 12px; font-weight: 900; background: #131313; color: #fff; transition: opacity .15s, transform .1s; }
    .auc-pcard .act button:active { transform: scale(.97); }
    .auc-pcard .act button.ghost { background: #fff; color: #131313; box-shadow: inset 0 0 0 1px #e3e3e3; }
    .auc-pcard .act button.call { background: #e91e3f; }
    @media (hover: hover) and (min-width: 768px) { .auc-pcard .act .call { opacity: 0; } .auc-pcard:hover .act .call, .auc-pcard .act .call:focus-visible { opacity: 1; } }
    /* 📌 2026-11-28 방 머리 줄 — 상태 알약 · 볼륨 알약 · 시점 고르기 알약 */
    .auc-hd-chip { height: 22px; padding: 0 8px; border-radius: 999px; display: inline-flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 800; white-space: nowrap; }
    .auc-hd-chip.live { background: #fff1f3; color: #e91e3f; }
    .auc-hd-chip.ready, .auc-hd-chip.test { background: #fdf3e2; color: #b45309; }
    .auc-hd-chip.done, .auc-hd-chip.ph { background: #fff; color: #131313; box-shadow: inset 0 0 0 1px #e3e3e3; }
    .auc-hd-chip.done { color: #8a8a8a; }
    .auc-hd-chip .dot { width: 6px; height: 6px; border-radius: 99px; background: currentColor; animation: aucHdDot 1.6s ease-in-out infinite; }
    @keyframes aucHdDot { 50% { opacity: .3; } }
    .auc-vol { height: 36px; padding: 0 12px 0 11px; border-radius: 999px; background: #fff; box-shadow: inset 0 0 0 1px #e3e3e3; display: inline-flex; align-items: center; gap: 9px; }
    .auc-vol button { display: flex; }
    .auc-vol input[type=range] { -webkit-appearance: none; appearance: none; width: 76px; height: 4px; border-radius: 99px; background: linear-gradient(to right, #131313 var(--v, 60%), #e6e6e6 var(--v, 60%)); cursor: pointer; outline: none; }
    .auc-vol input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 14px; height: 14px; border-radius: 99px; background: #131313; box-shadow: 0 0 0 3px #fff; transition: transform .12s; }
    .auc-vol input[type=range]:active::-webkit-slider-thumb { transform: scale(1.2); }
    .auc-vol input[type=range]::-moz-range-thumb { width: 14px; height: 14px; border: 0; border-radius: 99px; background: #131313; }
    .auc-role { position: relative; display: inline-flex; align-items: center; flex: none; }
    .auc-role select { -webkit-appearance: none; appearance: none; height: 36px; padding: 0 34px 0 15px; border-radius: 999px; background: #fff; box-shadow: inset 0 0 0 1px #e3e3e3; border: 0; font-size: 12.5px; font-weight: 800; color: #131313; outline: none; cursor: pointer; transition: box-shadow .15s; }
    .auc-role select:hover, .auc-role select:focus-visible { box-shadow: inset 0 0 0 1.5px #131313; }
    .auc-role svg { position: absolute; right: 13px; width: 14px; height: 14px; pointer-events: none; color: #8a8a8a; }
    .auc-hd-tour { display: flex; align-items: center; gap: 3px; max-width: 100%; margin-bottom: 3px; font-size: 11.5px; font-weight: 800; color: #8a8a8a; transition: color .15s; }
    .auc-hd-tour:hover { color: #131313; }
    .auc-hd-tour svg { width: 12px; height: 12px; flex: none; transition: transform .15s; }
    .auc-hd-tour:hover svg { transform: translateX(-2px); }
    .auc-hd-tour span { min-width: 0; word-break: keep-all; overflow-wrap: anywhere; }
    .auc-hd-tour { align-items: flex-start; }
    .auc-hd-tour svg { margin-top: 2px; }
    /* 📌 2026-11-29 「잘리는 게 말이냐」 — 말줄임(…) 금지. 자리가 넉넉한 곳은 줄을 바꾸고(auc-wrap), 높이가 정해진 곳은 글자를 줄여 다 보이게(auc-fit · 페이지의 맞춤 함수) */
    .auc-wrap { min-width: 0; white-space: normal; word-break: keep-all; overflow-wrap: anywhere; }
    .auc-fit { text-overflow: clip !important; }
    @media (max-width: 767px) { .auc-hd-id { flex-basis: calc(100% - 40px); } }
    .auc-mx { container-type: inline-size; }
    .auc-mx-ent { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .auc-mx-tx { min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 5px; }
    @media (min-width: 1024px) { @container (max-width: 900px) { .auc-mx-ent { flex-direction: column; align-items: flex-start; gap: 4px; } } }
    .auc-role-me { flex: none; display: inline-flex; align-items: center; gap: 7px; font-size: 13px; font-weight: 800; color: #131313; }
    .pk-back { position: fixed; inset: 0; z-index: 118; display: flex; align-items: flex-start; justify-content: center; padding: 24px; overflow-y: auto; background: rgba(19,19,19,.6); animation: pkFade .2s ease-out; }
    @keyframes pkFade { from { opacity: 0; } }
    .pk-modal { position: relative; width: 1200px; max-width: 100%; margin: auto; flex: none; background: #fff; color: #131313; border-radius: 26px; box-shadow: 0 30px 70px -30px rgba(0,0,0,.6); display: flex; flex-direction: column; overflow: hidden; animation: pkIn .42s cubic-bezier(.2,1.25,.35,1) both; }
    @keyframes pkIn { from { opacity: 0; transform: translateY(22px) scale(.96); } }
    .pk-num { font-variant-numeric: tabular-nums; letter-spacing: -.02em; }
    .pk-hd { flex: none; display: flex; align-items: center; gap: 14px; padding: 22px 28px 14px; }
    .pk-av { width: 52px; height: 52px; border-radius: 15px; background: #3a2e2e; color: #fff; font-size: 19px; font-weight: 900; display: flex; align-items: center; justify-content: center; flex: none; object-fit: cover; overflow: hidden; }
    .pk-av.hot { box-shadow: 0 0 0 2px #fff, 0 0 0 4px #e91e3f; }
    .pk-who-h { min-width: 0; }
    .pk-nm { font-size: 21px; font-weight: 900; letter-spacing: -.03em; display: flex; align-items: baseline; gap: 7px; min-width: 0; }
    .pk-nm b { font-weight: 900; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pk-nm i { font-style: normal; font-size: 12.5px; font-weight: 700; color: #8a8a8a; flex: none; }
    .pk-nm i.hot { color: #e91e3f; font-weight: 800; }
    .pk-sub { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin-top: 6px; }
    .pk-pos { display: inline-flex; align-items: center; height: 22px; padding: 0 8px; border-radius: 999px; background: #fdeee6; color: #c2410c; font-size: 11.5px; font-weight: 800; }
    .pk-lnk { height: 30px; padding: 0 12px; border-radius: 999px; background: #fff; box-shadow: inset 0 0 0 1px #e3e3e3; font-size: 12.5px; font-weight: 800; color: #131313; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; transition: box-shadow .15s, transform .12s; }
    .pk-lnk:hover:not(:disabled) { box-shadow: inset 0 0 0 1.5px #131313; }
    .pk-lnk:active:not(:disabled) { transform: scale(.96); }
    .pk-lnk em { font-style: normal; color: #8a8a8a; }
    .pk-lnk:disabled { color: #c4c4c4; box-shadow: inset 0 0 0 1px #efefef; cursor: default; }
    .pk-lnk:disabled em { color: #d0d0d0; }
    .pk-pts { margin-left: auto; margin-right: 50px; display: flex; align-items: baseline; gap: 5px; flex: none; }
    .pk-pts b { font-size: 32px; font-weight: 900; letter-spacing: -.045em; }
    .pk-pts b.hot { color: #e91e3f; }
    .pk-pts span { font-size: 13px; font-weight: 800; color: #8a8a8a; }
    .pk-x { position: absolute; top: 22px; right: 22px; width: 40px; height: 40px; border-radius: 999px; display: flex; align-items: center; justify-content: center; color: #131313; transition: background .15s, transform .15s; }
    .pk-x:hover { background: #f4f4f5; transform: rotate(90deg); }
    .pk-x svg { width: 22px; height: 22px; }
    .pk-body { flex: 1; min-height: 490px; display: grid; grid-template-columns: 270px minmax(0, 1fr) 340px; }
    .pk-col { min-height: 0; display: flex; flex-direction: column; padding: 6px 24px 26px; }
    .pk-col.l { padding-left: 28px; }
    .pk-col.r { padding-right: 28px; }
    .pk-ch { position: relative; flex: none; display: flex; align-items: center; gap: 7px; height: 32px; margin-bottom: 12px; }
    .pk-ch b { font-size: 16px; font-weight: 900; letter-spacing: -.02em; }
    .pk-ch .n { font-size: 14px; font-weight: 800; color: #8a8a8a; }
    .pk-ch .n.over, .pk-ch .w { color: #e91e3f; }
    .pk-ch .w { font-size: 12px; font-weight: 800; margin-left: 2px; }
    .pk-colin { flex: 1; min-height: 0; overflow: visible; padding: 8px; margin: -8px; transition: opacity .3s; }
    .pk-colin::-webkit-scrollbar { display: none; }
    .pk-col.lock .pk-colin { opacity: .3; pointer-events: none; }
    .pk-lanes { display: block; }
    /* 라인업 줄 */
    .pk-lane { position: relative; display: flex; align-items: center; gap: 12px; min-height: 62px; padding: 8px 14px 8px 10px; border-radius: 18px; background: #fff; box-shadow: 0 0 0 1px rgba(19,19,19,.07), 0 8px 18px -14px rgba(19,19,19,.35); transition: box-shadow .22s, background .22s, transform .22s cubic-bezier(.2,.9,.25,1); }
    .pk-lane + .pk-lane { margin-top: 8px; }
    .pk-code { flex: none; width: 46px; height: 42px; border-radius: 12px; background: #fff; color: #131313; box-shadow: inset 0 0 0 1px #e8e8e8; font-size: 12px; font-weight: 900; letter-spacing: .03em; display: flex; align-items: center; justify-content: center; transition: background .22s, color .22s, box-shadow .22s; }
    .pk-who { min-width: 0; flex: 1; }
    .pk-who b { display: block; font-size: 15px; font-weight: 900; letter-spacing: -.02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transition: color .2s; }
    .pk-who span { display: block; font-size: 12px; font-weight: 800; margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pk-lane .pr { flex: none; font-size: 14px; font-weight: 900; }
    .pk-lane .pr small { font-size: 10.5px; color: #8a8a8a; font-weight: 700; margin-left: 2px; }
    .pk-lane.gold { background: #fffaf0; box-shadow: 0 0 0 1px #ecd29a, 0 8px 18px -14px rgba(120,80,10,.3); }
    .pk-lane.gold .pk-code { color: #9a5b0b; box-shadow: inset 0 0 0 1px #ecd29a; }
    .pk-lane.gold .pk-who b { color: #9a5b0b; }
    .pk-lane.empty { box-shadow: 0 0 0 1px rgba(19,19,19,.07); }
    .pk-lane.empty .pk-code { color: #c4c4c4; box-shadow: inset 0 0 0 1px #eeeeee; }
    .pk-lane.empty .pk-who b { font-size: 14px; color: #b4b4b4; font-weight: 800; }
    .pk-lane.can { box-shadow: 0 0 0 1.5px #131313; cursor: pointer; animation: pkCanIn .36s cubic-bezier(.2,.9,.25,1) backwards; }
    .pk-lane.can .pk-code { box-shadow: inset 0 0 0 1.5px #131313; color: #131313; }
    .pk-lane.can .pk-who b { color: #131313; }
    @keyframes pkCanIn { from { box-shadow: 0 0 0 1px rgba(19,19,19,.07); } }
    .pk-lane.over { box-shadow: 0 0 0 1.5px #c98a1b; cursor: pointer; }
    @media (hover: hover) {
      .pk-lane.can:hover { background: #f8f8f8; transform: translateX(-3px); }
      .pk-lane.over:hover { transform: translateX(-3px); }
      .pk-lane.swap:hover { box-shadow: 0 0 0 1.5px #131313; }
      .pk-lane:hover .pk-unx { display: flex; }
      .pk-ht:not(.slot):hover { transform: translateY(-2px); }
    }
    .pk-lane.to, .pk-lane.to.gold { background: #e91e3f; box-shadow: 0 14px 26px -14px rgba(233,30,63,.6); transform: none; }
    .pk-lane.to .pk-code { background: #fff; color: #e91e3f; box-shadow: none; }
    .pk-lane.to .pk-who b { color: #fff; }
    .pk-lane.to .pk-who span { color: rgba(255,255,255,.85); }
    .pk-lane.to.og { background: linear-gradient(135deg, #d9a940, #b07a1f); box-shadow: 0 14px 26px -14px rgba(150,100,20,.6); }
    .pk-lane.to.og .pk-code { color: #9a5b0b; }
    .pk-lane.po { background: #fffaf0; box-shadow: 0 0 0 2px #d9a440; }
    .pk-lane.po .pk-code { background: linear-gradient(135deg, #d9a940, #b07a1f); color: #fff; box-shadow: none; }
    .pk-tag { position: absolute; right: 14px; top: 8px; font-size: 10.5px; font-weight: 900; color: #e91e3f; }
    .pk-lane.over .pk-tag, .pk-lane.po .pk-tag { color: #b07a1f; }
    .pk-lane.swap { cursor: pointer; }
    .pk-lane.swapsel { box-shadow: 0 0 0 2.5px #131313; }
    .pk-rows { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1; }
    .pk-rows .r { display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 800; min-width: 0; }
    .pk-rows .r > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pk-rows .r.g > span { color: #9a5b0b; }
    .pk-rows .r.lf { opacity: .4; }
    .pk-rows .r em { font-style: normal; font-size: 11px; font-weight: 800; color: #8a8a8a; }
    .pk-unx { position: absolute; right: -6px; top: -6px; z-index: 2; width: 22px; height: 22px; border-radius: 999px; background: #fff; box-shadow: 0 0 0 1px #e3e3e3; font-size: 12px; font-weight: 900; color: #6b6b6b; display: none; align-items: center; justify-content: center; }
    .pk-unx:hover { background: #e91e3f; color: #fff; box-shadow: none; }
    .pk-lane.flash { animation: pkLand .55s cubic-bezier(.2,1.25,.35,1), pkFlash 1s ease-out; }
    .pk-lane.flashg { animation: pkLand .55s cubic-bezier(.2,1.25,.35,1), pkFlashG 1s ease-out; }
    .pk-lane.dbl { animation: pkDbl .5s ease-out; }
    @keyframes pkLand { 0% { transform: scale(.95); } 45% { transform: scale(1.03); } 100% { transform: none; } }
    @keyframes pkFlash { 0% { background: #ffd6de; } }
    @keyframes pkFlashG { 0% { background: #ffe3a0; } }
    @keyframes pkDbl { 20% { transform: translateX(-4px); } 40% { transform: translateX(4px); } 60% { transform: translateX(-2px); } }
    .pk-stamp { position: absolute; right: 12px; top: 50%; height: 26px; margin-top: -13px; padding: 0 11px; border-radius: 999px; background: #131313; color: #fff; font-size: 12px; font-weight: 900; display: flex; align-items: center; white-space: nowrap; pointer-events: none; animation: pkStIn .38s cubic-bezier(.2,1.25,.35,1) both, pkStOut .28s ease-in 1.15s forwards; }
    .pk-stamp.gold { background: linear-gradient(135deg, #d9a940, #b07a1f); }
    @keyframes pkStIn { from { opacity: 0; transform: scale(1.6); } }
    @keyframes pkStOut { to { opacity: 0; transform: scale(.9); } }
    .pk-lacts { flex: none; padding-top: 14px; display: flex; flex-wrap: wrap; gap: 6px; }
    /* 가운데 — 지금 놓을 것 */
    .pk-spot { min-height: 0; display: flex; flex-direction: column; padding: 6px 14px 26px; }
    .pk-sp { flex: 1; display: flex; flex-direction: column; min-height: 0; }
    .pk-sp.fade { animation: pkSpFade .22s ease-out both; }
    @keyframes pkSpFade { from { opacity: .25; } }
    .pk-sptop { display: flex; align-items: center; gap: 8px; height: 32px; }
    .pk-eb { display: flex; align-items: center; gap: 6px; }
    .pk-gchip, .pk-lchip { height: 22px; padding: 0 9px; border-radius: 999px; color: #fff; font-size: 11.5px; font-weight: 900; display: inline-flex; align-items: center; }
    .pk-gchip { background: linear-gradient(135deg, #d9a940, #b07a1f); }
    .pk-lchip { background: #131313; }
    .pk-name { font-size: 48px; font-weight: 900; letter-spacing: -.045em; line-height: 1.08; margin-top: 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pk-name.gold { color: #9a5b0b; }
    .pk-paid { margin-top: 10px; font-size: 14px; font-weight: 700; color: #8a8a8a; display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px; }
    .pk-paid b { font-size: 19px; color: #131313; font-weight: 900; }
    .pk-paid .rc { margin-left: 12px; font-size: 12.5px; font-weight: 800; color: #c2410c; }
    .pk-paid .rc:hover { text-decoration: underline; }
    .pk-mid { margin: auto 0; padding-top: 24px; }
    .pk-grp { display: flex; flex-direction: column; gap: 22px; }
    .pk-grp dl { display: flex; flex-wrap: wrap; gap: 12px 40px; }
    .pk-grp dt { font-size: 12.5px; font-weight: 700; color: #8a8a8a; }
    .pk-grp dd { font-size: 26px; font-weight: 900; margin-top: 5px; letter-spacing: -.02em; white-space: nowrap; }
    .pk-grp dd.q { color: #c8c8c8; }
    .pk-grp dd.rv { animation: pkRv .55s cubic-bezier(.2,.9,.25,1) both; }
    @keyframes pkRv { from { opacity: 0; filter: blur(7px); transform: translateY(6px); } }
    .pk-scout { align-self: flex-start; white-space: nowrap; margin-top: 16px; height: 42px; padding: 0 15px; border-radius: 13px; background: #fff; box-shadow: inset 0 0 0 1.5px #131313; font-size: 13px; font-weight: 900; color: #131313; display: inline-flex; align-items: center; gap: 7px; transition: background .15s, transform .12s; }
    .pk-scout:hover { background: #f6f6f6; }
    .pk-scout:active { transform: scale(.97); }
    .pk-scout svg { width: 16px; height: 16px; }
    .pk-scout em { font-style: normal; color: #8a8a8a; font-weight: 800; }
    .pk-scoutph { display: block; height: 58px; }
    .pk-mchip { display: none; }
    .pk-mv { margin: auto 0; padding-top: 24px; display: flex; align-items: center; gap: 16px; }
    .pk-mvbox { width: 96px; height: 72px; border-radius: 18px; display: flex; align-items: center; justify-content: center; font-size: 20px; font-weight: 900; letter-spacing: .02em; box-shadow: inset 0 0 0 1.5px #e6e6e6; color: #c4c4c4; transition: background .2s, color .2s, box-shadow .2s; }
    .pk-mvbox.gold { background: #fffaf0; box-shadow: inset 0 0 0 1.5px #e2b354; color: #9a5b0b; }
    .pk-mvbox.on { background: #e91e3f; box-shadow: none; color: #fff; animation: pkLand .45s cubic-bezier(.2,1.25,.35,1); }
    .pk-mv svg { width: 28px; height: 28px; }
    .pk-asg { padding-top: 24px; }
    .pk-cta { width: 100%; height: 58px; border-radius: 16px; background: #e91e3f; color: #fff; font-size: 17px; font-weight: 900; display: flex; align-items: center; justify-content: center; transition: background .18s, color .18s, transform .1s; }
    .pk-cta:hover:not(:disabled) { background: #d01634; }
    .pk-cta:active:not(:disabled) { transform: scale(.985); }
    .pk-cta:disabled { background: #fff; box-shadow: inset 0 0 0 1px #ececec; color: #b4b4b4; cursor: default; }
    .pk-cta.gold:not(:disabled) { background: linear-gradient(135deg, #d9a940, #b07a1f); }
    .pk-cta.done, .pk-cta.done:disabled { background: #131313; color: #fff; box-shadow: none; animation: pkLand .45s cubic-bezier(.2,1.25,.35,1); }
    .pk-cta.done.gold, .pk-cta.done.gold:disabled { background: linear-gradient(135deg, #d9a940, #b07a1f); }
    .pk-cta svg { width: 26px; height: 26px; }
    .pk-cta .lb { animation: pkSw .28s ease-out both; }
    @keyframes pkSw { from { opacity: 0; } }
    .pk-empty { flex: 1; min-height: 200px; display: flex; align-items: center; justify-content: center; font-size: 20px; font-weight: 900; color: #c4c4c4; }
    /* 보유 */
    .pk-ht { position: relative; display: flex; flex-direction: column; justify-content: center; gap: 3px; width: 100%; height: 78px; padding: 0 16px; border-radius: 18px; background: #fff; text-align: left; color: #131313; box-shadow: 0 0 0 1px rgba(19,19,19,.07), 0 8px 18px -14px rgba(19,19,19,.35); cursor: pointer; transition: box-shadow .2s, transform .22s cubic-bezier(.2,1.25,.35,1), opacity .2s; user-select: none; }
    .pk-ht + .pk-ht { margin-top: 8px; }
    .pk-ht b { display: block; font-size: 15px; font-weight: 900; letter-spacing: -.02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-right: 26px; }
    .pk-ht span { display: block; font-size: 12px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pk-ht .mt { display: flex; flex-direction: column; min-width: 0; font-size: 12px; }
    .pk-ht i { font-style: normal; font-size: 13px; font-weight: 900; margin-top: 4px; }
    .pk-ht i small { font-size: 10.5px; color: #8a8a8a; font-weight: 700; margin-left: 2px; }
    .pk-ht .new { position: absolute; right: 13px; top: 13px; width: 8px; height: 8px; border-radius: 9px; background: #e91e3f; animation: pkNew 1.6s ease-out 2; }
    @keyframes pkNew { 0% { box-shadow: 0 0 0 0 rgba(233,30,63,.5); } 100% { box-shadow: 0 0 0 10px rgba(233,30,63,0); } }
    .pk-ht.sel { box-shadow: 0 0 0 2.5px #131313, 0 14px 24px -16px rgba(19,19,19,.5); }
    .pk-ht.gold { background: #fffaf0; box-shadow: 0 0 0 1.5px #e2b354, 0 8px 18px -14px rgba(120,80,10,.35); }
    .pk-ht.gold b { color: #9a5b0b; }
    .pk-ht.gold.sel { box-shadow: 0 0 0 2.5px #b07a1f, 0 14px 24px -16px rgba(120,80,10,.5); }
    .pk-ht.hid { opacity: 0 !important; }
    .pk-ht.slot { cursor: default; box-shadow: inset 0 0 0 1.5px #ececec; align-items: center; color: #c4c4c4; font-size: 13px; font-weight: 800; }
    .pk-ht.grow { animation: pkGrow .5s cubic-bezier(.2,1.25,.35,1) both; }
    @keyframes pkGrow { from { opacity: 0; transform: scale(.85); } }
    .pk-plus { flex: none; margin-top: 8px; width: 100%; height: 54px; border-radius: 18px; background: #fff; box-shadow: inset 0 0 0 1.5px #e3e3e3; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 13.5px; font-weight: 900; color: #131313; transition: box-shadow .15s, transform .12s; }
    .pk-plus:hover:not(:disabled) { box-shadow: inset 0 0 0 1.5px #131313; }
    .pk-plus:active:not(:disabled) { transform: scale(.97); }
    .pk-plus em { font-style: normal; color: #8a8a8a; font-weight: 800; }
    .pk-plus svg { width: 18px; height: 18px; }
    .pk-plus:disabled { color: #c4c4c4; cursor: default; }
    .pk-plus:disabled em { color: #d0d0d0; }
    .pk-held { display: block; }
    .pk-plus.m { display: none; }
    /* 날아가는 카드 · 터지는 점 · 칸 머리 알림 */
    .pk-ghost { position: fixed; z-index: 140; pointer-events: none; border-radius: 18px; background: #fff; color: #131313; box-shadow: 0 0 0 2.5px #131313, 0 26px 44px -18px rgba(19,19,19,.6); display: flex; flex-direction: column; justify-content: center; gap: 3px; padding: 0 16px; overflow: hidden; }
    .pk-ghost b { font-size: 15px; font-weight: 900; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pk-ghost span { font-size: 12px; font-weight: 800; white-space: nowrap; }
    .pk-ghost.gold { background: #fffaf0; box-shadow: 0 0 0 2.5px #b07a1f, 0 26px 44px -18px rgba(120,80,10,.6); }
    .pk-ghost.gold b { color: #9a5b0b; }
    .pk-burst { position: fixed; z-index: 141; pointer-events: none; width: 10px; height: 10px; border-radius: 99px; }
    /* 아이콘 */
    .pk-ic { width: 16px; height: 16px; flex: none; }
    .pk-ch .pk-ic { width: 18px; height: 18px; margin-right: -1px; }
    .pk-ch .w { display: inline-flex; align-items: center; gap: 3px; }
    .pk-ch .w .pk-ic { width: 13px; height: 13px; margin: 0; }
    .pk-grp dt { display: flex; align-items: center; gap: 5px; }
    .pk-grp dt .pk-ic { width: 14px; height: 14px; color: #b4b4b4; }
    .pk-gchip, .pk-lchip { gap: 4px; }
    .pk-gchip .pk-ic, .pk-lchip .pk-ic { width: 12px; height: 12px; }
    .pk-lnk .pk-ic { width: 14px; height: 14px; color: #8a8a8a; }
    .pk-lnk:disabled .pk-ic { color: #d0d0d0; }
    .pk-stamp { gap: 4px; }
    .pk-stamp .pk-ic { width: 13px; height: 13px; }
    .pk-scout.m { display: none; }
    .pk-plush { display: none; }
    .pk-note { position: absolute; right: 0; top: 1px; z-index: 5; height: 30px; padding: 0 13px 0 8px; border-radius: 999px; background: #131313; color: #fff; font-size: 12.5px; font-weight: 800; display: flex; align-items: center; gap: 7px; white-space: nowrap; pointer-events: none; box-shadow: 0 10px 24px -12px rgba(0,0,0,.5); animation: pkNoteIn .34s cubic-bezier(.2,1.25,.35,1) both, pkNoteOut .25s ease-in 1.9s forwards; }
    .pk-note i { width: 16px; height: 16px; border-radius: 99px; background: #e91e3f; font-style: normal; font-size: 10px; display: flex; align-items: center; justify-content: center; }
    .pk-note.gold i { background: #d9a440; }
    @keyframes pkNoteIn { from { opacity: 0; transform: scale(.85); } }
    @keyframes pkNoteOut { to { opacity: 0; transform: scale(.92); } }
    /* 배정 확인(처음 한 번) */
    .pk-cfm { position: fixed; inset: 0; z-index: 130; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(19,19,19,.35); animation: pkFade .2s; }
    .pk-cfm-bx { width: 380px; max-width: 100%; background: #fff; color: #131313; border-radius: 22px; padding: 26px 24px 22px; box-shadow: 0 24px 60px -20px rgba(0,0,0,.5); animation: pkIn .3s cubic-bezier(.2,1.25,.35,1); }
    .pk-cfm-bx h3 { font-size: 19px; font-weight: 900; }
    .pk-cfm-bx p { font-size: 14px; font-weight: 700; color: #5a5a5a; margin-top: 8px; line-height: 1.6; }
    .pk-cfm-bx .bt { display: flex; gap: 8px; margin-top: 20px; }
    .pk-cfm-bx .bt button { flex: 1; height: 50px; border-radius: 14px; font-size: 15px; font-weight: 900; }
    .pk-cfm-bx .bt .c { background: #fff; box-shadow: inset 0 0 0 1px #e3e3e3; color: #131313; }
    .pk-cfm-bx .bt .o { background: #e91e3f; color: #fff; }
    .pk-foot { display: none; }
    .pk-lane.off { opacity: .45; }
    .pk-lane.to .pr, .pk-lane.to .pr small { color: #fff; }
    .pk-lane.to .pk-who span { color: rgba(255,255,255,.85) !important; }
    .pk-swbox { display: flex; flex-direction: column; align-items: center; gap: 8px; min-width: 0; }
    .pk-swbox b { max-width: 130px; min-height: 18px; font-size: 13px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pk-mv.sw { align-items: flex-start; }
    .pk-mv.sw > .pk-ic { width: 26px; height: 26px; margin-top: 23px; }
    .pk-eb .pk-once { margin-left: 2px; }
    .pk-ask h3 { display: flex; align-items: center; gap: 8px; }
    .pk-ask h3 .pk-ic { width: 20px; height: 20px; }
    .pk-ask .nm { margin-top: 12px; font-size: 17px; font-weight: 900; color: #131313; line-height: 1.3; }
    .pk-ask .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
    .pk-ask .chips span { height: 26px; padding: 0 10px; border-radius: 999px; box-shadow: inset 0 0 0 1px #e3e3e3; font-size: 12px; font-weight: 800; color: #131313; display: inline-flex; align-items: center; }
    .pk-ask .big { margin-top: 12px; font-size: 26px; font-weight: 900; color: #131313; line-height: 1.2; }
    .pk-ask .cost { margin-top: 14px; display: flex; align-items: baseline; gap: 4px; font-size: 13px; font-weight: 800; color: #8a8a8a; line-height: 1.2; }
    .pk-ask .cost b { font-size: 24px; font-weight: 900; color: #e91e3f; }
    .pk-ask .cost b.plus { color: #1f9d5c; }
    .pk-ask .cost em { margin-left: auto; font-style: normal; font-size: 12px; font-weight: 700; color: #b4b4b4; }
    /* 작은 창(내 포지션 변경 · 알림함) — 같은 결 */
    .pk-back.pk-top { z-index: 125; }
    .pk-pop { position: relative; width: 420px; max-width: 100%; margin: auto; flex: none; display: flex; flex-direction: column; background: #fff; color: #131313; border-radius: 24px; padding: 20px 22px; box-shadow: 0 30px 70px -30px rgba(0,0,0,.6); animation: pkIn .36s cubic-bezier(.2,1.25,.35,1) both; }
    .pk-pop.wide { width: 600px; padding: 20px 0 0; }
    .pk-pop-hd { position: relative; flex: none; display: flex; align-items: center; gap: 8px; height: 40px; margin-bottom: 14px; padding-right: 48px; }
    .pk-pop.wide .pk-pop-hd { padding-left: 26px; padding-right: 72px; margin-bottom: 6px; }
    .pk-pop-hd h3 { display: flex; align-items: center; gap: 8px; font-size: 20px; font-weight: 900; letter-spacing: -.03em; }
    .pk-pop-hd h3 .pk-ic { width: 21px; height: 21px; }
    .pk-pop .pk-x { top: 0; right: -4px; }
    .pk-pop.wide .pk-x { right: 18px; }
    .pk-once { height: 22px; padding: 0 8px; border-radius: 999px; box-shadow: inset 0 0 0 1px #e3e3e3; font-size: 11.5px; font-weight: 800; color: #8a8a8a; display: inline-flex; align-items: center; }
    .pk-newn { font-size: 18px; font-weight: 900; color: #e91e3f; }
    .pk-clear { margin-left: auto; }
    .pk-pop-list { padding: 6px; margin: -6px; }
    .pk-pop .pk-lane { width: 100%; text-align: left; }
    .pk-pop .pk-lane.now { cursor: default; }
    .pk-pop .pk-lane.now .pk-code { background: #131313; color: #fff; box-shadow: none; }
    .pk-pop .pk-lane.now .pk-who span { color: #131313; }
    .pk-pop .pk-lane.off { opacity: .45; cursor: default; }
    .pk-pop .pk-lane.off .pk-who span { color: #8a8a8a; }
    .pk-pop-ft { flex: none; padding-top: 16px; }
    .pk-nlist { min-height: 160px; }
    .pk-nrow { padding: 12px 26px; border-bottom: 1px solid #f0f0f1; }
    .pk-pager { flex: none; display: flex; align-items: center; justify-content: center; gap: 12px; padding: 10px 0 16px; }
    .pk-pager button { width: 34px; height: 34px; border-radius: 999px; box-shadow: inset 0 0 0 1px #e3e3e3; display: flex; align-items: center; justify-content: center; color: #131313; transition: box-shadow .15s, transform .12s; }
    .pk-pager button:hover:not(:disabled) { box-shadow: inset 0 0 0 1.5px #131313; }
    .pk-pager button:active:not(:disabled) { transform: scale(.92); }
    .pk-pager button:disabled { color: #d0d0d0; box-shadow: inset 0 0 0 1px #efefef; cursor: default; }
    .pk-pager button svg { width: 16px; height: 16px; }
    .pk-pager span { min-width: 54px; text-align: center; font-size: 13px; font-weight: 800; color: #8a8a8a; }
    .pk-pager span b { color: #131313; }
    .pk-chgh { display: none; }
    .pk-nrow:last-child { border-bottom: 0; }
    .pk-nkind { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 800; color: #8a8a8a; }
    .pk-nkind .pk-ic { width: 13px; height: 13px; }
    .pk-nempty { height: 100%; min-height: 160px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; font-size: 15px; font-weight: 800; color: #b4b4b4; }
    .pk-nempty .pk-ic { width: 28px; height: 28px; }
    .pk-standby-ic { width: 46px; height: 46px; border-radius: 15px; display: inline-flex; align-items: center; justify-content: center; color: #131313; box-shadow: inset 0 0 0 1.5px #e6e6e6; }
    .pk-standby-ic .pk-ic { width: 22px; height: 22px; }
    /* 낮은 PC 화면(노트북 · 배율 150%) — 줄이 칸 안에서 잘리지 않게 전체를 줄인다 */
    @media (min-width: 1024px) and (max-height: 820px) {
      .pk-back { padding: 16px; }
      .pk-hd { padding: 16px 24px 10px; }
      .pk-av { width: 44px; height: 44px; border-radius: 13px; font-size: 16px; }
      .pk-pts b { font-size: 28px; }
      .pk-x { top: 14px; right: 16px; }
      .pk-body { min-height: 400px; }
      .pk-col { padding: 4px 22px 16px; }
      .pk-spot { padding: 4px 14px 16px; }
      .pk-ch { height: 28px; margin-bottom: 8px; }
      .pk-lane { min-height: 54px; padding: 6px 14px 6px 8px; border-radius: 16px; }
      .pk-lane + .pk-lane { margin-top: 6px; }
      .pk-code { width: 42px; height: 38px; border-radius: 11px; }
      .pk-ht { height: 68px; border-radius: 16px; }
      .pk-plus { height: 46px; border-radius: 16px; }
      .pk-sptop { height: 28px; }
      .pk-name { font-size: 40px; margin-top: 4px; }
      .pk-paid { margin-top: 6px; }
      .pk-mid { padding-top: 14px; }
      .pk-grp { gap: 14px; }
      .pk-grp dd { font-size: 21px; margin-top: 3px; }
      .pk-scout { margin-top: 12px; height: 38px; }
      .pk-scoutph { height: 50px; }
      .pk-mv { padding-top: 14px; }
      .pk-mvbox { width: 84px; height: 62px; }
      .pk-asg { padding-top: 16px; }
      .pk-cta { height: 52px; }
      .pk-lacts { padding-top: 10px; }
    }
    @keyframes pkSheet { from { transform: translateY(70px); opacity: 0; } }
    @media (max-width: 1023px) {
      .pk-back { align-items: flex-end; padding: 0; }
      .pk-modal { width: 100%; margin: auto 0 0; border-radius: 24px 24px 0 0; animation: pkSheet .4s cubic-bezier(.2,.9,.25,1) both; }
      /* 머리 — 이름 · 포지션 · 아이콘 단추 · 포인트 한 줄 */
      .pk-hd { padding: 14px 16px 10px; gap: 10px; }
      .pk-av { width: 40px; height: 40px; border-radius: 12px; font-size: 15px; }
      .pk-av.hot { box-shadow: 0 0 0 2px #fff, 0 0 0 3.5px #e91e3f; }
      .pk-who-h { flex: 1; min-width: 0; display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; }
      .pk-nm { font-size: 17px; gap: 5px; min-width: 0; }
      .pk-sub { margin-top: 0; gap: 5px; }
      .pk-sub .pk-lnk { height: 28px; padding: 0 10px; font-size: 11.5px; }
      .pk-sub .pk-lnk.ic { width: 28px; padding: 0; justify-content: center; }
      .pk-sub .pk-lnk.ic .t { display: none; }
      .pk-sub .pk-lnk.ic .pk-ic { color: #131313; }
      .pk-sub .pk-lnk.ic:disabled .pk-ic { color: #d0d0d0; }
      .pk-pts { margin-left: 2px; margin-right: 32px; }
      .pk-pts b { font-size: 20px; }
      .pk-pts span { font-size: 10.5px; }
      .pk-x { top: 14px; right: 8px; }
      .pk-body { min-height: 0; display: flex; flex-direction: column; overflow: visible; }
      .pk-col, .pk-spot { padding: 4px 16px 10px; flex: none; }
      .pk-col.l { order: 1; padding-left: 16px; }
      .pk-spot { order: 2; padding-top: 6px; padding-bottom: 4px; }
      .pk-col.r { order: 3; padding-right: 16px; padding-top: 10px; padding-bottom: 12px; }
      .pk-ch { height: 28px; margin-bottom: 8px; }
      .pk-ch b { font-size: 15px; }
      .pk-ch .pk-ic { width: 17px; height: 17px; }
      .pk-colin { overflow: visible; }
      /* 보유 — 세 칸 짧은 카드, 넘치면 다음 줄(옆으로 잘리지 않게) */
      .pk-held { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .pk-ch .pk-plush { display: inline-flex; margin-left: auto; height: 28px; padding: 0 10px; font-size: 11.5px; gap: 4px; }
      .pk-ch .pk-plush .pk-ic { width: 13px; height: 13px; margin: 0; color: #131313; }
      .pk-ch .pk-plush:disabled .pk-ic { color: #d0d0d0; }
      .pk-held .pk-ht { height: 58px; padding: 0 12px; gap: 4px; border-radius: 14px; }
      .pk-held .pk-ht + .pk-ht { margin-top: 0; }
      .pk-held .pk-ht b { font-size: 14px; padding-right: 10px; }
      .pk-held .pk-ht .mt { flex-direction: row; align-items: baseline; justify-content: space-between; gap: 6px; }
      .pk-held .pk-ht .mt span { min-width: 0; flex: 1; font-size: 11px; }
      .pk-held .pk-ht i { margin-top: 0; font-size: 12px; flex: none; }
      .pk-held .pk-ht i small { font-size: 9.5px; }
      .pk-held .pk-ht .new { right: 8px; top: 8px; width: 7px; height: 7px; }
      .pk-held .pk-ht.slot { font-size: 12px; }
      .pk-held .pk-ht.sel, .pk-held .pk-ht:hover { transform: none; }
      .pk-held .pk-plus { margin-top: 0; height: 58px; border-radius: 14px; flex-direction: column; gap: 1px; font-size: 12px; }
      .pk-held .pk-plus svg { width: 15px; height: 15px; }
      .pk-held .pk-plus em { font-size: 10.5px; }
      .pk-plus.m { display: flex; }
      .pk-plus.d { display: none; }
      /* 가운데 — 고른 선수 한 덩어리 */
      .pk-sp { padding: 12px 14px; border-radius: 18px; background: #fff; box-shadow: 0 0 0 1px rgba(19,19,19,.07), 0 10px 22px -16px rgba(19,19,19,.35); }
      .pk-sptop { display: none; }
      .pk-sptop.keep { display: flex; height: 24px; margin-bottom: 4px; }
      .pk-name { font-size: 22px; margin-top: 0; }
      .pk-paid { margin-top: 5px; font-size: 12.5px; align-items: center; min-height: 30px; }
      .pk-paid b { font-size: 15px; }
      .pk-paid .pk-mchip { display: inline-flex; height: 20px; margin-left: 6px; font-size: 10.5px; }
      .pk-paid .pk-scout.m { display: inline-flex; margin: 0 0 0 auto; height: 30px; padding: 0 11px; gap: 5px; border-radius: 999px; font-size: 12px; box-shadow: inset 0 0 0 1.5px #131313; }
      .pk-paid .pk-scout.m svg { width: 14px; height: 14px; }
      .pk-scout.d, .pk-scoutph { display: none; }
      .pk-mid { margin: 0; padding-top: 10px; }
      .pk-grp { gap: 10px; }
      .pk-grp dl { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px 10px; }
      .pk-grp dt { font-size: 11px; gap: 4px; }
      .pk-grp dt .pk-ic { width: 12px; height: 12px; }
      .pk-grp dd { font-size: 15px; margin-top: 2px; overflow: hidden; text-overflow: ellipsis; }
      .pk-mv { margin: 0; padding-top: 10px; gap: 12px; }
      .pk-mvbox { width: 72px; height: 50px; border-radius: 14px; font-size: 16px; }
      .pk-mv svg { width: 20px; height: 20px; }
      .pk-mv.sw > .pk-ic { width: 20px; height: 20px; margin-top: 15px; }
      .pk-swbox b { max-width: 110px; font-size: 12px; }
      .pk-empty { min-height: 90px; font-size: 16px; }
      .pk-spot .pk-asg { display: none; }
      /* 라인업 — 세로 줄(이름이 안 잘린다) */
      .pk-lane { min-height: 48px; gap: 10px; padding: 5px 12px 5px 7px; border-radius: 14px; }
      .pk-lane + .pk-lane { margin-top: 5px; }
      .pk-code { width: 40px; height: 34px; border-radius: 10px; font-size: 11px; }
      .pk-lacts { display: none; }
      .pk-ch .pk-chgh { display: inline-flex; margin-left: auto; height: 28px; padding: 0 10px; font-size: 11.5px; gap: 4px; }
      .pk-ch .pk-chgh .pk-ic { width: 13px; height: 13px; margin: 0; color: #131313; }
      .pk-ch .pk-chgh:disabled .pk-ic { color: #d0d0d0; }
      .pk-who b { font-size: 14px; }
      .pk-who span { font-size: 11.5px; margin-top: 2px; }
      .pk-lane .pr { font-size: 13px; }
      .pk-tag { top: 6px; right: 12px; font-size: 10px; }
      .pk-unx { display: flex; }
      .pk-lacts { padding-top: 10px; }
      .pk-foot { display: block; flex: none; padding: 10px 16px calc(12px + env(safe-area-inset-bottom)); background: #fff; box-shadow: 0 -12px 22px -18px rgba(19,19,19,.35); }
      .pk-cta { height: 54px; }
      .pk-note { height: 28px; font-size: 12px; }
      .pk-pop { width: 100%; margin: auto 0 0; border-radius: 24px 24px 0 0; padding: 18px 16px calc(14px + env(safe-area-inset-bottom)); animation: pkSheet .36s cubic-bezier(.2,.9,.25,1) both; }
      .pk-pop.wide { padding: 16px 0 calc(env(safe-area-inset-bottom)); }
      .pk-pop.wide .pk-pop-hd { padding-left: 18px; padding-right: 60px; }
      .pk-pop.wide .pk-x { right: 10px; }
      .pk-pop-hd h3 { font-size: 18px; }
      .pk-nrow { padding: 11px 18px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .pk-back, .pk-modal, .pk-lane, .pk-stamp, .pk-note, .pk-ht, .pk-sp, .pk-cta, .pk-cta .lb, .pk-grp dd, .pk-mvbox, .pk-cfm, .pk-cfm-bx { animation: none !important; transition: none !important; }
    }
  `}</style>
);
