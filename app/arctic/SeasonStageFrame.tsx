import type { CSSProperties, ReactNode, Ref } from "react";

// 📌 시즌 탭 「세트 무대」의 틀(2026-12-25) — 무대 바탕 그림 · 자리 · 색. 진짜 무대(./SeasonStage)와 로딩 뼈대(./skeletons/Shop)가 같은 틀을 쓴다.
//    자리는 셋: PC(1120~) 왼쪽 제목 · 값 | 가운데 카드 | 오른쪽 구성 — 태블릿 · 폴드(768~1119) 왼쪽 카드 | 오른쪽 나머지 — 폰 위에서 아래로.
//    세트가 여럿이면 PC · 태블릿은 위아래로 이어지고, 폰은 옆으로 넘긴다(12/25 운영자 「모바일에서는 위 아래 합쳐져서 나오지 말고 옆으로 넘어가게」). 아래 점은 넘겨도 제자리.
//    ⚠ 맨 위 「시즌 3 TOTALITY … 종료까지 D-181」 줄은 12/25 운영자가 없앰(색 · 자리 바꾼 판도 「다 구려」) — 세트 제목이 첫 줄이다
//    그림은 도트 한 칸 = 화면 3px, 카드 가운데(--cx)에 맞춘다(PC 그림 폭 3480 — 넓은 화면까지). 폰 그림은 768 폭까지
export type StageKey = "eclipse" | "dawn";
export type StageTitle = { src: string; w: number; h: number; x: number; y: number; cw: number; ch: number };

