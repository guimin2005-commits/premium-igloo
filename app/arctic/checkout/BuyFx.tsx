// (결제 화면 page.tsx — "use client" — 에서만 불러 쓴다. 함수 props 를 받으니 따로 "use client" 입구로 두지 않는다)
import { useEffect, useRef, useState, type ReactNode } from "react";
import { playTone } from "@/lib/sfx";
import CardArt from "../CardArt";

// 📌 2026-11-14 결제 화면 움직임 · 피드백 한 벌 — 운영자 "구매창 · 구매 후 UI 개선, 스프링 · 바운스 · 페이드 · 슬라이드 · 이즈인아웃 / 토스트 · 모달 · 배너 · 툴팁"
//    시안 .claude/mockups/arctic-buy (out/checkout.gif · many.gif · fail.gif · v4-*.png)
//    - 숫자는 바뀔 때 굴러간다(Roll) · 잠긴 결제 단추는 먹 알약 툴팁(PayTip) · 실패는 단추 바로 위 배너(FailBanner) + 단추 흔들림
//    - 결제가 끝나면 화면을 갈아끼우지 않고 완료 창(DoneModal): PC 가운데 · 폰 아래 시트, 체크가 그려지고 산 상품이 차례로 · 남은 XP 가 굴러 내려간다
//    - 상품이 넷 이상이면 세 줄 + 「외 N개」(겹친 작은 그림), 누르면 펼쳐지고 목록 안에서만 스크롤
//    - prefers-reduced-motion 이면 움직임은 거의 0
const CSS = `
@keyframes coRise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes coFade{from{opacity:0}to{opacity:1}}
.co-rise{animation:coRise .55s cubic-bezier(.2,.8,.2,1) both}
.co-fade{animation:coFade .22s ease-out both}
.co-press{transition:transform .18s cubic-bezier(.34,1.56,.64,1)}
.co-press:active{transform:scale(.97)}
.co-shake{animation:coShake .44s cubic-bezier(.36,.07,.19,.97)}
@keyframes coShake{10%,90%{transform:translateX(-1px)}20%,80%{transform:translateX(3px)}30%,50%,70%{transform:translateX(-7px)}40%,60%{transform:translateX(7px)}}
.co-flash{animation:coFlash 1.3s ease both}
@keyframes coFlash{0%,55%{box-shadow:inset 0 0 0 1.5px #e91e3f}100%{box-shadow:inset 0 0 0 1.5px rgba(233,30,63,0)}}
.co-dots{display:inline-flex;gap:6px;align-items:center;height:20px}
.co-dots i{width:7px;height:7px;border-radius:9999px;background:currentColor;animation:coDot .9s cubic-bezier(.45,0,.55,1) infinite}
.co-dots i:nth-child(2){animation-delay:.12s}.co-dots i:nth-child(3){animation-delay:.24s}
@keyframes coDot{0%,60%,100%{transform:translateY(0);opacity:.55}30%{transform:translateY(-6px);opacity:1}}
.co-tip{position:absolute;left:50%;bottom:calc(100% + 10px);transform:translateX(-50%);z-index:5;pointer-events:none}
.co-tip>div{position:relative;padding:8px 14px;border-radius:9999px;background:#131313;color:#fff;font-size:12px;font-weight:800;white-space:nowrap;line-height:16px;transform-origin:50% 100%;animation:coTipIn .36s cubic-bezier(.34,1.56,.64,1) both}
.co-tip>div:after{content:"";position:absolute;left:50%;bottom:-4px;width:9px;height:9px;margin-left:-4.5px;background:#131313;transform:rotate(45deg);border-radius:1px}
.co-tip.out>div{animation:coTipOut .18s cubic-bezier(.4,0,1,1) forwards}
@keyframes coTipIn{from{opacity:0;transform:translateY(6px) scale(.9)}to{opacity:1;transform:none}}
@keyframes coTipOut{to{opacity:0;transform:translateY(4px) scale(.96)}}
.co-hint{position:relative;display:inline-flex;outline:none}
.co-hint>span{position:absolute;left:50%;bottom:calc(100% + 8px);transform:translate(-50%,4px);padding:7px 12px;border-radius:9999px;background:#131313;color:#fff;font-size:11px;font-weight:800;white-space:nowrap;line-height:15px;opacity:0;pointer-events:none;transition:opacity .16s,transform .24s cubic-bezier(.34,1.56,.64,1)}
.co-hint:hover>span,.co-hint:focus>span{opacity:1;transform:translate(-50%,0)}
.co-ban{display:grid;grid-template-rows:0fr;animation:coOpen .34s cubic-bezier(.2,.8,.2,1) forwards}
.co-ban>div{min-height:0;overflow:hidden}
.co-ban.out{grid-template-rows:1fr;animation:coClose .3s cubic-bezier(.4,0,.2,1) .08s forwards}
@keyframes coOpen{to{grid-template-rows:1fr}}@keyframes coClose{from{grid-template-rows:1fr}to{grid-template-rows:0fr}}
.co-ban-in{display:flex;align-items:center;gap:10px;margin-bottom:10px;padding:11px 8px 11px 12px;background:#fff0f2;border-left:3px solid #e91e3f;animation:coBanIn .48s cubic-bezier(.34,1.45,.64,1) both}
.co-ban.out .co-ban-in{animation:coBanOut .22s cubic-bezier(.4,0,1,1) forwards}
@keyframes coBanIn{from{opacity:0;transform:translateY(-12px)}to{opacity:1;transform:none}}
@keyframes coBanOut{to{opacity:0;transform:translateY(-8px)}}
.co-exp{display:grid;grid-template-rows:0fr;animation:coOpen .34s cubic-bezier(.2,.8,.2,1) forwards}
.co-exp>div{min-height:0;overflow:hidden}
@keyframes coSheet{from{transform:translateY(100%)}to{transform:none}}
.co-back{position:fixed;inset:0;z-index:110}
.co-back::before{content:"";position:absolute;inset:0;background:rgba(0,0,0,.5);animation:coFade .24s ease-out both}
.co-modal{position:fixed;left:50%;top:50%;z-index:111;width:400px;max-width:calc(100vw - 32px);max-height:calc(100dvh - 32px);overflow-y:auto;background:#fff;border-radius:20px;
  box-shadow:0 28px 56px -28px rgba(0,0,0,.25);padding:30px 26px 22px;text-align:center;color:#131313;transform:translate(-50%,-50%);animation:coPop .55s cubic-bezier(.34,1.4,.64,1) both}
@keyframes coPop{from{opacity:0;transform:translate(-50%,-50%) translateY(22px) scale(.92)}55%{opacity:1}to{opacity:1;transform:translate(-50%,-50%)}}
@media (max-width:1023.98px){
  .co-modal{left:0;right:0;top:auto;bottom:0;width:auto;max-width:none;max-height:90dvh;border-radius:20px 20px 0 0;transform:none;padding:26px 20px calc(20px + env(safe-area-inset-bottom));animation:coSheet .6s cubic-bezier(.3,1.25,.55,1) both}
}
.co-check{width:56px;height:56px;margin:0 auto 14px;border-radius:9999px;background:#e91e3f;display:flex;align-items:center;justify-content:center;animation:coCheck .6s cubic-bezier(.34,1.9,.5,1) .2s both}
@keyframes coCheck{from{transform:scale(0)}to{transform:scale(1)}}
.co-check svg{width:28px;height:28px;fill:none;stroke:#fff;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
.co-check path{stroke-dasharray:24;stroke-dashoffset:24;animation:coDraw .34s cubic-bezier(.65,0,.35,1) .55s forwards}
@keyframes coDraw{to{stroke-dashoffset:0}}
.co-title{font-size:20px;font-weight:900;letter-spacing:-.02em;margin-bottom:18px;animation:coRise .45s cubic-bezier(.2,.8,.2,1) .42s both}
.co-items{text-align:left;border-top:1px solid #ededed;max-height:min(44vh,330px);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
.co-item{display:flex;align-items:center;gap:12px;padding:11px 0;border-bottom:1px solid #ededed;animation:coRise .5s cubic-bezier(.2,.8,.2,1) both}
.co-th{position:relative;width:44px;height:44px;flex:none;border-radius:12px;overflow:hidden;background:#f2f2f2}
.co-nm{flex:1;min-width:0;font-size:14px;font-weight:800;letter-spacing:-.01em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.co-pr{font-size:13px;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap}
.co-more{width:100%;display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #ededed;animation:coRise .5s cubic-bezier(.2,.8,.2,1) both}
.co-more-wrap{display:grid;grid-template-rows:1fr;transition:grid-template-rows .32s cubic-bezier(.4,0,.2,1),opacity .2s}
.co-more-wrap>div{min-height:0;overflow:hidden}
.co-more-wrap.gone{grid-template-rows:0fr;opacity:0}
.co-stk{display:flex;align-items:center;flex:none;width:44px}
.co-stk>span{position:relative;width:28px;height:28px;flex:none;border:2px solid #fff;border-radius:9px;overflow:hidden;margin-left:-20px;background:#f2f2f2}
.co-stk>span:first-child{margin-left:0}
.co-rest{display:grid;grid-template-rows:0fr;transition:grid-template-rows .45s cubic-bezier(.2,.8,.2,1)}
.co-rest>div{min-height:0;overflow:hidden}
.co-rest.on{grid-template-rows:1fr}
.co-rest .co-item{animation:none;opacity:0}
.co-rest.on .co-item{animation:coRise .45s cubic-bezier(.2,.8,.2,1) both}
.co-bal{margin-top:14px;background:#f2f2f2;padding:11px 16px;text-align:left;font-size:13px;animation:coRise .5s cubic-bezier(.2,.8,.2,1) both}
.co-bal>div{display:flex;justify-content:space-between;padding:3px 0}
.co-bal span{color:#5a5a5a}.co-bal b{font-weight:900;font-variant-numeric:tabular-nums}.co-bal em{font-style:normal;color:#d01634}
.co-btns{display:flex;gap:8px;margin-top:18px;animation:coRise .45s cubic-bezier(.2,.8,.2,1) both}
.co-btns button{flex:1;height:50px;border-radius:9999px;font-size:14px;font-weight:800}
@media (prefers-reduced-motion:reduce){.co-rise,.co-fade,.co-shake,.co-flash,.co-tip>div,.co-ban,.co-ban-in,.co-back::before,.co-modal,.co-check,.co-check path,.co-title,.co-item,.co-more,.co-bal,.co-btns,.co-exp{animation-duration:.01s!important;animation-delay:0s!important}}
`;
export function BuyFxStyle() {
  return <style href="arctic-buyfx" precedence="default">{CSS}</style>;
}

