import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { isLgNow, isSideNow } from "@/lib/foldMedia";

// 📌 폰 LEVEL 카드 접기 — 2026-12-31 운영자 「만들어줘」(시안 .claude/mockups/base-deco/tab-fold.gif, 12/26 "그냥 접히는 느낌으로 만드는 게 낫겠는데 · 언제나 카드는 위에 · 카드를 누르면 나오는 걸로").
//    탭을 고르면 카드가 사진 · 이름 · 배지 · Lv 만 남게 접히고, 접힌 카드를 누르면 보던 탭 그대로 펴진다. 펴진 카드를 누르면 다시 접힌다. PC(lg)는 접지 않는다
// 📌 2026-12-31 운영자 「접히거나 펼치는 거 애니메이션 겁나 버벅」 — 높이를 장면마다 바꾸던 것(그때마다 화면 전체를 다시 앉히고 칠함 + 새 탭 화면을 만드느라 막히면 그대로 멈춤)을 옮기기 · 투명도만으로 바꿨다.
//    움직이는 동안 자리는 줄곧 「편 카드」 그대로 두고 눈에 보이는 것만 옮긴다 — 다 접힌 뒤 한 번에 접힌 자리로 바꾼다. 화면 만드는 일로 막혀도 움직임은 끊기지 않는다.
//    ⚠ 여기에 height · clip-path · margin 을 장면마다 바꾸는 움직임을 넣지 말 것. 접힘은 React 상태가 아니라 카드 묶음(box)의 data 표시로만 — page.js 를 통째로 다시 그리지 않게
//      data-folded  접힘(접히기 시작할 때부터) — 덮개 단추          data-lv  이름 위 Lv 줄을 세움(움직이는 동안 · 접힌 동안)
//      data-folding 움직이는 중 — SkinFrame · RelicLayers 가 기운 자리를 재지 않게
//    box 카드 묶음 · card 카드 / 겹 셋: move(그림자를 들고 카드 아랫변을 따라감) > clip(아래를 자름) > keep(거꾸로 밀어 카드는 제자리)
//    low 카드에서 LEVEL 아래 전부(접히면 높이 0 — 자리는 그대로 재지게 안 보이기만: 유물이 막대 자리를 잰다) · more 카드 밑 띠들(항해 · 핫타임 · 이벤트 — 카드 뒤로 들어간다)
// 카드가 내용 옆에 서는 화면(PC · 펼친 폴드 두 칸)은 접지 않는다
const besideNow = () => isLgNow() || isSideNow();
const MS = 420, EASE = "cubic-bezier(.65,0,.35,1)";
const SPILL = 60, FOOT = 28; // 카드 밖으로 나오는 테두리 — 옆 · 위 / 아래로 남겨 둘 칸
const Y = (n) => ({ transform: `translateY(${n}px)` });

// 카드 묶음 아래에 놓인 것 전부(격자 안 뒤쪽 형제 — contents 는 풀어서 · 격자 밖 꼬리말)
function belowOf(box) {
  const out = [], add = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === "contents") [...el.children].forEach(add);
    else if (cs.position !== "fixed" && !/^(STYLE|SCRIPT)$/.test(el.tagName)) out.push(el);
  };
  const grid = box.closest(".lv-grid");
  for (let n = box; n && n !== grid; n = n.parentElement) for (let s = n.nextElementSibling; s; s = s.nextElementSibling) add(s);
  document.querySelectorAll("footer").forEach((f) => { if (grid && !grid.contains(f)) add(f); });
  return out;
}

