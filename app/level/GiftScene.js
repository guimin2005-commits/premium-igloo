"use client";
// 📌 2026-12-25 크리스마스 선물 연출 — 운영자 "SYSTEM : LEVEL 들어가면 선물 주는 연출 띄우자"
//    썰매가 지나가며 상자를 떨어뜨림 → 「선물 열기」(상자를 눌러도) → 들썩이다 열림 → 코인 · 프로필 테두리(내 사진에 씌워) · 배지가 상자에서 나와 자리에 앉음 → 「바로 착용」 / 「닫기」
//    물건은 이미 지급돼 있다(lib/levelGift) — 이 화면은 보여 주기만. 상자가 열린 순간 서버에 본 것으로 적어 다시 안 뜬다. 관리자는 /level?gift=1 로 미리 볼 수 있다(적지 않음)
//    📌 음악 — LEVEL 음악(lib/levelBgm, page.js 가 켠다)이 연출 시작부터 흐르고 닫아도 그대로 이어진다.
//       주소로 바로 들어와 브라우저가 소리를 막아 두었을 때만 「선물 받기」부터(누르면 썰매 출발) — 떨어지는 「툭」부터 들리게. 음악 · 효과음을 다 꺼 둔 사람은 바로 시작
//    나오는 동안 아무 데나 누르면 그 자리 끝으로 건너뜀. 움직임 줄이기면 놓인 상자부터 · 열면 바로 결과
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import AvatarFrame, { frameSizeOf } from "../components/AvatarFrame";
import ItemIcon from "../components/ItemIcon";
import { CoinIcon } from "./XmasCoinWindow";
import { createGiftStage, T, LAND_AT } from "./giftFx";
import { playPouchSfx } from "./xmasPouchSfx";
import { playTone, sfxMuted } from "@/lib/sfx";
import { musicMuted, soundOpen } from "@/lib/music";
import { LEVEL_GIFT } from "@/lib/levelGift";

