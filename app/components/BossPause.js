"use client";
// 보스전 멈춤 창(12/24 운영자 "esc 눌렀을 때의 설정창 디자인과 효과음도 수정 필요") — 조종석과 같은 결의 판 하나
//   칸이 차는 막대(위에 투명한 range 를 덮어 드래그 · 터치 · 화살표 그대로) · 그만두기는 같은 판에서 한 번 더 물음
import { useEffect, useState } from "react";
import { bossSfx as sfx } from "@/lib/bossSfx";

const CSS = `
.bp-dim{position:absolute;inset:0;z-index:40;background:rgba(4,6,18,.66);display:flex;align-items:center;justify-content:center;padding:16px;cursor:default;touch-action:manipulation;word-break:keep-all}
.bp-frame{width:min(430px,100%);background:#5fb4cc;padding:1.5px;clip-path:polygon(16px 0,100% 0,100% calc(100% - 16px),calc(100% - 16px) 100%,0 100%,0 16px);animation:bpIn .18s cubic-bezier(.2,.8,.2,1)}
@keyframes bpIn{from{transform:translateY(10px);opacity:0}}
.bp-panel{background:#0c0f24;color:#e8eeff;clip-path:polygon(15.4px 0,100% 0,100% calc(100% - 15.4px),calc(100% - 15.4px) 100%,0 100%,0 15.4px)}
.bp-hd{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:20px 24px 16px}
.bp-hd h2{font-size:24px;font-weight:900;line-height:32px;color:#fff}
.bp-hd span{color:#ffc35a;font-size:15px;font-weight:800;line-height:24px;text-align:right}
.bp-hz{height:6px;background:repeating-linear-gradient(-45deg,#ffc35a 0 8px,#0c0f24 8px 16px)}
.bp-rows{padding:18px 24px 8px}
.bp-row{display:grid;grid-template-columns:72px minmax(0,1fr) 44px;align-items:center;column-gap:12px;height:48px;font-size:15px;font-weight:800;color:#b9c6e8}
.bp-row b{color:#fff;font-size:16px;font-weight:900;text-align:right;font-variant-numeric:tabular-nums}
.bp-bar{position:relative;height:40px;display:flex;align-items:center}
.bp-bar i{flex:1;height:16px;margin-right:3px;background:#232a4a;transform:skewX(-18deg)}
.bp-bar i.on{background:#7fe9ff}
.bp-bar input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;margin:0}
.bp-bar:has(input:focus-visible){outline:2px solid #fff;outline-offset:2px}
.bp-act{padding:10px 24px 24px;display:grid;grid-template-columns:1fr 1fr;grid-gap:10px}
.bp-act button{height:48px;border:0;font-size:15px;font-weight:900;line-height:48px;padding:0;background:#1d2444;color:#dbe4ff;cursor:pointer;clip-path:polygon(9px 0,100% 0,100% calc(100% - 9px),calc(100% - 9px) 100%,0 100%,0 9px);transition:background .12s,transform .08s}
.bp-act button:active{transform:translateY(1px)}
.bp-act .full{grid-column:1/-1}
.bp-act .go{grid-column:1/-1;height:54px;line-height:54px;font-size:17px;background:#7fe9ff;color:#06101e}
.bp-act .amber{color:#ffc35a}.bp-act .red{color:#ff8aa3}
.bp-act .bad{background:#ff6a8a;color:#1a0610}
.bp-act button:focus-visible{outline:3px solid #fff;outline-offset:-5px}
@media (hover:hover){.bp-bar:hover i{height:20px}.bp-act button:hover{background:#2b355f}.bp-act .go:hover{background:#b5f3ff}.bp-act .bad:hover{background:#ff93aa}}
.bp-ask{padding:28px 24px 14px;text-align:center}
.bp-ask p{font-size:20px;font-weight:900;line-height:28px;color:#fff}
.bp-ask p+p{margin-top:6px;font-size:15px;font-weight:700;line-height:24px;color:#b9c6e8}
@media (max-width:480px){.bp-hd,.bp-rows,.bp-act{padding-left:18px;padding-right:18px}.bp-row{grid-template-columns:62px minmax(0,1fr) 38px;column-gap:10px}}
@media (max-height:440px){.bp-hd{padding-top:12px;padding-bottom:8px}.bp-rows{padding-top:6px;padding-bottom:0}.bp-row{height:40px}.bp-act{padding-top:6px;padding-bottom:14px}.bp-act button,.bp-act .go{height:42px;line-height:42px}}
.bp-low .bp-frame{width:min(520px,100%)}.bp-low .bp-hd{padding-top:10px;padding-bottom:6px}.bp-low .bp-hd h2{font-size:20px;line-height:26px}.bp-low .bp-rows{padding-top:4px;padding-bottom:0}.bp-low .bp-row{height:38px}.bp-low .bp-act{padding-top:6px;padding-bottom:14px}.bp-low .bp-act button,.bp-low .bp-act .go{height:40px;line-height:40px}
@media (prefers-reduced-motion:reduce){.bp-frame{animation:none}}
`;

