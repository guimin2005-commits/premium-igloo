"use client";

// 📌 카드 배경 겹 · 배경이 정한 레벨 막대 — 레벨 카드 · 인벤토리 장착 판이 같이 쓴다(SkinFrame 과 따로 — 테두리 그림 코드를 같이 싣지 않게)
import { useEffect, useMemo, useRef, useState } from "react";
import { sceneMetaOf } from "@/lib/cardScenes";
import { barStyleOf } from "@/lib/itemEffects";
import { ecBarArt, liveBarFrame, LIVE_BARS } from "@/lib/cardSkins/ec";
import { paintRuns, runFrames, useMotionOk } from "./LiveSkin";

// 📌 카드 배경(2026-10-15) — 카드 바탕 장면을 통째로 바꾼다. 부르는 쪽(레벨 카드 · 인벤토리 장착 판)이 카드 맨 아래 겹에 깐다.
//    그림은 도트(가로 폭에 맞춰 위에서부터 · 확대는 칸 그대로). glow — 등급 빛(부르는 쪽 색)을 장면 위에 옅게 다시 얹는다
//    카드가 그림보다 길면(폭 × h / w 넘게) 그림 아래는 meta.foot(그림 맨 아래 줄 색 — 눈밭)으로 카드 끝까지 잇는다(옆은 자르지 않는다 — 글 자리 기준이 위)
//    📌 움직이는 배경(meta.anim — 2026-10-25 「바람의 클로버 언덕」): 같은 자리에 겹 셋 — base(바탕) → 구름 띠(두 장을 이어 CSS 로 칸 하나씩 오른쪽으로 끝없이 · cloudSec 초에 한 바퀴) → live(움직이는 webp).
//       움직임 줄이기면 globals.css 가 움직이는 겹(.scene-live)을 숨기고 멈춘 그림(.scene-still — meta.src)을 보인다
const pix = (src) => ({ backgroundImage: `url(${src})`, backgroundSize: "100% 100%", backgroundRepeat: "no-repeat", imageRendering: "pixelated" });
//    📌 폰 벌(meta.m — 2026-11-07 시즌 3 일식): 폰 카드는 글자 자리 · 스탯 아래 여백이 달라 PC 그림을 줄이면 구름이 글자에 닿는다 → md 아래에서는 meta.m 의 src · w · h · anim 으로 그린다
function SceneArt({ m, className = "" }) {
  const a = m.anim;
  return (
    <div aria-hidden className={`absolute inset-0 pointer-events-none overflow-hidden ${className}`} style={{ backgroundColor: m.foot || m.bg }}>
      {a ? (
        <div className="relative overflow-hidden" style={{ width: "100%", aspectRatio: `${m.w} / ${m.h}`, backgroundColor: m.bg }}>
          <div className="scene-still absolute inset-0" style={pix(m.src)}></div>
          <div className="scene-live absolute inset-0" style={pix(a.base)}>
            {a.clouds && <div className="scene-cloud absolute left-0 top-0 h-full" style={{ width: "200%", animationDuration: `${a.cloudSec}s`, backgroundImage: `url(${a.clouds})`, backgroundSize: "50% 100%", backgroundRepeat: "repeat-x", imageRendering: "pixelated" }}></div>}
            <div className="absolute inset-0" style={pix(a.live)}></div>
          </div>
        </div>
      ) : (
        <div style={{ width: "100%", aspectRatio: `${m.w} / ${m.h}`, backgroundColor: m.bg, ...pix(m.src) }}></div>
      )}
    </div>
  );
}
export function SceneBack({ scene, glow = "" }) {
  const m = sceneMetaOf(scene);
  if (!m) return null;
  return (
    <>
      {m.m ? (
        <>
          <SceneArt m={{ ...m, ...m.m }} className="md:hidden" />
          <SceneArt m={m} className="hidden md:block" />
        </>
      ) : (
        <SceneArt m={m} />
      )}
      {glow && <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: glow, opacity: m.glow }}></div>}
    </>
  );
}
// 카드 배경의 짝 레벨바 모양("" 이면 기본 막대) — 2026-10-31 부터 막대는 따로 끼운다(아래 LevelBar · lib/itemEffects shownBarOf). 배경 그림은 막대를 바꾸지 않는다
export const sceneBarOf = (scene) => sceneMetaOf(scene)?.bar || "";
// 📌 레벨 막대(2026-10-31 — 카드 배경에서 떼어 따로 끼운다) — 막대 키(bar_*) 또는 모양(ghostTrail · cloverVine) → 그리는 모양("" = 기본 막대 — 부르는 쪽이 그린다)
export const barStyleOfKey = (bar) => barStyleOf(bar) || (bar === "ghostTrail" || bar === "cloverVine" ? bar : "");
// 📌 「유령 꼬리」 막대(sc_ghost) — 짙은 테 상자 안에 유령 꼬리 빛이 차오르고 왼쪽 끝엔 랜턴, 빛 끝은 흰 두 칸. 칸 2px 도트
//    (시안 .claude/mockups/ghost-event/cos/card.mjs BARS.mix(f, false) — 운영자 "2번 효과에 3번 틀" · "앞에 유령 모양 없애" · 구분선 없음)
//    빛 맨 위 줄에 #72c3e6 반짝 칸(빛 처음부터 2 · 18px, 22px 마다 — 빛 끝 8px 앞까지). 랜턴은 상자 왼쪽 18px 바깥 —
//    부르는 쪽이 상자를 글 줄 + 12px 에 둔다(시안 자리: 상자 x 40 · 랜턴 x 22 — 랜턴이 글 줄 28 보다 6px 바깥)
const LANT = ["..GG...", ".G..G..", "..gg...", ".dgggd.", "dLffFLd", "dLfWfLd", "dLFWFLd", "dLFfFLd", "dLLFLLd", ".dgggd.", "..ddd.."];
const LANT_PAL = { G: "#e2b04a", g: "#ffe08a", d: "#5a3a12", L: "#1a3a52", f: "#45b4ff", F: "#9ff8ff", W: "#ffffff" };
// snap — 전환 없이 바로 그 값으로(레벨업: 끝까지 찬 막대를 0 으로 되돌릴 때 — app/level/page.js useLevelFill). 세 막대 같다
export function GhostTrailBar({ pct = 0, className = "", snap = false }) {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  return (
    <div className={`relative ${className}`} style={{ height: 12 }}>
      <svg aria-hidden width="14" height="22" viewBox="0 0 14 22" shapeRendering="crispEdges" className="absolute" style={{ left: -18, top: -5 }}>
        {LANT.flatMap((r, j) => [...r].map((ch, i) => (LANT_PAL[ch] ? <rect key={`${i}-${j}`} x={i * 2} y={j * 2} width="2" height="2" fill={LANT_PAL[ch]} /> : null)))}
      </svg>
      <div className="absolute inset-0" style={{ background: "#0a0716" }}>
        <div className="absolute overflow-hidden" style={{ left: 2, right: 2, top: 2, bottom: 2, background: "#221a52" }}>
          <div className="absolute left-0 top-0 bottom-0" style={{ width: `${p}%`, minWidth: p > 0 ? 6 : 0, transition: snap ? "none" : "width 0.8s cubic-bezier(0.16,1,0.3,1)", background: "linear-gradient(180deg, #3f86c4 0 25%, #b4ecf9 25% 50%, #eafcff 50% 75%, #3f86c4 75% 100%)" }}>
            <div className="absolute left-0 top-0" style={{ right: 8, height: 2, backgroundImage: "repeating-linear-gradient(90deg, transparent 0 2px, #72c3e6 2px 4px, transparent 4px 18px, #72c3e6 18px 20px, transparent 20px 22px)" }}></div>
            <div className="absolute right-0 top-0 bottom-0" style={{ width: 2, background: "#ffffff" }}></div>
          </div>
        </div>
      </div>
    </div>
  );
}

