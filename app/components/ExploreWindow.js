"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { fitScale } from "@/lib/windowFit";
import { createPortal } from "react-dom";
import { exploreSfx } from "@/lib/exploreSfx";
import { holdLevelBgm } from "@/lib/levelBgm";
import { startBgm, stopBgm, isBgmMuted, setBgmMuted, getBgmVolume, setBgmVolume, BGM_STEPS } from "@/lib/exploreBgm";
import { EXPLORE_ENDINGS, EXPLORE_STORY, EXPLORE_PROLOGUE, EXPLORE_FRAGS, EXPLORE_FINALE, storyPages, storyText } from "@/lib/exploreStory";
import { EXPLORE_W, EXPLORE_H, NODE_NAME, routePoint, CRAFT_NAME } from "@/lib/exploreWorld";
// 행성 특성 · 날씨 · 숙련 값은 서버가 보낸 설정(view.planetRules — 관리 › 항해 「행성」 11/8)을 쓴다. 없으면 기본값
import { MASTERY_MAX, masteryOf, routePlan, hyperPlan, hyperBlocked, traitOf, weatherInfo, masteryNeedsOf, masteryPctOf } from "@/lib/explorePlanets";
import ExploreSky from "./ExploreSky";
import ExploreRadio, { RADIO_W, RADIO_H } from "./ExploreRadio";
import BossFight from "./BossFight";
import SheetCanvas from "./SheetCanvas";
import RewardArt, { rewardText, Pixel } from "./ExploreReward";
import ItemIcon from "./ItemIcon";
import { CURRENCY_PIXEL } from "@/lib/currencyIcons";
import { whoOf } from "../arctic/CosmeticPreview";
import { SHEET_F, SPIN, FRAMES, rowsOf, sheetFile, fmtDur } from "@/lib/exploreSheet";
import ExplorePhone, { PhoneTop, LogSubs, phoneLay } from "./ExplorePhone";
import { usePresence, useHeld } from "./usePresence";
import { Hold, ease, clamp, SHIP, SHIP_BG, SHIP_BIG, SHIP_BIG_BG, craftKey, shipSrc, shipBigSrc, CRAFT_KEYS, craftFx, flameRow, dirOf, reduced, nodeOf, sheetSize, sheetAnim, SP, cutPoly, frameOut, frameIn, NUM, Frame, mainBtn, softBtn, Cells, fmtRegen, clock, TABS, TabIcon, WX_COL, WxIcon, SEG_OFF, SegBar } from "./exploreUi";

// 📌 시즌 3 항해 창(2026-11-07 운영자 시안 합격 — .claude/mockups/season3 exploregame · exploresheet). 흐름: 지도에서 고르기 → 배가 항로를 날아감(연료 줄어듦 · 화면이 따라감) → 도착(큰 행성) → 사건 글상자 + 고르기 → 상자 + 보상 → 지도.
//    판정 · 보상은 서버(app/api/explore · lib/explore.js). 이 창은 받은 모습을 그리기만 한다.
//    · 그림은 public/explore(칸 하나 = 1px → 화면 3배 · pixelated). 항로는 시안과 같은 칸 점찍기(캔버스)
//    · 창 크기: PC(stage) · 폰 · 폴드(창) 모두 화면 전체. 세로 스크롤 없음
//    · 닫아도 진행은 서버에 남는다(고르지 않은 사건은 다시 열면 그대로)
//    · 움직임 줄이기 설정이면 비행 · 글자 찍기 · 상자 흔들기를 건너뛴다
//    📌 2026-11-07 운영자 B3 합격 "기존 퀘스트 등 냅두고 배경만 갈아끼우는 거 · 어떤 버튼 누르면 UI 카드 등이 애니메이션으로 사라지면서 행성에서 이것저것"
//       stage(PC LEVEL) — 이 창이 LEVEL 페이지 바탕이 된다(document.body 에 붙는 화면 전체 겹, 대시보드 뒤 z -1).
//         평소(active false): 어둡게(밝기 .42) · 행성과 배만(항로 · 이름 · 연료 숫자 · 머리 칸 숨김) · 누를 수 없음 · 배는 오른쪽 아래 쪽
//         active: 대시보드가 빠지는 동안(app/level/page.js · globals.css data-voyage) 밝아지고 카메라가 배로 → 머리 칸(‹ 나가기 · 연료 · 작은 지도 · 도착 기록)이 들어오고
//         460ms 뒤 맨 위(z 130 — 화면 전체, 머리 줄까지 덮음)로 올라와 조작을 받는다. 나가기면 거꾸로
//       stage 가 아니면 창(폰 · 태블릿 — 카드 아이콘 줄 「항해」).
//    📌 2026-12-31 창(폰 · 폴드 · 태블릿)의 행성 · 지도 · 탐구 · 기록은 ExplorePhone.js(운영자 "항해 모바일 UI 진짜 이건 아닌 거 같은데" → 시안 "이대로 만들어").
//       이 파일은 상태 · 서버 호출 · PC(stage) 화면과, 둘이 같이 쓰는 장면(도착 · 탐사 지점 · 사건 · 보상 · 프롤로그 · 기체 · 보스 · 엔딩 · 첫 안내)을 그린다. win = 창, side = 가로로 펼친 창
const C = 3;
const STAGE_DIM = 0.42;
// 평소 바탕에서 배(지금 있는 곳)가 서는 자리 — 화면 폭 · 높이 비율(오른쪽 아래, 대시보드 글자 뒤를 피한다)
const STAGE_REST = [0.82, 0.71];
const WORLD_W = EXPLORE_W * C;
const WORLD_H = EXPLORE_H * C;
const hyp2 = (x, y) => Math.sqrt(x * x + y * y);
const hoverOf = (n) => [n.x + n.r + 14, n.y - n.r - 8];
// 항로 위 배가 행성을 덮지 않게 — 출발 행성 테두리 밖 ~ 도착 행성 테두리 앞 사이만 쓴다(11/8 배가 결정 위성 한가운데를 덮던 것)
const edgeT = (a, b) => {
  let t0 = 0, t1 = 1;
  for (let i = 0; i <= 60; i++) { const t = i / 60, [x, y] = routePoint(a, b, t); if (hyp2(x - a.x, y - a.y) < a.r + 14) t0 = t; }
  for (let i = 60; i >= 0; i--) { const t = i / 60, [x, y] = routePoint(a, b, t); if (hyp2(x - b.x, y - b.y) < b.r + 18) t1 = t; }
  return t1 > t0 ? [t0, t1] : [0, 1];
};
const STORY_KEY = "explore-story-seen";
const storySeen = (k) => { try { return JSON.parse(window.localStorage.getItem(STORY_KEY) || "[]").includes(k); } catch { return false; } };
// 📌 2027-01-01 바탕(LEVEL 화면)에서 처리된 도착 — 항해에 들어가 장면을 볼 때까지 적어 둔다(새로고침해도 남게). t = 그때의 마지막 기록 시각, 그 뒤로 뭔가 더 했으면 버린다
const ARRIVE_KEY = "explore-arrive";
const keepArrive = (v, ar) => { try { if (ar) window.localStorage.setItem(ARRIVE_KEY, JSON.stringify({ t: v.log?.[0]?.t || 0, at: v.at, ar })); else window.localStorage.removeItem(ARRIVE_KEY); } catch {} };
const keptArrive = (v) => { try { const k = JSON.parse(window.localStorage.getItem(ARRIVE_KEY) || "null"); return k?.ar && k.t && !v.travel && k.at === v.at && k.t === v.log?.[0]?.t ? k.ar : null; } catch { return null; } };
const markStory = (k) => { try { const a = JSON.parse(window.localStorage.getItem(STORY_KEY) || "[]"); if (!a.includes(k)) window.localStorage.setItem(STORY_KEY, JSON.stringify([...a, k].slice(-40))); } catch {} };
// 효과음 — lib/exploreSfx(2026-11-07 운영자 "뾱 뾱 이런 느낌이라 별로" → 부드러운 울림 · 바람 · 잔향)
const sfx = exploreSfx;
// 📌 행성 애니메이션(11/7 운영자 "그냥 다 위아래로 조금씩 움직이는 게 아니라 실제로 애니메이션 효과를 주라구 · 커졌을 때도") —
//    public/explore/n/<곳>.png · big/<곳>-pc|m.png 는 SHEET_F 장을 옆으로 이은 띠(.claude/mockups/season3/_port_explore.mjs). 배경 위치를 장마다 끊어 넘긴다.
//    정거장 고리 회전 · 관측소 위성 공전 · 광맥 빛 흐름 · 자전과 달 공전 · 구름 흐름 · 일곱 달 행진 · 파편 흔들림 · 코로나 일렁임 · 결정 파편 공전 · 렌즈 고리 회전 · 나선 회전 · 원반 흐름
// 큰 그림이 가운데에서 위로 솟는 높이(그림 칸, 몸통 104) — 구운 띠를 재서(11/8). 지나가는 달 · 빛 조각은 빼고 늘 서 있는 것(관측소 돔 · 정거장 신호탑 등)만
const SCENE_RISE = { base: 104, obs: 136, gem: 132, rogue: 110, moons: 80, dawn: 107, meteor: 131, eclipse: 108, crystal: 80, lens: 120, swirl: 102, horizon: 80 };
const SHEET_ROWS = [...new Set(Object.keys(FRAMES).map(rowsOf))].filter((r) => r > 1);
const SHEET_CSS = `@keyframes explore-sheet-n { to { background-position-x: -${270 * SHEET_F}px } }
@keyframes explore-sheet-pc { to { background-position-x: -${380 * 3 * SHEET_F}px } }
@keyframes explore-sheet-m { to { background-position-x: -${230 * 3 * SHEET_F}px } }
${[540, 405, 270, 72, 64].map((s) => `@keyframes explore-sheet-s${s} { to { background-position-x: -${s * SHEET_F}px } }`).join("\n")}
@keyframes explore-sheet-b2 { to { background-position-x: -${380 * 2 * SHEET_F}px } }
${[270, 1020, 630, 540, 405, 72, 64].flatMap((h) => SHEET_ROWS.map((r) => `@keyframes explore-sheet-y${h}-${r} { to { background-position-y: -${h * r}px } }`)).join("\n")}
@keyframes explore-mk-dash { to { stroke-dashoffset: -25 } }
@keyframes explore-mk-lock { from { transform: scale(1.62) } to { transform: scale(1) } }
@keyframes explore-mk-show { from { opacity: 0 } to { opacity: 1 } }
@keyframes explore-mk-bob { 0% { transform: translateY(0) } 50% { transform: translateY(-2px) } }`;
// 탐구 탭 큰 행성 — 지도 그림 띠(한 장 270px)를 2배 · 1.5배 · 1배로만(도트가 고르게)
const ATLAS_SIZES = [540, 405, 270];

// 📌 맨 위 탭 — 아이콘 A 두 톤(운영자 고름). 판 하나에 칸 셋(폭 같음 — 탭 줄이 밀리지 않게), 고른 칸은 옅은 시안 + 아래 선(판 안쪽, 깎인 모서리 밖으로 안 나감 — 운영자 "선택 시에 튀어나온다")
const TAB_W = 84;
// 보상 그림(보상 카드 · 보고 판) — 📌 2027-01-01 운영자 "빙옥이 그냥 무슨 상자?" · "연료도 도트로 있잖아" · "xp도 그렇고": 선 그림을 걷고 전부 다른 화면과 같은 도트로. 아이템은 실제 그림(서버가 item 을 같이 준다)
//    box 그림 칸(px) · wide 아이템이 쓸 폭(카드 · 레벨바는 옆으로 길다). 도트는 16 배수
function RewardPic({ r, t, box, wide, who }) {
  if (r.kind === "item") return <RewardArt r={r} item={r.item} w={r.item?.cosmetic && !r.item.cosmetic.badge ? wide : box} h={box} who={who} />;
  const px = box >= 60 ? 48 : box >= 34 ? 32 : 16, art = CURRENCY_PIXEL[r.kind];
  return (
    <span aria-hidden style={{ width: box, height: box, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: t.bg }}>
      {r.kind === "xp" ? <ItemIcon icon="art:xp-bolt" size={px} /> : art ? <Pixel art={art} size={px} /> : <ItemIcon icon="art:pioneer-flag" size={px} />}
    </span>
  );
}
const rewardSub = (r) => (r.bonus ? "탐사 지점 보너스" : r.sub ? r.sub : r.kind === "record" ? "도착 기록" : r.src === "record" ? `도착 기록 ${r.need}곳 달성` : r.src === "scan" ? "탐사 보상" : r.src === "event" ? "사건 보상" : "");
const rewardTone = (r) => (r.bonus ? { line: SP.amber, edge: "rgba(255,195,90,.55)", bg: "rgba(255,195,90,.12)", col: SP.amber } : r.src === "record" || r.src === "extra" || r.kind === "record" ? { line: "rgba(185,166,255,.7)", edge: "rgba(185,166,255,.45)", bg: "rgba(185,166,255,.12)", col: "#b9a6ff" } : { line: SP.line, edge: "rgba(127,233,255,.2)", bg: SP.sel, col: SP.hi });

// 행성 정보 판 접기 시간(글 사라짐 → 판이 펼치기 단추 자리로 줄어듦 → 단추 아이콘)
const INFO_FOLD_MS = 280;
// 📌 11/15 첫 안내(코치마크) — 운영자 "전체적인 코치마크를 그리라구.. 딱 처음 했을 때 뭐가 뭔지는 알아야지" → 시안 .claude/mockups/season3/coach.mjs "이대로 넣어"
//    기체 고르기 뒤 한 번, 화면마다 따로(stage PC 8칸 · win 창(폰) 7칸). 본 기록은 ExploreState.guideAt
//    k = 가리킬 칸(data-coach — 여러 개면 합친 네모), at = 판 자리(below · above · right · left), pad = 구멍 여백, minW = 구멍 최소 폭
//    depart = 이 칸에 오면 지도에서 가장 가까운 갈 곳을 골라 둔다
//    📌 12/30 창(폰)도 행성 화면부터라 PC 와 같은 순서 — 도착 기록은 기록 탭 안이라 메뉴 단계에서 같이 말한다
//    12/31 창은 판이 아래(세로) 또는 오른쪽(가로 side)이라 안내 판은 그 위 · 왼쪽에
function guideSteps(win, v, baseName, side = false) {
  const fr = v.fuelRules || {}, cr = v.craftRules || {}, up = win && side ? "left" : "above";
  const S = {
    title: { k: "title", t: "지금 머무는 행성", b: "탐사할수록 행성의 탐사 레벨이 오르고, 획득하는 탐사 XP가 증가합니다.", at: win ? up : "below", pad: win ? 8 : 6, minW: win ? 0 : 300 },
    scan: { k: "scan", t: "탐사", b: "행성마다 매일 탐사할 수 있습니다. 세 곳 중 한 곳을 선택하며, 보너스 자리를 찾으면 보상이 증가합니다.", at: up, pad: win ? 8 : 6 },
    info: { k: "info", t: "행성 정보", b: "탐사 레벨, 행성 특성, 선발대 기록 조각을 확인할 수 있습니다.", at: win ? up : "right", pad: win ? -4 : 6 },
    fuel: { k: "fuel", t: "연료", b: `다른 행성으로 이동할 때 소모됩니다. 출석, 음성, 퀘스트로 획득할 수 있습니다.${fr.regenMin > 0 ? ` ${fmtRegen(fr.regenMin)}마다 1칸씩 충전됩니다.` : ""}`, at: win ? "below" : "above", pad: win ? 3 : 2 },
    record: { k: "record", t: "도착 기록", b: "새로운 행성에 도착할 때마다 기록되며, 기록 수에 따라 보상을 획득합니다.", at: "above", pad: 2 },
    craft: { k: "craft", t: "기체", b: `${CRAFT_NAME.silver}는 ${craftFx("silver", cr)}, ${CRAFT_NAME.shadow}는 ${craftFx("shadow", cr)}. ${baseName}에서 변경할 수 있습니다.`, at: win ? "below" : "above", pad: win ? 3 : 2 },
    menu: { k: "menu", t: "메뉴", b: `지도에서 다음 행성으로 출발합니다. 탐구에서는 발견한 행성을, 기록에서는 항해 일지${win ? "와 도착 보상을" : "를"} 확인할 수 있습니다.`, at: win ? "above" : "below", pad: win ? -3 : 4 },
    depart: { k: "depart", t: "출발", b: "선으로 연결된 행성을 선택해 출발합니다. 초고속 항행은 더 빠르지만 연료를 추가로 소모합니다.", at: up, pad: win ? -3 : 6, depart: true },
  };
  return (win ? ["title", "scan", "info", "fuel", "craft", "menu", "depart"] : ["title", "scan", "info", "fuel", "record", "craft", "menu", "depart"]).map((k) => S[k]);
}
// 안내 구멍 — 모서리 하나(왼쪽 위 · 오른쪽 아래)를 깎은 네모(판 모양과 같은 결)
const guidePoly = ({ x, y, w, h }, k = 10) => `M${x + k} ${y}H${x + w}V${y + h - k}L${x + w - k} ${y + h}H${x}V${y + k}Z`;
function PanelIcon({ size = 22, open }) {
  return <svg aria-hidden viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={SP.hi} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block" }}><rect x="3" y="4" width="18" height="16" /><path d="M9 4v16" />{open ? <path d="m13 10 2 2-2 2" /> : <path d="m16 10-2 2 2 2" />}</svg>;
}
// 📌 기록 조각 = 교신 테이프(11/8 시안 B) — 행성마다 파형 한 칸. 찾은 칸은 파형(이번에 찾은 칸 금색), 못 찾은 칸은 납작한 선
const WAVE = [0.35, 0.8, 0.55, 1, 0.45];
// 탐사 보고 판 폭(11/8 470 → 520 — 기록 조각 교신 한 줄이 한 줄에 들어가게)
const RW_REPORT = 520;
function TapeSeg({ i, on, col = SP.hi, w, h }) {
  if (!on) return <svg aria-hidden width={w} height={h} style={{ display: "block" }}><rect x={3} y={Math.round(h / 2) - 1} width={Math.max(2, w - 6)} height={2} fill={SEG_OFF} /></svg>;
  const n = 5, bw = Math.max(2, Math.floor((w - 8) / n) - 1);
  return (
    <svg aria-hidden width={w} height={h} shapeRendering="crispEdges" style={{ display: "block" }}>
      {Array.from({ length: n }, (_, j) => {
        const hh = Math.max(4, Math.round((h - 4) * WAVE[(j + i) % WAVE.length]));
        return <rect key={j} x={Math.round(4 + j * (bw + 1))} y={Math.round((h - hh) / 2)} width={bw} height={hh} fill={col} />;
      })}
    </svg>
  );
}
// 테이프 한 줄 — keys 차례로 칸, found 찾은 칸, hot 금색 칸(이번 조각 · 고른 조각), onPick 이 있으면 찾은 칸을 누를 수 있다
function Tape({ keys, found, hot, width, height = 26, onPick, names = {} }) {
  const cw = Math.floor(width / keys.length);
  return (
    <div style={{ display: "flex", width: cw * keys.length }}>
      {keys.map((k, i) => {
        const on = found.includes(k), seg = <TapeSeg i={i} on={on} col={k === hot ? SP.amber : SP.hi} w={cw} h={height} />;
        return onPick && on ? (
          <button key={k} type="button" aria-label={names[k] || k} onClick={() => onPick(k)} style={{ padding: 0, background: "none", border: 0, outline: "none", cursor: "pointer" }}>{seg}</button>
        ) : (
          <span key={k}>{seg}</span>
        );
      })}
    </div>
  );
}

// 📌 11/15 기체 칸(운영자 "기체 변경하는 방법을 모르는 사람들도 있을 거 같은데" → 시안 "이대로 넣어") — 지금 기체 그림 + 이름이 늘 보이고,
//    초승 정거장(바꿀 수 있을 때)이면 오른쪽에 ⇄. 누르면 정거장에선 기체 고르기 창, 다른 곳에선 「초승 정거장에서 바꿀 수 있습니다」 알림(openCraft)
//    폭은 ⇄ 자리까지 늘 잡아 둔다(정거장을 오가도 판이 늘었다 줄었다 하지 않게)
const CRAFT_W = 190;
// 📌 2027-01-01 운영자 "연료 칸 클릭해야 빙옥으로 살 수 있는 걸 이제 알았는데" → 연료 탱크 업그레이드 단추를 연료 옆에 늘 보이게(PC 는 바로 사기, 폰은 위 줄 단추 → 연료 칸 맨 위)
const HUD_W = 382, TANK_W = 88;
const canTank = (v) => !!v?.tankUp && v.tankUp.max > v.tankUp.base && v.tank < v.tankUp.max && v.tankUp.price > 0;
const CraftShip = ({ craft }) => <span aria-hidden style={{ width: 40, height: 40, flexShrink: 0, backgroundImage: `url(${shipSrc(craft)})`, backgroundSize: `${40 * 16}px ${40 * 4}px`, backgroundPosition: "-40px 0", imageRendering: "pixelated" }} />;
const CraftSwap = ({ on }) => (
  <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke={SP.hi} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, visibility: on ? "visible" : "hidden" }}>
    <path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5" />
  </svg>
);
// 창(폰 · 폴드) 글 묶음 — 화면보다 길면 통째로 줄인다(창 안에서 구르거나 잘리지 않게). max 가 Infinity(stage)면 그대로
function FitY({ max, origin = "0 0", style, children }) {
  const ref = useRef(null);
  const [k, setK] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || max === Infinity) return undefined;
    const read = () => setK(el.offsetHeight > max ? Math.max(0.45, Math.floor((max / el.offsetHeight) * 100) / 100) : 1); // offsetHeight 는 줄이기 전 키
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [max]);
  return <div ref={ref} style={{ ...style, ...(k < 1 ? { transform: `scale(${k})`, transformOrigin: origin } : null) }}>{children}</div>;
}

