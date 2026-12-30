"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { ICON_PATHS } from "../components/Icons";
import { useInvFit, INV_WINDOW_CSS } from "../components/InventoryWindow";
import { isArtKey, itemArtBody, artGridOf } from "@/lib/itemArt";
import { playTone } from "@/lib/sfx";
import { ACHIEVEMENTS_ON, ACH_DIFF_LABEL } from "@/lib/achievements";
import { usePresence, useFocusTrap, OUT_ANIM, OUT_DOWN } from "../components/usePresence";
import { HubHold } from "../components/HubNav";

// 📌 업적 — 레벨 대시보드 프로필 카드의 「업적」 칸으로 여는 창 + 달성 알림 + 데이터 훅.
//    서버는 app/api/xp/achievements (GET 목록 · POST claim / seen). 화면은 그 응답 모양만 믿는다.
//    · 테스트 사이트(localhost)는 서버가 아무것도 적지 않는다 — claimLocked 이면 받기를 막고(누르면 토스트),
//      "새로 달성" 은 서버 newly 대신 이 브라우저의 localStorage("ach-seen")와 비교한다.
//    · 메달 차례는 서버 목록(코드 표) 그대로. 받기를 눌러도 줄이 제자리에서 "받음" 으로만 바뀐다
//    📌 ACHIEVEMENTS_ON(lib/achievements) 이 false 면 — 훅은 아무것도 부르지 않고(조회 · 본 표시 · 받기 없음), 창 · 알림은 그리지 않는다(운영자 "업적은 추후에")

const API = "/api/xp/achievements";
const SEEN_KEY = "ach-seen"; // { [userId]: string[] } — 테스트 사이트 전용

const fmt = (n) => (Number(n) || 0).toLocaleString();
// "art:xp-potion" · "xp-potion" 둘 다 받는다 — 목록에 없는 그림이면 ""
const artOf = (icon) => {
  const s = String(icon || "");
  const k = s.startsWith("art:") ? s.slice(4) : s;
  return isArtKey(k) ? k : "";
};
// 달성일 — KST 날짜 "2026.10.03"
const dateOf = (iso) => {
  const t = Date.parse(iso || "");
  if (!Number.isFinite(t)) return "";
  return new Date(t + 9 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, ".");
};
const pctOf = (it) => {
  const g = Number(it?.goal);
  if (!(g > 0) || it?.progress == null) return 0;
  return Math.max(0, Math.min(1, (Number(it.progress) || 0) / g));
};
const rewardOf = (it) => ({ xp: Math.max(0, Number(it?.reward?.xp) || 0), point: Math.max(0, Number(it?.reward?.point) || 0) });
const isClaimable = (it) => !!it?.claimable && !it?.claimed;
// 모두 받기를 멈추는 거절 — 업적마다가 아니라 계정 · 사이트 단위(app/api/xp/achievements 의 code)
const STOP_ALL = new Set(["LOCAL", "UNAUTHORIZED", "MAINTENANCE", "LEVEL_CLOSED", "XP_STOPPED"]);
const gotText = (xp, point) => [xp > 0 && `+${fmt(xp)} XP`, point > 0 && `+${fmt(point)} 빙옥`].filter(Boolean).join(", ");

// ── 효과음 — 같은 playTone 어휘. 달성은 맑게 올라가는 셋, 받기는 짧은 동전 둘 ──
export const sfxAchieve = () => {
  [659.25, 987.77, 1318.51].forEach((f, i) => setTimeout(() => playTone(f, i === 2 ? 0.28 : 0.12, "triangle", 0.045), i * 95));
};
const sfxAchClaim = () => {
  playTone(987.77, 0.08, "sine", 0.04);
  setTimeout(() => playTone(1479.98, 0.16, "sine", 0.04), 80);
};

// ── 테스트 사이트용 "본 업적" 기록(이 브라우저만) — 저장소를 못 쓰면 null(그때는 알림을 띄우지 않는다) ──
const readSeen = (uid) => {
  try {
    const raw = window.localStorage.getItem(SEEN_KEY);
    let m = {};
    try { m = JSON.parse(raw || "{}") || {}; } catch { m = {}; }
    return new Set(Array.isArray(m?.[uid]) ? m[uid] : []);
  } catch {
    return null;
  }
};
const writeSeen = (uid, keys) => {
  try {
    let m = {};
    try { m = JSON.parse(window.localStorage.getItem(SEEN_KEY) || "{}") || {}; } catch { m = {}; }
    if (typeof m !== "object" || Array.isArray(m)) m = {};
    const cur = new Set(Array.isArray(m[uid]) ? m[uid] : []);
    keys.forEach((k) => cur.add(k));
    m[uid] = [...cur];
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(m));
  } catch {}
};

const post = (body) =>
  fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .then((r) => r.json().catch(() => null));

// 받는 중인 줄은 서버 조회가 먼저 돌아와도 받은 것으로 둔다(단추가 다시 살아나 두 번 눌리지 않게)
const patchItems = (d, keys, patch) => (d ? { ...d, items: d.items.map((i) => (keys.has(i.key) ? { ...i, ...patch } : i)) } : d);