// 📌 「덩굴 줄기」 막대(sc_clover — 바람의 클로버 언덕) — 짙은 홈(테 · 빈 관 두 톤) 안에서 세 톤 줄기(밝은 위 · 몸 · 짙은 밑)가 자라고,
//    18px 마다 위아래 번갈아 잎이 테를 뚫고 돋고, 줄기 끝엔 흰 꽃 한 칸이 박힌 세잎 봉오리. 칸 2px 도트 · 높이 12px(봇 lib/botCards.js cloverBar 와 같은 그림 — 칸 4px)
//    잎은 줄기 끝 12px 앞까지(봉오리 자리 비움). 부르는 쪽이 글 줄 폭 그대로 둔다(유령 꼬리처럼 밖으로 나가는 것 없음)
const VINE = { frame: "#0a1517", track: "#1f3537", track2: "#182a2c", s1: "#a6e57c", s2: "#5aa83e", s3: "#24502a", lL: "#c8f2a0", lM: "#6cc24a", lD: "#3f8a35" };
// 잎 무늬 한 마디(18칸 = 36px) — 0열 = 위 잎 왼쪽 잎자루 칸. 위 잎(0~3열 · 0 · 1줄) · 아래 잎(9~12열 · 4 · 5줄)
const VINE_LEAVES = [[1, 0, 2, VINE.lL], [3, 0, 1, VINE.lM], [0, 1, 1, VINE.s2], [1, 1, 2, VINE.lM], [9, 4, 1, VINE.s2], [10, 4, 2, VINE.lM], [10, 5, 1, VINE.lM], [11, 5, 2, VINE.lD]];
const VINE_LEAF_URI = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="36" height="12" shape-rendering="crispEdges">${VINE_LEAVES.map(([x, y, w, c]) => `<rect x="${x * 2}" y="${y * 2}" width="${w * 2}" height="2" fill="${c}"/>`).join("")}</svg>`)}")`;
const VINE_BUD = [".oLLo.", "oLMMDo", "oLDWMo", "LMDDMD", "oMDoDo", ".oo.o."];
const VINE_BUD_PAL = { o: VINE.frame, L: "#c8f2a0", M: "#8fd46a", D: "#4c9a3a", W: "#ffffff" };
export function CloverVineBar({ pct = 0, className = "", snap = false }) {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  const row = (top, bg, extra = {}) => <div className="absolute" style={{ left: 2, right: 2, top, height: 2, background: bg, ...extra }}></div>;
  return (
    <div className={`relative ${className}`} style={{ height: 12 }}>
      {row(2, VINE.frame)}
      {row(4, VINE.track)}
      {row(6, VINE.track2)}
      {row(8, VINE.frame)}
      <div className="absolute" style={{ left: 0, top: 4, width: 2, height: 4, background: VINE.frame }}></div>
      <div className="absolute" style={{ right: 0, top: 4, width: 2, height: 4, background: VINE.frame }}></div>
      {/* snap 으로 0 에 놓을 땐 줄기를 남겨 둔다 — 빠졌다 다시 붙으면 0 에서 차오르지 않고 새 값으로 툭 뜬다 */}
      {(p > 0 || snap) && (
        <div className="absolute top-0 bottom-0" style={{ left: 2, width: `calc((100% - 16px) * ${p / 100})`, transition: snap ? "none" : "width 0.8s cubic-bezier(0.16,1,0.3,1)" }}>
          <div className="absolute left-0 right-0" style={{ top: 4, height: 6, background: `linear-gradient(180deg, ${VINE.s1} 0 2px, ${VINE.s2} 2px 4px, ${VINE.s3} 4px 6px)` }}></div>
          {/* 잎 — 잎 k(18k px 부터 8px)는 18k < 줄기 폭 − 24px 일 때만(봇 cloverBar 의 i < f − 7). 폭을 잎 마디로 끊어 반쪽 잎이 남지 않게(round() 를 못 읽으면 right 12px 로) */}
          <div className="absolute top-0 overflow-hidden" style={{ left: 6, right: 12, width: "calc(round(up, 100% - 24px, 18px) - 10px)", height: 12, backgroundImage: VINE_LEAF_URI, backgroundRepeat: "repeat-x", backgroundPosition: "0 0" }}></div>
          <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" shapeRendering="crispEdges" className="absolute top-0" style={{ left: "100%" }}>
            {VINE_BUD.flatMap((r, j) => [...r].map((ch, i) => (VINE_BUD_PAL[ch] ? <rect key={`${i}-${j}`} x={i * 2} y={j * 2} width="2" height="2" fill={VINE_BUD_PAL[ch]} /> : null)))}
          </svg>
        </div>
      )}
    </div>
  );
}

