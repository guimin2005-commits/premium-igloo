"use client";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import TierEmblem from "./TierEmblem";
import { homeArt, homeEventArt } from "@/lib/homeArt";
import { promosNow } from "@/lib/promos";
import { currentSeason, seasonEndMs } from "@/lib/season";
import { VOICE_TIERS, getTierIndex } from "@/lib/voiceTiers";
import { playTone } from "@/lib/sfx";

// 📌 홈 첫 화면(2026-12-26 운영자 「2번으로 정해」) — 왼쪽 배너 + 그림 미니 배너 넷, 오른쪽은 랭킹 1~10위. 아래 내용과 같은 1200 폭
//    · 화면 끝까지 넓힌 판은 두 번 반려(「어우 너무 크다」 · 전체 화면도 「2번에서 줄인 게 낫다」) — 다시 넓히지 말 것
//    · 랭킹 위 프로필은 뺐다(「랭킹 위에 있는 프로필을 없애고 우측에 쫙 그냥 랭킹으로 나열하자」)
//    ⚠ 눈(눈밭 · 쌓인 눈 · 내리는 눈) 금지 「눈 ㄴㅇㄴ」 · 그림 위에 사이트 이름 글자 없음 「문구는 없애는 게 나아보임」 · 펭귄 없음 · 「게임 시작」 이라는 말 없음
//    1180 아래(태블릿 · 폰)는 오른쪽 칸 없이 배너 + 미니 배너, 랭킹은 app/page.tsx 의 아래 구역. 본 사이트는 lib/wip HOME_NEW 가 켜질 때까지 예전 첫 화면

export type HomeSlide = { key: string; title: string; src: string; href: string; m?: string; pos?: string };
export type HomeInfo = { arcticNew: number | null; me: { level: number; rank: number } | null; top: { rank: number; name: string; level: number }[] } | null;

const MAX_WAIT = 2 ** 31 - 1;
const RANKS = 10;

// 지금 시각 — 첫 그림에서는 모름(null, 미리 만든 HTML 과 어긋나지 않게). 시즌이 바뀌는 시각에 열린 화면도 다시 고른다
const useHomeNow = () => {
  const [now, setNow] = useState<number | null>(null);
  useLayoutEffect(() => {
    const t = Date.now();
    setNow(t);
    const left = seasonEndMs(currentSeason(t)) + 1 - t;
    if (left <= 0 || left > MAX_WAIT) return;
    const id = setTimeout(() => setNow(Date.now()), left + 500);
    return () => clearTimeout(id);
  }, []);
  return now;
};

// 큰 배너 — 6초마다 넘김(올려 두면 멈춤) · 아래 점 · 폰은 밀어 넘김
const Stage = ({ list }: { list: HomeSlide[] }) => {
  const [at, setAt] = useState(0);
  const [hold, setHold] = useState(false);
  const touchX = useRef<number | null>(null);
  const n = list.length;
  const cur = n ? at % n : 0;
  const go = (k: number) => setAt(((k % n) + n) % n);
  useEffect(() => {
    if (n < 2 || hold) return;
    const t = setTimeout(() => setAt((v) => (v + 1) % n), 6000);
    return () => clearTimeout(t);
  }, [at, n, hold]);
  return (
    <div className="hf-stage">
      <div
        className="hf-view"
        onMouseEnter={() => setHold(true)}
        onMouseLeave={() => setHold(false)}
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; setHold(true); }}
        onTouchEnd={(e) => {
          const x0 = touchX.current;
          touchX.current = null;
          setHold(false);
          if (x0 == null || n < 2) return;
          const dx = e.changedTouches[0].clientX - x0;
          if (Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1));
        }}
      >
        <div className="hf-track" style={{ transform: `translateX(-${cur * 100}%)` }}>
          {list.map((b, k) => (
            <Link key={b.key} href={b.href} aria-label={b.title} tabIndex={k === cur ? 0 : -1} aria-hidden={k !== cur} className="hf-slide">
              <picture>
                {b.m && <source media="(max-width: 767px)" srcSet={b.m} />}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={b.src} alt={b.title} draggable={false} loading={k === cur || k === (cur + 1) % n ? "eager" : "lazy"} style={{ objectPosition: b.pos || "50% 42%" }} />
              </picture>
            </Link>
          ))}
        </div>
      </div>
      <div className="hf-dots">
        {n > 1 && list.map((b, k) => (
          <button key={b.key} type="button" aria-label={`${k + 1}번째 배너`} aria-current={k === cur} onClick={() => go(k)}>
            <i className={k === cur ? "on" : ""} />
          </button>
        ))}
      </div>
    </div>
  );
};

const LevelName = () => <>SYSTEM <u>:</u> LEVEL</>;
const ArcticName = () => <span style={{ letterSpacing: ".04em" }}>ARCT<u>I</u>C</span>;

