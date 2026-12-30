// 📌 펫 돌아다니기(2026-12-28 운영자 "한 자리에만 있으면 좀 그렇잖아 · 피드를 돌아댕기면") — 집(카드 오른쪽 아래)에서 뛰어나와 피드 · 랭킹 · 퀘스트의 줄을 밟고 다니다 돌아간다.
//    화면 틀과 무관한 순수 DOM 코드(React 없음) — app/components/PetRoam.js 가 붙이고 뗀다.
//    · 밟는 줄 = data-pet-floor(값: feed · rank · quest). 보통 그 칸의 아랫선, data-pet-edge="top" 이면 윗선. 안쪽 스크롤 칸은 data-pet-clip(보이는 만큼만)
//    · 글자 · 그림 · 단추가 있는 자리에는 서지 않는다 — 설 때마다 화면의 글자 자리를 재서 빈 틈만 고른다(뛰는 동안은 스쳐 지나간다)
//    · 그 자리에 새 줄이 들어오거나 안쪽 목록을 넘기면 바로 다른 데로 뛴다
//    · 창이 열리거나(rest) 화면을 떠나면 집으로 돌아와 쉰다. 움직임은 transform 만(WAAPI)이라 화면을 다시 재지 않는다
const PAD = 6; // 글자와 펫 사이 틈
const HOP_MAX = 340; // 한 번에 뛰는 거리 — 이보다 멀면 사이의 줄을 징검다리로
const SPEED = 40; // 걷기(px/초)
const rnd = (a, b) => a + Math.random() * (b - a);
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

// 줄 하나에서 펫이 설 수 있는 빈 틈 — obs: 글자 · 그림 자리(화면 좌표), y: 밟는 높이, w · h: 펫 크기. 돌려줌 [[왼쪽, 오른쪽] …]
export function gapsOf(left, right, y, w, h, obs) {
  const hit = obs
    .filter((o) => o.right > left && o.left < right && o.bottom > y - h && o.top < y - 1)
    .map((o) => [o.left - PAD, o.right + PAD])
    .sort((a, b) => a[0] - b[0]);
  const out = [];
  let x = left;
  for (const [a, b] of hit) {
    if (a - x >= w) out.push([x, a]);
    if (b > x) x = b;
  }
  if (right - x >= w) out.push([x, right]);
  return out;
}