// 📌 데이터 훅 — 불러오기(90초마다 · 창을 열 때) · 받기 · 모두 받기 · 달성 알림.
//    enabled 가 거짓이면(비로그인 · 비공개) 아무것도 부르지 않는다. hold 동안(승급 화면)에는 알림을 미룬다.
//    onBalance(balance) — 받은 뒤 서버가 돌려준 잔액. 페이지가 내 정보를 다시 읽는다(loadMe)
export function useAchievements({ userId, enabled: enabledIn, hold = false, pushToast, onBalance }) {
  const enabled = ACHIEVEMENTS_ON && !!enabledIn;
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("idle"); // idle(불러오는 중) · ok · fail
  const [busy, setBusy] = useState(""); // 받는 중인 key, 모두 받기는 "all"
  const [pending, setPending] = useState([]); // 알림을 띄울 새 업적 key
  const [notice, setNotice] = useState(null); // { id, key, title, icon, more, keys, local }
  const busyRef = useRef("");
  const claimingRef = useRef(new Set());
  const shownRef = useRef(new Set());
  const uidRef = useRef(userId);
  const toastRef = useRef(pushToast);
  const balRef = useRef(onBalance);
  useEffect(() => { toastRef.current = pushToast; balRef.current = onBalance; });

  // 다른 계정으로 바뀌면 화면 상태를 비운다(렌더 중 맞춤 — 이전 값과 비교)
  const [uidSeen, setUidSeen] = useState(userId);
  if (uidSeen !== userId) {
    setUidSeen(userId);
    setData(null);
    setStatus("idle");
    setPending([]);
    setNotice(null);
  }

  // 달성 알림 — 한 번에 하나(가장 최근 · 희귀한 것) + "외 N개". 승급 화면(hold) 동안은 쌓아 두었다가 닫히면 띄운다.
  //    고르는 것은 렌더 중 맞춤, 소리 · 본 것 적기는 아래 효과(알림이 바뀔 때 한 번)
  if (enabled && !hold && pending.length && data) {
    const list = pending.map((k) => data.items.find((i) => i.key === k)).filter((i) => i && i.unlocked);
    setPending([]);
    if (list.length) {
      list.sort((a, b) => (Date.parse(b.unlockedAt || "") || 0) - (Date.parse(a.unlockedAt || "") || 0) || (a.rarity ?? 100) - (b.rarity ?? 100));
      const top = list[0];
      setNotice({ id: (notice?.id || 0) + 1, key: top.key, title: top.title, icon: top.icon, more: list.length - 1, keys: list.map((i) => i.key), local: !!data.claimLocked });
    }
  }

  const setBusyBoth = (v) => { busyRef.current = v; setBusy(v); };

  const load = useCallback(async () => {
    if (!ACHIEVEMENTS_ON || !userId) return;
    try {
      const res = await fetch(API, { cache: "no-store" }).then((r) => r.json().catch(() => null));
      if (uidRef.current !== userId) return;
      const d = res?.success ? res.data : null;
      if (!d || !Array.isArray(d.items)) {
        setStatus((s) => (s === "ok" ? s : "fail"));
        return;
      }
      const next = { ...d, groups: Array.isArray(d.groups) ? d.groups : [] };
      setData(claimingRef.current.size ? patchItems(next, claimingRef.current, { claimed: true, claimable: false }) : next);
      setStatus("ok");
      // 새로 달성 — 실사이트는 서버가 센 newly, 테스트 사이트는 이 브라우저가 본 목록과 비교
      const unlocked = new Set(d.items.filter((i) => i.unlocked).map((i) => i.key));
      let fresh = [];
      if (d.claimLocked) {
        const seen = readSeen(userId);
        if (seen) fresh = [...unlocked].filter((k) => !seen.has(k));
      } else if (Array.isArray(d.newly)) {
        fresh = d.newly.filter((k) => unlocked.has(k));
      }
      fresh = fresh.filter((k) => !shownRef.current.has(k));
      if (fresh.length) {
        fresh.forEach((k) => shownRef.current.add(k));
        setPending((p) => [...p, ...fresh.filter((k) => !p.includes(k))]);
      }
    } catch {
      if (uidRef.current === userId) setStatus((s) => (s === "ok" ? s : "fail"));
    }
  }, [userId]);

  useEffect(() => {
    if (uidRef.current !== userId) {
      uidRef.current = userId;
      shownRef.current = new Set();
      claimingRef.current = new Set();
    }
    if (!enabled || !userId) return;
    const first = setTimeout(load, 0);
    const t = setInterval(load, 90 * 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [enabled, userId, load]);

  // 알림이 뜨면 소리 하나 + 본 것으로 적기(실사이트 POST seen · 테스트 사이트 localStorage) + 6초 뒤 닫기
  useEffect(() => {
    if (!notice) return;
    sfxAchieve();
    if (notice.local) writeSeen(userId, notice.keys);
    else post({ action: "seen", keys: notice.keys }).catch(() => {});
    const t = setTimeout(() => setNotice((n) => (n?.id === notice.id ? null : n)), 6000);
    return () => clearTimeout(t);
  }, [notice]); // eslint-disable-line react-hooks/exhaustive-deps

  const dismiss = useCallback(() => setNotice(null), []);

  // 받기 — 누르는 즉시 그 줄을 "받음" 으로(낙관적), 실패하면 되돌리고 서버 상태로 다시 맞춘다.
  //    줄마다 따로 받는다(여러 줄을 빠르게 눌러도 앞 요청을 기다리며 조용히 무시되지 않게 — 서버가 key 마다 한 번만 지급)
  const claim = useCallback(async (key) => {
    if (!data || busyRef.current === "all" || claimingRef.current.has(key)) return;
    const it = data.items.find((i) => i.key === key);
    if (!isClaimable(it)) return;
    if (data.claimLocked) { toastRef.current?.("테스트 사이트에서는 받을 수 없습니다."); return; }
    claimingRef.current.add(key);
    setData((d) => patchItems(d, new Set([key]), { claimed: true, claimable: false }));
    let ok = false;
    try {
      const res = await post({ action: "claim", key });
      if (res?.success) {
        ok = true;
        const r = rewardOf(it);
        const xp = Number(res.data?.xp ?? r.xp) || 0;
        const point = Number(res.data?.point ?? r.point) || 0;
        toastRef.current?.(`${gotText(xp, point) || it.title} 받음`, true);
        sfxAchClaim();
        if (res.data?.balance) balRef.current?.(res.data.balance);
      } else {
        toastRef.current?.(res?.message || "받지 못했습니다.");
      }
    } catch {
      toastRef.current?.("네트워크 오류로 받지 못했습니다.");
    }
    claimingRef.current.delete(key);
    if (!ok) setData((d) => patchItems(d, new Set([key]), { claimed: !!it.claimed, claimable: !!it.claimable }));
    load();
  }, [data, load]);

  // 모두 받기 — 받을 수 있는 업적을 하나씩 차례로(서버는 한 건 받기와 같은 처리). 합계 토스트 하나, 못 받은 게 있으면 한 줄 더
  const claimAll = useCallback(async () => {
    if (busyRef.current || !data) return;
    if (data.claimLocked) { toastRef.current?.("테스트 사이트에서는 받을 수 없습니다."); return; }
    const keys = data.items.filter((i) => isClaimable(i) && !claimingRef.current.has(i.key)).map((i) => i.key);
    if (!keys.length) return;
    setBusyBoth("all");
    keys.forEach((k) => claimingRef.current.add(k));
    setData((d) => patchItems(d, new Set(keys), { claimed: true, claimable: false }));
    let n = 0, xp = 0, point = 0, bal = null, fail = null;
    for (const key of keys) {
      try {
        const res = await post({ action: "claim", key });
        if (res?.success) {
          n += 1;
          xp += Number(res.data?.xp) || 0;
          point += Number(res.data?.point) || 0;
          bal = res.data?.balance || bal;
        } else {
          fail = fail || res || {};
          // 계정 · 사이트 단위 거절은 나머지도 똑같이 막힌다 — 더 보내지 않는다
          if (STOP_ALL.has(res?.code)) break;
        }
      } catch {
        fail = fail || { message: "네트워크 오류로 받지 못했습니다." };
      }
    }
    keys.forEach((k) => claimingRef.current.delete(k));
    if (n) {
      const got = gotText(xp, point);
      toastRef.current?.(got ? `업적 ${n}개 ${got} 받음` : `업적 ${n}개 받음`, true);
      sfxAchClaim();
    }
    if (fail) toastRef.current?.(fail.message || "일부를 받지 못했습니다.");
    if (bal) balRef.current?.(bal);
    // 못 받은 줄은 서버 상태로 되돌아온다(받는 중 표시를 지운 뒤 다시 읽는다)
    await load();
    setBusyBoth("");
  }, [data, load]);

  const claimable = useMemo(() => (data?.items || []).filter(isClaimable).length, [data]);

  return { data, status, busy, claimable, notice, dismiss, claim, claimAll, reload: load };
}

// ── 메달 도트(24칸 · 판 = 난이도) ─────────────────────────────────────────────
//    📌 2026-12-24 남색 창 — 딴 것만 제 색. 잠긴 것은 밝기만 남긴 남색 실루엣(off), 줄마다 다음에 딸 것은 한 단 밝게(next). 숨겨진 것은 도트 자물쇠
const LineIcon = ({ name, size = 24 }) => (
  <svg aria-hidden viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d={ICON_PATHS[name]} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const SHADE = { off: ["#162240", "#566a9a"], next: ["#1c2947", "#8fa3cf"] };
const rgbOf = (h) => {
  const s = h.length === 4 ? h.slice(1).split("").map((c) => c + c).join("") : h.slice(1);
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
};
const shaded = new Map();
function shadeBody(key, mode) {
  const id = `${key}|${mode}`;
  if (!shaded.has(id)) {
    const [lo, hi] = SHADE[mode].map(rgbOf);
    shaded.set(id, itemArtBody(key).replace(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g, (h) => {
      const [r, g, b] = rgbOf(h);
      const t = Math.pow((r * 0.3 + g * 0.59 + b * 0.11) / 255, 0.9);
      return `#${lo.map((v, i) => Math.round(v + (hi[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
    }));
  }
  return shaded.get(id);
}
const LOCK_BODY = (() => {
  let s = "";
  const px = (x, y, w, h, c) => { s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`; };
  const disc = (r, c) => {
    for (let y = 0; y < 24; y++) {
      const d = r * r - (y - 11.5) ** 2;
      const x = d > 0 ? Math.round(12 - Math.sqrt(d)) : 12;
      if (x < 12) px(x, y, 24 - 2 * x, 1, c);
    }
  };
  disc(11, "#2c3c62");
  disc(9, "#16213c");
  px(9, 6, 6, 2, "#6478a8"); px(8, 7, 2, 4, "#6478a8"); px(14, 7, 2, 4, "#6478a8");
  px(7, 11, 10, 7, "#6478a8"); px(7, 17, 10, 1, "#4a5c8a"); px(11, 13, 2, 3, "#16213c");
  return s;
})();
// mode: "color" 제 색 · "off" · "next" — 두 배 넘는 자리는 정수 배율로만
const Medal = ({ it, size = 48, mode }) => {
  const masked = it.hidden && !it.unlocked;
  const art = masked ? "" : artOf(it.icon);
  const m = mode || (it.unlocked ? "color" : "off");
  const html = useMemo(() => ({ __html: masked ? LOCK_BODY : !art ? "" : m === "color" ? itemArtBody(art) : shadeBody(art, m) }), [masked, art, m]);
  const grid = masked ? 24 : art ? artGridOf(art) : 24;
  const px = size >= grid * 2 ? Math.floor(size / grid) * grid : size;
  return (
    <span aria-hidden className="ac-md" style={{ width: size, height: size }}>
      {masked || art
        ? <svg viewBox={`0 0 ${grid} ${grid}`} width={px} height={px} shapeRendering="crispEdges" dangerouslySetInnerHTML={html} />
        : <span style={{ color: m === "color" ? "#ffd35a" : "#566a9a" }}><LineIcon name="trophy" size={Math.round(size * 0.6)} /></span>}
    </span>
  );
};

const rarityText = (r) => (r == null ? "—" : `${Number(r).toFixed(1)}%`);
// 진행 막대가 있는 업적 — 잠김 · 안 숨김 · 목표 숫자 있음
const isNumeric = (it) => !it.unlocked && !it.hidden && Number(it.goal) > 0 && it.progress != null;
const nowOf = (it) => fmt(Math.min(Number(it.progress) || 0, Number(it.goal)));
const Bar = ({ it, className = "" }) => (
  <span aria-hidden className={`ac-bar ${className}`}><i style={{ width: `${Math.round(pctOf(it) * 1000) / 10}%` }}></i></span>
);
// 난이도 색 — 낱말 · 아래 줄 c, 그림 바탕 계단 r(남색에서 난이도 색으로 · 인벤토리 희귀도 계단과 같은 결)
const TONES = [
  { c: "#b4c2e0", r: ["#1a2439", "#222e47", "#2b3957"] },
  { c: "#d9925a", r: ["#1f2036", "#33263a", "#4d3038"] },
  { c: "#b4c2e0", r: ["#1a2439", "#222e47", "#2b3957"] },
  { c: "#ffb020", r: ["#1f203b", "#33263f", "#523342"] },
  { c: "#4aa8ff", r: ["#142a4c", "#17375f", "#1a4a78"] },
  { c: "#ff5d73", r: ["#1f1b3d", "#381c49", "#561f55"] },
  { c: "#b48cff", r: ["#1c1f4a", "#281f60", "#382979"] },
];
const toneOf = (it) => TONES[Number(it?.diff) || 0] || TONES[0];

// ── 진열장 줄 — 분야마다 메달을 쉬움 → 극악 차례로(코드 표 차례). 출석 · 채팅 · 강화는 사다리가 둘이라 줄을 나눈다 ──
const ROWS = [
  ["level", "레벨"], ["voice", "음성"], ["attend", "출석"], ["streak", "연속 출석"], ["chat", "채팅"], ["reacted", "반응"],
  ["quest", "퀘스트"], ["chatEnh", "채팅 강화"], ["voiceEnh", "음성 강화"], ["shop", "ARCTIC"], ["season", "시즌"], ["hidden", "히든"],
];
const rowIdOf = (it) => {
  const k = String(it.key || "");
  if (it.group === "attend") return k.startsWith("streak_") ? "streak" : "attend";
  if (it.group === "chat") return k.startsWith("reacted_") ? "reacted" : "chat";
  if (it.group === "enhance") return k.startsWith("voice_enh") ? "voiceEnh" : "chatEnh";
  return it.group;
};
const rowsOf = (items) => ROWS.map(([id, label]) => ({ id, label, items: items.filter((i) => rowIdOf(i) === id) })).filter((r) => r.items.length);
// 분야 대표 메달(폰 첫 화면) — 딴 것 중 가장 높은 단계(코드 표 차례의 마지막). 하나도 없으면 첫 단계
const bestOf = (r) => [...r.items].reverse().find((i) => i.unlocked) || r.items[0];
// 다음에 딸 메달 — 마지막으로 딴 것 바로 뒤의 잠긴 것(숨은 것 빼고)
const nextOf = (r) => r.items.slice(r.items.reduce((a, i, k) => (i.unlocked ? k + 1 : a), 0)).find((i) => !i.unlocked && !i.hidden) || null;
const cntOf = (r) => `${r.items.filter((i) => i.unlocked).length}/${r.items.length}`;
// 처음 고를 메달 — 받을 것 → 가장 많이 진행된 잠긴 것 → 첫 줄 첫 메달
const firstPick = (items) => items.find(isClaimable) || [...items].filter((i) => !i.unlocked && !i.hidden).sort((a, b) => pctOf(b) - pctOf(a))[0] || items[0];

const CHECK = <svg aria-hidden width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M2 6.3l2.6 2.6L10 3.4" /></svg>;
const XMARK = <svg aria-hidden width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M4 4l12 12M16 4L4 16" /></svg>;
const BACK = <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>;
const Reward = ({ it }) => {
  const r = rewardOf(it);
  return (
    <>
      {r.xp > 0 && <b>+{fmt(r.xp)} XP</b>}
      {r.point > 0 && <b className="ice">+{fmt(r.point)} 빙옥</b>}
    </>
  );
};
// 누르는 중에는 글자 자리를 그대로 두고 점만 — 단추 폭이 안 변한다. 테스트 사이트도 눌린다(훅이 "받을 수 없음" 토스트로 답한다)
const Going = ({ on, children }) => (
  <>
    <span className={on ? "ac-hide" : undefined}>{children}</span>
    {on && <span className="ac-going">…</span>}
  </>
);

// ── PC 왼쪽 상세 — 큰 메달(누른 것은 잠겨 있어도 제 색) · 난이도 · 이름 · 조건 · 진행 · 보상 · 달성률 · 달성일 · 받기 ──
const Detail = ({ it, stageH, busy, onClaim }) => {
  const masked = it.hidden && !it.unlocked;
  const t = toneOf(it), r = rewardOf(it), date = it.unlocked ? dateOf(it.unlockedAt) : "";
  const going = busy === it.key || busy === "all";
  return (
    <>
      <div className="ac-st" style={{ height: stageH, background: it.unlocked ? `linear-gradient(to top, ${t.r[2]} 0%, ${t.r[0]} 58%, #17223b 92%)` : "#131d33" }}>
        <span key={it.key} className="iv-bob"><Medal it={it} size={stageH >= 260 ? 168 : 144} mode="color" /></span>
        <i aria-hidden style={{ background: it.unlocked ? t.c : "#31436b" }}></i>
      </div>
      <div key={it.key} className="ac-tx">
        {!masked && it.diff > 0 && <p className="df" style={{ color: t.c }}>{ACH_DIFF_LABEL[it.diff]}</p>}
        <p className="nm">{it.title}</p>
        {!masked && <p className="ds">{it.desc}</p>}
        {isNumeric(it) && (
          <>
            <Bar it={it} className="big" />
            <p className="pg"><b>{nowOf(it)}</b> / {fmt(it.goal)}{it.unit || ""}</p>
          </>
        )}
        <div className="kv">
          {!masked && (r.xp > 0 || r.point > 0) && <p className={it.claimed ? "done" : undefined}><span>보상</span><em><Reward it={it} /></em></p>}
          <p><span>달성률</span><em><b>{rarityText(it.rarity)}</b></em></p>
          {date && <p><span>달성일</span><em><b>{date}</b></em></p>}
        </div>
      </div>
      {isClaimable(it) && <button type="button" className="ac-go" disabled={going} aria-label={`${it.title} 보상 받기`} onClick={() => onClaim?.(it.key)}><Going on={going}>보상 받기</Going></button>}
      {/* 받은 업적 — 단추가 있던 자리에 동그란 체크만(12/24 운영자) */}
      {it.claimed && <span role="img" aria-label="받음" className="ac-ok">{CHECK}</span>}
    </>
  );
};

// ── 폰 한 줄 — 메달 · 이름 / 조건(잠긴 것도 늘 보인다 · 12/20 운영자) / 진행 · 보상 · 받기 또는 받음 표시 ──
const PhoneRow = ({ it, next, busy, onClaim, medal }) => {
  const masked = it.hidden && !it.unlocked;
  const going = busy === it.key || busy === "all";
  return (
    <div className="ac-li">
      <Medal it={it} size={medal} mode={next ? "next" : undefined} />
      <div className="mid">
        <p className={it.unlocked ? "t" : "t off"}>{it.title}</p>
        {!masked && <p className="d">{it.desc}</p>}
        {isNumeric(it) && <p className="pr"><Bar it={it} />{nowOf(it)}/{fmt(it.goal)}</p>}
      </div>
      {!masked && <div className={it.claimed ? "rr done" : "rr"}><Reward it={it} /></div>}
      {isClaimable(it) && <span className="ac"><button type="button" className="ac-gt" disabled={going} aria-label={`${it.title} 보상 받기`} onClick={() => onClaim?.(it.key)}><Going on={going}>받기</Going></button></span>}
      {it.claimed && <span className="ac"><em role="img" aria-label="받음">{CHECK}</em></span>}
    </div>
  );
};

// ── PC 진열장 치수 — 줄 높이는 판 높이 ÷ 줄 수(60 까지), 메달은 48 · 40 · 32 · 24 중 위아래 틈 8 이상 · 폭에 맞는 가장 큰 것 ──
const LEFT_W = 348;
const showcaseSize = (W, H, nRows, maxN) => {
  const low = H < 760, top = low ? 88 : 100, labelW = low ? 110 : 118;
  const rowH = Math.max(32, Math.min(60, Math.floor((H - top - 8) / Math.max(1, nRows))));
  const room = W - LEFT_W - 30 - labelW - 14; // 메달 줄이 쓸 폭(왼쪽 여백 30 · 이름표 · 오른쪽 여백 14)
  const medal = [48, 40, 32, 24].find((m) => rowH - m >= 8 && maxN * (m + 16) <= room) || 24;
  // 메달 사이 — 시안 값 8, 낮은 창은 메달이 작으니 남는 폭을 고르게(8~16)
  const gap = !low ? 8 : Math.max(8, Math.min(16, Math.floor(room / maxN) - medal - 8));
  return { top, rowH, medal, gap, labelW, stageH: low ? 220 : 284 };
};

// 📌 업적 창 — 2026-12-24 운영자 「이대로 만들어」(시안 .claude/mockups/ach-dark). 인벤토리 · 강화 · 패스와 같은 남색 창 · 같은 크기(InventoryWindow 의 useInvFit · iv- 틀), 창 안 스크롤 없음.
//    PC: 머리(업적 · N / M · 모두 받기 · 닫기) → 왼쪽 상세(누른 메달) + 오른쪽 진열장(분야 줄마다 메달, 쉬움 → 극악. 다음에 딸 것은 밝게 + 진행 막대)
//    폰: 아래에서 올라오는 판 — 첫 화면(분야 12칸, 칸마다 내가 딴 가장 높은 단계 메달) → 누르면 그 분야 단계 목록(뒤로 단추 · 오른쪽으로 밀면 뒤로)
//    줄 차례 · 메달 차례는 서버 목록(코드 표) 그대로 — 받기를 눌러도 자리가 안 움직인다
export default function AchievementsModal({ open, onClose, nav = null, data, status = "idle", busy = "", onClaim, onClaimAll, onRetry, onTone }) {
  const items = useMemo(() => (Array.isArray(data?.items) ? data.items : []), [data]);
  const rows = useMemo(() => rowsOf(items), [items]);
  const [sel, setSel] = useState("");
  const [cat, setCat] = useState(""); // 폰: "" = 첫 화면(분야 12칸) · 분야 id = 그 분야 단계 목록
  const [wasOpen, setWasOpen] = useState(open);
  const fit = useInvFit(nav ? 1 : 0, !!nav);
  const { pc, full, z, W, H, winW, winH } = fit;
  // 열 때마다 — PC 는 처음 볼 메달(받을 것 → 가장 많이 진행된 것), 폰은 첫 화면
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setCat("");
    if (open && items.length) setSel(firstPick(items)?.key || "");
  }
  if (open && !sel && items.length) setSel(firstPick(items)?.key || "");

  const closeRef = useRef(null);
  const panelRef = useRef(null);
  const touch = useRef(null);
  const { shown, leaving } = usePresence(open, 220, !!nav?.swap);
  useFocusTrap(panelRef, open);
  useEffect(() => { if (open) closeRef.current?.focus({ preventScroll: true }); }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!shown || !ACHIEVEMENTS_ON) return null;

  const total = Number(data?.total) || items.length;
  const unlocked = Number(data?.unlocked) || items.filter((i) => i.unlocked).length;
  const claimableN = items.filter(isClaimable).length;
  const allOn = !!onClaimAll && (busy === "all" || claimableN >= 2);
  const failed = !data && status === "fail";
  const cur = items.find((i) => i.key === sel) || items[0] || null;
  const row = rows.find((r) => r.id === cat) || null;
  const pick = (k) => { if (k === sel) return; setSel(k); onTone?.(); };
  const enter = (id) => { setCat(id); onTone?.(); };
  const back = () => { setCat(""); onTone?.(); };
  const maxN = Math.max(9, ...rows.map((r) => r.items.length));
  const { top, rowH, medal, gap, labelW, stageH } = showcaseSize(W, H, rows.length || 12, maxN);
  // 폰 — 낮은 화면은 칸 · 줄이 낮아지니 메달도 한 단 작게
  const tileMedal = (H - 143) / 4 >= 122 ? 72 : 48;
  const listH = Math.min(68, (H - 144) / maxN);
  const listMedal = listH - 48 >= 8 ? 48 : 40;

  return (
    <div
      className={`fixed inset-0 z-[120] flex justify-center ${pc ? "items-center" : "items-end"}${leaving ? " ux-out-bg" : ""}`}
      style={{ background: "rgba(10,10,10,0.55)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
      onClick={leaving ? undefined : onClose}
    >
      <style dangerouslySetInnerHTML={WINDOW_STYLE} />
      <HubHold boxRef={panelRef} nav={nav} id="ach" fit={fit} open={open} leaving={leaving} label="업적" animation={leaving ? (pc ? OUT_ANIM : OUT_DOWN) : "ivIn .32s cubic-bezier(.16,1,.3,1)"}>
      <div
        data-no-fit
        onClick={(e) => e.stopPropagation()}
        className={`iv-win ${pc ? "pc" : "m"}${full ? " full" : ""}`}
        style={{ width: winW, height: winH, animation: "none" }}
      >
        <div className={`iv ${pc ? "pc" : "m"}${pc && top < 100 ? " low" : ""}${nav?.swap ? " hn-in" : ""}`} style={{ width: pc ? W : "100%", height: H, zoom: z === 1 ? undefined : String(z) }}>
          {!pc && <i aria-hidden className="iv-grip"></i>}
          <div className="ac-hd">
            <h3>{nav ? "달성" : "업적"}</h3>
            <p>{data ? fmt(unlocked) : "—"}<i>/ {data ? fmt(total) : "—"}</i></p>
          </div>
          {allOn && <button type="button" className="ac-all" disabled={!!busy} onClick={onClaimAll}><Going on={busy === "all"}>모두 받기 {claimableN}</Going></button>}
          <button ref={closeRef} type="button" className="iv-x" aria-label="닫기" onClick={onClose}>{XMARK}</button>

          {failed ? (
            <div className="ac-fail">
              <p>불러오지 못했습니다</p>
              <button type="button" onClick={() => { onTone?.(); onRetry?.(); }}>다시</button>
            </div>
          ) : pc ? (
            <>
              <div className="ac-dt" style={{ top, width: LEFT_W }}>
                {cur ? <Detail it={cur} stageH={stageH} busy={busy} onClaim={onClaim} /> : <div aria-hidden className="ac-st" style={{ height: stageH, background: "#131d33" }}><span className="ac-sk" style={{ width: 144, height: 144 }}></span></div>}
              </div>
              <div className="ac-pn" style={{ top, left: LEFT_W }}>
                {!data
                  ? Array.from({ length: 12 }, (_, r) => (
                      <div key={r} aria-hidden className="ac-rw" style={{ height: rowH, gap }}>
                        <span className="lb" style={{ width: labelW }}></span>
                        {Array.from({ length: 6 }, (_, i) => <span key={i} className="ac-sk" style={{ width: medal - 4, height: medal - 4, margin: "0 6px" }}></span>)}
                      </div>
                    ))
                  : rows.map((r) => {
                      const next = nextOf(r);
                      return (
                        <div key={r.id} className="ac-rw" style={{ height: rowH, gap }}>
                          <p className="lb" style={{ width: labelW }}><b>{r.label}</b><i>{cntOf(r)}</i></p>
                          {r.items.map((it) => (
                            <button
                              key={it.key}
                              type="button"
                              aria-pressed={it.key === cur?.key}
                              aria-label={it.title}
                              onClick={() => pick(it.key)}
                              className="ac-sl"
                              style={{ width: medal + 8, height: Math.min(medal + 5, rowH - 3) }}
                            >
                              <Medal it={it} size={medal} mode={it === next ? "next" : undefined} />
                              {isClaimable(it) && <i aria-hidden className="ac-dot"></i>}
                              {it === next && isNumeric(it) && <Bar it={it} />}
                            </button>
                          ))}
                        </div>
                      );
                    })}
              </div>
            </>
          ) : !row ? (
            <div key="home" className="ac-tg">
              {!data
                ? Array.from({ length: 12 }, (_, i) => <span key={i} aria-hidden className="ac-tl"><span className="ac-sk" style={{ width: tileMedal - 8, height: tileMedal - 8 }}></span></span>)
                : rows.map((r) => {
                    const b = bestOf(r), t = toneOf(b), has = b.unlocked;
                    return (
                      <button key={r.id} type="button" className="ac-tl" onClick={() => enter(r.id)} aria-label={`${r.label} ${cntOf(r)}`} style={has ? { background: `linear-gradient(to top, ${t.r[1]} 0%, ${t.r[0]} 40%, #17223b 78%)` } : undefined}>
                        <Medal it={b} size={tileMedal} />
                        <b className={has ? undefined : "off"}>{r.label}</b>
                        <i>{cntOf(r)}</i>
                        {has && <span aria-hidden className="ln" style={{ color: t.c }}></span>}
                        {r.items.some(isClaimable) && <span aria-hidden className="ac-dot"></span>}
                      </button>
                    );
                  })}
            </div>
          ) : (
            <div
              key={row.id}
              className="ac-pg"
              onTouchStart={(e) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY }; }}
              onTouchEnd={(e) => {
                const st = touch.current;
                touch.current = null;
                if (!st) return;
                const t = e.changedTouches[0], dx = t.clientX - st.x, dy = t.clientY - st.y;
                if (dx > 56 && dx > Math.abs(dy) * 1.4) back();
              }}
            >
              <button type="button" className="ac-bk" aria-label={`${row.label} 뒤로`} onClick={back}>{BACK}<b>{row.label}</b><i>{cntOf(row)}</i></button>
              <div className={listH < 68 ? "ac-ls tight" : "ac-ls"}>
                {row.items.map((it) => <PhoneRow key={it.key} it={it} next={it === nextOf(row)} busy={busy} onClaim={onClaim} medal={listMedal} />)}
              </div>
            </div>
          )}
        </div>
      </div>
      </HubHold>
    </div>
  );
}

// 📌 달성 알림 — 토스트 자리(오른쪽 아래, 레벨 페이지 흰 바탕 위)에 흰 카드 하나. 누르면 업적 창. 6초 뒤 저절로 사라진다(훅). 긴 이름은 자르지 않고 줄을 바꾼다
export function AchievementNotice({ notice, onOpen }) {
  if (!notice || !ACHIEVEMENTS_ON) return null;
  const it = { unlocked: true, hidden: false, icon: notice.icon };
  return (
    <>
    <style>{NOTE_CSS}</style>
    <button
      key={notice.id}
      type="button"
      onClick={onOpen}
      aria-label={`업적 달성 ${notice.title}`}
      className="pointer-events-auto w-[300px] max-w-[calc(100vw-32px)] flex items-center gap-3 p-3 pr-4 rounded-2xl bg-white border border-[#ededed] text-left text-[#131313] shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)] hover:border-[#a3a3a3] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]"
      style={{ animation: "achNoteIn .45s cubic-bezier(0.16,1,0.3,1)" }}
    >
      <Medal it={it} size={48} />
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-black text-[#e91e3f]">업적 달성</span>
        <span className="mt-0.5 flex items-baseline gap-1.5 min-w-0">
          <span className="min-w-0 text-[13px] font-black leading-[17px] text-[#131313] break-keep [overflow-wrap:anywhere]">{notice.title}</span>
          {notice.more > 0 && <span className="shrink-0 text-[11px] font-bold text-[#8a8a8a] tabular-nums">외 {notice.more}개</span>}
        </span>
      </span>
    </button>
    </>
  );
}

// ── 모양 — 바닥 · 닫기 · 떠다님은 InventoryWindow 의 iv- 묶음을 그대로 쓴다. 색: 크림 #fff4dc · 보조 글자 #9fb0d0 · 줄 #1f2d4c ──
const ACH_CSS = `
.iv p,.iv h3{margin:0}.iv i,.iv em{font-style:normal}
.ac-md{flex:none;display:grid;place-items:center}
.ac-hide{visibility:hidden}.ac-going{position:absolute;inset:0;display:grid;place-items:center}
.ac-hd{position:absolute;z-index:6}
.iv.pc .ac-hd{left:36px;top:22px}.iv.pc.low .ac-hd{top:15px}.iv.m .ac-hd{left:16px;top:22px}
.ac-hd h3{font-size:14px;line-height:17px;font-weight:900;color:#9fb0d0}.iv.m .ac-hd h3{font-size:12px;line-height:15px}
.ac-hd p{margin-top:6px;font-size:30px;line-height:36px;font-weight:900;letter-spacing:-.02em;white-space:nowrap}.iv.pc.low .ac-hd p{margin-top:4px}
.iv.m .ac-hd p{margin-top:4px;font-size:24px;line-height:28px}
.ac-hd p i{margin-left:7px;font-size:18px;letter-spacing:0;color:#7f8fb4}.iv.m .ac-hd p i{margin-left:5px;font-size:15px}
.iv .ac-all{position:absolute;z-index:8;right:24px;top:48px;height:36px;padding:0 18px;border-radius:18px;background:#fff4dc;color:#0e1630;font-size:13.5px;line-height:36px;font-weight:900;white-space:nowrap;transition:background .15s,transform .12s}
.iv.pc.low .ac-all{top:44px}
.iv.m .ac-all{right:16px;top:50px;height:32px;padding:0 14px;border-radius:16px;font-size:12.5px;line-height:32px}
.iv .ac-all:enabled:hover,.iv .ac-go:enabled:hover,.iv .ac-gt:enabled:hover{background:#fff}
.iv .ac-all:active,.iv .ac-go:active,.iv .ac-gt:active{transform:scale(.96)}
.ac-fail{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;font-size:14px;font-weight:800;color:#8ea3cf}
.iv .ac-fail button{height:38px;padding:0 22px;border-radius:19px;background:#24345a;color:#fff4dc;font-size:13.5px;font-weight:900}
.ac-sk{flex:none;border-radius:50%;background:#1b2947;animation:acPulse 1.4s ease-in-out infinite}
@keyframes acPulse{50%{opacity:.45}}
.ac-bar{display:block;overflow:hidden;background:#22304f}.ac-bar i{display:block;height:100%;background:#fff4dc}
/* 왼쪽 상세 */
.ac-dt{position:absolute;left:0;bottom:0}
.ac-st{position:relative;display:grid;place-items:center}.ac-st>i{position:absolute;left:0;right:0;bottom:0;height:3px}
.ac-tx{padding:22px 36px 0;animation:acIn .22s cubic-bezier(.16,1,.3,1)}.low .ac-tx{padding-top:16px}
@keyframes acIn{from{opacity:0;transform:translateY(4px)}}
.ac-tx .df{font-size:13px;line-height:16px;font-weight:900}
.ac-tx .nm{margin-top:4px;font-size:26px;line-height:32px;font-weight:900;letter-spacing:-.02em;word-break:keep-all;overflow-wrap:anywhere}.low .ac-tx .nm{font-size:23px;line-height:28px}
.ac-tx .ds{margin-top:6px;font-size:13.5px;line-height:19px;font-weight:700;color:#b4c2e0;word-break:keep-all;overflow-wrap:anywhere}
.ac-bar.big{margin-top:18px;height:8px;border-radius:2px}.low .ac-bar.big{margin-top:12px}
.ac-tx .pg{margin-top:7px;font-size:13px;line-height:17px;font-weight:800;color:#9fb0d0}.ac-tx .pg b{font-weight:900;color:#fff4dc}
.ac-tx .kv{margin-top:18px;border-top:1px solid #1f2d4c}.low .ac-tx .kv{margin-top:12px}
.ac-tx .kv p{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:38px;border-bottom:1px solid #1f2d4c;font-size:13px;font-weight:900;white-space:nowrap}.low .ac-tx .kv p{min-height:32px}
.ac-tx .kv span{color:#9fb0d0}.ac-tx .kv em{display:flex;gap:10px}.ac-tx .kv b{font-weight:900}
.iv .ice{color:#5fe0c4}
.iv .done b,.iv .done .ice{color:#62739b}
.iv .ac-go{position:absolute;left:36px;right:36px;bottom:36px;height:44px;border-radius:22px;font-size:14.5px;font-weight:900}
.iv.low .ac-go{bottom:18px;height:40px}
.ac-ok{position:absolute;left:50%;bottom:36px;width:44px;height:44px;margin-left:-22px;display:grid;place-items:center;border-radius:50%;background:#1b2947;color:#9fb0d0;animation:acPop .26s cubic-bezier(.3,1.5,.5,1)}.ac-ok svg{width:20px;height:20px}
.low .ac-ok{bottom:18px;width:40px;height:40px;margin-left:-20px}
.iv .ac-go{background:#fff4dc;color:#0e1630;transition:background .15s,transform .12s}
@keyframes acPop{from{transform:scale(.94)}}
/* 오른쪽 진열장 */
.ac-pn{position:absolute;right:0;bottom:0;padding:8px 0 0 30px;background:#0a1120;box-shadow:inset 1px 0 0 #1c2a46}.low .ac-pn{padding-top:4px}
.ac-rw{display:flex;align-items:center}
.ac-rw .lb{flex:none;display:flex;align-items:baseline;gap:7px;white-space:nowrap}
.ac-rw .lb b{font-size:14px;font-weight:900}.ac-rw .lb i{font-size:12px;font-weight:800;color:#7f8fb4}
.ac-sl{position:relative;flex:none;display:flex;align-items:center;justify-content:center;border-radius:9px;transition:background .15s,transform .12s}
.iv .ac-sl:hover{background:#14203a}.iv .ac-sl:active{transform:scale(.95)}
.iv .ac-sl[aria-pressed="true"]{background:#1b2947;box-shadow:0 0 0 2px #fff4dc}
.ac-sl .ac-bar{position:absolute;left:10px;right:10px;bottom:0;height:3px}.ac-sl[aria-pressed="true"] .ac-bar{bottom:3px}
.ac-dot{position:absolute;right:3px;top:2px;width:10px;height:10px;border-radius:50%;background:#ff3f5b;box-shadow:0 0 0 2px #0a1120}
/* 폰 첫 화면 — 인벤토리 칸과 같은 모양 */
.ac-tg{position:absolute;left:16px;right:16px;top:96px;bottom:calc(20px + env(safe-area-inset-bottom));display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(4,minmax(0,1fr));gap:9px;animation:acBack .24s cubic-bezier(.16,1,.3,1)}
.iv .ac-tl{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:11px;background:#111b30;transition:transform .12s;-webkit-tap-highlight-color:transparent}
.iv button.ac-tl:active{transform:scale(.96)}
.ac-tl b{margin-top:8px;font-size:13.5px;line-height:17px;font-weight:900;white-space:nowrap}.ac-tl b.off{color:#8c9cc0}
.ac-tl>i{margin-top:1px;font-size:11.5px;line-height:15px;font-weight:800;color:#9fb0d0}
.ac-tl .ln{position:absolute;left:0;right:0;bottom:0;height:22px;box-sizing:border-box;border-bottom:3px solid currentColor;border-radius:0 0 11px 11px;pointer-events:none}
.ac-tl .ac-dot{right:9px;top:9px;box-shadow:none}
@keyframes acBack{from{opacity:0;transform:translateX(-20px)}}
/* 폰 단계 목록 */
.ac-pg{position:absolute;inset:0;animation:acSlide .26s cubic-bezier(.16,1,.3,1)}
@keyframes acSlide{from{opacity:0;transform:translateX(28px)}}
.iv .ac-bk{position:absolute;left:8px;top:86px;height:44px;padding:0 14px 0 2px;display:flex;align-items:center;gap:8px}
.ac-bk b{font-size:16px;font-weight:900}.ac-bk i{font-size:12.5px;font-weight:800;color:#7f8fb4}
.ac-ls{position:absolute;left:16px;right:16px;top:130px;bottom:calc(14px + env(safe-area-inset-bottom));display:flex;flex-direction:column}
.ac-li{flex:1 1 0;min-height:0;max-height:68px;display:flex;align-items:center;gap:12px;border-top:1px solid #18243f}.ac-li:first-child{border-top:0}
.ac-li .mid{flex:1;min-width:0}
.ac-li .t{font-size:14px;line-height:18px;font-weight:900;word-break:keep-all;overflow-wrap:anywhere}.ac-li .t.off{color:#c0cde8}
.ac-li .d{font-size:12px;line-height:16px;font-weight:700;color:#8c9cc0;word-break:keep-all;overflow-wrap:anywhere}
.ac-li .pr{display:flex;align-items:center;gap:8px;margin-top:4px;font-size:11px;line-height:14px;font-weight:800;color:#9fb0d0;white-space:nowrap}.ac-li .pr .ac-bar{width:84px;height:4px}
.tight .ac-li .d{line-height:15px}.tight .ac-li .pr{margin-top:3px;line-height:13px}
.ac-li .rr{flex:none;display:flex;flex-direction:column;align-items:flex-end;font-size:12px;line-height:16px;white-space:nowrap}.ac-li .rr b{font-weight:900}
.ac-li .ac{flex:none;width:50px;display:flex;justify-content:flex-end}
.ac-li .ac em{width:24px;height:24px;display:grid;place-items:center;border-radius:50%;background:#1b2947;color:#7f8fb4;animation:acPop .26s cubic-bezier(.3,1.5,.5,1)}
.iv .ac-gt{position:relative;width:50px;height:30px;border-radius:15px;background:#fff4dc;color:#0e1630;font-size:12.5px;line-height:30px;font-weight:900;transition:background .15s,transform .12s}
@media (prefers-reduced-motion: reduce){.ac-tx,.ac-tg,.ac-pg,.ac-ok,.ac-li .ac em,.ac-sk{animation:none!important}.ac-sl,.iv .ac-all,.iv .ac-go,.iv .ac-gt,.iv .ac-tl{transition:none}}
`;
const WINDOW_STYLE = { __html: INV_WINDOW_CSS + ACH_CSS };
const NOTE_CSS = `
.ac-md{flex:none;display:grid;place-items:center}
@keyframes achNoteIn { 0% { opacity: 0; transform: translateY(-14px) scale(0.96); } 60% { opacity: 1; } 100% { opacity: 1; transform: translateY(0) scale(1); } }
@media (prefers-reduced-motion: reduce) { [aria-label^="업적 달성"] { animation: none !important; } }
`;
