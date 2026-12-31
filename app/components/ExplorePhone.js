"use client";

// 📌 폰 · 폴드 항해 화면(2026-12-31 운영자 "항해 모바일 UI 진짜 이건 아닌 거 같은데" → 시안 .claude/mockups/season3/phonev3.mjs "어우 깔끔해" · voyagemap.mjs "이대로 만들어")
//    규칙 하나 — 세로 화면 = 그림 위 · 판 아래(탭과 한 몸) / 가로로 펼친 화면(side) = 그림 왼쪽 · 같은 판이 오른쪽에 선다.
//    위 줄은 상자 없이 기체 · 연료 · 음악 · 닫기. 행성 · 지도 · 탐구 · 기록 네 화면만 여기서 그리고, 도착 · 탐사 지점 · 사건 · 보상 · 프롤로그 · 보스는 ExploreWindow 가 그린다.
//    상태 · 서버 호출은 전부 ExploreWindow 가 쥐고 있고 여기는 받은 값(view)과 함수(on)만 쓴다. PC(stage)는 이 파일을 안 쓴다
//    ⚠ 판 내용이 화면보다 길면 Dock 이 통째로 줄인다(글자가 잘리거나 창 안에서 구르지 않게)
import { useLayoutEffect, useRef, useState } from "react";
import { EXPLORE_FRAGS, EXPLORE_FINALE, EXPLORE_STORY, storyText } from "@/lib/exploreStory";
import { NODE_NAME } from "@/lib/exploreWorld";
import { MASTERY_MAX, masteryOf, hyperBlocked, traitOf, weatherInfo, masteryNeedsOf, masteryPctOf } from "@/lib/explorePlanets";
import { SHEET_F, SPIN, FRAMES, sheetFile, fmtDur } from "@/lib/exploreSheet";
import { exploreSfx as sfx } from "@/lib/exploreSfx";
import ExplorePhoneMap from "./ExplorePhoneMap";
import ExploreRadio, { RADIO_W } from "./ExploreRadio";
import RewardArt, { rewardText, Pixel } from "./ExploreReward";
import { CURRENCY_PIXEL } from "@/lib/currencyIcons";
import SheetCanvas from "./SheetCanvas";
import { Hold, cutPoly, SP, NUM, Cells, SegBar, SEG_OFF, TABS, TabIcon, WX_COL, clamp, clock, shipSrc, shipBigSrc, sheetSize, sheetAnim } from "./exploreUi";

const PANEL = "#0b0f26", SUB = "#9fb0d8", DIM = "#66739e", VIO = "#b9a6ff", LINE = "rgba(127,233,255,.24)", CUT = 18;
const CTA = "polygon(12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%,0 12px)";

// 화면 틀 — side 가로로 선 판 · PW 판 폭 · SW 그림 폭 · low 낮은 화면 · tiny 접은 채 눕힌 화면
export const phoneLay = (W, H) => {
  const side = W > H && W >= 560, PW = side ? Math.round(clamp(W * 0.355, 270, 360)) : W;
  return { W, H, side, PW, SW: side ? W - PW : W, TAB: H < 640 ? 54 : 60, low: H < 640, tiny: side && H < 460, wide: !side && W >= 600 };
};

// ── 작은 부품 ──
const T = ({ s, w = 700, c = "#fff", style, children }) => <span style={{ fontSize: s, fontWeight: w, color: c, whiteSpace: "nowrap", ...NUM, ...style }}>{children}</span>;
const Row = ({ style, children, ...rest }) => <div {...rest} style={{ display: "flex", alignItems: "center", flexShrink: 0, ...style }}>{children}</div>;
const Gap = () => <span style={{ flex: 1 }} />;
const Ico = ({ s = 22, w = 2.2, children }) => <svg aria-hidden viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" style={{ display: "block", flexShrink: 0 }}>{children}</svg>;
const plain = { padding: 0, background: "none", border: 0, outline: "none", cursor: "pointer", color: "inherit", textAlign: "left" };
// 행성 그림 — 띠 첫 장(멈춤) 또는 270 짜리를 줄여 돌린다(크기마다 키프레임을 새로 만들지 않게)
function Orb({ k, s, move = false, filter = "none", style }) {
  const url = `url(/explore/n/${sheetFile(k)}.png)`, base = { display: "block", flexShrink: 0, backgroundImage: url, backgroundRepeat: "no-repeat", imageRendering: "pixelated" };
  if (!move) return <i aria-hidden style={{ ...base, width: s, height: s, backgroundSize: sheetSize(k, s, s), filter, ...style }} />;
  return (
    <span aria-hidden style={{ display: "block", flexShrink: 0, width: s, height: s, filter, ...style }}>
      <i style={{ ...base, width: 270, height: 270, backgroundSize: sheetSize(k, 270, 270), transform: `scale(${s / 270})`, transformOrigin: "0 0", animation: sheetAnim(k, "explore-sheet-n", 270, SPIN[k] || 6) }} />
    </span>
  );
}
// 효과 한 줄 — 이름(금색) + 내용. 길면 내용만 아래로 접힌다
const Eff = ({ a, b, m = 6, col = SP.amber }) => (
  <div style={{ flexShrink: 0, marginTop: m, display: "flex", gap: 14, fontSize: 14, lineHeight: "20px" }}>
    <b style={{ minWidth: 78, flexShrink: 0, fontWeight: 800, color: col, whiteSpace: "nowrap" }}>{a}</b>
    <span style={{ minWidth: 0, fontWeight: 700, color: SP.text, wordBreak: "keep-all", ...NUM }}>{b}</span>
  </div>
);
// 맨 아래 큰 단추
const Cta = ({ on = true, col = SP.hi, h = 54, m = 14, busy, children, ...rest }) => (
  <button type="button" className="explore-main" disabled={!on || busy} aria-busy={busy || undefined} {...rest} style={{ flexShrink: 0, width: "100%", height: h, marginTop: m, padding: 0, border: 0, outline: "none", clipPath: CTA, background: on ? col : "rgba(127,233,255,.14)", color: on ? SP.ink : DIM, display: "flex", alignItems: "center", justifyContent: "center", gap: 12, fontSize: 18, fontWeight: 900, whiteSpace: "nowrap", cursor: on && !busy ? "pointer" : "default", opacity: busy ? 0.5 : 1 }}>{children}</button>
);
// 금색 테 한 줄 단추 — 초고속 전환 · 문지기
const Line = ({ on = true, children, ...rest }) => (
  <button type="button" disabled={!on} {...rest} style={{ ...plain, flexShrink: 0, width: "100%", height: 52, padding: "0 16px", boxSizing: "border-box", display: "flex", alignItems: "center", gap: 10, border: `1.5px solid ${on ? SP.amber : LINE}`, cursor: on ? "pointer" : "default", whiteSpace: "nowrap" }}>{children}</button>
);