const CSS = `
.ss-rail{position:relative;width:100%;color:#fff}.ss-dots{display:none}
.ss{position:relative;isolation:isolate;overflow:hidden;width:100%;color:#fff;word-break:keep-all;height:642px;--d:30px;--cx:50%;--art:1740px;--aw:3480px}
.ss-eclipse{background:#2a1f54}.ss-dawn{background:#2f2150;height:678px;--d:66px}
.ss-in{position:relative;max-width:1280px;height:100%;margin:0 auto;padding:0 32px}
.ss-bg,.ss-front{position:absolute;top:0;bottom:0;left:var(--cx);width:var(--aw);margin-left:calc(var(--art) * -1);background-repeat:no-repeat;background-size:var(--aw) auto;image-rendering:pixelated;pointer-events:none}
.ss-front{z-index:2}
.ss-eclipse .ss-bg{background-image:url(/arctic/stage/eclipse-pc.png);background-position:0 -30px}.ss-dawn .ss-bg{background-image:url(/arctic/stage/dawn-pc.png)}.ss-dawn .ss-front{background-image:url(/arctic/stage/dawn-front-pc.png)}
.ss-info{position:absolute;left:32px;top:calc(88px + var(--d));width:380px;z-index:3}
.ss-title{position:relative;display:block;width:calc(var(--cw) * var(--k) * 1px);aspect-ratio:var(--cw)/var(--ch);--k:.54}
.ss-title img{position:absolute;max-width:none;height:auto;pointer-events:none;user-select:none}
.ss-card{position:absolute;left:var(--cx);top:calc(44px + var(--d));width:360px;transform:translateX(-50%) scale(.8);transform-origin:50% 0;z-index:1}
.ss-was{margin-top:24px;font-size:18px;line-height:24px;font-weight:800;color:#ddd0fb;white-space:nowrap}.ss-was s{position:relative;display:inline-block;text-decoration:none}.ss-was s::after{content:"";position:absolute;left:-3px;right:-3px;top:50%;height:2px;background:#ffd25e;opacity:.9;transform-origin:0 50%;animation:ssCut .32s .3s steps(8) both}
.ss-now .ss-pct{margin-right:0;color:#ffd25e;transform-origin:0 80%;animation:ssPct .38s .62s cubic-bezier(.2,.9,.3,1) both}
@keyframes ssCut{from{transform:scaleX(0)}to{transform:scaleX(1)}}@keyframes ssPct{0%{opacity:0;transform:scale(.4)}60%{opacity:1;transform:scale(1.14)}100%{opacity:1;transform:scale(1)}}
.ss-now{display:flex;align-items:baseline;gap:12px;margin-top:0;font-size:16px;line-height:48px;font-weight:800;white-space:nowrap}
.ss-now b{display:inline-block;font-size:46px;font-weight:900;letter-spacing:-.03em;margin-right:5px}
.ss-btns{display:flex;gap:10px;margin-top:18px}
.ss-buy{height:54px;padding:0 46px;border-radius:14px;background:#fff;color:#131313;font-size:16px;font-weight:900;white-space:nowrap;transition:background-color .15s,transform .12s}
.ss-buy:hover{background:#f0eaff}.ss-buy:active,.ss-like:active{transform:scale(.97)}.ss-buy:disabled{background:rgba(255,255,255,.16);color:rgba(255,255,255,.7);cursor:default;transform:none}
.ss-like{width:54px;height:54px;border-radius:14px;border:2px solid rgba(255,255,255,.85);display:flex;align-items:center;justify-content:center;flex:none;transition:background-color .15s,border-color .15s,transform .12s}
.ss-like:hover{background:rgba(255,255,255,.12)}.ss-like.on{background:#e91e3f;border-color:#e91e3f}
.ss-parts{position:absolute;right:32px;top:calc(64px + var(--d));width:376px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:30px 14px;z-index:3;list-style:none;margin:0;padding:0;--ph:102px;--up:22px}
.ss-dawn .ss-parts{top:calc(38px + var(--d))}
.ss-parts li{min-width:0}
.ss-t{position:relative;display:block;width:100%;padding-top:calc(var(--ph) + 39px - var(--up));text-align:center;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.ss-t .std{position:absolute;left:50%;top:calc(var(--ph) - var(--up));width:114px;height:39px;margin-left:-57px;background:url(/arctic/stage/stand-eclipse.png) 0 0/100% 100% no-repeat;image-rendering:pixelated;transition:filter .18s}
.ss-dawn .ss-t .std{background-image:url(/arctic/stage/stand-dawn.png)}
.ss-t .pic{position:absolute;left:0;right:0;top:0;height:var(--ph);display:flex;align-items:flex-end;justify-content:center;pointer-events:none;transition:opacity .18s,filter .18s,transform .18s cubic-bezier(.2,.9,.3,1)}
.ss-parts li:nth-child(n+4){--ph:88px}
.ss-t .cd{display:block;transform-origin:50% 100%}.ss-t .lift{margin-bottom:9px}.ss-t .bar{width:96px;margin-bottom:26px}
.ss-t:hover .pic{transform:translateY(-5px)}.ss-t:active .pic{transform:translateY(2px)}
.ss-t.hop .pic{animation:ssHop .42s cubic-bezier(.3,.7,.3,1)}
@keyframes ssHop{0%{transform:translateY(0)}38%{transform:translateY(-14px)}72%{transform:translateY(2px)}100%{transform:translateY(0)}}
.ss-t .nm{display:block;margin-top:5px;font-size:14px;line-height:19px;font-weight:900;color:#fff;word-break:keep-all;text-wrap:balance;text-shadow:0 1px 2px rgba(20,12,50,.6);transition:color .18s}
.ss-t.off .pic{opacity:.3;filter:grayscale(.7)}.ss-t.off .std{filter:brightness(.52) saturate(.6)}.ss-t.off .nm{color:#b3a4e0}.ss-t.off .ss-k{color:#a393d2}
.ss-k{display:flex;justify-content:center;gap:5px;font-size:12px;line-height:17px;font-weight:700;color:#d6c9f7;white-space:nowrap;transition:color .18s}.ss-k b{font-weight:900}.ss-t.off .ss-k b{opacity:.55}
.ss-gear{position:absolute;right:32px;top:calc(394px + var(--d));width:376px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0 6px;z-index:3;list-style:none;margin:0;padding:0;text-align:center}.ss-dawn .ss-gear{top:calc(384px + var(--d))}.ss-eclipse.gear .ss-parts{top:calc(50px + var(--d))}.ss.gear .ss-parts{row-gap:16px}
.ss-gear :is(a,div){display:flex;flex-direction:column;align-items:center}.ss-gear a{transition:transform .15s}.ss-gear a:hover{transform:translateY(-3px)}.ss-gear .nm,.ss-gear .ss-k{text-shadow:0 0 3px #22163f,0 1px 3px #22163f,0 0 6px rgba(34,22,63,.8)}.ss-gear .nm{margin-top:7px;font-size:13px;line-height:18px;font-weight:900;color:#fff}
/* 아이템이 둘이면 아이콘 옆에 글자를 세워 한 줄로 */
.pair .ss-gear{grid-template-columns:repeat(2,minmax(0,1fr));gap:0 8px;text-align:left}.pair .ss-gear :is(a,div){display:grid;grid-template-columns:auto auto;justify-content:center;column-gap:10px}.pair .ss-gear :is(a,div)>:first-child{grid-row:1/3}.pair .ss-gear .nm{margin-top:0;align-self:end;font-size:14px}.pair .ss-gear .ss-k{justify-content:flex-start;align-self:start}.ss-eclipse.pair .ss-gear{top:calc(406px + var(--d))}
.ss-sk{background:rgba(255,255,255,.1)}
.ss :is(.ss-was,.ss-now,.ss-k){text-shadow:0 1px 2px rgba(20,12,50,.6)}
.ss-rail :is(button,a):focus-visible{outline:3px solid #fff4dc;outline-offset:2px}
@media (prefers-reduced-motion:reduce){.ss-t :is(.std,.pic,.nm,.ss-k),.ss-buy,.ss-like{transition:none}.ss-t.hop .pic,.ss-was s::after,.ss-now .ss-pct{animation:none}}
@media (min-width:768px) and (max-width:1119.98px){
.ss{--cx:212px}.ss-eclipse .ss-bg{background-image:url(/arctic/stage/eclipse-tab.png)}.ss-dawn .ss-bg{background-image:url(/arctic/stage/dawn-tab.png)}.ss-in{padding:0 24px}
.ss-info{left:460px;right:24px;width:auto;top:calc(8px + var(--d))}.ss-title{--k:.36}.ss-dawn .ss-title{--k:.5}
.ss-was{margin-top:18px;font-size:16px;line-height:20px}.ss-btns{position:absolute;right:0;bottom:0;margin:0}.ss-buy{padding:0 30px;height:52px}.ss-like{width:52px;height:52px}
.ss-parts,.ss-dawn .ss-parts{left:460px;right:24px;width:auto;top:calc(290px + var(--d));gap:16px 12px;--ph:76px;--up:20px}.ss-parts li:nth-child(n+4){--ph:76px}.ss-t .cd{transform:scale(.8)}.ss-t .ic{width:28px;height:28px}
.ss-gear,.ss-dawn .ss-gear{left:460px;right:24px;width:auto;top:calc(592px + var(--d))}.ss.gear{height:748px}.ss-dawn.gear{height:784px}.ss-eclipse.gear .ss-parts{top:calc(290px + var(--d))}.ss-eclipse.pair .ss-gear{top:calc(592px + var(--d))}.ss.pair{height:708px}.ss-dawn.pair{height:744px}
}
@media (min-width:768px) and (max-width:899.98px){.ss{--cx:160px}.ss-info,.ss-parts,.ss-dawn .ss-parts,.ss-gear,.ss-dawn .ss-gear{left:386px}.ss-buy{padding:0 20px;font-size:15px}.ss-now{gap:7px;font-size:15px}.ss-now b{font-size:35px;margin-right:4px}}
@media (max-width:767.98px){
.ss-track{display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:none}.ss-track::-webkit-scrollbar{display:none}.ss-track>.ss{flex:0 0 100%;scroll-snap-align:start;scroll-snap-stop:always}
.ss-dots{position:absolute;left:0;right:0;top:612px;z-index:4;display:flex;justify-content:center;pointer-events:none}.ss-dots button{pointer-events:auto;padding:12px 3px;touch-action:manipulation}.ss-dots i{display:block;height:4px;width:6px;border-radius:2px;background:rgba(255,255,255,.4);transition:width .3s,background-color .3s}.ss-dots [aria-current=true] i{width:20px;background:#fff}
.ss,.ss-dawn{--d:72px;--art:384px;--aw:768px}
.ss-eclipse .ss-bg{background-image:url(/arctic/stage/eclipse-ph.png);background-position:0 0}.ss-dawn .ss-bg{background-image:url(/arctic/stage/dawn-ph.png)}.ss-dawn .ss-front{background-image:url(/arctic/stage/dawn-front-ph.png)}
.ss-in{max-width:440px;padding:0 16px}
.ss-info{position:static;width:auto}.ss-title{position:absolute;left:50%;transform:translateX(-50%);top:20px;--k:.375;z-index:0}.ss-dawn .ss-title{top:28px;--k:.44}
.ss-card{top:calc(94px + var(--d));transform:translateX(-50%) scale(.62)}
.ss-price{position:absolute;left:20px;bottom:20px;z-index:3}.ss-was{margin:0;font-size:15px;line-height:20px}.ss-was s::after{height:1.5px}
.ss-now{margin-top:0;gap:8px;line-height:38px;font-size:14px}.ss-now b{font-size:32px;margin-right:3px}
.ss-btns{position:absolute;right:16px;bottom:22px;margin:0;gap:8px;z-index:3}.ss-buy{height:52px;padding:0 26px;font-size:15px}.ss-like{width:52px;height:52px}
.ss-parts,.ss-dawn .ss-parts{left:16px;right:16px;width:auto;top:calc(568px + var(--d));gap:14px 8px;--ph:74px;--up:16px}.ss-parts li:nth-child(n+4){--ph:70px}.ss-t .lift{margin-bottom:5px}.ss-t .bar{width:82px;margin-bottom:17px}.ss-t{padding-top:calc(var(--ph) + 26px - var(--up))}.ss-t .std{width:76px;height:26px;margin-left:-38px}.ss-t .cd{transform:scale(.74)}.ss-t .ic{width:28px;height:28px}.ss-t .nm{margin-top:4px;font-size:13px;line-height:18px}.ss-t .ss-k span{display:none}.ss-k{line-height:15px}
.ss,.ss-dawn{height:984px}.ss-gear,.ss-dawn .ss-gear{left:16px;right:16px;width:auto;top:calc(834px + var(--d))}.ss.gear{height:1102px}.ss-eclipse.gear .ss-parts{top:calc(568px + var(--d))}.ss.gear .ss-parts{row-gap:14px}.ss-eclipse.pair .ss-gear{top:calc(834px + var(--d))}.ss.pair{height:1062px}
}
@media (max-width:374.98px){.ss-now{gap:6px}.ss-now b{font-size:27px}.ss-buy{padding:0 18px}.ss-price{left:16px}}
@media (max-width:349.98px){.ss-now{gap:5px;font-size:12px}.ss-now b{font-size:24px;margin-right:2px}.ss-buy{padding:0 14px;font-size:14px}.ss-btns{gap:6px;right:12px}.ss-like{width:46px}}
`;