const POP0 = 260, GAP = 300, FLY = 640; // ms — 뚜껑이 튀고 첫 선물이 나올 때까지 · 선물 사이 · 날아가 앉는 시간
const CSS = `
.gs { position: fixed; inset: 0; z-index: 600; overflow: hidden; background: #0a1122; user-select: none; -webkit-user-select: none; }
.gs.out { opacity: 0; transition: opacity .22s ease-in; pointer-events: none; }
.gs canvas { position: absolute; left: 0; top: 0; image-rendering: pixelated; animation: gsIn .35s ease-out; }
.gs-hit { position: absolute; padding: 0; border: 0; background: transparent; cursor: pointer; }
.gs-t { position: absolute; left: 0; right: 0; margin: 0; padding: 0 16px; text-align: center; color: #fff; font-weight: 900; letter-spacing: -.02em; word-break: keep-all; text-shadow: 0 2px 0 #0a1122; pointer-events: none; }
.gs-say { font-size: 34px; line-height: 44px; transform: translateY(-50%); animation: gsUp .4s cubic-bezier(.16,1,.3,1) both; }
.gs-sub { display: block; font-size: 17px; line-height: 24px; font-weight: 700; letter-spacing: 0; color: #c4d4ec; }
.gs-big { display: block; margin-top: 4px; font-size: 46px; line-height: 56px; }
.gs-row { position: absolute; left: 0; right: 0; display: flex; justify-content: center; align-items: flex-start; pointer-events: none; transform-origin: 50% 50%; }
.gs-one { width: 270px; display: flex; flex-direction: column; align-items: center; text-align: center; }
.gs-x { animation: gsX ${FLY}ms cubic-bezier(.3,.1,.5,1) both; }
.gs-y { display: grid; place-items: center; height: 182px; animation: gsY ${FLY}ms cubic-bezier(.2,.9,.3,1) both; }
.gs-float { display: grid; place-items: center; animation: gsFloat 3.4s ease-in-out infinite; }
.gs-kind, .gs-name { display: block; animation: gsUp .32s ease-out both; text-shadow: 0 2px 0 #0a1122; word-break: keep-all; }
.gs-kind { margin-top: 10px; font-size: 15px; line-height: 22px; font-weight: 700; color: #a9bcdf; }
.gs-name { font-size: 21px; line-height: 28px; font-weight: 900; color: #fff; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.gs-pic { position: relative; display: grid; place-items: center; }
.gs-pic > img.me, .gs-pic > span.me { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; background: #2f4576; color: #fff; display: grid; place-items: center; font-weight: 900; }
.gs-btns { position: absolute; left: 0; right: 0; display: flex; justify-content: center; gap: 10px; padding: 0 16px; animation: gsUp .36s ease-out both; }
.gs-b { height: 50px; min-width: 148px; padding: 0 26px; border-radius: 25px; border: 2px solid #fff; background: #fff; color: #131313; font-size: 16px; line-height: 24px; font-weight: 800; cursor: pointer; transition: background-color .15s, border-color .15s; }
.gs-b:hover { background: #e4eeff; border-color: #e4eeff; }
.gs-b.sub { background: #16243f; border-color: #6f82ac; color: #fff; }
.gs-b.sub:hover { background: #22345a; border-color: #bccdec; }
.gs-b:disabled { opacity: .6; cursor: default; }
.gs-b:focus-visible, .gs-hit:focus-visible { outline: 2px solid #ffe08a; outline-offset: 3px; }
@media (max-width: 899px) {
  .gs-say { font-size: 25px; line-height: 34px; }
  .gs-sub { font-size: 15px; line-height: 22px; }
  .gs-big { margin-top: 2px; font-size: 34px; line-height: 42px; }
  .gs-one { width: min(33.33%, 200px); }
  .gs-y { height: 142px; }
  .gs-kind { margin-top: 6px; font-size: 13px; line-height: 18px; }
  .gs-name { font-size: 16px; line-height: 22px; }
  .gs-row { padding: 0 6px; }
  .gs-b { height: 48px; min-width: 132px; }
}
@keyframes gsIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes gsUp { from { opacity: 0; transform: translateY(var(--uy, 10px)); } to { opacity: 1; } }
@keyframes gsX { from { transform: translateX(var(--fx, 0)); } to { transform: none; } }
@keyframes gsY { 0% { opacity: 0; transform: translateY(var(--fy, 0)) scale(.18); } 12% { opacity: 1; } 62% { transform: translateY(-16px) scale(1.08); } 82% { transform: translateY(4px) scale(.98); } 100% { opacity: 1; transform: none; } }
@keyframes gsFloat { 0%, 100% { transform: none; } 50% { transform: translateY(-6px); } }
.gs-say { --uy: calc(-50% + 10px); }
@media (prefers-reduced-motion: reduce) { .gs, .gs * { animation: none !important; } }
`;
const wantsStill = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
// 누른 적이 없으면 브라우저가 소리를 막아 두었다가 첫 누름에 한꺼번에 쏟는다 — 그때까지는 내지 않는다
const sfx = (name, o) => { if (navigator.userActivation && !navigator.userActivation.hasBeenActive && playTone.ctx?.state !== "running") return; playPouchSfx(name, o); };
const post = (url, body) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) }).then((r) => r.json()).catch(() => null);

