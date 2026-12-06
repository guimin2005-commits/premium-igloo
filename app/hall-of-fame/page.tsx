"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { parseIds, useDiscordProfiles } from "../components/DiscordIds";
import { useAdminView } from "../components/AdminView";
import { groupOf, rankLabelOf } from "@/lib/honors";
import { statusOf } from "@/lib/tournamentPhase";

/* 📌 명예의 전당 — 가로 연대기 배치(왼쪽 연도 · 금 선 · 오른쪽 본문). 모든 기록을 같은 크기로 세운다.
   - 분류 탭 없음(11/15) — 줄마다 「대회」 「SYSTEM : LEVEL」 이름표로만 구분한다
   - 같은 해 기록은 연도를 한 번만 적고, 그 해 기록을 내리는 동안 연도가 따라 내려온다
   - 날짜는 이름표 줄 오른쪽 끝에 「05.01 – 09.30」(해를 넘긴 기록만 연도까지)
   - 흐린 빛(blur 후광 · 글로우 그림자) 없이 평평한 금 + 또렷한 선. 강조는 마우스를 올린 줄에만 */

// 처음 열 때 히어로가 먼저 그려지고, 연대기는 그 뒤에 나온다(ms)
const INTRO_MS = 1100;

// 월계관 — 잎을 아래에서 위로 하나씩 돋게 한다(i = 돋는 차례)
const LAUREL = (() => {
  const cx = 60, cy = 62, R = 38, f = (n: number) => n.toFixed(2);
  const leaves: { x: string; y: string; r: string; i: number; tip?: boolean }[] = [];
  let k = 0;
  for (let th = 108; th <= 228; th += 20) {
    const t = (th * Math.PI) / 180;
    for (const rot of [-46, 40]) leaves.push({ x: f(cx + R * Math.cos(t)), y: f(cy + R * Math.sin(t)), r: (th + 90 + rot).toFixed(1), i: k });
    k++;
  }
  const end = (238 * Math.PI) / 180;
  leaves.push({ x: f(cx + R * Math.cos(end)), y: f(cy + R * Math.sin(end)), r: String(238 + 90 - 4), i: k, tip: true });
  const a0 = (104 * Math.PI) / 180;
  const stem = `M${f(cx + R * Math.cos(a0))} ${f(cy + R * Math.sin(a0))} A${R} ${R} 0 0 1 ${f(cx + R * Math.cos(end))} ${f(cy + R * Math.sin(end))}`;
  const star = Array.from({ length: 10 }, (_, i) => {
    const a = ((-90 + i * 36) * Math.PI) / 180, r = i % 2 ? 4.4 : 10.5;
    return `${f(60 + r * Math.cos(a))},${f(21 + r * Math.sin(a))}`;
  }).join(" ");
  return { leaves, stem, star };
})();

const Branch = () => (
  <g>
    <path className="hof-stem" d={LAUREL.stem} />
    {LAUREL.leaves.map((l, n) => (
      <g key={n} transform={`translate(${l.x} ${l.y}) rotate(${l.r})`}>
        <path className="hof-leaf" style={{ "--i": l.i } as React.CSSProperties} d={l.tip ? "M0 0Q6 -4 13 0Q6 4 0 0Z" : "M0 0Q6 -4.3 13 0Q6 4.3 0 0Z"} />
      </g>
    ))}
  </g>
);

const Emblem = () => (
  <svg className="hof-emb" viewBox="0 0 120 120" aria-hidden>
    <circle className="hof-ring" cx="60" cy="62" r="55" />
    <circle className="hof-burst" cx="60" cy="21" r="11" />
    <Branch />
    <g transform="translate(120 0) scale(-1 1)"><Branch /></g>
    <polygon className="hof-starshape" points={LAUREL.star} />
  </svg>
);

