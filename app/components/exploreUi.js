"use client";

// 📌 항해 창 공용 부품(2026-12-31 ExploreWindow 에서 옮김 — PC 판 ExploreWindow.js 와 폰 · 폴드 판 ExplorePhone.js 가 같이 쓴다). 값과 모양은 옮기기 전 그대로
import { MASTERY_MAX } from "@/lib/explorePlanets";
import { SHEET_F, rowsOf } from "@/lib/exploreSheet";

export const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 배 그림 띠(public/explore/ship.png — .claude/mockups/season3/_bake_ship.mjs): 48칸 × 16방향, 줄 0 · 1 기본 항행 불꽃(짧은 시안) · 2 · 3 초고속 불꽃(긴 흰 · 호박)
//   11/8 운영자 "커진 건 좋은데 행성 하나보다 크냐" — 지도 위 배는 40칸(k 1.15), 행성 화면 · 도착 장면은 ship-big.png 48칸(k 1.4)
export const SHIP = 40 * 3, SHIP_BG = `${SHIP * 16}px ${SHIP * 4}px`;
export const SHIP_BIG = 48 * 3, SHIP_BIG_BG = `${SHIP_BIG * 16}px ${SHIP_BIG * 4}px`;
// 📌 11/15 기체별 그림(.claude/mockups/season3/_bake_craft.mjs — 손으로 칠한 무미익 스텔스기): silver 은빛 날개 · shadow 그림자 날개. 안 고른 사람은 은빛
export const craftKey = (c) => (c === "shadow" ? "shadow" : "silver");
export const shipSrc = (c) => `/explore/ship-${craftKey(c)}.png`;
export const shipBigSrc = (c) => `/explore/ship-big-${craftKey(c)}.png`;
export const CRAFT_KEYS = ["silver", "shadow"];
// 기체 효과 한 줄 — 관리 › 항해 값으로(게임 아이템 문구)
export const craftFx = (k, R = {}) => (k === "silver" ? `항행 시간 −${R.silverTravel ?? 15}%` : `탐사 XP +${R.shadowXp ?? 10}%`);
export const flameRow = (mode, flick) => (mode === "hyper" ? 2 : 0) + (flick ? 1 : 0);
export const dirOf = (ang) => Math.round((((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * 16) % 16;
export const reduced = () => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};
export const nodeOf = (v, k) => v?.nodes?.find((n) => n.key === k) || null;
export const sheetSize = (k, w, h) => `${w * SHEET_F}px ${h * rowsOf(k)}px`;
// 띠 넘기기 — 가로는 한 줄(SHEET_F 칸)을 dur/줄 수 동안, 세로는 dur 동안 줄 수만큼. 같은 늦춤이면 두 움직임이 맞물린다
export const sheetAnim = (k, name, h, dur, delay = 0) => {
  const r = rowsOf(k), d = delay ? ` ${delay}s` : "";
  return r === 1 ? `${name} ${dur}s steps(${SHEET_F})${d} infinite` : `${name} ${dur / r}s steps(${SHEET_F})${d} infinite, explore-sheet-y${h}-${r} ${dur}s steps(${r})${d} infinite`;
};
// 📌 우주 UI(11/7 운영자 "UI 좀 우주 느낌나게 해 이런 거 말고 전체 다" → 시안 .claude/mockups/season3/explorespace.mjs 「이대로 진행」)
//    도트 테 상자 · 금색 매달린 탭을 걷고: 모서리를 깎은 판(평평한 반투명 남색 + 또렷한 1px 선, 흐림 · 빛 번짐 없음) · 가는 선 · 고정폭 숫자
export const SP = { line: "rgba(127,233,255,.42)", hi: "#7fe9ff", fill: "rgba(8,10,30,.84)", sel: "rgba(127,233,255,.1)", text: "#e6efff", sub: "#93a6cf", dim: "#56628a", amber: "#ffc35a", red: "#ff7a90", ink: "#06101e", soft: "rgba(127,233,255,.16)" };
export const cutPoly = (k) => `polygon(${k}px 0, 100% 0, 100% calc(100% - ${k}px), calc(100% - ${k}px) 100%, 0 100%, 0 ${k}px)`;
// 깎은 판 — 바깥(선 색) 안에 채움을 1px 들여 넣어 테를 만든다(테도 모서리를 따라 깎인다)
export const frameOut = (k = 12, line = SP.line) => ({ clipPath: cutPoly(k), background: line, padding: 1, boxSizing: "border-box", border: 0 });
export const frameIn = (k = 12, fill = SP.fill) => ({ clipPath: cutPoly(Math.max(0, k - 0.5)), background: fill, width: "100%", height: "100%", boxSizing: "border-box" });
export const NUM = { fontVariantNumeric: "tabular-nums" };
// 📌 2027-01-01 PC 항해는 테 없이 단단한 판(운영자 "pc도 항해 모바일처럼 ui 좀 깔쌈하게" · "ui를 다듬으라고 옮기지 말고") — 화면 뿌리에서 --ex-line · --ex-fill 로 한 번에 바꾼다. 폰 · 보스전은 예전 값
export function Frame({ cut = 12, line = "var(--ex-line, rgba(127,233,255,.42))", fill = "var(--ex-fill, rgba(8,10,30,.84))", style, inner, children, as: Tag = "div", ...rest }) {
  return (
    <Tag {...rest} style={{ ...frameOut(cut, line), ...style }}>
      <div style={{ ...frameIn(cut, fill), ...inner }}>{children}</div>
    </Tag>
  );
}
// 주 단추(출발 · 계속 · 확인) — 시안 칸 채움 + 진한 글자, 못 누르면 옅게
export const mainBtn = (on = true, k = 10) => ({ clipPath: cutPoly(k), background: on ? SP.hi : "rgba(127,233,255,.14)", color: on ? SP.ink : SP.dim, border: 0, outline: "none", fontWeight: 900, cursor: on ? "pointer" : "default" });
// 곁 단추(기체 바꾸기 · 탐구에서 보기) — 테 없이 옅은 시안 채움
export const softBtn = (k = 10) => ({ clipPath: cutPoly(k), background: "rgba(127,233,255,.16)", color: "#fff", border: 0, outline: "none", fontWeight: 900, cursor: "pointer", whiteSpace: "nowrap" });
// 연료 칸 줄 — part(0~1): 다음 빈 칸이 시간 충전만큼 차오른 몫(11/15 시안 — 왼쪽부터 같은 색, 경계는 딱 끊김)
export function Cells({ n, of, col = SP.hi, w = 13, h = 10, gap = 3, flash = null, part = 0 }) {
  return (
    <span style={{ display: "flex", gap }}>
      {Array.from({ length: of }, (_, i) => {
        const fill = flash != null && i >= n && i < flash ? "#ffffff" : i < n ? col : i === n && part > 0 ? `linear-gradient(to right, ${col} ${Math.round(part * 100)}%, ${SP.soft} ${Math.round(part * 100)}%)` : SP.soft;
        return <i key={i} style={{ width: w, height: h, background: fill }} />;
      })}
    </span>
  );
}
// 시간 충전 간격 글 「4시간」 · 「90분」
export const fmtRegen = (min) => (min % 60 === 0 ? `${min / 60}시간` : `${min}분`);
export const clock = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
// 📌 11/7 운영자 "이 화면을 제발 도착 이후에도 계속 보고 싶다구 · 탐사하고 나서도" → 「행성 화면 기본 + 탭 추가」: 행성(지금 머무는 행성 큰 화면) · 지도 · 탐구 · 기록
export const TABS = [
  { k: "orbit", l: "행성" },
  { k: "map", l: "지도" },
  { k: "atlas", l: "탐구" },
  { k: "log", l: "기록" },
];
export function TabIcon({ k, on }) {
  const ink = on ? "#ffffff" : "currentColor", accent = SP.hi;
  return (
    <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="none" stroke={ink} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ color: ink, flexShrink: 0 }}>
      {k === "orbit" && (
        <>
          <circle cx="12" cy="12" r="5.6" fill={accent} fillOpacity={on ? 0.3 : 0.14} />
          <circle cx="12" cy="12" r="5.6" />
          <ellipse cx="12" cy="12" rx="10.4" ry="3.3" transform="rotate(-22 12 12)" />
        </>
      )}
      {k === "map" && (
        <>
          <circle cx="12" cy="12" r="9.2" />
          <path d="M12 4.6 14.2 12 12 19.4 9.8 12z" fill={accent} fillOpacity={on ? 0.9 : 0.5} />
          <path d="M12 12 14.2 12 12 19.4z" fill={ink} stroke="none" />
        </>
      )}
      {k === "atlas" && (
        <>
          <path d="M3.5 13.2 15.4 6.4l2.1 3.7-11.9 6.8z" fill={accent} fillOpacity={on ? 0.25 : 0.14} />
          <path d="M3.5 13.2 15.4 6.4l2.1 3.7-11.9 6.8z" />
          <path d="M15.4 6.4 17.6 5.1l2.1 3.7-2.2 1.3" />
          <path d="M10.6 14.6 8.2 20.5M10.6 14.6l3.2 5.9" />
        </>
      )}
      {k === "log" && (
        <>
          <path d="M5 4.5h11.5a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2z" fill={accent} fillOpacity={on ? 0.2 : 0.1} />
          <path d="M5 4.5h11.5a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2z" />
          <path d="M5 18a2 2 0 0 1 2-2h11.5" />
          <path d="M12.5 4.5v6l1.8-1.3 1.8 1.3v-6" fill={accent} fillOpacity={on ? 0.9 : 0.5} />
        </>
      )}
    </svg>
  );
}
// ── 행성별 콘텐츠(11/8 lib/explorePlanets.js) — 날씨 아이콘 · 숙련 점 · 정보 판 아이콘. 날씨 · 정박은 행성 화면 정보 판에서만("지도에서는 빼기") ──
// 11/8 날씨 6종 — 부정 둘(성운 안개 · 전파 교란) 아이콘 · 색은 운영자 결정 그대로
export const WX_COL = { wind: SP.amber, meteor: SP.hi, storm: "#b89cff", calm: "#a9b8e0", fog: "#8c8fb8", jam: SP.red };
export const WX_PATH = {
  fog: <path d="M3 9c3-2 6 2 9 0s6-2 9 0M3 14c3-2 6 2 9 0s6-2 9 0M3 19c3-2 6 2 9 0s6-2 9 0" />,
  jam: <><path d="M5 12a10 10 0 0 1 14 0M8 15a6 6 0 0 1 8 0" /><circle cx="12" cy="18" r="1.5" /><path d="M4 4l16 16" /></>,
  storm: <path d="M13 3 6 13h5l-2 8 8-11h-5z" />,
  wind: <><circle cx="7" cy="12" r="4" /><path d="M14 8h7M15 12h6M14 16h7" /></>,
  meteor: <><path d="M21 3 11 13M17 3l-7 7M21 8l-6 6" /><circle cx="7.5" cy="16.5" r="3" /></>,
  calm: <path d="M16 4a8 8 0 1 0 4 12A7 7 0 0 1 16 4z" />,
};
export function WxIcon({ k, size = 16 }) {
  return <svg aria-hidden viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={WX_COL[k]} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block", flexShrink: 0 }}>{WX_PATH[k]}</svg>;
}
// 숙련 막대 — 다섯 칸, 채운 칸은 시안(5단계는 금색), 빈 칸은 어두운 남색
export const SEG_OFF = "#3a4266";
export function SegBar({ n, w = 18, h = 4, gap = 4 }) {
  return (
    <span aria-hidden style={{ display: "inline-flex", gap, alignItems: "center" }}>
      {Array.from({ length: MASTERY_MAX }, (_, i) => <i key={i} style={{ display: "block", width: w, height: h, background: i < n ? (n >= MASTERY_MAX ? SP.amber : SP.hi) : SEG_OFF }} />)}
    </span>
  );
}

// 📌 2027-01-01 운영자 "어떤 지역은 아래로 내려가고 어떤 지역은 위로 올라가는 현상 없애라" — 지역마다 줄 수가 달라도 자리가 안 움직이게,
//    모든 지역의 글을 투명하게 겹쳐 깔아 가장 긴 것만큼 높이를 잡고 고른 지역만 보인다
export function Hold({ list, cur, render }) {
  return (
    <div style={{ display: "grid", minWidth: 0 }}>
      {list.map((n) => <div key={n.key} aria-hidden={n.key === cur ? undefined : true} style={{ gridArea: "1 / 1", minWidth: 0, visibility: n.key === cur ? "visible" : "hidden" }}>{render(n)}</div>)}
    </div>
  );
}
