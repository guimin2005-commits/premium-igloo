"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import TierEmblem from "../components/TierEmblem";
import AvatarFrame from "../components/AvatarFrame";
import { OUT_ANIM, OUT_DOWN } from "../components/usePresence";
import { seasonBanner } from "@/lib/seasonBanners";

const SkinFrame = dynamic(() => import("../components/SkinFrame"), { ssr: false });

// 📌 지난 시즌 창(2026-12-26 운영자 시안 「이걸로 만들어」 — 숫자만 있던 판은 "좀 볼품 없네")
//    위 = 그 시즌 배너, 왼쪽 = 그 시즌을 끝낸 내 카드(종료 레벨 · 등급, 보상으로 받은 프로필 테두리와 깃발), 오른쪽 = 순위 · 시즌 누적 XP 크게 + 네 값
//    판 색은 배너 끝 색(lib/seasonBanners.js tone)이라 그림이 판으로 이어진다. 배너가 없는 시즌은 글자 머리
//    📌 두 판(가로 880 × 538 · 세로 390 × 606)을 정한 크기로 그리고 화면에 맞춰 통째로 줄인다 — 창 안 스크롤이 생기지 않는다
const WIDE = { w: 880, h: 538 }, TALL = { w: 390, h: 606 };
const PLAIN = { bg: "#131313", ink: "#ffffff", sub: "#a3a3a3", pc: 1, m: 1 };
const CARD = { w: 360, h: 556 };
const CSS = `@keyframes pastUp { from { opacity: 0; transform: translateY(20px); } }
.past-up { animation: pastUp .5s cubic-bezier(0.2,0.8,0.2,1) backwards; }
@media (prefers-reduced-motion: reduce) { .past-up { animation: none; } }`;