function Bar({ name, min, max, step, cells, value, onChange, text }) {
  const on = Math.round(((value - min) / (max - min)) * cells);
  return (
    <div className="bp-row">
      <span>{name}</span>
      <div className="bp-bar">
        {Array.from({ length: cells }, (_, i) => <i key={i} className={i < on ? "on" : undefined} />)}
        <input type="range" aria-label={name} aria-valuetext={text} min={min} max={max} step={step} value={value} onChange={(e) => { const v = +e.target.value; onChange(v); sfx.uiTick((v - min) / (max - min)); }} />
      </div>
      <b>{text}</b>
    </div>
  );
}

export default function BossPause({ low = false, stage, bgm, setBgm, vol, setVol, sens, setSens, onResume, onSkip, onQuit }) {
  const [ask, setAsk] = useState(false);
  useEffect(() => { if (document.hasFocus()) sfx.uiOpen(); }, []); // 다른 창으로 넘어가 저절로 멈춘 때는 소리 없이
  useEffect(() => {
    if (!ask) return;
    const esc = (e) => { if (e.key === "Escape") { sfx.uiPress(); setAsk(false); } };
    window.addEventListener("keydown", esc); return () => window.removeEventListener("keydown", esc);
  }, [ask]);
  return (
    <div className={low ? "bp-dim bp-low" : "bp-dim"} role="dialog" aria-modal="true" aria-label={ask ? "도전 그만두기" : "일시정지"}>
      <style>{CSS}</style>
      <div className="bp-frame"><div className="bp-panel">
        {ask ? (
          <>
            <div className="bp-ask"><p>도전을 그만둘까요?</p><p>다음 도전은 1단계부터예요</p></div>
            <div className="bp-act">
              <button type="button" className="bad" onClick={() => { sfx.uiClose(); onQuit(); }}>그만두기</button>
              <button type="button" onClick={() => { sfx.uiPress(); setAsk(false); }}>돌아가기</button>
            </div>
          </>
        ) : (
          <>
            <div className="bp-hd"><h2>일시정지</h2><span>{stage}</span></div>
            <div className="bp-hz" />
            <div className="bp-rows">
              <Bar name="배경음악" min={0} max={10} step={1} cells={10} value={bgm} onChange={setBgm} text={bgm > 0 ? String(bgm) : "끔"} />
              <Bar name="효과음" min={0} max={10} step={1} cells={10} value={vol} onChange={setVol} text={vol > 0 ? String(vol) : "끔"} />
              <Bar name="감도" min={0.3} max={2.5} step={0.05} cells={22} value={sens} onChange={setSens} text={sens.toFixed(2)} />
            </div>
            <div className="bp-act">
              <button type="button" className="go" onClick={() => { sfx.uiClose(); onResume(); }}>계속</button>
              {onSkip && <button type="button" className="amber" onClick={() => { sfx.uiClose(); onSkip(); }}>다음 단계로</button>}
              <button type="button" className={onSkip ? "red" : "red full"} onClick={() => { sfx.uiPress(); setAsk(true); }}>도전 그만두기</button>
            </div>
          </>
        )}
      </div></div>
    </div>
  );
}
