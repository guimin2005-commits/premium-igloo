"use client";

// 📌 2026-12-27 강화 창 셋째 탭 「아이템」 — 장착하는 아이템(채팅 · 음성 능력의 영구 아이템)을 하나 골라 강화한다. 운영자 확정 시안(.claude/mockups/item-equip)
//    틀 · 단추 · 쿠폰 줄은 EnhanceWindow 와 같은 모양(.ew-*), 여기는 아이템 판만. 값 · 확률 lib/itemGear.js · 능력 글 lib/itemGearView.js
//    왼쪽 이름 · +N · 능력(지금 ▸ 다음) · 단계 칸 · 단추 | 가운데 아이템 | 오른쪽 성공 확률만 크게, 그 아래 하락 확률 한 줄(12/30 단계 하락. 운영자 "개 조잡해" — 다른 글 넣지 말 것) | 아래 목록
//    확률 옆 i(12/31 운영자 "확률쪽에 i 표시 달아서 확률창") — 누르면 고른 아이템의 단계마다 성공 · 유지 · 하락. 시즌 패스 물음표 창과 같은 크림 판, 지금 도전하는 줄만 색
//    결과는 모으기(최소 0.8초) 뒤에 보여 준다 — 성공: 흰 실루엣 · 빛줄기 · 불티, 실패: 아이템이 잠깐 어두워지고 「실패」 + 조각이 떨어진다,
//    하락: 더 오래 흔들리며 내려앉고 조각이 두 겹 + 「하락」, 단계 숫자는 아래로 빠지고 단계 칸 하나가 꺼진다
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { discountedCost } from "@/lib/itemEffects";
import { xpToPoint } from "@/lib/pointRate";
import { gearCostOf, gearDropOf, gearOddsOf } from "@/lib/itemGear";
import { gearStepRows } from "@/lib/itemGearView";
import { EvenIcon, invShortName, invAccentOf, sortInvRows, INV_SORTS } from "../components/Inventory";
import { Tile, TilePages, SortWords, toneOf, INV_WINDOW_CSS } from "../components/InventoryWindow";

const nowMs = () => performance.now();
const fmt = (n) => (Number(n) || 0).toLocaleString();
const clamp = (v) => Math.max(0, Math.min(1, v));
const stepq = (p, n) => Math.floor(p * n) / n;
const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const SORTS = ["rarity", "recent"].map((v) => INV_SORTS.find((o) => o.v === v)); // 낱말은 인벤토리와 같은 것
const CHARGE = 800, UP_END = 1500, FAIL_END = 1500;

const ring = (n, r, f) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + (i % 2 ? 0.2 : 0); return { dx: Math.cos(a) * r(i), dy: Math.sin(a) * r(i), ...f(i) }; });
const GATHER = ring(14, (i) => (i % 2 ? 19 : 25), (i) => ({ n: i % 3 ? 1 : 2, d: (i * 47) % 560 }));
const BURST = ring(22, (i) => [14, 19, 25][i % 3], (i) => ({ n: i % 3 === 2 ? 2 : 1, d: (i % 4) * 35, c: i % 3 }));
const RAYS = Array.from({ length: 8 }, (_, i) => ({ deg: i * 45, len: i % 2 ? 9 : 14 }));
const SHARDS = [[-21, -7], [-17, 3], [-23, 10], [20, -9], [23, 1], [18, 11], [-14, -14], [15, -16]];
const SHARDS2 = [...SHARDS, [-27, -12], [-29, 2], [-9, -21], [6, -23], [28, -13], [29, 6], [-25, 17], [25, 18]]; // 하락