function CountUp({ to, delay, still }) {
  const [v, setV] = useState(still ? to : 0);
  useEffect(() => {
    if (still) return;
    let raf = 0; const t0 = performance.now() + delay;
    const step = (t) => { const k = Math.max(0, Math.min(1, (t - t0) / 700)); setV(Math.round((to * (1 - (1 - k) ** 3)) / 10) * 10); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, delay, still]);
  return <>{v.toLocaleString("ko-KR")}개</>;
}

export default function GiftScene({ gift, photo, name, preview, pushToast, onWorn, onClose }) {
  const root = useRef(null), cv = useRef(null), stage = useRef(null), run = useRef({ mode: "in", t0: 0 }), acts = useRef({});
  const [still] = useState(wantsStill);
  const [phase, setPhase] = useState(still ? "wait" : "boot"); // boot 소리 되나 묻는 0.25초 → (막혀 있으면 call 「선물 받기」) → in 썰매 · 떨어짐 → wait 놓여 있음 → open 들썩임 → show 열림
  const [box, setBox] = useState(null); // 무대 자리(px)
  const [busy, setBusy] = useState(false), [out, setOut] = useState(false);

  // 무대 — 크기 재기 · 그리기(30장/초)
  useLayoutEffect(() => {
    const st = createGiftStage(cv.current); stage.current = st; st.setStill(still); run.current = { mode: still ? "wait" : "in", t0: still ? performance.now() : Infinity }; // Infinity = 썰매가 오기 전 밤 풍경에서 멈춤
    const fit = () => { const W = root.current.clientWidth, H = root.current.clientHeight, m = st.layout(W, H); if (m) setBox({ ...m, W, H }); };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(root.current);
    let raf = 0, last = 0;
    const loop = (t) => {
      raf = requestAnimationFrame(loop);
      if (t - last < 30) return;
      last = t;
      const r = run.current, ms = Math.max(0, t - r.t0), dim = r.mode === "open" ? Math.max(0, Math.min(1, (ms - T.SHAKE) / 420)) * 0.62 : 0;
      st.render(r.mode, ms, t, dim);
    };
    raf = requestAnimationFrame(loop);
    // 뒤 화면 스크롤은 전역 ScrollLock("fixed inset-0")이 잠근다. 스크롤바 자리(오른쪽 10px)까지 덮게 이 화면 동안만 자리를 없앤다
    const html = document.documentElement; html.style.scrollbarGutter = "auto";
    return () => { cancelAnimationFrame(raf); ro.disconnect(); html.style.scrollbarGutter = ""; };
  }, [still]);

  const go = (mode, next) => { run.current = { mode, t0: performance.now() }; setPhase(next); };
  const open = () => { if (phase !== "in" && phase !== "wait") return; go("open", "open"); if (still) { run.current.t0 -= T.SHAKE + T.LID + 2000; setPhase("show"); } };
  const skip = () => { if (phase === "call") go("in", "in"); else if (phase === "in") go("wait", "wait"); else if (phase === "open") { run.current.t0 = performance.now() - T.SHAKE; setPhase("show"); } };
  const close = () => { if (out) return; setOut(true); setTimeout(() => onClose?.(), 220); };
  useEffect(() => { acts.current = { phase, open, skip, close }; });

  // 차례 · 소리
  useEffect(() => {
    const ts = [], at = (ms, f) => ts.push(setTimeout(f, ms));
    if (phase === "boot") {
      let live = true;
      (sfxMuted() && musicMuted() ? Promise.resolve(true) : soundOpen()).then((ok) => { if (live) { if (ok) go("in", "in"); else setPhase("call"); } });
      return () => { live = false; };
    }
    if (phase === "in") {
      [150, 800, 1450, 2100].forEach((ms) => at(ms, () => sfx("sleigh")));
      at(T.DROP, () => sfx("fall"));
      at(LAND_AT, () => sfx("thud"));
      at(Math.max(LAND_AT + 700, T.SLEIGH), () => go("wait", "wait"));
    } else if (phase === "open") {
      sfx("shake"); at(420, () => sfx("shake"));
      [0, 1, 2, 3].forEach((k) => at(330 + k * 190, () => sfx("step", { k, top: 6 })));
      at(T.SHAKE, () => { sfx("burst", { top: 3 }); setPhase("show"); });
    } else if (phase === "show") {
      if (!preview) post("/api/xp/gift-seen");
      if (still) { sfx("top", { rank: 3 }); return; }
      [1, 4, 3].forEach((rank, i) => at(POP0 + i * GAP + FLY * 0.55, () => sfx("pop", { i: 1 + i * 2, rank })));
      at(POP0 + 2 * GAP + FLY + 80, () => sfx("top", { rank: 3 }));
    }
    return () => ts.forEach(clearTimeout);
  }, [phase, preview, still]);

  useEffect(() => {
    const onKey = (e) => {
      const a = acts.current;
      if (e.key === "Escape") { e.stopPropagation(); if (a.phase === "show") a.close(); else a.skip(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const wear = async () => {
    if (busy) return;
    if (preview) { pushToast?.("미리보기라 착용하지 않았습니다."); close(); return; }
    setBusy(true);
    const [f, b] = await Promise.all([post("/api/xp/avatar-frame", { frame: LEVEL_GIFT.frame }), gift?.badgeId ? post("/api/xp/badge", { itemId: gift.badgeId, on: true }) : null]);
    setBusy(false);
    if (f?.success && b?.success) pushToast?.("산타 모자와 엠블럼을 착용했습니다.", true);
    else if (f?.success) pushToast?.(b?.error ? `산타 모자를 착용했습니다. ${b.error}` : "산타 모자를 착용했습니다.", true);
    else if (b?.success) pushToast?.("엠블럼을 착용했습니다.", true);
    else { pushToast?.(f?.error || "착용하지 못했습니다."); return; }
    onWorn?.();
    close();
  };

  // 결과 자리 — 제목 아래에서 상자 윗부분까지 가운데. 낮은 화면은 통째로 줄인다
  const small = !!box && box.W < 900, px = small ? 58 : 92;
  const top = box ? Math.max(20, Math.round(box.H * 0.075)) : 0, titleH = small ? 66 : 84, rowH = small ? 210 : 270;
  const y0 = top + titleH, y1 = box ? box.boxTop + (small ? 34 : 30) : 0, k = box ? Math.min(1, Math.max(0.5, (y1 - y0) / rowH)) : 1;
  const rowTop = Math.round(y0 + (y1 - y0 - rowH) / 2), slot = box ? (small ? Math.min(200, (box.W - 12) / 3) : 270) : 0;
  const fy = box ? Math.round((box.boxTop + 60 - (rowTop + rowH / 2)) / k + 40) : 0;
  const btnTop = box ? Math.min(box.H - 74, box.boxBottom + (small ? 34 : 24)) : 0;
  const done = POP0 + 2 * GAP + FLY;
  const wait = (ms) => (still ? undefined : { animationDelay: `${ms}ms` });
  const things = [
    { kind: "크리스마스 코인", name: <CountUp to={LEVEL_GIFT.coins} delay={POP0 + FLY * 0.7} still={still} />, art: <CoinIcon size={small ? 64 : 112} /> },
    { kind: "프로필 테두리", name: "산타 모자", art: (
      <span className="gs-pic" style={{ width: px, height: px, marginTop: small ? 16 : 26 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo ? <img className="me" src={photo} alt="" draggable={false} /> : <span className="me" style={{ fontSize: px * 0.4 }}>{String(name || "").slice(0, 1)}</span>}
        <AvatarFrame frame={LEVEL_GIFT.frame} px={px} />
      </span>
    ) },
    { kind: "배지", name: "2026 크리스마스 엠블럼", art: <ItemIcon icon={LEVEL_GIFT.badgeIcon} size={small ? 96 : 128} /> },
  ];

  return createPortal(
    <div ref={root} className={`gs fixed inset-0${out ? " out" : ""}`} role="dialog" aria-modal="true" aria-label="크리스마스 선물" onClick={skip}>
      <style>{CSS}</style>
      <canvas ref={cv} aria-hidden />
      {box && phase === "call" && (
        <div className="gs-btns" style={{ top: btnTop }}><button type="button" className="gs-b" autoFocus onClick={(e) => { e.stopPropagation(); skip(); }}>선물 받기</button></div>
      )}
      {box && phase === "wait" && (
        <>
          <p className="gs-t gs-say" style={{ top: box.textY }}>특별 선물이 도착했습니다</p>
          <button type="button" className="gs-hit" tabIndex={-1} aria-hidden style={{ left: box.W / 2 - 34 * box.s, width: 68 * box.s, top: box.boxTop, height: box.boxBottom - box.boxTop }} onClick={(e) => { e.stopPropagation(); open(); }} />
          <div className="gs-btns" style={{ top: btnTop }}><button type="button" className="gs-b" autoFocus onClick={(e) => { e.stopPropagation(); open(); }}>선물 열기</button></div>
        </>
      )}
      {box && phase === "show" && (
        <>
          <p className="gs-t" style={{ top }}>
            <span className="gs-sub" style={{ animation: still ? undefined : `gsUp .4s ${done}ms ease-out both` }}>오늘도 고급 이글루와 함께</span>
            <span className="gs-big" style={{ animation: still ? undefined : `gsUp .4s ${done + 90}ms ease-out both` }}>메리 크리스마스</span>
          </p>
          <div className="gs-row" style={{ top: rowTop, height: rowH, transform: k < 1 ? `scale(${k})` : undefined, "--fy": `${fy}px` }}>
            {things.map((x, i) => (
              <div key={x.kind} className="gs-one">
                <div className="gs-x" style={{ "--fx": `${(1 - i) * slot}px`, ...wait(POP0 + i * GAP) }}>
                  <div className="gs-y" style={wait(POP0 + i * GAP)}><div className="gs-float" style={wait(done + 300 + i * 420)}>{x.art}</div></div>
                </div>
                <span className="gs-kind" style={wait(POP0 + i * GAP + FLY * 0.7)}>{x.kind}</span>
                <span className="gs-name" style={wait(POP0 + i * GAP + FLY * 0.7)}>{x.name}</span>
              </div>
            ))}
          </div>
          <div className="gs-btns" style={{ top: btnTop, ...wait(done + 260) }} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="gs-b" disabled={busy} onClick={wear}>바로 착용</button>
            <button type="button" className="gs-b sub" disabled={busy} onClick={close}>닫기</button>
          </div>
        </>
      )}
    </div>,
    document.body
  );
}