const fitNow = () => {
  const vw = window.innerWidth, vh = window.innerHeight;
  if (vw >= 920 || (vw > vh && vw >= 640)) return { wide: true, k: Math.min(1, (vw - 32) / WIDE.w, (vh - 24) / WIDE.h) };
  if (vw >= 640) return { wide: false, k: Math.min(1.25, (vw - 40) / TALL.w, (vh - 48) / TALL.h) };
  const k = Math.min(vw / TALL.w, (vh * 0.95) / TALL.h);
  return { wide: false, k, sheet: k * TALL.w >= vw - 1 };
};
function useFit() {
  const [fit, setFit] = useState(fitNow);
  useEffect(() => {
    const on = () => setFit(fitNow());
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return fit;
}

// 어두운 카드 위 등급 글자 — 등급 색을 흰 쪽으로 조금
const lighten = (hex, t) => `#${[1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(v + (255 - v) * t).toString(16).padStart(2, "0"); }).join("")}`;
// 글자 폭 어림 — 한글 1 · 그 밖 0.62
const span = (s) => [...String(s)].reduce((a, c) => a + (/[ᄀ-ᇿ㄰-㆏가-힣一-鿿]/.test(c) ? 1 : 0.62), 0);

// 그 시즌을 끝낸 내 카드 — 360 × 556 으로 그려 줄인다(아이언은 받은 테두리 · 깃발이 없다)
function EndCard({ w, tier, level, who }) {
  const k = w / CARD.w;
  const prize = tier.key === "iron" ? "" : tier.key;
  const lv = Number(level || 0).toLocaleString();
  const name = who?.name || "";
  // 이름 — 한 줄에 22px 이상으로 들어가면 한 줄, 아니면 두 줄로 접어 조금 더 크게(자르지 않는다)
  const len = Math.max(1, span(name)), one = Math.floor(180 / len);
  const nameSize = one >= 22 ? Math.min(30, one) : Math.max(17, Math.min(22, Math.floor(300 / len)));
  return (
    <div className={`relative ${prize ? "" : "overflow-hidden"}`} style={{ width: w, height: Math.round(CARD.h * k), borderRadius: 24 * k, boxShadow: `${prize ? "" : "0 0 0 1px rgba(255,255,255,0.12), "}0 16px 30px -12px rgba(20,8,40,0.55)` }}>
      <div className="absolute left-0 top-0" style={{ width: CARD.w, height: CARD.h, transform: `scale(${k})`, transformOrigin: "0 0", borderRadius: 24, background: "#161616" }}>
        {prize ? <SkinFrame skin={`rank_${prize}`} /> : <span aria-hidden className="absolute inset-0" style={{ borderRadius: 24, boxShadow: "inset 0 0 0 3px rgba(255,255,255,0.16)" }}></span>}
        <div className="absolute flex items-center justify-center" style={{ left: 28, top: 28, width: 96, height: 96 }}>
          {who?.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={who.image} alt="" draggable={false} className="relative rounded-full object-cover" style={{ width: 68, height: 68 }} />
          ) : (
            <span className="relative rounded-full flex items-center justify-center font-black" style={{ width: 68, height: 68, fontSize: 26, background: "rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)" }}>{(name || "?").slice(0, 1)}</span>
          )}
          <AvatarFrame frame={prize} px={68} />
        </div>
        <div className="absolute flex items-center" style={{ left: 138, top: 28, width: 190, height: 80 }}>
          <b className="font-black" style={{ fontSize: nameSize, lineHeight: 1.25, color: "#fff", letterSpacing: "-0.02em", overflowWrap: "anywhere" }}>{name}</b>
        </div>
        <span className="absolute font-black" style={{ left: 34, top: w < 180 ? 184 : 194, fontSize: w < 180 ? 23 : 15, letterSpacing: w < 180 ? "0.08em" : "0.2em", color: "#8b8b90" }}>LEVEL</span>
        <b className="absolute font-black tabular-nums whitespace-nowrap" style={{ left: 30, top: 216, fontSize: lv.length > 3 ? 78 : 112, lineHeight: "112px", letterSpacing: "-0.05em", color: "#fff" }}>{lv}</b>
        <div className="absolute flex items-center" style={{ left: 38, bottom: 44, gap: 22 }}>
          <TierEmblem tier={tier} size={64} />
          <b className="font-black whitespace-nowrap" style={{ fontSize: Math.min(42, Math.floor(186 / span(tier.name))), lineHeight: "54px", letterSpacing: "-0.03em", color: lighten(tier.c, 0.35) }}>{tier.name}</b>
        </div>
      </div>
    </div>
  );
}

/** 지난 시즌 창 판 — h: 지난 시즌 기록 한 줄 · tier: 종료 등급 · season: lib/season 항목(없을 수 있음) · 바탕막과 닫기 처리는 부르는 쪽 */
export default function PastSeason({ h, tier, season, period, who, leaving, onClose, boxRef, closeRef }) {
  const { wide, k, sheet } = useFit();
  const S = wide ? WIDE : TALL;
  const art = seasonBanner(h.season);
  const tone = art?.tone || PLAIN;
  const name = season?.name || h.name || "";
  const artW = wide ? WIDE.w : TALL.w;
  const artH = art ? Math.round((wide ? artW / 4 : (artW * 2) / 3) * (wide ? tone.pc : tone.m)) : wide ? 205 : 190;

  const rank = h.seasonRank > 0 ? h.seasonRank : h.rank;
  const xp = h.seasonXp > 0 ? Number(h.seasonXp).toLocaleString() : "—";
  const days = season ? Math.round((Date.parse(season.end) - Date.parse(season.start)) / 86400000) + 1 : 0;
  const voice = h.voiceSec == null ? ["—"] : h.voiceSec >= 3600 ? [Math.floor(h.voiceSec / 3600).toLocaleString(), "시간"] : [String(Math.floor(h.voiceSec / 60)), "분"];
  const cells = [
    ["최고 레벨", `Lv ${Math.max(Number(h.maxLevel) || 0, Number(h.level) || 0).toLocaleString()}`],
    ["시즌 패스", h.passMax > 0 ? Number(h.passTier || 0).toLocaleString() : "—", h.passMax > 0 ? `/ ${Number(h.passMax).toLocaleString()}` : ""],
    ["음성 시간", ...voice],
    ["출석", h.attendDays == null ? "—" : Number(h.attendDays).toLocaleString(), h.attendDays == null ? "" : days > 0 ? `/ ${days}일` : "일"],
  ];

  const rankText = rank > 0 ? `#${rank.toLocaleString()}` : "—";
  const rankSize = rank > 0 ? (wide ? 52 : 40) * (rankText.length > 4 ? 0.72 : rankText.length > 3 ? 0.84 : 1) : 24;
  const xpSize = h.seasonXp > 0 ? (wide ? 52 : 29) * (xp.length > 11 ? 0.82 : 1) : 24;
  const label = { fontSize: wide ? 13 : 12, lineHeight: "18px", fontWeight: 800, color: tone.sub };
  const unit = (size) => ({ marginLeft: 5, fontSize: size, fontWeight: 800, letterSpacing: 0, color: tone.sub });
  const big = (size, line) => ({ marginTop: 2, fontSize: size, lineHeight: `${line}px`, fontWeight: 900, letterSpacing: "-0.04em", whiteSpace: "nowrap" });
  const up = (ms) => ({ animationDelay: `${ms}ms` });

  return (
    <div
      ref={boxRef}
      className={`${leaving ? "" : "desk-in "}relative overflow-hidden text-left`}
      style={{
        width: S.w * k,
        margin: sheet ? 0 : 12,
        background: tone.bg,
        color: tone.ink,
        borderRadius: sheet ? "24px 24px 0 0" : 24,
        paddingBottom: sheet ? "env(safe-area-inset-bottom)" : undefined,
        boxShadow: "0 0 0 1px rgba(255,255,255,0.12)",
        animation: leaving ? (sheet ? OUT_DOWN : OUT_ANIM) : undefined,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <style>{CSS}</style>
      <div style={{ height: S.h * k }}>
        <div className="relative tabular-nums" style={{ width: S.w, height: S.h, transform: `scale(${k})`, transformOrigin: "0 0" }}>
          <div className="absolute left-0 top-0 w-full overflow-hidden" style={{ height: artH }}>
            {art ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={wide ? art.pc : art.m} alt={`시즌 ${h.season} ${name}`} draggable={false} className="block w-full max-w-none h-auto" />
            ) : (
              <p className="absolute inset-x-6 font-black" style={{ top: wide ? 40 : 56, fontSize: wide ? 44 : 32, lineHeight: 1.2, letterSpacing: "-0.03em", textAlign: "center" }}>
                <span style={{ color: "#e91e3f", marginRight: 10 }}>S{h.season}</span>{name}
              </p>
            )}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="absolute rounded-full flex items-center justify-center transition-transform hover:scale-105 outline-none focus-visible:ring-2 focus-visible:ring-white"
            style={{ right: wide ? 16 : 12, top: wide ? 16 : 12, width: 36, height: 36, background: "rgba(20,10,45,0.6)", zIndex: 2 }}
          >
            <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>

          <div className="absolute past-up" style={{ left: wide ? 44 : 20, top: wide ? 146 : 213, ...up(120) }}>
            <EndCard w={wide ? 224 : 144} tier={tier} level={h.level} who={who} />
          </div>

          {period && <p className="absolute" style={{ ...label, left: wide ? 312 : 186, top: wide ? 236 : 264 }}>{period}</p>}
          <div className="absolute past-up" style={{ left: wide ? 312 : 186, top: wide ? 282 : 296, ...up(200) }}>
            <p style={label}>순위</p>
            <p style={big(rankSize, wide ? 60 : 46)}>{rankText}{rank > 0 && h.total > 0 && <span style={unit(wide ? 16 : 13)}>/ {h.total.toLocaleString()}</span>}</p>
          </div>
          <div className="absolute past-up" style={{ left: wide ? 496 : 186, top: wide ? 282 : 372, ...up(260) }}>
            <p style={label}>시즌 누적 XP</p>
            <p style={big(xpSize, wide ? 60 : 36)}>{xp}</p>
          </div>
          <div className="absolute grid past-up" style={{ ...(wide ? { left: 312, right: 40, top: 426, gridTemplateColumns: "184px 1fr 1fr auto" } : { left: 20, right: 20, top: 458, gridTemplateColumns: "1fr 1fr", gap: "14px 20px" }), ...up(320) }}>
            {cells.map(([l, v, u]) => (
              <div key={l}>
                <p style={label}>{l}</p>
                <p style={{ marginTop: 3, fontSize: 24, lineHeight: "30px", fontWeight: 900, letterSpacing: "-0.025em", whiteSpace: "nowrap" }}>{v}{u && <span style={unit(13)}>{u}</span>}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
