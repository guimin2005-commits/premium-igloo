"use client";

// 📌 2026-12-20 시즌 패스 창 리뉴얼(운영자 "화면부터 만들어") — 시안 .claude/mockups/pass-renewal/s3b.html 그대로 옮김.
//    위: 시즌 하늘 + 「시즌 패스 N일 남음」 + TOTALITY 글자 | 왼쪽 단계 · 패스 경험치 · 업그레이드 단추 | 가운데 고른 보상 3D(떠다님 · 기울기 · 끌어서 한 바퀴 · 뒷면 로고) | 오른쪽 이름 · 등급
//    아래: 보상 한 줄(단계마다 무료 → 패스, 카드 한 장 = 보상 하나) + 단계 줄(마름모 · 번호). 표시는 오른쪽 위 삼각(받음 크림 · 방금 받음 금색 · 잠김 잉크 + 자물쇠)
//    열면 받을 보상을 저절로 받는다(「보상 N개 수령」) · 지난번 본 자리에서 차오름. 업그레이드는 큰 그림 결제창(약관 동의 뒤에만 단추가 켜진다)
//    ⚠ 단계 진행은 아직 시즌 XP(패스 경험치 규칙은 따로 정한 뒤 바꾼다). 판정은 서버가 다시 한다 — 여기선 서버가 준 상태만 그린다
//    PC 는 1100 × 800 판을 창 크기에 맞춰 통째로 줄인다(zoom · 창 안 스크롤 없음), 폰(640 미만)은 아래에서 올라오는 판(세로 칸 나눔)
import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import ItemIcon from "../components/ItemIcon";
import { ICON_PATHS } from "../components/Icons";
import AvatarFrame, { frameSizeOf } from "../components/AvatarFrame";
import { barStyleOfKey, EcBar, GhostTrailBar, CloverVineBar } from "../components/SceneBack";
import { ProfileCardPreview, Avatar, whoOf, useTodayXp } from "../arctic/CosmeticPreview";
import { passCosmeticOf, passKindOf, passShortName, passDays } from "./PassPreview";
import { CURRENCY_PIXEL } from "@/lib/currencyIcons";
import { isOutSkin } from "@/lib/cardSkins/outKeys";
import { relicOut } from "@/lib/relic/meta";
import { rarityOf } from "@/lib/rarity";
import { itemTypeColor } from "@/lib/items";
import { xpToPoint } from "@/lib/pointRate";
import { PASS_XP, passGainOf } from "@/lib/passXp";
import { usePresence, useHeld, useCountTo, useFocusTrap, OUT_ANIM, OUT_DOWN } from "../components/usePresence";
import { useStageFit } from "../components/InventoryWindow";
import { HubHold } from "../components/HubNav";

// 시즌 그림 — 시즌 배너(public/banners/season<N>-pass-*.png)에서 제목을 뗀 하늘 · 제목 글자(· 일식). 없는 시즌은 짙은 하늘 + 시즌 이름 글자
//    뗀 도구 .claude/mockups/pass-renewal/s3-art.mjs · s2-art2.mjs
const SEASON_ART = {
  // 시즌 2 하늘은 밝은 노을이라 어둡게 깔고(글자가 읽히게) 섬이 글자 뒤에 오지 않게 자리를 옮긴다
  2: { sky: "/pass/s2/sky-pc.png", skyM: "/pass/s2/sky-m.png", wm: "/pass/s2/wordmark.png", top: "#2c2f80", dim: 0.5, pc: { size: "1800px 450px", pos: "-410px bottom" }, m: { pos: "-100px calc(100% + 56px)", dim: 0.45 } },
  3: { sky: "/pass/s3/sky-pc.png", skyM: "/pass/s3/sky-m.png", ecl: "/pass/s3/ecl-pc.png", wm: "/pass/s3/totality.png", back: "/pass/s3/card-back.png", card: "/pass/s3/card.png" }, // back(3D 뒷면) · card(업그레이드 표시)는 같은 그림 — .claude/mockups/pass-done/passcard.mjs
};
const CARD = { pc: { w: 112, gap: 8, tg: 26, pad: 8 }, m: { w: 92, gap: 8, tg: 18, pad: 16 } };
const MONEY = { xp: "XP", point: "빙옥", fuel: "연료", tank: "연료 탱크" };
const TONE = { epic: "epic", legendary: "legendary", mythic: "mythic", relic: "relic" };
// 3D 뒷면 테 색 · 설명 줄 등급 글자 색(어두운 바탕에서 읽히게 영웅 · 신화는 밝게)
const RIM = { epic: "#9b52f5", legendary: "#ffb020", mythic: "#ff5fb4", relic: "#3fe0d0" };
const RR_C = { epic: "#b98cff", mythic: "#ff5fb4" };
const fmt = (n) => (Number(n) || 0).toLocaleString();
// 하늘 칸 모양 — 시즌마다 크기 · 자리 · 어둡게(없으면 CSS 기본값)
const skyStyle = (art, pc) => {
  if (!art) return undefined;
  const o = (pc ? art.pc : art.m) || {};
  const dim = o.dim ?? art.dim;
  return {
    backgroundImage: `url(${pc ? art.sky : art.skyM})`,
    ...(art.top ? { backgroundColor: art.top } : null),
    ...(o.size ? { backgroundSize: o.size } : null),
    ...(o.pos ? { backgroundPosition: o.pos } : null),
    ...(dim ? { filter: `brightness(${dim})` } : null),
  };
};
// 폰 판 폭이 390 보다 넓으면(짧은 화면 · 폴드) 하늘(540 폭)을 그만큼 밀고, 540 을 넘으면 통째로 키운다 — 시즌마다 정한 크기 · 자리가 있으면 그것을 쓴다
const wideSkyM = (st, W, H = 0) => {
  if (!(W > 390) || st?.backgroundSize || st?.backgroundPosition) return st;
  // 펼친 폴드(H 를 준다) — 왼쪽 글자 뒤에 수정 그림이 오지 않게 조금 키워 오른쪽 끝에 맞춘다
  if (H) { const k = Math.max((W / 540) * 1.3, H / 360); return { ...st, backgroundSize: `${Math.ceil(540 * k)}px ${Math.ceil(360 * k)}px`, backgroundPosition: "right bottom" }; }
  const k = Math.max(1, W / 540);
  return { ...st, backgroundSize: `${Math.ceil(540 * k)}px ${Math.ceil(360 * k)}px`, backgroundPosition: `${-Math.round((Math.max(0, 540 - W) * 2) / 3)}px bottom` };
};
// 창이 1100 보다 넓거나 800 보다 길면(네 창이 같은 크기 — useStageFit) 하늘을 그만큼 밀고, 그림 폭(1600)을 넘으면 통째로 키운다
const wideSky = (st, { SW, ox, oy }) => {
  if (!ox && !oy) return st;
  const k = Math.max(1, SW / 1364), w = SW / k;
  return { ...st, right: "auto", width: w, height: (440 + oy) / k, backgroundPosition: `${Math.round((w - 1100) / 2) - (st?.backgroundPosition ? 410 : 368)}px ${st?.backgroundPosition ? "bottom" : `${Math.round((440 + oy) / k) - 400}px`}`, transform: k > 1 ? `scale(${k})` : undefined, transformOrigin: "0 0" };
};
const PRICE_UP = "시즌 패스 업그레이드";

const LOCK = <svg aria-hidden viewBox="0 0 12 14"><rect x="1.5" y="6" width="9" height="7" rx="1.5" fill="currentColor" /><path d="M3.6 6.2V4.6a2.4 2.4 0 014.8 0v1.6" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>;
const CHECK = <svg aria-hidden viewBox="0 0 12 12"><path d="M2 6.3l2.6 2.6L10 3.4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
// 업그레이드한 표시 — 도트 왕관(7 × 5)
const XMARK = <svg aria-hidden width="20" height="20" viewBox="0 0 20 20"><path d="M4 4l12 12M16 4L4 16" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>;
const ARROW_L = <svg aria-hidden width="14" height="22" viewBox="0 0 14 22"><path d="M11 3L3 11l8 8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const ARROW_R = <svg aria-hidden width="14" height="22" viewBox="0 0 14 22"><path d="M3 3l8 8-8 8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>;