// 가운데 아이템 — charge { t0 } 모으는 중 · fx { up, down, t0 } 결과
const ItemStage = memo(function ItemStage({ it, size, S, kc, charge, fx, pc }) {
  const [now, setNow] = useState(0);
  const live = !!charge || !!fx;
  useEffect(() => {
    if (!live) return undefined;
    let raf = 0;
    const loop = () => { const t = performance.now(); setNow(t); if (charge || t - fx.t0 < 1600) raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [live, charge, fx]);
  const u = (n) => n * S, calm = reducedMotion();
  const dots = [];
  let dx = 0, dy = 0, filter, scale = 1, failed = false;
  if (charge) {
    const t = Math.max(0, now - charge.t0);
    if (!calm) dx = (Math.floor(t / 50) % 2 ? 1 : -1) * S * 0.5;
    filter = `brightness(${(1 + 0.9 * stepq(clamp(t / CHARGE), 8)).toFixed(2)})`;
    if (!calm) GATHER.forEach((g, i) => {
      const q = ((t + 560 - g.d) % 560) / 560, qs = stepq(q, 6);
      if (q >= 0.1) dots.push({ k: `g${i}`, x: u(g.dx) * (1 - qs), y: u(g.dy) * (1 - qs), w: u(g.n), c: g.n === 2 ? "#ffffff" : kc, o: q > 0.85 ? 0.5 : 1 });
    });
  } else if (fx) {
    const t = Math.max(0, now - fx.t0);
    if (fx.up) {
      if (t < 110) { filter = "brightness(0) invert(1)"; scale = 1.05; } else if (t < 420) scale = 1.05 - 0.05 * stepq((t - 110) / 310, 4);
      if (!calm && t < 420) {
        const p = stepq(t / 420, 5), op = p < 0.35 ? 1 : 1 - (p - 0.35) / 0.65;
        RAYS.forEach((r, i) => dots.push({ k: `r${i}`, x: 0, y: -u(6 + r.len / 2), w: u(2), h: u(r.len), c: i % 2 ? "#ffffff" : kc, o: op, tf: `rotate(${r.deg}deg)`, to: `50% calc(100% + ${u(6)}px)` }));
      }
      if (!calm) BURST.forEach((b, i) => {
        const p0 = (t - b.d) / 750;
        if (p0 < 0 || p0 >= 1) return;
        const p = stepq(p0, 8);
        dots.push({ k: `b${i}`, x: u(b.dx) * p, y: u(b.dy) * p, w: u(b.n), c: ["#ffffff", kc, "#ffd35a"][b.c], o: p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35 });
      });
    } else {
      failed = true;
      const back = clamp((t - 1100) / 300);
      filter = `grayscale(${1 - stepq(back, 4)}) brightness(${(0.5 + 0.5 * stepq(back, 4)).toFixed(2)})`;
      if (!calm && t < (fx.down ? 360 : 160)) dx = (Math.floor(t / 40) % 2 ? 1 : -1) * S * (fx.down ? 1 : 0.6);
      if (!calm && fx.down) dy = S * 2 * stepq(clamp(t / 200), 4) * (1 - stepq(back, 4));
      if (!calm) (fx.down ? SHARDS2 : SHARDS).forEach(([x, y], i) => {
        const p = stepq(clamp(t / 1200), 14), out = 0.35 + 0.65 * Math.min(1, p * 4);
        dots.push({ k: `s${i}`, x: u(x) * out, y: u(y) * out + u(22) * p * p, w: u(i % 3 ? 1.4 : 2), c: i % 2 ? "#5c6b8f" : "#38476c", o: p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3 });
      });
    }
  }
  return (
    <div className="ei-w" style={{ width: size + 60, height: size + (pc ? 0 : 6) }}>
      <i aria-hidden className="ei-sh" style={{ width: Math.round(size * 0.6), marginLeft: -Math.round(size * 0.3) }}></i>
      <div className="ew-flt">
        <span className="ei-art" style={{ transform: `translate(${dx}px, ${dy}px) scale(${scale})`, filter }}><EvenIcon it={it} size={size} /></span>
        <div className="ew-fx" style={{ top: "50%" }}>
          {dots.map((p) => <i key={p.k} style={{ left: p.x - p.w / 2, top: p.y - (p.h || p.w) / 2, width: p.w, height: p.h || p.w, background: p.c, opacity: p.o, ...(p.tf ? { transform: p.tf, transformOrigin: p.to } : null) }}></i>)}
        </div>
      </div>
      {failed && <b key={fx.n} className="ei-no" style={{ bottom: size + (pc ? 24 : 8) }}>{fx.down ? "하락" : "실패"}</b>}
    </div>
  );
});

// 단계별 확률 — 고른 아이템의 최대 단계까지, 성공 · 유지 · 하락을 더하면 100
const pctOf = (v) => (v > 0 ? `${v}%` : "-");
const OddsTable = ({ lv, max }) => (
  <div id="ei-odds" className="ei-pop">
    <table aria-label="단계별 강화 확률">
      <thead><tr><th scope="col">단계</th><th scope="col">성공</th><th scope="col">유지</th><th scope="col">하락</th></tr></thead>
      <tbody>
        {Array.from({ length: max }, (_, i) => (
          <tr key={i} className={i === lv ? "on" : undefined}><th scope="row">+{i + 1}</th><td>{pctOf(gearOddsOf(i))}</td><td>{pctOf(100 - gearOddsOf(i) - gearDropOf(i))}</td><td>{pctOf(gearDropOf(i))}</td></tr>
        ))}
      </tbody>
    </table>
  </div>
);

// list: [{ it(인벤토리 칸 — gear { id, lv, fails, max, fx }) }] 의 it 만 · cp: { coupon, list, torn, pick(id), tear(id, list) } · Rows: 쿠폰 줄 부품(EnhanceWindow)
export default function EnhanceItemPane({ pc, W = 390, M, kc, list: all, sel, onSel, balance, discount = 0, busy, cp, Rows, cpRowsM, onEnhance, onResult, onBoom, onTone }) {
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState("rarity");
  const list = useMemo(() => sortInvRows(all, sort), [all, sort]); // 같은 등급은 장착한 것부터(부르는 쪽 차례)
  const [charge, setCharge] = useState(null); // 모으는 중 — { id, lv, t0, cp, list } 결과를 보여 줄 때까지 이 값으로 그린다
  const [fx, setFx] = useState(null); // 방금 결과 { id, n, up, down, from, t0 }
  const n = useRef(0), alive = useRef(true), timer = useRef(0);
  useEffect(() => { alive.current = true; return () => { alive.current = false; clearTimeout(timer.current); }; }, []);
  // 확률 창 — 바깥을 누르거나 Esc 로 닫는다(Esc 는 이 창만, 강화 창은 그대로)
  const [tip, setTip] = useState(false);
  useEffect(() => {
    if (!tip) return undefined;
    const off = (e) => { if (!e.target.closest?.(".ei-q,.ei-pop")) setTip(false); };
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); setTip(false); } };
    document.addEventListener("pointerdown", off, true);
    document.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("pointerdown", off, true); document.removeEventListener("keydown", esc, true); };
  }, [tip]);
  const it = list.find((x) => x.gear.id === sel) || list[0] || null;
  const grid = pc ? { box: { left: 20, top: 6, width: 1060 }, padX: 24, cols: 10, rows: 2, h: 118, gap: 8 } : { box: { left: 0, top: 30, width: W }, padX: 16, cols: Math.max(5, Math.floor((W - 24) / 73)), rows: 2, h: M.low ? 62 : 72, gap: 8 };
  // 고른 아이템이 든 쪽으로(인벤토리의 「강화」로 왔을 때)
  const [seen, setSeen] = useState("");
  if (it && seen !== it.gear.id) { setSeen(it.gear.id); setPage(Math.floor(list.indexOf(it) / (grid.cols * grid.rows))); }

  const track = (
    <div className="ew-track" style={pc ? undefined : { top: M.trackTop }}>
      <style dangerouslySetInnerHTML={{ __html: INV_WINDOW_CSS + CSS }} />
      <div className={`iv ${pc ? "pc" : "m"} ei-g`}>
        {list.length > 1 && <div className="ei-srt"><SortWords list={SORTS} value={sort} onPick={(v) => { if (v === sort) return; if (it && it.gear.id !== sel) onSel(it.gear.id); setSort(v); setSeen(""); onTone?.("item"); }} /></div>}
        <TilePages pc={pc} {...grid} list={list} page={page} onPage={(p) => { setPage(p); onTone?.("item"); }}
          note={list.length ? "" : "강화할 아이템이 없습니다"}
          cell={(x) => {
            const h = charge?.id === x.gear.id ? charge : x.gear;
            return (
              <Tile key={x.uid} title={x.name} name={invShortName(x)} tone={toneOf(x, invAccentOf(x))} on={it?.gear.id === x.gear.id} bare={!pc} plate={34}
                art={<EvenIcon it={x} size={pc ? 48 : 40} />} mark={h.lv >= x.gear.max ? "MAX" : h.lv > 0 ? `+${h.lv}` : ""}
                onPick={() => { if (charge || it?.gear.id === x.gear.id) return; onSel(x.gear.id); setFx(null); onTone?.("item"); }} />
            );
          }} />
      </div>
    </div>
  );
  if (!it) return track;

  const g = charge && charge.id === it.gear.id ? charge : it.gear;
  const { lv } = g, max = it.gear.max, atMax = lv >= max;
  const odds = atMax ? 0 : gearOddsOf(lv), drop = atMax ? 0 : gearDropOf(lv);
  const full = atMax ? 0 : gearCostOf(it.rarity, lv);
  const cost = discountedCost(full, Math.min(50, discount + (cp.coupon?.pct || 0)));
  const point = xpToPoint(cost), fullPoint = xpToPoint(full);
  const mine = fx?.id === it.gear.id ? fx : null, popped = !!mine?.up, fell = !!mine?.down && mine.from === lv + 1;
  const lock = busy || !!charge || atMax;
  const steps = gearStepRows(it.gear.fx, lv, max);

  const run = async (how) => {
    if (lock) return;
    const c = { id: it.gear.id, lv, t0: nowMs(), cp: cp.coupon, list: cp.list };
    setCharge(c);
    setFx(null);
    if (c.cp) cp.pick(c.cp.id);
    const res = await onEnhance(c.id, how, cost, c.cp?.id || "", lv);
    await new Promise((r) => setTimeout(r, res?.success ? Math.max(0, CHARGE - (performance.now() - c.t0)) : 0));
    if (res?.success) onResult?.(res, invShortName(it));
    if (!alive.current) return;
    setCharge(null);
    if (!res?.success) return;
    if (c.cp) cp.tear(c.cp.id, c.list);
    n.current += 1;
    setFx({ id: c.id, n: n.current, up: !!res.up, down: !!res.down, from: lv, t0: nowMs() });
    if (res.up) onBoom?.();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFx(null), res.up ? UP_END : FAIL_END);
  };

  const tick = popped ? `u${mine.n}` : fell ? `d${mine.n}` : "still";
  const lvNum = (
    <span className={`ew-lvW ${atMax ? "max" : ""}`}>
      {popped ? <span key={`o-${tick}`} className="ew-num out" aria-hidden>+{lv - 1}</span> : fell ? <span key={`o-${tick}`} className="ew-num ei-out" aria-hidden>+{lv + 1}</span> : null}
      <span key={`n-${tick}`} className={`ew-num ${popped ? "in" : fell ? "ei-in" : ""}`}>+{lv}</span>
    </span>
  );
  const value = (r) => <>{r.b ? <><u>{r.a}</u>{TRI}{r.b}</> : r.a}<small>{r.u}</small></>;
  const seg = (
    <div className="ew-seg" aria-hidden>
      {Array.from({ length: max }, (_, i) => { const fresh = popped && i === lv - 1, lost = fell && i === lv; return <i key={fresh || lost ? `s${i}-${tick}` : `s${i}`} className={i < lv && !fresh ? "on" : ""}>{fresh ? <b></b> : lost ? <b className="lost"></b> : null}</i>; })}
    </div>
  );
  const btns = atMax ? <div className="ew-btns"><p className="ew-maxb">최대 단계</p></div> : (
    <div className="ew-btns">
      <button type="button" className="ew-go" disabled={lock || (balance?.xp || 0) < cost} onClick={() => run("xp")} aria-label={`${it.name} 강화 ${fmt(cost)} XP`}>
        강화 <span key={cp.coupon?.id || "none"} className="pr">{full > cost ? <s>{fmt(full)}</s> : null}{fmt(cost)} XP</span>
      </button>
      <button type="button" className="ew-alt" disabled={lock || (balance?.point || 0) < point} onClick={() => run("point")} aria-label={`${it.name} 강화 ${fmt(point)} 빙옥`}>
        <span key={cp.coupon?.id || "none"} className="pr">{fullPoint > point ? <s>{fmt(fullPoint)}</s> : null}{fmt(point)} 빙옥</span>
      </button>
    </div>
  );
  // 모으는 동안 · 찢어지는 동안은 쓰기 전 줄 그대로
  const held = charge ? { id: charge.cp?.id || "", list: charge.list } : cp.torn;
  const rows = held?.list || cp.list;
  const coupons = rows.length ? <Rows list={rows} rows={pc ? (steps.length > 1 ? 2 : 3) : cpRowsM} sel={held ? held.id : cp.coupon?.id || ""} used={!charge && !!cp.torn} idle={atMax && !cp.torn} disabled={lock || !!cp.torn} onPick={(id) => { cp.pick(id); onTone?.("item"); }} /> : null;
  const info = <button type="button" className="ei-q" aria-label="단계별 강화 확률 보기" aria-expanded={tip} aria-controls="ei-odds" onClick={() => { setTip(!tip); onTone?.("item"); }}>{INFO}</button>;
  const oddsPop = tip ? <OddsTable lv={lv} max={max} /> : null;
  const artSize = pc ? 216 : Math.max(64, Math.min(M.wide ? 192 : 144, Math.floor((M.showH - 34) / 12) * 12));

  return (
    <>
      <div className="ew-show" style={pc ? undefined : { height: M.showH }}>
        <ItemStage key={it.gear.id} it={it} size={artSize} S={pc ? 6 : 4} kc={kc} pc={pc} charge={charge} fx={mine} />
      </div>
      {pc ? (
        <>
          <div className={`ew-info${steps.length > 1 ? " ei-many" : ""}`}>
            <p className="ei-nm">{invShortName(it)}</p>
            {lvNum}
            {steps.map((r) => <div key={r.k} className="ew-barT ei-v"><span>{r.k}</span><b>{value(r)}</b></div>)}
            {seg}
            {btns}
            {coupons}
          </div>
          {!atMax && (
            <div className={`ei-r${tip ? " tip" : ""}`}>
              <p className="lb">성공 확률{info}</p>
              <b>{odds}%</b>
              {drop > 0 && <p className="dn">하락 확률 {drop}%</p>}
              {oddsPop}
            </div>
          )}
        </>
      ) : (
        <>
          <div className={`ew-descM${tip ? " tip" : ""}`} style={{ top: M.descTop }}>
            {!atMax && <p className="ei-rm"><span>성공 확률</span><b>{odds}%</b>{drop > 0 && <span className="dn">하락 확률 {drop}%</span>}{info}</p>}
            {!atMax && oddsPop}
          </div>
          <div className="ew-prog" style={{ top: M.progTop }}>
            <div className="ew-progT">
              <div className="ei-lv">{lvNum}<p className="ei-nm">{invShortName(it)}</p></div>
              <div>{steps.map((r) => <p key={r.k} className="xp ei-v">{r.k}<b>{value(r)}</b></p>)}</div>
            </div>
            {seg}
            {btns}
            {coupons}
          </div>
        </>
      )}
      {track}
    </>
  );
}