//    viewKey — 보고 있는 탭(바뀌면 접힌다) · on — 접는 판을 쓰나(시즌 3 부터 — page.js foldOn)
export default function useCardFold(viewKey, boxRef, cardRef, on = true) {
  const moveRef = useRef(null), clipRef = useRef(null), keepRef = useRef(null), lowRef = useRef(null), moreRef = useRef(null);
  const folded = useRef(false), run = useRef(null), seen = useRef(viewKey), wait = useRef(null), dressed = useRef(null);

  // 멈춰 있을 때의 모습 — 접힘이면 low · more 를 높이 0 으로, 폄이면 손댄 것을 다 걷는다
  const rest = useCallback((shut) => {
    const box = boxRef.current, card = cardRef.current;
    if (!box) return;
    if (shut && card && !card.style.getPropertyValue("--fold-h")) card.style.setProperty("--fold-h", `${card.offsetHeight}px`); // 배경 그림은 편 카드 높이 그대로(찌부러지지 않게)
    for (const el of [lowRef.current, moreRef.current]) if (el) Object.assign(el.style, shut ? { height: "0", visibility: "hidden", overflow: "clip" } : { height: "", visibility: "", overflow: "" });
    box.toggleAttribute("data-folded", shut);
    box.toggleAttribute("data-lv", shut);
    if (!shut) card?.style.removeProperty("--fold-h");
    dressed.current = box;
  }, [boxRef, cardRef]);

  const clear = useCallback(() => {
    const r = run.current;
    if (!r) return;
    run.current = null;
    clearTimeout(r.timer);
    for (const a of r.anims.values()) a.cancel();
    if (moreRef.current) Object.assign(moreRef.current.style, { position: "", zIndex: "" });
    boxRef.current?.removeAttribute("data-folding");
    document.documentElement.style.overflowAnchor = "";
  }, [boxRef]);

  // 끝 — 놓인 자리를 보이는 자리로 바꾼다(같은 장면 안이라 튀지 않는다)
  const land = useCallback(() => {
    const r = run.current, clip = clipRef.current, card = cardRef.current;
    if (!r) return;
    const shut = folded.current;
    rest(shut);
    clear();
    if (!clip) return;
    if (!shut || !r.m.spill) { clip.removeAttribute("style"); return; }
    // 밖으로 나오는 테두리는 접힌 크기로 다시 그려질 때까지 아래를 막아 둔다(편 테두리가 한 장면 내려와 보이지 않게)
    Object.assign(clip.style, { paddingBottom: "0", marginBottom: "0" });
    const off = (n) => {
      if (run.current) return;
      const h = Number(card.querySelector("[data-skin-h]")?.getAttribute("data-skin-h")) || 0; // 지금 그려진 테두리 높이(SkinFrame)
      if (n < 3 || (h && Math.abs(h - card.offsetHeight) > 2 && n < 300)) requestAnimationFrame(() => off(n + 1));
      else clip.removeAttribute("style");
    };
    off(0);
  }, [cardRef, rest, clear]);

  // 접힌 정도 q(0 폄 · 1 접힘)에서의 모습
  const parts = useCallback((m) => {
    const box = boxRef.current, all = m.low + m.more, up = (q) => m.grow * (1 - q); // up — 이름이 두 줄이면 Lv 줄이 카드를 그만큼 늘린다: 편 쪽에서는 도로 당겨 둔다
    const p = [
      [moveRef.current, (q) => Y(-m.low * q - up(q))],
      [keepRef.current, (q) => Y((m.low + m.foot) * q + up(q))],
      [box.querySelector('[data-fold-shade="big"]'), (q) => ({ opacity: 1 - q })], // 편 카드 그림자 → 접힌 카드 그림자
      [m.small, (q) => ({ opacity: q })],
      [lowRef.current, (q) => ({ transform: `translateY(${-up(q)}px) perspective(900px) rotateX(${-78 * q}deg)`, opacity: Math.max(0, 1 - 2.1 * q) })],
      [m.more ? moreRef.current : null, (q) => ({ ...Y(-all * q - up(q)), opacity: Math.max(0, 1 - 1.6 * q) })],
      [box.querySelector("[data-pet-home]")?.parentElement, (q) => Y(-m.low * q - up(q))],
      [box.querySelector("[data-fold-lv]"), (q) => ({ opacity: Math.max(0, 2 * q - 1) })], // 이름이 비켜선 뒤에
      [box.querySelector("[data-fold-mid]"), (q) => Y((-m.low / 2) * q)],
      ...m.names.map(([el, dy]) => [el, (q) => Y(dy * (1 - q))]),
      ...belowOf(box).map((el) => [el, (q) => Y(-all * q - up(q) - m.top * (1 - q))]),
    ];
    if (m.foot) p.push([clipRef.current, (q) => Y(-m.foot * q)]);
    if (m.top) p.push([box, (q) => Y(-m.top * (1 - q))]);
    return p.filter(([el]) => el);
  }, [boxRef]);

  // 아직 안 붙은 것에 움직임을 붙인다 — 움직이는 도중 새 탭 화면이 생기면 그것도 같은 시각에 맞춰 같이 옮긴다
  const attach = useCallback(() => {
    const r = run.current;
    if (!r) return;
    const lead = r.anims.values().next().value;
    for (const [el, at] of parts(r.m)) {
      if (r.anims.has(el) || !el.getClientRects().length) continue; // 숨은 판에 붙이면 매 장면 계산이 돈다 — 보이게 되면 그때 붙는다(아래 useLayoutEffect)
      const a = el.animate([0, 0.25, 0.5, 0.75, 1].map((t) => at(r.from + (r.to - r.from) * t)), { duration: r.ms, easing: EASE, fill: "both" });
      if (lead?.startTime != null) a.startTime = lead.startTime;
      else if (lead) a.currentTime = lead.currentTime;
      r.anims.set(el, a);
    }
  }, [parts]);

  const go = useCallback((to, from, m) => {
    const clip = clipRef.current;
    const ms = Math.max(160, MS * Math.abs(to - from));
    run.current = { to, from, m, ms, anims: new Map() };
    boxRef.current.setAttribute("data-folding", "");
    boxRef.current.setAttribute("data-lv", "");
    document.documentElement.style.overflowAnchor = "none"; // 자리가 바뀔 때 브라우저가 스크롤을 옮기지 않게
    if (moreRef.current) Object.assign(moreRef.current.style, { position: "relative", zIndex: "-1" });
    if (clip) Object.assign(clip.style, m.spill ? { overflow: "clip", padding: `${SPILL}px ${SPILL}px ${FOOT}px`, margin: `${-SPILL}px ${-SPILL}px ${-FOOT}px` } : { overflow: "clip", borderRadius: "24px" });
    attach();
    const r = run.current, done = () => { if (run.current === r) land(); };
    r.anims.values().next().value.onfinish = done;
    r.timer = setTimeout(done, ms + 400); // 화면이 가려져 끝 알림이 안 올 때
  }, [boxRef, attach, land]);

  // 편 자리에서 재기 — low · more 높이와 이름이 비켜설 거리
  const measure = useCallback((top) => {
    const box = boxRef.current, card = cardRef.current, names = [...box.querySelectorAll("[data-fold-names] > :not([data-fold-lv]), [data-relic-avatar]")];
    const spill = getComputedStyle(card).overflowX === "visible", y = () => [lowRef.current, ...names].map((el) => el.getBoundingClientRect().top);
    const low = lowRef.current.getBoundingClientRect().height, more = moreRef.current?.getBoundingClientRect().height || 0; // 반 픽셀까지 — 끝에서 튀지 않게
    box.removeAttribute("data-lv");
    card.style.setProperty("--fold-h", `${card.offsetHeight}px`);
    const a = y();
    box.setAttribute("data-lv", "");
    const b = y();
    const small = box.querySelector('[data-fold-shade="small"]');
    if (small) small.style.height = `${card.getBoundingClientRect().height - low}px`;
    return { low, more, small, spill, foot: spill ? FOOT : 0, top, grow: b[0] - a[0], names: names.map((el, i) => [el, a[i + 1] - b[i + 1]]) };
  }, [boxRef, cardRef]);

  const set = useCallback((next) => {
    const box = boxRef.current, card = cardRef.current, r = run.current;
    if (folded.current === next) return;
    folded.current = next;
    if (!box || !card || !lowRef.current) return;
    const y0 = next ? window.scrollY : 0, head = box.parentElement?.previousElementSibling?.getBoundingClientRect().bottom || 0, seenCard = card.getBoundingClientRect().bottom > head;
    const top = () => { if (y0 > 0) window.scrollTo({ top: 0, behavior: "instant" }); };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !seenCard) { // 움직임 줄이기 · 카드가 화면 밖 — 바로
      clear();
      clipRef.current?.removeAttribute("style");
      rest(next);
      top();
      return;
    }
    box.toggleAttribute("data-folded", next);
    if (r && !r.m.top) { // 움직이던 중에 되돌림 — 그 자리에서 이어 간다
      const q = r.from + (r.to - r.from) * (r.anims.values().next().value.effect.getComputedTiming().progress ?? 1);
      clear();
      go(next ? 1 : 0, q, r.m);
      return;
    }
    clear();
    if (!next) { rest(false); box.setAttribute("data-lv", ""); }
    const m = measure(Math.min(y0, card.offsetHeight));
    top();
    go(next ? 1 : 0, next ? 0 : 1, m);
  }, [boxRef, cardRef, clear, rest, measure, go]);

  // 접기 — then 은 움직임이 화면에 나온 뒤에 부른다(새 탭 화면을 만드는 무거운 일이 첫 장면을 막지 않게). 이미 접혀 있으면 바로
  const fold = useCallback((then) => {
    if (!on || besideNow()) { then?.(); return; }
    if (folded.current) {
      if (wait.current) wait.current = then || wait.current; // 첫 장면을 기다리는 동안 다른 탭을 누르면 나중 것으로
      else { then?.(); if (window.scrollY > 0) window.scrollTo({ top: 0 }); }
      return;
    }
    set(true);
    if (!then) return;
    if (!run.current) { then(); return; }
    wait.current = then;
    const next = () => { const f = wait.current; wait.current = null; f?.(); };
    let late = 0;
    const once = () => { if (late < 0) return; clearTimeout(late); late = -1; next(); };
    late = setTimeout(once, 140);
    requestAnimationFrame(() => requestAnimationFrame(once));
  }, [on, set]);
  const unfold = useCallback(() => set(false), [set]);
  // 카드를 누름 — 접힌 카드는 펴고, 편 카드는 접는다. 단추 · 링크와 [data-nofold](단추 줄)를 누른 것은 뺀다
  const tap = useCallback((e) => {
    if (!on || besideNow() || !cardRef.current?.contains(e.target)) return 0; // 카드 안에서 띄운 창(portal)을 누른 것도 뺀다
    if (folded.current) { if (!e.target.closest("[data-fold-open]")) return 0; unfold(); return 1; }
    if (e.target.closest("button, a, input, textarea, select, [data-nofold]")) return 0;
    fold();
    return -1;
  }, [on, cardRef, fold, unfold]);
  const moving = useCallback(() => !!run.current, []);

  // 탭이 바뀌면(누름 · 「지난 시즌 ›」 등) 접는다
  useEffect(() => {
    if (seen.current === viewKey) return;
    seen.current = viewKey;
    if (!folded.current) fold();
  }, [viewKey, fold]);
  // 화면이 다시 그려질 때마다 — 움직이는 중이면 새로 생긴 것에도 붙이고, 카드가 새로 생겼으면 접힌 모습을 다시 입힌다
  useLayoutEffect(() => {
    if (run.current) { if (run.current.anims.has(moveRef.current)) { attach(); return; } clear(); }
    if (boxRef.current && dressed.current !== boxRef.current) rest(folded.current);
    else if (folded.current && lowRef.current && !lowRef.current.style.height) rest(true);
  });
  // 폭이 PC 로 넓어지면 편다
  useEffect(() => {
    const wide = () => { if (!besideNow() || (!folded.current && !run.current)) return; folded.current = false; clear(); clipRef.current?.removeAttribute("style"); rest(false); };
    window.addEventListener("resize", wide);
    return () => window.removeEventListener("resize", wide);
  }, [clear, rest]);
  useEffect(() => clear, [clear]);

  return { moveRef, clipRef, keepRef, lowRef, moreRef, fold, tap, moving };
}