// 화면 크기 — 창 배율 계산용
const subResize = (cb) => { window.addEventListener("resize", cb); return () => window.removeEventListener("resize", cb); };
const useViewport = () => {
  const s = useSyncExternalStore(subResize, () => `${window.innerWidth}x${window.innerHeight}`, () => "1440x900");
  const [w, h] = s.split("x").map(Number);
  return { w, h };
};
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// 도트 그림(rows · pal) — 같은 색 가로 줄을 rect 하나로
const Pixel = ({ art, size }) => {
  const W = art.rows[0].length, H = art.rows.length;
  const rects = [];
  art.rows.forEach((row, y) => {
    for (let x = 0; x < W;) {
      const ch = row[x];
      if (!art.pal[ch]) { x++; continue; }
      let e = x;
      while (e + 1 < W && row[e + 1] === ch) e++;
      rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={e - x + 1} height="1" fill={art.pal[ch]} />);
      x = e + 1;
    }
  });
  return <svg aria-hidden viewBox={`0 0 ${W} ${H}`} width={size} height={size} shapeRendering="crispEdges" style={{ display: "block" }}>{rects}</svg>;
};
// 보상 그림 — XP 번개 · 빙옥 · 연료 도트, 아이템은 등록 아이콘, 역할은 방패
const Art = ({ r, size }) => {
  if (r.kind === "xp") return <ItemIcon icon="art:xp-bolt" size={size} />;
  if (CURRENCY_PIXEL[r.kind]) return <Pixel art={CURRENCY_PIXEL[r.kind]} size={size} />;
  if (r.kind === "item") return <ItemIcon icon={r.icon} imageUrl={r.imageUrl} type={r.itemType} size={size} color={r.color || (r.itemType ? itemTypeColor(r.itemType) : undefined)} />;
  return (
    <svg aria-hidden viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" style={{ display: "block" }}>
      <path d={ICON_PATHS.shieldCheck} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};
// 카드 글자 — 재화는 수량 위 · 단위 아래, 그 밖은 짧은 이름 위 · 분류 아래
const textOf = (r) => {
  if (r.kind === "tank") return [`+${fmt(r.amount)}칸`, MONEY.tank];
  if (MONEY[r.kind]) return [fmt(r.amount), MONEY[r.kind]];
  if (r.kind === "role") return [r.roleName || r.short || r.label || "역할", "역할"];
  return [passShortName(r), kindOf(r)];
};
const nameOf = (r) => {
  if (r.kind === "tank") return `연료 탱크 +${fmt(r.amount)}칸`;
  if (MONEY[r.kind]) return `${fmt(r.amount)} ${MONEY[r.kind]}`;
  if (r.kind === "role") return r.roleName || r.short || r.label || "역할";
  return passShortName(r);
};
// 📌 유물(2026-12-24 운영자 "사건의 지평선은 그냥 아이템이 아니라 다양한 꾸미기 요소가 결합") — 실제 카드에 한 벌을 통째로 입혀 보여 주고, 색 넷을 눌러 본다
//    색마다 조각 모양도 달리해 고를 수 있는 모습이 보이게. 구성 목록은 적지 않는다(운영자 "너무 많아서 그래")
const relicLook = (core, n, icon) => ({ key: "horizon", core, frame: n, border: n, bg: n, bar: n, icon });
const RELIC_LOOKS = [
  { l: "보이드 바이올렛", c: "#a45cff", pick: relicLook("void", 1, 1) },
  { l: "순백", c: "#f2f2f7", pick: relicLook("white", 2, 2) },
  { l: "황금", c: "#f6b83c", pick: relicLook("gold", 3, 3) },
  { l: "벚꽃", c: "#ff8fb8", pick: relicLook("sakura", 1, 2) },
];
const kindOf = (r) => (r.relic ? "유물" : passKindOf(r));
// 좋은 보상 차례 — 꾸미기 → 아이템 → 역할 → 재화, 같은 급이면 높은 등급
const rankOf = (r) => (r.relic || passCosmeticOf(r) ? 0 : r.kind === "item" ? 1 : r.kind === "role" ? 2 : 3);
const rarityRankOf = (r) => (r.kind === "item" && r.rarity ? rarityOf(r.rarity).rank || 0 : 0);
const better = (a, b) => rankOf(a.r) - rankOf(b.r) || rarityRankOf(b.r) - rarityRankOf(a.r);

// 지금 진행 자리 — 넘은 마지막 단계 · 다음 단계까지 비율 · 단계 몫
const posOf = (tiers, progress) => {
  let ti = -1;
  tiers.forEach((t, i) => { if (progress >= t.need) ti = i; });
  const prev = ti >= 0 ? tiers[ti].need : 0;
  const next = tiers[ti + 1];
  const step = next ? Math.max(1, next.need - prev) : 0;
  return { ti, pct: next ? Math.max(0, Math.min(1, (progress - prev) / step)) : 1, step, cur: next ? Math.max(0, progress - prev) : 0 };
};

// 숫자 굴리기 — 이 칸만 다시 그린다
const Count = ({ value, ms = 600 }) => <>{fmt(useCountTo(Math.round(value), ms))}</>;

// ── 3D 상품 ──────────────────────────────────────────────────────────────
// 카드 뒷면 — 등급 색 테 · 도트 별 무늬 · 가운데 로고(운영자 "로고만 뒷면에")
// 뒷면 그림(art.back)이 있는 시즌은 그 그림 한 장(2026-12-30 운영자 "3d의 카드 뒤편 디자인이 너무 좀 못생겨서" — .claude/mockups/season3/cardback.mjs), 없으면 무늬 + 시즌 글자
const CardBack = ({ rc, bw, logo, back }) => back ? <div className="pw-cbk art" style={{ backgroundImage: `url(${back})` }}></div> : (
  <div className="pw-cbk" style={{ "--rc": rc, "--bw": `${bw}px` }}>
    <i className="pat"></i><i className="ln"></i><span className="lgc">{logo}</span>
  </div>
);
// 조각(테두리 · 레벨바 · 그림) — 앞 + 어둡게 겹친 두께 + 뒷판(모양은 좌우 뒤집어 맞추고 로고는 바로 읽히게)
const layersOf = (depth) => { const n = Math.max(1, Math.floor((depth - 0.01) / 0.75)); return Array.from({ length: n }, (_, i) => n - i); }; // 0.75px 마다 한 층, 먼 층부터
const Piece = ({ content, nat, natH, s, back, th, rot }) => {
  const box = (k) => <div key={k} style={{ position: "absolute", left: 0, top: 0, width: nat, height: natH, transform: s === 1 ? undefined : `scale(${s})`, transformOrigin: "0 0" }}>{content}</div>;
  return (
    <div className="pw-slab pz" style={{ transform: rot }}>
      {layersOf(6 * th).map((i) => <div key={i} className="pw-ly" style={{ transform: `translateZ(-${(i * 0.75).toFixed(2)}px)` }}>{box("b")}</div>)}
      <div className="pw-pf">{box("f")}</div>
      <div className="pw-pb" style={{ transform: `translateZ(-${6 * th}px) rotateY(180deg)` }}><div className="pw-sil">{box("s")}</div>{back}</div>
    </div>
  );
};
// 카드 꾸미기(테두리 · 배경) — 실제 프로필 카드(360 폭)를 판에 얹어 두께 · 뒷면까지. out: 카드 밖으로 나오는 테두리(outKeys) — 앞면이 자르지 않는다(카드가 배경을 스스로 둥글게 자른다)
//    cut: 유물 테두리가 카드 안으로도 휘는 만큼(px) 뒤 두께 · 뒷면을 줄인다(휜 자리에 보라 두께가 비치지 않게)
const CardSlab = ({ pc, W, H, rc, logo, back, out = false, cut = 0, children }) => {
  const inRef = useRef(null);
  const [nh, setNh] = useState(0);
  useLayoutEffect(() => {
    const el = inRef.current;
    if (!el) return undefined;
    const f = () => setNh(el.offsetHeight || 0);
    f();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(f);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const h = pc ? 400 : Math.max(80, H - 14);
  const s = nh ? h / nh : 0;
  const w = 360 * (s || 0.5), x = (W - w) / 2, y = pc ? 8 : 4;
  const depth = pc ? 2 : 1.2, rad = 24 * (s || 0.5), ins = cut ? cut * (s || 0.5) : undefined;
  return (
    <>
      <div className="pw-shadow" style={{ left: x + w * 0.12, width: w * 0.84, top: y + h + (pc ? 18 : 10), height: pc ? 16 : 10 }}></div>
      <div className="pw-flt">
        <div className="pw-st3" style={{ left: x, top: y, width: w, height: h, visibility: s ? "visible" : "hidden" }}>
          <div className="pw-slab" style={{ borderRadius: rad, transform: "translateY(-6px) rotateY(calc(-20deg + var(--ry) + var(--sp))) rotateX(calc(7deg + var(--rx))) rotateZ(-1.5deg)" }}>
            {layersOf(9 * depth).map((n) => <div key={n} className={`pw-edge ${n * 0.75 > 6 * depth ? "d" : ""}`} style={{ inset: ins, borderRadius: rad, transform: `translateZ(-${(n * 0.75).toFixed(2)}px)` }}></div>)}
            <div className="pw-face" style={{ borderRadius: rad, overflow: out ? "visible" : undefined }}>
              <div ref={inRef} style={{ width: 360, transform: `scale(${s || 0.5})`, transformOrigin: "0 0" }}>{children}</div>
            </div>
            <div className="pw-face" style={{ inset: ins, borderRadius: rad, transform: `translateZ(-${9 * depth}px) rotateY(180deg)` }}>
              <CardBack rc={rc} bw={pc ? 7 : 4} logo={logo} back={back} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
// 레벨바 하나만(카드 없이) — 304 × 40 칸 가운데
const BarAlone = ({ bar }) => {
  const k = barStyleOfKey(bar || "");
  const el = k === "ghostTrail" ? <div style={{ marginLeft: 12 }}><GhostTrailBar pct={64} /></div>
    : k === "cloverVine" ? <CloverVineBar pct={64} />
    : String(k).startsWith("ec") ? <EcBar kind={k} pct={64} />
    : <div style={{ height: 10, borderRadius: 5, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}><div style={{ width: "64%", height: "100%", borderRadius: 5, background: "#e91e3f" }}></div></div>;
  return <div style={{ width: 304, height: 40, display: "flex", alignItems: "center" }}><div style={{ width: "100%" }}>{el}</div></div>;
};

// 고른 보상 그리기 — W × H 칸 안(PC 400 × 440, 폰 310 × 남은 키)
const Showcase = memo(function Showcase({ r, pc, W, H, who, logo, back: cardBack, look = 0 }) {
  const cos = passCosmeticOf(r);
  const rc = RIM[r.rarity] || "#f2b544";
  if (r.relic) {
    return (
      <CardSlab pc={pc} W={W} H={H} rc={rc} logo={logo} back={cardBack} out={relicOut(RELIC_LOOKS[look].pick)} cut={relicOut(RELIC_LOOKS[look].pick) ? 10 : 0}>
        <ProfileCardPreview who={who} skin="" relic={RELIC_LOOKS[look].pick} />
      </CardSlab>
    );
  }
  if (cos && (cos.skin || cos.scene)) {
    return (
      <CardSlab pc={pc} W={W} H={H} rc={rc} logo={logo} back={cardBack} out={isOutSkin(cos.skin)}>
        <ProfileCardPreview who={who} skin={cos.skin || ""} scene={cos.scene || ""} bar={cos.bar || undefined} frame={cos.frame || ""} />
      </CardSlab>
    );
  }
  if (cos && (cos.frame || cos.bar)) {
    const fr = !!cos.frame;
    const fs = frameSizeOf(68);
    const nat = fr ? fs : 304, natH = fr ? fs : 40;
    const tw = fr ? (pc ? 280 : Math.min(160, H - 30)) : (pc ? 360 : 300);
    const s = tw / nat, w = tw, h = natH * s;
    const top = (H - h) / 2 - (pc ? 16 : 6);
    const content = fr ? (
      <div style={{ position: "relative", width: fs, height: fs }}>
        <span style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)" }}><Avatar who={who} px={68} text="text-2xl" /></span>
        <AvatarFrame frame={cos.frame} px={68} />
      </div>
    ) : <BarAlone bar={cos.bar} />;
    const back = fr ? <><i className="pw-plate"></i><span className="lg" style={{ width: "40%" }}>{logo}</span></> : <span className="lg" style={{ width: "36%" }}>{logo}</span>;
    return (
      <>
        <div className="pw-shadow" style={{ left: (W - w * 0.8) / 2, width: w * 0.8, top: top + h + (pc ? 26 : 14), height: pc ? 16 : 10 }}></div>
        <div className="pw-flt">
          <div className="pw-st3" style={{ left: (W - w) / 2, top, width: w, height: h }}>
            <Piece content={content} nat={nat} natH={natH} s={s} back={back} th={pc ? 1.6 : 1} rot={`translateY(-6px) rotateY(calc(-16deg + var(--ry) + var(--sp))) rotateX(calc(${fr ? 8 : 14}deg + var(--rx)))`} />
          </div>
        </div>
      </>
    );
  }
  // 배지 · 아이템 · 재화 · 역할 — 그림만 크게(뒷면은 같은 모양 어둡게)
  const s = pc ? 176 : Math.max(64, Math.min(112, Math.round(H * 0.62)));
  return (
    <>
      <div className="pw-shadow" style={{ left: (W - s * 0.8) / 2, width: s * 0.8, top: (H + s) / 2 + (pc ? 6 : 2), height: pc ? 16 : 10 }}></div>
      <div className="pw-flt">
        <div className="pw-st3" style={{ left: (W - s) / 2, top: (H - s) / 2 - (pc ? 12 : 6), width: s, height: s, color: "#fff4dc" }}>
          <Piece content={<Art r={r} size={s} />} nat={s} natH={s} s={1} back={null} th={pc ? 2 : 1.4} rot="rotateY(calc(var(--ry) + var(--sp))) rotateX(var(--rx))" />
        </div>
      </div>
    </>
  );
});

// 상품 칸 — 마우스를 올린 쪽으로 기울고, 누른 채 끌면 돈다(놓으면 가까운 앞면으로)
const Show = ({ className, style, children }) => {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let drag = null, sp = 0;
    const set = (k, v) => el.style.setProperty(k, v);
    const look = (px, py) => { set("--ry", `${(px * 30).toFixed(2)}deg`); set("--rx", `${(-py * 18).toFixed(2)}deg`); };
    const down = (e) => {
      if (e.button > 0) return;
      drag = { x: e.clientX, sp };
      el.setPointerCapture?.(e.pointerId);
      el.classList.add("drag");
      look(0, 0);
    };
    const move = (e) => {
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      if (drag) { sp = drag.sp + (e.clientX - drag.x) * (360 / r.width) * 1.2; set("--sp", `${sp.toFixed(2)}deg`); }
      else if (e.pointerType === "mouse") look(((e.clientX - r.left) / r.width - 0.5) * 2, ((e.clientY - r.top) / r.height - 0.5) * 2);
    };
    const up = () => {
      if (!drag) return;
      drag = null;
      el.classList.remove("drag");
      sp = Math.round(sp / 360) * 360;
      set("--sp", `${sp}deg`);
    };
    const leave = () => { if (!drag) look(0, 0); };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", leave);
    };
  }, []);
  return <div ref={ref} aria-hidden className={`pw-show ${className || ""}`} style={style}>{children}</div>;
};

// 아이템 효과 문구(lib/seasonPass → lib/itemEffects effectDisplayOf) — 꾸미기는 자동 문장이 없고, 관리자가 직접 쓴 문구는 그대로
const fxOf = (r) => (r?.kind === "item" && Array.isArray(r.effectLines) && (r.effectCustom || !r.isCosmetic) ? r.effectLines.filter(Boolean) : []);
// 고른 보상 이름 · 등급 줄 · 효과
const Desc = ({ r, style, look = 0, onLook }) => {
  if (!r) return null;
  const R = r.kind === "item" && r.rarity ? rarityOf(r.rarity) : null;
  const kind = r.relic && r.rarity === "relic" ? "" : r.kind === "item" ? kindOf(r) : r.kind === "role" ? "역할" : "";
  const d = passDays(r);
  return (
    <div className="pw-desc" style={style}>
      <p className="pw-nm">{nameOf(r)}</p>
      {(R || kind) && (
        <p className="pw-rr">
          {R && <b style={{ color: RR_C[r.rarity] || R.c }}>{R.l}</b>}
          {kind}{d > 0 ? ` ${fmt(d)}일` : ""}
        </p>
      )}
      {fxOf(r).length > 0 && (
        <ul className="pw-fx">{fxOf(r).map((l) => <li key={l}><i></i>{l}</li>)}</ul>
      )}
      {r.relic && onLook && (
        <div className="pw-looks" role="group" aria-label="색">
          {RELIC_LOOKS.map((x, i) => (
            <button key={x.l} type="button" aria-label={x.l} aria-pressed={i === look} onClick={() => onLook(i)}><i style={{ background: x.c }}></i></button>
          ))}
        </div>
      )}
    </div>
  );
};

// ── 보상 한 줄 ────────────────────────────────────────────────────────────
const Track = memo(function Track({ rows, pc, unlocked, selId, fresh, fx, disp, openKey, onPick }) {
  const D = pc ? CARD.pc : CARD.m;
  const vpRef = useRef(null);
  const [edge, setEdge] = useState({ l: true, r: false });
  const lay = useMemo(() => {
    let x = D.pad;
    const groups = [], cells = [];
    rows.forEach((g) => {
      const x0 = x, n = Math.max(1, g.list.length);
      g.list.forEach((c, k) => cells.push({ ...c, x: x0 + k * (D.w + D.gap) }));
      x = x0 + n * D.w + (n - 1) * D.gap;
      groups.push({ x0, c: (x0 + x) / 2 });
      x += D.tg;
    });
    return { groups, cells, width: x - D.tg + D.pad };
  }, [rows, D]);
  const { groups, cells, width } = lay;

  // 열 때 — 가로 자리만 맞춘다. 다음 단계가 가운데쯤(PC 는 지금 단계와 앞 단계들이 함께, 폰은 다음 단계가 한가운데)
  const openIdx = Math.min(groups.length - 1, Math.max(0, disp.target + 1));
  useLayoutEffect(() => {
    const vp = vpRef.current;
    if (!vp || !groups.length) return;
    vp.scrollLeft = Math.max(0, groups[openIdx].c - vp.clientWidth * (pc ? 0.42 : 0.5));
    setEdge({ l: vp.scrollLeft <= 1, r: vp.scrollLeft + vp.clientWidth >= vp.scrollWidth - 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openKey, pc]);
  useEffect(() => {
    const vp = vpRef.current;
    if (!vp) return undefined;
    const onScroll = () => setEdge({ l: vp.scrollLeft <= 1, r: vp.scrollLeft + vp.clientWidth >= vp.scrollWidth - 1 });
    // 마우스 휠은 늘 가로로 — 끝에 닿았을 때만 놓아 준다
    // 📌 마우스로 잡아 끌어 넘기기(운영자 "끌어 넘기기로") — 놓으면 빠르기만큼 미끄러진다. 5px 넘게 끌면 카드 누름은 버린다. 터치는 원래 밀어 넘기기
    let drag = null, moved = false, raf = 0;
    const stopGlide = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
    const down = (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      stopGlide();
      const t = performance.now();
      drag = { id: e.pointerId, x: e.clientX, sl: vp.scrollLeft, lx: e.clientX, lt: t, v: 0 };
      moved = false;
    };
    const move = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      if (!moved) {
        if (Math.abs(dx) <= 5) return;
        moved = true;
        try { vp.setPointerCapture(drag.id); } catch {}
        vp.classList.add("grabbing");
      }
      vp.scrollLeft = drag.sl - dx;
      const t = performance.now(), dt = t - drag.lt;
      if (dt > 0) drag.v = drag.v * 0.5 + ((drag.lx - e.clientX) / dt) * 0.5;
      drag.lx = e.clientX;
      drag.lt = t;
    };
    const up = (e) => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      let v = performance.now() - drag.lt > 90 ? 0 : drag.v; // 멈췄다 놓으면 그 자리
      drag = null;
      vp.classList.remove("grabbing");
      if (!moved || !v || reducedMotion()) return;
      let last = performance.now();
      const step = (now) => {
        const dt = Math.min(40, now - last);
        last = now;
        const before = vp.scrollLeft;
        vp.scrollLeft = before + v * dt;
        v *= Math.pow(0.94, dt / 16.7);
        raf = Math.abs(v) > 0.03 && Math.abs(vp.scrollLeft - before) >= 0.5 ? requestAnimationFrame(step) : 0;
      };
      raf = requestAnimationFrame(step);
    };
    const eatClick = (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } };
    const noDrag = (e) => e.preventDefault(); // 그림을 끌어 옮기는 브라우저 기본 동작 막기
    const onWheel = (e) => {
      stopGlide();
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const dy = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? vp.clientWidth : 1);
      const to = Math.max(0, Math.min(vp.scrollWidth - vp.clientWidth, vp.scrollLeft + dy));
      if (Math.abs(to - vp.scrollLeft) < 1) return;
      e.preventDefault();
      vp.scrollLeft = to;
    };
    vp.addEventListener("scroll", onScroll, { passive: true });
    vp.addEventListener("wheel", onWheel, { passive: false });
    vp.addEventListener("pointerdown", down);
    vp.addEventListener("pointermove", move);
    vp.addEventListener("pointerup", up);
    vp.addEventListener("pointercancel", up);
    vp.addEventListener("click", eatClick, true);
    vp.addEventListener("dragstart", noDrag);
    return () => {
      stopGlide();
      vp.removeEventListener("scroll", onScroll);
      vp.removeEventListener("wheel", onWheel);
      vp.removeEventListener("pointerdown", down);
      vp.removeEventListener("pointermove", move);
      vp.removeEventListener("pointerup", up);
      vp.removeEventListener("pointercancel", up);
      vp.removeEventListener("click", eatClick, true);
      vp.removeEventListener("dragstart", noDrag);
    };
  }, []);
  const page = (dir) => {
    const vp = vpRef.current;
    if (vp) vp.scrollBy({ left: dir * vp.clientWidth * 0.75, behavior: reducedMotion() ? "auto" : "smooth" });
  };

  const ti = disp.ti;
  const fillX = !groups.length || ti < 0 ? 0
    : ti >= groups.length - 1 ? groups[groups.length - 1].c - groups[0].c
    : groups[ti].c + (groups[ti + 1].c - groups[ti].c) * disp.pct - groups[0].c;
  const speed = pc ? 1.15 : 0.55; // 자물쇠가 왼쪽부터 풀리는 빠르기(px/ms)
  return (
    <div className={`pw-track ${disp.now ? "pw-now" : ""}`}>
      {pc && <button type="button" className="pw-arw l" aria-label="앞 단계" disabled={edge.l} onClick={() => page(-1)}>{ARROW_L}</button>}
      {pc && <button type="button" className="pw-arw r" aria-label="뒤 단계" disabled={edge.r} onClick={() => page(1)}>{ARROW_R}</button>}
      <div ref={vpRef} className="pw-vp">
        <div className="pw-cards" style={{ width }}>
          {cells.map((c) => {
            const { r, free, id, t } = c;
            const locked = !free && !unlocked;
            const fz = fresh.get(id);
            const got = r.claimed && fz == null;
            const can = !r.claimed && (free ? t.free?.claimable : t.paid?.claimable);
            const tone = r.kind === "item" ? TONE[r.rarity] || "cur" : "cur";
            const [a1, a2] = textOf(r);
            const d = passDays(r);
            const lkOut = fx && !free;
            const fxDelay = lkOut ? Math.round(Math.max(0, Math.min(fx.vw, c.x - fx.left)) / speed) : 0;
            const mark = locked ? <span className="pw-mk lk">{LOCK}</span>
              : lkOut ? <span className="pw-mk lk out" style={{ animationDelay: `${fxDelay}ms` }}>{LOCK}</span>
              : fz != null ? <span className="pw-mk ck nw" style={{ animationDelay: `${fz}ms` }}>{CHECK}</span>
              : r.claimed ? <span className="pw-mk ck">{CHECK}</span>
              : d > 0 ? <span className="pw-chip days">{fmt(d)}일</span>
              : null;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={selId === id}
                aria-label={`${t.level}단계 ${free ? "무료" : "패스"} ${nameOf(r)}${locked ? " 잠김" : r.claimed ? " 받음" : ""}`}
                className={`pw-t ${tone} ${got ? "got" : ""} ${can ? "can" : ""} ${selId === id ? "sel" : ""} ${fz != null ? "hop" : ""}`}
                style={{ left: c.x, ...(fz != null ? { animationDelay: `${fz}ms` } : null) }}
                onClick={() => onPick(id)}
              >
                {free && <span className="pw-chip free">무료</span>}
                {mark}
                {lkOut && <i className="pw-fl" style={{ animationDelay: `${fxDelay}ms` }}></i>}
                <span className="pw-art"><Art r={r} size={pc ? 64 : 46} /></span>
                <span className={`pw-a1 ${String(a1).length >= 6 ? "long" : ""}`}>{a1}</span>
                <span className="pw-a2">{a2}</span>
              </button>
            );
          })}
          {groups.length > 0 && (
            <div aria-hidden className="pw-rail" style={{ left: groups[0].c, width: groups[groups.length - 1].c - groups[0].c }}>
              <i style={{ width: Math.max(0, fillX) }}></i>
            </div>
          )}
          {groups.map((g, i) => (
            <React.Fragment key={rows[i].t.tid || i}>
              <i aria-hidden className={`pw-nd ${i <= ti ? "on" : i === ti + 1 ? "next" : ""}`} style={{ left: g.c }}></i>
              <span aria-hidden className={`pw-nn ${i <= ti + 1 ? "on" : ""}`} style={{ left: g.c }}>{rows[i].t.level}</span>
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
});

// ── 업그레이드 결제창(큰 그림) ─────────────────────────────────────────────
// 📌 왼쪽 상품 — 가장 좋은 보상부터 차례로 돈다(2026-12-31 운영자 "사건의 지평선 나오다가 다른 상품들도 좀 띄워줘"). 잡고 있거나 마우스를 움직이는 동안만 멈춘다
//    (올려 두기만 한 마우스로는 안 멈춘다 — 단추를 누른 자리가 바로 이 그림 위라 처음부터 안 돌게 된다)
//    다음 상품은 같은 자리에 안 보이게(1%) 미리 그려 둔다 — 창 밖에 두면 보일 때까지 그림을 안 그려서 넘어온 직후 카드가 비어 보인다
const HERO_MS = 3600;
const heroSize = (r) => { const c = passCosmeticOf(r); return r.relic || c?.skin || c?.scene ? "" : c?.bar ? "bar" : "sm"; }; // 카드가 아닌 것은 조금 크게, 레벨바는 폰에서 왼쪽으로
const HeroShow = ({ list, pc, who, logo, back }) => {
  const [st, setSt] = useState({ i: 0, out: -1 });
  const [hold, setHold] = useState(false);
  const rel = useRef(0);
  const keep = (ms) => { clearTimeout(rel.current); setHold(true); if (ms) rel.current = setTimeout(() => setHold(false), ms); };
  useEffect(() => () => clearTimeout(rel.current), []);
  const n = list.length, i = st.i % Math.max(1, n);
  useEffect(() => {
    if (n < 2 || hold) return undefined;
    const t = setTimeout(() => setSt((s) => ({ i: (s.i + 1) % n, out: s.i % n })), HERO_MS + (i === 0 ? 900 : 0));
    return () => clearTimeout(t);
  }, [n, hold, i]);
  useEffect(() => {
    if (st.out < 0) return undefined;
    const t = setTimeout(() => setSt((s) => ({ ...s, out: -1 })), 520);
    return () => clearTimeout(t);
  }, [st.out]);
  const r = list[i];
  if (!r) return null;
  const R = r.kind === "item" && r.rarity ? rarityOf(r.rarity) : null;
  const next = (i + 1) % n;
  const slides = [...new Set([i, st.out, n > 1 && st.out !== next ? next : -1])].filter((k) => k >= 0 && k < n).sort((a, b) => a - b);
  return (
    <div
      className="pw-hvs"
      onPointerDown={() => keep(0)}
      onPointerMove={(e) => { if (!e.buttons && e.pointerType === "mouse" && (e.movementX || e.movementY)) keep(1800); }}
      onPointerUp={() => keep(1800)}
      onPointerCancel={() => keep(600)}
    >
      {slides.map((k) => (
        <div key={k} className={`pw-hv ${k === i ? (st.i === 0 && st.out < 0 ? "" : "in") : k === st.out ? "out" : "pre"} ${heroSize(list[k])}`}>
          <Show className="pw-hs"><Showcase r={list[k]} pc={pc} W={pc ? 400 : 310} H={pc ? 440 : 200} who={who} logo={logo} back={back} /></Show>
        </div>
      ))}
      <p key={i} className="pw-hn">{nameOf(r)}{(R || r.kind === "item") && <span style={{ color: R ? RR_C[r.rarity] || R.c : "#b9a8d8" }}>{R ? `${R.l} ` : ""}{r.kind === "item" && !(r.relic && r.rarity === "relic") ? kindOf(r) : ""}</span>}</p>
    </div>
  );
};
const BuyDialog = ({ boxRef, pc, z, art, heroes, who, logo, nowN, allN, buff, price, sale, bal, busy, onClose, onBuy }) => {
  const [agree, setAgree] = useState(false);
  const short = bal < price;
  return (
    <div className="pw-bg2" onClick={onClose}>
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-label={PRICE_UP}
        data-no-fit
        className={`pw-cf ${pc ? "pc" : "m"}`}
        style={{ zoom: z === 1 ? undefined : String(z) }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pw-hero">
          <i aria-hidden className="pw-hsky" style={art ? { backgroundImage: `url(${art.sky})`, ...(art.top ? { backgroundColor: art.top } : null), ...(art.dim ? { filter: `brightness(${art.dim})` } : null) } : undefined}></i>
          {art && <img className="ec" src={art.ecl} alt="" draggable={false} />}
          {art ? <img className="wm" src={art.wm} alt="" draggable={false} /> : <b className="wm pw-wmt">{logo}</b>}
          <HeroShow list={heroes} pc={pc} who={who} logo={logo} back={art?.back} />
        </div>
        <div className="pw-cfb">
          <button type="button" className="pw-x2" aria-label="닫기" onClick={onClose}>{XMARK}</button>
          <p className="pw-k1">시즌 패스</p>
          <h4 className="pw-h">업그레이드</h4>
          <div className="pw-st">
            <div><b className="pw-tab">{fmt(nowN)}</b><span>바로 받는 보상</span></div>
            <i></i>
            <div><b className="pw-tab">{fmt(allN)}</b><span>패스 보상 전체</span></div>
            {buff > 0 && <><i></i><div className="bf"><b className="pw-tab">+{buff}%</b><span>패스 XP 버프</span></div></>}
          </div>
          <div className={`pw-pr ${sale ? "on" : ""}`}>
            {sale && <s className="pw-tab" aria-label={`정가 ${fmt(sale.list)} 빙옥`}>{fmt(sale.list)}</s>}
            <Pixel art={CURRENCY_PIXEL.point} size={sale ? (pc ? 40 : 34) : 28} />
            <b className="pw-tab">{fmt(price)}</b><span className="u">빙옥</span>
            {/* 할인은 글자로만 — 2026-12-31 운영자 "리본 달지말라고"(띠 · 딱지 · 리본 반려) */}
            {sale && <span className="pw-sale"><b>{sale.pct}% 할인</b>{sale.end}까지</span>}
          </div>
          <p className="pw-bal">
            보유 빙옥 <b className="pw-tab">{fmt(bal)}</b>
            {short ? <span className="short"> {fmt(price - bal)} 부족</span> : <> → <b className="pw-tab">{fmt(bal - price)}</b></>}
          </p>
          <div className={`pw-ag ${agree ? "on" : ""}`}>
            <label>
              <input type="checkbox" className="sr-only" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span className="pw-tk">{CHECK}</span>이용약관에 동의합니다
            </label>
            <a href="/policy" target="_blank" rel="noreferrer">보기</a>
          </div>
          <button type="button" className="pw-ok" disabled={!agree || short || busy} onClick={() => onBuy(price)}>
            {busy ? "…" : short ? "빙옥이 부족합니다" : "업그레이드"}
          </button>
          <p className="pw-nt">이번 시즌에만 적용되며 되돌릴 수 없습니다.</p>
        </div>
      </div>
    </div>
  );
};

// ── 패스 XP 물음표 — 누르면 얻는 양(2026-12-28 운영자 "2안 물음표로 · 아이콘은 좀 빼라"). 업그레이드 · 아이템 몫은 숫자에 이미 넣고 아래 줄에 적는다 ──
const GAIN_ROWS = [["voice", `음성 ${PASS_XP.voiceMin}분`], ["attend", "출석"], ["daily", "일일 퀘스트"], ["weekly", "주간 퀘스트"], ["monthly", "월간 퀘스트"]];
const GainTip = ({ gain, pct = 0, open, onOpen }) => {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!ref.current?.contains(e.target)) onOpen(false); };
    document.addEventListener("pointerdown", off, true);
    return () => document.removeEventListener("pointerdown", off, true);
  }, [open, onOpen]);
  const opt = { sec: PASS_XP.voiceMin * 60, premium: gain.premium, pct };
  return (
    <span ref={ref} className="pw-q">
      <button type="button" aria-label="패스 XP 얻는 양" aria-expanded={open} onClick={() => onOpen(!open)}>?</button>
      {open && (
        <span className="pw-pop" role="note">
          {GAIN_ROWS.map(([k, l]) => <span key={k} className="r">{l}<b className="pw-tab">+{fmt(passGainOf(k, opt))}</b></span>)}
          <span className="r up">패스 업그레이드<b className="pw-tab">+{PASS_XP.premiumPct}%{gain.premium ? " 적용" : ""}</b></span>
          {pct > 0 && <span className="r up it">아이템 효과<b className="pw-tab">+{pct}% 적용</b></span>}
        </span>
      )}
    </span>
  );
};