// root: 글자를 재는 칸(대시보드 격자) · layer: 펫이 다니는 겹(격자와 같은 자리) · out: 다니는 펫 · home: 집에 있는 펫 · rest(): 쉬어야 하면 true
export function startPetRoam({ root, layer, out, home, rest, first = 2600 }) {
  const body = out.querySelector("[data-pet-body]"), flip = out.querySelector("[data-pet-flip]");
  const W = out.offsetWidth, H = out.offsetHeight;
  let dead = false, kicked = false, at = null, anim = null; // at: 서 있는 자리 { x(가운데), y(발) } — layer 기준
  const base = () => layer.getBoundingClientRect();
  const stop = () => dead || rest() || document.hidden;

  const sleep = async (ms) => {
    for (const end = performance.now() + ms; performance.now() < end;) {
      if (stop() || kicked) return;
      await new Promise((r) => setTimeout(r, Math.min(200, Math.max(16, end - performance.now()))));
    }
  };
  const tf = (x, y, s = 1) => `translate(${Math.round((x - W / 2) * 2) / 2}px, ${Math.round((y - H) * 2) / 2}px) scale(${s})`;
  const put = (x, y) => { at = { x, y }; out.style.transform = tf(x, y); };
  const face = (dx) => { if (Math.abs(dx) > 1) flip.style.transform = dx < 0 ? "scaleX(-1)" : ""; };
  const play = async (frames, opt, x, y) => {
    anim = out.animate(frames, { fill: "none", ...opt });
    put(x, y); // 끝난 뒤 자리(움직이는 동안은 위 애니메이션이 이긴다)
    try { await anim.finished; } catch {}
    anim = null;
  };
  const squash = (ms, from, to) => body.animate([{ transform: from }, { transform: to }, { transform: "none" }], { duration: ms, easing: "ease-out" });

  // 뛰기 — 포물선. s0 · s1: 처음 · 끝 크기(집의 펫이 더 크다)
  const jump = async (x, y, s0 = 1, s1 = 1) => {
    const a = at, dx = x - a.x, dy = y - a.y, dist = Math.hypot(dx, dy);
    const ms = Math.min(860, 400 + dist * 1.1), up = Math.max(26, Math.abs(dx) * 0.16) + Math.max(0, -dy) * 0.12;
    face(dx);
    squash(140, "none", "scale(1.12, .84)");
    await sleep(110);
    if (stop()) return;
    const frames = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16; frames.push({ transform: tf(a.x + dx * t, a.y + dy * t - 4 * up * t * (1 - t), s0 + (s1 - s0) * t) }); }
    await play(frames, { duration: ms, easing: "linear" }, x, y);
    squash(200, "scale(1.14, .82)", "scale(.96, 1.05)");
    await sleep(160);
  };
  const walk = async (x) => {
    const a = at, dist = Math.abs(x - a.x);
    if (dist < 6) return;
    face(x - a.x);
    out.dataset.petWalk = "1";
    await play([{ transform: tf(a.x, a.y) }, { transform: tf(x, a.y) }], { duration: (dist / SPEED) * 1000, easing: "linear" }, x, a.y);
    delete out.dataset.petWalk;
  };
  // 보이지 않는 데서 올 때 · 갈 때 — 위에서 톡 떨어지고, 위로 폴짝 사라진다
  const drop = async (x, y) => { put(x, y); out.style.visibility = "visible"; await play([{ transform: tf(x, y - 70), opacity: 0 }, { transform: tf(x, y), opacity: 1 }], { duration: 320, easing: "cubic-bezier(.5,0,.9,.6)" }, x, y); squash(200, "scale(1.14, .82)", "scale(.96, 1.05)"); };
  const lift = async () => { if (at) await play([{ transform: tf(at.x, at.y), opacity: 1 }, { transform: tf(at.x, at.y - 60), opacity: 0 }], { duration: 260, easing: "ease-out" }, at.x, at.y); };

  // 화면에 보이는 높이(머리줄 · 폰 섹션 줄 아래부터)
  const view = () => {
    const nav = root.querySelector("nav");
    const nb = nav && nav.offsetParent !== null ? nav.getBoundingClientRect().bottom : 0;
    return [Math.max(64, nb < window.innerHeight * 0.5 ? nb : 64), window.innerHeight - (window.innerWidth < 1024 ? 92 : 6)]; // 폰은 아래 떠 있는 메뉴 위까지
  };
  // 지금 설 수 있는 자리 모두 — { el, kind, y, gaps }(화면 좌표)
  const scan = () => {
    const [vt, vb] = view(), obs = [];
    const seen = (q) => { if (q.width > 0 && q.height > 0 && q.bottom > vt - H && q.top < vb) obs.push(q); };
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let n = tw.nextNode(); n; n = tw.nextNode()) if (n.data.trim()) { range.selectNodeContents(n); for (const q of range.getClientRects()) seen(q); }
    for (const e of root.querySelectorAll("svg, img, button, input")) if (!out.contains(e) && !home.contains(e)) seen(e.getBoundingClientRect());
    const spots = [];
    for (const el of root.querySelectorAll("[data-pet-floor]")) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const y = el.dataset.petEdge === "top" ? r.top : r.bottom;
      const c = el.closest("[data-pet-clip]")?.getBoundingClientRect();
      if (y - H < vt || y > vb || (c && (y > c.bottom + 1 || y < c.top))) continue;
      const gaps = gapsOf(r.left, r.right, y, W + 4, H, obs);
      if (gaps.length) spots.push({ el, kind: el.dataset.petFloor, y, gaps });
    }
    return spots;
  };
  // 자리에서 설 곳 하나 — 가까운 틈 안의 한 점(layer 기준)
  const pointOf = (s, near) => {
    const b = base(), g = near == null ? pickOne(s.gaps) : s.gaps.reduce((m, q) => (Math.abs((q[0] + q[1]) / 2 - near) < Math.abs((m[0] + m[1]) / 2 - near) ? q : m));
    return { x: rnd(g[0] + W / 2, g[1] - W / 2) - b.left, y: s.y - b.top, g: [g[0] + W / 2 - b.left, g[1] - W / 2 - b.left], el: s.el };
  };
  const visible = () => { if (!at) return false; const [vt, vb] = view(), y = at.y + base().top; return y - H * 0.5 > vt && y < vb + 10; };
  const homeAt = () => { const r = home.getBoundingClientRect(), b = base(), [vt, vb] = view(); return { x: r.left + r.width / 2 - b.left, y: r.bottom - b.top, s: r.width / W, ok: r.width > 0 && r.bottom > vt + 20 && r.top + r.height * 0.5 < vb }; };

  // 목표까지 — 멀면 사이의 줄을 밟고 간다
  const travel = async (goal, spots) => {
    for (let n = 0; n < 4 && !stop(); n++) {
      const left = Math.hypot(goal.x - at.x, goal.y - at.y);
      if (left <= HOP_MAX) break;
      const mids = spots.map((s) => pointOf(s, goal.x + base().left)).filter((p) => { const d = Math.hypot(p.x - at.x, p.y - at.y); return d > 60 && d <= HOP_MAX && Math.hypot(goal.x - p.x, goal.y - p.y) < left - 60; });
      if (!mids.length) break;
      const p = pickOne(mids);
      await jump(p.x, p.y);
      await sleep(rnd(250, 700));
    }
    if (!stop()) await jump(goal.x, goal.y, 1, goal.s || 1);
  };

  const showHome = () => { anim?.cancel(); anim = null; out.style.visibility = "hidden"; home.style.visibility = ""; at = null; delete out.dataset.petWalk; };

  const trip = async () => {
    let spots = scan();
    if (!spots.length) return;
    const h = homeAt(), feed = () => spots.filter((s) => s.kind === "feed");
    let goal = pointOf(pickOne(feed().length ? feed() : spots));
    if (h.ok) {
      put(h.x, h.y);
      out.style.visibility = "visible";
      home.style.visibility = "hidden";
      // 집에서는 크게 있다가 첫 걸음에 작아진다
      const near = spots.map((s) => pointOf(s)).filter((p) => Math.hypot(p.x - h.x, p.y - h.y) <= HOP_MAX && Math.hypot(goal.x - p.x, goal.y - p.y) < Math.hypot(goal.x - h.x, goal.y - h.y));
      const p = near.length ? pickOne(near) : goal;
      await jump(p.x, p.y, h.s, 1);
      if (p !== goal && !stop()) await travel(goal, spots);
    } else {
      home.style.visibility = "hidden";
      await drop(goal.x, goal.y);
    }
    for (const end = performance.now() + rnd(40000, 65000); performance.now() < end && !stop();) {
      kicked = false;
      // 서 있는 줄에서 조금 걷고 쉰다 — 매번 그 자리가 아직 비어 있는지 다시 잰다
      for (let i = 0, n = Math.round(rnd(1, 3)); i < n && !stop() && !kicked; i++) {
        await walk(rnd(goal.g[0], goal.g[1]));
        await sleep(rnd(1400, 3200));
        spots = scan();
        const s = spots.find((q) => q.el === goal.el), cx = at ? at.x + base().left : 0;
        if (!s || Math.abs(s.y - base().top - at.y) > 3 || !s.gaps.some((g) => cx - W / 2 >= g[0] - 1 && cx + W / 2 <= g[1] + 1)) break;
      }
      if (stop()) break;
      spots = scan();
      if (!spots.length) break;
      const other = spots.filter((s) => s.el !== goal.el), fd = other.filter((s) => s.kind === "feed");
      if (!other.length) continue;
      const next = pointOf(pickOne(fd.length && Math.random() < 0.7 ? fd : other));
      if (visible()) await travel(next, spots);
      else { await lift(); if (!stop()) await drop(next.x, next.y); }
      goal = next;
    }
    if (stop()) return showHome();
    const back = homeAt();
    if (back.ok && visible()) { spots = scan(); await travel(back, spots); } else await lift();
    showHome();
  };

  // 안쪽 목록을 넘기면 서 있던 줄이 움직인다 → 쉬던 것을 멈추고 다시 고른다
  const onScroll = (e) => { if (e.target !== document && at) kicked = true; };
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  // 누르면 폴짝
  const poke = (e) => { (e.currentTarget.querySelector("[data-pet-body]") || e.currentTarget).animate([{ transform: "none" }, { transform: "scale(1.1,.88)", offset: 0.15 }, { transform: "translateY(-34%) scale(.96,1.05)", offset: 0.45 }, { transform: "scale(1.1,.88)", offset: 0.75 }, { transform: "none" }], { duration: 460, easing: "ease-out" }); };
  out.addEventListener("click", poke);
  home.addEventListener("click", poke);

  (async () => {
    await new Promise((r) => setTimeout(r, first));
    while (!dead) {
      kicked = false;
      if (!stop()) { try { await trip(); } catch { showHome(); } }
      if (!dead) await new Promise((r) => setTimeout(r, rnd(9000, 16000)));
    }
  })();

  return () => {
    dead = true;
    document.removeEventListener("scroll", onScroll, { capture: true });
    out.removeEventListener("click", poke);
    home.removeEventListener("click", poke);
    showHome();
  };
}