// ── 위 한 줄 — 기체(누르면 기체 바꾸기) · 연료 칸(누르면 얻는 법) · 음악 · 닫기. 기록에서는 왼쪽이 쪽 셋(left) ──
export function PhoneTop({ L, view, fuel, flash = null, part = 0, bgmOff, bgmOpen, lock = false, bare = false, left, on }) {
  const { SW, side } = L, tank = view?.tank || 12, over = fuel > tank, gap = tank > 12 ? 2 : 3, count = String(fuel).length * 9.6 + String(tank).length * 8.4 + 22, up = view?.tankUp, buy = !!up && up.max > up.base && tank < up.max && up.price > 0;
  const cellW = clamp(Math.floor((SW - 12 - 50 - 10 - count - (side ? 14 : 94) - (buy ? 56 : 0) + gap) / tank) - gap, 3, 8);
  const btn = { ...plain, width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", color: SP.text };
  return (
    <>
      <div aria-hidden style={{ position: "absolute", left: 0, top: 0, width: SW, height: 84, background: "linear-gradient(rgba(7,6,26,.88) 40%, transparent)", pointerEvents: "none" }} />
      {left ? <div style={{ position: "absolute", left: 16, top: 6, height: 44, display: "flex" }}>{left}</div> : !bare && view && (
        <div style={{ position: "absolute", left: 10, top: 6, height: 44, display: "flex", alignItems: "center" }}>
          {view.craft && (
            <button type="button" data-coach="craft" onClick={on.craft} aria-label={view.craftSwitch ? "기체 바꾸기" : "기체"} style={{ ...plain, width: 48, height: 44, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <i aria-hidden style={{ width: 40, height: 40, backgroundImage: `url(${shipSrc(view.craft)})`, backgroundSize: "640px 160px", backgroundPosition: "-40px 0", imageRendering: "pixelated" }} />
            </button>
          )}
          <button type="button" data-coach="fuel" data-pop="fuel" onClick={on.fuel} aria-label={`연료 ${fuel}칸, 얻는 방법 보기`} style={{ ...plain, height: 44, padding: "0 4px", display: "flex", alignItems: "center", gap: 10 }}>
            <Cells n={Math.min(fuel, tank)} of={tank} w={cellW} h={13} gap={gap} flash={flash} part={fuel < tank ? part : 0} />
            <span style={{ display: "flex", alignItems: "baseline", gap: 5 }}><T s={16} w={900} c={over ? SP.amber : "#fff"}>{fuel}</T><T s={14} w={800} c={DIM}>/ {tank}</T></span>
          </button>
          {/* 연료 탱크 업그레이드 — 누르면 연료 칸이 열리고 맨 위에 사기 단추(2027-01-01 "연료 칸 클릭해야 … 이제 알았는데") */}
          {buy && (
            <button type="button" data-pop="fuel" onClick={on.fuel} aria-label={`연료 탱크 ${up.step}칸 업그레이드, 빙옥 ${up.price}`} style={{ ...plain, height: 44, marginLeft: 2, display: "flex", alignItems: "center" }}>
              <span style={{ width: 48, height: 36, boxSizing: "border-box", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, background: "rgba(127,233,255,.16)", clipPath: cutPoly(7), color: "#fff", lineHeight: 1, whiteSpace: "nowrap" }}>
                <span style={{ fontSize: 11, fontWeight: 900 }}>+{up.step}칸</span>
                <span style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 12, fontWeight: 900, ...NUM }}><Pixel art={CURRENCY_PIXEL.point} size={16} />{up.price}</span>
              </span>
            </button>
          )}
        </div>
      )}
      <div style={{ position: "absolute", right: 6, top: 6, height: 44, display: "flex" }}>
        {!left && !bare && view && <button type="button" data-pop="bgm" onClick={on.bgm} aria-label="배경 음악" aria-expanded={!!bgmOpen} style={{ ...btn, color: bgmOff ? DIM : bgmOpen ? SP.hi : SP.text }}><Ico s={21} w={2}><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" />{bgmOff && <path d="M3 3l18 18" />}</Ico></button>}
        <button type="button" onClick={on.close} aria-label="닫기" disabled={lock} style={{ ...btn, opacity: lock ? 0.4 : 1 }}><Ico><path d="M6 6l12 12M18 6L6 18" /></Ico></button>
      </div>
    </>
  );
}

// ── 아래 판(가로 화면은 오른쪽 판) — 내용 키만큼 올라오고, 탭 줄은 늘 맨 아래 그 자리 ──
function Dock({ L, id, minH = 0, calm, onH, tabs, children }) {
  const { H, side, PW, TAB, low, wide } = L, ref = useRef(null), [ready, setReady] = useState(false); // 처음 열 때는 판이 올라오는 움직임 없이
  const max = side ? H - TAB - 50 : H - TAB - 56, key = `${id}|${PW}x${H}`, has = !!children;
  const [m, setM] = useState({ key: "", h: 0, k: 1 });
  const k = m.key === key ? m.k : 1, h = has ? m.h : 0;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) { onH(0); return undefined; }
    let cur = 1;
    const read = () => {
      const n = el.offsetHeight;
      if (n * cur > max + 1 && cur > 0.6) cur = Math.max(0.6, Math.floor((max / n) * 100) / 100);
      const now = { key, h: Math.min(max, Math.round(n * cur)), k: cur };
      setM((o) => (o.key === now.key && o.h === now.h && o.k === now.k ? o : now));
      onH(side ? 0 : now.h);
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [key, has, max, side, onH]);
  useLayoutEffect(() => { const t = setTimeout(() => setReady(true), 60); return () => clearTimeout(t); }, []);
  const pad = side ? "4px 20px 16px 22px" : low ? "13px 20px 12px" : "18px 20px 16px";
  return (
    <div style={{ position: "absolute", right: 0, bottom: 0, width: PW, ...(side ? { top: 0, borderLeft: "1px solid rgba(127,233,255,.6)", boxSizing: "border-box" } : null), color: "#fff" }}>
      <div aria-hidden style={{ position: "absolute", inset: 0, background: PANEL, clipPath: side ? undefined : `polygon(0 ${CUT}px, ${CUT}px 0, 100% 0, 100% 100%, 0 100%)` }} />
      {!side && <svg aria-hidden width={PW} height={CUT + 1} style={{ position: "absolute", left: 0, top: 0, display: "block" }}><path d={`M0 ${CUT}L${CUT} .75H${PW}`} fill="none" stroke={SP.hi} strokeOpacity=".6" strokeWidth="1.5" /></svg>}
      <div style={{ position: "relative", height: side ? H - TAB : h, paddingTop: side ? 50 : 0, boxSizing: "border-box", overflow: "hidden", transition: calm || side || !ready ? "none" : "height .32s cubic-bezier(.2,.8,.2,1)" }}>
        {has && (
          <div ref={ref} key={key} data-coach={id === "dest" ? "depart" : undefined} style={{ width: `${100 / k}%`, minHeight: side ? max / k : minH, transform: k < 1 ? `scale(${k})` : undefined, transformOrigin: "0 0", padding: pad, boxSizing: "border-box", display: "flex", flexDirection: "column", ...(wide ? { width: 560 / k, marginLeft: (PW - 560) / 2, paddingLeft: 0, paddingRight: 0 } : null), animation: calm ? "none" : "explore-fade .22s ease both" }}>{children}</div>
        )}
      </div>
      <div role="tablist" aria-label="항해 메뉴" data-coach="menu" style={{ position: "relative", height: TAB, borderTop: `1px solid ${has || side ? SP.soft : "transparent"}`, boxSizing: "border-box", display: "flex" }}>{tabs}</div>
    </div>
  );
}

// ── 행성 — 기체가 앞(왼쪽 위), 행성이 뒤(오른쪽 아래). 둘 다 온전히 보이는 크기로 ──
function OrbitSky({ b, k, craft, calm, still, onCraft }) {
  const room = Math.min(b.w / 390, b.h / 318), s = room >= 1.75 ? 2.5 : room >= 1.35 ? 2 : room >= 0.9 ? 1.5 : 1, sk = s + 1, gone = b.h < 150;
  const x = b.cx + 16 * s - 115 * s, y = b.cy + 14 * s - 105 * s, sx = b.cx - 70 * s - 24 * sk, sy = b.cy - 66 * s + 4 - 24 * sk, mv = calm ? "none" : "transform .32s cubic-bezier(.2,.8,.2,1), opacity .2s ease";
  return (
    <div style={{ opacity: gone ? 0 : 1, transition: calm ? "none" : "opacity .2s ease" }}>
      <SheetCanvas src={`/explore/big/${sheetFile(k)}-m.png`} frames={FRAMES[k] || SHEET_F} perRow={SHEET_F} fw={230} fh={210} scale={1} dur={(SPIN[k] || 6) * 1.25} still={still} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", transformOrigin: "0 0", transform: `translate(${Math.round(x)}px, ${Math.round(y)}px) scale(${s})`, transition: mv }} />
      {craft && (
        <button type="button" onClick={onCraft} disabled={gone} aria-label="기체 바꾸기" style={{ ...plain, position: "absolute", left: 0, top: 0, width: 48, height: 48, transformOrigin: "0 0", transform: `translate(${Math.round(sx)}px, ${Math.round(sy)}px) scale(${sk})`, transition: mv, backgroundImage: `url(${shipBigSrc(craft)})`, backgroundSize: "768px 192px", backgroundPosition: "-48px 0", imageRendering: "pixelated", animation: calm ? "none" : "explore-bob .8s steps(1) infinite" }} />
      )}
    </div>
  );
}

const md = (ms) => { const d = new Date(ms); return `${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`; };
const when = (ms) => {
  const d = new Date(ms), now = new Date(), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), diff = Math.round((day(now) - day(d)) / 86400000), hm = clock(ms);
  return diff === 0 ? hm : diff === 1 ? `어제 ${hm}` : `${md(ms)} ${hm}`;
};
const KIND = { depart: ["출발", SUB], hyper: ["전환", SP.amber], arrive: ["도착", SP.hi], first: ["첫 도착", SP.amber], scan: ["탐사", SP.hi], event: ["사건", VIO], frag: ["조각", SP.hi], boss: ["격파", SP.amber] };
// 보상 이름 — 재화는 「빙옥 10」, 아이템은 이름만
const prizeOf = (it, items) => { const [name, kind, c] = rewardText(it, items?.[it.itemId]); return [it.kind === "item" ? name : `${kind} ${name}`, c]; };

