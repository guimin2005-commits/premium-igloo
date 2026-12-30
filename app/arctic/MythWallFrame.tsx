import type { CSSProperties } from "react";
import Link from "next/link";
import { MYTH_NAME, MYTH_WALL, mythOpen } from "@/lib/mythWall";
import { currentSeason, seasonByNumber } from "@/lib/season";
import { STAGES } from "@/lib/seasonStage";

// 📌 「신화의 새해」 벽 · 시즌 두 칸의 틀(2026-12-25) — 그림 · 자리 · 색과 로딩 뼈대. 진짜 칸(./MythWall)과 뼈대(./skeletons)가 같은 틀을 쓴다
//    그림은 도트 한 칸 = 화면 3px(시즌 칸은 폰에서 2px). 자리는 셋: PC(1120~) 네 칸 한 줄 — 태블릿(768~1119) 두 칸씩 — 폰 한 칸씩 옆으로
//    카드 테두리는 칸 밖으로 튀어나온다(12/27 운영자 「걍 튀어 나가도 될 거 같은데 / 상점」) — 칸은 자르지 않고 그림(.mw-g)만 둥글게, 벽 양 끝과 폰 옆에 나올 자리(18~20px)를 둔다
const CSS = `
.mw{padding-top:56px}.mw.bare{padding-top:24px}
.mw-h{max-width:80rem;margin:0 auto;padding:0 32px 22px;display:flex;justify-content:space-between;align-items:baseline;gap:16px}
.mw-h h2{margin:0;font-size:32px;line-height:40px;font-weight:900;letter-spacing:-.03em;color:#131313;white-space:nowrap}
.mw-h a{font-size:12px;font-weight:700;color:#8a8a8a;white-space:nowrap;transition:color .15s}.mw-h a:hover{color:#131313}
.mw-w{display:flex;gap:3px;padding:0 18px;background:#0b0710}
.mw-p{position:relative;isolation:isolate;flex:1 1 0;min-width:0;height:639px;color:#fff;word-break:keep-all}.mw-p.on{z-index:2}
.mw-g{position:absolute;inset:0;z-index:-1;background:var(--bg) var(--pic) 50% 0/666px 639px no-repeat;image-rendering:pixelated;pointer-events:none}
.mw-p.on .mw-g{background-image:var(--live),var(--pic);background-position:50% 0;background-size:666px 639px}
.mw-b{position:absolute;inset:0;pointer-events:none;animation:mwIn .22s ease-out both}@keyframes mwIn{from{opacity:0}to{opacity:1}}
.mw-a{position:absolute;inset:0;z-index:1}.mw-a:focus-visible{outline:3px solid #fff4dc;outline-offset:-6px}
.mw-n{position:absolute;left:36px;top:44px;margin:0;font-size:34px;line-height:1.1;font-weight:900;letter-spacing:-.03em;white-space:nowrap;pointer-events:none}
.mw-f{position:absolute;left:36px;right:36px;bottom:44px;z-index:2;pointer-events:none}
.mw-i{display:flex;gap:10px;margin-bottom:20px}.mw-i>*{flex:none}
.mw-r{display:flex;align-items:flex-end;justify-content:space-between;gap:10px;font-variant-numeric:tabular-nums;white-space:nowrap}
.mw-q s{display:block;font-size:14px;line-height:18px;font-weight:700;color:rgba(255,255,255,.62)}
.mw-v{display:block;font-size:27px;line-height:34px;font-weight:900;letter-spacing:-.03em}.mw-v i{font-style:normal;font-size:14px;font-weight:700;letter-spacing:0;margin-left:4px}
.mw-o{display:block;font-size:14px;line-height:18px;font-weight:700;color:rgba(255,255,255,.8)}
.mw-buy{pointer-events:auto;flex:none;height:48px;padding:0 20px;border-radius:12px;background:#fff;color:#131313;font-size:15px;font-weight:800;transition:background-color .15s,transform .12s}
.mw-buy:hover{background:#f1ece2}.mw-buy:active{transform:scale(.97)}.mw-buy:disabled{background:rgba(255,255,255,.2);color:rgba(255,255,255,.85);transform:none;cursor:default}.mw-buy:focus-visible{outline:3px solid #fff4dc;outline-offset:2px}
.mw-p:not(.on) .mw-buy{visibility:hidden}
.mw-d{display:none}
@media (min-width:768px){.mw-p:first-child .mw-g{left:-18px}.mw-p:last-child .mw-g{right:-18px}.mw-p.on .mw-g{border-radius:24px}.mw-p.on:first-child .mw-g{border-radius:0 24px 24px 0}.mw-p.on:last-child .mw-g{border-radius:24px 0 0 24px}}
.sd-w{display:grid;grid-template-columns:1fr 1fr;gap:3px;background:#0b0710}
.sd-p{position:relative;display:block;height:372px;overflow:hidden;color:#fff;background-repeat:no-repeat;background-size:3480px auto;image-rendering:pixelated}.sd-p:focus-visible{outline:3px solid #fff4dc;outline-offset:-6px}
.sd-eclipse{background-color:#2a1f54;background-image:url(/arctic/stage/eclipse-pc.png);background-position:right -1540px top -91px}.sd-dawn{background-color:#2f2150;background-image:url(/arctic/stage/dawn-pc.png);background-position:right -1540px top -190px}
.sd-l{position:absolute;left:56px;top:0;bottom:0;width:270px;display:flex;flex-direction:column;justify-content:center;gap:22px;z-index:1;font-variant-numeric:tabular-nums;white-space:nowrap}
.sd-t{width:100%;height:auto;image-rendering:auto}.sd-eclipse .sd-t{margin-left:-33px}.sd-dawn .sd-t{margin-left:-23px}
.sd-l .mw-v{font-size:32px;line-height:36px}.sd-l .mw-v i{font-size:15px;margin-left:5px}
.sd-c{position:absolute;right:56px;top:44px;width:360px;transform:scale(.8);transform-origin:100% 0;image-rendering:auto;transition:transform .25s cubic-bezier(.2,.9,.3,1)}
@media (hover:hover){.sd-p:hover .sd-c{transform:translateY(-8px) scale(.8)}}
@media (min-width:1120px) and (max-width:1399.98px){.mw-n,.mw-f{left:30px}.mw-f{right:26px}.mw-i{gap:clamp(0px,5vw - 57px,10px)}.mw-r{gap:6px}.mw-v{font-size:22px}.mw-v i{font-size:12px;margin-left:3px}.mw-buy{padding:0 11px;font-size:14px}.sd-l{left:36px;width:220px}.sd-c{right:32px}.sd-eclipse{background-position:right -1564px top -91px}.sd-dawn{background-position:right -1564px top -190px}}
@media (min-width:768px) and (max-width:1119.98px){
.mw{padding-top:48px}.mw-h{padding:0 32px 22px}.mw-w{flex-wrap:wrap}.mw-p{flex:0 0 calc(50% - 1.5px);height:510px}.mw-g,.mw-p.on .mw-g{background-position:50% -30px}.mw-p:not(.on) .mw-buy{visibility:visible}
.mw-p:nth-child(odd) .mw-g{left:-18px}.mw-p:nth-child(even) .mw-g{right:-18px}.mw-p.on:nth-child(odd) .mw-g{border-radius:0 24px 24px 0}.mw-p.on:nth-child(even) .mw-g{border-radius:24px 0 0 24px}
.sd-l{left:28px;width:190px}.sd-p{height:300px}.sd-c{right:24px;top:36px;transform:scale(.6)}.sd-eclipse{background-position:right -1608px top -140px}.sd-dawn{background-position:right -1608px top -239px}
}
@media (max-width:767.98px){
.mw{padding-top:40px}.mw-h{padding:0 20px 22px}.mw-h h2{font-size:24px;line-height:32px}
.mw-w{gap:0;padding:18px 0 20px;margin:-18px 0 -20px;background:none;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:none}.mw-w::-webkit-scrollbar{display:none}
.mw-p{flex:0 0 calc(100% - 40px);margin:0 20px;height:510px;scroll-snap-align:center;scroll-snap-stop:always}.mw-g,.mw-p.on .mw-g{background-position:50% -30px;border-radius:24px}.mw-p:not(.on) .mw-buy{visibility:visible}
.mw-n,.mw-f{left:28px}.mw-n{top:36px}.mw-f{right:36px;bottom:34px}.mw-i{margin-bottom:16px}
.mw-d{display:flex;justify-content:center;gap:14px;padding-top:26px}.mw-d button{width:52px;height:52px;border-radius:12px;background:#17121f;display:grid;place-items:center;touch-action:manipulation;transition:box-shadow .2s}.mw-d button>*{opacity:.55;transition:opacity .2s}.mw-d [aria-current=true]{box-shadow:0 0 0 2px #fff,0 0 0 4px #131313}.mw-d [aria-current=true]>*{opacity:1}
.sd-w{grid-template-columns:1fr}.sd-p{height:236px;background-size:2320px auto}.sd-eclipse{background-position:right -1044px top -76px}.sd-dawn{background-position:right -1044px top -142px}
.sd-l{left:20px;width:128px;gap:12px}.sd-eclipse .sd-t{margin-left:-15px}.sd-dawn .sd-t{margin-left:-11px}.sd-l .mw-v{font-size:27px;line-height:32px}
.sd-c{right:20px;top:24px;transform:scale(.5333)}
}
@media (max-width:374.98px){.mw-v{font-size:23px}.mw-buy{padding:0 13px}}
@media (max-width:359.98px){.mw-i{gap:clamp(0px,20vw - 62px,10px)}.sd-l{width:112px}.sd-c{right:10px}}
@media (prefers-reduced-motion:reduce){.mw-p.on .mw-g{background-image:var(--pic)}.mw-b{animation:none}.mw-buy,.sd-c,.mw-d button,.mw-d button>*{transition:none}}
`;
export const Style = () => <style href="myth-wall" precedence="default">{CSS}</style>;
export const picOf = (w: { key: string; bg: string }) => ({ "--bg": w.bg, "--pic": `url(/arctic/stage/myth-${w.key}.png)`, "--live": `url(/arctic/stage/myth-${w.key}-live.webp)` }) as CSSProperties;