/** 세트 제목 그림 — 자리는 글자 상자(cw × ch)로 잡고, 둘레 빛은 상자 밖으로 넘친다 */
export function StageTitleArt({ t, alt = "" }: { t: StageTitle; alt?: string }) {
  return (
    <span className="ss-title" style={{ "--cw": t.cw, "--ch": t.ch } as CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={t.src} alt={alt} width={t.w} height={t.h} draggable={false} style={{ width: `${(t.w / t.cw) * 100}%`, left: `${(-t.x / t.cw) * 100}%`, top: `${(-t.y / t.ch) * 100}%` }} />
    </span>
  );
}

/** 무대 줄 — dots: 폰에서만 보이는 넘김 점, track: 폰에서 옆으로 넘기는 줄 */
export function StageRail({ dots, track, onScroll, children }: { dots?: ReactNode; track?: Ref<HTMLDivElement>; onScroll?: () => void; children: ReactNode }) {
  return (
    <div className="ss-rail">
      <style href="season-stage" precedence="default">{CSS}</style>
      <div ref={track} className="ss-track" onScroll={onScroll}>{children}</div>
      {dots}
    </div>
  );
}

/** 무대 한 칸 */
export function StageFrame({ k, front, gear, children }: { k: StageKey; front?: boolean; gear?: number; children?: ReactNode }) {
  return (
    <section className={`ss ss-${k}${gear ? (gear <= 2 ? " gear pair" : " gear") : ""} rail-bleed`}>
      <div className="ss-in">
        <span aria-hidden className="ss-bg" />
        {children}
        {front && <span aria-hidden className="ss-front" />}
      </div>
    </section>
  );
}
