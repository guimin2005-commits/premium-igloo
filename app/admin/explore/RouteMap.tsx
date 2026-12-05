"use client";

// 📌 2026-11-15 항해 항로 = 지도(운영자 "항해 부분 … 디자인 변화가 시급") — 줄마다 「A ↔ B 연료 [칸] 삭제」 18줄을 늘어놓던 것을
//    게임과 같은 하늘(public/explore/sky.png) · 행성 그림(public/explore/n/<키>.png 첫 장) 위에 길과 연료로 그린다.
//    길(선 · 숫자)을 누르면 고르기, 「＋ 항로」 뒤 행성 두 곳을 차례로 누르면 잇기. 떠도는 행성은 고른 자리(1~4)에 그리고 나머지 자리는 점선 동그라미.
//    좌표는 lib/exploreWorld 그대로(EXPLORE_W × EXPLORE_H) — 판 폭에 맞춰 퍼센트로 놓는다
import { EXPLORE_NODES, EXPLORE_W, EXPLORE_H, ROGUE_NODE, ROGUE_SPOTS } from "@/lib/exploreWorld";

export type Routes = { fixed: { a: string; b: string; cost: number }[]; spots: { to: string; cost: number }[][] };
export type RouteSel = { kind: "fixed"; i: number } | { kind: "spot"; s: number; i: number } | null;

// 행성 그림 첫 장 — 그림 한 장(270px) 안에 행성이 45% 쯤이라 칸을 키워 가운데 맞춘다. 고리가 칸 밖으로 나와도 자르지 않는다
export function PlanetArt({ k, size, className = "" }: { k: string; size: number; className?: string }) {
  const f = Math.round(size / 0.45);
  return (
    <span aria-hidden className={`relative inline-block shrink-0 ${className}`} style={{ width: size, height: size }}>
      <span
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        style={{ width: f, height: f, backgroundImage: `url(/explore/n/${k}.png)`, backgroundSize: `${f * 24}px ${f}px`, backgroundPosition: "0 0", imageRendering: "pixelated" }}
      />
    </span>
  );
}

const pct = (v: number, of: number) => `${(v / of) * 100}%`;
const NODE = Object.fromEntries(EXPLORE_NODES.map((n) => [n.key, n]));