const Mini = ({ href, img, name, info, children }: { href: string; img?: string; name: React.ReactNode; info?: React.ReactNode; children?: React.ReactNode }) => (
  <Link href={href} className="hf-mini" onClick={() => playTone(880, 0.08, "triangle", 0.03)}>
    <span className="hf-pic">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {img && <img src={img} alt="" draggable={false} />}
      {children}
    </span>
    <b>{name}</b>
    {/* 적을 게 없어도 줄은 남긴다 — 넷의 그림 높이가 같게 */}
    <em>{info || "\u00a0"}</em>
  </Link>
);

export default function HomeFirst({ status, info, events, eventCount, cup }: {
  status: string; info: HomeInfo;
  events: HomeSlide[]; eventCount: number; cup: string;
}) {
  const now = useHomeNow();
  const season = now == null ? null : currentSeason(now);
  const art = season ? homeArt(season.number) : null;
  const dLeft = season && now != null ? Math.max(0, Math.ceil((seasonEndMs(season) - now) / 86400000) - 1) : 0;
  const slides: HomeSlide[] = art && now != null
    ? [...art.hero, ...promosNow(now).map((p) => ({ key: p.key, title: p.title, src: p.src, href: p.href })), ...events].slice(0, 6)
    : [];
  const me = info?.me;
  const signedIn = status === "authenticated";
  const levelInfo = signedIn
    ? me && <>Lv {me.level}<strong>#{me.rank}</strong></>
    : status !== "loading" && season && <>시즌 {season.number}<u>{dLeft > 0 ? `D-${dLeft}` : "D-DAY"}</u></>;
  const side = !info || info.top.length > 0; // 보여 줄 랭킹이 없으면 오른쪽 칸을 접는다
  return (
    <section className={`hf ${side ? "hf-two" : ""}`}>
      <style>{CSS}</style>
      <h1 className="sr-only">고급 이글루</h1>
      <div className="hf-main">
        <Stage list={slides} />
        <div className="hf-minis">
          <Mini href="/level" img={art?.level} name={<LevelName />} info={levelInfo || null}>
            {/* 내 등급 엠블럼 — 로그인 전에는 가장 높은 등급 */}
            {art && status !== "loading" && (!signedIn || me) && (
              <span className="hf-emb"><TierEmblem tier={VOICE_TIERS[signedIn && me ? getTierIndex(me.level) : VOICE_TIERS.length - 1]} size={72} onDark={false} /></span>
            )}
          </Mini>
          <Mini href="/arctic" img={art?.arctic} name={<ArcticName />} info={info?.arcticNew ? <><u className="z">NEW</u><strong>{info.arcticNew}</strong></> : null} />
          <Mini href="/event" img={now == null ? undefined : homeEventArt(now)} name="이벤트" info={eventCount ? <>진행 중<u>{eventCount}</u></> : null} />
          <Mini href="/tournament" img={art?.cup} name="대회" info={cup || null} />
        </div>
      </div>
      {side && (
        <aside className="hf-side">
          <div className="hf-rank">
            <div className="hf-rh"><h3>랭킹</h3><Link href="/level">전체 보기 ›</Link></div>
            {!info
              ? Array.from({ length: RANKS }, (_, i) => <div key={i} className="hf-rw" aria-hidden />)
              : info.top.slice(0, RANKS).map((r) => (
                  <Link key={r.rank} href="/level" className="hf-rw">
                    <b className={r.rank <= 3 ? "top" : ""}>{r.rank}</b>
                    <TierEmblem tier={VOICE_TIERS[getTierIndex(r.level)]} size={24} onDark={false} />
                    <span>{r.name}</span>
                    <em>Lv {r.level}</em>
                  </Link>
                ))}
          </div>
        </aside>
      )}
    </section>
  );
}