// 최근 기록 — 남은 키에 들어가는 만큼씩 보여 주고 ‹ › 로 넘긴다(창 안에서 구르지 않게)
function PageList({ title, items, rowH, empty, render, titleSize = 13 }) {
  const ref = useRef(null);
  const [h, setH] = useState(0);
  const [page, setPage] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setH(el.clientHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const per = Math.max(1, Math.floor(h / rowH)), pages = Math.max(1, Math.ceil(items.length / per)), at = Math.min(page, pages - 1);
  const arrow = (d, label, off) => (
    <button type="button" aria-label={label} disabled={off} onClick={() => { sfx.pick(); setPage(at + d); }} style={{ width: 38, height: 34, display: "flex", alignItems: "center", justifyContent: "center", padding: 0, background: "none", border: 0, outline: "none", color: off ? SEG_OFF : SP.text, cursor: off ? "default" : "pointer" }}>
      <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d={d < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} /></svg>
    </button>
  );
  return (
    <div style={{ flex: "1 1 0", minHeight: 0, display: "flex", flexDirection: "column" }}>
      <div style={{ flexShrink: 0, height: 34, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: titleSize, fontWeight: 900, color: SP.text }}>{title}</span>
        {pages > 1 && <span style={{ display: "flex", alignItems: "center", marginRight: -10 }}>{arrow(-1, "앞 기록", at === 0)}<span style={{ minWidth: 34, textAlign: "center", fontSize: 12, fontWeight: 900, color: SP.sub, ...NUM }}>{at + 1} / {pages}</span>{arrow(1, "다음 기록", at === pages - 1)}</span>}
      </div>
      <div ref={ref} style={{ flex: "1 1 0", minHeight: 0, overflow: "hidden" }}>
        {h > 0 && items.slice(at * per, at * per + per).map((x, i) => render(x, at * per + i, i))}
        {!items.length && <p style={{ marginTop: 6, fontSize: 13, fontWeight: 800, color: SP.dim }}>{empty}</p>}
      </div>
    </div>
  );
}

// 📌 12/30 intro · onIntro — 시즌 3 시작 영상(app/level/OpeningFilm)의 「항해 시작」으로 들어온 길. 진행 중인 일이 없으면 프롤로그 글부터 띄우고(이미 본 사람도 한 번 더 — 운영자 "항해를 들어가면 딱 프롤로그 글 보이게"),
//    들어와서 읽은 답이 오면 onIntro(ok) 를 부른다 — 그때 영상이 걷힌다. ok = 제대로 읽어 화면이 정해짐(프롤로그든 진행 중이던 화면이든) → 부모가 intro 를 내린다.
//    못 불러왔으면(ok false) intro 는 그대로 — 「다시 시도」로 읽히면 그때 프롤로그부터. 항해에서 나가면 부모가 내린다(다음에 들어올 때까지 남지 않게)
export default function ExploreWindow({ open, onClose, onBalance, stage = false, active = true, intro = false, onIntro, bossAsk = null, onBossAsk, user = null, me = null }) {
  const who = useMemo(() => whoOf(user, me), [user, me]); // 보상 그림(기록 탭)에 입혀 볼 내 카드 · 사진
  const rootRef = useRef(null);
  // live = 게임으로 보이고 조작을 받는 때(창이면 늘, stage 면 active 동안). raised = stage 가 맨 위로 올라온 때(대시보드가 다 빠진 뒤)
  const live = !stage || active;
  const [raised, setRaised] = useState(false);
  useEffect(() => {
    if (!stage) return undefined;
    if (!active) {
      setRaised(false);
      return undefined;
    }
    const t = setTimeout(() => setRaised(true), reduced() ? 0 : 460);
    return () => clearTimeout(t);
  }, [stage, active]);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [box, setBox] = useState({ W: 1098, H: 720, phone: false });
  const [view, setView] = useState(null);
  const [failed, setFailed] = useState("");
  const [phase, setPhase] = useState("map"); // map | fly | arrive | event | reward
  const [sel, setSel] = useState(null);
  const [fuelShown, setFuelShown] = useState(null);
  const [fuelFlash, setFuelFlash] = useState(null);
  const [notice, setNotice] = useState("");
  const [help, setHelp] = useState(null); // fuel | bgm | tools
  const [scene, setScene] = useState(null); // { key, name, first, risen, flash }
  const [ev, setEv] = useState(null);
  const [typed, setTyped] = useState(0);
  const [focusIdx, setFocusIdx] = useState(0);
  const [picked, setPicked] = useState(null);
  const [reward, setReward] = useState(null); // { title, rows, records, count, total, opened, shown }
  // 탐사 지점(첫 도착) — { picked, scanning, result:{ hit, bonusAt, bonus, rewards } }
  const [land, setLand] = useState(null);
  const [hoverSpot, setHoverSpot] = useState(null);
  // 탭(stage 맨 위 · 창 맨 아래) — orbit 행성 · map 지도 · atlas 탐구(행성 도감) · log 기록(항해 일지)
  const homeTab = "orbit";
  const [tab, setTab] = useState(homeTab);
  const [atlasSel, setAtlasSel] = useState(null);
  // 항행 방식(고른 곳 칸) — base 기본 · hyper 초고속(11/7 실제 도착 시간)
  const [mode, setMode] = useState("base");
  // 잘 된 일 한 줄(시안 선) — 연습 도구 등. 잘못은 notice(붉은 선)
  const [toast, setToast] = useState("");
  // 서버 부스터 매일 연료(11/15) — 바탕(stage 평소)에서 받으면 들어올 때 알린다
  const boostQ = useRef(0);
  // 연료 탱크 빙옥 업그레이드 — 한 번 누르면 확인 상태(값 그대로), 3초 안에 한 번 더 누르면 업그레이드
  const [tankAsk, setTankAsk] = useState(false);
  const [tankBusy, setTankBusy] = useState(false);
  useEffect(() => {
    if (!tankAsk) return undefined;
    const id = setTimeout(() => setTankAsk(false), 3000);
    return () => clearTimeout(id);
  }, [tankAsk]);
  const [warpOpen, setWarpOpen] = useState(false);
  // 프롤로그(11/8) — { line 지금 줄, typed 찍힌 글자 수, replay 기록 탭 다시 보기 }
  const [pro, setPro] = useState(null);
  // 📌 11/15 기체 고르기 — { sel, first(프롤로그 뒤 처음 — 닫기 없음) } · 보내는 중
  const [craftPick, setCraftPick] = useState(null);
  // 📌 11/15 보스 「문지기」 — 지금 도전(run) · 보내는 중 · 엔딩 겹창({ kind: door | true, rewards })
  const [bossRun, setBossRun] = useState(null);
  const bossOn = !!bossRun;
  // 보스전 동안 LEVEL 화면 주기 읽기를 멈춤(레벨 · XP 알림이 떠서 렉 · 화면 끊김 — 11/16). 끝나면 boss-off 로 한 번 맞춤
  useEffect(() => {
    if (!bossOn) return undefined;
    const el = document.documentElement;
    el.dataset.bossFight = "1";
    return () => { delete el.dataset.bossFight; window.dispatchEvent(new Event("boss-off")); };
  }, [bossOn]);
  const [bossBusy, setBossBusy] = useState(false);
  const [ending, setEnding] = useState(null);
  const bossLast = useRef(null);
  const [craftBusy, setCraftBusy] = useState(false);
  // 행성 화면 왼쪽 정보 판(11/8 운영자 "UI 가 너무 많아져서 왼쪽 탭만 열고 닫을 수 있게 · 없는 게 이뻐서") — 기본 접힘
  // 탐사 레벨표 창(이름 밑 레벨 막대를 누르면) — 행성 바뀌면 닫힘
  const [lvOpen, setLvOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(() => {
    try {
      return stage && typeof window !== "undefined" && localStorage.getItem("explore-info-open") === "1"; // 창(폰)은 행성을 덮으니 늘 접힌 채로 연다
    } catch {
      return false;
    }
  });
  // 📌 11/15 운영자 "이거 접을 때 애니메이션 추가" — 접으면 글이 먼저 사라지고 판이 왼쪽 위 펼치기 단추 자리(46칸)로 줄어든 뒤 단추로 바뀐다.
  //    infoFold = 접는 중인 판 높이(px, 0 = 아님). 움직임 줄이기면 바로 접힘
  const [infoFold, setInfoFold] = useState(0);
  const infoRef = useRef(null);
  const foldT = useRef(0);
  useEffect(() => () => clearTimeout(foldT.current), []);
  const toggleInfo = () => {
    if (infoFold) return;
    sfx.pick();
    const next = !infoOpen;
    if (!stage) setLvOpen(false);
    else try {
      localStorage.setItem("explore-info-open", next ? "1" : "0");
    } catch {}
    const h = infoRef.current?.offsetHeight || 0;
    if (next || !h || reduced()) return setInfoOpen(next);
    setInfoFold(h);
    foldT.current = setTimeout(() => {
      setInfoFold(0);
      setInfoOpen(false);
    }, INFO_FOLD_MS);
  };
  // 기록 탭 — 누른 기록 조각(없으면 마지막에 찾은 것)
  const [fragPick, setFragPick] = useState(null);
  // 기록 탭 쪽 — log 항해 일지 · lv 탐사 레벨 · ch 교신(11/15 「기록 안에서 세 쪽」)
  const [logSub, setLogSub] = useState("log");
  const [tick, setTick] = useState(0);
  const mapRef = useRef(null); // 창(폰 · 폴드) 지도(ExplorePhoneMap — launch · home · look)

  const camRef = useRef({ x: 0, y: 0 });
  const farRef = useRef(null);
  const worldRef = useRef(null);
  const miniRef = useRef(null);
  const fxRef = useRef(null);
  const shipRef = useRef(null);
  const dragRef = useRef(null);
  const panRaf = useRef(0);
  const flyRaf = useRef(0);
  const carry = useRef({ rows: [], records: [], first: false, name: "" });
  const viewRef = useRef(null);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);
  // 이야기 글상자 「계속」 다음 차례
  const storyNext = useRef(null);
  // 서버 시각 − 이 기기 시각(남은 시간 · 배 자리를 서버 시계로)
  const clockOff = useRef(0);
  const nowS = () => Date.now() + clockOff.current;
  const liveRef = useRef(live);
  useEffect(() => {
    liveRef.current = live;
  }, [live]);
  // 시작 영상에서 넘어온 길(위 intro 설명) — 답이 왔을 때 읽는다
  const introRef = useRef(false);
  const onIntroRef = useRef(onIntro);
  useEffect(() => {
    onIntroRef.current = onIntro;
  }, [onIntro]);
  useEffect(() => {
    introRef.current = !!intro;
  }, [intro]);
  // 지금 화면(phase) — 답이 왔을 때 읽는다(프롤로그가 떠 있는 동안 온 답이 글을 처음으로 돌리지 않게)
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  // 📌 12/31 프롤로그 글이 떠 있는 동안 LEVEL 화면의 XP · 레벨 업 · 퀘스트 완료 알림을 미룸(운영자 「미루기」 — 시작 영상에서 「예」로 들어오면 영상 동안 미뤄 둔 알림이 프롤로그 첫 화면 위에 떴다).
  //    app/level/page.js 가 <html data-voyage-prologue="1"> 을 보고 쉰다(filmBusy — 시작 영상의 data-opening-film 과 같은 자리). 끝나면(출항 · 건너뛰기 · 닫기) opening-off 로 한 번 읽어 그때 알린다. 기록 탭의 다시 보기도 같다
  const proShown = phase === "prologue" && !!pro && live;
  useEffect(() => {
    if (!proShown) return undefined;
    const el = document.documentElement;
    el.dataset.voyagePrologue = "1";
    return () => {
      delete el.dataset.voyagePrologue;
      window.dispatchEvent(new Event("opening-off"));
    };
  }, [proShown]);
  // stage 바탕(평소)일 때 받은 도착 — 항해에 들어오면 그때 도착 장면을 튼다
  const queued = useRef(null);
  const startArrivalRef = useRef(null);
  const arriveOn = useRef(""); // 지금 틀고 있는 도착(행성) — 뒤늦게 온 답이 장면을 덮지 않게
  // 📌 2027-01-01 운영자 "도착 후 내용이 나오고 갑자기 다시 도착했다고 뜸" — 들어온 순간(그리기 전) 바로 도착 장면부터. 예전엔 다음 단계 화면을 먼저 그리고 다시 읽은 뒤에야 틀었다
  useLayoutEffect(() => {
    if (!live) {
      arriveOn.current = "";
      return;
    }
    const ar = queued.current;
    if (!ar || !viewRef.current || intro) return; // 시작 영상에서 넘어온 길은 아래 load 가 순서대로
    queued.current = null;
    startArrivalRef.current?.(ar, viewRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);
  // 항행 중 배 자리 — 출발지 → 목적지 항로 위 진행만큼(서버 시각 기준)
  const travelPos = (v, t = nowS()) => {
    const tr = v?.travel, a = nodeOf(v, tr?.from), b = nodeOf(v, tr?.to);
    if (!tr || !a || !b) return null;
    const p = clamp((t - tr.startAt) / Math.max(1, tr.endAt - tr.startAt), 0, 1), [t0, t1] = edgeT(a, b), q = t0 + p * (t1 - t0);
    const [x, y] = routePoint(a, b, q), [nx, ny] = routePoint(a, b, Math.min(1, q + 0.01));
    return { x, y, p, dir: dirOf(Math.atan2(ny - y, nx - x)), a, b };
  };
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(id);
  }, [toast]);
  // 📌 2026-11-14 잘못 알림(붉은 선)도 3.6초 뒤 걷힌다 — 예전엔 다음 동작까지 남아 있었다
  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(""), 3600);
    return () => clearTimeout(id);
  }, [notice]);
  // 알림 한 줄 — 걷힐 때 0.16s 그려 두고(위로 흐려지며 빠짐) 그동안 마지막 글 · 선 색을 쥐고 있는다
  const noteMsg = notice || toast;
  const noteP = usePresence(!!noteMsg, 160);
  const noteText = useHeld(noteMsg || null);
  const noteRed = useHeld(noteMsg ? !!notice : null);

  // ── 📌 11/15 연료 개편 — 시간 충전 · 서버 부스터 · 연료 탱크 ──
  // 바탕에서 받은 부스터 연료 — 들어오면 알림
  useEffect(() => {
    if (live && boostQ.current) {
      setToast(`서버 부스터 연료 +${boostQ.current}`);
      boostQ.current = 0;
    }
  }, [live]);
  // 다음 칸이 차오르는 몫 · 남은 시간 — 30초마다 다시 그린다
  const [, setRegenTick] = useState(0);
  useEffect(() => {
    if (!live || !view?.regenAt) return undefined;
    const id = setInterval(() => setRegenTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, [live, view?.regenAt]);
  const regenStepMs = (Number(view?.fuelRules?.regenMin) || 0) * 60000;
  const regenLeft = view?.regenAt ? Math.max(0, view.regenAt - nowS()) : null;
  const regenPart = view?.regenAt && regenStepMs ? clamp(1 - regenLeft / regenStepMs, 0, 1) : 0;
  // 다음 칸 시각이 지나면 연료 값만 다시 읽는다 — 항행 중이 아니고 지도일 때만(도착 처리 · 장면과 겹치지 않게)
  useEffect(() => {
    if (!live || !view?.regenAt || view.travel || phase !== "map") return undefined;
    const id = setTimeout(async () => {
      try {
        const r = await fetch("/api/explore", { cache: "no-store" });
        const j = await r.json();
        if (!r.ok || !j?.ok || !j.on || j.arrive || j.travel || j.landing || j.pending) return;
        setView((v) => (v ? { ...v, fuel: j.fuel, today: j.today, tank: j.tank, regenAt: j.regenAt, tankUp: j.tankUp, booster: j.booster, boostToday: j.boostToday } : v));
        setFuelShown(j.fuel);
        if (j.boost) setToast(`서버 부스터 연료 +${j.boost}`);
      } catch {}
    }, Math.max(1000, view.regenAt - nowS() + 1500));
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, view?.regenAt, view?.travel, phase]);
  // 연료 탱크 빙옥 업그레이드 — 첫 누름은 확인 상태, 두 번째에 산다(값은 서버가 다시 판정 · 본 값과 다르면 거절)
  const buyTank = async () => {
    const up = view?.tankUp;
    if (!up?.price || tankBusy) return;
    if (!tankAsk) {
      sfx.pick();
      setTankAsk(true);
      return;
    }
    setTankAsk(false);
    setTankBusy(true);
    try {
      const r = await fetch("/api/explore/tank", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expect: up.price }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.ok) throw new Error(j?.error || "업그레이드 실패");
      setView(j.view);
      setFuelShown(j.view.fuel);
      sfx.found();
      setToast(`연료 탱크 ${j.result.tank}칸`);
      onBalance?.();
    } catch (e) {
      sfx.bad();
      setNotice(e?.message || "업그레이드 실패");
    }
    setTankBusy(false);
  };

  const VW = Math.floor(box.W / C), VH = Math.floor(box.H / C);
  const byKey = useMemo(() => Object.fromEntries((view?.nodes || []).map((n) => [n.key, n])), [view]);

  // 폰 · 폴드 항해 창 — 창 밖으로 남는 가장자리(기기 단추 줄 · 스크롤 자리)와 브라우저 줄도 우주 색으로
  useEffect(() => {
    if (!open || stage) return undefined;
    const html = document.documentElement, m = document.createElement("meta");
    m.name = "theme-color";
    m.content = "#07061a";
    document.head.prepend(m); // 여러 개면 맨 앞 것을 쓴다
    html.classList.add("voy-win");
    return () => { m.remove(); html.classList.remove("voy-win"); };
  }, [open, stage]);
  // ── 창 크기 ──
  useEffect(() => {
    if (!open) return undefined;
    const el = rootRef.current;
    if (!el) return undefined;
    const measure = () => {
      const w = el.clientWidth, h = el.clientHeight;
      // 둘 다 화면 전체(stage 는 운영자 "머리 줄까지 전부 덮기" · 창은 12/31 폴드 · 듀오까지). stage 는 그림 한 칸(3px)에 맞춘다
      if (stage) setBox({ W: Math.floor(w / C) * C, H: Math.floor(h / C) * C, phone: false });
      else setBox({ W: w, H: h, phone: w < 640 });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, stage, mounted]);

  // ── 화면 ──
  const applyCam = useCallback(() => {
    const { x, y } = camRef.current;
    if (worldRef.current) worldRef.current.style.transform = `translate3d(${-Math.round(x) * C}px, ${-Math.round(y) * C}px, 0)`;
    if (farRef.current) farRef.current.style.transform = `translate3d(${-Math.round(x * 0.5) * C}px, ${-Math.round(y * 0.5) * C}px, 0)`;
    if (miniRef.current) {
      miniRef.current.setAttribute("x", String(x));
      miniRef.current.setAttribute("y", String(y));
    }
  }, []);
  // 작은 지도는 「지도」 탭에서만 그린다 — 다시 그려질 때 보는 자리 네모가 왼쪽 위(0, 0)에 남지 않게
  useLayoutEffect(() => { applyCam(); }, [applyCam, tab, phase, sel, view?.travel]);
  const setCam = useCallback((x, y) => {
    if (!stage) return; // 창의 지도 카메라는 ExplorePhoneMap 이 쥔다
    camRef.current = { x: clamp(x, 0, Math.max(0, EXPLORE_W - VW)), y: clamp(y, 0, Math.max(0, EXPLORE_H - VH)) };
    applyCam();
  }, [VW, VH, applyCam, stage]);
  const panTo = useCallback((tx, ty, smooth = false, ms = 420, delay = 0) => {
    cancelAnimationFrame(panRaf.current);
    if (!smooth || !stage || reduced()) return setCam(tx, ty);
    const s = { ...camRef.current }, t0 = performance.now() + delay;
    const step = (now) => {
      const k = ease((now - t0) / ms);
      setCam(s.x + (tx - s.x) * k, s.y + (ty - s.y) * k);
      if (k < 1) panRaf.current = requestAnimationFrame(step);
    };
    panRaf.current = requestAnimationFrame(step);
    return undefined;
  }, [setCam, stage]);
  const centerOn = useCallback((x, y, smooth = false, ms = 420, delay = 0) => {
    panTo(x - VW / 2, y - VH / 2 + 6, smooth, ms, delay);
  }, [VW, VH, panTo]);
  const placeShip = useCallback((x, y, dir, row = 0) => {
    const el = shipRef.current;
    if (!el) return;
    el.style.left = `${(Math.round(x) - 20) * C}px`;
    el.style.top = `${(Math.round(y) - 20) * C}px`;
    el.style.backgroundPosition = `${-dir * SHIP}px ${-row * SHIP}px`;
  }, []);

  // ── 불러오기 ──
  //    📌 한 번에 하나만 — 들어오며 읽기와 항행 시각이 지나 읽기가 겹치면, 도착을 알리는 답은 하나뿐이라 늦게 온 쪽이 화면을 덮었다(2027-01-01)
  const loading = useRef(null);
  const loadNow = useCallback(async () => {
    setFailed("");
    let ok = false; // 제대로 읽어 화면을 정했나(시작 영상에서 넘어온 길의 표시를 내릴지 — 아래 finally)
    try {
      const r = await fetch("/api/explore", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok || !j?.ok) throw new Error(j?.error || "");
      if (!j.on) {
        setFailed("항해 이용 불가");
        return;
      }
      // 📌 지도 자료가 빠진 응답이면 그리지 않는다 — PC 에선 이 창이 LEVEL 바탕으로 늘 떠 있어서, 여기서 터지면 LEVEL 화면 전체가 멈춘다
      if (!Array.isArray(j.nodes) || !Array.isArray(j.edges)) {
        setFailed("불러오기 실패");
        return;
      }
      if (typeof j.now === "number") clockOff.current = j.now - Date.now();
      ok = true;
      setView(j);
      setFuelShown(j.fuel);
      if (j.boost) {
        if (liveRef.current) setToast(`서버 부스터 연료 +${j.boost}`);
        else boostQ.current = j.boost;
      }
      if (j.travel) setTab((t) => (t === "orbit" ? "map" : t));
      // 도착 — 이 조회가 처음 알린 도착(도착 시각이 지나 서버가 방금 처리)이면 도착 장면부터. 바탕(stage 평소)이면 들어올 때까지 맡아 둔다
      const ar = j.arrive || queued.current || keptArrive(j);
      if (ar && liveRef.current) {
        queued.current = null;
        startArrivalRef.current?.(ar, j);
        return;
      }
      if (ar) {
        queued.current = ar;
        keepArrive(j, ar);
        setScene(null);
        setPhase("map");
        return;
      }
      if (liveRef.current && arriveOn.current && arriveOn.current === j.at && phaseRef.current !== "map") return; // 도착 장면이 도는 중 — 값만
      // 📌 12/30 프롤로그가 떠 있는 동안 온 답(바탕에서 읽던 것과 들어오며 읽은 것이 겹침)은 값만 바꾸고 화면은 그대로 — 찍던 글이 처음으로 돌아가거나 걷히지 않게
      if (phaseRef.current === "prologue" && liveRef.current) return;
      // 프롤로그 — 아직 안 봤고 진행 중인 일이 없으면 처음 한 번(바탕일 때는 들어올 때 다시 읽으며 띄운다)
      //   시작 영상에서 넘어온 길(fromFilm)이면 이미 본 사람도 한 번 더(다시 적어도 서버 값은 그대로) · 영상이 걷힐 때까지 첫 글자를 잠깐 기다린다(wait)
      const fromFilm = introRef.current && liveRef.current;
      if ((j.prologue || fromFilm) && liveRef.current && !j.landing && !j.pending && !j.travel) {
        const n = nodeOf(j, j.at);
        setScene({ key: j.at, name: n?.name || "", first: false, risen: true, flash: false, prologue: true });
        setPro({ line: 0, typed: reduced() ? EXPLORE_PROLOGUE.lines[0].length : 0, replay: false, wait: fromFilm ? 520 : 0 });
        phaseRef.current = "prologue";
        setPhase("prologue");
        return;
      }
      // 기체를 아직 안 골랐으면(프롤로그를 예전에 본 사람) — 진행 중인 일이 없을 때 고르기 창
      if (!j.craft && liveRef.current && !j.landing && !j.pending && !j.travel) setCraftPick((c) => c || { sel: "silver", first: true });
      if (j.landing) {
        setEv(j.pending || null);
        setScene({ key: j.landing.node, name: j.landing.name, first: true, risen: true, flash: false });
        carry.current = { rows: [], records: [], first: true, name: j.landing.name };
        // 이야기를 아직 못 봤으면(바탕에서 도착 · 새로고침) 이야기부터
        if (EXPLORE_STORY[j.landing.node] && !storySeen(j.landing.node)) {
          storyNext.current = () => {
            setLand({ picked: null, scanning: false, result: null });
            setPhase("land");
          };
          setTyped(0);
          setPhase("story");
        } else {
          setLand({ picked: null, scanning: false, result: null });
          setPhase("land");
        }
      } else if (j.pending) {
        setEv(j.pending);
        setScene({ key: j.pending.node, name: j.pending.name, first: false, risen: true, flash: false });
        setTyped(0);
        setFocusIdx(0);
        setPicked(null);
        carry.current = { rows: [], records: [], first: false, name: j.pending.name };
        setPhase("event");
      } else {
        setPhase("map");
      }
    } catch (e) {
      setFailed(e?.message || "불러오기 실패");
    } finally {
      // 시작 영상에서 넘어온 길 — 들어와서 읽은 답이 왔다: 영상을 걷으라고 알린다. 제대로 읽었을 때만 표시를 내린다(못 읽었으면 「다시 시도」 때 프롤로그부터)
      if (introRef.current && liveRef.current) {
        if (ok) introRef.current = false;
        onIntroRef.current?.(ok);
      }
    }
  }, []);
  const load = useCallback(() => {
    if (!loading.current) loading.current = loadNow().finally(() => { loading.current = null; });
    return loading.current;
  }, [loadNow]);
  useEffect(() => {
    if (!open) return undefined;
    load(); // 창은 열 때마다 새로 올라온다(app/level/page.js) — 값을 비울 필요가 없다
    return () => {
      cancelAnimationFrame(panRaf.current);
      cancelAnimationFrame(flyRaf.current);
    };
  }, [open, load]);
  // stage — 바탕으로 오래 떠 있으므로 들어갈 때마다 새로 읽는다(그사이 출석 · 음성으로 연료가 찼을 수 있다)
  const wasActive = useRef(false);
  useEffect(() => {
    if (stage && open && active && !wasActive.current) load();
  }, [stage, open, active, load]);

  // 지도가 그려지면 내 자리로 — stage 평소엔 배를 오른쪽 아래 쪽에(바탕), 들어갈 땐 배로 천천히, 나올 땐 거꾸로
  const here = view ? byKey[view.at] : null;
  const camKey = useRef("");
  useEffect(() => {
    if (!open || !here || (phase !== "map" && live)) return;
    const turned = wasActive.current !== active;
    wasActive.current = active;
    // 항행 중이면 배는 항로 위(진행만큼), 화면도 배를 따라간다
    const pos = travelPos(view);
    if (pos) placeShip(pos.x, pos.y, pos.dir, flameRow(view.travel.mode, false));
    else {
      const [hx, hy] = hoverOf(here);
      placeShip(hx, hy, 14, 0);
    }
    // 같은 자리 · 같은 화면에서 값만 새로 읽힌 때(들어가며 다시 불러오기 등)는 카메라를 건드리지 않는다 — 움직이던 카메라가 툭 끊기지 않게
    const key = `${pos ? `t:${view.travel.to}:${view.travel.startAt}` : here.key}|${VW}x${VH}`;
    if (!turned && camKey.current === key) return;
    camKey.current = key;
    const fx0 = pos ? pos.x : here.x, fy0 = pos ? pos.y : here.y;
    if (stage && !active) panTo(fx0 - VW * STAGE_REST[0], fy0 - VH * STAGE_REST[1], turned, 700);
    else centerOn(fx0, fy0, stage && turned, 760, stage && turned ? 120 : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, here, phase, live, centerOn, panTo, placeShip, stage, active, VW, VH, view]);

  // 항행 중 — 1초마다 배 자리 · 남은 시간을 새로 그리고, 도착 시각이 되면 다시 읽어 도착 처리(서버)
  const arrivingRef = useRef(false);
  useEffect(() => {
    if (!open || !view?.travel) return undefined;
    const upd = () => {
      const v = viewRef.current, pos = travelPos(v);
      if (pos && phase === "map") placeShip(pos.x, pos.y, pos.dir, flameRow(v.travel.mode, Math.floor(Date.now() / 250) % 2));
      setTick((t) => t + 1);
      if (v?.travel && nowS() >= v.travel.endAt && !arrivingRef.current && liveRef.current) {
        arrivingRef.current = true;
        load().finally(() => {
          arrivingRef.current = false;
        });
      }
    };
    upd();
    const id = setInterval(upd, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, view?.travel, phase, placeShip, load, live]);

  // ── 항로 — 📌 2026-11-07 운영자 A 「빛의 항로」 합격(점선 도트 · 숫자 상자 반려 "디자인 좀 그렇다 · 굳이 숫자 표기 해야해?")
  //    매끈한 선: 갈 수 있는 길은 밝은 선 + 지금 자리에서 바깥으로 흐르는 빛 점(고른 길은 더 밝고 빠르게), 다녀온 길은 시안, 먼 길은 옅은 점선.
  //    연료 숫자는 지도에 쓰지 않는다 — 고르면 아래 칸에 「연료 N」
  const routePaths = useMemo(() => {
    if (!view || !stage) return [];
    return view.edges.map((e) => {
      const a = byKey[e.a], b = byKey[e.b];
      if (!a || !b) return null;
      const pts = [];
      for (let i = 0; i <= 96; i++) {
        const [x, y] = routePoint(a, b, i / 96);
        if (hyp2(x - a.x, y - a.y) < a.r + 7 || hyp2(x - b.x, y - b.y) < b.r + 7) continue;
        pts.push(`${(x * C).toFixed(1)} ${(y * C).toFixed(1)}`);
      }
      if (pts.length < 2) return null;
      // 흐르는 방향 — 지금 자리 → 바깥
      if (e.b === view.at) pts.reverse();
      return { key: `${e.a}-${e.b}`, kind: e.kind, d: `M${pts.join(" L")}`, to: e.a === view.at ? e.b : e.b === view.at ? e.a : null };
    }).filter(Boolean);
  }, [view, byKey, stage]);

  // ── 끌어서 지도 보기(stage — 창은 ExplorePhoneMap) ──
  // 📌 2026-11-07 운영자 "화면도 자유롭게 이동이 가능하게" — 끌기 + 놓으면 미끄러짐(관성) · 휠 / 트랙패드 · 방향키(WASD) · 작은 지도 누르기
  const glideRaf = useRef(0);
  const onPointerDown = (e) => {
    if ((help === "bgm" || help === "tools" || (help === "fuel" && !stage)) && !e.target.closest?.("[data-pop]")) { setHelp(null); setWarpOpen(false); } // 음악 · 연습 도구 칸 바깥을 누르면 닫힘
    if (!stage || phase !== "map" || !live || tab !== "map") return;
    dragRef.current = { x: e.clientX, y: e.clientY, cx: camRef.current.x, cy: camRef.current.y, moved: false, vx: 0, vy: 0, lx: e.clientX, ly: e.clientY, lt: performance.now() };
    cancelAnimationFrame(panRaf.current);
    cancelAnimationFrame(glideRaf.current);
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d || d.ended) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 7) return;
    d.moved = true;
    const now = performance.now(), dt = Math.max(1, now - d.lt);
    // 손 빠르기(칸 / ms) — 최근 움직임에 무게
    d.vx = d.vx * 0.6 + (-(e.clientX - d.lx) / C / dt) * 0.4;
    d.vy = d.vy * 0.6 + (-(e.clientY - d.ly) / C / dt) * 0.4;
    d.lx = e.clientX; d.ly = e.clientY; d.lt = now;
    setCam(d.cx - dx / C, d.cy - dy / C);
  };
  const onPointerUp = () => {
    const d = dragRef.current;
    dragRef.current = d?.moved ? { moved: true, ended: true } : null;
    if (!d?.moved) return;
    setTimeout(() => { if (dragRef.current?.ended) dragRef.current = null; }, 0);
    // 놓은 뒤 미끄러짐 — 멈춘 채 놓았으면(마지막 움직임이 오래전) 미끄러지지 않는다
    if (reduced() || performance.now() - d.lt > 90) return;
    let vx = d.vx * 16, vy = d.vy * 16; // 칸 / 프레임
    const step = () => {
      vx *= 0.92; vy *= 0.92;
      if (Math.hypot(vx, vy) < 0.05) return;
      setCam(camRef.current.x + vx, camRef.current.y + vy);
      glideRaf.current = requestAnimationFrame(step);
    };
    glideRaf.current = requestAnimationFrame(step);
  };
  // 휠 · 트랙패드 — 세로 휠은 위아래, Shift + 휠 · 가로 쓸기는 옆으로
  const boxRef = useRef(null);
  useEffect(() => {
    const el = boxRef.current;
    if (!stage || !el || !live || phase !== "map" || tab !== "map") return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      cancelAnimationFrame(panRaf.current);
      cancelAnimationFrame(glideRaf.current);
      const k = e.deltaMode === 1 ? 16 : 1;
      const dx = (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * k, dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY * k;
      setCam(camRef.current.x + dx / C, camRef.current.y + dy / C);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [stage, live, phase, setCam, open, mounted, tab]);
  // 방향키 · WASD — 누르고 있는 동안 흐른다
  useEffect(() => {
    if (!stage || !open || !live || phase !== "map" || tab !== "map") return undefined;
    const held = new Set();
    let raf = 0;
    const KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1], A: [-1, 0], D: [1, 0], W: [0, -1], S: [0, 1] };
    const tick = () => {
      let x = 0, y = 0;
      for (const k of held) { x += KEYS[k][0]; y += KEYS[k][1]; }
      if (x || y) setCam(camRef.current.x + x * 5, camRef.current.y + y * 5);
      raf = held.size ? requestAnimationFrame(tick) : 0;
    };
    const down = (e) => {
      if (!KEYS[e.key] || e.target?.closest?.("input, textarea, [contenteditable], [role=slider]")) return;
      e.preventDefault();
      cancelAnimationFrame(panRaf.current);
      cancelAnimationFrame(glideRaf.current);
      if (!held.has(e.key)) { held.add(e.key); if (!raf) raf = requestAnimationFrame(tick); }
    };
    const up = (e) => held.delete(e.key);
    const blur = () => held.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, [stage, open, live, phase, setCam, tab]);

  // 맨 위 탭 바꾸기 · 탐구에서 「지도에서 보기」
  const switchTab = (k) => {
    if (!stage && k === "map" && tab === "map" && phase === "map") { sfx.pick(); if (sel) return setSel(null); return mapRef.current?.home(); } // 창 — 「지도」를 또 누르면 내 자리로
    if (k === tab || phase !== "map" || (k === "orbit" && view?.travel)) return undefined;
    sfx.pick();
    if (!stage) { setInfoOpen(false); setLvOpen(false); }
    setHelp(null);
    setNotice("");
    if (k === "atlas") setAtlasSel(sel || view?.at || null);
    setTab(k);
    return undefined;
  };
  const showOnMap = (n) => {
    setTab("map");
    sfx.pick();
    cancelAnimationFrame(glideRaf.current);
    if (n.key === view?.at) {
      setSel(null);
      centerOn(n.x, n.y, true, 560);
    } else {
      setSel(n.key);
      if (!stage) return; // 창 — 고른 곳으로 옮기는 건 ExplorePhoneMap
      if (here && n.open) centerOn((here.x + n.x) / 2, (here.y + n.y) / 2, true, 560);
      else centerOn(n.x, n.y, true, 560);
    }
  };

  const pick = (n) => {
    if (dragRef.current?.moved || phase !== "map" || view?.travel) return; // 항행 중엔 고르지 않는다(아래 칸이 항행 칸)
    setHelp(null);
    if (sel === n.key) return setSel(null);
    if (n.key === view?.at) {
      sfx.pick();
      setSel(null);
      setTab("orbit");
      return undefined;
    }
    sfx.pick();
    setNotice("");
    setSel(n.key);
    setMode("base");
    if (!stage) return undefined;
    // 위 탭(~80px) · 아래 목적지 칸(~175px)을 뺀 빈 띠 가운데에 오게 — 화면 가운데보다 조금 위.
    // 지금 자리와 목적지가 그 띠에 같이 들어가면 둘의 가운데, 너무 멀면 목적지를 띠 가운데로(목적지가 탭 · 칸에 가리지 않게)
    const up = Math.round(46 / C), bandH = box.H - 255;
    const fits = here && Math.abs(n.y - here.y) * C < bandH - 140 && Math.abs(n.x - here.x) * C < box.W - 260;
    if (here && n.open && fits) centerOn((here.x + n.x) / 2, (here.y + n.y) / 2 + up, true);
    else centerOn(n.x, n.y + up, true);
    return undefined;
  };

  // 창(폰 · 폴드) 지도에서 누른 행성 — 항행 중이거나 안개 속이면 그쪽을 비추기만, 아니면 고르기
  const pickPhone = (k) => {
    const n = byKey[k];
    if (!n || phase !== "map") return;
    if (view.travel || (k !== view.at && !n.seen && !n.open && !n.lock)) {
      sfx.pick();
      mapRef.current?.look(k);
      setSel(null);
    } else pick(n);
  };

  // ── 보상 화면 ──
  // 📌 11/8 운영자 "탐사 보상 UI 좀 수정해" → 시안 A · C 둘 다 합격 · "탐사 시에는 1번 이미지 · 첫 도착 시에는 2번 이미지 · 2번 확인 버튼 중앙"
  //    첫 도착(이야기 · 탐사 지점 · 사건까지 한 묶음) = C 보상 카드, 다시 하는 탐사 · 사건 = A 탐사 보고 판. 상자 그림 · 빛줄기는 걷었다
  //    줄 = { kind, label, src: first | scan | event | record, bonus, need }
  const showReward = useCallback((rows, records, v, info = {}) => {
    const rec = records.flatMap((r) => (r.rewards?.length ? r.rewards.map((x) => ({ ...x, src: "record", need: r.need })) : [{ kind: "record", label: `${r.need}곳 달성`, src: "record", need: r.need }]));
    const all = [...rows, ...rec], first = carry.current.first;
    setReward({ style: first ? "cards" : "report", head: info.head || "", title: info.title || "", note: info.note || "", rows: all, count: v.count, total: v.total, first, opened: reduced(), shown: reduced() ? all.length : 0, planet: info.planet || null });
    setPhase("reward");
    onBalance?.();
  }, [onBalance]);
  const toMap = useCallback(() => {
    setScene(null);
    setEv(null);
    setReward(null);
    setSel(null);
    setTab(homeTab);
    setPhase("map");
  }, [homeTab]);

  // ── 출발 — 📌 11/7 운영자 "실제 도착 시간 · 기본 / 초고속(연료 더)" ──
  //    서버가 연료를 빼고 도착 예정 시각을 적는다. 화면은 배가 행성 곁에서 항로 위로 떠오르는 것만(1.4초) 보여 주고, 그 뒤로는 실제 시간만큼 항로 위를 간다
  const depart = async () => {
    const b = byKey[sel];
    if (!b?.open || !here || phase !== "map" || view?.travel) return;
    const m = hyperBlocked(b.key, view.planetRules) ? "base" : mode;
    const plan = routePlan({ from: view.at, to: b.key, cost: b.cost, mode: m, rules: view.travelRules, weather: view.weather || {}, R: view.planetRules, timePct: view.craftTimePct || 100 });
    if (view.fuel < plan.fuel) {
      sfx.bad();
      return;
    }
    setPhase("fly");
    sfx.go();
    try {
      const r = await fetch("/api/explore/move", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ to: b.key, mode: m }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.ok) throw new Error(j?.error || "출발 실패");
      const v = j.view;
      if (typeof v.now === "number") clockOff.current = v.now - Date.now();
      setFuelFlash(viewRef.current?.fuel ?? null);
      setTimeout(() => setFuelFlash(null), 600);
      setView(v);
      setFuelShown(v.fuel);
      setSel(null);
      if (!reduced()) sfx.engine(1.6);
      const pos = travelPos(v);
      if (!stage) await mapRef.current?.launch(v); // 창 — 배가 떠오르는 장면은 ExplorePhoneMap
      else if (pos && !reduced()) {
        const [hx, hy] = hoverOf(pos.a), t0 = performance.now(), ms = 1400, cs = { ...camRef.current }, end = { x: pos.x - VW / 2, y: pos.y - VH / 2 + 6 };
        await new Promise((resolve) => {
          const step = (now) => {
            const k = ease((now - t0) / ms);
            placeShip(hx + (pos.x - hx) * k, hy + (pos.y - hy) * k, pos.dir, flameRow(v.travel?.mode, Math.floor(now / 90) % 2));
            setCam(cs.x + (end.x - cs.x) * k, cs.y + (end.y - cs.y) * k);
            if (k < 1) flyRaf.current = requestAnimationFrame(step);
            else resolve();
          };
          flyRaf.current = requestAnimationFrame(step);
        });
      }
      setPhase("map");
    } catch (e) {
      sfx.bad();
      setNotice(e?.message || "출발 실패");
      setFuelShown(viewRef.current?.fuel ?? null);
      setPhase("map");
    }
  };

  // ── 항행 중 초고속 전환(12/30 운영자 "항해 간에 갑자기 시간을 줄이고 싶을 수 있으니까 중간 연료 소모 가능하게도") — 연료를 더 쓰고 남은 시간만 줄인다. 배 자리 · 화면은 그대로, 불꽃만 초고속으로 ──
  const [hyperWait, setHyperWait] = useState(false);
  const goHyper = async () => {
    if (hyperWait || !view?.travel) return;
    setHyperWait(true);
    sfx.go();
    try {
      const r = await fetch("/api/explore/hyper", { method: "POST" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.ok) throw new Error(j?.error || "전환 실패");
      const v = j.view;
      if (typeof v.now === "number") clockOff.current = v.now - Date.now();
      setFuelFlash(viewRef.current?.fuel ?? null);
      setTimeout(() => setFuelFlash(null), 600);
      if (v.travel) camKey.current = `t:${v.travel.to}:${v.travel.startAt}|${VW}x${VH}`; // 보던 자리 그대로(카메라를 다시 맞추지 않게)
      setView(v);
      setFuelShown(v.fuel);
      setToast("초고속 항행으로 전환했습니다.");
      if (!reduced()) sfx.engine(1.6);
    } catch (e) {
      sfx.bad();
      setNotice(e?.message || "전환 실패");
    }
    setHyperWait(false);
  };

  // ── 도착 — 도착 시각이 지나 서버가 처리한 도착(arrive)을 받으면 큰 행성 장면부터 ──
  //    📌 2026-11-07 운영자 "도착하는 애니메이션이 너무 짧게 나오잖오" — 행성이 1.6초에 걸쳐 떠오르고, 이름이 뒤따라 떠오른 뒤 다음으로(첫 도착 3.6초 · 다시 온 곳 2.6초)
  const startArrival = useCallback((ar, v) => {
    carry.current = { rows: ar.rewards || [], records: ar.records || [], first: !!ar.first, name: ar.name };
    arriveOn.current = ar.key;
    phaseRef.current = "arrive";
    keepArrive(v, null);
    setView(v);
    setFuelShown(v.fuel);
    setSel(null);
    setTab(homeTab);
    setHelp(null);
    setLand(null);
    setReward(null);
    setEv(ar.event || null);
    setScene({ key: ar.key, name: ar.name, first: !!ar.first, risen: false, flash: true });
    setPhase("arrive");
    sfx.arrive();
    requestAnimationFrame(() => requestAnimationFrame(() => setScene((s) => (s ? { ...s, risen: true } : s))));
    setTimeout(() => setScene((s) => (s ? { ...s, flash: false } : s)), 260);
    const next = () => {
      if (ar.landing) {
        setLand({ picked: null, scanning: false, result: null });
        setPhase("land");
      } else if (ar.event) {
        setTyped(0);
        setFocusIdx(0);
        setPicked(null);
        setPhase("event");
      } else if ((ar.rewards || []).length || (ar.records || []).length) {
        showReward((ar.rewards || []).map((x) => ({ ...x, src: "first" })), ar.records || [], v, { head: ar.first ? "첫 도착" : "도착", title: ar.name });
      } else {
        // 📌 11/7 운영자 "A → B → 다시 A 로 가면 왜 도착 애니메이션이 이렇게 짧은 거야?" — 다시 온 곳도 첫 도착만큼 머물고, 그대로 행성 화면에 남는다
        toMap();
      }
    };
    // 📌 첫 도착이면 행성 이야기 글상자를 먼저(11/7 운영자 "둘 다 · 첫 도착 할 때") — 「계속」을 누르면 탐사 지점으로
    const story = ar.first ? EXPLORE_STORY[ar.key] : "";
    setTimeout(() => {
      if (story) {
        storyNext.current = next;
        setTyped(0);
        setPhase("story");
      } else next();
    }, reduced() ? 300 : story ? 2800 : 4200);
  }, [showReward, toMap, homeTab]);
  useEffect(() => {
    startArrivalRef.current = startArrival;
  }, [startArrival]);
  // 이야기 글상자 「계속」
  const storyDone = () => {
    if (phase !== "story") return;
    sfx.choose();
    if (scene?.key) markStory(scene.key);
    const go = storyNext.current;
    storyNext.current = null;
    if (go) go();
    else toMap();
  };

  // ── 탐사(행성마다 하루 1번) — 행성 화면 「탐사 시작」. 서버가 탐사 지점 세 곳을 열면 첫 도착과 같은 탐사 화면으로 ──
  const scanBusy = useRef(false);
  // 화면에 보일 기다림 — ref 는 겹쳐 누르기만 막고 단추 모양은 못 바꾼다(2026-11-14 단추 흐리게)
  const [scanWait, setScanWait] = useState(false);
  const scan = async () => {
    if (!view?.canScan || phase !== "map" || scanBusy.current) return;
    scanBusy.current = true;
    setScanWait(true);
    sfx.choose();
    try {
      const r = await fetch("/api/explore/scan", { method: "POST" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.ok) throw new Error(j?.error || "처리 실패");
      const v = j.view, n = nodeOf(v, v.at);
      setView(v);
      setFuelShown(v.fuel);
      carry.current = { rows: [], records: [], first: false, name: n?.name || "" };
      setEv(null);
      setScene({ key: v.at, name: n?.name || "", first: false, risen: true, flash: false });
      setLand({ picked: null, scanning: false, result: null });
      setPhase("land");
    } catch (e) {
      sfx.bad();
      setNotice(e?.message || "처리 실패");
    } finally {
      scanBusy.current = false;
      setScanWait(false);
    }
  };

  // ── 연습 도구(연습 모드 — 관리자 연습 문서만) — 📌 11/7 운영자 "연습 모드니까 좀 편리 기능 좀 만들어봐" ──
  const testTool = async (action, to) => {
    setHelp(null);
    setWarpOpen(false);
    sfx.choose();
    try {
      const r = await fetch("/api/explore/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, to }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.ok) throw new Error(j?.error || "처리 실패");
      const msg = { fill: "연료를 채웠습니다.", reset: "처음부터 다시 시작합니다.", bonus: view?.showBonus ? "보너스 자리 보기를 껐습니다." : "보너스 자리 보기를 켰습니다.", event: "사건을 받았습니다." }[action] || "";
      if (action === "reset" || action === "warp" || action === "event") {
        setScene(null);
        setLand(null);
        setEv(null);
        setReward(null);
        setSel(null);
        setTab(homeTab);
        if (action === "reset") camKey.current = "";
      }
      await load();
      if (msg) setToast(msg);
    } catch (e) {
      sfx.bad();
      setNotice(e?.message || "처리 실패");
    }
  };

  // ── 탐사 지점 고르기 — 고르면 광선이 날아가고(1.1초) 서버가 결과를 준다. 놓쳤으면 보너스가 있던 자리도 보여 준다 ──
  const pickSpot = async (i) => {
    if (phase !== "land" || !land || land.picked != null) return;
    setLand({ picked: i, scanning: true, result: null });
    sfx.scan();
    const t0 = performance.now();
    try {
      const r = await fetch("/api/explore/land", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ spot: i }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.ok) throw new Error(j?.error || "처리 실패");
      await new Promise((res) => setTimeout(res, Math.max(0, (reduced() ? 0 : 1100) - (performance.now() - t0))));
      setView(j.view);
      setFuelShown(j.view.fuel);
      setLand({ picked: i, scanning: false, result: j.result });
      if (j.result.hit) sfx.found(); else sfx.row();
      if (j.result.corona) setToast("코로나 조각 +1");
      // 보너스 줄 — 맞혔으면 마지막 줄(서버가 기본 보상 뒤에 붙인다)
      const got = j.result.rewards || [];
      const ex = (j.result.extra || []).flatMap((g) => (g.rewards || []).map((x) => ({ ...x, src: "extra", sub: g.title })));
      carry.current = { ...carry.current, rows: [...got.map((x, k) => ({ ...x, src: j.result.again ? "scan" : "first", bonus: !!j.result.hit && k === got.length - 1 && x.label === j.result.bonus })), ...ex], planet: { node: j.result.node, mastery: j.result.mastery || null, frag: j.result.frag || null, finale: !!j.result.finale } };
      setTimeout(() => {
        setLand(null);
        setHoverSpot(null);
        if (ev) {
          setTyped(0);
          setFocusIdx(0);
          setPicked(null);
          setPhase("event");
        } else showReward(carry.current.rows, carry.current.records, j.view, j.result.again ? { head: "탐사 보고", title: `${carry.current.name} 탐사`, planet: carry.current.planet } : { head: "첫 도착", title: carry.current.name, planet: carry.current.planet });
      }, reduced() ? 400 : 1900);
    } catch (e) {
      sfx.bad();
      setLand({ picked: null, scanning: false, result: null });
      setNotice(e?.message || "처리 실패");
    }
  };

  // ── 프롤로그 — 한 줄씩 찍고(줄 사이 쉼), 누르면 지금 줄을 다 보이거나 다음 줄로. 끝(출항 · 건너뛰기)이면 봤다고 적고 행성 화면으로 ──
  const PRO = EXPLORE_PROLOGUE.lines;
  const startPrologue = (replay = false) => {
    const v = viewRef.current, n = nodeOf(v, v?.at);
    setSel(null);
    setHelp(null);
    setTab(homeTab);
    setScene({ key: v?.at || "base", name: n?.name || "", first: false, risen: true, flash: false, prologue: true });
    setPro({ line: reduced() ? PRO.length - 1 : 0, typed: reduced() ? PRO[PRO.length - 1].length : 0, replay });
    setPhase("prologue");
    sfx.choose();
  };
  const proDone = !!pro && pro.line >= PRO.length - 1 && pro.typed >= PRO[PRO.length - 1].length;
  const finishPrologue = () => {
    if (phase !== "prologue") return;
    if (!pro?.replay) {
      fetch("/api/explore/prologue", { method: "POST" }).catch(() => {});
      setView((v) => (v ? { ...v, prologue: false } : v));
    }
    sfx.choose();
    const firstPick = !pro?.replay && !viewRef.current?.craft;
    setPro(null);
    setScene(null);
    setTab(homeTab);
    setPhase("map");
    if (firstPick) setCraftPick({ sel: "silver", first: true });
  };
  // ── 기체 고르기 · 바꾸기(11/15) — 처음(프롤로그 뒤)은 어디서나, 그 뒤는 초승 정거장에서만(서버가 다시 판정) ──
  const startBoss = async () => {
    if (bossBusy || bossRun) return;
    setBossBusy(true);
    sfx.go();
    try {
      const r = await fetch("/api/explore/boss", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "start" }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.ok) throw new Error(j?.error || "도전하지 못했습니다.");
      setView(j.view);
      setFuelShown(j.view.fuel);
      setHelp(null);
      bossLast.current = null;
      setBossRun(j.run);
    } catch (e) {
      sfx.bad();
      setNotice(e?.message || "도전하지 못했습니다.");
    }
    setBossBusy(false);
  };
  const endBoss = async ({ cleared, won, corona }) => {
    if (bossRun?.practice) return { practice: true }; // 연습 — 서버 기록 없음
    try {
      const r = await fetch("/api/explore/boss", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "end", id: bossRun?.id, cleared, won, corona }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.ok) throw new Error(j?.error || "기록하지 못했습니다.");
      setView(j.view);
      setFuelShown(j.view.fuel);
      bossLast.current = j.result;
      onBalance?.();
      return j.result;
    } catch (e) {
      return { error: e?.message || "기록하지 못했습니다." };
    }
  };
  // 격추 → 「이 단계부터 다시」(11/17) — 닫힌 뒤 바로 다시 도전(연습은 연습으로)
  const retryRef = useRef(null);
  const closeBoss = (over, opt) => {
    const practice = !!bossRun?.practice;
    if (opt?.retry) retryRef.current = { practice, from: Math.max(1, Math.min(5, bossRun?.from || 1)) }; // 11/19 죽으면 처음부터(연습은 연습 시작 단계부터)
    setBossRun(null);
    if (practice) return;
    const res = bossLast.current;
    if (over?.won && res?.won) setEnding({ kind: res.ending === "true" ? "true" : "door", rewards: [...(res.rewards || []), ...(res.trueRewards || [])].map((x) => x.label), order: res.order || 0, replay: !!res.replay });
  };
  // 📌 11/16 관리 도구 「문지기 연습」 — 어느 행성에서든 바로 보스전(연료 · 서버 기록 · 보상 없음, 코로나 조각 3)
  //    12/30 단추는 LEVEL 화면(app/level/page.js)이 계정 메뉴에 올린다 — 항해 안에선 계정 메뉴가 가려져 누를 수 없었음. 누르면 항해가 열리고 bossAsk { from, show } 로 넘어온다
  const practiceBoss = (from, again = false, show = null) => {
    if (bossRun) throw new Error("이미 전투 중입니다.");
    if (!viewRef.current) throw new Error("항해를 불러오는 중입니다.");
    setHelp(null);
    bossLast.current = null;
    setBossRun({ id: null, from, corona: 3, replay: false, practice: true, again, show });
    return show ? "엔딩을 틉니다." : "문지기 연습을 시작했습니다.";
  };
  useEffect(() => {
    if (bossRun || !retryRef.current) return;
    const r = retryRef.current; retryRef.current = null;
    if (r.practice) practiceBoss(r.from, true); else startBoss();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bossRun]);
  useEffect(() => {
    if (!bossAsk || !live || !view || bossRun) return;
    onBossAsk?.();
    practiceBoss(bossAsk.from, !!bossAsk.show, bossAsk.show);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bossAsk, live, view, bossRun]);
  const openCraft = () => {
    const v = viewRef.current;
    if (!v) return;
    if (!v.craftSwitch) {
      // 안내라서 오류(붉은 줄)가 아니라 보통 알림(11/15 기체 칸 시안)
      sfx.pick();
      setToast("기체는 초승 정거장에서 바꿀 수 있습니다.");
      return;
    }
    sfx.choose();
    setHelp(null);
    setCraftPick({ sel: craftKey(v.craft), first: false });
  };
  const confirmCraft = async () => {
    if (!craftPick || craftBusy) return;
    const pick = craftPick.sel;
    if (viewRef.current?.craft === pick) {
      sfx.choose();
      setCraftPick(null);
      return;
    }
    setCraftBusy(true);
    try {
      const r = await fetch("/api/explore/craft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ craft: pick }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.ok) throw new Error(j?.error || "기체를 고르지 못했습니다.");
      setView(j.view);
      sfx.found();
      setToast(craftPick.first ? `${j.result.name}로 출항합니다` : `${j.result.name}로 바꿨습니다`);
      setCraftPick(null);
    } catch (e) {
      sfx.bad();
      setNotice(e?.message || "기체를 고르지 못했습니다.");
    }
    setCraftBusy(false);
  };
  // ── 첫 안내(11/15 코치마크) — 기체를 고른 뒤 처음 화면(행성 화면)에서 한 번. 끝내거나 건너뛰면 서버에 적는다 ──
  //    guide { i } 지금 단계 · gHole { i, r } 그 단계 구멍(못 찾으면 r null → 판만 가운데) · gPos 판 자리 + 이음 선
  const [guide, setGuide] = useState(null);
  const [gHole, setGHole] = useState(null);
  const [gPos, setGPos] = useState(null);
  const guideCard = useRef(null);
  const guideKind = stage ? "stage" : "win";
  const sideW = !stage && phoneLay(box.W, box.H).side;
  const gSteps = view ? guideSteps(!stage, view, byKey.base?.name || "초승 정거장", sideW) : [];
  const guideReady = live && !!view && phase === "map" && !craftPick && !!view.craft && !view.prologue && !view.travel && !view.pending && !view.landing && !!view.guide && !view.guide[guideKind] && tab === homeTab && !sel;
  useEffect(() => {
    if (!guideReady || guide) return undefined;
    // stage 는 머리 칸이 들어온 뒤(explore-hud .68s + .32s)
    const id = setTimeout(() => setGuide({ i: 0 }), stage ? 1100 : 600);
    return () => clearTimeout(id);
  }, [guideReady, guide, stage]);
  // 항해를 닫으면 처음부터(본 기록은 끝내거나 건너뛸 때만 적는다)
  useEffect(() => {
    if (!live) setGuide(null);
  }, [live]);
  // 구멍 재기 — 칸이 들어오는 움직임(explore-in · 머리 칸 · 지도 옮김)이 끝날 때까지 몇 번 더 잰다
  useEffect(() => {
    if (!guide) return undefined;
    const i = guide.i, st = guideSteps(!stage, viewRef.current || {}, "", sideW)[i];
    const measure = () => {
      const root = boxRef.current;
      if (!root || !st) return;
      const els = [...root.querySelectorAll(`[data-coach="${st.k}"]`)].filter((el) => el.getClientRects().length);
      if (!els.length) return setGHole((o) => (o?.i === i && o.r ? o : { i, r: null }));
      const b = root.getBoundingClientRect();
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const el of els) {
        const r = el.getBoundingClientRect();
        x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom);
      }
      const k = fitScale(root); // 줄인 창(lib/windowFit)이면 창 안 px 로
      let h = { x: (x0 - b.left) / k, y: (y0 - b.top) / k, w: (x1 - x0) / k, h: (y1 - y0) / k };
      if (st.minW && h.w < st.minW) h = { ...h, x: h.x + h.w / 2 - st.minW / 2, w: st.minW };
      const r = { x: Math.round(h.x), y: Math.round(h.y), w: Math.round(h.w), h: Math.round(h.h) };
      setGHole((o) => (o?.i === i && o.r && o.r.x === r.x && o.r.y === r.y && o.r.w === r.w && o.r.h === r.h ? o : { i, r }));
    };
    const ts = [0, 140, 380, 760, 1200].map((ms) => setTimeout(measure, ms));
    return () => ts.forEach(clearTimeout);
  }, [guide, stage, sideW, box.W, box.H, tab, sel]);
  // 판 자리 — 구멍 아래 · 위 · 오른쪽, 화면 밖으로 안 나가게 + 판에서 구멍으로 짧은 선 하나
  useLayoutEffect(() => {
    const el = guideCard.current;
    if (!guide || !el || gHole?.i !== guide.i) return;
    const st = guideSteps(!stage, viewRef.current || {}, "", sideW)[guide.i];
    const { W: bw, H: bh } = box, BW = el.offsetWidth, ch = el.offsetHeight, gap = 14;
    if (!gHole.r || !st) return setGPos({ x: Math.round((bw - BW) / 2), y: Math.round((bh - ch) / 2), line: null });
    const p = st.pad, x = gHole.r.x - p, y = gHole.r.y - p, w = gHole.r.w + p * 2, h = gHole.r.h + p * 2;
    const beside = st.at === "right" || st.at === "left";
    let cx = st.at === "right" ? x + w + gap : st.at === "left" ? x - gap - BW : x + w / 2 - BW / 2;
    let cy = beside ? y + h / 2 - ch / 2 : st.at === "above" ? y - gap - ch : y + h + gap;
    cx = Math.round(Math.max(17, Math.min(bw - 17 - BW, cx)));
    cy = Math.round(Math.max(17, Math.min(bh - 17 - ch, cy)));
    const ax = st.at === "right" ? cx : st.at === "left" ? cx + BW : Math.max(cx + 20, Math.min(cx + BW - 20, x + w / 2));
    const ay = st.at === "below" ? cy : st.at === "above" ? cy + ch : Math.max(cy + 16, Math.min(cy + ch - 16, y + h / 2));
    const bx = st.at === "right" ? x + w : st.at === "left" ? x : ax, by = st.at === "below" ? y + h : st.at === "above" ? y : ay;
    const line = Math.abs(bx - ax) + Math.abs(by - ay) > 2 ? { ax, ay, bx, by } : null;
    setGPos((o) => (o && o.x === cx && o.y === cy && o.i === guide.i ? o : { i: guide.i, x: cx, y: cy, line }));
  }, [guide, gHole, box, stage, sideW]);
  const endGuide = (done) => {
    if (done) sfx.choose();
    else sfx.pick();
    fetch("/api/explore/guide", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: guideKind }) }).catch(() => {});
    setView((v) => (v ? { ...v, guide: { ...(v.guide || {}), [guideKind]: true } } : v));
    setGuide(null);
    setGHole(null);
    setGPos(null);
  };
  const nextGuide = () => {
    if (!guide) return;
    const i = guide.i + 1, st = gSteps[i];
    if (!st) return endGuide(true);
    if (st.depart) {
      // 지도로 넘어가 가장 가까운 갈 곳을 골라 둔다(안내가 끝나면 그대로 출발할 수 있게)
      const v = viewRef.current, n = (v?.nodes || []).filter((x) => x.open).sort((a, b) => (a.cost ?? 99) - (b.cost ?? 99))[0];
      if (!n) return endGuide(true);
      setHelp(null);
      setNotice("");
      setTab("map");
      setSel(n.key);
      setMode("base");
      cancelAnimationFrame(glideRaf.current);
      if (stage && here) centerOn((here.x + n.x) / 2, (here.y + n.y) / 2, true, 560);
    }
    sfx.pick();
    setGHole(null);
    setGPos(null);
    setGuide({ i });
  };
  const proAdvance = () => {
    if (!pro || proDone) return;
    const l = PRO[pro.line];
    if (pro.typed < l.length) setPro({ ...pro, typed: l.length });
    else setPro({ ...pro, line: pro.line + 1, typed: 0 });
  };
  useEffect(() => {
    if (phase !== "prologue" || !pro) return undefined;
    const l = PRO[pro.line];
    if (!l) return undefined;
    // 시작 영상이 걷히는 동안은 찍지 않는다(load 의 wait)
    if (pro.wait) {
      const id = setTimeout(() => setPro((p) => (p ? { ...p, wait: 0 } : p)), pro.wait);
      return () => clearTimeout(id);
    }
    if (pro.typed < l.length) {
      const id = setTimeout(() => {
        setPro((p) => (p ? { ...p, typed: p.typed + 1 } : p));
        if (pro.typed % 3 === 0) sfx.type();
      }, 34);
      return () => clearTimeout(id);
    }
    if (pro.line < PRO.length - 1) {
      const id = setTimeout(() => setPro((p) => (p ? { ...p, line: p.line + 1, typed: 0 } : p)), 650);
      return () => clearTimeout(id);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, pro]);

  // ── 사건 · 이야기 글자 찍기 ──
  // 첫 도착 이야기 — 한 상자에 다 찍고 「|」 자리만 줄을 나눈다(11/8 "점 찍으면 다음으로 넘어가" = 다음 줄, 장 넘기기는 "굳이 할 필요 없는데")
  const evText = phase === "story" ? storyPages(scene?.key).join("\n") : ev?.text || "";
  useEffect(() => {
    if (phase !== "event" && phase !== "story") return undefined;
    if (reduced()) { setTyped(evText.length); return undefined; }
    if (typed >= evText.length) return undefined;
    const id = setTimeout(() => {
      setTyped((n) => n + 1);
      if (typed % 3 === 0) sfx.type();
    }, 28);
    return () => clearTimeout(id);
  }, [phase, typed, evText]);
  const typing = (phase === "event" || phase === "story") && typed < evText.length;

  const choose = useCallback(async (i) => {
    if (picked != null || phase !== "event") return;
    setPicked(i);
    sfx.choose();
    try {
      const r = await fetch("/api/explore/choose", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ choice: i }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.ok) throw new Error(j?.error || "처리 실패");
      setView(j.view);
      setFuelShown(j.view.fuel);
      const c = carry.current;
      const rows = [...c.rows, ...(j.result.rewards || []).map((x) => ({ ...x, src: "event" }))];
      if (!rows.length && !c.records.length && !j.result.text) return toMap();
      showReward(rows, c.records, j.view, c.first ? { head: "첫 도착", title: c.name, note: j.result.text || "", planet: c.planet } : { head: "사건 결과", title: j.result.text || c.name });
    } catch (e) {
      sfx.bad();
      setPicked(null);
      setNotice(e?.message || "처리 실패");
    }
    return undefined;
  }, [picked, phase, showReward, toMap]);

  // ── 보상 — 잠깐 뒤 한 장(줄)씩 ──
  useEffect(() => {
    if (phase !== "reward" || !reward || reward.opened) return undefined;
    const id = setTimeout(() => {
      setReward((x) => (x ? { ...x, opened: true } : x));
      if (reward.rows.length) sfx.chest();
    }, 300);
    return () => clearTimeout(id);
  }, [phase, reward]);
  useEffect(() => {
    if (phase !== "reward" || !reward?.opened || reward.shown >= reward.rows.length) return undefined;
    const id = setTimeout(() => {
      setReward((x) => (x ? { ...x, shown: x.shown + 1 } : x));
      sfx.row();
    }, reward.shown === 0 ? 360 : 240);
    return () => clearTimeout(id);
  }, [phase, reward]);
  const rewardDone = reward && reward.opened && reward.shown >= reward.rows.length;

  // stage 에서 나가면 보상 화면은 접는다(받은 건 이미 서버에 있다). 고르지 않은 사건은 다음에 들어오면 그대로
  useEffect(() => {
    if (stage && !active && phase === "reward") toMap();
    if (stage && !active) {
      setHelp(null);
      setSel(null);
      setNotice("");
      setTab(homeTab);
      setWarpOpen(false);
    }
  }, [stage, active, phase, toMap]);

  // ── 키보드 ──
  useEffect(() => {
    if (!open || !live) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") {
        if (bossRun) return undefined; // 보스전 중 Esc 는 보스전이 멈춤으로만 씀(11/19 Esc 두 번에 창이 닫히고 보스전이 뒤에서 이어지던 것)
        if (help) return setHelp(null);
        if (phase === "prologue") return finishPrologue();
        if ((tab === "atlas" || tab === "log") && phase === "map") return setTab(view?.travel ? "map" : homeTab);
        if (phase === "fly" || phase === "arrive") return undefined;
        onClose?.();
        return undefined;
      }
      if (phase === "event" && !typing && ev) {
        const n = ev.choices.length;
        if (e.key === "ArrowDown") { e.preventDefault(); setFocusIdx((i) => (i + 1) % n); sfx.pick(); }
        else if (e.key === "ArrowUp") { e.preventDefault(); setFocusIdx((i) => (i - 1 + n) % n); sfx.pick(); }
        else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(focusIdx); }
      } else if (phase === "event" && typing && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        setTyped(evText.length);
      } else if (phase === "prologue" && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        if (proDone) finishPrologue();
        else proAdvance();
      } else if (phase === "story" && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        if (typing) setTyped(evText.length);
        else storyDone();
      } else if (phase === "reward" && rewardDone && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        toMap();
      }
      return undefined;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, live, help, phase, typing, ev, focusIdx, choose, evText, rewardDone, toMap, onClose, tab, storyDone, pro, bossRun]);

  // 배경 음악 — 항해 화면이 떠 있는 동안만(stage 는 들어가 있을 때, 창은 열려 있을 때). 음악 단추 → 작은 칸(끄기 + 크기 10칸, 이 기기에 기억)
  //   11/7 운영자 "브금 조절 가능한 것도 만들고"
  const [bgmOff, setBgmOff] = useState(false);
  const [bgmVol, setBgmVol] = useState(7);
  useEffect(() => {
    setBgmOff(isBgmMuted());
    setBgmVol(getBgmVolume());
  }, []);
  useEffect(() => {
    if (!open || !live) return undefined; // 항해 · 보스전 동안 LEVEL 음악은 비킨다
    holdLevelBgm("explore", true);
    return () => holdLevelBgm("explore", false);
  }, [open, live]);
  useEffect(() => {
    if (!open || !live || bossOn) return undefined; // 보스전 중엔 보스 음악(BossFight)
    startBgm();
    return () => stopBgm();
  }, [open, live, bossOn]);
  const toggleBgm = () => {
    const next = !bgmOff;
    setBgmOff(next);
    setBgmMuted(next);
  };
  // 크기를 고르면 꺼져 있어도 다시 켠다
  const changeVol = (v) => {
    const n = clamp(Math.round(v), 1, BGM_STEPS);
    if (n !== bgmVol) {
      setBgmVol(n);
      setBgmVolume(n);
    }
    if (bgmOff) {
      setBgmOff(false);
      setBgmMuted(false);
    }
  };
  const volFromPointer = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    changeVol(Math.ceil(((e.clientX - r.left) / Math.max(1, r.width)) * BGM_STEPS));
  };

  // stage 로 들어오는 동안만 머리 칸이 늦게 · 위에서 내려오며 나타난다(그 뒤로는 칸이 다시 생겨도 바로)
  const [entering, setEntering] = useState(false);
  useEffect(() => {
    if (!stage || !active) {
      setEntering(false);
      return undefined;
    }
    setEntering(true);
    const t = setTimeout(() => setEntering(false), 1150);
    return () => clearTimeout(t);
  }, [stage, active]);

  // 도착 그림 미리 받기
  useEffect(() => {
    if (!open || !view) return;
    const suffix = stage ? "pc" : "m";
    for (const n of view.nodes) if (n.open) { const im = new Image(); im.src = `/explore/big/${sheetFile(n.key)}-${suffix}.png`; }
  }, [open, view, stage]);

  if (!open || (stage && !mounted)) return null;
  // win 창(폰 · 폴드 · 태블릿) · phone 장면 글자 · 여백을 폰 크기로(= win). 보스전만 실제 폭(box.phone)을 본다
  const { W, H } = box, win = !stage, phone = win;
  const L = win ? phoneLay(W, H) : null, side = !!L?.side;
  const selNode = sel ? byKey[sel] : null;
  // 장면 속 큰 행성 — 창은 폰 그림 띠(230 × 210, 반지름 62칸)를 화면에 맞는 배율로, stage 는 3배
  const bigK = win ? [4, 3, 2.5, 2].find((k) => 124 * k <= W * 0.98 && 124 * k <= H - 160) || 1.5 : C, bigR = (win ? 62 : 104) * bigK;
  const cx = win ? W / 2 : W * 0.62, cy = win ? Math.max(118 + bigR, H * 0.4) : H * 0.56;
  const bigW = (win ? 230 : 380) * bigK, bigH = (win ? 210 : 340) * bigK;
  const mw = 150, mk = mw / EXPLORE_W, mh = Math.round(EXPLORE_H * mk);
  // 창에서 기체 고르기 · 엔딩이 떠 있는 동안 — 글이 화면 폭을 다 써서 행성 이름 · 탐사 판 · 탭을 걷고 큰 행성만 뒤에 둔다
  const uiOff = win && !!(craftPick || ending);
  // 행성 화면(11/7 「행성 화면 기본」) — 지금 머무는 행성을 도착 장면과 같은 큰 그림으로. 장면(도착 · 탐사 · 사건 · 보상)이 없을 때 「행성」 탭이면(창은 ExplorePhone 이 그린다)
  const orbitOn = !win && live && !!view && phase === "map" && tab === "orbit" && !view.travel && !!here;
  const sc = scene || (orbitOn || (uiOff && here) ? { key: here.key, name: here.name, first: false, risen: true, flash: false } : null);
  const inScene = !!sc && live;
  const calm = reduced();
  // stage — 항로 · 이름 · 연료 숫자는 들어갈 때 나타나고(대시보드가 빠진 뒤), 나올 땐 바로 걷힌다
  const markFx = { opacity: live ? 1 : 0, transition: calm ? "none" : `opacity .45s ease ${active ? ".45s" : "0s"}` };
  const hudFx = entering && !calm ? { animation: "explore-hud .32s ease .68s both" } : null;
  // 탐사 지점 고르는 동안 큰 행성을 4/3 배로(그림 한 칸 3px → 4px, 도트가 고르게) — 운영자 "행성 좀 크게 볼 수 있게"(11/7). 창은 그대로, 접은 채 눕힌 낮은 화면만 2.5배(지점 셋이 안 겹치게)
  const landZoom = phase !== "land" ? 1 : win ? (L.tiny ? 2.5 / bigK : 1) : H >= 860 ? 4 / 3 : 1;
  // 확대하면 행성 위쪽이 제목 줄(위 92px)을 덮는다 — 행성 위 끝이 132px 아래로 오게 내린다(아래는 조금 잘려도 됨). 창은 제목 아래 남은 자리 가운데
  const landShift = phase !== "land" ? 0 : win ? Math.round((L.tiny ? (H + 80) / 2 : Math.max(140 + bigR, (H + 80) / 2)) - cy) : landZoom > 1 ? Math.max(0, Math.round(132 - (cy - 104 * C * landZoom))) : 0;
  // 📌 11/8 운영자 "보기 좋게" — 창이 낮으면(1440 × 900 등) 위로 솟은 부분(관측소 돔 · 망원경)이 제목 이름 줄에 닿았다.
  //    PC 도착 · 이야기 · 행성 탭에서만 솟은 끝이 이름 줄 아래 10px 로 오게 내린다(몸통 아래 끝은 화면 안에). 탐사 지점은 landShift 가 따로
  const sceneLift = !win && sc && (phase === "arrive" || phase === "story" || orbitOn) ? Math.max(0, Math.min(Math.round((orbitOn ? 120 : 92) + 28 + 10 - (cy - (SCENE_RISE[sc.key] || 104) * C)), Math.round(H - 12 - (cy + 104 * C)))) : 0;
  // 가로로 펼친 창 — 이야기 · 사건 글상자는 오른쪽, 행성과 이름은 왼쪽 반으로 비킨다
  const talkW = side ? Math.min(400, Math.round(W * 0.44)) : Math.min(560, W - 30);
  const sceneX = !win ? (sc?.prologue ? Math.round(W * 0.1) : 0) : !side ? 0 : sc?.prologue ? Math.round(W * 0.24) : phase === "story" || phase === "event" ? -Math.round((talkW + 20) / 2) : 0;
  const shipL = win ? (side ? 16 : 0) : 140, shipT = win ? 88 : Math.round(H * 0.2) - 18;
  const talkBox = side ? { right: 20, width: talkW, top: 56, bottom: 12, display: "flex", alignItems: "center" } : { left: Math.round((W - talkW) / 2), width: talkW, bottom: 18 };
  // 창 글 묶음(프롤로그 · 기체 · 엔딩)의 왼쪽 위 자리 · 폭
  const padX = Math.round(W * 0.06), padY = side ? Math.max(56, Math.round(H * 0.14)) : Math.round(H * 0.14), padW = Math.min(W - padX * 2, 520);
  // stage 게임 칸이 아래 줄(연료 · 도착 기록 · 작은 지도)과 겹치지 않는 폭인지 — 좁으면 고른 곳 칸을 한 줄 위로
  //    11/15 아래 왼쪽 판에 기체 칸(CRAFT_W)이 붙으면 그만큼 넓어야 한 줄에 둔다(예전 340 판 = 1392)
  const dockB = W >= 640 + 2 * ((canTank(view) ? HUD_W : 340) + (view?.craft ? 1 + CRAFT_W : 0) + 36) ? 20 : 96;
  const fr = view?.fuelRules || {};

  // ── 탐구(행성 도감) — 왼쪽 열두 곳 목록 · 오른쪽 지도 그림 띠를 크게(움직임 그대로) ──
  //    11/7 운영자 "탐구도 마음에 안 들어 · 행성 좀 크게 볼 수 있게" → 시안 exploremenu2 「탐구」 합격
  const atlasPage = () => {
    const cur = byKey[atlasSel] || here || view.nodes[0];
    if (!cur) return null;
    const top = 92, left = 40, listW = W >= 1280 ? 330 : 280, availH = H - top - 28;
    const rightX = left + listW + 40, rightW = W - rightX - 40;
    const S = ATLAS_SIZES.find((s) => s + 360 <= rightW && s <= availH) || 270;
    const known = cur.seen || cur.open, isHere = cur.key === view.at;
    const status = isHere ? ["현재 위치", SP.hi] : cur.seen ? ["도착 완료", SP.hi] : cur.lock ? ["미개방 지역", SP.sub] : cur.open ? ["도착 가능", SP.amber] : ["미확인 지역", SP.dim];
    const pTop = top + Math.max(0, Math.round((availH - S) / 2) - 16);
    // 📌 11/7 운영자 "지도에서는 모습 다 보이면서 왜 탐구 가면 안 보여?" — 실루엣으로 가리지 않고 지도와 같게(안 가 본 곳은 어둡게만, 움직임 그대로)
    const DIM = "brightness(.36)";
    return (
      <div style={{ position: "absolute", inset: 0, background: "rgba(7,6,20,.6)", color: "#fff", animation: calm ? "none" : "explore-in .2s ease both" }}>
        <Frame cut={14} style={{ position: "absolute", left, top, width: listW, maxHeight: availH }} inner={{ overflowY: "auto", maxHeight: availH - 2, padding: "10px 0" }}>
          {view.nodes.map((n) => {
            const on = n.key === cur.key, k2 = n.seen || n.open;
            return (
              <button key={n.key} type="button" className="explore-row" aria-current={on ? "true" : undefined} onClick={() => { if (!on) { sfx.pick(); setAtlasSel(n.key); } }} style={{ position: "relative", width: "100%", display: "flex", alignItems: "center", gap: 12, height: 56, padding: "0 16px", background: on ? "rgba(127,233,255,.14)" : "transparent", border: 0, outline: "none", cursor: on ? "default" : "pointer", textAlign: "left" }}>
                {on && <span aria-hidden style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3, background: SP.hi }} />}
                <span aria-hidden style={{ width: 46, height: 46, flexShrink: 0, backgroundImage: `url(/explore/n/${sheetFile(n.key)}.png)`, backgroundSize: sheetSize(n.key, 46, 46), backgroundRepeat: "no-repeat", imageRendering: "pixelated", filter: k2 ? "none" : DIM }} />
                <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 900, color: on ? "#fff" : n.seen ? SP.text : k2 ? SP.sub : SP.dim, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{k2 ? n.name : "미확인 지역"}</span>
                {n.key === view.at ? (
                  <span style={{ flexShrink: 0, fontSize: 12, fontWeight: 900, color: SP.hi }}>현재 위치</span>
                ) : n.seen ? (
                  <svg aria-label="도착 완료" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke={SP.hi} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M5 12l4 4 10-10" /></svg>
                ) : null}
              </button>
            );
          })}
        </Frame>
        <span key={cur.key} aria-hidden style={{ position: "absolute", left: rightX, top: pTop, width: S, height: S, backgroundImage: `url(/explore/n/${sheetFile(cur.key)}.png)`, backgroundSize: sheetSize(cur.key, S, S), backgroundRepeat: "no-repeat", imageRendering: "pixelated", filter: known ? "none" : "brightness(.5)", animation: calm ? "none" : `${sheetAnim(cur.key, `explore-sheet-s${S}`, S, (SPIN[cur.key] || 6) * 1.25)}, explore-in .3s ease` }} />
        {/* 📌 2027-01-01 제목 · 이야기 · 다섯 줄 · 단추가 늘 같은 자리 — 줄은 다섯 개 고정(없으면 「-」), 길이가 다른 칸은 Hold 로 가장 긴 지역만큼 */}
        <div style={{ position: "absolute", left: rightX + S + 30, right: 40, top, bottom: 60, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "flex-start" }}>
          {/* 이름이 이미 「미확인 지역」이면 작은 라벨은 비운다(11/8 운영자 "미확인 두 번 뜨는 것도 수정") — 자리는 남겨 다른 곳으로 넘겨도 제목이 안 움직이게 */}
          <p style={{ fontSize: 13, lineHeight: "20px", fontWeight: 900, color: status[1], letterSpacing: ".06em", visibility: !known && status[0] === "미확인 지역" ? "hidden" : "visible" }}>{status[0]}</p>
          <p style={{ marginTop: 8, fontSize: 40, fontWeight: 900, lineHeight: 1.1, wordBreak: "keep-all" }}>{known ? cur.name : "미확인 지역"}</p>
          {/* 행성 이야기 — 📌 11/7 운영자 "탐구에서 스토리 볼 수 있어야 할 거 같은데". 도착한 곳만(첫 도착 글상자와 같은 글), 아직이면 「기록 없음」 */}
          <div style={{ marginTop: 16, maxWidth: 520, fontSize: 16, fontWeight: 600, lineHeight: 1.75, color: "#c6d3f2", wordBreak: "keep-all" }}>
            <Hold list={view.nodes} cur={cur.key} render={(n) => (n.seen && EXPLORE_STORY[n.key] ? storyText(n.key) : <span style={{ color: SP.dim, fontWeight: 800 }}>기록 없음</span>)} />
          </div>
          <div style={{ marginTop: 28, display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: "14px 22px", alignItems: "start", fontSize: 15, lineHeight: "24px", fontWeight: 800 }}>
            {[
              // 행성 특성 — 📌 11/8 운영자 "행성 특성은 탐구에서도 확인 가능하게 해"(목적지 칸 · 행성 화면 정보 판과 같은 글)
              ["행성 특성", (n) => {
                const t = n.seen || n.open ? traitOf(n.key, view.planetRules) : null;
                return t?.name ? <span style={{ display: "flex", flexWrap: "wrap", columnGap: 10 }}><b style={{ color: SP.amber, fontWeight: 900 }}>{t.name}</b><span style={{ color: SP.text }}>{t.text}</span></span> : null;
              }],
              ["필요 연료", (n) => (n.open && n.key !== view.at ? <span style={{ color: view.fuel < n.cost ? SP.red : SP.hi, fontWeight: 900, ...NUM }}>{n.cost}</span> : null)],
              ["보상", (n) => (n.first && (n.first.xp > 0 || n.first.point > 0 || n.first.items?.length > 0) ? (
                <span style={{ display: "flex", flexWrap: "wrap", columnGap: 12, color: SP.amber, fontWeight: 900 }}>
                  {n.first.xp > 0 && <span>XP {n.first.xp.toLocaleString()}</span>}
                  {n.first.point > 0 && <span>빙옥 {n.first.point.toLocaleString()}</span>}
                  {(n.first.items || []).map((it, j) => <span key={j}>{it.itemName || "아이템"}{it.days ? ` ${it.days}일` : ""}</span>)}
                </span>
              ) : null)],
              ["주간 사건", (n) => (n.event ? <span style={{ color: "#b9a6ff", fontWeight: 900 }}>발생 가능</span> : null)],
              ["주변 항로", (n) => {
                const ways = n.seen || n.open ? view.edges.filter((e) => e.a === n.key || e.b === n.key).map((e) => byKey[e.a === n.key ? e.b : e.a]).filter(Boolean) : [];
                return ways.length ? (
                  <span style={{ display: "flex", flexWrap: "wrap", gap: "8px 10px" }}>
                    {ways.map((m) => {
                      const mk2 = m.seen || m.open;
                      return (
                        <button key={m.key} type="button" onClick={() => { sfx.pick(); setAtlasSel(m.key); }} style={{ height: 28, padding: "0 12px", display: "flex", alignItems: "center", background: mk2 ? "rgba(127,233,255,.16)" : "rgba(127,233,255,.07)", border: 0, clipPath: cutPoly(6), color: mk2 ? SP.text : SP.dim, fontSize: 13, fontWeight: 800, outline: "none", cursor: "pointer" }}>{mk2 ? m.name : "미확인 지역"}</button>
                      );
                    })}
                  </span>
                ) : null;
              }, 28],
            ].map(([label, get, lh]) => (
              <div key={label} style={{ display: "contents" }}>
                <span style={{ color: SP.sub, ...(lh ? { lineHeight: `${lh}px` } : null) }}>{label}</span>
                <Hold list={view.nodes} cur={cur.key} render={(n) => get(n) || <span style={{ color: SP.dim, ...(lh ? { lineHeight: `${lh}px` } : null) }}>-</span>} />
              </div>
            ))}
          </div>
          <button type="button" className="explore-main" onClick={() => showOnMap(cur)} style={{ ...mainBtn(), marginTop: 32, width: 180, height: 50, flexShrink: 0, fontSize: 16 }}>지도에서 보기</button>
        </div>
      </div>
    );
  };

  // ── 기록(항해 일지) — 📌 11/8 운영자 "기록창도 좀 수정해봐.. 뭐가 너무 없자너" → 시안 explorelog2 "넣어"
  //    📌 11/15 운영자 "보상도 못 보고 · 탐사 레벨 아래는 텅 · 기록 조각은 무전기를 옆에" → "무전기지.. 근데 너무 한 창에 다 있으니까 복잡해" → 「기록 안에서 세 쪽」 시안 "이대로 넣어"
  //    (.claude/mockups/season3/recordmock.mjs S1 · S2 · S3). 맨 위 탭 줄은 그대로, 기록 탭 위에 쪽 셋(폭 같음 — 줄이 밀리지 않게)
  //    항해 일지 = 통계 일곱 · 별자리 길(첫 도착 날짜) · 도착 보상 세로 길 | 최근 기록 · 맨 아래 연료 충전
  //    탐사 레벨 = 열두 행성 큰 고리(상자 없이) · 아래 판 하나에 행성마다 Lv.5 보상 | 모든 행성 Lv.5 보상
  //    교신 = 왼쪽 큰 무전기(ExploreRadio — 화면 CH 번호가 고른 채널) + 받은 교신, 오른쪽 채널 열두 줄 + 마지막 교신 + 열두 조각 보상
  //    통계 · 최근 기록 · 행성별 탐사는 11/8 부터 센 값(lib/explore.js note)
  const logPage = () => {
    const total = view.total || view.nodes.length;
    const order = (Array.isArray(view.order) ? view.order : view.nodes.filter((n) => n.seen).map((n) => n.key)).slice(0, total);
    const st = view.stats || {}, firstAt = view.firstAt || {}, scanN = view.scanN || {}, log = view.log || [];
    const md = (ms) => { const d = new Date(ms); return `${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`; };
    const when = (ms) => {
      const d = new Date(ms), now = new Date(), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), diff = Math.round((day(now) - day(d)) / 86400000), hm = clock(ms);
      return diff === 0 ? hm : diff === 1 ? `어제 ${hm}` : `${md(ms)} ${hm}`;
    };
    const lvOf = (k) => masteryOf(scanN[k], masteryNeedsOf(k, view.planetRules));
    const lv5 = view.nodes.filter((n) => n.seen && lvOf(n.key) >= MASTERY_MAX).length;
    // 선발대 기록 조각 — 찾은 것 · 고른 채널(누른 줄, 없으면 마지막에 찾은 것 · 열두 개 다 모았으면 마지막 교신)
    const frags = view.frags || [], fragAll = frags.length >= total;
    const chSel = fragPick === "*final" && fragAll ? "*final" : fragPick && frags.includes(fragPick) ? fragPick : fragAll ? "*final" : frags[frags.length - 1] || null;
    const TOP = 150, BOT = H - 34;
    const SUBS = [["log", "항해 일지"], ["lv", "탐사 레벨"], ["ch", "교신"]];
    const cnt = logSub === "lv" ? ["Lv.5", lv5] : logSub === "ch" ? ["기록 조각", frags.length] : ["도착 기록", view.count];

    // 항해 일지 값
    const stats = [
      ["항행", (st.moves || 0).toLocaleString(), "회"],
      ["쓴 연료", (st.fuelUsed || 0).toLocaleString(), "칸"],
      ["항행 시간", st.travelMs ? fmtDur(st.travelMs) : "0", st.travelMs ? "" : "분"],
      ["탐사", (st.scans || 0).toLocaleString(), "회"],
      ["보너스 발견", (st.bonusHits || 0).toLocaleString(), "회"],
      ["사건", (st.events || 0).toLocaleString(), "회"],
      ["받은 XP", (st.xp || 0).toLocaleString(), ""],
    ];
    const recs = (view.records || []).filter((r) => r.need >= 1 && r.need <= total);
    const nextNeed = recs.find((r) => !r.done)?.need;
    const kindOf = { depart: ["출발", SP.sub], hyper: ["전환", SP.amber], arrive: ["도착", SP.hi], first: ["첫 도착", SP.amber], scan: ["탐사", SP.hi], event: ["사건", "#b9a6ff"], frag: ["조각", SP.hi], boss: ["격파", SP.amber] };

    // ── 항해 일지
    //    📌 12/31 운영자 "여기 UI도 좀 바꾸고 · 항해일지 UI 좀 제발" — 넓은 화면에서 텅 비던 상자 넷(통계 일곱 · 도착 보상 · 최근 기록 · 연료)을 걷고 다시 짬:
    //    맨 위 항로가 보상 칸 셋과 이어진다(4 · 8 · 12번째 행성에서 줄이 내려와 그 칸에 닿음) · 보상은 실제 그림(ExploreReward) · 아래는 상자 없이 세 칸.
    //    📌 같은 날 "아래 충전 되는 양 표기되는 거 위치를 바꾸던 좀 해줘 못생김" → 맨 아래 한 줄을 걷고 세 번째 칸 목록으로(통계 | 최근 기록 | 연료 충전)
    //    글자 · 그림은 화면 크기만큼 커진다(u — 1440×900 이 1, 2560 에서 1.5)
    const logSheet = () => {
      const u = clamp(Math.min(W / 1440, H / 900), 0.78, 1.5), px = (n) => Math.round(n * u), fz = (n) => Math.max(11, Math.round(n * u));
      const L = 60, FW = W - L * 2, gap = px(20), cols = Math.max(1, recs.length), cw = (FW - gap * (cols - 1)) / cols;
      const P = Math.floor(px(98) / 8) * 8, legs = recs.length > 0 && recs[recs.length - 1].need === total;
      const xOf = (i) => {
        if (!legs) return L + ((i + 0.5) / total) * FW;
        const c = recs.findIndex((r) => i < r.need), a = c ? recs[c - 1].need : 0;
        return L + c * (cw + gap) + ((i - a + 0.5) / (recs[c].need - a)) * cw;
      };
      const RY = Math.round(138 + P * 0.42 + px(10)), pts = Array.from({ length: total }, (_, i) => [Math.round(xOf(i)), Math.round(RY + Math.sin(i * 0.9) * px(10))]);
      const nameH = fz(13) + 6, dateH = fz(12) + 4, PB = Math.round(P * 0.38), AY = Math.round(RY + px(10) + PB + nameH + dateH + px(22));
      const rest = BOT - AY - px(26), AH = Math.round(rest * 0.54), BY = AY + AH + px(26), BH = rest - AH;
      const c3 = (FW - gap * 2) / 3, xc = (i) => Math.round(L + i * (c3 + gap)), LW = Math.round(c3), rowH = px(32); // 아래 세 칸 — 위 보상 칸 셋과 같은 줄
      const headH = px(46), textH = fz(12) + fz(16) + px(26), kf = P === 64 || P === 72 ? "" : `@keyframes explore-sheet-s${P} { to { background-position-x: -${P * SHEET_F}px } }\n${SHEET_ROWS.map((x) => `@keyframes explore-sheet-y${P}-${x} { to { background-position-y: -${P * x}px } }`).join("\n")}`;
      const logRow = (e, key, i) => {
        const [kname, kcol] = kindOf[e.k] || ["기록", SP.sub], go = e.k === "depart" || e.k === "hyper";
        const detail = go ? [`${e.mode === "hyper" ? "초고속 " : e.mode === "warp" ? "연습 " : ""}${fmtDur(e.ms)}`] : (e.k === "scan" && e.text ? [e.text] : [e.k !== "event" && e.text, ...(e.rewards || [])]).filter(Boolean); // 사건은 보상만(12/31 운영자 "사건에도 보상 표기만 해")
        return (
          <div key={key} style={{ display: "flex", alignItems: "center", gap: px(12), height: rowH, boxSizing: "border-box", borderTop: i ? "1px solid rgba(127,233,255,.1)" : "1px solid transparent" }}>
            <span style={{ width: fz(12) * 6.6, flexShrink: 0, fontSize: fz(12), fontWeight: 800, color: SP.sub, whiteSpace: "nowrap", ...NUM }}>{when(e.t)}</span>
            <span style={{ width: fz(12) * 3.7, flexShrink: 0, fontSize: fz(12), fontWeight: 900, color: kcol, whiteSpace: "nowrap" }}>{kname}</span>
            <span style={{ flexShrink: 0, fontSize: fz(13), fontWeight: 800, lineHeight: 1.2, color: SP.text, whiteSpace: "nowrap" }}>{go ? `${e.from} → ${e.to}` : e.node}</span>
            {detail.length > 0 && <span style={{ flex: 1, minWidth: 0, display: "flex", flexWrap: "wrap", justifyContent: "flex-end", columnGap: px(8), textAlign: "right", fontSize: fz(12), fontWeight: 800, lineHeight: 1.2, color: SP.sub, wordBreak: "keep-all", ...NUM }}>{detail.map((d, j) => <span key={j} style={{ whiteSpace: d.length > 14 ? "normal" : "nowrap" }}>{d}</span>)}</span>}
          </div>
        );
      };
      const [xpStat, ...cells] = [stats[6], ...stats.slice(0, 6)];
      return (
        <>
          {kf && <style>{kf}</style>}
          {/* 항로 — 지나온 길은 또렷한 줄, 앞길은 점선. 보상이 있는 행성에서 보상 칸으로 줄이 내려온다 */}
          <svg width={W} height={H} aria-hidden style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}>
            {pts.slice(0, -1).map(([x, y], i) => {
              const done = i + 1 < order.length;
              return <line key={i} x1={x} y1={y} x2={pts[i + 1][0]} y2={pts[i + 1][1]} stroke={done ? "#00bccf" : "#4a4380"} strokeWidth={done ? 2.5 : 1.5} strokeDasharray={done ? undefined : "2 7"} strokeLinecap="round" />;
            })}
            {legs && recs.map((r) => {
              const [x, y] = pts[r.need - 1], seen = !!order[r.need - 1], col = r.done ? SP.hi : r.need === nextNeed ? SP.amber : "rgba(127,233,255,.34)";
              return <line key={r.need} x1={x} y1={Math.round(y + (seen ? PB + nameH + dateH + 2 : px(18)))} x2={x} y2={AY} stroke={col} strokeWidth="2" />;
            })}
          </svg>
          {pts.map(([x, y], i) => {
            const k = order[i], n = k ? byKey[k] : null, rec = legs ? recs.find((r) => r.need === i + 1) : null, ms = rec ? px(18) : px(11);
            return (
              <div key={i}>
                {n ? (
                  <span aria-hidden style={{ position: "absolute", left: x - P / 2, top: y - P / 2, width: P, height: P, backgroundImage: `url(/explore/n/${sheetFile(k)}.png)`, backgroundSize: sheetSize(k, P, P), backgroundRepeat: "no-repeat", imageRendering: "pixelated", animation: calm ? "none" : sheetAnim(k, `explore-sheet-s${P}`, P, SPIN[k] || 6, -i * 0.7) }} />
                ) : (
                  <span aria-hidden style={{ position: "absolute", left: x - ms / 2, top: y - ms / 2, width: ms, height: ms, boxSizing: "border-box", background: rec ? "#141130" : "#4a4380", border: rec ? `2px solid ${rec.need === nextNeed ? SP.amber : "rgba(127,233,255,.34)"}` : 0, transform: "rotate(45deg)" }} />
                )}
                {n && <p style={{ position: "absolute", left: x - 100, width: 200, top: y + PB, textAlign: "center", fontSize: fz(13), lineHeight: `${nameH}px`, fontWeight: 900, color: "#fff", whiteSpace: "nowrap" }}>{n.name}</p>}
                {n && firstAt[k] && <p style={{ position: "absolute", left: x - 50, width: 100, top: y + PB + nameH, textAlign: "center", fontSize: fz(12), lineHeight: `${dateH}px`, fontWeight: 800, color: SP.sub, ...NUM }}>{md(firstAt[k])}</p>}
              </div>
            );
          })}
          {/* 도착 보상 — 단계마다 한 칸, 실제 모습으로 */}
          {recs.map((r, i) => {
            const next = r.need === nextNeed, list = r.items || [], col = r.done ? SP.hi : next ? SP.amber : "rgba(127,233,255,.34)", x = L + i * (cw + gap), pad = px(20);
            const tw = (cw - pad * 2 - px(12) * Math.max(0, list.length - 1)) / Math.max(1, list.length), artH = AH - headH - textH - px(14), mx = legs ? pts[r.need - 1][0] : 0, d = px(14);
            return (
              <div key={r.need}>
                <Frame cut={14} fill={r.done ? "#12294a" : "#121a36"} style={{ position: "absolute", left: x, top: AY, width: cw, height: AH }} inner={{ display: "flex", flexDirection: "column" }}>
                  <div style={{ flexShrink: 0, height: headH, padding: `${px(6)}px ${pad}px 0`, display: "flex", alignItems: "center", gap: px(10) }}>
                    <b style={{ fontSize: fz(18), fontWeight: 900, color: r.done || next ? "#fff" : SP.sub, ...NUM }}>{r.need}곳</b>
                    {r.done ? <span style={{ display: "inline-block", height: fz(11) + 8, lineHeight: `${fz(11) + 8}px`, padding: "0 8px", fontSize: fz(11), fontWeight: 900, color: SP.ink, background: SP.hi }}>받음</span> : next ? <span style={{ fontSize: fz(13), fontWeight: 900, color: SP.amber, ...NUM }}>{r.need - view.count}곳 남음</span> : null}
                  </div>
                  <div style={{ flex: 1, minHeight: 0, display: "flex", justifyContent: "center", gap: px(12), padding: `0 ${pad}px` }}>
                    {list.map((it, j) => {
                      const item = view.rewardItems?.[it.itemId], [name, kind, c] = rewardText(it, item);
                      return (
                        <div key={j} style={{ width: tw, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center" }}>
                          <RewardArt r={it} item={item} w={Math.floor(tw)} h={Math.floor(artH)} who={who} />
                          <p style={{ marginTop: px(8), fontSize: fz(12), lineHeight: 1.25, fontWeight: 800, color: SP.sub, textAlign: "center", wordBreak: "keep-all" }}>{kind}</p>
                          <p style={{ marginTop: 2, fontSize: fz(16), lineHeight: 1.25, fontWeight: 900, color: c, textAlign: "center", wordBreak: "keep-all", ...NUM }}>{name}</p>
                        </div>
                      );
                    })}
                    {!list.length && <p style={{ alignSelf: "center", fontSize: fz(14), fontWeight: 800, color: SP.dim }}>보상 없음</p>}
                  </div>
                </Frame>
                <i aria-hidden style={{ position: "absolute", left: x + 14, top: AY, width: cw - 14, height: 2, background: col }} />
                {legs && <i aria-hidden style={{ position: "absolute", left: mx - d / 2, top: AY - d / 2, width: d, height: d, boxSizing: "border-box", transform: "rotate(45deg)", background: r.done ? SP.hi : "#0b0a20", border: `2px solid ${col}` }} />}
              </div>
            );
          })}
          {/* 아래 왼쪽 — 통계(상자 없이), 오른쪽 — 최근 기록(넓으면 두 줄 칸, 넘치면 쪽 넘기기) */}
          <div style={{ position: "absolute", left: L, top: BY, width: LW, height: BH, paddingTop: 8, boxSizing: "border-box", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            {(BH < px(190) ? [[stats[0], stats[1], stats[2]], [stats[3], stats[4], stats[5], xpStat]] : [[xpStat], cells.slice(0, 3), cells.slice(3)]).map((row, ri) => (
              <div key={ri} style={{ display: "grid", gridTemplateColumns: row.length === 1 ? "1fr" : row.length === 4 || BH < px(190) ? "1fr 1fr 1fr 1.5fr" : "1fr 1fr 1.35fr" }}>
                {row.map((c, ci) => {
                  const [l, v, un] = c, big = row.length === 1;
                  return (
                    <div key={l} style={{ minWidth: 0, gridColumn: row.length === 3 && BH < px(190) && ci === 2 ? "span 2" : undefined }}>
                      <p style={{ fontSize: fz(big ? 13 : 12), fontWeight: big ? 900 : 800, color: big ? SP.text : SP.sub, whiteSpace: "nowrap" }}>{l}</p>
                      <p style={{ marginTop: px(3), fontSize: fz(big ? 36 : 20), lineHeight: big ? 1.1 : 1.2, fontWeight: 900, color: c === xpStat ? SP.amber : "#fff", whiteSpace: "nowrap", ...NUM }}>{v}{un && <span style={{ marginLeft: 3, fontSize: fz(12), color: SP.sub }}>{un}</span>}</p>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <div style={{ position: "absolute", left: xc(1), top: BY, width: LW, height: BH, display: "flex", flexDirection: "column" }}>
            <PageList title="최근 기록" items={log} rowH={rowH} empty="기록 없음" titleSize={fz(13)} render={logRow} />
          </div>
          {(() => {
            const rows = [
              fr.attend > 0 && ["출석", fr.attend],
              fr.voice > 0 && [`음성 ${fr.voiceMin}분마다`, fr.voice],
              fr.quest > 0 && ["퀘스트 보상 받을 때마다", fr.quest],
              fr.regenMin > 0 && [`시간 충전 ${fmtRegen(fr.regenMin)}`, 1],
              fr.booster > 0 && ["서버 부스터 매일", fr.booster, true],
            ].filter(Boolean), h = Math.min(rowH, Math.floor((BH - 34) / Math.max(1, rows.length)));
            return (
              <div style={{ position: "absolute", left: xc(2), top: BY, width: LW, height: BH }}>
                <div style={{ height: 34, display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: fz(13), fontWeight: 900, color: SP.text, whiteSpace: "nowrap" }}>
                  연료 충전
                  {!view.test && (
                    <span style={{ display: "flex", alignItems: "center", gap: 10, fontSize: fz(12), color: SP.sub }}>
                      금일 충전
                      <span style={{ color: "#fff", ...NUM }}>{view.today}칸</span>
                    </span>
                  )}
                </div>
                {rows.map(([l, v, boost], k) => (
                  <div key={l} style={{ height: h, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: k ? "1px solid rgba(127,233,255,.1)" : "1px solid transparent", fontSize: fz(13), fontWeight: 800, color: SP.text, whiteSpace: "nowrap", opacity: boost && !view.booster ? 0.45 : 1 }}>
                    {l}
                    <b style={{ fontSize: fz(15), fontWeight: 900, color: boost ? (view.booster ? SP.amber : SP.sub) : SP.hi, ...NUM }}>+{v}</b>
                  </div>
                ))}
              </div>
            );
          })()}
        </>
      );
    };

    // ── 탐사 레벨 — 열두 행성 큰 고리 여섯 칸씩(상자 없이) + 아래 보상 한 판
    const lvSheet = () => {
      const RH = clamp(Math.round(H * 0.13), 100, 176), cols = 6, rows = Math.max(1, Math.ceil(view.nodes.length / cols));
      const gridTop = TOP + 6, gridBot = BOT - RH - 26, rowH = Math.floor((gridBot - gridTop) / rows), cellW = (W - 120) / cols;
      const D = Math.max(80, Math.min(H >= 1000 ? 196 : 164, Math.floor(cellW * 0.76), rowH - 104)), SW = D >= 160 ? 7 : 6;
      // 📌 11/15 운영자 "탐사 레벨의 행성 크기를 좀 더 키우는 게 좋을 듯" — 행성 그림 = 고리 지름의 0.74(8 단위, 1440 120 · 1920 144).
      //    별자리 길처럼 움직이고, 이 크기의 띠 넘기기 키프레임은 아래 <style> 로 따로 넣는다
      const S = Math.floor((D * 0.74) / 8) * 8, c = D / 2, r = D / 2 - SW;
      const sheetKf = `@keyframes explore-sheet-s${S} { to { background-position-x: -${S * SHEET_F}px } }\n${[...new Set(view.nodes.map((n) => rowsOf(n.key)))].filter((x) => x > 1).map((x) => `@keyframes explore-sheet-y${S}-${x} { to { background-position-y: -${S * x}px } }`).join("\n")}`;
      const pt = (deg) => [c + r * Math.cos((deg * Math.PI) / 180), c + r * Math.sin((deg * Math.PI) / 180)].map((v) => v.toFixed(1));
      const allGot = (view.masteryDone || []).includes("*all");
      // 📌 12/31 운영자 "이거도 ㅡㅡ" — 글자 두 줄뿐이던 보상 판을 한 줄 길로: 왼쪽 행성마다 받는 것 → 열두 칸(Lv.5 찍은 만큼 금색) → 오른쪽 끝 모든 행성 보상(실제 모습)
      const u = clamp(Math.min(W / 1440, H / 900), 0.8, 1.4), fz = (n) => Math.max(11, Math.round(n * u));
      const each = view.masteryItems?.each || [], all = view.masteryItems?.all || [];
      const prize = (lab, list, sub, right) => (
        <div style={{ flexShrink: 0, display: "flex", flexDirection: right ? "row-reverse" : "row", alignItems: "center", gap: Math.round(16 * u), height: "100%" }}>
          {list.map((it, j) => { const item = view.rewardItems?.[it.itemId], wide = !!(item?.cosmetic?.skin || item?.cosmetic?.scene); return <RewardArt key={j} r={it} item={item} w={Math.round(right ? (RH - 14) * (wide ? 0.72 : 1) : RH * 0.56)} h={Math.round(right ? RH - 14 : RH * 0.56)} who={who} />; })}
          <div style={{ textAlign: right ? "right" : "left" }}>
            <p style={{ fontSize: fz(12), fontWeight: 900, color: SP.amber, whiteSpace: "nowrap" }}>{lab}</p>
            {list.length ? list.map((it, j) => { const [name, kind, c] = rewardText(it, view.rewardItems?.[it.itemId]); return <p key={j} style={{ marginTop: 5, fontSize: fz(19), lineHeight: 1.2, fontWeight: 900, color: c, whiteSpace: "nowrap", ...NUM }}>{it.kind === "item" ? name : `${kind} ${name}`}</p>; }) : <p style={{ marginTop: 5, fontSize: fz(19), fontWeight: 900, color: SP.dim }}>보상 없음</p>}
            {sub && <p style={{ marginTop: 5, fontSize: fz(12), fontWeight: 800, color: SP.sub, whiteSpace: "nowrap", ...NUM }}>{sub}</p>}
          </div>
        </div>
      );
      return (
        <>
          <style>{sheetKf}</style>
          <div style={{ position: "absolute", left: 60, right: 60, top: gridTop, display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {view.nodes.map((n, i) => {
              const seen = n.seen, lv = seen ? lvOf(n.key) : 0, needs = masteryNeedsOf(n.key, view.planetRules), s = scanN[n.key] || 0, nx = needs[lv];
              return (
                <div key={n.key} style={{ height: rowH, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                  <span style={{ position: "relative", width: D, height: D, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <svg aria-hidden width={D} height={D} style={{ position: "absolute", inset: 0 }}>
                      {Array.from({ length: MASTERY_MAX }, (_, j) => {
                        const [x0, y0] = pt(-90 + j * 72 + 5), [x1, y1] = pt(-90 + (j + 1) * 72 - 5);
                        return <path key={j} d={`M${x0} ${y0}A${r} ${r} 0 0 1 ${x1} ${y1}`} stroke={seen && j < lv ? (lv >= MASTERY_MAX ? SP.amber : SP.hi) : SEG_OFF} strokeWidth={SW} fill="none" />;
                      })}
                    </svg>
                    <span aria-hidden style={{ width: S, height: S, backgroundImage: `url(/explore/n/${sheetFile(n.key)}.png)`, backgroundSize: sheetSize(n.key, S, S), backgroundRepeat: "no-repeat", imageRendering: "pixelated", filter: seen ? "none" : "brightness(.25)", animation: calm || !seen ? "none" : sheetAnim(n.key, `explore-sheet-s${S}`, S, SPIN[n.key] || 6, -i * 0.7) }} />
                  </span>
                  <p style={{ marginTop: 14, fontSize: 16, fontWeight: 900, color: seen ? "#fff" : SP.dim, whiteSpace: "nowrap" }}>{seen ? n.name : "???"}</p>
                  <p style={{ marginTop: 6, height: 18, display: "flex", alignItems: "baseline", gap: 8, whiteSpace: "nowrap", ...NUM }}>
                    {seen && <b style={{ fontSize: 15, fontWeight: 900, color: lv >= MASTERY_MAX ? SP.amber : SP.hi }}>Lv.{lv}</b>}
                    {seen && <span style={{ fontSize: 12, fontWeight: 800, color: SP.sub }}>{nx ? `탐사 ${s} / ${nx}` : `탐사 ${s}`}</span>}
                  </p>
                </div>
              );
            })}
          </div>
          <Frame cut={14} fill="#121a36" style={{ position: "absolute", left: 60, right: 60, top: BOT - RH, height: RH }} inner={{ display: "flex", alignItems: "center", padding: `0 ${Math.round(26 * u)}px` }}>
            {prize("행성마다 Lv.5", each, "", false)}
            <div style={{ position: "relative", flex: 1, minWidth: 0, margin: `0 ${Math.round(34 * u)}px`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <i aria-hidden style={{ position: "absolute", left: 0, right: 0, top: "50%", height: 2, marginTop: -1, background: SEG_OFF }} />
              {lv5 > 1 && <i aria-hidden style={{ position: "absolute", left: 0, width: `${((lv5 - 1) / Math.max(1, total - 1)) * 100}%`, top: "50%", height: 2, marginTop: -1, background: SP.amber }} />}
              {Array.from({ length: total }, (_, i) => { const d = Math.round(14 * u); return <i key={i} aria-hidden style={{ position: "relative", width: d, height: d, boxSizing: "border-box", transform: "rotate(45deg)", background: i < lv5 ? SP.amber : "#12102a", border: `2px solid ${i < lv5 ? SP.amber : "#56628a"}` }} />; })}
            </div>
            {prize("모든 행성 Lv.5", all, allGot ? "받음" : `${lv5} / ${total}`, true)}
          </Frame>
        </>
      );
    };

    // ── 교신 — 왼쪽 큰 무전기 + 받은 교신, 오른쪽 채널 열두 줄 + 마지막 교신 + 열두 조각 보상
    const chSheet = () => {
      const s = H >= 1000 ? 8 : H >= 760 ? 6 : 5, rw = RADIO_W * s, rh = RADIO_H * s, LZ = Math.round((W - 120) * 0.47);
      const ry = Math.round(TOP + (BOT - TOP - rh) / 2), rx = 84, tx = rx + rw + 44, tw = 60 + LZ - tx;
      const idx = chSel && chSel !== "*final" ? view.nodes.findIndex((n) => n.key === chSel) + 1 : 0;
      const chLabel = chSel === "*final" ? "??" : idx ? String(idx).padStart(2, "0") : "--";
      const PX = 60 + LZ + 40, PW = W - 60 - PX, PH = BOT - TOP, rH = Math.min(64, Math.floor((PH - 20 - 56 - 18) / (view.nodes.length + 1)));
      const reward = view.fragReward || [];
      const pick = (k) => { if (k !== chSel) { sfx.pick(); setFragPick(k); } };
      const rowStyle = (on, i) => ({ position: "relative", width: "100%", display: "flex", alignItems: "center", gap: 14, height: rH, padding: "0 18px", background: on ? "rgba(255,195,90,.08)" : "transparent", borderTop: i ? "1px solid rgba(127,233,255,.08)" : "0", borderLeft: 0, borderRight: 0, borderBottom: 0, outline: "none", textAlign: "left", boxSizing: "border-box" });
      return (
        <>
          <ExploreRadio ch={chLabel} quiet={!chSel} scale={s} style={{ position: "absolute", left: rx, top: ry }} />
          <div style={{ position: "absolute", left: tx, width: tw, top: ry + Math.round(rh * 0.2) }}>
            <p style={{ fontSize: s === 8 ? 40 : 32, fontWeight: 900, lineHeight: 1, color: chSel ? SP.amber : SP.dim, letterSpacing: ".04em", ...NUM }}>CH {chLabel}</p>
            {chSel === "*final" ? (
              <>
                <p style={{ marginTop: 12, fontSize: 18, fontWeight: 900, color: "#fff" }}>{EXPLORE_FINALE.title}</p>
                <div style={{ marginTop: 22, paddingLeft: 14, borderLeft: `2px solid ${SP.amber}` }}>{EXPLORE_FINALE.lines.map((l, i) => <p key={i} style={{ marginTop: i ? 4 : 0, fontSize: s === 8 ? 17 : 15, fontWeight: 700, lineHeight: 1.75, color: SP.text, wordBreak: "keep-all" }}>{l}</p>)}</div>
              </>
            ) : chSel ? (
              <>
                <p style={{ marginTop: 12, fontSize: 18, fontWeight: 900, color: "#fff" }}>{byKey[chSel]?.name || NODE_NAME[chSel]}</p>
                <p style={{ marginTop: 22, paddingLeft: 14, borderLeft: `2px solid ${SP.amber}`, fontSize: s === 8 ? 17 : 15, fontWeight: 700, lineHeight: 1.75, color: SP.text, wordBreak: "keep-all" }}>{EXPLORE_FRAGS[chSel]}</p>
              </>
            ) : (
              <p style={{ marginTop: 12, fontSize: 15, fontWeight: 800, color: SP.dim }}>받은 교신 없음</p>
            )}
          </div>
          <Frame cut={14} style={{ position: "absolute", left: PX, top: TOP, width: PW, height: PH }} inner={{ padding: "10px 0 14px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div style={{ flex: 1, minHeight: 0 }}>
              {view.nodes.map((n, i) => {
                const got = frags.includes(n.key), on = n.key === chSel, col = on ? SP.amber : got ? SP.hi : SP.dim;
                const inner = (
                  <>
                    {on && <i aria-hidden style={{ position: "absolute", left: 0, top: 6, bottom: 6, width: 3, background: SP.amber }} />}
                    <span style={{ width: 46, flexShrink: 0, fontSize: 12, fontWeight: 900, color: col, ...NUM }}>CH {String(i + 1).padStart(2, "0")}</span>
                    <span aria-hidden style={{ width: Math.min(30, rH - 12), height: Math.min(30, rH - 12), flexShrink: 0, backgroundImage: `url(/explore/n/${sheetFile(n.key)}.png)`, backgroundSize: sheetSize(n.key, Math.min(30, rH - 12), Math.min(30, rH - 12)), backgroundRepeat: "no-repeat", imageRendering: "pixelated", filter: n.seen ? "none" : "brightness(.25)" }} />
                    <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 900, color: got ? "#fff" : n.seen ? SP.sub : SP.dim, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{n.seen ? n.name : "???"}</span>
                    <TapeSeg i={i} on={got} col={on ? SP.amber : SP.hi} w={92} h={Math.max(10, Math.min(24, rH - 18))} />
                  </>
                );
                return got ? (
                  <button key={n.key} type="button" className="explore-row" aria-current={on ? "true" : undefined} aria-label={`CH ${i + 1} ${n.name}`} onClick={() => pick(n.key)} style={{ ...rowStyle(on, i), cursor: on ? "default" : "pointer" }}>{inner}</button>
                ) : (
                  <div key={n.key} style={rowStyle(false, i)}>{inner}</div>
                );
              })}
              {fragAll ? (
                <button type="button" className="explore-row" aria-current={chSel === "*final" ? "true" : undefined} onClick={() => pick("*final")} style={{ ...rowStyle(chSel === "*final", 0), borderTop: "1px dashed rgba(255,195,90,.35)", cursor: chSel === "*final" ? "default" : "pointer" }}>
                  {chSel === "*final" && <i aria-hidden style={{ position: "absolute", left: 0, top: 6, bottom: 6, width: 3, background: SP.amber }} />}
                  <span style={{ width: 46, flexShrink: 0, fontSize: 12, fontWeight: 900, color: SP.amber }}>CH ??</span>
                  <span style={{ flex: 1, fontSize: 14, fontWeight: 900, color: "#fff" }}>{EXPLORE_FINALE.title}</span>
                </button>
              ) : (
                <div style={{ ...rowStyle(false, 0), borderTop: "1px dashed rgba(255,195,90,.25)" }}>
                  <span style={{ width: 46, flexShrink: 0, fontSize: 12, fontWeight: 900, color: SP.dim }}>CH ??</span>
                  <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={SP.dim} strokeWidth="2.4" style={{ flexShrink: 0 }}><rect x="5" y="11" width="14" height="10" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
                  <span style={{ flex: 1, fontSize: 14, fontWeight: 900, color: SP.dim }}>{EXPLORE_FINALE.title}</span>
                </div>
              )}
            </div>
            {reward.length > 0 && (
              <div style={{ padding: "0 18px 4px" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, height: 40, padding: "0 12px", clipPath: cutPoly(8), background: view.fragsDone ? "rgba(255,195,90,.2)" : "rgba(255,195,90,.1)", boxSizing: "border-box" }}>
                  <span style={{ fontSize: 12, fontWeight: 900, color: SP.amber, whiteSpace: "nowrap" }}>열두 조각 보상</span>
                  <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    <span style={{ fontSize: 13, fontWeight: 900, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", ...NUM }}>{reward.join("  ")}</span>
                    {view.fragsDone && <span style={{ flexShrink: 0, display: "inline-block", height: 18, lineHeight: "18px", padding: "0 8px", fontSize: 11, fontWeight: 900, color: SP.ink, background: SP.amber }}>받음</span>}
                  </span>
                </div>
              </div>
            )}
          </Frame>
        </>
      );
    };

    return (
      <div style={{ position: "absolute", inset: 0, background: "rgba(7,6,20,.6)", color: "#fff", animation: calm ? "none" : "explore-in .2s ease both" }}>
        <div key={logSub} style={{ position: "absolute", inset: 0, animation: calm ? "none" : "explore-in .2s ease both" }}>
          {logSub === "lv" ? lvSheet() : logSub === "ch" ? chSheet() : logSheet()}
        </div>
        {/* 쪽 셋 — 📌 11/15 운영자 "카테고리 탭이 왼쪽에 있어서 잘 안 보일 듯" → 시안 A 「가운데 밑줄」: 맨 위 탭 바로 아래 가운데, 폭 같은 칸(쪽을 넘겨도 줄이 안 밀림).
            쪽마다 숫자 하나는 왼쪽 위로. 고른 칸 바탕은 위가 흐려져 배경과 이어지게(운영자 "윗 부분은 흐릿하게 해서 자연스럽게") */}
        <div role="tablist" aria-label="기록 쪽" style={{ position: "absolute", left: "50%", top: 84, transform: "translateX(-50%)", display: "flex", borderBottom: "1px solid rgba(127,233,255,.18)" }}>
          {SUBS.map(([k, l]) => {
            const on = logSub === k;
            return (
              <button key={k} type="button" role="tab" aria-selected={on} onClick={() => { if (!on) { sfx.pick(); setLogSub(k); } }} style={{ width: 136, height: 46, display: "flex", alignItems: "center", justifyContent: "center", padding: 0, background: on ? "linear-gradient(to bottom, rgba(127,233,255,0), rgba(127,233,255,.16))" : "transparent", boxShadow: on ? `inset 0 -3px 0 ${SP.hi}` : "none", border: 0, outline: "none", color: on ? "#fff" : SP.sub, fontSize: 16, fontWeight: 900, cursor: on ? "default" : "pointer" }}>{l}</button>
            );
          })}
        </div>
        <div style={{ position: "absolute", left: 60, top: 86, display: "flex", alignItems: "baseline", gap: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: SP.sub }}>{cnt[0]}</span>
          <span style={{ fontSize: 28, fontWeight: 900, lineHeight: 1, ...NUM }}>{cnt[1]}</span>
          <span style={{ fontSize: 16, fontWeight: 900, color: SP.dim, ...NUM }}>/ {total}</span>
        </div>
        <button type="button" onClick={() => startPrologue(true)} style={{ position: "absolute", right: 60, top: 92, display: "flex", alignItems: "center", gap: 6, background: "none", border: 0, color: SP.sub, fontSize: 13, fontWeight: 800, outline: "none", cursor: "pointer" }}>
          <svg aria-hidden viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h11" /></svg>
          프롤로그 다시 보기
        </button>
      </div>
    );
  };

  const tree = (
    <div
      ref={rootRef}
      className={stage ? "fixed inset-0 explore-ui" : "fixed inset-0 z-[130] flex items-center justify-center explore-ui"}
      style={stage ? { zIndex: raised ? 130 : -1, background: "#0a0816", pointerEvents: raised ? "auto" : "none" } : { background: "#07061a", height: "100dvh" }}
      role={live ? "dialog" : undefined}
      aria-modal={live ? "true" : undefined}
      aria-hidden={live ? undefined : true}
      aria-label="항해"
    >
      <style>{`
        @keyframes explore-bob { 0%,49% { translate: 0 0 } 50%,100% { translate: 0 3px } }
        @keyframes explore-shake { 0%,49% { translate: -3px 0 } 50%,100% { translate: 3px 0 } }
        @keyframes explore-in { from { opacity: 0; translate: 0 6px } to { opacity: 1; translate: 0 0 } }
        @keyframes explore-hud { from { opacity: 0; translate: 0 -12px } to { opacity: 1; translate: 0 0 } }
        @keyframes explore-fade { from { opacity: 0 } }
        @keyframes explore-fold { 0%,22% { width: var(--fw, 310px); height: var(--fh); clip-path: ${cutPoly(14)} } 100% { width: var(--fb, 46px); height: var(--fb, 46px); clip-path: ${cutPoly(10)} } }
        @keyframes explore-fold-k { 0%,22% { clip-path: ${cutPoly(13.5)} } 100% { clip-path: ${cutPoly(9.5)} } }
        @keyframes explore-fold-c { to { opacity: 0 } }
        @keyframes explore-fold-i { 0%,72% { opacity: 0 } 100% { opacity: 1 } }
        @keyframes explore-banner { from { clip-path: inset(0 50% 0 50%) } to { clip-path: inset(0 0 0 0) } }
        .explore-flow { animation: explore-flow 1.3s linear infinite } .explore-flow-on { animation-duration: .7s }
        @keyframes explore-flow { to { stroke-dashoffset: -28 } }
        .explore-ring { animation: explore-ring 4s linear infinite }
        .explore-ping { animation: explore-ping 1.4s steps(7) infinite }
        @keyframes explore-ping { from { transform: scale(.55); opacity: 1 } to { transform: scale(1.35); opacity: 0 } }
        @keyframes explore-ring { to { stroke-dashoffset: -64 } }
        ${SHEET_CSS}
        .explore-tab[aria-selected="false"]:hover, .explore-tab[aria-selected="false"]:focus-visible { background: rgba(127,233,255,.05) !important; color: #c6d3f2 !important }
        .explore-bare:not(:disabled):hover { background: rgba(127,233,255,.12) !important }
        .explore-row:not([aria-current]):not(:disabled):hover { background: rgba(127,233,255,.06) !important }
        @keyframes explore-note-in { from { opacity: 0; translate: 0 -4px } }
        @keyframes explore-note-out { to { opacity: 0; translate: 0 -4px } }
        .explore-ui button:not(.explore-tab):focus-visible { outline: 2px solid rgba(255,255,255,.5) !important; outline-offset: -3px !important }
        .explore-ui button.explore-main:not(.explore-tab):focus-visible { outline-color: rgba(6,16,30,.55) !important }
        @media (prefers-reduced-motion: reduce) { .explore-bob, .explore-shake, .explore-flow, .explore-ring, .explore-ping { animation: none !important } }
      `}</style>
      <div ref={boxRef} style={{ position: "relative", width: W, height: H, overflow: "hidden", background: "#07061a", touchAction: "none", userSelect: "none", cursor: stage && phase === "map" && live && tab === "map" ? "grab" : "default", ...(stage ? { "--ex-line": "transparent", "--ex-fill": "rgba(18,26,54,.95)", filter: `brightness(${live ? 1 : STAGE_DIM})`, transition: calm ? "none" : `filter .7s ease ${active ? ".15s" : "0s"}` } : null) }} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onPointerLeave={onPointerUp} onClick={(e) => { if (e.target === e.currentTarget) setSel(null); }}>
        {/* 먼 하늘 — 움직이는 우주(도트 아닌 그림: 성운 · 깊이가 다른 별 세 겹 · 별똥별, 카메라를 따라 느리게). 운영자 "배경도 움직이고 · 도트 말고도" */}
        <ExploreSky camRef={camRef} W={W} H={H} scale={C} fast={live && !bossOn} calm={calm || bossOn} />{/* 11/16 보스전 중엔 뒤 하늘 · 그림판을 멈춤(가려진 화면이 매 장 그려 렉) */}
        {/* 세계 — 별 · 항로 · 행성 · 배(stage) */}
        {stage && (
        <div ref={worldRef} style={{ position: "absolute", left: 0, top: 0, width: WORLD_W, height: WORLD_H, visibility: inScene || (live && phase === "map" && (tab === "atlas" || tab === "log")) ? "hidden" : "visible" }} onClick={(e) => { if (e.target === e.currentTarget) setSel(null); }}>
          {/* 항로 — 빛의 항로(위 routePaths). 고른 곳 둘레엔 천천히 도는 점선 고리 */}
          <svg width={WORLD_W} height={WORLD_H} aria-hidden style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", overflow: "visible", ...markFx }}>
            {routePaths.map((r) => {
              if (r.kind === "done") return <path key={r.key} d={r.d} stroke="#00bccf" strokeOpacity=".75" strokeWidth="2" fill="none" strokeLinecap="round" />;
              // 아직 가 보지 않은 먼 길은 그리지 않는다(11/7 운영자 "아직 탐구되지 않은 곳들의 점선은 없는 게 나을 듯 · 미니맵 표기도")
              if (r.kind !== "open") return null;
              const on = !!sel && r.to === sel;
              return (
                <g key={r.key}>
                  <path d={r.d} stroke="#7d5fd0" strokeOpacity={on ? 0.55 : 0.32} strokeWidth={on ? 9 : 7} fill="none" strokeLinecap="round" />
                  <path d={r.d} stroke={on ? "#ffffff" : "#e2d6ff"} strokeWidth={on ? 2.8 : 2.2} fill="none" strokeLinecap="round" />
                  {!calm && <path d={r.d} className={on ? "explore-flow explore-flow-on" : "explore-flow"} stroke="#ffffff" strokeWidth="3.4" strokeDasharray="2 26" fill="none" strokeLinecap="round" />}
                </g>
              );
            })}
            {selNode && <circle cx={selNode.x * C} cy={selNode.y * C} r={(selNode.r + 9) * C} stroke="#ffffff" strokeOpacity=".9" strokeWidth="2" strokeDasharray="6 10" fill="none" className={calm ? "" : "explore-ring"} />}
          </svg>
          {view?.nodes.map((n, ni) => {
            const lit = n.seen || n.open;
            const known = lit;
            return (
              <div key={n.key}>
                <button type="button" data-coach={n.key === view.at ? "here" : undefined} onClick={() => pick(n)} aria-label={known ? n.name : "미확인 지역"} style={{ position: "absolute", left: (n.x - 45) * C, top: (n.y - 45) * C, width: 90 * C, height: 90 * C, clipPath: `circle(${(n.r + 14) * C}px at 50% 50%)`, outline: "none", cursor: "pointer", background: "transparent", padding: 0, border: 0 }}>
                  <span
                    aria-hidden
                    style={{ display: "block", width: 90 * C, height: 90 * C, backgroundImage: `url(/explore/n/${sheetFile(n.key)}.png)`, backgroundSize: sheetSize(n.key, 90 * C, 90 * C), backgroundRepeat: "no-repeat", imageRendering: "pixelated", filter: lit ? "none" : "brightness(.36)", animation: calm ? "none" : sheetAnim(n.key, "explore-sheet-n", 90 * C, SPIN[n.key] || 6, -ni * 0.9) }}
                  />
                </button>
                <span style={{ position: "absolute", left: n.x * C, top: (n.y + n.r + (sel === n.key ? 11 : 7)) * C, transform: "translateX(-50%)", whiteSpace: "nowrap", fontSize: 13, fontWeight: sel === n.key ? 900 : 800, color: known ? "#fff" : "#6b6498", pointerEvents: "none", textShadow: "0 1px 0 #07060c", ...markFx }}>
                  {n.name}
                </span>
              </div>
            );
          })}
          <div ref={shipRef} aria-hidden className={phase === "map" ? "explore-bob" : ""} style={{ position: "absolute", width: SHIP, height: SHIP, backgroundImage: `url(${shipSrc(view?.craft)})`, backgroundSize: SHIP_BG, imageRendering: "pixelated", pointerEvents: "none", animation: phase === "map" ? "explore-bob .8s steps(1) infinite" : "none" }} />
        </div>
        )}
        {/* 비행 효과 — 속도선 · 항적 */}
        {stage && <canvas ref={fxRef} width={VW} height={VH} style={{ position: "absolute", left: 0, top: 0, width: VW * C, height: VH * C, imageRendering: "pixelated", pointerEvents: "none" }} />}

        {/* ── 도착 장면 ── */}
        {inScene && (
          <>
            {/* 장면 바탕은 비워 둔다 — 뒤의 움직이는 우주(ExploreSky)가 그대로 보인다 */}
            {/* 큰 행성 — 지도와 같은 움직임(띠를 장마다 넘김), 떠오르는 동안에도 돈다.
                📌 11/15 운영자 "떠도는 행성 · 관측소가 가만히 보다 멀리 확 튐" → 배경 띠 두 애니메이션 대신 캔버스에 한 장씩(SheetCanvas: 띠는 한 번만 풀고 · 시계 하나 · 탭을 오가도 이어서) */}
            <SheetCanvas
              src={`/explore/big/${sheetFile(sc.key)}-${phone ? "m" : "pc"}.png`}
              frames={FRAMES[sc.key] || SHEET_F}
              perRow={SHEET_F}
              fw={bigW / bigK}
              fh={bigH / bigK}
              scale={bigK}
              dur={(SPIN[sc.key] || 6) * 1.25}
              still={calm || bossOn}
              style={{ position: "absolute", left: Math.round(cx - bigW / 2), top: Math.round(cy - bigH / 2), pointerEvents: "none", transform: `${sc.risen ? "translateY(0)" : `translateY(${H}px)`} translateY(${landShift + sceneLift}px)${win || sceneX ? ` translateX(${sceneX}px)` : ""} scale(${landZoom})`, transition: !sc.risen || reduced() ? "none" : phase === "arrive" ? "transform 1.6s steps(32)" : "transform .9s cubic-bezier(.2,.7,.2,1)", animation: calm ? "none" : "explore-fade .5s ease" }}
            />
            {phase !== "reward" && phase !== "prologue" && !craftPick && !ending && !bossRun && (
              // 📌 11/15 행성 화면에서는 배를 누르면 기체 바꾸기(초승 정거장에서만 — 다른 곳이면 알림)
              <div
                className="explore-bob"
                {...(orbitOn && !craftPick ? { role: "button", tabIndex: 0, "aria-label": "기체 바꾸기", onClick: openCraft, onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openCraft(); } } } : { "aria-hidden": true })}
                style={{ position: "absolute", left: shipL, top: shipT, width: SHIP_BIG, height: SHIP_BIG, backgroundImage: `url(${shipBigSrc(view?.craft)})`, backgroundSize: SHIP_BIG_BG, backgroundPosition: `-${SHIP_BIG}px 0`, imageRendering: "pixelated", pointerEvents: orbitOn && !craftPick ? "auto" : "none", cursor: orbitOn ? "pointer" : "default", outline: "none", animation: "explore-bob .8s steps(1) infinite" }}
              />
            )}
            {sc.flash && <div style={{ position: "absolute", inset: 0, background: "#fff", opacity: 0.75 }} />}
            {/* 도착 제목 — 📌 11/7 운영자 "배너 모양은 좀 없애 · 탐사 지점 선택처럼 자연스럽게" → 상자 없이 가는 선 사이 이름이 떠오름(이름 줄이 탐사 지점 선택과 같은 자리) */}
            {(phase === "arrive" || phase === "story" || orbitOn) && (
              <div style={{ position: "absolute", left: 0, right: 0, top: win ? 60 : (orbitOn ? 120 : 92) - (sc.first || orbitOn ? 24 : 0), ...(win ? { transform: `translateX(${sceneX}px)`, transition: calm ? "none" : "transform .9s cubic-bezier(.2,.7,.2,1)" } : null), display: "flex", flexDirection: "column", alignItems: "center", pointerEvents: "none", animation: calm ? "none" : orbitOn ? "explore-in .5s ease .1s both" : "explore-in .7s ease .8s both" }}>
                {(sc.first || orbitOn) && <span data-coach={orbitOn ? "title" : undefined} style={{ color: orbitOn ? SP.hi : "#efb043", fontSize: 13, fontWeight: 900, letterSpacing: ".08em", lineHeight: "16px", marginBottom: 8 }}>{orbitOn ? "현재 위치" : "첫 도착"}</span>}
                  <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
                    {!orbitOn && <i style={{ width: phone ? 36 : 100, height: 1.5, background: "rgba(0,240,255,.55)" }} />}
                    <span style={{ color: "#fff", fontSize: phone ? 21 : orbitOn ? 32 : 26, fontWeight: 900, lineHeight: orbitOn ? "32px" : 1.1, whiteSpace: "nowrap" }}>{sc.name}</span>
                    {!orbitOn && <i style={{ width: phone ? 36 : 100, height: 1.5, background: "rgba(0,240,255,.55)" }} />}
                  </div>
                {orbitOn && (() => {
                  // 탐사 레벨(행성마다 따로) — 막대를 누르면 레벨표: 단계마다 필요한 탐사 수 · 탐사 XP · Lv.5 보상, 다음 레벨까지 남은 탐사
                  const needs = masteryNeedsOf(sc.key, view.planetRules), pct = masteryPctOf(sc.key, view.planetRules);
                  const cnt = view.scanN?.[sc.key] || 0, lv = masteryOf(cnt, needs), top5 = lv >= needs.length;
                  const prev = lv ? needs[lv - 1] : 0, next = needs[lv];
                  const reward = (view.masteryReward || []).join("  ");
                  return (
                    <div style={{ marginTop: 10, display: "flex", flexDirection: "column", alignItems: "center", pointerEvents: "auto" }}>
                      <button type="button" data-coach="title" aria-expanded={lvOpen} onClick={() => { sfx.pick(); setLvOpen((o) => !o); }} style={{ display: "inline-flex", alignItems: "center", gap: 10, height: 26, padding: "0 4px", background: "none", border: 0, outline: "none", cursor: "pointer", fontSize: 13, fontWeight: 800, color: SP.sub }}>
                            탐사 레벨
                            <SegBar n={lv} w={26} />
                            <b style={{ fontSize: 16, fontWeight: 900, color: SP.hi, ...NUM }}>Lv.{lv}</b>
                            <svg aria-hidden viewBox="0 0 24 24" width="16" height="16" fill="none" stroke={lvOpen ? SP.hi : SP.sub} strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.01" /></svg>
                      </button>
                      {lvOpen && (
                        <Frame cut={12} style={{ marginTop: 10, width: 380, animation: calm ? "none" : "explore-in .16s ease both" }} inner={{ padding: "16px 4px 10px" }}>
                          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", padding: "0 14px" }}>
                            <b style={{ fontSize: 15, fontWeight: 900, color: "#fff" }}>탐사 레벨</b>
                            <span style={{ fontSize: 13, fontWeight: 800, color: SP.sub }}>{top5 ? "최고 레벨" : <>다음 레벨까지 <b style={{ color: "#fff", ...NUM }}>탐사 {next - cnt}번</b></>}</span>
                          </div>
                          <div style={{ margin: "10px 14px 8px", height: 4, background: SEG_OFF }}><i style={{ display: "block", height: 4, width: `${top5 ? 100 : Math.round(((cnt - prev) / Math.max(1, next - prev)) * 100)}%`, background: top5 ? SP.amber : SP.hi }} /></div>
                          {needs.map((need, i) => {
                            const L = i + 1, done = lv >= L, cur = lv === L;
                            return (
                              <div key={L} style={{ display: "flex", alignItems: "center", gap: 12, height: 34, padding: "0 12px", whiteSpace: "nowrap", background: cur ? "rgba(127,233,255,.08)" : "transparent", boxShadow: cur ? `inset 2px 0 0 ${SP.hi}` : "none", textAlign: "left" }}>
                                <b style={{ width: 42, fontSize: 13, fontWeight: 900, color: done ? (L >= needs.length ? SP.amber : SP.hi) : SP.dim, ...NUM }}>Lv.{L}</b>
                                <span style={{ width: 64, fontSize: 13, fontWeight: 800, color: done ? SP.text : SP.dim, ...NUM }}>탐사 {need}회</span>
                                <span style={{ flex: 1, fontSize: 13, fontWeight: 800, color: done ? SP.text : SP.dim, ...NUM }}>탐사 XP +{L * pct}%</span>
                                {L === needs.length && reward && <span style={{ fontSize: 12, fontWeight: 900, color: SP.amber }}>{reward}</span>}
                              </div>
                            );
                          })}
                        </Frame>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </>
        )}

        {/* ── 프롤로그 「끊기지 않은 신호」 — 📌 11/8 시안 "이대로 넣어": 항해에 처음 들어올 때 한 번(기록 탭에서 다시 보기)
               초승 정거장을 오른쪽으로 비켜 두고 고르게 어둡게, 왼쪽에 제목 + 한 줄씩 찍힘(지난 줄 옅게 · 지금 줄 밝게) → 「출항」. 누르면 다음 줄, 오른쪽 위 「건너뛰기」 ── */}
        {phase === "prologue" && pro && live && (() => {
          const LX = win ? padX : Math.round(W * 0.08), TY = win ? padY : Math.round(H * 0.24), lowW = win && L.tiny, TW = win ? (lowW ? W - padX * 2 : side ? Math.min(Math.round(W * 0.5), 480) : padW) : Math.round(W * 0.37);
          const lines = EXPLORE_PROLOGUE.lines;
          return (
            <div onClick={proAdvance} style={{ position: "absolute", inset: 0, background: "rgba(4,6,18,.5)" }}>
              <button type="button" onClick={(e) => { e.stopPropagation(); finishPrologue(); }} style={{ position: "absolute", ...(win ? { right: 6, top: 6, height: 44, padding: "0 10px" } : { right: 28, top: 26 }), display: "flex", alignItems: "center", gap: 6, background: "none", border: 0, color: SP.sub, fontSize: 14, fontWeight: 800, outline: "none", cursor: "pointer" }}>
                {pro.replay ? "닫기" : "건너뛰기"}
                <svg aria-hidden viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 5l7 7-7 7M13 5l7 7-7 7" /></svg>
              </button>
              <FitY max={win ? H - TY - (lowW ? 14 : 62) : Infinity} style={{ position: "absolute", left: LX, top: TY, width: TW }}>
                <p style={{ fontSize: 12, fontWeight: 900, color: SP.amber, letterSpacing: ".12em" }}>프롤로그</p>
                <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 18 }}>
                  <span style={{ fontSize: phone ? 24 : 30, fontWeight: 900, color: "#fff", whiteSpace: "nowrap" }}>{EXPLORE_PROLOGUE.title}</span>
                  <i style={{ flex: 1, height: 1.5, background: "rgba(0,240,255,.55)" }} />
                </div>
                <div style={{ marginTop: lowW ? 12 : phone ? 24 : 34, display: "flex", flexDirection: "column", gap: lowW ? 7 : phone ? 14 : 18 }}>
                  {lines.map((l, i) => {
                    if (i > pro.line && !win) return null;
                    const cur = i === pro.line, font = { fontSize: lowW ? 14 : cur ? (phone ? 17 : 19) : phone ? 15 : 17, fontWeight: cur ? 800 : 700, lineHeight: lowW ? 1.45 : 1.6, color: cur ? "#fff" : "#9fb0d6", wordBreak: "keep-all" };
                    // 창 — 글이 찍히는 동안 줄 자리가 늘지 않게(크기 맞춤이 흔들리지 않게) 다 찍힌 글을 투명하게 깔아 둔다
                    if (win) return <p key={i} style={{ ...font, display: "grid", visibility: i > pro.line ? "hidden" : undefined }}><span aria-hidden style={{ gridArea: "1 / 1", visibility: "hidden" }}>{l}</span><span style={{ gridArea: "1 / 1" }}>{cur ? l.slice(0, pro.typed) : l}</span></p>;
                    return <p key={i} style={font}>{cur ? l.slice(0, pro.typed) : l}</p>;
                  })}
                </div>
                {(proDone || win) && (
                  <button type="button" className="explore-main" onClick={(e) => { e.stopPropagation(); finishPrologue(); }} style={{ ...mainBtn(true), marginTop: lowW ? 14 : phone ? 28 : 40, height: lowW ? 44 : 52, width: lowW ? 160 : 180, fontSize: lowW ? 16 : 17, visibility: proDone ? undefined : "hidden", animation: calm || !proDone ? "none" : "explore-in .3s ease both" }}>{pro.replay ? "닫기" : "출항"}</button>
                )}
              </FitY>
              <div style={{ position: "absolute", left: LX, ...(lowW ? { top: 16 } : { bottom: phone ? 24 : 44 }), display: "flex", alignItems: "center", gap: 12, color: SP.sub, fontSize: 12, fontWeight: 800, pointerEvents: "none" }}>
                <svg aria-hidden width="120" height="24" viewBox="0 0 120 24"><path d="M0 12 H18 L24 4 L30 20 L36 8 L42 16 L48 12 H70 L74 6 L78 18 L82 12 H120" fill="none" stroke={SP.hi} strokeWidth="1.8" strokeLinejoin="round" strokeDasharray="3 3" className={calm ? "" : "explore-flow"} /></svg>
                <span style={{ letterSpacing: ".06em" }}>선발대 주파수 수신 중</span>
              </div>
            </div>
          );
        })()}

        {/* ── 탐사 지점 — 📌 11/7 운영자 "착륙 지점 UI 좀 구리다" → 시안 exploreland 합격:
               행성 위 탐사 격자(위도 띠 · 경도 호, 행성 안쪽만) + 천천히 내려오는 스캔 줄 · 세 지점 = 표면 고리 두 겹 + 계단 빛기둥 + 마름모 신호 머리 + α-07 같은 좌표 꼬리표
               · 손 대면 조준 모서리 · 고르면 배에서 탐사 광선(스캔이 빨라짐) · 결과는 보너스 자리 금색(길게 솟음) · 고른 자리 흰색 · 나머지 흐리게 ── */}
        {phase === "land" && land && live && inScene && (() => {
          const ly = cy + landShift, PR = bigR * landZoom, rp = PR * 0.56, shipX = shipL + SHIP_BIG / 2, shipY = shipT + SHIP_BIG / 2;
          // 접은 채 눕힌 낮은 화면(tiny)은 빛기둥을 줄이고 지점 셋을 옆으로 벌린다
          const flat = !!L?.tiny, spots = flat ? [[-0.74, -0.04], [0, -0.16], [0.74, 0.12]].map(([a, b]) => [Math.round(cx + a * PR), Math.round(ly + b * PR)]) : [-150, -42, 64].map((a) => [Math.round(cx + Math.cos((a * Math.PI) / 180) * rp), Math.round(ly + Math.sin((a * Math.PI) / 180) * rp * 0.82)]);
          const res = land.result;
          // 지점 이름 = 그리스 문자 + 좌표 번호(11/8 운영자 "뜻보다는 약간 있어보이면 · 좌표가 좋기야"). 번호는 행성 키로 정해져 같은 행성이면 늘 같다(10~98)
          const seed = [...(sc?.key || "")].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
          const NAMES = ["α", "β", "γ"].map((g, i) => `${g}-${String((((seed >>> (i * 7)) ^ (i * 2654435761)) >>> 0) % 89 + 10)}`);
          const title = res ? (res.hit ? "보너스 발견" : "탐사 완료") : "탐사 지점 선택";
          const textW = (s) => [...s].reduce((w, ch) => w + (/[가-힣]/.test(ch) ? 14 : ch === " " ? 4 : 8.5), 0);
          // 빗나가면 보너스가 있던 자리는 알려 주지 않는다(11/7 운영자 "보너스 위치는 왜 표기하는 겨")
          // 연습 도구 「보너스 자리 보기」를 켰으면(연습 문서만 서버가 자리를 보낸다) 고르기 전에도 그 자리를 금색으로
          const knownBonus = !res && typeof view?.landing?.bonusAt === "number" ? view.landing.bonusAt : null;
          const tagOf = (i) => (res ? (res.hit && res.bonusAt === i ? `보너스 ${res.bonus || ""}`.trim() : land.picked === i ? "선택 지점" : NAMES[i]) : knownBonus === i ? `${NAMES[i]} 보너스` : NAMES[i]);
          return (
            <>
              <svg width={W} height={H} aria-hidden style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", animation: calm ? "none" : "explore-in .5s ease .45s both" }}>
                <defs>
                  <clipPath id="explore-land-pl"><circle cx={cx} cy={ly} r={PR - 2} /></clipPath>
                </defs>
                {!res && (
                  <g clipPath="url(#explore-land-pl)" stroke="#00f0ff" fill="none">
                    {[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((k) => {
                      const y = ly + k * PR * 0.22, half = Math.sqrt(Math.max(0, PR * PR - (y - ly) ** 2));
                      return <ellipse key={`a${k}`} cx={cx} cy={y} rx={half} ry={half * 0.12} strokeOpacity=".16" strokeWidth="1" />;
                    })}
                    {[1, 2, 3].map((k) => <ellipse key={`b${k}`} cx={cx} cy={ly} rx={(k * PR) / 3.2} ry={PR} strokeOpacity=".12" strokeWidth="1" />)}
                    <line x1={cx} x2={cx} y1={ly - PR} y2={ly + PR} strokeOpacity=".12" strokeWidth="1" />
                    {/* 스캔 고리 — 📌 11/7 운영자 "훑는 레이저 바가 너무 평면적이라 어색해" → 곧은 막대 대신 구를 감싸는 위도 고리가 위에서 아래로(앞쪽 호는 밝게 + 뒤따르는 옅은 띠, 뒤쪽 호는 옅게). 굵기 · 둥글기가 자리마다 바뀌어 입체로 보인다 */}
                    {(() => {
                      // 📌 11/7 운영자 "여기 부분 내려가면서 UI 망가진다"(아래쪽에서 굵은 띠가 행성 폭과 어긋남) — 띠마다 자기 위도의 폭 · 둥글기를 따로 계산하고, 극 쪽으로 갈수록 옅어져 사라진다
                      const N = 24, ts = Array.from({ length: N + 1 }, (_, k) => -0.94 + (1.88 * k) / N);
                      const arc = (t0, sweep) => {
                        const t = Math.max(-0.97, Math.min(0.97, t0)), y = ly + t * PR, half = Math.sqrt(Math.max(0.0001, 1 - t * t)) * PR, ry = Math.max(0.5, half * 0.12);
                        return `M${(cx - half).toFixed(1)} ${y.toFixed(1)}A${half.toFixed(1)} ${ry.toFixed(1)} 0 0 ${sweep} ${(cx + half).toFixed(1)} ${y.toFixed(1)}`;
                      };
                      const fade = (t) => { const v = Math.abs(t); return v < 0.68 ? 1 : Math.max(0, 1 - (v - 0.68) / 0.26); };
                      const dur = land.scanning ? "1.1s" : "3.6s";
                      const layer = (lag, sweep, op, props) => (
                        <path d={arc(calm ? 0 : -0.94 - lag, sweep)} fill="none" strokeLinecap="butt" strokeOpacity={calm ? op : 0} {...props}>
                          {!calm && <animate attributeName="d" values={ts.map((t) => arc(t - lag, sweep)).join(";")} dur={dur} repeatCount="indefinite" />}
                          {!calm && <animate attributeName="stroke-opacity" values={ts.map((t) => (op * fade(t - lag)).toFixed(3)).join(";")} dur={dur} repeatCount="indefinite" />}
                        </path>
                      );
                      return (
                        <g key={dur}>
                          {layer(0, 1, 0.22, { stroke: "#00f0ff", strokeWidth: 1.5 })}
                          {layer(0.06, 0, 0.1, { stroke: "#00f0ff", strokeWidth: 5 })}
                          {layer(0.03, 0, 0.18, { stroke: "#00f0ff", strokeWidth: 3 })}
                          {layer(0, 0, 0.9, { stroke: "#7ff3ff", strokeWidth: 2.2 })}
                        </g>
                      );
                    })()}
                  </g>
                )}
                <circle cx={cx} cy={ly} r={PR + 14} stroke="#00f0ff" strokeOpacity=".35" strokeWidth="1.5" strokeDasharray="3 9" fill="none" />
                {land.picked != null && (
                  <line x1={shipX} y1={shipY} x2={spots[land.picked][0]} y2={spots[land.picked][1]} stroke="#00f0ff" strokeOpacity={land.scanning ? 0.85 : 0.4} strokeWidth="2" strokeDasharray="4 7" className={calm ? "" : "explore-flow explore-flow-on"} />
                )}
                {spots.map(([x, y], i) => {
                  // 📌 11/8 운영자 "이거 좀 아쉽달까 · 그 꺾쇠가 좀 아쉽긴해" → 시안 탐사표식-표적시안.png 첫 줄(B 홀로그램 + T1 조여드는 고리) 합격 "1 ㄱ"
                  //    위 = 세 가닥 가는 빛 + 떠 있는 팔면체(면마다 밝기 · 허리 고리) + 모서리 깎은 꼬리표(글자 크게 · 굵기 700 — 굵은 γ 가 V 로 읽혔다)
                  //    땅 = 마디 넷 고리가 돌다가, 손 대거나 고르면 바깥 굵은 호 넷이 조여 들어와 잠김(바깥 눈금 넷 + 물결 한 겹). 네 귀퉁이 꺾쇠는 뺐다
                  const isBonus = !!res && res.hit && res.bonusAt === i, isPick = land.picked === i, dim = !!res && !isBonus && !isPick;
                  const gold = isBonus || (!res && knownBonus === i), white = !gold && (res ? isPick : isPick || hoverSpot === i);
                  const col = res && !isBonus && !isPick ? "#6b6498" : gold ? "#ffd36b" : white ? "#ffffff" : "#7ff3ff";
                  const [mid, low] = col === "#ffd36b" ? ["#c98a2a", "#7a4a16"] : col === "#ffffff" ? ["#b9c6d6", "#6b7590"] : col === "#6b6498" ? ["#4a4570", "#2a2648"] : ["#1fbfd6", "#0b4f66"];
                  const tall = flat ? (isBonus ? 78 : 58) : isBonus ? 124 : 92, hy = y - tall - 18, tag = tagOf(i), one = [...tag].length === 1, tw = Math.max(32, Math.round(textW(tag) + 18));
                  const aim = (!res && (hoverSpot === i || isPick)) || (!!res && (isPick || (res.hit && isBonus)));
                  const RX = 34, RY = 11, ep = (a, rx, ry) => [x + Math.cos((a * Math.PI) / 180) * rx, y + Math.sin((a * Math.PI) / 180) * ry];
                  const arcD = (a) => { const [x0, y0] = ep(a - 16, RX, RY), [x1, y1] = ep(a + 16, RX, RY); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${RX} ${RY} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
                  const tx = x + 24, ty = hy - 13;
                  return (
                    <g key={i} opacity={dim ? 0.35 : 1}>
                      {/* 땅 — 고리(잠기기 전엔 마디 넷이 돈다) + 가운데 판 */}
                      <ellipse cx={x} cy={y} rx={RX} ry={RY} fill="none" stroke="#0a0816" strokeOpacity=".5" strokeWidth="5" />
                      {aim ? <ellipse cx={x} cy={y} rx={RX} ry={RY} fill="none" stroke={col} strokeWidth="2" />
                        : <ellipse cx={x} cy={y} rx={RX} ry={RY} fill="none" stroke={col} strokeWidth="1.5" pathLength="100" strokeDasharray="19 6" style={calm ? undefined : { animation: "explore-mk-dash 1.6s linear infinite" }} />}
                      <ellipse cx={x} cy={y} rx="13" ry="4.2" fill={col} fillOpacity={aim ? 0.5 : 0.25} stroke={col} strokeWidth="1" />
                      {aim && (
                        <>
                          <g style={calm ? undefined : { transformBox: "fill-box", transformOrigin: "center", animation: "explore-mk-lock .32s steps(4) both" }}>
                            {[45, 135, 225, 315].map((a) => <g key={a}><path d={arcD(a)} stroke="#0a0816" strokeOpacity=".55" strokeWidth="6" fill="none" /><path d={arcD(a)} stroke={col} strokeWidth="3" fill="none" /></g>)}
                          </g>
                          <g style={calm ? undefined : { animation: "explore-mk-show .2s steps(2) .3s both" }}>
                            {[0, 90, 180, 270].map((a) => { const [x0, y0] = ep(a, RX + 4, RY + 1.5), [x1, y1] = ep(a, RX + 10, RY + 4); return <path key={a} d={`M${x0} ${y0}L${x1} ${y1}`} stroke={col} strokeWidth="2" />; })}
                            <ellipse cx={x} cy={y} rx={RX + 16} ry={RY + 5.5} fill="none" stroke={col} strokeOpacity=".3" strokeWidth="1" />
                          </g>
                        </>
                      )}
                      {/* 세 가닥 빛 */}
                      {[[0, 1, 1.5], [-4, 0.45, 1], [4, 0.45, 1]].map(([dx, op, w]) => <rect key={dx} x={x + dx - w / 2} y={hy + 22} width={w} height={tall - 30} fill={col} fillOpacity={op} />)}
                      {/* 떠 있는 팔면체 · 꼬리표 — 두 칸씩 떴다 내려온다 */}
                      <g style={calm ? undefined : { animation: `explore-mk-bob 1.6s steps(1) ${-i * 0.5}s infinite` }}>
                        <path d={`M${x} ${hy - 15}L${x + 11} ${hy}L${x} ${hy + 15}L${x - 11} ${hy}Z`} fill="#0a0816" stroke="#0a0816" strokeWidth="4" />
                        <path d={`M${x} ${hy - 15}L${x - 11} ${hy}L${x} ${hy}Z`} fill={col === "#6b6498" ? "#9a97b8" : "#ffffff"} />
                        <path d={`M${x} ${hy - 15}L${x + 11} ${hy}L${x} ${hy}Z`} fill={col} />
                        <path d={`M${x} ${hy + 15}L${x - 11} ${hy}L${x} ${hy}Z`} fill={mid} />
                        <path d={`M${x} ${hy + 15}L${x + 11} ${hy}L${x} ${hy}Z`} fill={low} />
                        <ellipse cx={x} cy={hy} rx="19" ry="4.5" fill="none" stroke={col} strokeOpacity=".75" strokeWidth="1" />
                        <path d={`M${tx + 6} ${ty}H${tx + tw}V${ty + 20}L${tx + tw - 6} ${ty + 26}H${tx}V${ty + 6}Z`} fill="#0d0b1f" fillOpacity=".92" stroke={col} strokeWidth="1.5" />
                        <text x={tx + tw / 2} y={ty + (one ? 19 : 18)} textAnchor="middle" fill={col} fontSize={one ? 18 : 14} fontWeight="700">{tag}</text>
                      </g>
                    </g>
                  );
                })}
              </svg>
              {/* 제목 — 상자 없이 가는 선 사이 글자 */}
              <div style={{ position: "absolute", left: 0, right: 0, top: phone ? 60 : 92, display: "flex", alignItems: "center", justifyContent: "center", gap: 22, pointerEvents: "none", animation: calm ? "none" : "explore-in .4s ease .4s both" }}>
                <i style={{ width: phone ? 40 : 100, height: 1.5, background: "rgba(0,240,255,.55)" }} />
                <span style={{ color: "#fff", fontSize: phone ? 17 : 20, fontWeight: 900 }}>{title}</span>
                <i style={{ width: phone ? 40 : 100, height: 1.5, background: "rgba(0,240,255,.55)" }} />
              </div>
              {/* 누르는 자리 — 고리부터 꼬리표까지 */}
              {spots.map(([x, y], i) => (
                <button
                  key={i}
                  type="button"
                  disabled={land.picked != null}
                  onMouseEnter={() => setHoverSpot(i)}
                  onMouseLeave={() => setHoverSpot((h) => (h === i ? null : h))}
                  onFocus={() => setHoverSpot(i)}
                  onBlur={() => setHoverSpot((h) => (h === i ? null : h))}
                  onClick={() => pickSpot(i)}
                  aria-label={`탐사 지점 ${NAMES[i]}`}
                  style={{ position: "absolute", left: x - 46, top: y - (flat ? 98 : 132), width: 112, height: flat ? 128 : 162, background: "transparent", border: 0, padding: 0, outline: "none", cursor: land.picked != null ? "default" : "pointer" }}
                />
              ))}
            </>
          );
        })()}

        {/* ── 행성 이야기(첫 도착 때 한 번) — 글자를 찍고 「계속」이면 탐사 지점으로. 누르면 글자 찍기를 건너뜀 ── */}
        {phase === "story" && scene && live && (
          <div style={{ position: "absolute", ...(win ? talkBox : { left: Math.round((W - Math.min(760, W - 60)) / 2), width: Math.min(760, W - 60), bottom: 28 }), animation: calm ? "none" : "explore-in .35s ease both" }} onClick={() => typing && setTyped(evText.length)}>
            <FitY max={win ? H - (side ? 72 : 130) : Infinity} origin={side ? "100% 50%" : "50% 100%"} style={{ flexShrink: 0, width: "100%" }}>
            <Frame cut={16} inner={{ padding: phone ? "18px 16px 14px" : "22px 26px 18px" }}>
              {/* 다 찍힌 글을 투명하게 깔아 상자 높이를 처음부터 잡아 둔다(찍는 동안 상자가 늘어나지 않게) */}
              <div style={{ display: "grid", color: SP.text, fontSize: phone ? 16 : 18, fontWeight: 700, lineHeight: 1.7, wordBreak: "keep-all", whiteSpace: "pre-line" }}>
                <p aria-hidden style={{ gridArea: "1 / 1", visibility: "hidden" }}>{evText}</p>
                <p style={{ gridArea: "1 / 1" }}>{evText.slice(0, typed)}</p>
              </div>
              <div style={{ marginTop: 12, display: "flex", justifyContent: "flex-end", visibility: typing ? "hidden" : "visible" }}>
                <button type="button" className="explore-main" onClick={(e) => { e.stopPropagation(); storyDone(); }} style={{ ...mainBtn(true), height: 42, minWidth: 110, padding: "0 18px", fontSize: 15 }}>계속</button>
              </div>
            </Frame>
            </FitY>
          </div>
        )}

        {/* ── 사건 글상자 — 사건 이름은 판 위 작은 금색 글자, 고르기는 가는 선 칸(손 대면 시안) ── */}
        {phase === "event" && ev && live && (
          <div style={{ position: "absolute", ...(win ? talkBox : { left: Math.round((W - Math.min(860, W - 60)) / 2), width: Math.min(860, W - 60), bottom: 22 }) }} onClick={() => typing && setTyped(evText.length)}>
            <FitY max={win ? H - (side ? 72 : 130) : Infinity} origin={side ? "100% 50%" : "50% 100%"} style={{ flexShrink: 0, width: "100%" }}>
            <Frame cut={16} inner={{ padding: phone ? "16px 16px 16px" : "20px 24px 20px" }}>
              <p style={{ fontSize: 12, fontWeight: 900, color: SP.amber, letterSpacing: ".04em" }}>{ev.name}</p>
              <p style={{ marginTop: 8, color: "#fff", fontSize: phone ? 17 : 21, fontWeight: 800, lineHeight: 1.45, minHeight: phone ? 50 : 32, wordBreak: "keep-all" }}>{evText.slice(0, typed)}</p>
              <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 8, visibility: typing ? "hidden" : "visible" }}>
                {ev.choices.map((c, i) => {
                  const on = focusIdx === i, chosen = picked === i;
                  return (
                    <button key={i} type="button" disabled={picked != null} onMouseEnter={() => setFocusIdx(i)} onClick={(e) => { e.stopPropagation(); choose(i); }} style={{ display: phone ? "block" : "flex", alignItems: "center", justifyContent: "space-between", textAlign: "left", minHeight: 46, padding: phone ? "8px 14px" : "0 18px", background: chosen ? SP.hi : on ? SP.sel : "transparent", border: `1px solid ${chosen || on ? SP.hi : "rgba(127,233,255,.22)"}`, color: chosen ? SP.ink : "#fff", outline: "none", cursor: picked != null ? "default" : "pointer" }}>
                      <span style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15, fontWeight: 900 }}>
                        <i style={{ width: 7, height: 7, background: chosen ? SP.ink : on ? SP.hi : "rgba(127,233,255,.3)", transform: "rotate(45deg)", flexShrink: 0 }} />
                        {c.label}
                      </span>
                      {c.sub && <span style={{ display: "block", fontSize: 12, fontWeight: 700, color: chosen ? SP.ink : SP.sub, marginTop: phone ? 2 : 0, paddingLeft: phone ? 17 : 0 }}>{c.sub}</span>}
                    </button>
                  );
                })}
              </div>
            </Frame>
            </FitY>
          </div>
        )}

        {/* ── 보상 — 📌 11/8 운영자 시안 A · C 합격: 첫 도착은 C 보상 카드(확인 단추 가운데), 다시 하는 탐사 · 사건은 A 탐사 보고 판. 행성은 뒤에 그대로(어둡게만) ── */}
        {phase === "reward" && reward && live && (() => {
          const rows = reward.rows.slice(0, reward.shown), inAnim = calm ? "none" : "explore-in .25s ease both";
          // 숙련 · 기록 조각 — 보상 줄을 다 보인 뒤 아래에
          // 창 — 처음부터 다 놓인 자리를 잡고 하나씩 나타나게(크기 맞춤 · 단추 자리가 흔들리지 않게). 가로 화면은 왼쪽 보상 · 오른쪽 숙련과 확인
          const pl = reward.planet, more = !!pl && !!(pl.frag || pl.mastery), split = win && side && more, fullW = Math.min(W - 32, split ? 820 : RW_REPORT), blockW = split ? (fullW - 16) / 2 : fullW, tight = win && H < 760;
          const cells = win ? reward.rows : rows, cellFx = (i) => (i < reward.shown ? { animation: inAnim } : { visibility: "hidden" });
          const planetBlocks = (rewardDone || win) && more ? (
            <div key={rewardDone ? "on" : "off"} style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", visibility: rewardDone ? undefined : "hidden" }}>
              {pl.frag && (
                <div style={{ border: "1px solid rgba(127,233,255,.35)", background: "rgba(127,233,255,.05)", padding: tight ? "10px 14px" : "14px 16px", textAlign: "left", animation: inAnim }}>
                  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
                    <b style={{ fontSize: 15, fontWeight: 900, color: "#fff" }}>선발대 기록 조각</b>
                    <span style={{ fontSize: 14, fontWeight: 900, color: SP.hi, ...NUM }}>{pl.frag.count}<span style={{ color: SP.sub }}> / {reward.total}</span></span>
                  </div>
                  {!tight && <p style={{ marginTop: 4, fontSize: 12, fontWeight: 800, color: SP.sub }}>{NODE_NAME[pl.frag.key]}</p>}
                  <div style={{ marginTop: tight ? 8 : 12 }}>
                    <Tape keys={view.nodes.map((n) => n.key)} found={view.frags || [pl.frag.key]} hot={pl.frag.key} width={blockW - 44 - 34 + (split ? 34 : 0)} />
                  </div>
                  <p style={{ marginTop: tight ? 8 : 12, paddingLeft: 12, borderLeft: `2px solid ${SP.hi}`, fontSize: tight ? 14 : 15, fontWeight: 700, lineHeight: tight ? 1.5 : 1.6, color: SP.text, wordBreak: "keep-all" }}>{EXPLORE_FRAGS[pl.frag.key]}</p>
                </div>
              )}
              {pl.finale && (
                <div style={{ border: `1px solid ${SP.amber}`, background: "rgba(255,195,90,.07)", padding: "14px 16px", textAlign: "left", animation: inAnim }}>
                  <b style={{ fontSize: 15, fontWeight: 900, color: SP.amber }}>{EXPLORE_FINALE.title}</b>
                  {EXPLORE_FINALE.lines.map((l, i) => <p key={i} style={{ marginTop: i ? 2 : 8, fontSize: 15, fontWeight: 700, lineHeight: 1.6, color: SP.text, wordBreak: "keep-all" }}>{l}</p>)}
                </div>
              )}
              {pl.mastery && (
                <div style={{ border: "1px solid rgba(127,233,255,.3)", padding: tight ? "9px 14px" : "12px 16px", display: "flex", alignItems: "center", gap: 12, whiteSpace: "nowrap", animation: inAnim }}>
                  {(!win || blockW >= 380) && <SegBar n={pl.mastery.to} />}
                  <b style={{ fontSize: 15, fontWeight: 900, color: "#fff" }}>탐사 레벨 {pl.mastery.to}</b>
                  <span style={{ flex: 1 }} />
                  <span style={{ fontSize: 13, fontWeight: 800, color: SP.sub }}>탐사 XP</span>
                  <b style={{ fontSize: 15, fontWeight: 900, color: SP.hi, ...NUM }}>+{pl.mastery.to * masteryPctOf(pl.node, view?.planetRules)}%</b>
                </div>
              )}
            </div>
          ) : null;
          if (reward.style === "cards") {
            const n = reward.rows.length, colN = split ? (n > 4 ? 3 : Math.min(2, n)) : n > 4 ? (W >= 600 ? 4 : 3) : 2, cg = colN > 2 ? 8 : 12, small = win && colN > 2 && W < 1000;
            const CW = win ? Math.min(172, Math.floor(((split ? blockW : W - 32) - cg * (colN - 1)) / Math.max(1, colN))) : 168, CH = win ? (split && H < 460 ? 92 : small ? (tight ? 112 : 124) : 150) : 196, ic = CH < 100 ? 28 : CH < 150 ? 36 : 48;
            const confirm = (
              <div style={{ marginTop: win ? (split ? 12 : 18) : 28, ...(tight && !split && more ? { width: fullW } : null), display: "flex", flexDirection: split || (tight && more) ? "row" : "column", alignItems: "center", gap: 12, visibility: rewardDone ? "visible" : "hidden" }}>
                {reward.first && <span style={{ fontSize: 13, fontWeight: 800, color: SP.sub, whiteSpace: "nowrap" }}>도착 기록 <b style={{ color: "#fff", ...NUM }}>{reward.count} / {reward.total}</b></span>}
                <button type="button" className="explore-main" onClick={toMap} style={{ ...mainBtn(true), height: 46, width: 150, fontSize: 16, marginLeft: split || (tight && more) ? "auto" : 0 }}>확인</button>
              </div>
            );
            return (
              <div style={{ position: "absolute", inset: 0, background: "rgba(4,6,18,.58)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: win ? "50px 16px 10px" : "70px 16px 20px" }}>
                <FitY max={win ? H - 64 : Infinity} origin="50% 50%" style={{ flexShrink: 0, width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
                <span style={{ fontSize: 13, fontWeight: 900, color: SP.amber, letterSpacing: ".08em", marginBottom: 8 }}>{reward.head}</span>
                <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
                  <i style={{ width: phone ? 36 : 100, height: 1.5, background: "rgba(0,240,255,.55)" }} />
                  <span style={{ fontSize: phone ? 22 : 28, fontWeight: 900, color: "#fff", whiteSpace: "nowrap" }}>{reward.title}</span>
                  <i style={{ width: phone ? 36 : 100, height: 1.5, background: "rgba(0,240,255,.55)" }} />
                </div>
                {reward.note && <p style={{ marginTop: 12, maxWidth: 560, textAlign: "center", fontSize: 15, fontWeight: 700, color: "#c6d3f2", wordBreak: "keep-all" }}>{reward.note}</p>}
                <div style={{ ...(split ? { marginTop: tight ? 12 : 18, width: fullW, display: "flex", alignItems: "flex-start", gap: 16 } : { display: "contents" }) }}>
                <div style={{ marginTop: !win ? 32 : split ? 0 : tight ? 16 : 22, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: win ? cg : 18, maxWidth: win ? (split ? blockW : colN * CW + (colN - 1) * cg) : Math.min(W - 32, 6 * 186), ...(split ? { width: blockW, flexShrink: 0 } : null), minHeight: CH }}>
                  {cells.map((r, i) => {
                    const t = rewardTone(r);
                    return (
                      <Frame key={i} cut={14} line={t.line} style={{ width: CW, height: CH, ...cellFx(i) }} inner={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: CH < 100 ? 4 : CH < 150 ? 6 : phone ? 8 : 12, padding: win && colN > 2 ? "8px 6px" : "16px 12px", textAlign: "center" }}>
                        <RewardPic r={r} t={t} box={win ? ic : 64} wide={CW - 20} who={who} />
                        <span style={{ fontSize: win ? (CW < 100 ? 13 : colN > 2 ? 15 : 16) : 19, lineHeight: win ? 1.25 : undefined, fontWeight: 900, color: "#fff", wordBreak: "keep-all", ...NUM }}>{r.label}</span>
                        {rewardSub(r) && <span style={{ fontSize: win && CW < 100 ? 11 : 12, lineHeight: win ? 1.25 : undefined, fontWeight: 800, color: SP.sub, wordBreak: "keep-all" }}>{win && colN > 2 ? rewardSub(r).replace("도착 기록 ", "") : rewardSub(r)}</span>}
                      </Frame>
                    );
                  })}
                </div>
                {split && <div style={{ width: blockW, flexShrink: 0 }}>{planetBlocks}{confirm}</div>}
                </div>
                {!split && planetBlocks && <div style={{ marginTop: win ? 16 : 22, width: Math.min(RW_REPORT, W - 32) }}>{planetBlocks}</div>}
                {!split && confirm}
                </FitY>
              </div>
            );
          }
          return (
            <div style={{ position: "absolute", inset: 0, background: "rgba(4,6,18,.58)", display: "flex", alignItems: "center", justifyContent: "center", padding: win ? "50px 16px 10px" : 16 }}>
              <FitY max={win ? H - 64 : Infinity} origin="50% 50%" style={{ flexShrink: 0 }}>
              <Frame cut={16} style={{ width: fullW }} inner={{ padding: "20px 22px" }}>
                <p style={{ fontSize: 12, fontWeight: 900, color: SP.hi, letterSpacing: ".06em" }}>{reward.head}</p>
                <p style={{ marginTop: 6, fontSize: phone ? 20 : 23, fontWeight: 900, color: "#fff", lineHeight: 1.3, wordBreak: "keep-all" }}>{reward.title}</p>
                <div style={split ? { marginTop: 14, display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", columnGap: 16, alignItems: "start" } : { display: "contents" }}>
                <div style={{ marginTop: split ? 0 : 16, display: "flex", flexDirection: "column", gap: 8 }}>
                  {cells.map((r, i) => {
                    const t = rewardTone(r);
                    return (
                      <div key={i} style={{ display: "flex", alignItems: "center", gap: 14, minHeight: 58, padding: "8px 14px", boxSizing: "border-box", border: `1px solid ${t.edge}`, background: r.bonus ? "rgba(255,195,90,.07)" : "transparent", ...cellFx(i) }}>
                        <RewardPic r={r} t={t} box={40} wide={72} who={who} />
                        <span style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 800, color: SP.sub }}>{rewardSub(r)}</span>
                        <span style={{ fontSize: 17, fontWeight: 900, color: "#fff", textAlign: "right", wordBreak: "keep-all", ...NUM }}>{r.label}</span>
                      </div>
                    );
                  })}
                  {!reward.rows.length && <p style={{ fontSize: 13, fontWeight: 800, color: SP.dim }}>보상 없음</p>}
                  {!split && planetBlocks}
                </div>
                {split && planetBlocks}
                </div>
                <div style={{ marginTop: 18, display: "flex", alignItems: "center", gap: 16, visibility: rewardDone ? "visible" : "hidden" }}>
                  <div style={{ flex: 1 }}>
                    <p style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 800, color: SP.sub }}><span>도착 기록</span><span style={{ color: "#fff", ...NUM }}>{reward.count} / {reward.total}</span></p>
                    <div style={{ marginTop: 7, height: 4, background: SP.soft }}><i style={{ display: "block", height: 4, width: `${(reward.count / Math.max(1, reward.total)) * 100}%`, background: SP.hi }} /></div>
                  </div>
                  <button type="button" className="explore-main" onClick={toMap} style={{ ...mainBtn(true), height: 46, width: 140, fontSize: 16, flexShrink: 0 }}>확인</button>
                </div>
              </Frame>
              </FitY>
            </div>
          );
        })()}

        {/* ── 탭 쪽 — 「탐구」 · 「기록」(지도 상태에서만, 아래 게임 칸을 덮는다) ── */}
        {stage && live && view && phase === "map" && tab === "atlas" && atlasPage()}
        {stage && live && view && phase === "map" && tab === "log" && logPage()}

        {/* ── 창(폰 · 폴드 · 태블릿) — 행성 · 지도 · 탐구 · 기록 + 아래 판 · 탭(ExplorePhone), 위 한 줄(PhoneTop) ── */}
        {win && live && view && here && !uiOff && (phase === "map" || phase === "fly") && (
          <ExplorePhone
            L={L} view={view} byKey={byKey} tab={tab} sel={sel} mode={mode} infoOpen={infoOpen} atlasSel={atlasSel} logSub={logSub} fragPick={fragPick}
            craft={view.craft} calm={calm} bossOn={bossOn} camRef={camRef} mapRef={mapRef} who={who} tick={tick} nowS={nowS} clockOff={clockOff.current}
            hyper={view.travel ? hyperPlan({ travel: view.travel, rules: view.travelRules, R: view.planetRules, now: nowS() }) : null} hyperWait={hyperWait} scanWait={scanWait} bossBusy={bossBusy} flying={phase === "fly"}
            planFor={(n, m) => routePlan({ from: view.at, to: n.key, cost: n.cost, mode: m, rules: view.travelRules, weather: view.weather || {}, R: view.planetRules, timePct: view.craftTimePct || 100 })}
            on={{
              tab: switchTab, craft: openCraft, info: toggleInfo, scan, boss: startBoss, depart, hyper: goHyper, pick: pickPhone, showMap: showOnMap, atlasPick: setAtlasSel, frag: setFragPick,
              mode: (m) => { sfx.pick(); setMode(m); },
              clear: (dragged) => { if (!dragged) sfx.pick(); setSel(null); },
              atlas: (k) => { sfx.pick(); setAtlasSel(k); setTab("atlas"); },
              prologue: () => startPrologue(true),
            }}
          />
        )}
        {win && live && phase !== "prologue" && (
          <PhoneTop
            L={phase === "map" || phase === "fly" ? L : { ...L, SW: W, side: false }} view={view} fuel={fuelShown ?? view?.fuel ?? 0} flash={fuelFlash} part={regenPart} bgmOff={bgmOff} bgmOpen={help === "bgm"}
            lock={phase === "fly" || phase === "arrive"} bare={phase === "reward" || uiOff}
            left={phase === "map" && tab === "log" && view && !uiOff ? <LogSubs L={L} sub={logSub} onSub={setLogSub} /> : null}
            on={{ close: onClose, craft: () => phase === "map" && openCraft(), fuel: () => setHelp((h) => (h === "fuel" ? null : "fuel")), bgm: () => setHelp((h) => (h === "bgm" ? null : "bgm")) }}
          />
        )}

        {/* ── 게임 칸 — 📌 11/7 운영자 "기본 요소랑 게임 요소는 다 다르게 배치" · "UI 좀 우주 느낌나게 · 전체 다" ──
             stage: 위 = 기본(‹ 나가기 · 탭 · 연습 모드 · 연습 도구 · 음악) / 아래 = 게임(왼쪽 연료 | 도착 기록, 오른쪽 작은 지도, 가운데 목적지 · 항행 칸) */}
        {live && view && stage && (tab === "map" || tab === "orbit") && (phase === "map" || phase === "fly" || phase === "arrive" || phase === "land") && (
          <Frame cut={12} style={{ position: "absolute", left: 20, bottom: 20, width: (canTank(view) ? HUD_W : 340) + (view.craft ? 1 + CRAFT_W : 0), height: 62, ...hudFx }} inner={{ display: "flex", alignItems: "center" }}>
            <button type="button" data-coach="fuel" onClick={() => setHelp((h) => (h === "fuel" ? null : "fuel"))} aria-label={`연료 ${fuelShown ?? view.fuel}칸, 얻는 방법 보기`} style={{ flex: 1, height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", gap: 8, padding: "0 16px", background: "transparent", border: 0, outline: "none", cursor: "pointer", textAlign: "left" }}>
              {/* 11/15 최대 칸을 넘으면 숫자가 호박색 · 「연료」 옆에 「+N」(칸 줄은 최대 칸 그대로) · 다음 빈 칸은 시간 충전만큼 차오름 */}
              <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
                <span style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 800, color: SP.sub }}>연료</span>
                  {(fuelShown ?? view.fuel) > view.tank && <span style={{ fontSize: 12, fontWeight: 900, color: SP.amber, ...NUM }}>+{(fuelShown ?? view.fuel) - view.tank}</span>}
                </span>
                <span style={{ fontSize: 17, lineHeight: 1, fontWeight: 900, color: (fuelShown ?? view.fuel) > view.tank ? SP.amber : "#fff", ...NUM }}>{fuelShown ?? view.fuel}<span style={{ color: SP.dim }}> / {view.tank}</span></span>
              </span>
              <Cells n={Math.min(fuelShown ?? view.fuel, view.tank)} of={view.tank} w={Math.max(6, Math.floor(((canTank(view) ? HUD_W - TANK_W - 126 : 213) - 3 * (view.tank - 1)) / view.tank))} h={10} flash={fuelFlash} part={(fuelShown ?? view.fuel) < view.tank ? regenPart : 0} />
            </button>
            {canTank(view) && (
              <button type="button" onClick={buyTank} disabled={tankBusy} aria-label={`연료 탱크 ${view.tankUp.step}칸 업그레이드, 빙옥 ${view.tankUp.price}`} style={{ width: TANK_W - 14, height: 42, marginRight: 14, flexShrink: 0, padding: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, lineHeight: 1, border: 0, outline: "none", cursor: "pointer", clipPath: cutPoly(8), background: tankAsk ? SP.amber : "rgba(127,233,255,.16)", color: tankAsk ? "#0b0a1e" : "#fff", whiteSpace: "nowrap" }}>
                <span style={{ fontSize: 12, fontWeight: 900 }}>{tankAsk ? "업그레이드" : `탱크 +${view.tankUp.step}칸`}</span>
                <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 13, fontWeight: 900, ...NUM }}><Pixel art={CURRENCY_PIXEL.point} size={16} />{view.tankUp.price}</span>
              </button>
            )}
            <button type="button" data-coach="record" onClick={() => switchTab("log")} style={{ width: 92, height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", gap: 5, padding: "0 16px", background: "transparent", border: 0, outline: "none", cursor: phase === "map" ? "pointer" : "default", textAlign: "left" }}>
              <span style={{ fontSize: 13, fontWeight: 800, color: SP.sub, whiteSpace: "nowrap" }}>도착 기록</span>
              <span style={{ fontSize: 16, fontWeight: 900, color: "#fff", whiteSpace: "nowrap", ...NUM }}>{view.count}<span style={{ color: SP.dim }}> / {view.total}</span></span>
            </button>
            {/* 11/15 기체 칸 — 지금 기체가 늘 보이고, 누르면 정거장에선 바꾸기 창 · 다른 곳에선 안내 한 줄 */}
            {view.craft && (
              <>
                <button type="button" data-coach="craft" onClick={() => phase === "map" && openCraft()} aria-label={`기체 ${CRAFT_NAME[craftKey(view.craft)]}${view.craftSwitch ? ", 바꾸기" : ""}`} style={{ width: CRAFT_W, height: "100%", display: "flex", alignItems: "center", gap: 10, padding: "0 14px 0 12px", background: "transparent", border: 0, outline: "none", cursor: phase === "map" ? "pointer" : "default", textAlign: "left" }}>
                  <CraftShip craft={view.craft} />
                  <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
                    <span style={{ fontSize: 13, fontWeight: 800, color: SP.sub }}>기체</span>
                    <span style={{ fontSize: 16, fontWeight: 900, color: "#fff", whiteSpace: "nowrap" }}>{CRAFT_NAME[craftKey(view.craft)]}</span>
                  </span>
                  <CraftSwap on={!!view.craftSwitch} />
                </button>
              </>
            )}
          </Frame>
        )}
        {/* 작은 지도 — 아래 왼쪽 판과 같은 판. 누르면 그 자리로 화면이 옮겨 간다. 항행 중이면 그 길과 배 자리 */}
        {stage && live && view && phase === "map" && tab === "map" && (
          <div data-coach="mini" style={{ position: "absolute", right: 20, bottom: 20, width: mw + 20, height: mh + 20, ...hudFx }}>
            <div style={{ position: "absolute", inset: 0, background: "var(--ex-fill)", clipPath: cutPoly(12) }} />
            <svg
              width={mw}
              height={mh}
              aria-hidden
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                const r = e.currentTarget.getBoundingClientRect();
                cancelAnimationFrame(glideRaf.current);
                const k = fitScale(e.currentTarget);
                centerOn((e.clientX - r.left) / k / mk, (e.clientY - r.top) / k / mk, true, 520);
                sfx.pick();
              }}
              style={{ position: "absolute", left: 10, top: 10, overflow: "hidden", cursor: "pointer" }}
            >
              {view.edges.map((e) => { const a = byKey[e.a], b = byKey[e.b]; if (!a || !b || e.kind === "far") return null; return <line key={`${e.a}-${e.b}`} x1={a.x * mk} y1={a.y * mk} x2={b.x * mk} y2={b.y * mk} stroke={e.kind === "done" ? SP.hi : "#b9a6ff"} strokeOpacity={e.kind === "done" ? 0.8 : 0.6} strokeWidth="1.2" />; })}
              {view.travel && (() => { const a = byKey[view.travel.from], b = byKey[view.travel.to], pos = travelPos(view); if (!a || !b) return null; return <g><line x1={a.x * mk} y1={a.y * mk} x2={b.x * mk} y2={b.y * mk} stroke={SP.amber} strokeWidth="1.6" />{pos && <rect x={pos.x * mk - 2.5} y={pos.y * mk - 2.5} width="5" height="5" fill="#fff" />}</g>; })()}
              {view.nodes.map((n) => <rect key={n.key} x={n.x * mk - 2} y={n.y * mk - 2} width="4" height="4" fill={n.key === view.at && !view.travel ? SP.hi : n.seen ? "#fff" : SP.dim} />)}
              <svg x="0" y="0" width={mw} height={mh} viewBox={`0 0 ${EXPLORE_W} ${EXPLORE_H}`}>
                <rect ref={miniRef} width={VW} height={VH} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth={1 / mk} />
              </svg>
            </svg>
          </div>
        )}

        {/* ── 기본 칸 ── */}
        {/* 맨 위 탭 — 판 하나에 칸 넷(폭 같음). 고른 칸은 흰 글 + 아래 선 */}
        {stage && live && view && phase === "map" && (
          <Frame cut={12} data-coach="menu" role="tablist" aria-label="항해 메뉴" style={{ position: "absolute", left: "50%", top: 14, width: TAB_W * TABS.length + 2, height: 60, transform: "translateX(-50%)", ...hudFx }} inner={{ display: "flex" }}>
            {TABS.map((t) => {
              const on = tab === t.k;
              return (
                <button key={t.k} type="button" role="tab" aria-selected={on} aria-label={t.l} onClick={() => switchTab(t.k)} className="explore-tab" style={{ position: "relative", width: TAB_W, height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, background: "transparent", color: on ? "#fff" : "#8b9ac6", border: 0, outline: "none", cursor: on ? "default" : "pointer" }}>
                  <TabIcon k={t.k} on={on} />
                  <span style={{ fontSize: 13, fontWeight: 900, lineHeight: "16px" }}>{t.l}</span>
                  {on && <i style={{ position: "absolute", left: 18, right: 18, bottom: 0, height: 3, background: SP.hi }} />}
                </button>
              );
            })}
          </Frame>
        )}
        {/* 닫기 — 왼쪽 위 「‹ 나가기」(창은 PhoneTop 의 ×) */}
        {stage && live && phase !== "prologue" && (
          <button type="button" className="explore-bare" onClick={onClose} disabled={phase === "fly" || phase === "arrive"} style={{ position: "absolute", left: 14, top: 20, height: 40, padding: "0 14px 0 8px", display: "flex", alignItems: "center", gap: 6, background: "transparent", border: 0, outline: "none", clipPath: cutPoly(8), color: "#fff", fontSize: 16, fontWeight: 900, cursor: "pointer", opacity: phase === "fly" || phase === "arrive" ? 0.4 : 1, ...hudFx }}>
            <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
            <span>나가기</span>
          </button>
        )}
        {/* 연습 모드 · 연습 도구 · 음악 — stage 는 오른쪽 위 한 줄. 창은 「연습 모드」 글자 단추 하나(행성 · 지도 왼쪽 위, 장면이 도는 동안은 오른쪽 위) — 음악은 PhoneTop */}
        {live && view && phase !== "reward" && phase !== "prologue" && (() => {
          const badge = view.test && <span style={{ height: 26, padding: "0 10px", display: "flex", alignItems: "center", border: "1px solid rgba(255,195,90,.6)", color: SP.amber, fontSize: 12, fontWeight: 900, background: "rgba(8,10,30,.6)" }}>연습 모드</span>;
          const iconBtn = (key, label, on, onClick, icon, extra = {}) => (
            <button key={key} type="button" className="explore-bare" data-pop={key} onClick={onClick} aria-label={label} aria-expanded={on} style={{ width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center", background: on ? "rgba(127,233,255,.16)" : "transparent", border: 0, outline: "none", clipPath: cutPoly(8), color: "#fff", cursor: "pointer", ...extra }}>{icon}</button>
          );
          const tools = view.test && iconBtn("tools", "연습 도구", help === "tools", () => { setWarpOpen(false); setHelp((h) => (h === "tools" ? null : "tools")); }, <svg aria-hidden viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L4 16.8V20h3.2l5.3-5.3a4 4 0 0 0 5.2-5.4l-2.4 2.4-2.5-.6-.6-2.5z" /></svg>);
          const music = iconBtn("bgm", "배경 음악", help === "bgm", () => setHelp((h) => (h === "bgm" ? null : "bgm")), <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: bgmOff ? SP.dim : undefined }}><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" />{bgmOff && <path d="M3 3l18 18" />}</svg>);
          if (stage) return <div style={{ position: "absolute", right: 20, top: 20, display: "flex", alignItems: "center", gap: 12, ...hudFx }}>{badge}{tools}{music}</div>;
          if (!view.test || uiOff || phase === "fly" || (phase === "map" && ((tab !== "map" && tab !== "orbit") || (tab === "orbit" && infoOpen && !side)))) return null; // 정보를 펴면 판이 그 자리까지 올라온다
          return (
            <button type="button" data-pop="tools" aria-label="연습 도구" aria-expanded={help === "tools"} onClick={() => { setWarpOpen(false); setHelp((h) => (h === "tools" ? null : "tools")); }} style={{ position: "absolute", ...(phase === "map" ? { left: 8 } : { right: 8 }), top: 50, height: 36, padding: "0 8px", display: "flex", alignItems: "center", gap: 6, background: "none", border: 0, outline: "none", cursor: "pointer", color: SP.amber, fontSize: 13, fontWeight: 900, whiteSpace: "nowrap" }}>
              <svg aria-hidden viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L4 16.8V20h3.2l5.3-5.3a4 4 0 0 0 5.2-5.4l-2.4 2.4-2.5-.6-.6-2.5z" /></svg>
              연습 모드
            </button>
          );
        })()}
        {/* 음악 칸 — 끄기 단추 + 크기 10칸(누르거나 끌기 · 방향키) */}
        {live && help === "bgm" && (
          <Frame cut={10} data-pop="bgm" fill={win ? "rgba(8,10,30,.96)" : undefined} style={{ position: "absolute", ...(stage ? { right: 20, top: 72 } : { right: 12, top: 54 }), animation: calm ? "none" : "explore-in .15s ease both" }} inner={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px 8px 8px" }}>
            <button type="button" onClick={toggleBgm} aria-label={bgmOff ? "배경 음악 켜기" : "배경 음악 끄기"} aria-pressed={!bgmOff} style={{ width: 34, height: 34, display: "flex", alignItems: "center", justifyContent: "center", background: bgmOff ? SP.soft : "transparent", border: 0, color: bgmOff ? SP.dim : SP.text, outline: "none", cursor: "pointer" }}>
              <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 9h4l5-4v14l-5-4H4z" />
                {bgmOff ? <path d="M16 9l5 6M21 9l-5 6" /> : <><path d="M16.5 9a4 4 0 0 1 0 6" /><path d="M19 6.5a7.5 7.5 0 0 1 0 11" /></>}
              </svg>
            </button>
            <div
              role="slider"
              tabIndex={0}
              aria-label="배경 음악 크기"
              aria-valuemin={1}
              aria-valuemax={BGM_STEPS}
              aria-valuenow={bgmVol}
              onKeyDown={(e) => {
                const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
                if (!d) return;
                e.preventDefault();
                e.stopPropagation();
                changeVol(bgmVol + d);
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture?.(e.pointerId);
                volFromPointer(e);
              }}
              onPointerMove={(e) => {
                if (e.buttons) volFromPointer(e);
              }}
              style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 30, padding: "3px 2px", cursor: "pointer", outline: "none", touchAction: "none" }}
            >
              {Array.from({ length: BGM_STEPS }, (_, i) => (
                <i key={i} style={{ width: 7, height: 6 + i * 2, background: !bgmOff && i < bgmVol ? SP.hi : SP.soft }} />
              ))}
            </div>
          </Frame>
        )}
        {/* 연습 도구 — 연습 모드에서만(관리자 연습 문서만 바뀜, 보상은 실제로 나가지 않는다) */}
        {live && help === "tools" && view?.test && (() => {
          // 창 — 단추(연습 모드) 바로 아래에 다 들어가게. 낮은 화면은 줄을 낮추고, 행성 고르기를 펴면 그 줄만 남긴다
          const flat = !!L?.tiny, at = flat ? 84 : 88;
          const row = (key, label, sub, on, icon, onClick, disabled = false) => (win && warpOpen && key !== "warp" ? null :
            <button key={key} type="button" disabled={disabled} onClick={onClick} className="explore-row" style={{ width: "100%", height: flat ? 38 : 46, display: "flex", alignItems: "center", gap: 12, padding: "0 14px", borderTop: `1px solid rgba(127,233,255,.12)`, borderLeft: 0, borderRight: 0, borderBottom: 0, background: "transparent", outline: "none", cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.45 : 1, textAlign: "left" }}>
              <span style={{ width: 20, display: "flex", justifyContent: "center", color: SP.hi }}>{icon}</span>
              <span style={{ flex: 1, fontSize: 14, fontWeight: 800, color: SP.text }}>{label}</span>
              {sub && <span style={{ fontSize: 12, fontWeight: 800, color: on ? SP.amber : SP.dim }}>{sub}</span>}
            </button>
          );
          const ic = (d) => <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{d}</svg>;
          return (
            <Frame cut={12} data-pop="tools" fill={win ? "rgba(8,10,30,.96)" : undefined} style={{ position: "absolute", ...(stage ? { right: 72, top: 72 } : phase === "map" ? { left: 12, top: at } : { right: 12, top: at }), width: 260, maxHeight: win ? H - at - 8 : H - 100, animation: calm ? "none" : "explore-in .15s ease both" }} inner={{ overflowY: "auto" }}>
              {!flat && <p style={{ padding: "12px 14px 10px", fontSize: 12, fontWeight: 900, color: SP.amber }}>연습 도구</p>}
              {row("fill", "연료 채우기", "", false, ic(<><rect x="7" y="5" width="10" height="16" /><path d="M10 2.5h4M7 11h10" /></>), () => testTool("fill"))}
              {row("arrive", "바로 도착", view.travel ? "" : "항행 중일 때", false, ic(<path d="M13 2 4 14h7l-1 8 9-12h-7z" />), () => testTool("arrive"), !view.travel)}
              {row("warp", "원하는 곳으로 이동", warpOpen ? "‹" : "›", false, ic(<><circle cx="12" cy="12" r="3" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></>), () => setWarpOpen((o) => !o))}
              {warpOpen && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, padding: "4px 14px 12px" }}>
                  {view.nodes.map((n) => (
                    <button key={n.key} type="button" onClick={() => testTool("warp", n.key)} disabled={n.key === view.at && !view.travel} style={{ height: 30, padding: "0 8px", border: `1px solid ${n.key === view.at ? SP.hi : "rgba(127,233,255,.22)"}`, background: n.key === view.at ? SP.sel : "transparent", color: n.seen ? SP.text : SP.sub, fontSize: 12, fontWeight: 800, textAlign: "left", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", outline: "none", cursor: "pointer" }}>{NODE_NAME[n.key] || n.name}</button>
                  ))}
                </div>
              )}
              {row("bonus", "보너스 자리 보기", view.showBonus ? "켜짐" : "꺼짐", view.showBonus, ic(<path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z" />), () => testTool("bonus"))}
              {row("event", "사건 다시 받기", "", false, ic(<path d="M4 4h16v12H8l-4 4z" />), () => testTool("event"), !!view.travel)}
              {row("reset", "처음부터 다시", "", false, ic(<><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>), () => testTool("reset"))}
            </Frame>
          );
        })()}

        {/* ── 아래 칸 ── */}
        {/* 목적지 — 📌 11/7 운영자 "이거 UI 바꿔 · 첫 도착 이것도 없애고" + 기본 / 초고속 항행(연료 · 걸리는 시간) */}
        {stage && live && view && phase === "map" && tab === "map" && selNode && !view.travel && (() => {
          const canGo = selNode.open;
          const hb = hyperBlocked(selNode.key, view.planetRules);
          const planFor = (m) => routePlan({ from: view.at, to: selNode.key, cost: selNode.cost, mode: m, rules: view.travelRules, weather: view.weather || {}, R: view.planetRules, timePct: view.craftTimePct || 100 });
          const plans = canGo ? { base: planFor("base"), hyper: hb ? null : planFor("hyper") } : null;
          const curMode = hb ? "base" : mode;
          const cur = plans?.[curMode], short = cur ? view.fuel < cur.fuel : false;
          const knownSel = selNode.seen || selNode.open;
          // 이름 줄이 이미 「미확인 지역」이면 아래 줄은 되풀이하지 않는다(11/8 운영자 "미확인 지역 두 번 나오고")
          const status = selNode.key === view.at ? "현재 위치" : selNode.lock ? "미개방 지역" : "직항로 없음";
          const PW = Math.min(W - 34, 640);
          const modeCard = (k, title, hot) => {
            const p = plans[k], on = curMode === k, afford = !!p && view.fuel >= p.fuel;
            // 사건의 지평선 — 초고속 항행 없음(칸은 흐리게만)
            if (!p)
              return (
                <div key={k} aria-disabled style={{ flex: 1, minWidth: 0, height: 74, padding: "11px 14px", boxSizing: "border-box", background: "rgba(127,233,255,.07)", clipPath: cutPoly(8), opacity: 0.5 }}>
                  <span style={{ fontSize: 13, fontWeight: 900, color: SP.dim }}>{title}</span>
                </div>
              );
            return (
              <button key={k} type="button" aria-pressed={on} onClick={() => { if (!on) { sfx.pick(); setMode(k); } }} style={{ flex: 1, minWidth: 0, height: 74, padding: "11px 14px", boxSizing: "border-box", border: 0, clipPath: cutPoly(8), background: on ? (hot ? "rgba(255,195,90,.22)" : "rgba(127,233,255,.2)") : "rgba(127,233,255,.07)", textAlign: "left", outline: "none", cursor: "pointer" }}>
                <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span style={{ fontSize: 13, fontWeight: 900, color: on ? "#fff" : "#b9c6e6" }}>{title}</span>
                  {on && <i style={{ width: 8, height: 8, background: hot ? SP.amber : SP.hi, transform: "rotate(45deg)" }} />}
                </span>
                <span style={{ marginTop: 9, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <Cells n={p.fuel} of={p.fuel} col={afford ? (hot ? SP.amber : SP.hi) : SP.red} w={7} h={14} />
                  <span style={{ fontSize: 14, fontWeight: 900, color: "#fff", whiteSpace: "nowrap", ...NUM }}>{fmtDur(p.ms)}</span>
                </span>
              </button>
            );
          };
          return (
            <Frame cut={14} data-coach="depart" style={{ position: "absolute", left: Math.round((W - PW) / 2), width: PW, bottom: dockB, animation: calm ? "none" : "explore-in .18s ease both" }} inner={{ padding: "14px 18px 16px" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 10, minWidth: 0 }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: SP.sub, flexShrink: 0 }}>{canGo ? "목적지" : "선택 지역"}</span>
                <span style={{ fontSize: 21, fontWeight: 900, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{selNode.seen || selNode.open ? selNode.name : "미확인 지역"}</span>
                {selNode.event && <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 800, color: "#b9a6ff", flexShrink: 0 }}>주간 사건</span>}
              </div>
              {knownSel && traitOf(selNode.key, view.planetRules).name && (
                <p style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: 700, color: SP.sub }}>
                  <b style={{ color: SP.amber, fontWeight: 900 }}>{traitOf(selNode.key, view.planetRules).name}</b>
                  {traitOf(selNode.key, view.planetRules).text}
                </p>
              )}
              {canGo ? (
                <div style={{ marginTop: 12, display: "flex", gap: 12 }}>
                  {modeCard("base", "일반 항행", false)}
                  {modeCard("hyper", "초고속 항행", true)}
                  <button type="button" className="explore-main" onClick={depart} disabled={short} style={{ ...mainBtn(!short), width: 132, height: 74, flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2 }}>
                    <span style={{ fontSize: 17 }}>{short ? "연료 부족" : "출발"}</span>
                    {!short && <span style={{ fontSize: 11, fontWeight: 800, color: "#0b3a4a", ...NUM }}>도착 {clock(Date.now() + cur.ms)}</span>}
                  </button>
                </div>
              ) : (
                <div style={{ marginTop: 12, display: "flex", alignItems: "center", gap: 12 }}>
                  <span style={{ color: SP.sub, fontSize: 14, fontWeight: 800 }}>{status}</span>
                  {/* 11/15 사건의 지평선에 머물 때 — 문지기 도전 */}
                  {selNode.key === view.at && view.boss?.ready && (
                    <button type="button" className="explore-main" onClick={startBoss} disabled={bossBusy} style={{ ...mainBtn(!bossBusy), marginLeft: "auto", height: 42, padding: "0 18px", fontSize: 14 }}>문지기 도전</button>
                  )}
                  {/* 11/15 초승 정거장에 머물 때 — 기체 바꾸기 */}
                  {selNode.key === view.at && view.craftSwitch && (
                    <button type="button" onClick={openCraft} style={{ ...softBtn(), marginLeft: "auto", height: 42, padding: "0 18px", fontSize: 14 }}>기체 바꾸기</button>
                  )}
                  <button type="button" onClick={() => { sfx.pick(); setAtlasSel(selNode.key); setSel(null); setTab("atlas"); }} style={{ ...softBtn(), marginLeft: selNode.key === view.at && (view.craftSwitch || view.boss?.ready) ? 0 : "auto", height: 42, padding: "0 18px", fontSize: 14 }}>탐구에서 보기</button>
                </div>
              )}
            </Frame>
          );
        })()}
        {/* 📌 11/15 사건의 지평선 행성 화면 — 문지기 판(탐사 판 위). 다음 단계 · 「도전」(연료). 12/30 이긴 뒤엔 「N번째 격파」 + 「다시 도전」만, 효과 없는 코로나 조각 표시는 뺌(운영자 "코로나 조각이 뭐냐고 대체") */}
        {orbitOn && (() => {
          const seat = (up) => ({ position: "absolute", left: Math.round((W - 440) / 2), width: 440, bottom: dockB + up, ...hudFx });
          const bossPanel = () => {
          const B = view.boss, short = (B.fuel || 0) > view.fuel;
          return (
            <Frame cut={14} style={{ ...seat(92), animation: calm ? "none" : "explore-in .3s ease both" }} inner={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 14px 14px 20px" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: 13, fontWeight: 800, color: SP.amber }}>문지기{!B.won && <span style={{ marginLeft: 8, color: SP.sub, ...NUM }}>{B.cleared} / {B.stages}</span>}</p>
                <p style={{ marginTop: 4, fontSize: 19, lineHeight: "24px", fontWeight: 900, color: "#fff", whiteSpace: "nowrap", ...NUM }}>{B.won ? `${B.order}번째 격파` : `${Math.min(B.stages, B.cleared + 1)}단계부터`}</p>
              </div>
              <button type="button" className="explore-main" onClick={startBoss} disabled={bossBusy || short} style={{ ...mainBtn(!bossBusy && !short), ...(short ? {} : { background: SP.amber, color: "#2a1a00" }), width: 148, height: 54, flexShrink: 0, fontSize: 17, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2 }}>
                <span>{short ? "연료 부족" : B.won ? "다시 도전" : "도전"}</span>
                {(B.fuel || 0) > 0 && <span style={{ fontSize: 11, fontWeight: 800, opacity: 0.75, ...NUM }}>연료 {B.fuel}</span>}
              </button>
            </Frame>
          );
          };
          // 행성 화면 — 금일 탐사(행성마다 하루 1번). 탐사 보상 모습 + 「탐사 시작」, 했으면 「금일 탐사 완료」
          const scanPanel = () => (
          <Frame cut={14} data-coach="scan" style={{ ...seat(0), animation: calm ? "none" : "explore-in .3s ease both" }} inner={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 14px 14px 20px" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: 13, fontWeight: 800, color: SP.sub }}>금일 탐사{(view.scanMax || 1) > 1 && <span style={{ marginLeft: 8, color: SP.dim, ...NUM }}>{view.scanUsed || 0} / {view.scanMax}</span>}
                {/* 11/15 검은 태양 — 개기일식 시간이면 탐사마다 코로나 조각 */}
                {view.at === "eclipse" && view.eclipse && <span style={{ marginLeft: 10, color: SP.amber, ...NUM }}>{view.eclipse.on ? `개기일식 ${clock(view.eclipse.endsAt)}까지` : `개기일식 ${String(view.eclipse.start).padStart(2, "0")}:00`}</span>}</p>
              <p style={{ marginTop: 4, fontSize: 19, lineHeight: "24px", fontWeight: 900, color: view.canScan ? "#fff" : SP.sub, whiteSpace: "nowrap", ...NUM }}>
                {view.canScan ? <>{(view.rescan || []).join("  ")}<span style={{ marginLeft: 8, color: SP.amber, fontSize: 13 }}>보너스</span></> : "완료"}
              </p>
            </div>
            {/* 📌 2026-11-14 응답을 기다리는 동안(scanWait) 흐리게 + 눌림 막기 */}
            <button type="button" className="explore-main" onClick={scan} aria-busy={scanWait || undefined} disabled={scanWait || !view.canScan || (view.scanFuel || 0) > view.fuel} style={{ ...mainBtn(!!view.canScan && (view.scanFuel || 0) <= view.fuel), width: 148, height: 54, flexShrink: 0, fontSize: 17, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, opacity: scanWait ? 0.5 : 1, transition: calm ? "none" : "opacity .12s ease", ...(scanWait ? { cursor: "default" } : null) }}>
              <span>{!view.canScan ? "탐사 완료" : (view.scanFuel || 0) > view.fuel ? "연료 부족" : "탐사 시작"}</span>
              {view.canScan && (view.scanFuel || 0) > 0 && (view.scanFuel || 0) <= view.fuel && <span style={{ fontSize: 11, fontWeight: 800, color: "#0b3a4a", ...NUM }}>연료 {view.scanFuel}</span>}
            </button>
          </Frame>
          );
          return <>{view.boss?.ready && bossPanel()}{scanPanel()}</>;
        })()}
        {/* 행성 화면 왼쪽 정보 판 — 기본 접힘(작은 단추), 펼치면 특성 · 오늘 날씨(관측소는 내일 날씨도) · 기록 조각 · 숙련 5단계 보상 */}
        {orbitOn && (() => {
          const k = view.at, tr = traitOf(k, view.planetRules), wx = view.weather?.[k], got = (view.frags || []).includes(k);
          const top = Math.round(H * 0.2) + 120, btn = 46, infoW = 310;
          if (!infoOpen)
            return (
              <Frame as="button" type="button" data-coach="info" cut={10} onClick={toggleInfo} aria-label="행성 정보 펼치기" style={{ position: "absolute", left: 20, top, width: btn, height: btn, cursor: "pointer", ...hudFx }} inner={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                <PanelIcon open />
              </Frame>
            );
          const row = (lab, labC, title, desc, right, first) => (
            <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "13px 18px", borderTop: first ? 0 : "1px solid rgba(127,233,255,.09)" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: 13, lineHeight: "16px", fontWeight: 900, color: labC }}>{lab}</p>
                {title && <p style={{ marginTop: 5, fontSize: 16, fontWeight: 900, color: "#fff", wordBreak: "keep-all" }}>{title}</p>}
                {desc && <div style={{ marginTop: title ? 3 : 8, fontSize: 13, fontWeight: 700, color: SP.sub, wordBreak: "keep-all" }}>{desc}</div>}
              </div>
              {right}
            </div>
          );
          const tmr = view.weatherTomorrow ? Object.entries(view.weatherTomorrow) : null;
          // 접는 중(infoFold) — 판은 explore-fold 로 310 × 높이 → 46 × 46, 글은 explore-fold-c 로 먼저 사라지고 끝에 펼치기 아이콘이 들어온다
          const fold = infoFold > 0;
          return (
            <Frame ref={infoRef} data-coach="info" cut={14} style={{ position: "absolute", left: 20, top, width: infoW, ...(fold ? { "--fh": `${infoFold}px`, "--fw": `${infoW}px`, "--fb": `${btn}px`, height: infoFold, overflow: "hidden", pointerEvents: "none", animation: `explore-fold ${INFO_FOLD_MS}ms cubic-bezier(.55,0,.25,1) both` } : { animation: calm ? "none" : "explore-in .18s ease both" }) }} inner={{ position: "relative", padding: "4px 0", ...(fold ? { animation: `explore-fold-k ${INFO_FOLD_MS}ms cubic-bezier(.55,0,.25,1) both` } : null) }}>
              {fold && <span aria-hidden style={{ position: "absolute", left: 11, top: 11, animation: `explore-fold-i ${INFO_FOLD_MS}ms linear both` }}><PanelIcon open /></span>}
              <div style={{ width: infoW - 2, animation: fold ? "explore-fold-c 90ms ease both" : undefined }}>
              {(() => {
                // 탐사 레벨 — Lv · 막대 · 탐사 XP · 다음 레벨까지 · Lv.5 보상
                const needs = masteryNeedsOf(k, view.planetRules), pct = masteryPctOf(k, view.planetRules), cnt = view.scanN?.[k] || 0, lv = masteryOf(cnt, needs), top5 = lv >= needs.length;
                const reward = (view.masteryReward || []).join("  "), got5 = (view.masteryDone || []).includes(k);
                return row("탐사 레벨", SP.hi, (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 12 }}>Lv.{lv}<SegBar n={lv} w={22} h={5} /></span>
                ), (
                  <>
                    <p>탐사 XP +{lv * pct}%</p>
                    <p style={{ marginTop: 2 }}>{top5 ? "최고 레벨" : <>다음 레벨까지 <b style={{ color: "#fff" }}>탐사 {needs[lv] - cnt}번</b></>}</p>
                    {reward && <p style={{ marginTop: 2 }}>Lv.{needs.length} 보상 <b style={{ color: SP.amber }}>{reward}</b>{got5 && <span style={{ marginLeft: 8, color: SP.amber }}>받음</span>}</p>}
                  </>
                ), <button type="button" onClick={toggleInfo} aria-label="행성 정보 접기" style={{ alignSelf: "flex-start", margin: "-4px -6px 0 0", padding: 0, background: "none", border: 0, outline: "none", cursor: "pointer" }}><PanelIcon size={20} /></button>, true);
              })()}
              {tr && row("행성 특성", SP.amber, tr.name, tr.text)}
              {wx && row("오늘 날씨", WX_COL[wx], weatherInfo(wx, view.planetRules)?.name, weatherInfo(wx, view.planetRules)?.text, <WxIcon k={wx} size={26} />)}
              {tmr && row("내일 날씨", SP.sub, null, (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {tmr.map(([nk, w]) => (
                    <span key={nk} style={{ display: "flex", alignItems: "center", gap: 8, color: SP.text }}>
                      <WxIcon k={w} size={14} />
                      <b style={{ fontWeight: 900 }}>{byKey[nk]?.seen || byKey[nk]?.open ? NODE_NAME[nk] : "미확인 지역"}</b>
                      <span style={{ color: WX_COL[w] }}>{weatherInfo(w, view.planetRules)?.name}</span>
                    </span>
                  ))}
                </div>
              ))}
              {(() => {
                // 정박 중 — 지금 이 행성에 있는 사람(1분마다 다시 셈), 얼굴 최대 5
                const faces = (view.harbor?.faces || []).slice(0, 5), n = Math.max(1, view.harbor?.counts?.[k] || 0, faces.length);
                return row("정박 중", SP.sub, `${n}명`, null, faces.length ? (
                  <span style={{ display: "flex" }}>
                    {faces.map((p, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={i} src={p.avatar} alt={p.name} title={p.name} width={28} height={28} referrerPolicy="no-referrer" style={{ width: 28, height: 28, borderRadius: "50%", marginLeft: i ? -8 : 0, border: "2px solid #0d1230", background: "#0d1230", objectFit: "cover", boxSizing: "border-box" }} />
                    ))}
                  </span>
                ) : null);
              })()}
              {row("선발대 기록 조각", SP.hi, got ? "보유" : "미보유", null, got ? <TapeSeg i={2} on w={30} h={20} /> : null)}
              </div>
            </Frame>
          );
        })()}
        {/* 항행 중 — 출발지 → 목적지 · 진행 막대 · 남은 시간 · 도착 예정 시각(서버 시계) */}
        {stage && live && view?.travel && phase === "map" && tab === "map" && (() => {
          const tr = view.travel, t = nowS(), p = clamp((t - tr.startAt) / Math.max(1, tr.endAt - tr.startAt), 0, 1), left = tr.endAt - t;
          const hot = tr.mode === "hyper", PW = Math.min(W - 34, 560);
          const hp = hyperPlan({ travel: tr, rules: view.travelRules, R: view.planetRules, now: t }), poor = !!hp && view.fuel < hp.fuel;
          return (
            <Frame cut={14} style={{ position: "absolute", left: Math.round((W - PW) / 2), width: PW, bottom: dockB }} inner={{ padding: "14px 18px 16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, whiteSpace: "nowrap", minWidth: 0 }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: SP.sub, flexShrink: 0 }}>{left > 0 ? "항행 중" : "도착 중"}</span>
                <span style={{ fontSize: 19, fontWeight: 900, color: "#fff", overflow: "hidden", textOverflow: "ellipsis" }}>{tr.fromName}</span>
                <svg aria-hidden viewBox="0 0 24 24" width="16" height="16" fill="none" stroke={SP.sub} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                <span style={{ fontSize: 19, fontWeight: 900, color: "#fff", overflow: "hidden", textOverflow: "ellipsis" }}>{tr.toName}</span>
                <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 800, color: hot ? SP.amber : SP.sub, flexShrink: 0 }}>{hot ? "초고속 항행" : tr.mode === "warp" ? "연습 이동" : "일반 항행"}</span>
              </div>
              {/* 📌 2026-11-14 1초마다 새 값 — 막대 · 마름모가 그 1초 동안 고르게 따라간다(계단 대신). 움직임 줄이기면 그대로 계단 */}
              <div style={{ position: "relative", marginTop: 16, height: 4, background: SP.soft }}>
                <i style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${p * 100}%`, background: hot ? SP.amber : SP.hi, transition: calm ? "none" : "width 1s linear" }} />
                <i style={{ position: "absolute", left: `calc(${p * 100}% - 5px)`, top: -3, width: 10, height: 10, background: "#fff", transform: "rotate(45deg)", transition: calm ? "none" : "left 1s linear" }} />
              </div>
              <div style={{ marginTop: 14, display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
                <span style={{ fontSize: 13, fontWeight: 800, color: SP.sub }}>도착까지 <b style={{ fontSize: 20, color: "#fff", ...NUM }}>{fmtDur(left)}</b></span>
                <span style={{ fontSize: 13, fontWeight: 800, color: SP.sub, ...NUM }}>도착 예정 {clock(tr.endAt - clockOff.current)}</span>
              </div>
              {/* 📌 12/30 항행 중 초고속 전환 — 드는 연료 칸 · 줄어든 남은 시간. 일반 항행이고 줄일 시간이 남았을 때만 */}
              {hp && (
                <button type="button" onClick={goHyper} disabled={poor || hyperWait} aria-label={`초고속 전환, 연료 ${hp.fuel}칸, 도착까지 ${fmtDur(hp.left)}`} style={{ marginTop: 14, width: "100%", height: 48, padding: "0 14px", boxSizing: "border-box", display: "flex", alignItems: "center", gap: 12, border: 0, clipPath: cutPoly(8), background: poor ? "rgba(127,233,255,.07)" : "rgba(255,195,90,.2)", color: "#fff", outline: "none", cursor: poor || hyperWait ? "default" : "pointer", opacity: hyperWait ? 0.6 : 1, whiteSpace: "nowrap" }}>
                  <span style={{ fontSize: 14, fontWeight: 900, color: poor ? SP.sub : "#fff" }}>초고속 전환</span>
                  <Cells n={hp.fuel} of={hp.fuel} col={poor ? SP.red : SP.amber} w={7} h={14} />
                  <span style={{ marginLeft: "auto", fontSize: 14, fontWeight: 900, color: poor ? SP.red : SP.amber, ...NUM }}>{poor ? "연료 부족" : `도착까지 ${fmtDur(hp.left)}`}</span>
                </button>
              )}
            </Frame>
          );
        })()}

        {/* 알림 한 줄 — 잘못은 붉은 선, 잘 된 일은 시안 선 */}
        {/* 📌 2026-11-14 들어올 땐 위에서 4px 내려오며 · 걷힐 땐 위로 흐려지며(translate 만 — 가운데 맞춤 transform 과 따로) */}
        {live && noteP.shown && noteText && (
          <Frame key={noteText} cut={8} role="status" line={noteRed ? SP.red : SP.hi} fill={win ? "rgba(8,10,30,.96)" : undefined} style={{ position: "absolute", left: win && (phase === "map" || phase === "fly") ? L.SW / 2 : "50%", top: stage ? 88 : 60, transform: "translateX(-50%)", width: win ? "max-content" : undefined, maxWidth: win ? L.SW - 24 : W - 40, animation: calm ? "none" : noteP.leaving ? "explore-note-out .16s ease-in forwards" : "explore-note-in .18s ease-out both" }} inner={{ padding: "8px 14px", color: "#fff", fontSize: 13, fontWeight: 800, ...(win ? { textAlign: "center", wordBreak: "keep-all" } : { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }) }}>{noteText}</Frame>
        )}

        {/* 도움말 칸 — 연료 얻는 법(stage 는 연료 칸 위로) */}
        {live && help === "fuel" && view && (
          <Frame cut={10} data-pop="fuel" fill={win ? "rgba(8,10,30,.96)" : undefined} style={{ position: "absolute", left: stage ? 20 : 12, ...(stage ? { bottom: 92 } : { top: 54 }), width: Math.min(280, W - 24) }} inner={{ padding: "12px 16px", color: SP.text, fontSize: 14, fontWeight: 800, lineHeight: 1.9 }}>
            {/* 연료 탱크 — 지금 칸 / 최대, 빙옥 업그레이드(첫 누름 = 확인 · 3초 안에 한 번 더) */}
            {view.tankUp && view.tankUp.max > view.tankUp.base && (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 8, paddingBottom: 10, borderBottom: `1px solid ${SP.soft}` }}>
                <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.35 }}>
                  <span>연료 탱크</span>
                  <span style={{ color: SP.sub, fontSize: 13, ...NUM }}>{view.tank} / {view.tankUp.max}칸</span>
                </span>
                {view.tank >= view.tankUp.max ? (
                  <span style={{ color: SP.amber, fontSize: 13, fontWeight: 900 }}>최대</span>
                ) : view.tankUp.price > 0 ? (
                  <button type="button" onClick={buyTank} disabled={tankBusy} aria-label={`연료 탱크 ${view.tankUp.step}칸 업그레이드, 빙옥 ${view.tankUp.price}`} style={{ ...mainBtn(!tankBusy, 8), ...(tankAsk ? { background: SP.amber } : null), height: 40, padding: "0 12px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", lineHeight: 1.15, flexShrink: 0 }}>
                    <span style={{ fontSize: 13 }}>{tankAsk ? "업그레이드" : `+${view.tankUp.step}칸`}</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 13, fontWeight: 900, ...NUM }}><Pixel art={CURRENCY_PIXEL.point} size={16} />{view.tankUp.price}</span>
                  </button>
                ) : null}
              </div>
            )}
            {view.fuelRules.attend > 0 && <p style={{ display: "flex", justifyContent: "space-between" }}><span>출석</span><span style={{ color: SP.hi }}>+{view.fuelRules.attend}</span></p>}
            {view.fuelRules.voice > 0 && <p style={{ display: "flex", justifyContent: "space-between" }}><span>음성 {view.fuelRules.voiceMin}분마다</span><span style={{ color: SP.hi }}>+{view.fuelRules.voice}</span></p>}
            {view.fuelRules.quest > 0 && <p style={{ display: "flex", justifyContent: "space-between" }}><span>퀘스트 보상 받을 때마다</span><span style={{ color: SP.hi }}>+{view.fuelRules.quest}</span></p>}
            {view.fuelRules.regenMin > 0 && <p style={{ display: "flex", justifyContent: "space-between" }}><span>시간 충전 {fmtRegen(view.fuelRules.regenMin)}</span><span style={{ color: SP.hi }}>+1</span></p>}
            {/* 서버 부스터 — 부스터가 아니면 흐리게(부스팅 권하기) */}
            {view.fuelRules.booster > 0 && <p style={{ display: "flex", justifyContent: "space-between", opacity: view.booster ? 1 : 0.45 }}><span>서버 부스터 매일</span><span style={{ color: view.booster ? SP.amber : SP.sub }}>+{view.fuelRules.booster}</span></p>}
            <p style={{ display: "flex", justifyContent: "space-between", marginTop: 6, color: SP.sub, fontSize: 13 }}><span>금일 충전</span><span style={{ color: "#fff", ...NUM }}>{view.today}칸</span></p>
            {regenLeft != null && view.fuel < view.tank && <p style={{ display: "flex", justifyContent: "space-between", color: SP.sub, fontSize: 13 }}><span>다음 충전</span><span style={{ color: "#fff", ...NUM }}>{fmtDur(regenLeft)}</span></p>}
          </Frame>
        )}

        {/* ── 기체 고르기(11/15 시안 「기체 고르기」 "ㅇㅋ ㄱ") — 프롤로그와 같은 자리 · 같은 결: 왼쪽 위 머리 + 기체 두 칸(그림 · 이름 · 효과 한 줄) + 출항(바꾸기).
               처음(프롤로그 뒤)은 닫기 없음 · 행성 화면 · 지도에서 연 바꾸기는 오른쪽 위 「닫기」 ── */}
        {/* ── 보스 「문지기」 전투 · 엔딩(11/15) ── */}
        {live && view && bossRun && (
          <div style={{ position: "absolute", inset: 0, zIndex: 40, "--ex-line": SP.line, "--ex-fill": SP.fill }}>
            <BossFight run={bossRun} craft={view.craft} phone={box.phone} onEnd={endBoss} onClose={closeBoss} />
          </div>
        )}
        {live && ending && (() => {
          const E = EXPLORE_ENDINGS[ending.kind] || EXPLORE_ENDINGS.door;
          const LX = win ? padX : Math.round(W * 0.08), TY = win ? padY : Math.round(H * 0.22), TW = win ? padW : Math.round(W * 0.42);
          return (
            <div style={{ position: "absolute", inset: 0, zIndex: 41, background: "rgba(4,6,18,.86)", animation: calm ? "none" : "explore-fade .6s ease both" }}>
              <FitY max={win ? H - TY - 16 : Infinity} style={{ position: "absolute", left: LX, top: TY, width: TW }}>
                <p style={{ fontSize: 12, fontWeight: 900, color: SP.amber, letterSpacing: ".12em" }}>{ending.kind === "true" ? "진 엔딩" : "엔딩"}</p>
                <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 18 }}>
                  <span style={{ fontSize: phone ? 24 : 30, fontWeight: 900, color: "#fff", whiteSpace: "nowrap" }}>{E.title}</span>
                  <i style={{ flex: 1, height: 1.5, background: "rgba(0,240,255,.55)" }} />
                </div>
                {!ending.replay && ending.order > 0 && <p style={{ marginTop: phone ? 20 : 26, fontSize: phone ? 15 : 17, fontWeight: 800, color: "#fff", ...NUM }}>{ending.order}번째로 문지기를 넘었다</p>}
                {ending.rewards.length > 0 && <p style={{ marginTop: phone ? 12 : 16, display: "flex", flexWrap: "wrap", gap: "8px 22px", fontSize: phone ? 16 : 19, fontWeight: 900, color: SP.amber, ...NUM }}>{ending.rewards.map((r, i) => <span key={i} style={{ whiteSpace: "nowrap" }}>{r}</span>)}</p>}
                <button type="button" className="explore-main" onClick={() => { sfx.choose(); setEnding(null); }} style={{ ...mainBtn(true), marginTop: phone ? 26 : 36, height: 52, width: 180, fontSize: 17 }}>닫기</button>
              </FitY>
            </div>
          );
        })()}
        {live && view && craftPick && (() => {
          const LX = win ? padX : Math.round(W * 0.08), TY = win ? padY : Math.round(H * 0.24), TW = win ? padW : Math.round(W * 0.37);
          const sc = phone ? 2 : 3, cell = 48 * sc, cw = Math.floor((TW - (phone ? 12 : 16)) / 2), ch = phone ? 196 : 262;
          const card = (k) => {
            const on = craftPick.sel === k;
            return (
              <button key={k} type="button" role="radio" aria-checked={on} onClick={() => { if (!on) sfx.pick(); setCraftPick((c) => (c ? { ...c, sel: k } : c)); }} style={{ ...frameOut(14, on ? SP.hi : SP.line), padding: on ? 2 : 1, width: cw, height: ch, cursor: "pointer", outline: "none" }}>
                <span style={{ ...frameIn(13, on ? "#0c2233" : "rgba(8,10,30,.9)"), position: "relative", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: phone ? 6 : 10 }}>
                  {on && (
                    <span aria-hidden style={{ position: "absolute", right: 12, top: 12, width: 22, height: 22, clipPath: cutPoly(5), background: SP.hi, display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke={SP.ink} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                    </span>
                  )}
                  <span aria-hidden style={{ width: cell, height: cell, margin: phone ? "-14px 0 -18px" : "-24px 0 -30px", backgroundImage: `url(${shipBigSrc(k)})`, backgroundSize: `${cell * 16}px ${cell * 4}px`, backgroundPosition: `0 -${cell}px`, imageRendering: "pixelated", opacity: on ? 1 : 0.55 }} />
                  <span style={{ fontSize: phone ? 15 : 18, fontWeight: 900, color: on ? "#fff" : SP.sub }}>{CRAFT_NAME[k]}</span>
                  <span style={{ fontSize: phone ? 12 : 14, fontWeight: 800, color: on ? SP.hi : SP.dim }}>{craftFx(k, view.craftRules)}</span>
                </span>
              </button>
            );
          };
          return (
            <div style={{ position: "absolute", inset: 0, background: "rgba(4,6,18,.5)", animation: calm ? "none" : "explore-fade .3s ease both" }}>
              <FitY max={win ? H - TY - 16 : Infinity} style={{ position: "absolute", left: LX, top: TY, width: TW }}>
                <p style={{ fontSize: 12, fontWeight: 900, color: SP.amber, letterSpacing: ".12em" }}>출항 준비</p>
                <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 18 }}>
                  <span style={{ fontSize: phone ? 24 : 30, fontWeight: 900, color: "#fff", whiteSpace: "nowrap" }}>기체 고르기</span>
                  <i style={{ flex: 1, height: 1.5, background: "rgba(0,240,255,.55)" }} />
                </div>
                <div role="radiogroup" aria-label="기체" style={{ marginTop: phone ? 22 : 30, display: "flex", gap: phone ? 12 : 16 }}>{CRAFT_KEYS.map(card)}</div>
                {/* 바꾸기(행성 화면 · 지도에서 연 것)는 옆에 「닫기」 — 오른쪽 위는 음악 단추 자리라 겹쳤다 */}
                <div style={{ marginTop: phone ? 26 : 36, display: "flex", alignItems: "center", gap: 20 }}>
                  <button type="button" className="explore-main" onClick={confirmCraft} disabled={craftBusy} style={{ ...mainBtn(!craftBusy), height: 52, width: 180, fontSize: 17, opacity: craftBusy ? 0.5 : 1 }}>{craftPick.first ? "출항" : "바꾸기"}</button>
                  {!craftPick.first && (
                    <button type="button" onClick={() => { sfx.choose(); setCraftPick(null); }} style={{ height: 52, padding: "0 6px", background: "none", border: 0, color: SP.sub, fontSize: 15, fontWeight: 800, outline: "none", cursor: "pointer" }}>닫기</button>
                  )}
                </div>
              </FitY>
            </div>
          );
        })()}

        {/* ── 첫 안내(11/15 코치마크 시안 "이대로 넣어") — 바깥은 어둡게, 가리킨 칸만 깎은 구멍 + 1px 선(빛 번짐 없음) · 판은 우주 UI 깎은 판 ── */}
        {live && view && guide && phase === "map" && gSteps[guide.i] && (() => {
          const st = gSteps[guide.i], last = guide.i === gSteps.length - 1;
          const r = gHole?.i === guide.i ? gHole.r : null, hp = r ? { x: r.x - st.pad, y: r.y - st.pad, w: r.w + st.pad * 2, h: r.h + st.pad * 2 } : null;
          const pos = gPos?.i === guide.i ? gPos : null;
          const stop = (e) => e.stopPropagation();
          return (
            <div role="dialog" aria-modal="true" aria-label="항해 안내" onPointerDown={stop} onPointerMove={stop} onPointerUp={stop} onClick={stop} onWheel={stop} style={{ position: "absolute", inset: 0, zIndex: 60, cursor: "default" }}>
              <svg aria-hidden width={W} height={H} style={{ position: "absolute", left: 0, top: 0, display: "block" }}>
                <path fillRule="evenodd" fill="rgba(3,4,14,.74)" d={`M0 0H${W}V${H}H0Z${hp ? ` ${guidePoly(hp)}` : ""}`} />
                {hp && <path d={guidePoly(hp)} fill="none" stroke={SP.hi} strokeWidth="1.5" />}
                {pos?.line && <line x1={pos.line.ax} y1={pos.line.ay} x2={pos.line.bx} y2={pos.line.by} stroke={SP.hi} strokeWidth="1.5" />}
              </svg>
              <Frame ref={guideCard} key={guide.i} cut={12} line={SP.hi} fill="rgba(8,10,30,.96)" style={{ position: "absolute", left: pos?.x ?? 0, top: pos?.y ?? 0, width: win ? (side ? Math.min(300, L.SW - 40) : Math.min(420, W - 34)) : 300, visibility: pos ? "visible" : "hidden", animation: calm || !pos ? "none" : "explore-in .2s ease both" }} inner={{ padding: "16px 18px 14px" }}>
                <p style={{ fontSize: 16, fontWeight: 900, color: "#fff", wordBreak: "keep-all" }}>{st.t}</p>
                <p style={{ marginTop: 6, fontSize: 13, fontWeight: 700, lineHeight: 1.55, color: SP.sub, wordBreak: "keep-all" }}>{st.b}</p>
                <div style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 10 }}>
                  <span aria-label={`${guide.i + 1} / ${gSteps.length}`} style={{ display: "flex", gap: 3 }}>
                    {gSteps.map((_, j) => <i key={j} style={{ display: "block", width: 14, height: 4, background: j <= guide.i ? SP.hi : SP.soft }} />)}
                  </span>
                  {!last && <button type="button" onClick={() => endGuide(false)} style={{ marginLeft: "auto", height: 34, padding: "0 2px", background: "none", border: 0, outline: "none", cursor: "pointer", color: SP.dim, fontSize: 12, fontWeight: 800 }}>건너뛰기</button>}
                  <button type="button" className="explore-main" onClick={last ? () => endGuide(true) : nextGuide} style={{ ...mainBtn(true, 8), marginLeft: last ? "auto" : 0, height: 34, padding: "0 16px", fontSize: 13 }}>{last ? "출항" : "다음"}</button>
                </div>
              </Frame>
            </div>
          );
        })()}
        {live && !view && !failed && <p style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#c9c2e6", fontSize: 14, fontWeight: 800 }}>항로 확인 중</p>}
        {live && failed && (
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14 }}>
            <p style={{ color: "#fff", fontSize: 15, fontWeight: 800 }}>{failed}</p>
            <Frame as="button" type="button" cut={10} onClick={load} style={{ height: 40, cursor: "pointer" }} inner={{ display: "flex", alignItems: "center", padding: "0 18px", color: SP.text, fontSize: 14, fontWeight: 900 }}>다시 시도</Frame>
          </div>
        )}
      </div>
    </div>
  );
  // stage 는 페이지 맨 바깥(body)에 — LEVEL 안쪽 겹(sticky · isolate 등)에 갇히지 않고 화면 전체를 덮는다
  return stage ? createPortal(tree, document.body) : tree;
}
