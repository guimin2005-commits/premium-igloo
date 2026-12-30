"use client";
// 📌 12/30 운영자 "이거 모바일 UI 개선 좀 빨리.." — 보스전 폰 조작부. 오른손 = 쏘기(누른 채 끌면 고개도 돎)를 가운데 두고 부채꼴로, 왼손 = 스틱 + 위아래.
//    고정은 폰에서 한 번 눌러 켜고 끔(누르고 있으면 같은 엄지로 쏠 수 없어서). 탄 · 부스터 · 스틱은 매 프레임 G 에서 읽어 바로 그린다(React 다시 그리기 없음)
import { useEffect, useRef } from "react";
import { BossNum } from "./bossNum";
import { bossSfx as sfx } from "@/lib/bossSfx";

const CY = "#7fe9ff", CL = "#c8feff", AM = "#ffc35a", SUB = "#93a6cf", RED = "#ff5a6e";
const oct = (k) => `polygon(${k}% 0, ${100 - k}% 0, 100% ${k}%, 100% ${100 - k}%, ${100 - k}% 100%, ${k}% 100%, 0 ${100 - k}%, 0 ${k}%)`;
const OCT = oct(27);
// 아이콘(24칸 선 그림)
const ICON = {
  fire: <><circle cx="12" cy="12" r="6.5" /><path d="M12 2v5M12 17v5M2 12h5M17 12h5" /></>,
  mis: <><path d="M14 4c3-1.6 5.4-1.6 6-1 .6.6.6 3-1 6l-7.5 7.5-5-5z" /><path d="M8 10l-4 1-1.5 3 4-.2M14 16l-1 4-3 1.5.2-4M5.5 18.500l-2.5 2.5" /></>,
  phase: <><path d="M13 5l7 7-7 7M7 5l7 7-7 7" /><path d="M2 9v6" /></>,
  boost: <><path d="M12 3l6 7h-3.500v5h-5v-5H6z" /><path d="M9.5 18.500h5M10.5 21.500h3" /></>,
  ult: <><circle cx="12" cy="12" r="5.5" fill="currentColor" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.400M17.6 17.600L19 19M19 5l-1.4 1.400M6.4 17.600L5 19" /></>,
  lock: <><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /><circle cx="12" cy="12" r="2" fill="currentColor" /></>,
  reload: <><path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5" /><path d="M20 3v4.500h-4.5" /></>,
};
const Ico = ({ k, s, col }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ color: col, display: "block" }}>{ICON[k]}</svg>;

// 단추 하나 — 자리(x · y)는 오른쪽 아래에서 가운데까지
function Btn({ label, x, y, s, line, col = CL, icon, text, on, fillRef, fill, fillCol, dim, num, children, ...ev }) {
  return (
    <button type="button" aria-label={label} {...ev} style={{ position: "absolute", right: x - s / 2, bottom: y - s / 2 + 12, width: s, height: s, padding: 0, border: 0, clipPath: OCT, background: line, touchAction: "none", WebkitTapHighlightColor: "transparent" }}>
      <span style={{ position: "absolute", inset: 2, clipPath: OCT, background: on ? "rgba(74,52,12,.88)" : "rgba(8,10,30,.72)", overflow: "hidden" }}>
        {(fillRef || fill != null) && <i ref={fillRef} style={{ position: "absolute", inset: 0, transformOrigin: "50% 100%", transform: `scaleY(${fill ?? 1})`, background: fillCol }} />}
      </span>
      <span style={{ position: "relative", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, opacity: dim ? 0.55 : 1 }}>
        {num ? <BossNum v={num} h={Math.round(s * 0.38)} col="#fff" /> : <><Ico k={icon} s={Math.round(s * (text ? 0.38 : 0.5))} col={col} />{text && <span style={{ fontSize: 11, lineHeight: "12px", fontWeight: 900, color: col, whiteSpace: "nowrap" }}>{text}</span>}</>}
        {children}
      </span>
    </button>
  );
}