// 효과음 — 결제 완료(올라가는 세 음) · 실패(낮은 두 음) · 잠긴 단추(짧은 낮은 음)
export const sfxPaid = () => { playTone(523, 0.08, "sine", 0.035); setTimeout(() => playTone(659, 0.08, "sine", 0.035), 90); setTimeout(() => playTone(784, 0.16, "sine", 0.04), 180); };
export const sfxFail = () => { playTone(330, 0.09, "triangle", 0.035); setTimeout(() => playTone(247, 0.16, "triangle", 0.035), 110); };
export const sfxLocked = () => playTone(220, 0.07, "sine", 0.03);

// 애니메이션 다시 걸기 — 같은 class 를 빼고 다음 틀에 다시 붙인다(data-* 로 고른 여러 곳에 한꺼번에)
export const replay = (selector: string, cls: string) => {
  if (typeof document === "undefined") return;
  document.querySelectorAll<HTMLElement>(selector).forEach((el) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); });
};

const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// 숫자가 바뀌면 옛 값에서 새 값으로 굴러간다(이즈인아웃)
export function Roll({ value, ms = 600 }: { value: number; ms?: number }) {
  const [shown, setShown] = useState(value);
  const cur = useRef(value);
  useEffect(() => {
    const from = cur.current;
    if (from === value) return;
    if (reduced()) { cur.current = value; setShown(value); return; }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      const v = Math.round(from + (value - from) * ease(k));
      cur.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <>{shown.toLocaleString()}</>;
}

export const Dots = () => <span className="co-dots" aria-label="처리 중"><i /><i /><i /></span>;

// 잠긴 결제 단추 위 먹 알약 — 1.8초 뒤 스스로 사라진다(key 를 바꿔 다시 띄운다)
export function PayTip({ text, onDone }: { text: string; onDone: () => void }) {
  const [out, setOut] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    const a = setTimeout(() => setOut(true), 1800);
    const b = setTimeout(() => doneRef.current(), 2000);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  return <div role="status" className={`co-tip${out ? " out" : ""}`}><div>{text}</div></div>;
}

// 결제 실패 · 가격 바뀜 — 단추 바로 위, 자리가 열리며 미끄러져 내려온다. ✕ 로 닫으면 자리가 닫힌다
export function FailBanner({ msg, onClose }: { msg: string; onClose: () => void }) {
  const [out, setOut] = useState(false);
  const close = () => { setOut(true); setTimeout(onClose, 380); };
  return (
    <div role="alert" className={`co-ban${out ? " out" : ""}`}>
      <div>
        <div className="co-ban-in">
          <span className="w-[22px] h-[22px] rounded-full bg-[#e91e3f] flex items-center justify-center shrink-0">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round"><path d="M12 6.5v7" /><path d="M12 17.6v.1" /></svg>
          </span>
          <p className="flex-1 min-w-0 text-[13px] font-extrabold text-[#d01634] leading-snug break-keep">{msg}</p>
          <button type="button" onClick={close} aria-label="닫기" className="w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-[#d01634] hover:bg-[#e91e3f]/10 transition-colors">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
      </div>
    </div>
  );
}

export type DoneRow = { id: string; item: any; name: string; price: string; thumb?: ReactNode }; // thumb — 상품 그림 대신 넣을 그림(이벤트 코인 묶음 등)
export type DoneSnap = { rows: DoneRow[]; xp: { from: number; to: number } | null; point: { from: number; to: number } | null; lv: { from: number; to: number } | null };

// 결제 완료 창 — 닫는 길은 두 단추뿐(뒤 화면은 결제 직전 그대로 멈춰 있다)
export function DoneModal({ snap, onShop, onInventory, nextLabel = "인벤토리 보기", shopLabel = "상점으로" }: { snap: DoneSnap; onShop: () => void; onInventory: () => void; nextLabel?: string; shopLabel?: string }) {
  const SHOW = snap.rows.length > 3 ? 3 : snap.rows.length;
  const rest = snap.rows.slice(SHOW);
  const vis = Math.min(snap.rows.length, 4);
  const [go, setGo] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGo(true), 650 + vis * 90);
    return () => clearTimeout(t);
  }, [vis]);
  const row = (r: DoneRow, delay: number) => (
    <div key={r.id} className="co-item" style={{ animationDelay: `${delay}ms` }}>
      <span className="co-th">{r.thumb ?? <CardArt it={r.item} iconSize={22} />}</span>
      <p className="co-nm">{r.name}</p>
      <p className="co-pr">{r.price}</p>
    </div>
  );
  return (
    <>
      {/* 📌 2026-11-15 운영자 "결제 완료 팝업에서 뒤에 휠 적용" — 전역 ScrollLock 은 class 에 「fixed inset-0」 글자가 있고 불투명한(opacity > 0) 덮개만 잡는다.
             글자를 붙이고, 페이드는 ::before 가 맡아 덮개 자체는 처음부터 opacity 1 (0 에서 시작하면 첫 검사에 빠져 끝까지 안 잠겼다) */}
      <div className="co-back fixed inset-0" />
      <div className="co-modal" role="dialog" aria-modal="true" aria-label="결제 완료">
        <div className="co-check"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></div>
        <h2 className="co-title">결제 완료</h2>
        <div className="co-items">
          {snap.rows.slice(0, SHOW).map((r, i) => row(r, 560 + i * 90))}
          {rest.length > 0 && (
            <>
              <div className={`co-more-wrap${open ? " gone" : ""}`}>
                <div>
                  <button type="button" className="co-more" style={{ animationDelay: `${560 + SHOW * 90}ms` }} onClick={() => setOpen(true)}>
                    <span className="co-stk">{rest.slice(0, 3).map((r) => <span key={r.id}><CardArt it={r.item} iconSize={14} /></span>)}</span>
                    <span className="flex-1 text-left text-[13px] font-extrabold text-[#5a5a5a]">외 {rest.length}개</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#a3a3a3" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
                  </button>
                </div>
              </div>
              <div className={`co-rest${open ? " on" : ""}`}><div>{rest.map((r, k) => row(r, k * 60))}</div></div>
            </>
          )}
        </div>
        {(snap.xp || snap.point) && (
          <div className="co-bal" style={{ animationDelay: `${600 + vis * 90}ms` }}>
            {snap.xp && <div><span>남은 XP</span><b><Roll value={go ? snap.xp.to : snap.xp.from} ms={900} /></b></div>}
            {snap.point && <div><span>남은 빙옥</span><b><Roll value={go ? snap.point.to : snap.point.from} ms={900} /></b></div>}
            {snap.lv && <div><span>레벨</span><b>Lv.{snap.lv.from} → <em>Lv.{snap.lv.to}</em></b></div>}
          </div>
        )}
        <div className="co-btns" style={{ animationDelay: `${700 + vis * 90}ms` }}>
          <button type="button" onClick={onShop} className="co-press bg-[#f2f2f2] text-[#131313] hover:bg-[#e0e0e0] transition-colors">{shopLabel}</button>
          <button type="button" onClick={onInventory} className="co-press bg-[#e91e3f] text-white hover:bg-[#d01634] transition-colors">{nextLabel}</button>
        </div>
      </div>
    </>
  );
}