const TRI = <svg aria-hidden width="8" height="10" viewBox="0 0 8 10"><path d="M1 0l6.5 5L1 10z" fill="currentColor" /></svg>;
const INFO = <svg aria-hidden viewBox="0 0 20 20"><circle cx="10" cy="10" r="8.75" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M9 5h2v2H9zM9 8.5h2V15H9z" fill="currentColor" /></svg>;
const CSS = `
.ei-g.iv{position:absolute;inset:0;overflow:visible}
.ei-g .iv-t.empty{background:#111b30}
.ei-g .iv-pages{width:auto}
.ei-srt{position:absolute;z-index:3}.pc .ei-srt{right:44px;top:-28px}.m .ei-srt{left:16px;top:3px}
.ei-w{position:relative;flex:none}
.ei-sh{position:absolute;left:50%;bottom:-10px;height:8px;background:#070c17;opacity:.8;clip-path:polygon(8% 0,92% 0,92% 50%,100% 50%,100% 100%,0 100%,0 50%,8% 50%);animation:ewBobSh 3.6s ease-in-out infinite}
.ei-art{position:absolute;inset:0;display:grid;place-items:end center;transform-origin:50% 100%}
.ei-no{position:absolute;left:0;right:0;text-align:center;font-weight:900;color:#fff4dc;letter-spacing:-.02em;line-height:1.1;animation:eiNo .3s steps(5,end) both}
.pc .ei-no{font-size:40px}.m .ei-no{font-size:26px}
@keyframes eiNo{from{opacity:0;transform:translateY(-14px)}}
.ei-nm{font-weight:900;letter-spacing:-.02em;white-space:nowrap;color:#fff4dc}
.pc .ei-nm{position:absolute;left:0;top:-30px;font-size:22px;line-height:28px}
.m .ei-nm{font-size:15px;line-height:20px;padding-bottom:3px}
.ei-lv{display:flex;align-items:flex-end}.m .ei-lv .ew-lvW{width:52px}
.ei-v b{display:inline-flex;align-items:center;white-space:nowrap}
.ei-v b u{text-decoration:none;color:#9fb0d0}.ei-v b svg{margin:0 8px;flex:none;color:var(--kc)}
.m .ei-v b svg{margin:0 5px;width:6px;height:8px}.m .ei-v b small{margin-left:3px;font-size:11px;color:#9fb0d0}
.m .ei-v{line-height:17px;text-align:right}
.m.w .ei-v{text-align:left}.m.w .ei-lv{flex-direction:column-reverse;align-items:flex-start;gap:2px}.m.w .ei-lv .ew-lvW{width:180px}.m.w .ei-nm{font-size:17px}
.ei-v span{white-space:nowrap}
.ei-many .ew-barT{margin:12px 0 -4px}.ei-many .ew-seg{margin-top:12px}.ei-many .ew-btns{margin-top:16px}
.ei-r{position:absolute;z-index:5;right:44px;top:156px;width:300px;text-align:right;font-weight:900;color:#fff4dc}
.ei-r .lb{font-size:22px;line-height:28px;letter-spacing:-.02em}
.ei-r>b{display:block;margin:6px -3px 0 0;font-size:84px;line-height:76px;letter-spacing:-.03em;font-weight:900;transform-origin:100% 100%}
@keyframes eiPop{0%{transform:scale(.8);opacity:.3}60%{transform:scale(1.08)}100%{transform:none;opacity:1}}
.ei-r .dn{margin-top:14px;font-size:18px;line-height:24px;letter-spacing:-.02em;color:#9fb0d0}
.ew-num.ei-out{animation:eiOut .26s cubic-bezier(.4,0,.8,.4) .04s both}.ew-num.ei-in{animation:eiIn .34s cubic-bezier(.2,.8,.2,1) .2s both}
@keyframes eiOut{0%{transform:none;opacity:1}99%,100%{transform:translateY(100%);opacity:0}}
@keyframes eiIn{0%{transform:translateY(-100%);opacity:0}99%,100%{transform:none;opacity:1}}
.ew-seg i b.lost{transform-origin:0 50%;animation:eiLost .5s steps(8,end) .04s both}
@keyframes eiLost{0%{transform:scaleX(1);background:#fff}99%,100%{transform:scaleX(0);background:#fff}}
.ei-rm{display:flex;justify-content:center;align-items:baseline;gap:8px;padding-top:14px;font-weight:900}
.ei-rm span{font-size:13px;font-style:normal;color:#9fb0d0}.ei-rm .dn{margin-left:8px}.ei-rm b{display:inline-block;font-size:28px;line-height:32px;color:#fff4dc}
.ei-r .lb{display:flex;align-items:center;justify-content:flex-end;gap:8px}
.ei-q{position:relative;flex:none;display:grid;place-items:center;width:20px;height:20px;padding:0;border:0;border-radius:50%;background:none;color:#9fb0d0;cursor:pointer;transition:color .12s}
.m .ei-q{width:18px;height:18px;align-self:center;top:4px}
.ei-q svg{display:block;width:100%;height:100%}
.ei-q::after{content:"";position:absolute;inset:-13px}
.ei-q:hover,.ei-q[aria-expanded=true]{color:#fff4dc}
.ei-q:focus-visible{outline:2px solid #fff4dc;outline-offset:2px}
.ei-q[aria-expanded=true]::before{content:"";position:absolute;z-index:31;left:50%;top:26px;width:14px;height:14px;margin-left:-7px;background:#fff4dc;transform:rotate(45deg);animation:eiTip .16s ease-out}
.m .ei-q[aria-expanded=true]::before{top:27px}
.ei-r.tip,.ew-descM.tip{z-index:12}
.ei-pop{position:absolute;z-index:30;top:37px;right:-16px;width:296px;padding:8px 10px 10px;border-radius:14px;background:#fff4dc;color:#0e1630;box-shadow:0 12px 28px rgba(0,0,0,.5);animation:eiTip .16s ease-out;cursor:default}
.m .ei-pop{top:54px;left:50%;right:auto;width:288px;margin-left:-144px}
.ei-pop table{width:100%;table-layout:fixed;border-collapse:separate;border-spacing:0;font-size:14px;line-height:26px;text-align:right;white-space:nowrap}
.pc .ei-pop table{line-height:27px}
.ei-pop th,.ei-pop td{padding:0 12px 0 0;font-weight:800}
.ei-pop tr>:first-child{padding:0 0 0 12px;text-align:left;font-weight:900}
.ei-pop thead th{font-size:12px;font-weight:800;color:#6d6478}
.ei-pop td:nth-child(2){font-weight:900}
.ei-pop .on>*{background:var(--kc);font-weight:900}
.ei-pop .on>:first-child{border-radius:6px 0 0 6px}.ei-pop .on>:last-child{border-radius:0 6px 6px 0}
@keyframes eiTip{from{opacity:0}}
`;
