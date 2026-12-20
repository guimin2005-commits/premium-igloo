// 📌 2026-12-05 낮은 화면 창 맞춤 — 운영자 "다 수정해"(펼친 폴더블 키 540 안팎) + 창 안 스크롤 금지 규칙.
//    PC 판 창은 키 800 기준으로 짜여 있어, 펼친 폴더블(lib/foldMedia FOLD_MQ)처럼 낮으면 왼쪽 칸 · 목록이 창 안에서 굴렀다(인벤토리 74px · 시즌 패스 143px 넘침 @ 890×540).
//    창([aria-modal="true"])이 열릴 때 넘친 만큼만 그 창을 통째로 줄여 그린다(zoom) — 보이는 창 크기는 그대로, 안쪽 자리만 는다.
//    · 열릴 때 한 번(+ 내용이 늦게 차는 창을 위해 0.45초 · 1.2초 뒤 한 번씩 더 — 더 줄이기만) · 화면 크기가 바뀔 때만 잰다. 탭을 바꿔도 다시 재지 않는다(탭 줄이 안 움직이게).
//    · 0.66배보다 더 줄여야 하는 칸은 일부러 긴 목록으로 보고 그 칸만 빼고 맞춘다. FOLD 밖 화면 · 관리자 · 글쓰기 · data-no-fit 창은 뺀다.
//    ⚠ 줄인 창 안에서 getBoundingClientRect 차이로 px 자리를 정하는 곳은 fitScale(창) 로 나눠야 한다(말풍선 · 안내 구멍 등).
//    📌 2026-12-05 큰 창은 전체 화면(운영자 "그냥 팝업으로 띄우지를 말고 그냥 전체 화면을 써") — 화면 폭 80% 를 넘는 창은
//       바탕 여백 · 둥근 모서리 없이 화면을 꽉 채운다(data-fit-full). 배율은 같은 식(넘친 만큼만), 창이 안쪽 키를 알려 주면(data-fit-h — 인벤토리 등 탭 창) 그 키부터.
//       작은 창(확인 · 로그인 · 지갑 · 미리보기 · 겹쳐 뜨는 배지 창 등)은 예전처럼 가운데 창. data-fit-pop 은 크더라도 창으로 둔다
import { FOLD_MQ, WIDEFOLD_MQ } from "./foldMedia";

const SEL = '[aria-modal="true"]';
const MIN_Z = 0.66; // 이벤트 창(괴담회 지원서) 0.68 까지는 맞춘다 — 그보다 작으면 글자가 너무 작다
const BIG_W = 0.8; // 816 에서 653 · 890 에서 712 — 600 폭 안내 창(핫타임 등)은 창 그대로(꽉 채우면 아래가 텅 빈다)

// 창 안에서 구르는 칸마다 넘친 양
const scrollDeficits = (d) => {
  const out = [];
  const check = (e) => {
    if (!e.clientHeight) return;
    const x = e.scrollHeight - e.clientHeight;
    if (x > 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) out.push(x);
  };
  check(d);
  for (const e of d.querySelectorAll("*")) check(e);
  return out;
};

const FULL_PROPS = ["position", "left", "top", "margin", "width", "maxWidth", "maxHeight", "borderRadius", "boxShadow"];
const reset = (d) => {
  d.style.zoom = ""; d.style.height = ""; d.style.maxHeight = "";
  if (d.dataset.fitFull) for (const k of FULL_PROPS) d.style[k] = "";
  delete d.dataset.fitZ; delete d.dataset.fitFull;
};

// 화면을 꽉 채운다 — zoom 안쪽 길이는 배율만큼 커져 보이므로 화면 크기 ÷ 배율
const full = (d, z) => {
  Object.assign(d.style, {
    position: "fixed", left: "0px", top: "0px", margin: "0", maxWidth: "none", maxHeight: "none", borderRadius: "0", boxShadow: "none",
    width: `${Math.ceil(window.innerWidth / z)}px`, height: `${Math.ceil(window.innerHeight / z)}px`, zoom: z < 1 ? String(z) : "",
  });
};

const isBig = (d) => {
  if (d.hasAttribute("data-fit-pop")) return false;
  if (d.hasAttribute("data-fit-big")) return true; // 12/20 운영자 "업적 부분은 왜 화면이 꽉 채워서 안 나오지" — 폭과 상관없이 전체 화면
  const r = d.getBoundingClientRect();
  return r.width >= window.innerWidth * BIG_W; // 폭으로만 — 좁고 긴 창(배지 창 등)은 키가 커도 창 그대로
};