// 배너 크기 — PC 864×372. 3.4:1 보다 낮추지는 않는다(홍보 그림 속 제목이 잘리지 않는 한계, lib/promos).
//    폰은 가로로 꽉 · 그림 원래 비율 16:7(더 높이면 이벤트 배너 글자의 왼쪽이 잘린다)
const CSS = `
.hf{color:#131313;border-bottom:1px solid #ededed;width:100%}
.hf u{text-decoration:none;color:#e91e3f}
.hf em{font-style:normal}
.hf-main{min-width:0}
.hf-stage{container-type:inline-size;width:100%}
.hf-view{position:relative;overflow:hidden;background:#f2f2f2;height:43.75cqw}
.hf-track{display:flex;height:100%;transition:transform .5s cubic-bezier(.22,.61,.36,1)}
.hf-slide{display:block;flex:none;width:100%;height:100%}
.hf-slide img{display:block;width:100%;height:100%;object-fit:cover}
.hf-dots{display:flex;justify-content:center;height:30px}
.hf-dots button{display:flex;align-items:center;padding:0 3px;cursor:pointer}
.hf-dots i{display:block;width:6px;height:4px;border-radius:2px;background:#d4d4d4;transition:width .3s,background-color .3s}
.hf-dots i.on{width:18px;background:#131313}
.hf-minis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 12px;max-width:1280px;margin:0 auto;padding:4px 24px 30px}
.hf-mini{display:block;min-width:0}
.hf-pic{display:block;position:relative;overflow:hidden;border-radius:14px;aspect-ratio:9/5;background:#f2f2f2;margin-bottom:11px}
.hf-pic>img{display:block;width:100%;height:100%;object-fit:cover}
.hf-pic>img{transition:transform .35s cubic-bezier(.22,.61,.36,1)}
.hf-emb{position:absolute;left:0;right:0;top:0;height:78%;display:flex;align-items:center;justify-content:center;scale:.72;animation:hfBob 2.4s steps(1) infinite}
@keyframes hfBob{0%,100%{transform:translateY(0)}25%,75%{transform:translateY(-2px)}50%{transform:translateY(-4px)}}
.hf-mini>b{display:block;font-size:16.5px;font-weight:900;letter-spacing:-.02em;line-height:1.2;white-space:nowrap;transition:color .2s}
.hf-mini>em{display:block;margin-top:4px;font-size:12.5px;font-weight:800;line-height:1.3;color:#5a5a5a;white-space:nowrap;font-variant-numeric:tabular-nums}
.hf-mini>em strong,.hf-mini>em u{margin-left:5px;font-weight:900}
.hf-mini>em u.z{margin-left:0}
.hf-mini>em strong{color:#131313}
@media (hover:hover){.hf-mini:hover>b{color:#e91e3f}.hf-mini:hover .hf-pic>img{transform:scale(1.05)}}
.hf-side{display:none}
@media (min-width:640px){.hf-minis{grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}}
@media (min-width:768px){
.hf-stage{max-width:1280px;margin:0 auto;padding:24px 40px 0}
.hf-view{height:31cqw;border-radius:16px}
.hf-minis{padding:4px 40px 36px}
}
@media (min-width:1024px){
.hf-minis{gap:20px}
.hf-pic{margin-bottom:14px}
.hf-emb{scale:1}
.hf-mini>b{font-size:19px}
.hf-mini>em{font-size:13.5px}
}
@media (min-width:1180px){
.hf-two{display:grid;grid-template-columns:minmax(0,1fr) 304px;column-gap:32px;padding:24px max(40px,calc((100% - 1200px)/2)) 28px}
.hf-two .hf-main{display:flex;flex-direction:column}
.hf-two .hf-stage{flex:1 0 auto;display:flex;flex-direction:column;max-width:none;padding:0}
.hf-two .hf-view{flex:1 0 auto;height:39cqw;max-height:43.75cqw}
.hf-two .hf-minis{max-width:none;width:100%;gap:16px;padding:4px 0 0}
.hf-two .hf-mini>b{font-size:18px}
.hf-two .hf-emb{scale:.86}
.hf-two .hf-side{display:flex;flex-direction:column;border-left:1px solid #ededed;padding-left:32px}
.hf-rank{flex:1;display:flex;flex-direction:column}
.hf-rh{display:flex;align-items:baseline;justify-content:space-between;padding:0 0 12px}
.hf-rh h3{font-size:20px;font-weight:900;letter-spacing:-.03em;line-height:1.2}
.hf-rh a{font-size:12px;font-weight:700;color:#8a8a8a}
.hf-rh a:hover{color:#131313}
.hf-rw{flex:1 0 auto;display:flex;align-items:center;min-height:54px;max-height:68px;border-top:1px solid #ededed;font-size:14.5px}
.hf-rw b{width:32px;flex:none;font-weight:900;color:#8a8a8a;font-variant-numeric:tabular-nums}
.hf-rw b.top{color:#131313}
.hf-rw>span:nth-of-type(1){flex:none}
.hf-rw>span:last-of-type{flex:1;min-width:0;margin-left:12px;font-weight:800;line-height:1.25;overflow-wrap:anywhere;word-break:keep-all;transition:color .2s}
.hf-rw:hover>span:last-of-type{color:#e91e3f}
.hf-rw em{flex:none;margin-left:8px;font-size:12.5px;font-weight:800;color:#5a5a5a;white-space:nowrap;font-variant-numeric:tabular-nums}
.hf-wideoff{display:none}
}
@media (min-width:1180px) and (max-width:1279px){.hf-rw{min-height:43px}}
@media (prefers-reduced-motion:reduce){.hf-track,.hf-pic>img{transition:none}.hf-emb{animation:none}}
`;