export default function RouteMap({
  routes,
  spot,
  sel,
  onSelect,
  adding,
  picked,
  onPick,
  names,
}: {
  routes: Routes;
  spot: number;
  sel: RouteSel;
  onSelect: (s: RouteSel) => void;
  adding: boolean;
  picked: string;
  onPick: (key: string) => void;
  names: Record<string, string>;
}) {
  const at = (k: string) => (k === ROGUE_NODE ? ROGUE_SPOTS[spot] : NODE[k]) || { x: 0, y: 0 };
  type E = { a: string; b: string; cost: number; sel: RouteSel; rogue: boolean };
  const edges: E[] = [
    ...routes.fixed.map((e, i) => ({ a: e.a, b: e.b, cost: e.cost, sel: { kind: "fixed", i } as RouteSel, rogue: false })),
    ...(routes.spots[spot] || []).map((x, i) => ({ a: ROGUE_NODE, b: x.to, cost: x.cost, sel: { kind: "spot", s: spot, i } as RouteSel, rogue: true })),
  ];
  const isSel = (s: RouteSel) => !!sel && !!s && sel.kind === s.kind && sel.i === s.i && (sel.kind === "fixed" || (s.kind === "spot" && sel.s === s.s));
  const selEdge = edges.find((e) => isSel(e.sel));
  const touches = (k: string) => !!selEdge && (selEdge.a === k || selEdge.b === k);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl bg-[#0e0b1f] select-none ${adding ? "cursor-crosshair" : ""}`}
      style={{ aspectRatio: `${EXPLORE_W} / ${EXPLORE_H}` }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !adding) onSelect(null);
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/explore/sky.png" alt="" draggable={false} className="absolute inset-0 w-full h-full pointer-events-none" style={{ imageRendering: "pixelated" }} />
      <svg viewBox={`0 0 ${EXPLORE_W} ${EXPLORE_H}`} className="absolute inset-0 w-full h-full" onClick={(e) => e.target === e.currentTarget && !adding && onSelect(null)}>
        {/* 떠도는 행성의 다른 자리 */}
        {ROGUE_SPOTS.map((p, i) =>
          i === spot ? null : (
            <g key={i} opacity={0.55}>
              <circle cx={p.x} cy={p.y} r={30} fill="none" stroke="#b9a4ff" strokeWidth={1.5} strokeDasharray="5 6" vectorEffect="non-scaling-stroke" />
              <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" fill="#d8ccff" fontSize={26} fontWeight={900}>
                {i + 1}
              </text>
            </g>
          ),
        )}
        {edges.map((e, j) => {
          const p = at(e.a), q = at(e.b), on = isSel(e.sel);
          return (
            <g key={j}>
              <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={on ? "#ffffff" : e.rogue ? "#b9a4ff" : "#ffffff"} strokeOpacity={on ? 1 : e.rogue ? 0.75 : 0.32} strokeWidth={on ? 3 : 2} vectorEffect="non-scaling-stroke" />
              <line
                x1={p.x}
                y1={p.y}
                x2={q.x}
                y2={q.y}
                stroke="transparent"
                strokeWidth={18}
                vectorEffect="non-scaling-stroke"
                className={adding ? "" : "cursor-pointer"}
                style={{ pointerEvents: adding ? "none" : "stroke" }}
                onClick={() => onSelect(e.sel)}
              />
            </g>
          );
        })}
      </svg>
      {/* 행성 */}
      {EXPLORE_NODES.map((n) => {
        const p = at(n.key);
        const d = n.r * 4.4; // 행성 지름(지도 단위)
        const box = d / 0.45; // 그림 한 장
        const hot = touches(n.key) || picked === n.key;
        return (
          <button
            key={n.key}
            type="button"
            tabIndex={adding ? 0 : -1}
            aria-label={adding ? `${names[n.key] || n.name} 잇기` : names[n.key] || n.name}
            onClick={() => adding && onPick(n.key)}
            className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full outline-none ${adding ? "cursor-pointer" : "cursor-default pointer-events-none"}`}
            style={{ left: pct(p.x, EXPLORE_W), top: pct(p.y, EXPLORE_H), width: pct(d * 1.2, EXPLORE_W), aspectRatio: "1" }}
          >
            <span
              aria-hidden
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{
                width: `${(box / (d * 1.2)) * 100}%`,
                aspectRatio: "1",
                backgroundImage: `url(/explore/n/${n.key}.png)`,
                backgroundSize: "2400% 100%",
                backgroundPosition: "0 0",
                imageRendering: "pixelated",
              }}
            />
            {(hot || (adding && picked !== n.key)) && (
              <span
                aria-hidden
                className={`absolute inset-0 rounded-full border-2 ${picked === n.key ? "border-[#ff5c77]" : hot ? "border-white" : "border-white/0 hover:border-white/70"}`}
              />
            )}
          </button>
        );
      })}
      {/* 이름 */}
      {EXPLORE_NODES.map((n) => {
        const p = at(n.key);
        return (
          <span
            key={`t${n.key}`}
            // 폰은 지도가 작아 이름이 연료 숫자와 겹친다 — 고른 길의 양 끝 · 고른 행성 이름만
            className={`absolute -translate-x-1/2 pointer-events-none whitespace-nowrap text-[10px] sm:text-[11px] font-extrabold ${touches(n.key) || picked === n.key ? "text-white" : "hidden sm:block text-white/70"}`}
            style={{ left: pct(p.x, EXPLORE_W), top: pct(p.y + n.r * 2.9, EXPLORE_H), textShadow: "0 1px 0 rgba(0,0,0,0.7)" }}
          >
            {names[n.key] || n.name}
          </span>
        );
      })}
      {/* 연료 숫자 — 길 가운데 */}
      {edges.map((e, j) => {
        const p = at(e.a), q = at(e.b), on = isSel(e.sel);
        return (
          <button
            key={`c${j}`}
            type="button"
            disabled={adding}
            aria-label={`${names[e.a] || e.a} ${names[e.b] || e.b} 항로 연료 ${e.cost}칸`}
            aria-pressed={on}
            onClick={() => onSelect(on ? null : e.sel)}
            className={`absolute -translate-x-1/2 -translate-y-1/2 w-[18px] h-[18px] sm:w-6 sm:h-6 rounded-full border text-[10px] sm:text-[11px] font-black tabular-nums leading-none flex items-center justify-center outline-none transition-transform focus-visible:scale-125 disabled:pointer-events-none ${
              on ? "bg-white text-[#131313] border-white scale-125" : e.rogue ? "bg-[#1b1433] text-white border-[#b9a4ff] hover:scale-110" : "bg-[#131313] text-white border-white/50 hover:scale-110"
            }`}
            style={{ left: pct((p.x + q.x) / 2, EXPLORE_W), top: pct((p.y + q.y) / 2, EXPLORE_H) }}
          >
            {e.cost}
          </button>
        );
      })}
    </div>
  );
}