// ── 창 ───────────────────────────────────────────────────────────────────
export default function PassWindow({ open, onClose, nav = null, pass: passNow, busyKey = "", onClaimAll, onBuy, balance, dday, onTone, user }) {
  const pass = useHeld(passNow);
  const ready = !!open && !!passNow?.enabled;
  const { shown, leaving } = usePresence(ready, 180, !!nav?.swap);
  const vp = useViewport();
  const fit = useStageFit(!!nav);
  const { pc, z } = fit;
  const today = useTodayXp(ready && !!user && !!balance); // 열 때만 읽는다(창은 늘 붙어 있다)
  const who = useMemo(() => whoOf(user, balance, today), [user, balance, today]);

  const tiers = useMemo(() => pass?.tiers || [], [pass]);
  const progress = pass?.progress || 0;
  const unlocked = !!pass?.unlocked;
  const seasonNo = pass?.season?.number ?? 0;
  const seasonName = pass?.season?.name || (seasonNo ? `SEASON ${seasonNo}` : "시즌 패스");
  const art = SEASON_ART[seasonNo] || null;
  const logo = art ? <img src={art.wm} alt="" draggable={false} style={{ width: "100%", height: "auto", display: "block", imageRendering: "pixelated" }} /> : <b className="pw-lgt">{seasonName}</b>;

  // 한 줄 — 단계마다 무료 → 패스
  const rows = useMemo(() => tiers.map((t) => ({
    t,
    list: [
      ...(t.free?.rewards || []).map((r) => ({ r, t, free: true, id: `f:${t.tid}:${r.key}` })),
      ...(t.paid?.rewards || []).map((r) => ({ r, t, free: false, id: `p:${t.tid}:${r.key}` })),
    ],
  })), [tiers]);
  const all = useMemo(() => rows.flatMap((g) => g.list), [rows]);
  const target = useMemo(() => posOf(tiers, progress), [tiers, progress]);

  // 📌 열 때 — 지난번 본 자리(기기마다 · 시즌마다)에서 지금 자리까지 차오른다. 단계를 넘을 때마다 숫자가 톡
  const [disp, setDisp] = useState({ ti: target.ti, pct: target.pct, now: true, pop: 0 });
  const [openKey, setOpenKey] = useState(0);
  const openedRef = useRef(false);
  // 그리기 전에 맞춘다(지난 자리로 돌아가는 한 장면이 깜빡이지 않게)
  useLayoutEffect(() => {
    if (!ready) { openedRef.current = false; setDisp((d) => (d.pop ? { ...d, pop: 0 } : d)); return undefined; }
    const key = `pw-seen-${seasonNo}`;
    let seen = null;
    try { seen = JSON.parse(localStorage.getItem(key) || "null"); } catch {}
    try { localStorage.setItem(key, JSON.stringify(progress)); } catch {}
    const first = !openedRef.current;
    openedRef.current = true;
    if (first) setOpenKey((k) => k + 1);
    if (!first || typeof seen !== "number" || seen >= progress || reducedMotion()) {
      setDisp((d) => ({ ...d, ti: target.ti, pct: target.pct, now: first }));
      return undefined;
    }
    const from = posOf(tiers, seen);
    const steps = [{ ti: from.ti, pct: from.pct, now: true }];
    for (let i = from.ti; i < target.ti; i++) {
      steps.push({ ti: i, pct: 1, now: false });
      steps.push({ ti: i + 1, pct: 0, now: true, pop: true });
    }
    steps.push({ ti: target.ti, pct: target.pct, now: false });
    const timers = [];
    let at = 0;
    setDisp((d) => ({ ...d, ti: from.ti, pct: from.pct, now: true }));
    steps.forEach((s, i) => {
      if (i === 0) return;
      at += i === 1 ? 300 : s.now ? 620 : 40;
      timers.push(setTimeout(() => setDisp((d) => ({ ti: s.ti, pct: s.pct, now: s.now, pop: s.pop ? d.pop + 1 : d.pop })), at));
    });
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, target.ti, target.pct]);
  const dispView = useMemo(() => ({ ...disp, target: target.ti }), [disp, target.ti]);
  const dPos = useMemo(() => {
    const prev = disp.ti >= 0 ? tiers[disp.ti]?.need || 0 : 0;
    const next = tiers[disp.ti + 1];
    const step = next ? Math.max(1, next.need - prev) : 0;
    return { step, cur: step * disp.pct, level: disp.ti >= 0 ? tiers[disp.ti]?.level ?? disp.ti + 1 : 0, max: !next };
  }, [disp, tiers]);

  // 📌 받은 순간 — 창이 열린 동안 새로 받은 칸은 금색 표시(왼쪽부터 90ms 씩 찍힘). 닫으면 지운다
  const prevClaimRef = useRef(null);
  const [fresh, setFresh] = useState(() => new Map());
  useEffect(() => {
    if (!ready) { prevClaimRef.current = null; setFresh((m) => (m.size ? new Map() : m)); return; }
    const now = new Map(all.map((c) => [c.id, !!c.r.claimed]));
    const prev = prevClaimRef.current;
    prevClaimRef.current = now;
    if (!prev) return;
    const got = all.filter((c) => c.r.claimed && prev.get(c.id) === false);
    if (got.length) setFresh((m) => { const n = new Map(m); got.forEach((c, i) => n.set(c.id, i * 90)); return n; });
  }, [ready, all]);

  // 📌 업그레이드한 순간 — 자물쇠가 왼쪽부터 터지듯 풀린다
  //    이 창에서 산 직후에만(boughtRef). 패스를 아직 못 읽은 동안도 unlocked 가 false 라, 잠김 → 풀림만 보면 들어올 때마다 터졌다(12/21 운영자 지적)
  const trackBoxRef = useRef(null);
  const prevUnl = useRef(unlocked);
  const boughtRef = useRef(false);
  const [fx, setFx] = useState(null);
  useEffect(() => {
    const was = prevUnl.current;
    prevUnl.current = unlocked;
    if (!ready) { boughtRef.current = false; return undefined; }
    if (!(unlocked && was === false && boughtRef.current)) return undefined;
    boughtRef.current = false;
    const v = trackBoxRef.current?.querySelector(".pw-vp");
    setFx({ left: v?.scrollLeft || 0, vw: v?.clientWidth || 1000 });
    const t = setTimeout(() => setFx(null), 1500);
    return () => clearTimeout(t);
  }, [unlocked, ready]);

  // 📌 받을 보상은 저절로 받는다 — 같은 칸 묶음은 열린 동안 한 번만 시도(실패가 되풀이되지 않게)
  const claimSig = useMemo(() => tiers.flatMap((t) => [t.free?.claimable ? `${t.tid}f` : "", t.paid?.claimable ? `${t.tid}p` : ""]).filter(Boolean).join(","), [tiers]);
  const triedRef = useRef("");
  useEffect(() => {
    if (!ready) { triedRef.current = ""; return undefined; }
    if (!claimSig || busyKey || triedRef.current === claimSig || !onClaimAll) return undefined;
    const t = setTimeout(() => { triedRef.current = claimSig; onClaimAll({ auto: true }); }, fx ? 1300 : 450);
    return () => clearTimeout(t);
  }, [ready, claimSig, busyKey, onClaimAll, fx]);

  // 고른 보상 — 처음엔 다음 단계의 보상(운영자 12/27 "현재 레벨 보상이 아니라 다음 레벨의 보상을 보여줘야 그게 맞겠다")
  const [selId, setSelId] = useState(null);
  const [look, setLook] = useState(0); // 유물 색(미리보기만 — 저장하지 않는다)
  useEffect(() => { if (!ready) { setSelId(null); setLook(0); } }, [ready]);
  const defId = useMemo(() => {
    const pickBest = (list) => list.reduce((b, c) => (!b || better(c, b) < 0 ? c : b), null);
    // 다음 단계부터 앞으로 — 보상이 없는 단계는 건너뛴다. 패스를 안 샀으면 무료 보상 먼저. 끝까지 갔으면 마지막 단계의 보상
    const filled = rows.filter((g) => g.list.length), next = rows.slice(target.ti + 1).find((g) => g.list.length);
    const list = (next || filled[filled.length - 1])?.list || [];
    return (pickBest(list.filter((c) => c.free || unlocked)) || pickBest(list))?.id || null;
  }, [rows, target.ti, unlocked]);
  const selCell = all.find((c) => c.id === selId) || all.find((c) => c.id === defId) || null;
  const pick = (id) => { setSelId(id); onTone?.(); };
  const pickLook = (i) => { if (i === look) return; setLook(i); onTone?.(); };

  // 결제창
  const [buyOpen, setBuyOpen] = useState(false);
  useEffect(() => { if (!ready || unlocked) setBuyOpen(false); }, [ready, unlocked]);
  const price = pass?.unlockPoint ?? xpToPoint(pass?.unlockPrice || 0);
  // 이벤트 할인 — 정가 · 마지막 날(끝나는 시각 바로 앞, 한국 날짜)
  const sale = pass?.saleUntil && pass.listPoint > price
    ? { list: pass.listPoint, pct: Math.round((1 - price / pass.listPoint) * 100), end: new Date(new Date(pass.saleUntil).getTime() - 1).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" }) }
    : null;
  const bal = balance?.point || 0;
  const paidAll = useMemo(() => all.filter((c) => !c.free), [all]);
  const nowN = paidAll.filter((c) => c.t.reached && !c.r.claimed).length;
  // 결제창에 도는 상품 — 꾸미기만 좋은 순서로 여덟까지(꾸미기가 없으면 가장 좋은 보상 하나)
  const heroes = useMemo(() => {
    const L = [...paidAll].sort(better).map((c) => c.r), seen = new Set();
    const cos = L.filter((r) => { const k = r.itemId || r.key; if (rankOf(r) !== 0 || seen.has(k)) return false; seen.add(k); return true; });
    return (cos.length ? cos : L).slice(0, cos.length ? 8 : 1);
  }, [paidAll]);
  const ended = !!dday?.ended;
  const canUp = !unlocked && !ended;
  const buy = async (p) => {
    boughtRef.current = true;
    const ok = await onBuy?.(p);
    if (ok) setBuyOpen(false);
    else boughtRef.current = false;
  };

  // 패스 XP 물음표 — 연 번호(openKey)를 적어 둬 창을 닫았다 열면 저절로 닫혀 있다
  const [tipAt, setTipAt] = useState(-1);
  const tipOn = tipAt === openKey;
  const setTip = useCallback((v) => { setTipAt(v ? openKey : -1); onTone?.(); }, [openKey, onTone]);

  // 닫기 · Esc · 초점 — 결제창이 떠 있으면 그것만 닫는다
  const dialogRef = useRef(null);
  const buyRef = useRef(null);
  const closeRef = useRef(null);
  const trapBox = useMemo(() => ({ get current() { return buyRef.current || dialogRef.current; } }), []);
  useFocusTrap(trapBox, ready);
  useEffect(() => { if (ready) closeRef.current?.focus({ preventScroll: true }); }, [ready]);
  useEffect(() => {
    if (!ready) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (buyOpen) { setBuyOpen(false); return; }
      if (tipOn) { setTip(false); return; }
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, buyOpen, tipOn, setTip, onClose]);

  // 폰 — 위 그림 칸 키를 재서 상품 칸 크기를 정한다
  const heroRef = useRef(null);
  const [heroH, setHeroH] = useState(330);
  useLayoutEffect(() => {
    const el = heroRef.current;
    if (!el) return undefined;
    const f = () => setHeroH(el.offsetHeight || 330);
    f();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(f);
    ro.observe(el);
    return () => ro.disconnect();
  }, [shown, pc]);

  if (!shown || !pass) return null;
  const close = () => { if (!leaving) onClose(); };
  const days = Math.max(0, dday?.days ?? 0);
  const sel = selCell?.r || null;
  const selKey = selCell?.id || "none";
  const fxN = fxOf(sel).length;
  const wide = !pc && !!fit.wide; // 펼친 폴드 — 왼쪽 단계 · 패스 XP, 오른쪽 고른 보상
  const showW = wide ? Math.min(400, fit.W - 284) : 310;
  const showH = Math.max(90, heroH - (wide ? 44 : 66) - 62 - (fxN ? 8 + fxN * 18 : 0) - (sel?.relic ? 36 : 0)); // 폰 — 효과 줄만큼 상품 칸을 줄인다(설명과 안 겹치게)

  const head = (
    <div className="pw-head">
      <p className="pw-lb">{nav ? null : <span>시즌 패스</span>}<b>{ended ? "종료" : `${fmt(days)}일 남음`}</b></p>
      {art ? <img className="pw-wm" src={art.wm} alt={seasonName} draggable={false} /> : <b className="pw-wmt">{seasonName}</b>}
    </div>
  );
  const closeBtn = <button ref={closeRef} type="button" className="pw-x" aria-label="닫기" onClick={close}>{XMARK}</button>;
  const lvNum = <span key={disp.pop} className={`pw-lv pw-tab ${disp.pop ? "pop" : ""}`}>{dPos.level}<small>단계</small></span>;
  const bar = <div className="pw-barB"><i style={{ width: `${(dPos.max ? 1 : disp.pct) * 100}%` }}></i></div>;
  const xpName = <span className="pw-xpN">패스 XP{pass.gain && <GainTip gain={pass.gain} pct={Number(balance?.perks?.passBoost) || 0} open={tipOn} onOpen={setTip} />}</span>;
  const xpTxt = dPos.max ? <b>최고 단계</b> : <><b><Count value={dPos.cur} ms={disp.now ? 1 : 600} /></b> / {fmt(dPos.step)}</>;
  // 📌 업그레이드한 뒤엔 같은 자리에 작은 패스 카드 + 「시즌 패스 / 업그레이드」(2026-12-31 운영자 "패스 카드로" — 앞 판은 왕관 + 글자). 결제창 제목과 같은 두 줄 · 누르는 단추가 아니다
  const upBtn = canUp ? (
    <button type="button" className="pw-up" disabled={busyKey === "unlock"} onClick={() => { setBuyOpen(true); onTone?.(); }}>{PRICE_UP}</button>
  ) : unlocked ? (
    <p className="pw-up done">{art?.card && <img src={art.card} alt="" draggable={false} />}<span><small>시즌 패스 </small>업그레이드</span></p>
  ) : null;
  const track = (
    <div ref={trackBoxRef} className="pw-trackbox">
      <Track rows={rows} pc={pc} unlocked={unlocked} selId={selCell?.id || null} fresh={fresh} fx={fx} disp={dispView} openKey={openKey} onPick={pick} />
    </div>
  );

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div
        className={`fixed inset-0 z-[120] flex justify-center ${pc ? "items-center p-6" : "items-end"} ${leaving ? "ux-out-bg" : ""}`}
        style={{ background: "rgba(10,10,10,0.55)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
        onClick={close}
      >
        <HubHold boxRef={dialogRef} nav={nav} id="pass" fit={fit} open={ready} leaving={leaving} label="시즌 패스" animation={leaving ? (pc ? OUT_ANIM : OUT_DOWN) : "tierIn .32s cubic-bezier(0.16,1,0.3,1)"}>
        <div
          data-no-fit
          onClick={(e) => e.stopPropagation()}
          className={`pw-win ${pc ? "pc" : "m"}${fit.full ? " full" : ""}${wide ? " w" : fit.low ? " low" : ""}`}
          style={{ width: fit.winW, height: fit.winH }}
        >
          {pc ? (
            <div className={`pw-stage pc${nav?.swap ? " hn-in" : ""}`} style={{ zoom: z === 1 ? undefined : String(z), width: fit.SW, height: fit.SH }}>
              <div className="pw-sky" style={wideSky(skyStyle(art, true), fit)}></div>
              {closeBtn}
              <div className="pw-mid" style={{ left: fit.ox, top: fit.oy }}>
              {head}
              {art && <img className="pw-ecl" src={art.ecl} alt="" draggable={false} />}
              {tipOn && <i aria-hidden className="pw-dim"></i>}
              <div className={`pw-info ${disp.now ? "pw-now" : ""}${tipOn ? " tip" : ""}`}>
                <div>{lvNum}</div>
                <div className="pw-barT">{xpName}<span className="pw-tab">{xpTxt}</span></div>
                {bar}
                {upBtn}
              </div>
              {sel && <Show key={selKey}><Showcase r={sel} pc W={400} H={440} who={who} logo={logo} back={art?.back} look={look} /></Show>}
              <Desc r={sel} look={look} onLook={pickLook} />
              {track}
              </div>
            </div>
          ) : (
            <div className={`pw-stage m${nav?.swap ? " hn-in" : ""}`} style={{ zoom: z === 1 ? undefined : String(z), width: fit.W, height: fit.winH / z }}>
              <div ref={heroRef} className="pw-top">
                <div className="pw-sky" style={wideSkyM(skyStyle(art, false), fit.W, wide ? heroH : 0)}></div>
                <i aria-hidden className="pw-grip"></i>
                {closeBtn}
                {head}
                {sel && <Show key={selKey} style={{ top: wide ? 44 : 66, left: wide ? 268 + Math.round((fit.W - 284 - showW) / 2) : Math.round((fit.W - 310) / 2), width: showW, height: showH }}><Showcase r={sel} pc={false} W={showW} H={showH} who={who} logo={logo} back={art?.back} look={look} /></Show>}
                <Desc r={sel} look={look} onLook={pickLook} />
              </div>
              {tipOn && <i aria-hidden className="pw-dim"></i>}
              <div className={`pw-prog ${disp.now ? "pw-now" : ""}${tipOn ? " tip" : ""}`}>
                <div className="pw-progT">{lvNum}</div>
                {bar}
                <div className="pw-xpL">{xpName}<span className="pw-tab">{xpTxt}</span></div>
                {upBtn}
              </div>
              {track}
            </div>
          )}
        </div>
        </HubHold>
      </div>
      {buyOpen && canUp && (
        <BuyDialog
          boxRef={buyRef}
          pc={pc}
          z={pc ? Math.max(0.5, Math.min(1, (vp.w - 32) / 780, (vp.h - 32) / 540)) : Math.max(0.7, Math.min(1.1, (vp.w - 24) / 354, (vp.h - 24) / 592))}
          art={art}
          heroes={heroes}
          who={who}
          logo={logo}
          nowN={nowN}
          allN={paidAll.length}
          buff={pass.gain ? PASS_XP.premiumPct : 0}
          price={price}
          sale={sale}
          bal={bal}
          busy={busyKey === "unlock"}
          onClose={() => setBuyOpen(false)}
          onBuy={buy}
        />
      )}
    </>
  );
}

// ── 모양 ─────────────────────────────────────────────────────────────────
//    색: 바닥 #190d22 · 크림 #fff4dc · 잉크 #24152f · 금 #f2b544 · 보조 글자 #b9a8d8 · 줄 #3a2a52 · 업그레이드 주황 #ee6b1f(은은한 불빛만 — 운영자 지정)
const PAT = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='30' height='30' shape-rendering='crispEdges'%3E%3Cpath d='M7 5h1v1H7zM6 6h3v1H6zM7 7h1v1H7zM22 20h1v1h-1z' fill='%23b9a8d8'/%3E%3C/svg%3E\")";
const CSS = `
.pw-win{position:relative;overflow:hidden;background:#190d22;color:#fff4dc;box-shadow:0 40px 90px -30px rgba(0,0,0,.7)}
.pw-win.pc{border-radius:18px}
.pw-win.m{border-radius:20px 20px 0 0}
.pw-win.full{border-radius:0}
.pw-mid{position:absolute;width:1100px;height:800px}
.pw-win button{font-family:inherit}
.pw-tab{font-variant-numeric:tabular-nums}
.pw-stage{position:relative}
.pw-stage.pc{width:1100px;height:800px}
.pw-stage.m{width:390px;display:flex;flex-direction:column;padding-bottom:env(safe-area-inset-bottom)}
.pw-sky{position:absolute;left:0;top:0;right:0;background-color:#07060c;background-repeat:no-repeat;image-rendering:pixelated;pointer-events:none}
.pc .pw-sky{height:440px;background-size:1600px 400px;background-position:-368px 40px}
.m .pw-sky{bottom:0;background-size:540px 360px;background-position:-100px bottom}
.pw-x{position:absolute;z-index:20;width:36px;height:36px;display:grid;place-items:center;color:#fff4dc;border:0;border-radius:10px;background:none;cursor:pointer}
.pw-x:hover{background:rgba(255,244,220,.1)}
.pw-x:focus-visible,.pw-x2:focus-visible,.pw-t:focus-visible,.pw-up:focus-visible,.pw-arw:focus-visible,.pw-ok:focus-visible{outline:2px solid #fff4dc;outline-offset:2px}
.pc .pw-x{top:12px;right:18px}
.m .pw-x{top:12px;right:8px}
.pw-grip{position:absolute;left:50%;top:7px;width:40px;height:5px;margin-left:-20px;border-radius:3px;background:#4a3a64;z-index:20}
.pw-head{position:absolute;z-index:3;pointer-events:none}
.pc .pw-head{left:46px;top:40px}
.m .pw-head{left:16px;top:22px}
.pw-lb{font-size:15px;font-weight:900;color:#b9a8d8;display:flex;gap:10px;line-height:1.2}
.pw-lb b{color:#f2b544;font-weight:900}
.m .pw-lb{font-size:12px;gap:8px}
.pw-wm{display:block;image-rendering:pixelated;margin-top:10px;height:auto}
.pc .pw-wm{width:324px}
.m .pw-wm{width:162px;margin-top:6px}
.pw-wmt{display:block;margin-top:8px;font-weight:900;letter-spacing:-.02em;line-height:1.05;color:#fff4dc}
.pc .pw-wmt{font-size:44px}
.m .pw-wmt{font-size:24px}
.pw-lgt{display:block;text-align:center;font-weight:900;color:#fff4dc;font-size:22px;line-height:1.1}
.pw-ecl{position:absolute;z-index:3;image-rendering:pixelated;width:264px;left:780px;top:16px;pointer-events:none}
.pw-info{position:absolute;z-index:3;left:46px;top:156px;width:312px}
.pw-lv{display:inline-block;font-weight:900;transform-origin:left 80%}
.pc .pw-lv{font-size:84px;line-height:76px;letter-spacing:-.02em}
.pc .pw-lv small{font-size:20px;font-weight:900;margin-left:6px;letter-spacing:0}
.m .pw-lv{font-size:24px;line-height:28px}
.m .pw-lv small{font-size:13px;margin-left:3px}
.pw-lv.pop{animation:pwPop .34s cubic-bezier(.2,.7,.3,1)}
@keyframes pwPop{0%{transform:scale(1.34)}100%{transform:scale(1)}}
.pw-barT{display:flex;justify-content:space-between;gap:10px;font-size:13px;font-weight:700;color:#b9a8d8;margin:16px 0 7px}
.pw-barT b,.pw-xpL b{color:#fff4dc;font-weight:900}
.pw-barB{height:12px;background:#0e0915;box-shadow:0 0 0 2px #0e0915;border-radius:6px;overflow:hidden}
.pw-barB i{display:block;height:100%;background:#f2b544;border-radius:6px;transition:width .6s cubic-bezier(.45,0,.55,1)}
.pw-now .pw-barB i,.pw-now .pw-rail i{transition:none}
.pw-top{position:relative;flex:1 1 auto;min-height:0}
.pw-prog{position:relative;z-index:5;flex:none;padding:12px 16px 0}
.m .pw-barB{height:9px;margin-top:10px}
.pw-xpL{display:flex;align-items:center;gap:8px;font-size:11px;font-weight:700;color:#b9a8d8;margin-top:6px}
.pw-xpN{position:relative;display:inline-flex;align-items:center;gap:6px}
.pw-dim{position:absolute;inset:0;z-index:24;background:rgba(10,6,16,.62);animation:pwDim .16s ease-out}
.pw-info.tip,.pw-prog.tip{z-index:25}
.pw-q{display:inline-flex}
.pw-q button{position:relative;width:16px;height:16px;margin:-1px 0;padding:0;border:1.5px solid #b9a8d8;border-radius:999px;background:none;color:#b9a8d8;font-size:10px;line-height:13px;font-weight:900;text-align:center;cursor:pointer}
.pw-q button::after{content:"";position:absolute;inset:-13px}
.pw-q button:hover,.pw-q button[aria-expanded=true]{border-color:#fff4dc;color:#fff4dc}
.pw-q button:focus-visible{outline:2px solid #fff4dc;outline-offset:2px}
.pw-pop{position:absolute;z-index:30;top:var(--py);left:0;width:236px;padding:10px 16px;border-radius:14px;background:#fff4dc;color:#24152f;box-shadow:0 12px 28px rgba(0,0,0,.5);animation:pwPop .16s ease-out;cursor:default}
.pw-q button[aria-expanded=true]::before{content:"";position:absolute;z-index:31;left:50%;top:var(--ay);width:14px;height:14px;margin-left:-7px;background:#fff4dc;transform:rotate(45deg);animation:pwPop .16s ease-out}
.pc .pw-q{--py:42px;--ay:33px}
.m .pw-q{--py:26px;--ay:17px}
.pw-pop .r{position:relative;display:flex;align-items:center;justify-content:space-between;height:34px;font-size:14px;font-weight:800;white-space:nowrap}
.pw-pop .r b{font-size:16px;font-weight:900;color:#24152f}
.pw-pop .up{height:40px;margin-top:4px;padding-top:4px;border-top:2px solid #ecdcbd;color:#c8500c}
.pw-pop .up b{font-size:14px;color:#c8500c}
.pw-pop .it{height:30px;margin-top:0;padding:0 0 6px;border:0}
@keyframes pwPop{from{opacity:0}}
@keyframes pwDim{from{opacity:0}}
.pw-up{display:flex;align-items:center;justify-content:center;width:100%;border:0;border-radius:3px;background:#ee6b1f;color:#fff;font-weight:900;white-space:nowrap;cursor:pointer;animation:pwGlow 3.2s ease-in-out infinite;transition:transform .12s,background-color .12s}
.pw-up:hover{background:#ff7d2e;transform:translateY(-2px)}
.pw-up:active{transform:translateY(1px)}
.pw-up:disabled{opacity:.55;cursor:default;transform:none}
@keyframes pwGlow{0%,100%{box-shadow:0 0 12px 0 rgba(238,107,31,.28)}50%{box-shadow:0 0 22px 3px rgba(255,128,48,.5)}}
.pw-up.done{justify-content:flex-start;cursor:default;animation:none;background:none;box-shadow:none;color:#fff4dc;text-align:left}
.pw-up.done:hover{transform:none;background:none}
.pw-up.done img{flex:none;image-rendering:pixelated;transform:rotate(-7deg)}
.pw-up.done span{display:block}
.pw-up.done small{display:block;font-weight:800;color:#c9b8ea}
.pc .pw-up{margin-top:26px;height:44px;font-size:16px}
.m .pw-up{margin-top:14px;height:42px;font-size:15px;padding:0 14px}
.pc .pw-up.done{margin-top:18px;height:68px;gap:18px;padding:0 0 0 4px;font-size:25px;line-height:29px}
.pc .pw-up.done img{width:48px;height:68px}
.pc .pw-up.done small{font-size:13px;line-height:18px}
.m .pw-up.done{margin-top:9px;height:51px;gap:14px;padding:0 0 0 3px;font-size:20px;line-height:23px}
.m .pw-up.done img{width:36px;height:51px}
.m .pw-up.done small{font-size:12px;line-height:16px}
.pw-show{position:absolute;z-index:4;cursor:grab;touch-action:pan-y;user-select:none;-webkit-user-select:none;--ry:0deg;--rx:0deg;--sp:0deg}
.pw-show.drag{cursor:grabbing}
.pc .pw-show{left:350px;top:20px;width:400px;height:440px}
.m .pw-show{left:40px;width:310px}
.pw-st3{position:absolute;perspective:1100px}
.pw-slab{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .25s cubic-bezier(.2,.7,.3,1)}
.pw-face{position:absolute;inset:0;overflow:hidden;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.pw-edge{position:absolute;inset:0;background:#3b1e54}
.pw-edge.d{background:#24102f}
.pw-shadow{position:absolute;border-radius:50%;background:#0b0610;animation:pwBobSh 3.6s ease-in-out infinite;transform-origin:50% 50%}
.pw-flt{position:absolute;inset:0;animation:pwBob 3.6s ease-in-out infinite}
.m .pw-flt{animation-name:pwBobM}
@keyframes pwBob{0%,100%{translate:0 0}50%{translate:0 -10px}}
@keyframes pwBobM{0%,100%{translate:0 0}50%{translate:0 -6px}}
@keyframes pwBobSh{0%,100%{scale:1;opacity:1}50%{scale:.84;opacity:.55}}
.pw-cbk{position:absolute;inset:0;border-radius:inherit;background:#150c1f;box-shadow:inset 0 0 0 var(--bw) var(--rc);overflow:hidden}
.pw-cbk.art{background-size:100% 100%;box-shadow:none}
.pw-cbk .pat{position:absolute;inset:0;background-image:${PAT};background-size:30px 30px;opacity:.32;image-rendering:pixelated}
.m .pw-cbk .pat{background-size:16px 16px}
.pw-cbk .ln{position:absolute;inset:calc(var(--bw) * 2.2);border-radius:5px;box-shadow:inset 0 0 0 2px var(--rc);opacity:.55}
.pw-cbk .lgc{position:absolute;left:50%;top:50%;width:74%;transform:translate(-50%,-50%)}
.pw-slab.pz > div{position:absolute;inset:0}
.pw-ly{filter:brightness(.32) saturate(.7)}
.pw-pf,.pw-pb{backface-visibility:hidden;-webkit-backface-visibility:hidden}
.pw-sil{position:absolute;inset:0;transform:scaleX(-1);filter:brightness(.55) saturate(.85)}
.pw-plate{position:absolute;left:50%;top:50%;width:46%;aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;background:#1a1026;box-shadow:inset 0 0 0 3px #2c1c40}
.pw-pb .lg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}
.pw-desc{position:absolute;z-index:5;pointer-events:none}
.pc .pw-desc{left:792px;top:262px;width:270px}
.m .pw-desc{left:16px;right:16px;bottom:8px;text-align:center}
.pw-nm{font-size:28px;font-weight:900;line-height:1.15;word-break:keep-all;overflow-wrap:anywhere}
.m .pw-nm{font-size:19px}
.pw-rr{font-size:14px;font-weight:800;margin-top:6px;color:#b9a8d8}
.pw-rr b{font-weight:900;margin-right:6px}
.m .pw-rr{font-size:12px;margin-top:3px}
.pw-fx{margin-top:14px;display:flex;flex-direction:column;gap:6px;list-style:none;padding:0}
.pw-fx li{display:flex;align-items:center;gap:9px;font-size:15px;font-weight:800;line-height:1.3;color:#fff4dc;word-break:keep-all}
.pw-fx li i{flex:none;width:7px;height:7px;transform:rotate(45deg);background:#f2b544}
.m .pw-fx{margin-top:8px;gap:2px;align-items:center}
.m .pw-fx li{font-size:12px;gap:7px;line-height:16px}
.m .pw-fx li i{width:5px;height:5px}
.pw-looks{display:flex;margin:15px 0 0 -7px;pointer-events:auto}
.pw-looks button{width:40px;height:40px;display:flex;align-items:center;justify-content:center;background:none;border:0;padding:0;cursor:pointer}
.pw-looks i{display:block;width:26px;height:26px;border-radius:50%;box-shadow:0 0 0 3px #150a20;transition:box-shadow .15s}
.pw-looks button[aria-pressed="true"] i{box-shadow:0 0 0 3px #150a20,0 0 0 5px #fff4dc}
.pw-looks button:focus-visible{outline:2px solid #fff4dc;outline-offset:-1px;border-radius:12px}
.m .pw-looks{justify-content:center;margin:4px 0 -8px}
.m .pw-looks i{width:22px;height:22px}
.pc .pw-trackbox{position:absolute;z-index:6;left:0;right:0;top:496px;bottom:0}
.m .pw-trackbox{position:relative;flex:none;height:228px;margin-top:4px}
.pw-track{position:absolute;inset:0}
.pw-vp{position:absolute;top:0;bottom:0;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;overscroll-behavior-x:contain}
.pw-vp::-webkit-scrollbar{display:none}
.pw-cards{user-select:none;-webkit-user-select:none}
@media (pointer:fine){.pw-vp{cursor:grab}}
.pw-vp.grabbing,.pw-vp.grabbing .pw-t{cursor:grabbing}
.pw-vp.grabbing .pw-t:hover{transform:none}
.pc .pw-vp{left:44px;right:44px}
.m .pw-vp{left:0;right:0}
.pw-cards{position:relative;height:100%}
.pw-t{position:absolute;top:18px;border:0;border-radius:12px;overflow:hidden;display:flex;flex-direction:column;align-items:center;text-align:center;cursor:pointer;background:#fff4dc;color:#24152f;transition:transform .15s}
.pw-t:hover{transform:translateY(-3px)}
.pc .pw-t{width:112px;height:196px;padding:30px 6px 0}
.m .pw-t{width:92px;height:154px;padding:24px 4px 0}
.pw-t.epic{background:#9b52f5;color:#fff}
.pw-t.legendary{background:#ffb020;color:#2a1206}
.pw-t.mythic{background:#e0409a;color:#fff}
.pw-t.relic{background:#3fe0d0;color:#0d2b28}
.pw-t.hop{animation:pwHop .42s ease-out both}
@keyframes pwHop{0%,100%{translate:0 0}45%{translate:0 -12px}}
.pw-art{image-rendering:pixelated;flex:none;display:grid;place-items:center}
.pc .pw-art{width:64px;height:64px;margin-bottom:12px}
.m .pw-art{width:46px;height:46px;margin-bottom:8px}
.pw-a1{font-size:16px;font-weight:900;line-height:1.15;word-break:keep-all;overflow-wrap:anywhere}
.pw-a1.long{font-size:14px;letter-spacing:-.02em}
.pw-a2{font-size:12px;font-weight:800;margin-top:3px;color:#8b6f9c;line-height:1.2;word-break:keep-all}
.m .pw-a1{font-size:13px}
.m .pw-a1.long{font-size:12px}
.m .pw-a2{font-size:10px}
.pw-t.epic .pw-a2,.pw-t.mythic .pw-a2{color:#fde9ff}
.pw-t.legendary .pw-a2{color:#6a3c06}
.pw-t.relic .pw-a2{color:#1f5a54}
.pw-chip{position:absolute;top:0;z-index:4;height:20px;padding:0 8px;font-size:11px;font-weight:900;display:grid;place-items:center;white-space:nowrap}
.pw-chip.free{left:0;border-radius:0 0 9px 0;background:#d9ccff;color:#2b1a4a}
.pw-chip.days{right:0;border-radius:0 0 0 9px;background:#24152f;color:#fff4dc}
.m .pw-chip{height:17px;padding:0 6px;font-size:10px}
.pw-t.got{background:#2b2140;color:#8a7aa8}
.pw-t.got .pw-art{filter:grayscale(1) brightness(.6)}
.pw-t.got .pw-a2{color:#6d5f87}
.pw-t.got .pw-chip.free{background:#4a3c64;color:#b9a8d8}
.pw-t.can{box-shadow:inset 0 0 0 3px #f2b544}
.pw-t.sel{outline:3px solid #fff4dc;outline-offset:2px;overflow:visible}
.pw-t.sel .pw-chip.free{border-radius:12px 0 9px 0}
.pw-t.sel .pw-chip.days{border-radius:0 12px 0 9px}
.pw-mk{position:absolute;right:0;top:0;z-index:4;width:36px;height:36px;border-radius:0 12px 0 0;clip-path:polygon(0 0,100% 0,100% 100%);transform-origin:100% 0}
.m .pw-mk{width:30px;height:30px}
.pw-mk svg{position:absolute;right:6px;top:6px}
.m .pw-mk svg{right:5px;top:5px}
.pw-mk.lk{background:#24152f;color:#fff4dc}
.pw-mk.lk svg{width:10px;height:12px}
.pw-mk.ck{background:#fff4dc;color:#2b2140}
.pw-mk.ck svg{width:12px;height:12px}
.pw-mk.nw{background:#f2b544;color:#2a1206;animation:pwStamp .42s cubic-bezier(.2,.7,.3,1) both}
@keyframes pwStamp{0%{opacity:0;transform:scale(2.2)}35%{opacity:1}100%{opacity:1;transform:scale(1)}}
.pw-mk.lk.out{animation:pwUnl .5s ease-in both}
@keyframes pwUnl{0%{transform:scale(1)}40%{transform:scale(1.35)}100%{transform:scale(0);opacity:0}}
.pw-fl{position:absolute;inset:0;z-index:3;background:#fff4dc;opacity:0;pointer-events:none;animation:pwFl .5s ease-out both}
@keyframes pwFl{0%{opacity:0}30%{opacity:.7}100%{opacity:0}}
.pw-rail{position:absolute;height:6px;border-radius:3px;background:#3a2a52}
.pc .pw-rail{top:234px}
.m .pw-rail{top:190px}
.pw-rail i{position:absolute;left:0;top:0;bottom:0;background:#f2b544;border-radius:3px;transition:width .6s cubic-bezier(.45,0,.55,1)}
.pw-nd{position:absolute;width:14px;height:14px;margin-left:-7px;transform:rotate(45deg);background:#2f2244;border:2px solid #3a2a52;transition:background-color .2s,border-color .2s}
.pc .pw-nd{top:230px}
.m .pw-nd{top:186px;width:12px;height:12px;margin-left:-6px}
.pw-nd.on{background:#f2b544;border-color:#f2b544}
.pw-nd.next{background:#190d22;border-color:#fff4dc}
.pw-nn{position:absolute;width:40px;margin-left:-20px;text-align:center;font-size:13px;font-weight:900;color:#7d6c9c;line-height:1.2}
.pc .pw-nn{top:250px}
.m .pw-nn{top:204px;font-size:11px}
.pw-nn.on{color:#fff4dc}
.pw-arw{position:absolute;z-index:8;top:218px;width:32px;height:32px;display:grid;place-items:center;color:#fff4dc;border:0;border-radius:8px;background:none;cursor:pointer}
.pw-arw:hover{background:rgba(255,244,220,.08)}
.pw-arw:disabled{color:#4a3a64;cursor:default;background:none}
.pw-arw.l{left:6px}
.pw-arw.r{right:6px}
.pw-bg2{position:fixed;inset:0;z-index:130;display:flex;align-items:center;justify-content:center;background:rgba(10,8,14,.62)}
.pw-cf{position:relative;overflow:hidden;border-radius:14px;background:#1d1229;box-shadow:0 0 0 2px #3a2a52,0 30px 70px -20px rgba(0,0,0,.85);color:#fff4dc;display:flex;animation:tierIn .28s cubic-bezier(.16,1,.3,1)}
.pw-cf button{font-family:inherit}
.pw-cf.pc{width:780px}
.pw-cf.m{flex-direction:column;width:354px}
.pw-hero{position:relative;overflow:hidden;flex:none;background:#07060c}
.pw-hsky{position:absolute;inset:0;background-color:#07060c;background-repeat:no-repeat;image-rendering:pixelated;pointer-events:none}
.pc .pw-hero{width:340px}
.m.low .pw-trackbox{height:204px}.m.low .pw-t{height:130px;padding-top:14px}.m.low .pw-rail{top:166px}.m.low .pw-nd{top:162px}.m.low .pw-nn{top:180px}
.m.w .pw-head{left:20px}.m.w .pw-wm{width:190px}
.m.w .pw-prog{position:absolute;left:20px;top:116px;width:240px;padding:0}
.m.w .pw-lv{font-size:68px;line-height:64px;letter-spacing:-.02em}.m.w .pw-lv small{font-size:18px;margin-left:5px;letter-spacing:0}
.m.w .pw-barB{margin-top:18px}.m.w .pw-up{margin-top:20px}.m.w .pw-up.done{margin-top:18px}
.m.w .pw-desc{left:268px;bottom:14px}.m.w .pw-nm{font-size:22px}.m.w .pw-rr{font-size:13px}
.m .pw-hero{height:214px}
.pc .pw-hsky{background-size:1600px 400px;background-position:-660px bottom}
.m .pw-hsky{background-size:1100px 275px;background-position:-430px bottom}
.pw-hero .ec{position:absolute;image-rendering:pixelated;pointer-events:none}
.pc .pw-hero .ec{right:-56px;top:56px;width:250px}
.m .pw-hero .ec{right:-30px;top:14px;width:150px}
.pw-hero .wm{position:absolute;z-index:2;image-rendering:pixelated;pointer-events:none;margin:0}
.pc .pw-hero .wm{left:24px;top:24px;width:190px;font-size:28px}
.m .pw-hero .wm{left:16px;top:14px;width:120px;font-size:20px}
.pw-cf.pc .pw-show.pw-hs{left:66px;top:100px;width:400px;height:440px;zoom:.64}
.pw-cf.m .pw-show.pw-hs{left:58px;top:10px;width:310px;height:200px}
.pw-hvs{position:absolute;inset:0;z-index:2}
.pw-hv{position:absolute;inset:0}
.pw-hv.pre{opacity:.01;pointer-events:none}
.pw-hv.in{animation:pwHin .52s cubic-bezier(.2,.8,.3,1)}
.pw-hv.out{animation:pwHout .4s cubic-bezier(.5,0,.8,.4) both;pointer-events:none}
@keyframes pwHin{from{opacity:0;transform:perspective(900px) translateX(110px) rotateY(-58deg)}to{opacity:1;transform:perspective(900px) translateX(0) rotateY(0)}}
@keyframes pwHout{from{opacity:1;transform:perspective(900px) translateX(0) rotateY(0)}to{opacity:0;transform:perspective(900px) translateX(-110px) rotateY(58deg)}}
.pw-cf.m .pw-hv.bar .pw-show.pw-hs{left:22px}
.pw-hv.sm .pw-show.pw-hs{scale:1.22}
.pc .pw-hv.sm .pw-show.pw-hs{scale:1.34}
.pw-hn{position:absolute;z-index:6;left:24px;right:24px;bottom:22px;font-size:17px;font-weight:900;word-break:keep-all;pointer-events:none;-webkit-text-stroke:4px #150b1e;paint-order:stroke fill;animation:pwPop .3s ease-out}
.m .pw-hn{left:16px;right:auto;max-width:130px;bottom:14px;font-size:15px;line-height:1.2}
.pw-hn span{display:block;font-size:12px;font-weight:800;margin-top:2px}
.pw-cfb{position:relative;flex:1}
.pc .pw-cfb{padding:30px 30px 24px}
.m .pw-cfb{padding:18px 20px 18px}
.pw-x2{position:absolute;right:10px;top:10px;width:32px;height:32px;display:grid;place-items:center;color:#fff4dc;border:0;border-radius:8px;background:none;cursor:pointer}
.pw-x2:hover{background:rgba(255,244,220,.1)}
.pw-k1{font-size:14px;font-weight:900;color:#b9a8d8}
.pw-h{font-size:30px;line-height:1.1;margin-top:2px;font-weight:900;letter-spacing:-.01em}
.m .pw-h{font-size:24px}
.pw-st{margin-top:20px;display:flex;align-items:center;gap:18px}
.pw-st div{display:flex;flex-direction:column}
.pw-st b{font-size:30px;font-weight:900;line-height:1}
.pw-st span{font-size:12px;font-weight:800;color:#b9a8d8;margin-top:5px}
.pw-st i{width:2px;height:40px;background:#3a2a52}
.pw-st div{white-space:nowrap}
.pw-st .bf b{color:#f2b544}
.pw-st .bf span{color:#e8c98a}
.m .pw-st{margin-top:14px;gap:14px}
.m .pw-st b{font-size:24px}
.pw-pr{margin-top:22px;padding-top:18px;border-top:2px solid #2e2142;display:flex;align-items:center;gap:8px}
.m .pw-pr{margin-top:16px;padding-top:14px}
.pw-pr svg{image-rendering:pixelated}
.pw-pr b{font-size:30px;font-weight:900;line-height:1}
.pw-pr .u{font-size:14px;font-weight:900;color:#b9a8d8;margin-top:6px}
.pw-sale{margin-left:auto;text-align:right;font-size:13px;line-height:17px;font-weight:800;color:#c9b8ea;white-space:nowrap}
.pw-pr.on .pw-sale b{display:block;font-size:24px;line-height:28px;font-weight:900;letter-spacing:-.01em;color:#f2b544}
.m .pw-pr.on .pw-sale b{font-size:20px;line-height:24px}
.m .pw-sale{font-size:12px;line-height:16px}
.pw-pr.on{gap:9px}
.pw-pr.on b{font-size:48px;letter-spacing:-.02em}
.m .pw-pr.on b{font-size:40px}
.pw-pr.on .u{font-size:17px;margin-top:16px}
.m .pw-pr.on .u{font-size:15px;margin-top:13px}
.pw-pr s{margin-right:5px;font-size:28px;line-height:1;font-weight:900;color:#a596c4;text-decoration-thickness:3px;text-decoration-color:#ee6b1f}
.m .pw-pr s{font-size:24px}
.pw-bal{margin-top:6px;font-size:12px;font-weight:700;color:#b9a8d8}
.pw-bal b{color:#fff4dc;font-weight:900}
.pw-bal .short{color:#ff8a7a;font-weight:900}
.pw-ag{margin-top:18px;display:flex;align-items:center;justify-content:space-between;gap:10px}
.pw-ag label{display:flex;align-items:center;gap:9px;font-size:13px;font-weight:800;cursor:pointer}
.pw-ag label:has(input:focus-visible) .pw-tk{outline:2px solid #fff4dc;outline-offset:2px}
.pw-tk{width:18px;height:18px;border-radius:4px;box-shadow:inset 0 0 0 1.5px rgba(255,244,220,.4);display:grid;place-items:center;color:#fff;flex:none}
.pw-tk svg{width:11px;height:11px;opacity:0}
.pw-ag.on .pw-tk{background:#ee6b1f;box-shadow:none}
.pw-ag.on .pw-tk svg{opacity:1}
.pw-ag a{font-size:11px;font-weight:700;color:#b9a8d8;text-decoration:underline;text-underline-offset:2px;padding:6px 0 6px 8px}
.pw-ok{display:block;width:100%;margin-top:16px;height:50px;border:0;border-radius:3px;background:#ee6b1f;color:#fff;font-size:16px;font-weight:900;cursor:pointer;transition:background-color .12s}
.pw-ok:hover:not(:disabled){background:#ff7d2e}
.pw-ok:disabled{background:#3a2c4e;color:rgba(255,244,220,.38);cursor:default}
.m .pw-ok{height:46px;font-size:15px}
.pw-nt{margin-top:10px;text-align:center;font-size:11px;font-weight:700;color:#8d7cae}
@media (prefers-reduced-motion:reduce){.pw-pop,.pw-dim,.pw-q button::before{animation:none}.pw-flt,.pw-shadow,.pw-up,.pw-t.hop,.pw-lv.pop,.pw-hv,.pw-hn{animation:none}.pw-hv.out{visibility:hidden}}
`;