// p — ExploreWindow 가 주는 값 묶음(view · 고른 것 · 함수 on). 자세한 뜻은 ExploreWindow 의 같은 이름
export default function ExplorePhone({ L, view, byKey, tab, sel, mode, infoOpen, atlasSel, logSub, fragPick, craft, calm, bossOn, camRef, mapRef, who, tick, nowS, clockOff, hyper, hyperWait, scanWait, bossBusy, flying, planFor, on }) {
  const { H, side, SW, PW, TAB, low, tiny } = L;
  const [dockH, setDockH] = useState(0);
  const [logAt, setLogAt] = useState(0);
  const here = byKey[view.at], R = view.planetRules, tr = view.travel, total = view.total || view.nodes.length;
  const y1 = side ? H : H - TAB - dockH, b = { y0: 54, y1, w: SW, h: y1 - 54, cx: SW / 2, cy: 54 + (y1 - 54) / 2 };
  const lvOf = (k) => masteryOf(view.scanN?.[k] || 0, masteryNeedsOf(k, R));
  const nameOf = (n) => (n?.seen || n?.open ? n.name : "미확인 지역");
  let sky = null, dock = null, id = tab, minH = 0;

  if (tab === "orbit" && here) {
    const k = view.at, needs = masteryNeedsOf(k, R), pct = masteryPctOf(k, R), cnt = view.scanN?.[k] || 0, lv = lvOf(k), top5 = lv >= needs.length, trait = traitOf(k, R), wx = weatherInfo(view.weather?.[k], R);
    const open = side && !tiny ? true : infoOpen, B = view.boss?.ready ? view.boss : null, poorB = !!B && (B.fuel || 0) > view.fuel, need = view.scanFuel || 0, poor = need > view.fuel;
    const n = Math.max(1, view.harbor?.counts?.[k] || 0, (view.harbor?.faces || []).length), faces = (view.harbor?.faces || []).slice(0, 5), prize = (view.masteryReward || []).join("  "), got5 = (view.masteryDone || []).includes(k);
    const tmr = view.weatherTomorrow ? Object.entries(view.weatherTomorrow) : [];
    const fact = (a, v, c = "#fff", m = 7) => <Row key={a} style={{ marginTop: m, minHeight: 20 }}><T s={14} c={SUB}>{a}</T><Gap />{typeof v === "string" ? <T s={14} w={900} c={c}>{v}</T> : v}</Row>;
    const effs = (m) => (
      <>
        {trait?.name && <Eff a={trait.name} b={trait.text} m={m} />}
        {wx && <Eff a={wx.name} b={wx.text} col={WX_COL[view.weather[k]] || SP.amber} />}
        {k === "eclipse" && view.eclipse && <Eff a="개기일식" b={view.eclipse.on ? `${clock(view.eclipse.endsAt)}까지` : `${String(view.eclipse.start).padStart(2, "0")}:00부터`} />}
      </>
    );
    const more = (
      <div data-coach={side && !tiny ? "info" : undefined} style={{ flexShrink: 0 }}>
        <div style={{ marginTop: 14, display: "grid", gridTemplateColumns: `repeat(${needs.length}, 1fr)`, gap: 4 }}>
          {needs.map((_, i) => (
            <div key={i} style={{ borderTop: `4px solid ${i < lv ? (top5 ? SP.amber : SP.hi) : "rgba(127,233,255,.2)"}`, paddingTop: 7, display: "flex", flexDirection: "column", gap: 3 }}>
              <T s={12} w={800} c={i === lv - 1 ? SP.hi : SUB}>Lv.{i + 1}</T>
              <T s={14} w={900} c={i < lv ? "#fff" : DIM}>+{(i + 1) * pct}%</T>
            </div>
          ))}
        </div>
        {fact("다음 레벨까지", top5 ? "최고 레벨" : `탐사 ${needs[lv] - cnt}번`, "#fff", 14)}
        {prize && fact(`Lv.${needs.length} 보상`, <span style={{ display: "flex", gap: 8 }}><T s={14} w={900} c={SP.amber}>{prize}</T>{got5 && <T s={14} w={800} c={SUB}>받음</T>}</span>)}
        {fact("정박 중", (
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {faces.length > 0 && <span style={{ display: "flex" }}>{faces.map((p, i) => <img key={i} src={p.avatar} alt={p.name} title={p.name} width={20} height={20} referrerPolicy="no-referrer" style={{ width: 20, height: 20, borderRadius: "50%", marginLeft: i ? -6 : 0, border: `2px solid ${PANEL}`, background: PANEL, objectFit: "cover", boxSizing: "border-box" }} />)}</span>}
            <T s={14} w={900}>{n}명</T>
          </span>
        ))}
        {fact("선발대 기록 조각", (view.frags || []).includes(k) ? "보유" : "미보유")}
        {tmr.map(([nk, w], i) => <div key={nk}>{fact(i ? "" : "내일 날씨", <span style={{ display: "flex", gap: 8 }}><T s={14} w={800} c={SP.text}>{nameOf(byKey[nk])}</T><T s={14} w={900} c={WX_COL[w]}>{weatherInfo(w, R)?.name}</T></span>)}</div>)}
      </div>
    );
    const fold = !side || tiny, only = tiny && infoOpen; // 접은 채 눕힌 화면은 펼치면 정보만
    const today = (
      <Row data-coach="scan" style={{ marginTop: side ? 0 : 12, flexDirection: "column", alignItems: "stretch" }}>
        <Row style={{ flexWrap: "wrap", gap: "2px 0" }}>
          <T s={14} c={SUB}>오늘 탐사</T><T s={14} w={900} style={{ marginLeft: 8 }}>{view.scanUsed || 0}</T><T s={14} w={800} c={DIM} style={{ marginLeft: 5 }}>/ {view.scanMax || 1}</T><Gap />
          {view.canScan && <span style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", columnGap: 10 }}>{(view.rescan || []).map((x) => <T key={x} s={16} w={900}>{x}</T>)}</span>}
        </Row>
        <Cta on={!!view.canScan && !poor} busy={scanWait} h={low ? 48 : 54} m={low ? 10 : 12} onClick={on.scan}>{!view.canScan ? "탐사 완료" : poor ? "연료 부족" : "탐사 시작"}{view.canScan && !poor && need > 0 && <Cells n={need} of={need} col={SP.ink} w={8} h={13} />}</Cta>
      </Row>
    );
    sky = <OrbitSky b={b} k={k} craft={craft} calm={calm} still={calm || bossOn} onCraft={on.craft} />;
    dock = (
      <>
        <Row data-coach="title" style={{ minHeight: 30 }}>
          <T s={23} w={900}>{here.name}</T>
          {fold && <button type="button" data-coach="info" onClick={on.info} aria-expanded={infoOpen} aria-label={infoOpen ? "행성 정보 접기" : "행성 정보 펼치기"} style={{ ...plain, margin: "-8px 0", width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", color: SUB }}><Ico s={20} w={2.4}><path d={infoOpen ? "M6 9l6 6 6-6" : "M6 15l6-6 6 6"} /></Ico></button>}
          <Gap />
          <T s={side ? 17 : 15} w={900} c={top5 ? SP.amber : SP.hi}>Lv.{lv}</T>
          {!side && <span style={{ marginLeft: 8, display: "flex" }}><SegBar n={lv} w={15} h={5} /></span>}
        </Row>
        {open && !side ? <>{more}<i style={{ flexShrink: 0, height: 1, marginTop: 14, background: SP.soft }} />{effs(12)}</> : only ? more : <>{effs(side ? 14 : 10)}{open && more}</>}
        {side && <i style={{ flex: 1, minHeight: 12 }} />}
        {B && !only && (
          <div style={{ flexShrink: 0, margin: side ? "0 0 12px" : "14px 0 0" }}>
            <Line on={!poorB && !bossBusy} onClick={on.boss} aria-label={B.won ? "문지기 다시 도전" : "문지기 도전"}>
              <T s={16} w={900} c={poorB ? SUB : "#fff"}>{B.won ? "다시 도전" : "문지기 도전"}</T>
              {!poorB && B.fuel > 0 && <Cells n={B.fuel} of={B.fuel} col={SP.amber} w={7} h={12} />}
              <Gap />
              <T s={14} w={900} c={poorB ? SP.red : SP.amber}>{poorB ? "연료 부족" : B.won ? `${B.order}번째 격파` : `${B.cleared} / ${B.stages}`}</T>
            </Line>
          </div>
        )}
        {!only && today}
      </>
    );
    id = `orbit${infoOpen ? "+" : ""}`;
  }

  if (tab === "map") {
    const near = view.nodes.filter((n) => n.open && n.key !== view.at).sort((a, c) => Number(a.seen) - Number(c.seen)), S = sel ? byKey[sel] : null;
    const needOf = (n) => planFor(n, "base").fuel;
    sky = <ExplorePhoneMap ref={mapRef} L={L} view={view} sel={sel} dockH={dockH} needOf={needOf} tick={tick} nowS={nowS} calm={calm} camRef={camRef} onPick={on.pick} onClear={on.clear} />;
    if (tr) {
      const t = nowS(), p = clamp((t - tr.startAt) / Math.max(1, tr.endAt - tr.startAt), 0, 1), left = tr.endAt - t, hot = tr.mode === "hyper", poor = !!hyper && view.fuel < hyper.fuel;
      id = "fly";
      dock = (
        <>
          <Row><T s={23} w={900}>{tr.toName}</T><Gap /><T s={24} w={900} c={hot ? SP.amber : SP.hi}>{left > 0 ? fmtDur(left) : "도착 중"}</T></Row>
          <div style={{ flexShrink: 0, height: 6, marginTop: 16, background: "rgba(127,233,255,.18)" }}><i style={{ display: "block", height: 6, width: `${p * 100}%`, background: hot ? SP.amber : SP.hi }} /></div>
          <Row style={{ marginTop: 11 }}><T s={14} c={SUB}>{hot ? "초고속 항행" : tr.mode === "warp" ? "연습 이동" : "일반 항행"}</T><Gap /><T s={14} w={800} c={SP.text}>도착 {clock(tr.endAt - clockOff)}</T></Row>
          {side && <i style={{ flex: 1 }} />}
          {hyper && (
            <div style={{ flexShrink: 0, marginTop: 16 }}>
              <Line on={!poor && !hyperWait} onClick={on.hyper} aria-label={`초고속 전환, 연료 ${hyper.fuel}칸, 도착까지 ${fmtDur(hyper.left)}`}>
                <T s={16} w={900} c={poor ? SUB : "#fff"}>초고속 전환</T><Cells n={hyper.fuel} of={hyper.fuel} col={poor ? SP.red : SP.amber} w={7} h={12} /><Gap /><T s={poor ? 14 : 17} w={900} c={poor ? SP.red : SP.amber}>{poor ? "연료 부족" : fmtDur(hyper.left)}</T>
              </Line>
            </div>
          )}
        </>
      );
    } else if (S && S.key !== view.at) {
      const known = S.seen || S.open, trait = known ? traitOf(S.key, R) : null, hb = hyperBlocked(S.key, R), m = hb ? "base" : mode, plans = S.open ? { base: planFor(S, "base"), hyper: hb ? null : planFor(S, "hyper") } : null, cur = plans?.[m], poor = !!cur && view.fuel < cur.fuel;
      const boxW = ((L.wide ? 560 : PW - (side ? 42 : 40)) - 10) / 2, cells = !plans || boxW - 28 >= 74 + (plans.hyper || plans.base).fuel * 9;
      const card = (k, name, col) => {
        const q = plans[k], pick = m === k, c = q && view.fuel < q.fuel ? SP.red : col;
        return (
          <button key={k} type="button" aria-pressed={pick} disabled={!q} onClick={() => { if (!pick) on.mode(k); }} style={{ ...plain, flex: "1 1 0", minWidth: 0, height: low ? 58 : 66, boxSizing: "border-box", padding: `0 ${pick ? 12 : 13}px`, display: "flex", flexDirection: "column", justifyContent: "center", gap: low ? 5 : 7, border: pick ? `2px solid ${k === "hyper" ? SP.amber : SP.hi}` : `1px solid ${LINE}`, background: pick ? (k === "hyper" ? "rgba(255,195,90,.1)" : SP.sel) : "transparent", cursor: q ? "pointer" : "default", opacity: q ? 1 : 0.45 }}>
            <Row style={{ width: "100%" }}>
              <T s={13} w={800} c={pick ? "#fff" : SUB} >{boxW < 126 ? name.replace(" 항행", "") : name}</T><Gap />
              {q && (cells ? <Cells n={q.fuel} of={q.fuel} col={c} w={6} h={10} /> : <span style={{ display: "flex", alignItems: "center", gap: 5 }}><i style={{ width: 6, height: 10, background: c }} /><T s={14} w={900} c={c}>{q.fuel}</T></span>)}
            </Row>
            {q && <T s={18} w={900} c={pick ? "#fff" : SP.text}>{fmtDur(q.ms)}</T>}
          </button>
        );
      };
      id = "dest";
      dock = (
        <>
          <Row><T s={23} w={900}>{nameOf(S)}</T><Gap />{cur && <T s={15} w={800} c={SUB}>도착 {clock(nowS() - clockOff + cur.ms)}</T>}{!S.open && <T s={14} w={800} c={SUB}>{S.lock ? "미개방 지역" : "직항로 없음"}</T>}</Row>
          {trait?.name && (
            <div style={{ flexShrink: 0, marginTop: 10, display: "flex", flexWrap: "wrap", gap: "4px 14px", fontSize: 14, lineHeight: "20px", fontWeight: 700, color: SP.text, wordBreak: "keep-all" }}>
              <b style={{ fontWeight: 800, color: SP.amber, whiteSpace: "nowrap" }}>{trait.name}</b><span>{trait.text}</span>{S.event && <b style={{ fontWeight: 800, color: VIO, whiteSpace: "nowrap" }}>주간 사건</b>}
            </div>
          )}
          {side && <i style={{ flex: 1, minHeight: 14 }} />}
          {S.open ? (
            <>
              <div style={{ flexShrink: 0, marginTop: side ? 0 : 14, display: "flex", gap: 10 }}>{card("base", "일반 항행", SP.hi)}{card("hyper", "초고속 항행", SP.amber)}</div>
              <Cta on={!poor} busy={flying} h={low ? 48 : 54} m={low ? 12 : 16} onClick={on.depart}>{poor ? "연료 부족" : "출발"}</Cta>
            </>
          ) : (
            <button type="button" onClick={() => on.atlas(S.key)} style={{ ...plain, flexShrink: 0, width: "100%", height: 48, marginTop: side ? 0 : 16, border: `1px solid ${LINE}`, color: SP.text, fontSize: 15, fontWeight: 900, textAlign: "center" }}>탐구에서 보기</button>
          )}
        </>
      );
    } else if (side) {
      const h = Math.min(58, Math.floor((H - TAB - 150) / Math.max(1, near.length)));
      id = "near";
      dock = (
        <>
          <T s={23} w={900}>{here?.name}</T><T s={14} w={800} c={SP.hi} style={{ marginTop: 8 }}>현재 위치</T>
          <div style={{ marginTop: 16 }}>
            {near.map((n) => { const c = needOf(n); return (
              <button key={n.key} type="button" onClick={() => on.pick(n.key)} aria-label={`${n.name}, 연료 ${c}칸`} style={{ ...plain, width: "100%", height: h, display: "flex", alignItems: "center", borderTop: `1px solid ${SP.soft}`, overflow: "hidden" }}>
                <Orb k={n.key} s={h < 50 ? 68 : 90} filter={n.seen ? "none" : "brightness(.7)"} style={{ margin: h < 50 ? "0 -12px" : "0 -22px" }} /><T s={15} w={900} style={{ marginLeft: 16 }}>{n.name}</T><Gap /><Cells n={c} of={c} col={view.fuel < c ? SP.red : VIO} w={6} h={10} />
              </button>
            ); })}
          </div>
        </>
      );
    }
  }

  if (tab === "atlas") {
    const cur = byKey[atlasSel] || here || view.nodes[0], known = cur.seen || cur.open, isHere = cur.key === view.at, cell = tiny ? 34 : low ? 44 : 54, sz = b.h < 250 ? 270 : b.h >= 480 && b.w >= 480 ? 540 : 405;
    const status = isHere ? ["현재 위치", SP.hi] : cur.seen ? ["도착 완료", SP.hi] : cur.lock ? ["미개방 지역", SUB] : cur.open ? ["도착 가능", SP.amber] : ["", ""];
    const firstOf = (n) => [n.first?.xp > 0 && `XP ${n.first.xp.toLocaleString()}`, n.first?.point > 0 && `빙옥 ${n.first.point.toLocaleString()}`, ...(n.first?.items || []).map((it) => `${it.itemName || "아이템"}${it.days ? ` ${it.days}일` : ""}`)].filter(Boolean);
    minH = low ? 292 : 336;
    sky = b.h > 90 && <Orb key={cur.key} k={cur.key} s={sz} move={!calm} filter={known ? "none" : "brightness(.45)"} style={{ position: "absolute", left: Math.round(b.cx - sz / 2), top: Math.round(b.cy - sz / 2) }} />;
    dock = (
      <>
        <Row style={{ flexWrap: "wrap", gap: "4px 10px", minHeight: 36 }}>
          <T s={23} w={900}>{nameOf(cur)}</T>{status[0] && <T s={14} w={800} c={status[1]}>{status[0]}</T>}<Gap />
          {!isHere && !tr && <button type="button" onClick={() => on.showMap(cur)} style={{ ...plain, height: 36, padding: "0 13px", border: "1px solid rgba(127,233,255,.42)", color: SP.text, fontSize: 13, fontWeight: 900, whiteSpace: "nowrap" }}>지도에서 보기</button>}
        </Row>
        {/* 어느 지역을 골라도 판 높이가 같다 — 가장 긴 지역만큼(Hold). 판이 커졌다 줄면 위 행성까지 밀렸다(2027-01-01) */}
        <div style={{ flexShrink: 0 }}>
          <Hold list={view.nodes} cur={cur.key} render={(n) => {
            const t = n.seen || n.open ? traitOf(n.key, R) : null, first = firstOf(n);
            return (
              <div style={{ display: "flow-root" }}>
                {n.seen && EXPLORE_STORY[n.key] && <p style={{ marginTop: 8, fontSize: 14, lineHeight: tiny ? 1.5 : 1.6, fontWeight: 600, color: "#c6d3f2", wordBreak: "keep-all" }}>{storyText(n.key)}</p>}
                {t?.name && <Eff a={t.name} b={t.text} m={10} />}
                {first.length > 0 && <Eff a="첫 도착" b={first.join("  ")} />}
                {n.event && <Eff a="주간 사건" b="발생 가능" col={VIO} />}
              </div>
            );
          }} />
        </div>
        <i style={{ flex: 1, minHeight: 12 }} />
        <div role="listbox" aria-label="행성" style={{ flexShrink: 0, display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", rowGap: 4 }}>
          {view.nodes.map((n) => {
            const pick = n.key === cur.key, k2 = n.seen || n.open;
            return <button key={n.key} type="button" role="option" aria-selected={pick} aria-label={k2 ? n.name : "미확인 지역"} onClick={() => { if (!pick) { sfx.pick(); on.atlasPick(n.key); } }} style={{ ...plain, height: cell, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", background: pick ? "rgba(127,233,255,.12)" : "transparent", boxShadow: pick ? `inset 0 -2px ${SP.hi}` : "none" }}><Orb k={n.key} s={tiny ? 58 : low ? 72 : 90} filter={k2 ? "none" : "brightness(.4)"} /></button>;
          })}
        </div>
      </>
    );
  }

  if (tab === "log" && logSub === "log") {
    const st = view.stats || {}, order = (Array.isArray(view.order) ? view.order : view.nodes.filter((n) => n.seen).map((n) => n.key)).slice(0, total), log = view.log || [];
    const recs = (view.records || []).filter((r) => r.need >= 1 && r.need <= total), next = recs.find((r) => !r.done)?.need;
    const rows = recs.length ? recs.map((r) => ({ ...r })) : [4, 8, 12].filter((n) => n <= total).map((need) => ({ need, items: [] }));
    if (rows[rows.length - 1]?.need < total) rows.push({ need: total, items: [], plain: true });
    const rh = Math.min(150, (b.h - 12) / rows.length), top = b.y0 + (b.h - rh * rows.length) / 2 + 2, tw = Math.round(clamp(b.w * 0.27, 98, 200)), rx = b.w - tw - 14;
    sky = b.h > 100 && rows.map((r, i) => {
      const from = i ? rows[i - 1].need : 0, per = r.need - from, gap = (rx - 34) / per, S = Math.floor(Math.min(side || b.w >= 600 ? 135 : 108, rh * 1.25, gap * 1.95)), y = top + rh * (i + 0.5) + 10, x0 = 34 + gap * 0.42, gone = clamp(order.length - from, 0, per), list = r.items || [];
      const names = list.map((it) => prizeOf(it, view.rewardItems)), ah = Math.max(20, Math.min(tw * 0.8, rh - 14 - names.length * 17)), aw = Math.floor((tw - 8 * Math.max(0, list.length - 1)) / Math.max(1, list.length));
      return (
        <div key={r.need}>
          <i aria-hidden style={{ position: "absolute", left: x0, top: y - 1, width: (list.length ? rx - 4 : x0 + gap * (per - 1)) - x0, height: 2, background: "rgba(127,233,255,.2)" }} />
          {gone > 0 && <i aria-hidden style={{ position: "absolute", left: x0, top: y - 1, width: gone >= per && list.length ? rx - x0 - 4 : gap * (gone - 1), height: 2, background: SP.hi }} />}
          {Array.from({ length: per }, (_, j) => { const k = order[from + j], x = x0 + gap * j; return k ? <Orb key={j} k={k} s={S} style={{ position: "absolute", left: Math.round(x - S / 2), top: Math.round(y - S / 2) }} /> : <i key={j} aria-hidden style={{ position: "absolute", left: x - 6, top: y - 6, width: 12, height: 12, background: "#39427a", transform: "rotate(45deg)" }} />; })}
          {!r.plain && <div style={{ position: "absolute", left: 20, top: y - 8 - Math.min(rh * 0.5, 52), display: "flex", alignItems: "baseline", gap: 6 }}><T s={14} w={900} c={r.done || r.need === next ? "#fff" : SP.text}>{r.need}곳</T>{(r.done || r.need === next) && <T s={12} w={900} c={r.done ? SP.hi : SP.amber}>{r.done ? "받음" : `${r.need - view.count}곳 남음`}</T>}</div>}
          {list.length > 0 && (
            <div style={{ position: "absolute", left: rx, top: y - 10 - rh / 2, width: tw, height: rh, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4 }}>
              <span style={{ flexShrink: 0, display: "flex", gap: 8 }}>{list.map((it, j) => <RewardArt key={j} r={it} item={view.rewardItems?.[it.itemId]} w={aw} h={Math.round(view.rewardItems?.[it.itemId]?.cosmetic?.bar ? Math.min(30, ah) : ah)} who={who} />)}</span>
              <span style={{ flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center" }}>{names.map(([x, c], j) => <T key={j} s={13} w={900} c={c} style={{ lineHeight: "16px", whiteSpace: "normal", textAlign: "center", wordBreak: "keep-all" }}>{x}</T>)}</span>
            </div>
          )}
        </div>
      );
    });
    const stat = (l, v, u = "") => <div key={l}><T s={12} c={SUB} style={{ display: "block", lineHeight: "16px" }}>{l}</T><span style={{ display: "block", marginTop: 2, whiteSpace: "nowrap" }}><T s={16} w={900}>{v}</T>{u && <T s={12} c={SUB} style={{ marginLeft: 2 }}>{u}</T>}</span></div>;
    const rowW = (L.wide ? 560 : PW - 42) - 54 - 86, lines = log.map((e) => ({ e, title: e.k === "depart" || e.k === "hyper" ? e.to : e.node, det: e.k === "depart" || e.k === "hyper" ? [`${e.mode === "hyper" ? "초고속 " : e.mode === "warp" ? "연습 " : ""}${fmtDur(e.ms)}`] : (e.k === "scan" && e.text ? [e.text] : [e.k !== "event" && e.text, ...(e.rewards || [])]).filter(Boolean) }));
    const long = lines.some((x) => x.det.reduce((w, d) => w + [...String(d)].reduce((q, c) => q + (/[가-힣]/.test(c) ? 11.6 : 7), 0) + 8, 0) > rowW), rowH = long ? 62 : 46;
    const per = Math.max(1, side ? Math.floor((H - 50 - TAB - (tiny ? 214 : 224)) / rowH) : low ? 1 : H > 800 ? 4 : 2), pages = Math.max(1, Math.ceil(lines.length / per)), at = Math.min(logAt, pages - 1);
    const arrow = (d, label, offA) => <button type="button" aria-label={label} disabled={offA} onClick={() => { sfx.pick(); setLogAt(at + d); }} style={{ ...plain, width: 36, height: 32, display: "flex", alignItems: "center", justifyContent: "center", color: offA ? SEG_OFF : "#fff", cursor: offA ? "default" : "pointer" }}><Ico s={18} w={2.4}><path d={d < 0 ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} /></Ico></button>;
    dock = (
      <>
        <Row><T s={14} c={SUB}>받은 XP</T><Gap /><T s={24} w={900} c={SP.amber}>{(st.xp || 0).toLocaleString()}</T></Row>
        <div style={{ flexShrink: 0, marginTop: 12, display: "grid", gridTemplateColumns: `repeat(${side ? 3 : 5}, auto)`, justifyContent: "space-between", gap: "12px 8px" }}>
          {stat("항행", (st.moves || 0).toLocaleString(), "회")}{stat("탐사", (st.scans || 0).toLocaleString(), "회")}{stat("보너스", (st.bonusHits || 0).toLocaleString(), "회")}{stat("사건", (st.events || 0).toLocaleString(), "회")}{stat("쓴 연료", (st.fuelUsed || 0).toLocaleString(), "칸")}{side && stat("항행 시간", st.travelMs ? fmtDur(st.travelMs) : "0분")}
        </div>
        <Row style={{ marginTop: tiny || low ? 8 : 14, height: 32 }}><T s={14} w={900} c={SP.text}>최근 기록</T><Gap />{pages > 1 && <span style={{ display: "flex", alignItems: "center", marginRight: -9 }}>{arrow(-1, "앞 기록", at === 0)}<T s={13} w={800} c={SUB} style={{ minWidth: 38, textAlign: "center" }}>{at + 1} / {pages}</T>{arrow(1, "다음 기록", at === pages - 1)}</span>}</Row>
        <div style={{ flexShrink: 0, height: per * rowH }}>
          {!lines.length && <T s={13} w={800} c={DIM} style={{ display: "block", marginTop: 8 }}>기록 없음</T>}
          {lines.slice(at * per, at * per + per).map(({ e, title, det }, i) => {
            const [kn, kc] = KIND[e.k] || ["기록", SUB];
            return (
              <div key={at * per + i} style={{ height: rowH, boxSizing: "border-box", display: "flex", alignItems: "center", borderTop: `1px solid ${SP.soft}` }}>
                <T s={13} w={900} c={kc} style={{ width: 54, flexShrink: 0 }}>{kn}</T>
                <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}><T s={14} w={900} c={SP.text} style={{ lineHeight: "17px" }}>{title}</T>{det.length > 0 && <span style={{ display: "flex", flexWrap: "wrap", columnGap: 8 }}>{det.map((d, j) => <T key={j} s={12} c={SUB} style={{ lineHeight: "15px" }}>{d}</T>)}</span>}</span>
                <T s={12} c={SUB} style={{ marginLeft: 8 }}>{when(e.t)}</T>
              </div>
            );
          })}
        </div>
      </>
    );
    id = "log";
  }

  if (tab === "log" && logSub === "lv") {
    const n = view.nodes, rows = Math.ceil(n.length / 4), rh = (b.h - 8) / rows, cw = b.w / 4, D = Math.max(40, Math.min(108, rh - 46, cw - 16)), c = D / 2, r = c - 4, S = Math.round(D * 1.18), lv5 = n.filter((x) => x.seen && lvOf(x.key) >= MASTERY_MAX).length;
    const pt = (d) => [c + r * Math.cos((d * Math.PI) / 180), c + r * Math.sin((d * Math.PI) / 180)].map((v) => v.toFixed(1)).join(" ");
    sky = b.h > 100 && n.map((x, i) => {
      const X = cw * ((i % 4) + 0.5), Y = b.y0 + 6 + rh * (Math.floor(i / 4) + 0.5) - 18, lv = x.seen ? lvOf(x.key) : 0, nx = masteryNeedsOf(x.key, R)[lv], fs = cw < 84 ? 12 : 13;
      return (
        <div key={x.key}>
          <Orb k={x.key} s={S} filter={x.seen ? "none" : "brightness(.35)"} style={{ position: "absolute", left: Math.round(X - S / 2), top: Math.round(Y - S / 2) }} />
          <svg aria-hidden width={D} height={D} style={{ position: "absolute", left: X - c, top: Y - c }}>{Array.from({ length: MASTERY_MAX }, (_, j) => <path key={j} d={`M${pt(-84 + j * 72)}A${r} ${r} 0 0 1 ${pt(-24 + j * 72)}`} fill="none" strokeWidth="5" stroke={j < lv ? (lv >= MASTERY_MAX ? SP.amber : SP.hi) : "rgba(127,233,255,.17)"} />)}</svg>
          <div style={{ position: "absolute", left: X - 55, top: Y + c + 5, width: 110, display: "flex", flexDirection: "column", alignItems: "center" }}>
            <T s={fs} w={900} c={x.seen ? "#fff" : DIM} style={{ lineHeight: "17px" }}>{x.seen ? x.name : "???"}</T>
            {x.seen && <span style={{ display: "flex", gap: 6 }}><T s={13} w={900} c={lv >= MASTERY_MAX ? SP.amber : SP.hi} style={{ lineHeight: "17px" }}>Lv.{lv}</T>{nx && <T s={12} c={SUB} style={{ lineHeight: "17px" }}>{view.scanN?.[x.key] || 0} / {nx}</T>}</span>}
          </div>
        </div>
      );
    });
    const all = (view.masteryDone || []).includes("*all");
    const half = (lab, list, note, i) => (
      <div key={lab} style={{ ...(i || side ? { flex: "1 1 0", minWidth: 0 } : { flexShrink: 0 }), ...(!side && i ? { borderLeft: `1px solid ${SP.soft}`, paddingLeft: 16 } : null) }}>
        <Row><T s={13} w={800} c={SUB}>{lab}</T>{note && <><Gap /><T s={13} w={900} c={SP.hi}>{note}</T></>}</Row>
        <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: !side && SW < 388 ? 5 : 8 }}>
          {list.map((it, j) => <RewardArt key={j} r={it} item={view.rewardItems?.[it.itemId]} w={!side && SW < 388 ? 28 : it.kind === "item" ? 38 : 40} h={!side && SW < 388 ? 40 : 46} who={who} />)}
          <span style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 2, marginLeft: 4 }}>{list.length ? list.map((it, j) => { const [x, col] = prizeOf(it, view.rewardItems); return <T key={j} s={15} w={900} c={col} style={{ lineHeight: "20px", whiteSpace: "normal", wordBreak: "keep-all" }}>{x}</T>; }) : <T s={14} w={900} c={DIM}>보상 없음</T>}</span>
        </div>
      </div>
    );
    dock = <div style={{ display: "flex", ...(side ? { flexDirection: "column", gap: 22 } : { gap: 16 }) }}>{half(`행성마다 Lv.${MASTERY_MAX}`, view.masteryItems?.each || [], "", 0)}{half(`모든 행성 Lv.${MASTERY_MAX}`, view.masteryItems?.all || [], all ? "받음" : `${lv5} / ${total}`, 1)}</div>;
    id = "lv";
  }

  if (tab === "log" && logSub === "ch") {
    const frags = view.frags || [], full = frags.length >= total, pick = fragPick === "*final" && full ? "*final" : fragPick && frags.includes(fragPick) ? fragPick : full ? "*final" : frags[frags.length - 1] || null, fin = pick === "*final";
    const idx = pick && !fin ? view.nodes.findIndex((n) => n.key === pick) + 1 : 0, ch = fin ? "??" : idx ? String(idx).padStart(2, "0") : "--", sc = b.h < 250 || b.w < 340 ? 2 : 3, rw = RADIO_W * sc, tw = Math.min(fin ? 300 : 230, b.w - rw - 52), prize = view.fragReward || [];
    const go = (k) => { if (k !== pick) { sfx.pick(); on.frag(k); } };
    sky = b.h > 100 && (
      <div style={{ position: "absolute", left: 0, top: b.y0, width: b.w, height: b.h, display: "flex", alignItems: "center", justifyContent: "center", gap: 20 }}>
        <ExploreRadio ch={ch} quiet={!pick} scale={sc} style={{ flexShrink: 0 }} />
        <div style={{ width: tw }}>
          <T s={26} w={900} c={pick ? SP.amber : DIM} style={{ display: "block", lineHeight: 1 }}>CH {ch}</T>
          <T s={pick ? 17 : 14} w={900} c={pick ? "#fff" : DIM} style={{ display: "block", marginTop: 10 }}>{fin ? EXPLORE_FINALE.title : pick ? byKey[pick]?.name || NODE_NAME[pick] : "받은 교신 없음"}</T>
          {pick && <div style={{ marginTop: 12, fontSize: fin && b.h < 250 ? 13 : 15, lineHeight: 1.6, fontWeight: 700, color: SP.text, wordBreak: "keep-all" }}>{fin ? EXPLORE_FINALE.lines.map((l, i) => <p key={i} style={{ marginTop: i ? 3 : 0 }}>{l}</p>) : EXPLORE_FRAGS[pick]}</div>}
        </div>
      </div>
    );
    dock = (
      <>
        <div style={{ flexShrink: 0, display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 6 }}>
          {view.nodes.map((n, i) => {
            const got = frags.includes(n.key), me = n.key === pick, box = { height: 44, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", gap: 4, overflow: "hidden", border: `${me ? 2 : 1}px solid ${me ? SP.amber : got ? "rgba(127,233,255,.4)" : "rgba(127,233,255,.12)"}` };
            const inner = <><Orb k={n.key} s={tiny ? 40 : 54} filter={got ? "none" : "brightness(.35)"} style={{ margin: tiny ? "-2px -9px" : "-6px -8px" }} /><T s={15} w={900} c={me ? SP.amber : got ? "#fff" : DIM}>{String(i + 1).padStart(2, "0")}</T></>;
            return got ? <button key={n.key} type="button" aria-pressed={me} aria-label={`CH ${i + 1} ${n.name}`} onClick={() => go(n.key)} style={{ ...plain, ...box }}>{inner}</button> : <div key={n.key} style={box}>{inner}</div>;
          })}
        </div>
        {full ? (
          <button type="button" aria-pressed={fin} onClick={() => go("*final")} style={{ ...plain, flexShrink: 0, width: "100%", height: 40, marginTop: 10, padding: "0 12px", boxSizing: "border-box", display: "flex", alignItems: "center", border: `${fin ? 2 : 1}px solid ${fin ? SP.amber : "rgba(127,233,255,.4)"}` }}><T s={14} w={900} c={fin ? SP.amber : "#fff"}>{EXPLORE_FINALE.title}</T></button>
        ) : <Row style={{ marginTop: 14 }}><T s={14} w={800} c={DIM}>{EXPLORE_FINALE.title}</T><Gap /><T s={14} w={900} c={SUB}>{frags.length} / {total}</T></Row>}
        {prize.length > 0 && <Row style={{ marginTop: 9, flexWrap: "wrap", gap: "2px 12px" }}><T s={14} w={800} c={SUB}>열두 조각 보상</T><Gap /><span style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", columnGap: 10 }}>{prize.map((x) => <T key={x} s={tiny ? 14 : 15} w={900} c={SP.amber}>{x}</T>)}{view.fragsDone && <T s={14} w={800} c={SUB}>받음</T>}</span></Row>}
        <button type="button" onClick={on.prologue} style={{ ...plain, alignSelf: "flex-start", height: 32, marginTop: 6, marginBottom: -8, color: SUB, fontSize: 13, fontWeight: 800 }}>프롤로그 다시 보기</button>
      </>
    );
    id = "ch";
  }

  const tabs = TABS.map((t) => {
    const cur = tab === t.k, dis = (t.k === "orbit" && !!tr) || flying;
    return (
      <button key={t.k} type="button" role="tab" aria-selected={cur} aria-disabled={dis || undefined} aria-label={t.l} onClick={() => on.tab(t.k)} className="explore-tab" style={{ flex: "1 1 0", minWidth: 0, padding: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, background: "transparent", color: cur ? "#fff" : "#7887b3", border: 0, outline: "none", opacity: dis && !cur ? 0.4 : 1, cursor: cur || dis ? "default" : "pointer" }}>
        <TabIcon k={t.k} on={cur} />
        <span style={{ fontSize: 12, lineHeight: "14px", fontWeight: cur ? 900 : 700, color: cur ? "#fff" : "#8c9bc6" }}>{t.l}</span>
      </button>
    );
  });
  return (
    <>
      <div style={{ position: "absolute", left: 0, top: 0, width: SW, height: H, overflow: "hidden", background: tab === "map" ? undefined : "transparent" }}>{sky}</div>
      <Dock L={L} id={id} minH={minH} calm={calm} onH={setDockH} tabs={tabs}>{dock}</Dock>
    </>
  );
}

// 기록 쪽 셋 — 위 줄 왼쪽에
export function LogSubs({ L, sub, onSub }) {
  const s = L.SW < 388 ? 15 : 16;
  return (
    <div role="tablist" aria-label="기록 쪽" style={{ display: "flex", gap: L.SW < 388 ? 16 : 20 }}>
      {[["log", "항해 일지"], ["lv", "탐사 레벨"], ["ch", "교신"]].map(([k, l]) => {
        const on = sub === k;
        // 굵기가 바뀌어도 옆 칸이 안 밀리게 굵은 글자 폭을 잡아 둔다
        return <button key={k} type="button" role="tab" aria-selected={on} onClick={() => { if (!on) { sfx.pick(); onSub(k); } }} style={{ ...plain, height: 44, display: "grid", alignItems: "center", boxShadow: on ? `inset 0 -2px ${SP.hi}` : "none", cursor: on ? "default" : "pointer" }}><T s={s} w={900} style={{ gridArea: "1 / 1", visibility: "hidden" }}>{l}</T><T s={s} w={on ? 900 : 700} c={on ? "#fff" : SUB} style={{ gridArea: "1 / 1", textAlign: "center" }}>{l}</T></button>;
      })}
    </div>
  );
}