const fitOne = (d, fresh) => {
  if (fresh) reset(d);
  if (d.hasAttribute("data-no-fit") || !d.isConnected) return;
  if (fresh && isBig(d)) {
    const need = parseFloat(d.dataset.fitH) || 0;
    const z0 = need > window.innerHeight ? Math.floor((window.innerHeight / need) * 100) / 100 : 1;
    d.dataset.fitFull = "1";
    d.dataset.fitZ = String(z0);
    full(d, z0);
  }
  const isFull = !!d.dataset.fitFull;
  const apply = (z, shown) => {
    if (z == null) { reset(d); return; }
    d.dataset.fitZ = String(z);
    if (isFull) { full(d, z); return; }
    d.style.zoom = String(z);
    d.style.height = `${Math.ceil(shown / z)}px`;
    d.style.maxHeight = "none";
  };
  // 📌 2026-12-05 줄인 뒤 다시 잰다(몇 번까지) — 창 폭을 따라 커지는 그림(이벤트 창 괴담회 배너 등)은 줄여도 보이는 키가 그대로라
  //    한 번 잰 배율로는 모자라 30px 이 남았다. 레이아웃은 바로 다시 계산되니 같은 순간에 끝난다
  //    ⚠ 줄였는데 넘침이 거의 그대로면(30% 도 안 줄면) 되돌리고 멈춘다 — 폭 따라 커지는 칸 격자(쪽 넘기기 전 인벤토리 목록 등)는 줄일수록 같이 커져
  //      0.71 까지 끝없이 줄었다(12/5). 그런 넘침은 창 쪽(쪽 넘기기 · 빈 칸 채우기)이 곧 맞춘다
  let prev = null;
  for (let i = 0; i < 4; i++) {
    const z0 = parseFloat(d.dataset.fitZ) || 1;
    // 지금 안쪽 높이(열림 움직임 transform 은 빼고 잰다) · 화면에 보이는 높이 — 이건 그대로 둔다
    const inner = isFull ? window.innerHeight / z0 : d.dataset.fitZ ? parseFloat(d.style.height) : d.offsetHeight;
    if (!inner) return;
    const shown = isFull ? window.innerHeight : inner * z0;
    // 칸마다 필요한 배율 — 0.66 아래가 필요한 칸은 일부러 긴 목록(업적 45개 등 PC 에서도 구른다)이라 빼고, 나머지가 다 들어가는 배율
    const need = (def) => Math.floor((shown / (inner + def + 6)) * 100) / 100;
    const defs = scrollDeficits(d).filter((def) => need(def) >= MIN_Z);
    const worst = defs.length ? Math.max(...defs) : 0;
    if (prev && worst > prev.worst * 0.7) { apply(prev.z, prev.shown); return; }
    if (!defs.length) return;
    const z = Math.min(1, ...defs.map(need));
    if (z >= z0) return;
    prev = { z: d.dataset.fitZ ? z0 : null, shown, worst };
    apply(z, shown);
  }
};

// 창 안 좌표 → 창이 줄어 있으면 그 배율(1 = 그대로). getBoundingClientRect 차이를 이 값으로 나누면 창 안 px 이 된다
export const fitScale = (el) => {
  const d = el?.closest?.("[data-fit-z]");
  return d ? parseFloat(d.dataset.fitZ) || 1 : 1;
};

export function startWindowFit() {
  if (typeof window === "undefined") return () => {};
  // 펼친 폴더블 가로만 — PC · 태블릿 세로 · 폰 창은 예전 그대로(요청 밖 화면은 안 건드린다). 2026-12-06 넓은 폴드(실제 폴드 8 — 안드로이드 · 폭 1024~1279 · 키 899 이하)도
  const fm = window.matchMedia(FOLD_MQ), wm = window.matchMedia(WIDEFOLD_MQ);
  const SM = { get matches() { return fm.matches || (wm.matches && document.documentElement.dataset.os === "android"); } };
  const off = () => /^\/(admin|write)(\/|$)/.test(window.location.pathname);
  const seen = new WeakSet();
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

  const scan = () => {
    if (!SM.matches || off()) return;
    for (const d of document.querySelectorAll(SEL)) {
      if (seen.has(d) || !d.offsetHeight) continue; // 숨겨 둔 창(늘 붙어 있는 창)은 보일 때 잰다
      seen.add(d);
      fitOne(d, true);
      later(() => { if (SM.matches) fitOne(d, false); }, 450);
      later(() => { if (SM.matches) fitOne(d, false); }, 1200);
    }
  };
  const refitAll = () => {
    for (const d of document.querySelectorAll(SEL)) {
      if (!SM.matches || off()) { reset(d); continue; }
      fitOne(d, true);
    }
  };

  const mo = new MutationObserver(scan);
  mo.observe(document.body, { childList: true, subtree: true });
  let raf = 0;
  const onResize = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(refitAll); };
  window.addEventListener("resize", onResize);
  scan();
  return () => {
    mo.disconnect();
    window.removeEventListener("resize", onResize);
    cancelAnimationFrame(raf);
    for (const t of timers) clearTimeout(t);
  };
}