// 📌 시즌 3 일식 레벨바(2026-11-07) — 「보석 사슬」(ecGem) · 「일식 궤도」(ecOrbit) · 「행성 띠」(ecBand) · 「결정 맥」(ecVein). 칸 3px 도트(그림 lib/cardSkins/ec_art.js), 막대 폭을 재서 그린다.
//    장식(앞머리 · 양 끝)이 막대 위아래로 나간다 — 자리는 기본 막대와 같은 높이 10px, 그림만 넘친다. 일식 궤도의 흰 토막은 CSS 로 흐른다(.ec-flow · 움직임 줄이기면 멈춤)
// 📌 2026-11-14 일식 막대도 다른 막대처럼 차오르게 — 그림이 칸(3px) 단위라 폭 전환 대신 값을 0.8초 동안 굴린다(snap · 움직임 줄이기면 바로). 처음 값은 바로
function useBarTween(target, snap) {
  const [v, setV] = useState(target);
  const cur = useRef(target);
  useEffect(() => {
    const from = cur.current;
    const still = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (snap || from === target || still) {
      cur.current = target;
      setV(target);
      return undefined;
    }
    let raf = 0;
    let t0 = 0;
    const step = (t) => {
      if (!t0) t0 = t;
      const k = Math.min(1, (t - t0) / 800);
      const x = from + (target - from) * (1 - Math.pow(1 - k, 3));
      cur.current = x;
      setV(k < 1 ? Math.round(x * 2) / 2 : target); // 0.5% 단위 — 칸(3px)보다 잘게 다시 그리지 않는다
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, snap]);
  return v;
}
// 📌 움직이는 막대(고래의 항적 · 신화의 새해 넷 — lib/cardSkins/ec.js LIVE_BARS). 막대 값이 바뀌는 동안에도 같은 장에서 이어 그린다
function LiveBar({ kind, p, w }) {
  const ref = useRef(null), now = useRef(p);
  useEffect(() => { now.current = p; }, [p]);
  const box = useMemo(() => liveBarFrame(kind, 0, w, 0), [kind, w]);
  useEffect(() => {
    const cv = ref.current, c = cv?.getContext("2d");
    if (!c) return undefined;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(box.width * dpr);
    cv.height = Math.round(box.height * dpr);
    return runFrames(cv, LIVE_BARS[kind].n, LIVE_BARS[kind].ms, (f) => { c.clearRect(0, 0, cv.width, cv.height); paintRuns(c, { ...liveBarFrame(kind, now.current, w, f), ox: 0, oy: 0 }, dpr); });
  }, [kind, w, box]);
  return <canvas ref={ref} aria-hidden className="absolute block max-w-none" style={{ left: box.left, top: box.top, width: box.width, height: box.height }} />;
}
export function EcBar({ kind, pct = 0, className = "", snap = false }) {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const p = useBarTween(Math.max(0, Math.min(100, Number(pct) || 0)), snap);
  const move = useMotionOk() && !!LIVE_BARS[kind];
  const art = useMemo(() => (w > 0 && !move ? ecBarArt(kind, p / 100, w) : null), [kind, p, w, move]);
  return (
    <div ref={ref} className={`relative ${className}`} style={{ height: 10 }}>
      {move && w > 0 && <LiveBar kind={kind} p={p / 100} w={w} />}
      {art && <svg aria-hidden width={w} height={10} className="absolute left-0 top-0 block" style={{ overflow: "visible" }} dangerouslySetInnerHTML={{ __html: art.body }} />}
      {art?.flow && <div aria-hidden className="ec-flow absolute" style={art.flow}></div>}
    </div>
  );
}
export const EcGemBar = (props) => <EcBar kind="ecGem" {...props} />;
export const EcOrbitBar = (props) => <EcBar kind="ecOrbit" {...props} />;
export const EcBandBar = (props) => <EcBar kind="ecBand" {...props} />;
export const EcVeinBar = (props) => <EcBar kind="ecVein" {...props} />;
export const EcMeteorBar = (props) => <EcBar kind="ecMeteor" {...props} />;
export const EcWakeBar = (props) => <EcBar kind="ecWake" {...props} />; // 고래의 항적(2026-12-25)
// 📌 신화의 새해 막대 넷(2026-12-25) — 승천 · 북쪽 하늘 · 얼어붙은 길 · 꺼지지 않는 불
export const EcGoldBar = (props) => <EcBar kind="ecGold" {...props} />;
export const EcAuroraBar = (props) => <EcBar kind="ecAurora" {...props} />;
export const EcIceBar = (props) => <EcBar kind="ecIce" {...props} />;
export const EcCrimsonBar = (props) => <EcBar kind="ecCrimson" {...props} />;

// 📌 카드 스킨 장식 — 레벨 페이지 프로필 카드(잉크 판)에 착용한 카드 스킨을 얹는다.
//    "'카드' 스킨인 만큼 좀 꾸며 달라"(테두리만으론 심심) — 스킨마다 액자 + 장식 요소:
//      골드   금박 결 무늬 · 이중 테 · 네 모서리 장식 · 위아래 문장 · 반짝임
//      오로라 밤하늘 별 · 위에서 드리우는 빛 커튼(가는 세로 빛줄) · 물결 선 · 빛 테
//    아이스 · 크림슨(2026-10-05 도트로 다시 그림)과 시즌 2(새로운 세계 · 항해도 · 비공정)는 lib/cardSkins 의 SVG 문자열 함수를 그대로 쓴다 — 봇 카드와 한 벌
//    등급 색(카드 오른쪽 위 번지는 빛 · 링 · 문장)과 헷갈리지 않게 카드를 넓게 번지는 빛으로 칠하지 않는다 — 선 · 점 · 무늬 · 작은 장식만.
//    아바타(왼쪽 위)와 글자 뒤에는 옅게, 진한 장식은 가장자리 · 모서리(오른쪽 위 · 아래쪽)에. 봇 이미지 카드(lib/botCards.js SKIN_DECO)와 같은 말.
//    부모는 relative overflow-hidden 이어야 한다. 크기를 재서 그리므로 처음 한 번은 비어 있다가 나타난다(자리를 차지하지 않아 아무것도 밀지 않는다)