export function Head({ title, href }: { title: string; href: string }) {
  return <div className="mw-h"><h2>{title}</h2><Link href={href}>전체 ›</Link></div>;
}

export const seasonTitle = (n: number) => `시즌 ${n} ${seasonByNumber(n)?.name || ""}`.trim();

/** 상품을 받는 동안의 시즌 두 칸 자리 — 지금 시즌에 무대가 있을 때만(시즌이 열리기 전에는 없다) */
export function SeasonDuoSk() {
  const n = currentSeason().number, own = Object.values(STAGES).filter((s) => s.season === n);
  if (!own.length) return null;
  return (
    <section aria-hidden className="mw">
      <Style />
      <Head title={seasonTitle(n)} href="/arctic?type=season" />
      <div className="sd-w">
        {own.map((s) => (
          <div key={s.key} className={`sd-p sd-${s.key}`}>
            <span className="sd-l">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="sd-t" src={s.title.src} alt="" width={s.title.w} height={s.title.h} draggable={false} />
              <span className="mw-q"><s>&nbsp;</s><b className="mw-v">&nbsp;</b></span>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** 상품을 받는 동안의 벽 자리 — 그림 · 이름은 바로, 값은 비워 둔다 */
export function MythWallSk({ bare = false }: { bare?: boolean }) {
  if (!mythOpen()) return null; // 여는 날 전에는 자리도 없다
  return (
    <section aria-hidden className={`mw${bare ? " bare" : ""}`}>
      <Style />
      {!bare && <Head title={MYTH_NAME} href="/arctic?type=myth" />}
      <div className="mw-w">{MYTH_WALL.map((w) => <div key={w.key} className="mw-p" style={picOf(w)}><span className="mw-g" /><h3 className="mw-n">{w.name}</h3></div>)}</div>
      <div className="mw-d">{MYTH_WALL.map((w) => <button key={w.key} type="button" disabled />)}</div>
    </section>
  );
}