export default function BossPad({ rot, G, input, keys, skills, tut, mag }) {
  const root = useRef(null), stick = useRef(null), knob = useRef(null), ammo = useRef(null), ammoFill = useRef(null), boostFill = useRef(null), lockBtn = useRef(null), drag = useRef(null);
  useEffect(() => {
    let raf = 0, last = "";
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const g = G.current, p = g?.p, r = root.current; if (!p || !r) return;
      const m = g.stick.move, H = r.clientHeight;
      if (stick.current) { const x = m ? m.ox : 96, y = m ? m.oy : H - 88; stick.current.style.transform = `translate(${x - 56}px, ${y - 56}px)`; stick.current.style.opacity = m ? 1 : 0.5; let dx = m ? m.x - m.ox : 0, dy = m ? m.y - m.oy : 0; const d = Math.hypot(dx, dy); if (d > 42) { dx *= 42 / d; dy *= 42 / d; } knob.current.style.transform = `translate(${dx}px, ${dy}px)`; }
      const re = p.reloadT > 0, a = Math.max(0, Math.ceil(p.ammo ?? mag)), t = re ? "장전" : String(a);
      if (t !== last) { last = t; ammo.current.textContent = t; ammo.current.style.color = re ? AM : a <= mag * 0.2 ? RED : "#fff"; }
      ammoFill.current.style.transform = `scaleY(${re ? 0 : Math.min(1, a / mag)})`;
      const lk = p.boostLock; boostFill.current.style.transform = `scaleY(${Math.max(0, Math.min(1, p.boostE ?? 1))})`; boostFill.current.style.background = lk ? "rgba(255,90,110,.35)" : "rgba(127,233,255,.3)";
      if (lockBtn.current) { const on = !!input.current.lock; if (lockBtn.current.dataset.on !== String(on)) { lockBtn.current.dataset.on = String(on); lockBtn.current.style.opacity = on ? 1 : 0; } }
    };
    loop(); return () => cancelAnimationFrame(raf);
  }, [G, input, mag]);
  const hold = (k) => { const off = (e) => { e.stopPropagation(); input.current[k] = false; }; return { onPointerDown: (e) => { e.stopPropagation(); e.currentTarget.setPointerCapture?.(e.pointerId); input.current[k] = true; }, onPointerUp: off, onPointerCancel: off, onLostPointerCapture: off }; };
  const tap = (k) => ({ onPointerDown: (e) => { e.stopPropagation(); keys.current[k] = true; } });
  // 쏘기 — 누른 채 끌면 고개
  const fh = hold("fire"), fire = { ...fh, onPointerDown: (e) => { fh.onPointerDown(e); drag.current = [e.clientX, e.clientY]; }, onPointerMove: (e) => { const d = drag.current; if (!d || !input.current.fire) return; e.stopPropagation(); const dx = e.clientX - d[0], dy = e.clientY - d[1]; input.current.look[0] += (rot?.current ? dy : dx) * 4.4; input.current.look[1] += (rot?.current ? -dx : dy) * 4.4; drag.current = [e.clientX, e.clientY]; } };
  const [mis, phase, ult] = ["mis", "phase", "ult"].map((k) => skills.find((s) => s.k === k)), uOk = ult.fill >= 1, hi = (k, c) => (tut === k ? AM : c);
  const upDown = (k, label, d) => <button type="button" aria-label={label} {...hold(k)} style={{ width: 48, height: 46, padding: 0, border: 0, background: "none", display: "flex", alignItems: "center", justifyContent: "center", touchAction: "none", WebkitTapHighlightColor: "transparent" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={CL} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg></button>;
  return (
    <div ref={root} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {/* 왼손 — 스틱 자리(누른 데로 옮겨 감) */}
      <div ref={stick} style={{ position: "absolute", left: 0, top: 0, width: 112, height: 112, opacity: 0.5 }}>
        <span style={{ position: "absolute", inset: 0, borderRadius: "50%", border: `2px solid ${tut === "move" ? AM : "rgba(127,233,255,.5)"}`, background: "rgba(8,10,30,.35)" }} />
        <span ref={knob} style={{ position: "absolute", left: 32, top: 32, width: 48, height: 48, borderRadius: "50%", background: "rgba(127,233,255,.28)", border: `2px solid ${CY}`, boxSizing: "border-box" }} />
      </div>
      <div style={{ pointerEvents: "auto" }}>
        <div style={{ position: "absolute", left: 176, bottom: 36, width: 48, height: 94, background: "rgba(127,233,255,.42)", clipPath: "polygon(12px 0,36px 0,100% 12px,100% 82px,36px 100%,12px 100%,0 82px,0 12px)" }}>
          <span style={{ position: "absolute", inset: 2, background: "rgba(8,10,30,.72)", clipPath: "polygon(11px 0,33px 0,100% 11px,100% 79px,33px 100%,11px 100%,0 79px,0 11px)" }} />
          <i style={{ position: "absolute", left: 10, right: 10, top: 46, height: 2, background: "rgba(127,233,255,.3)" }} />
          <div style={{ position: "relative" }}>{upDown("up", "위로", "M5 15l7-7 7 7")}{upDown("down", "아래로", "M5 9l7 7 7-7")}</div>
        </div>
        {/* 오른손 — 쏘기 둘레 부채꼴: 부스터(왼쪽) · 회피(왼쪽 위) · 미사일(위), 그 바깥에 일식 · 장전(왼쪽) · 고정(오른쪽 위). 화면이 가로라 옆으로 펼침 */}
        <Btn label="쏘기" x={82} y={74} s={92} line={hi("fire", CY)} icon="fire" fillRef={ammoFill} fillCol="rgba(127,233,255,.16)" {...fire}><span ref={ammo} style={{ fontSize: 14, lineHeight: "15px", fontWeight: 900, color: "#fff", fontVariantNumeric: "tabular-nums" }}>{mag}</span></Btn>
        <Btn label="부스터" x={174} y={50} s={62} line="rgba(127,233,255,.6)" icon="boost" text="부스터" fillRef={boostFill} fillCol="rgba(127,233,255,.3)" {...hold("boost")} />
        <Btn label="회피" x={166} y={122} s={62} line={hi("phase", phase.n > 0 ? "rgba(127,233,255,.8)" : "rgba(127,233,255,.3)")} icon="phase" text="회피" dim={!(phase.n > 0)} num={phase.cd > 0 ? phase.cd : 0} {...tap("phase")}>
          <span style={{ display: "flex", gap: 3 }}>{[0, 1].map((i) => <i key={i} style={{ position: "relative", width: 13, height: 3, background: "rgba(147,166,207,.35)" }}><i style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${(i < phase.n ? 1 : i === phase.n ? Math.max(0, Math.min(1, phase.fillN)) : 0) * 100}%`, background: i < phase.n ? CL : "rgba(200,254,255,.5)" }} /></i>)}</span>
        </Btn>
        <Btn label="미사일" x={98} y={168} s={62} line={hi("mis", mis.cd > 0 ? "rgba(127,233,255,.3)" : "rgba(127,233,255,.8)")} icon="mis" text="미사일" num={mis.cd > 0 ? mis.cd : 0} {...tap("mis")} />
        <Btn label="일식" x={242} y={94} s={62} line={hi("ult", uOk ? AM : "rgba(255,195,90,.4)")} col={uOk ? "#fff3c4" : SUB} icon="ult" text="일식" fill={Math.max(0, Math.min(1, ult.fill))} fillCol={uOk ? "rgba(255,195,90,.42)" : "rgba(255,195,90,.22)"} {...tap("ult")} />
        <Btn label="장전" x={240} y={28} s={42} line="rgba(127,233,255,.42)" icon="reload" {...tap("reload")} />
        <Btn label="고정" x={32} y={150} s={48} line="rgba(255,195,90,.55)" col={AM} icon="lock" onPointerDown={(e) => { e.stopPropagation(); input.current.lock = !input.current.lock; sfx.lock?.(); }}><i ref={lockBtn} style={{ position: "absolute", inset: 6, border: `2px solid ${AM}`, clipPath: OCT, background: "rgba(255,195,90,.35)", opacity: 0 }} /></Btn>
      </div>
    </div>
  );
}