// 제목 글자 — 한 자씩 아래에서 올라온다
const Chars = ({ text, from = 0, gold = false }: { text: string; from?: number; gold?: boolean }) => (
  <>
    {Array.from(text).map((c, i) => (
      <span key={i} className={`hof-ch ${gold ? "hof-au" : ""}`}>
        <span style={{ "--d": from + i } as React.CSSProperties}>{c}</span>
      </span>
    ))}
  </>
);

const yearsOf = (c: any): number[] => {
  const ys = Array.from(new Set<string>((c.dateLabel || "").match(/20\d{2}/g) || [])).map(Number).sort();
  return ys.length ? ys : [new Date(c.createdAt).getFullYear()];
};

// 「2026.05.01 ~ 2026.09.30」 → 「05.01 – 09.30」, 하루짜리는 「08.23」, 해를 넘기면 연도까지. 날짜를 못 읽으면 적힌 그대로
const dateOf = (label: string): string => {
  const ds = Array.from(String(label || "").matchAll(/(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/g)).map((m) => ({
    y: m[1], md: `${m[2].padStart(2, "0")}.${m[3].padStart(2, "0")}`,
  }));
  if (!ds.length) return label;
  const a = ds[0], b = ds[ds.length - 1];
  if (ds.length === 1 || (a.y === b.y && a.md === b.md)) return a.md;
  return a.y === b.y ? `${a.md} – ${b.md}` : `${a.y}.${a.md} – ${b.y}.${b.md}`;
};

export default function HallOfFamePage() {
  // 📌 「기록 관리」 링크는 관리자로 볼 때만 — 「유저 화면으로 보기」를 켜면 유저와 같다
  const { admin: isAdmin } = useAdminView();

  const [champions, setChampions] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [count, setCount] = useState(0);
  const [introLeft, setIntroLeft] = useState(INTRO_MS);
  const { profiles, load } = useDiscordProfiles();
  const mountAt = useRef(0);
  const chronRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    mountAt.current = performance.now();
    Promise.all([
      fetch("/api/posts?category=대회", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: [] })),
      fetch("/api/honors", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: [] })),
    ])
      .then(([tn, hn]) => {
        const posts = Array.isArray(tn?.data) ? tn.data : [];
        const fromTournaments = posts
          .filter((p: any) => statusOf(p) === "종료됨" && p.tournamentWinner?.trim())
          .map((p: any) => ({
            _id: p._id, category: p.tournamentGame || "TOURNAMENT", title: p.title,
            winner: p.tournamentWinner, winnerId: p.tournamentWinnerId || "",
            detail: p.tournamentPrize || "", dateLabel: p.tournamentDate || "", createdAt: p.createdAt, source: "tournament",
          }));
        const manual = (Array.isArray(hn?.data) ? hn.data : []).map((h: any) => ({
          _id: h._id, category: h.category || "기타", title: h.title,
          winner: h.winner, winnerId: h.winnerId || "",
          detail: h.detail || "", dateLabel: h.dateLabel || "", createdAt: h.createdAt, source: "manual",
        }));
        const merged = [...fromTournaments, ...manual].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setIntroLeft(Math.max(0, INTRO_MS - (performance.now() - mountAt.current)));
        setChampions(merged);
        load(Array.from(new Set(merged.flatMap((c: any) => parseIds(c.winnerId)))));
      })
      .finally(() => setIsLoading(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 같은 해(시작 연도) 기록끼리 묶는다 — 목록 순서(최신 먼저)는 그대로
  const groups = useMemo(() => {
    const out: { year: number; rows: any[] }[] = [];
    champions.forEach((c) => {
      const y = yearsOf(c)[0];
      const last = out[out.length - 1];
      if (last && last.year === y) last.rows.push(c);
      else out.push({ year: y, rows: [c] });
    });
    return out;
  }, [champions]);

  const latestId = champions[0]?._id;
  const total = champions.length;

  // 숫자 올라가기 — 히어로 글자가 다 선 뒤에
  useEffect(() => {
    if (!total) return;
    let raf = 0;
    const timer = setTimeout(() => {
      const t0 = performance.now();
      const step = (t: number) => {
        const p = Math.min(1, (t - t0) / 1200);
        setCount(Math.round(total * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, introLeft);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); };
  }, [total]); // eslint-disable-line react-hooks/exhaustive-deps

  // 보일 때 한 번 새긴다(줄 · 연도) + 금 선이 스크롤한 만큼 내려온다
  useEffect(() => {
    const chron = chronRef.current, fill = fillRef.current;
    if (!chron || !fill) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => {
        if (!e.isIntersecting) return;
        const t = e.target as HTMLElement;
        t.classList.add("seen");
        io.unobserve(t);
        // 등장이 끝나면 등장 애니메이션을 걷어 마우스 반응(사진 들림 등)이 먹게 한다
        if (t.classList.contains("hof-row")) timers.push(setTimeout(() => t.classList.add("done"), 1200));
      }),
      { rootMargin: "0px 0px -12% 0px" }
    );
    let raf = 0;
    const rail = () => {
      raf = 0;
      const r = chron.getBoundingClientRect();
      fill.style.height = `${Math.max(0, Math.min(r.height, window.innerHeight * 0.62 - r.top))}px`;
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(rail); };
    timers.push(setTimeout(() => {
      chron.querySelectorAll(".hof-row:not(.seen), .hof-yg:not(.seen)").forEach((el) => io.observe(el));
      fill.style.transition = "height .9s cubic-bezier(.16,1,.3,1)";
      rail();
      timers.push(setTimeout(() => { fill.style.transition = ""; }, 950));
    }, introLeft + 50));
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      io.disconnect();
      timers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [groups]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className="w-full flex-1 flex flex-col relative bg-[#080808]">
      <HofStyles />

      {/* ── 히어로 ── */}
      <section className="hof-hero">
        <div className="hof-grid" aria-hidden />
        {[
          { l: "18%", t: "22%", d: "0s" }, { l: "31%", t: "62%", d: "1.1s" }, { l: "47%", t: "16%", d: "2.3s" },
          { l: "68%", t: "58%", d: "0.6s" }, { l: "82%", t: "28%", d: "1.7s" }, { l: "90%", t: "70%", d: "2.9s" },
        ].map((s, i) => (
          <span key={i} aria-hidden className="hof-dust" style={{ left: s.l, top: s.t, animationDelay: s.d }} />
        ))}

        <div className="hof-hero-in">
          <Emblem />
          <div className="hof-eyebrow"><i /><span>Hall of Fame</span><i /></div>
          <h1 className="hof-title" aria-label="명예의 전당">
            <Chars text="명예의" />
            <span className="hof-ch hof-sp" />
            <Chars text="전당" from={3} gold />
          </h1>
          <p className="hof-sub">고급 이글루의 역사를 기록합니다.</p>
          {!isLoading && total > 0 && (
            <p className="hof-cnt"><span>{count}</span> Records Engraved</p>
          )}
          <div className="hof-div" aria-hidden><i /><span>✦</span><i /></div>
        </div>
      </section>

      <div className="hof-wrap">
        {isAdmin && !isLoading && (
          <div className="hof-admin"><Link href="/admin/honors">기록 관리 ›</Link></div>
        )}

        {isLoading ? (
          <div className="text-center py-20 text-gray-500 font-bold">불러오는 중...</div>
        ) : total === 0 ? (
          <div className="text-center py-24">
            <p className="text-5xl mb-6">🏆</p>
            <p className="text-white font-black text-lg mb-2">아직 기록된 우승자가 없습니다</p>
            <p className="text-gray-500 text-sm mb-8">역사의 첫 페이지가 당신을 기다립니다.</p>
            <Link href="/tournament" className="inline-block px-8 py-3.5 bg-[#e91e3f] hover:bg-[#d01634] text-white text-sm font-bold rounded-full transition-colors">진행 중인 대회 보기</Link>
          </div>
        ) : (
          /* ── 연대기 — 연도 열 | 금 선(마디) | 본문 ── */
          <div ref={chronRef} className="hof-chron" style={{ animationDelay: `${introLeft}ms` }}>
            <span className="hof-rail" aria-hidden />
            <span ref={fillRef} className="hof-rail-fill" aria-hidden />
            {groups.map((g) => (
              <section key={g.year} className="hof-yg">
                <div className="hof-ycol">
                  <div className="hof-ystick">
                    <span className="hof-node hof-node-y" aria-hidden />
                    <span className="hof-yr"><b>{g.year}</b><i aria-hidden>{g.year}</i></span>
                  </div>
                </div>
                <div className="hof-rows">
                  {g.rows.map((c) => {
                    const members = parseIds(c.winnerId).map((id) => profiles[id]).filter((p) => p && !p.failed);
                    // 혼자 우승한 기록에서 같은 이름이 한 번 더 나오지 않게
                    const showMembers = members.length > 1 || (members.length === 1 && members[0].globalName !== c.winner);
                    return (
                      <article key={c._id} className="hof-row">
                        <span className="hof-node" aria-hidden />
                        <div className="hof-body">
                          <div className="hof-tag">
                            <span className="hof-pill"><span className="hof-tw">✦</span>{rankLabelOf(c)}</span>
                            <span className="hof-cat">{groupOf(c)}</span>
                            {c._id === latestId && <span className="hof-latest">Latest</span>}
                            {c.dateLabel && <span className="hof-date">{dateOf(c.dateLabel)}</span>}
                          </div>
                          <div className="hof-who">
                            {members.length > 0 && (
                              <div className="hof-avs">
                                {members.map((p, i) => (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img key={i} src={p.avatarUrl} alt={p.globalName} title={p.globalName} style={{ "--a": i } as React.CSSProperties} />
                                ))}
                              </div>
                            )}
                            <h3 className="hof-name"><span className="hof-mask"><span className="hof-nm">{c.winner}</span></span></h3>
                          </div>
                          {showMembers && (
                            <p className="hof-mem">{members.map((p, i) => <span key={i}>{p.globalName}</span>)}</p>
                          )}
                          <p className="hof-ttl">{c.title}</p>
                          {c.detail && <p className="hof-meta">{c.detail}</p>}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

// 📌 명예의 전당 전용 모양 · 모션 — 시안 .claude/mockups/hall-of-fame/gen.mjs 와 같은 값
const HofStyles = () => (
  <style dangerouslySetInnerHTML={{ __html: `
    .hof-hero { --g:#d4af37; --gd:#8f6f1c; position:relative; padding:72px 24px 48px; overflow:hidden; text-align:center; }
    .hof-hero::before { content:""; position:absolute; left:0; right:0; top:0; height:1px; background:rgba(212,175,55,.28); }
    .hof-grid { position:absolute; inset:0; pointer-events:none; opacity:.5;
      background-image:linear-gradient(rgba(255,255,255,.025) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.025) 1px,transparent 1px);
      background-size:44px 44px; -webkit-mask-image:radial-gradient(ellipse 80% 60% at 50% 0%,#000 40%,transparent 100%); mask-image:radial-gradient(ellipse 80% 60% at 50% 0%,#000 40%,transparent 100%); }
    .hof-dust { position:absolute; width:3px; height:3px; background:#d4af37; pointer-events:none; animation:hofDust 5.5s ease-in-out infinite; }
    @keyframes hofDust { 0%,100% { opacity:0; transform:translateY(0); } 50% { opacity:.85; transform:translateY(-12px); } }
    .hof-hero-in { position:relative; z-index:1; max-width:900px; margin:0 auto; }

    /* 월계관 — 테두리가 그려지고, 잎이 아래부터 돋고, 별이 내려앉는다 */
    .hof-emb { width:104px; height:104px; display:block; margin:0 auto 22px; overflow:visible; }
    .hof-ring { fill:none; stroke:rgba(212,175,55,.22); stroke-width:1; stroke-dasharray:346; stroke-dashoffset:346; animation:hofDraw 1.1s .1s cubic-bezier(.65,0,.35,1) forwards; }
    .hof-stem { fill:none; stroke:#d4af37; stroke-width:1.8; stroke-linecap:round; stroke-dasharray:100; stroke-dashoffset:100; animation:hofDraw .7s .15s ease-out forwards; }
    .hof-leaf { fill:#d4af37; stroke:#8f6f1c; stroke-width:.6; transform-origin:0 0; opacity:0; animation:hofLeaf .42s calc(.25s + var(--i) * .075s) cubic-bezier(.34,1.56,.64,1) forwards; }
    .hof-starshape { fill:#f3d774; stroke:#8f6f1c; stroke-width:.8; transform-box:fill-box; transform-origin:center; opacity:0; animation:hofStar .6s .95s cubic-bezier(.34,1.56,.64,1) forwards; }
    .hof-burst { fill:none; stroke:#d4af37; stroke-width:1.2; opacity:0; transform-box:fill-box; transform-origin:center; animation:hofBurst .7s 1.2s ease-out forwards; }
    @keyframes hofDraw { to { stroke-dashoffset:0; } }
    @keyframes hofLeaf { from { opacity:0; transform:scale(0); } to { opacity:1; transform:scale(1); } }
    @keyframes hofStar { 0% { opacity:0; transform:translateY(-16px) rotate(-120deg) scale(.4); } 100% { opacity:1; transform:none; } }
    @keyframes hofBurst { 0% { opacity:.9; transform:scale(.6); } 100% { opacity:0; transform:scale(2.6); } }
    @keyframes hofFade { to { opacity:1; } }
    @keyframes hofGrow { to { transform:scaleX(1); } }
    @keyframes hofRise { to { transform:none; } }
    @keyframes hofTwinkle { 0%,100% { opacity:.5; transform:scale(1); } 50% { opacity:1; transform:scale(1.3); } }

    .hof-eyebrow { display:flex; align-items:center; justify-content:center; gap:12px; margin-bottom:20px; }
    .hof-eyebrow span { font-size:10px; font-weight:900; letter-spacing:.5em; padding-left:.5em; text-transform:uppercase; color:#d4af37; opacity:0; animation:hofFade .6s .35s forwards; }
    .hof-eyebrow i { height:1px; width:40px; background:rgba(212,175,55,.5); transform:scaleX(0); animation:hofGrow .7s .4s cubic-bezier(.16,1,.3,1) forwards; }
    .hof-eyebrow i:first-child, .hof-div i:first-child { transform-origin:right; }
    .hof-eyebrow i:last-child, .hof-div i:last-child { transform-origin:left; }

    /* 제목 — 한 자씩 올라오고, 「전당」은 단색 금 + 아래 짙은 턱, 날이 선 반짝 띠가 지나간다 */
    .hof-title { font-size:76px; font-weight:900; letter-spacing:-.05em; line-height:1; margin-bottom:22px; display:flex; justify-content:center; }
    .hof-ch { display:inline-block; overflow:hidden; padding:0 .01em .1em; }
    .hof-ch > span { display:inline-block; transform:translateY(110%); animation:hofRise .8s calc(.45s + var(--d) * .07s) cubic-bezier(.16,1,.3,1) forwards; }
    .hof-sp { width:.2em; }
    .hof-au { filter:drop-shadow(0 3px 0 #3d300c); }
    .hof-au > span {
      color:#d4af37; -webkit-text-fill-color:transparent; -webkit-background-clip:text; background-clip:text;
      background:linear-gradient(105deg,#d4af37 0 40%,#fff3c4 40% 45%,#d4af37 45% 100%) no-repeat; background-size:300% 100%; background-position:100% 0;
      -webkit-background-clip:text; background-clip:text;
      animation:hofRise .8s calc(.45s + var(--d) * .07s) cubic-bezier(.16,1,.3,1) forwards, hofGlint .9s calc(1.5s + (var(--d) - 3) * .14s) ease-in-out, hofGlint .9s calc(9s + (var(--d) - 3) * .14s) ease-in-out;
    }
    @keyframes hofGlint { from { background-position:100% 0; } to { background-position:0% 0; } }
    .hof-sub { font-size:15px; color:#9ca3af; opacity:0; animation:hofFade .6s 1s forwards; }
    .hof-cnt { margin-top:20px; font-size:13px; font-weight:800; letter-spacing:.2em; text-transform:uppercase; color:rgba(212,175,55,.85); font-variant-numeric:tabular-nums; opacity:0; animation:hofFade .5s 1.1s forwards; }
    .hof-div { display:flex; align-items:center; justify-content:center; gap:12px; margin-top:26px; }
    .hof-div i { width:80px; height:1px; background:rgba(212,175,55,.3); transform:scaleX(0); animation:hofGrow .8s 1.2s cubic-bezier(.16,1,.3,1) forwards; }
    .hof-div span { font-size:9px; color:rgba(212,175,55,.75); opacity:0; animation:hofFade .4s 1.3s forwards, hofTwinkle 2.8s 1.7s ease-in-out infinite; }

    /* ── 연대기 ── */
    .hof-wrap { --g:#d4af37; width:100%; max-width:1024px; margin:0 auto; padding:8px 24px 80px; flex:1; }
    .hof-admin { display:flex; justify-content:flex-end; margin-bottom:8px; }
    .hof-admin a { font-size:11px; font-weight:700; color:#6b7280; transition:color .2s; }
    .hof-admin a:hover { color:#fff; }
    .hof-chron { position:relative; opacity:0; animation:hofFade .4s forwards; }
    .hof-rail, .hof-rail-fill { position:absolute; left:170px; top:0; width:1px; }
    .hof-rail { bottom:0; background:rgba(212,175,55,.14); }
    .hof-rail-fill { height:0; background:#d4af37; }
    .hof-yg { display:grid; grid-template-columns:150px minmax(0,1fr); column-gap:40px; }
    .hof-yg + .hof-yg { border-top:1px solid rgba(212,175,55,.2); }
    /* 상단 바(48px · 2026-12-06 얇아짐)에 가리지 않게 그 아래에서 따라온다 */
    .hof-ystick { position:sticky; top:72px; padding-top:40px; }
    .hof-yr { position:relative; display:inline-block; font-size:56px; font-weight:900; letter-spacing:-.05em; line-height:1; font-variant-numeric:tabular-nums; }
    .hof-yr b { color:transparent; -webkit-text-stroke:1.2px rgba(212,175,55,.45); }
    .hof-yr i { position:absolute; left:0; top:0; font-style:normal; color:#d4af37; clip-path:inset(0 100% 0 0); transition:clip-path 1s cubic-bezier(.65,0,.35,1); }
    .hof-yg.seen .hof-yr i { clip-path:inset(0 0 0 0); }

    .hof-node { position:absolute; width:10px; height:10px; transform:rotate(45deg) scale(0); border:1.5px solid #d4af37; background:#080808; z-index:1; }
    .hof-node::after { content:""; position:absolute; inset:-1.5px; border:1.5px solid #d4af37; opacity:0; }
    .hof-node-y { display:none; }
    .hof-row .hof-node { left:-25px; top:48px; }
    .hof-yg.seen .hof-node-y, .hof-row.seen .hof-node { animation:hofPop .5s cubic-bezier(.34,1.56,.64,1) forwards; }
    .hof-row.seen .hof-node { background:#d4af37; }
    @keyframes hofPop { from { transform:rotate(45deg) scale(0); } to { transform:rotate(45deg) scale(1); } }

    .hof-row { position:relative; padding:40px 0 44px; }
    .hof-row + .hof-row { border-top:1px solid rgba(212,175,55,.1); }
    .hof-row::before { content:""; position:absolute; top:0; bottom:0; left:-40px; right:-24px; background:rgba(212,175,55,.028); opacity:0; transition:opacity .35s; pointer-events:none; }
    .hof-body { position:relative; transition:transform .45s cubic-bezier(.16,1,.3,1); }
    .hof-tag { display:flex; align-items:center; gap:10px; margin-bottom:16px; min-width:0; }
    .hof-pill { display:inline-flex; align-items:center; gap:6px; flex:none; padding:4px 10px; border-radius:99px; border:1px solid rgba(212,175,55,.4); background:rgba(212,175,55,.06); color:#d4af37; font-size:10px; font-weight:900; letter-spacing:.22em; text-transform:uppercase; }
    .hof-tw { display:inline-block; animation:hofTwinkle 2.8s ease-in-out infinite; }
    .hof-cat { font-size:10px; font-weight:900; letter-spacing:.28em; color:#6b7280; text-transform:uppercase; white-space:nowrap; }
    .hof-latest { flex:none; font-size:9px; font-weight:900; letter-spacing:.24em; text-transform:uppercase; padding:4px 8px; border-radius:99px; border:1px solid rgba(255,255,255,.14); color:#9ca3af; }
    .hof-date { margin-left:auto; flex:none; padding-left:12px; font-size:13px; font-weight:700; letter-spacing:.02em; color:#9ca3af; white-space:nowrap; font-variant-numeric:tabular-nums; }
    .hof-who { display:flex; align-items:center; flex-wrap:wrap; gap:16px; margin-bottom:12px; }
    .hof-avs { display:flex; flex:none; }
    .hof-avs img { width:56px; height:56px; border-radius:99px; object-fit:cover; background:#1f2937; box-shadow:0 0 0 2px #080808; transition:transform .4s cubic-bezier(.34,1.56,.64,1) calc(var(--a) * 45ms), box-shadow .3s; }
    .hof-avs img + img { margin-left:-12px; }
    .hof-name { font-size:48px; font-weight:900; letter-spacing:-.03em; line-height:1; min-width:0; word-break:keep-all; color:#fff; }
    .hof-mask { display:inline-block; overflow:hidden; padding-bottom:8px; margin-bottom:-8px; vertical-align:bottom; }
    .hof-nm { display:inline-block; padding-bottom:6px; background:linear-gradient(#d4af37,#d4af37) left bottom/0% 2px no-repeat; transition:background-size .5s cubic-bezier(.16,1,.3,1); }
    .hof-mem { display:flex; flex-wrap:wrap; gap:4px 14px; font-size:15px; font-weight:500; color:#9ca3af; margin-bottom:10px; word-break:keep-all; }
    .hof-ttl { font-size:14px; color:#d1d5db; margin-bottom:6px; word-break:keep-all; }
    .hof-meta { font-size:13px; color:#6b7280; word-break:keep-all; }

    /* 보일 때 차례로 새겨진다 — 마디 → 이름표 → 이름 → 사진 → 나머지 */
    .hof-row:not(.done) .hof-tag, .hof-row:not(.done) .hof-mem, .hof-row:not(.done) .hof-ttl, .hof-row:not(.done) .hof-meta { opacity:0; transform:translateY(10px); }
    .hof-row:not(.done) .hof-nm { transform:translateY(140%); }
    .hof-row:not(.done) .hof-avs img { opacity:0; transform:scale(.5); }
    .hof-row.seen:not(.done) .hof-tag { animation:hofUp .55s .08s cubic-bezier(.16,1,.3,1) forwards; }
    .hof-row.seen:not(.done) .hof-nm { animation:hofRise .75s .16s cubic-bezier(.16,1,.3,1) forwards; }
    .hof-row.seen:not(.done) .hof-avs img { animation:hofUp .5s calc(.22s + var(--a) * .07s) cubic-bezier(.34,1.56,.64,1) forwards; }
    .hof-row.seen:not(.done) .hof-mem { animation:hofUp .55s .34s cubic-bezier(.16,1,.3,1) forwards; }
    .hof-row.seen:not(.done) .hof-ttl { animation:hofUp .55s .4s cubic-bezier(.16,1,.3,1) forwards; }
    .hof-row.seen:not(.done) .hof-meta { animation:hofUp .55s .46s cubic-bezier(.16,1,.3,1) forwards; }
    @keyframes hofUp { to { opacity:1; transform:none; } }

    /* 마우스 — 금 마디가 울리고, 이름에 금 밑줄이 그어지고, 사진이 차례로 들린다(손가락 화면은 누르는 순간만) */
    @media (hover: hover) {
      .hof-row:hover::before { opacity:1; }
      .hof-row:hover .hof-body { transform:translateX(8px); }
      .hof-row:hover .hof-nm { background-size:100% 2px; }
      .hof-row:hover .hof-avs img { transform:translateY(-4px); box-shadow:0 0 0 2px #080808, 0 0 0 3.5px rgba(212,175,55,.7); }
      .hof-row:hover .hof-node::after { animation:hofPing .8s ease-out; }
      .hof-row:hover .hof-node { box-shadow:0 0 0 3px #080808, 0 0 0 4px rgba(212,175,55,.55); }
    }
    @keyframes hofPing { from { opacity:.9; transform:scale(1); } to { opacity:0; transform:scale(2.6); } }
    .hof-row:active::before { opacity:1; }

    /* ── 폰 ── */
    @media (max-width: 767px) {
      .hof-hero { padding:48px 20px 36px; }
      .hof-emb { width:84px; height:84px; margin-bottom:18px; }
      .hof-title { font-size:46px; margin-bottom:16px; }
      .hof-au { filter:drop-shadow(0 2px 0 #3d300c); }
      .hof-sub { font-size:13px; }
      .hof-cnt { font-size:11px; }
      .hof-wrap { padding:8px 20px 60px; }
      .hof-rail, .hof-rail-fill { left:5px; }
      .hof-yg { display:block; }
      /* 연도 머리 — 상단 바(내리면 56px) 바로 아래에 붙어 따라온다.
         연도 칸(ycol)을 풀어야 따라올 자리가 그 해 기록 전체가 된다(칸 안에 갇히면 안 따라옴) */
      .hof-ycol { display:contents; }
      .hof-ystick { position:sticky; top:56px; z-index:2; background:#080808; padding:26px 0 4px 28px; }
      .hof-yr { font-size:40px; }
      .hof-node-y { display:block; left:-0.5px; top:40px; width:12px; height:12px; }
      .hof-rows { padding-left:28px; }
      .hof-row { padding:24px 0 30px; }
      .hof-row .hof-node { left:-27.5px; top:30px; }
      .hof-row::before { left:-28px; right:-20px; }
      .hof-tag { gap:7px; }
      .hof-pill { padding:4px 8px; gap:5px; letter-spacing:.14em; }
      .hof-cat { letter-spacing:.05em; }
      .hof-latest { padding:3px 6px; letter-spacing:.12em; }
      .hof-date { font-size:11.5px; padding-left:4px; letter-spacing:0; }
      .hof-avs img { width:44px; height:44px; }
      .hof-who { gap:12px; }
      .hof-name { font-size:30px; }
      .hof-mem { font-size:13px; gap:2px 12px; }
      .hof-ttl { font-size:13px; }
      .hof-meta { font-size:12px; }
    }
    /* 더 좁은 폰 — 이름표 줄이 넘치면 날짜가 다음 줄로 내려간다 */
    @media (max-width: 374px) {
      .hof-tag { flex-wrap:wrap; row-gap:6px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .hof-hero *, .hof-wrap * , .hof-chron { animation-duration:.01ms !important; animation-delay:0s !important; transition-duration:.01ms !important; }
    }
  `}} />
);
