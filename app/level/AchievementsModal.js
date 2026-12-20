"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { ICON_PATHS } from "../components/Icons";
import { ArtIcon } from "../components/ItemIcon";
import { isArtKey } from "@/lib/itemArt";
import { playTone } from "@/lib/sfx";
import { ACHIEVEMENTS_ON, ACH_DIFF_LABEL } from "@/lib/achievements";
import { usePresence, useFocusTrap, OUT_ANIM, OUT_DOWN } from "../components/usePresence";

// 📌 업적 — 레벨 대시보드 프로필 카드의 「업적」 칸으로 여는 창 + 달성 알림 + 데이터 훅.
//    서버는 app/api/xp/achievements (GET 목록 · POST claim / seen). 화면은 그 응답 모양만 믿는다.
//    · 테스트 사이트(localhost)는 서버가 아무것도 적지 않는다 — claimLocked 이면 받기를 잠그고,
//      "새로 달성" 은 서버 newly 대신 이 브라우저의 localStorage("ach-seen")와 비교한다.
//    · 창의 줄 순서는 열 때 한 번 정한다(받을 것 → 최근 달성 → 진행 많이 된 것). 받기를 눌러도 줄이 제자리에서 "받음" 으로만 바뀐다
//    📌 ACHIEVEMENTS_ON(lib/achievements) 이 false 면 — 훅은 아무것도 부르지 않고(조회 · 본 표시 · 받기 없음), 창 · 알림은 그리지 않는다(운영자 "업적은 추후에")

const API = "/api/xp/achievements";
const SEEN_KEY = "ach-seen"; // { [userId]: string[] } — 테스트 사이트 전용
const RARE_PCT = 10; // 이 % 미만이면 희귀 — 깬 것의 달성률 글자만 금빛(#b7791f)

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
const gotText = (xp, point) => [xp > 0 && `+${fmt(xp)} XP`, point > 0 && `+${fmt(point)} 빙옥`].filter(Boolean).join(" · ");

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
    if (busyRef.current || !data || data.claimLocked) return;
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

// ── 그림 칸 — 메달 도트 아이콘(24칸 · 판 = 난이도). 잠긴 것은 흑백 · 흐리게, 숨겨진 것은 자물쇠 메달. dot = 받을 보상 빨간 점 ──
//    📌 2026-12-20 업적 전용 아이콘(ach-*)은 24칸 — 48px(2배) · 96px(4배)로 그려 칸이 고르게. 회색 네모 바탕은 뺐다(메달 모양이 그대로 보이게)
const LineIcon = ({ name, className = "w-6 h-6" }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d={ICON_PATHS[name]} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const LOCKED = { filter: "grayscale(1)", opacity: 0.38 };
const AchArt = ({ it, size = 48, dot = false }) => {
  const masked = it.hidden && !it.unlocked;
  const art = masked ? "" : artOf(it.icon);
  const inner = Math.round(size * 0.76);
  return (
    <span aria-hidden className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      {masked ? (
        <span className="rounded-full border-2 border-[#d0d0d0] bg-[#f2f2f2] text-[#a3a3a3] flex items-center justify-center" style={{ width: inner, height: inner }}>
          <LineIcon name="lock" className={size >= 72 ? "w-8 h-8" : "w-4 h-4"} />
        </span>
      ) : art ? (
        <ArtIcon k={art} size={size} style={it.unlocked ? undefined : LOCKED} />
      ) : (
        <span className={it.unlocked ? "text-[#131313]" : "text-[#a3a3a3]"}><LineIcon name="trophy" className={size >= 72 ? "w-10 h-10" : "w-6 h-6"} /></span>
      )}
      {dot && <span className="absolute right-0 top-0 w-[9px] h-[9px] rounded-full bg-[#e91e3f]" style={{ boxShadow: "0 0 0 2px #ffffff" }}></span>}
    </span>
  );
};

const rarityText = (r) => (r == null ? "—" : `${Number(r).toFixed(1)}%`);
// 희귀(금빛) — 깬 것만
const isRare = (it) => !!it.unlocked && it.rarity != null && Number(it.rarity) < RARE_PCT;
// 진행 막대가 있는 업적 — 잠김 · 안 숨김 · 목표 숫자 있음
const isNumeric = (it) => !it.unlocked && !it.hidden && Number(it.goal) > 0 && it.progress != null;
const progText = (it, sep) => `${fmt(Math.min(Number(it.progress) || 0, Number(it.goal)))}${sep}${fmt(it.goal)}${it.unit || ""}`;
const Bar = ({ it, className = "" }) => (
  <span aria-hidden className={`block h-1 bg-[#ededed] overflow-hidden ${className}`}>
    <span className="block h-full bg-[#131313]" style={{ width: `${Math.round(pctOf(it) * 1000) / 10}%` }}></span>
  </span>
);
// 난이도 알약 — 판 색(lib/achievements ACH_DIFF_LABEL · 아이콘 판과 같은 값)
const DIFF_C = ["", "#a0582a", "#5f6982", "#a8620f", "#2a66c4", "#b01e34", "#7450cc"];
const DiffPill = ({ d }) =>
  d > 0 ? (
    <span className="inline-flex h-[22px] px-2.5 rounded-full border text-[11px] font-black leading-[20px] whitespace-nowrap" style={{ borderColor: DIFF_C[d], color: DIFF_C[d] }}>
      {ACH_DIFF_LABEL[d]}
    </span>
  ) : null;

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
// 분야 대표 메달(폰 첫 화면) — 딴 것 중 가장 높은 단계(코드 표 차례의 마지막). 하나도 없으면 첫 단계를 흐리게
const bestOf = (r) => [...r.items].reverse().find((i) => i.unlocked) || r.items[0];
// 처음 고를 메달 — 받을 것 → 가장 많이 진행된 잠긴 것 → 첫 줄 첫 메달
const firstPick = (items) => items.find(isClaimable) || [...items].filter((i) => !i.unlocked && !i.hidden).sort((a, b) => pctOf(b) - pctOf(a))[0] || items[0];

// ── 받기 단추 · 받음 표시(상세 칸 · 폰 줄 공용) — 테스트 사이트도 눌린다(훅이 "받을 수 없음" 토스트로 답한다) ──
const ClaimBtn = ({ it, claimLocked, busy, onClaim, wide = false }) => {
  if (isClaimable(it)) {
    const going = busy === it.key || busy === "all";
    return (
      <button
        type="button"
        onClick={() => onClaim?.(it.key)}
        disabled={going}
        aria-label={claimLocked ? `${it.title} 테스트 사이트` : `${it.title} 보상 받기`}
        className={`${wide ? "w-full h-10 text-[13px]" : "h-7 px-3 text-[11.5px]"} rounded-full inline-flex items-center justify-center font-black whitespace-nowrap transition-colors ${RING} focus-visible:ring-offset-2 ${
          claimLocked ? "border border-[#a3a3a3] text-[#a3a3a3]" : "bg-[#131313] text-white enabled:hover:bg-[#2a2a2a]"
        }`}
      >
        {going ? "…" : claimLocked ? (wide ? "테스트 사이트" : "테스트") : wide ? "보상 받기" : "받기"}
      </button>
    );
  }
  if (it.claimed) {
    return (
      <span className={`${wide ? "h-10 text-[13px]" : "h-7 text-[11px]"} inline-flex items-center justify-center gap-1 font-black text-[#a3a3a3] whitespace-nowrap`}>
        <svg aria-hidden viewBox="0 0 24 24" className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="3"><path d={ICON_PATHS.check} strokeLinecap="round" strokeLinejoin="round" /></svg>
        받음
      </span>
    );
  }
  return null;
};

// ── PC 상세 칸 — 큰 메달(96 · 4배) · 난이도 · 이름 · 조건 · 진행 또는 달성일 · 달성률 · 보상 · 받기 ──
const Detail = ({ it, claimLocked, busy, onClaim }) => {
  if (!it) return null;
  const masked = it.hidden && !it.unlocked;
  const r = rewardOf(it);
  const date = it.unlocked ? dateOf(it.unlockedAt) : "";
  return (
    <div key={it.key} className="ach-detail flex flex-col items-center text-center">
      <AchArt it={it} size={96} />
      <div className="mt-3 h-[22px]">{masked ? null : <DiffPill d={Number(it.diff) || 0} />}</div>
      <p className="mt-2.5 text-[19px] font-black tracking-tight leading-[24px] text-[#131313] break-keep">{it.title}</p>
      <p className="mt-1 min-h-[18px] text-[13px] font-bold text-[#5a5a5a] leading-[18px] break-keep">{masked ? "조건은 깨면 드러납니다" : it.desc}</p>
      <div className="mt-5 w-full">
        {isNumeric(it) ? (
          <>
            <Bar it={it} className="w-full !h-1.5" />
            <p className="mt-2 text-[12px] font-extrabold text-[#5a5a5a] tabular-nums">{progText(it, " / ")}</p>
          </>
        ) : it.unlocked ? (
          <p className="text-[12px] font-extrabold text-[#5a5a5a] tabular-nums">{date ? `${date} 달성` : "달성"}</p>
        ) : null}
        <p className={`mt-1 text-[12px] font-extrabold tabular-nums ${isRare(it) ? "text-[#b7791f]" : "text-[#8a8a8a]"}`}>
          {it.rarity == null ? "달성률 —" : `달성률 ${rarityText(it.rarity)}`}
        </p>
      </div>
      {!masked && (r.xp > 0 || r.point > 0) && (
        <div className="mt-5 w-full border-t border-[#ededed] pt-4 flex items-center justify-center gap-3">
          {r.xp > 0 && <span className={`text-[15px] font-black tabular-nums ${it.claimed ? "text-[#a3a3a3]" : "text-[#131313]"}`}>+{fmt(r.xp)} XP</span>}
          {r.point > 0 && <span className={`text-[15px] font-black tabular-nums ${it.claimed ? "text-[#a3a3a3]" : "text-[#2b8c80]"}`}>+{fmt(r.point)} 빙옥</span>}
        </div>
      )}
      <div className="mt-4 w-full h-10 flex items-center justify-center">
        <ClaimBtn it={it} claimLocked={claimLocked} busy={busy} onClaim={onClaim} wide />
      </div>
    </div>
  );
};

// ── 폰 한 줄 — 메달 · 이름 / 진행(잠김) 또는 조건 · 보상 + 받기 ──
const PhoneRow = ({ it, claimLocked, busy, onClaim, rowH = 64, medal = 48 }) => {
  const masked = it.hidden && !it.unlocked;
  const dense = rowH < 60;
  const r = rewardOf(it);
  return (
    <div className="flex items-center gap-3 border-t border-[#ededed] first:border-t-0" style={{ height: rowH }}>
      <span className="shrink-0 w-12 flex justify-center"><AchArt it={it} size={medal} dot={isClaimable(it)} /></span>
      <div className="min-w-0 flex-1">
        {/* 📌 12/20 운영자 "모바일에서는 안 깬 것들에 대해서 깨는 방법을 확인하지 못하는 문제" — 잠긴 것도 조건 줄(desc)을 늘 보이고, 진행 막대는 그 아래 한 줄 더.
            줄 높이가 낮으면(60 미만) 글자 · 줄 간격을 한 단 줄여 세 줄이 들어가게 */}
        <p className={`${dense ? "text-[13px] leading-[16px]" : "text-[13.5px] leading-[17px]"} font-black tracking-tight break-keep ${it.unlocked ? "text-[#131313]" : "text-[#5a5a5a]"}`}>{it.title}</p>
        <p className={`${dense ? "text-[11px] leading-[14px]" : "mt-0.5 text-[11.5px] leading-[15px]"} font-bold text-[#8a8a8a] break-keep`}>{masked ? "조건은 깨면 드러납니다" : it.desc}</p>
        {isNumeric(it) && (
          <div className={`${dense ? "mt-[3px]" : "mt-1.5"} flex items-center gap-2`}>
            <Bar it={it} className="flex-1 max-w-[110px]" />
            <span className={`shrink-0 ${dense ? "text-[10.5px] leading-[13px]" : "text-[11px] leading-[14px]"} font-extrabold text-[#8a8a8a] tabular-nums`}>{progText(it, "/")}</span>
          </div>
        )}
      </div>
      <div className="shrink-0 flex flex-col items-end">
        {!masked && r.xp > 0 && <span className={`text-[11.5px] font-black tabular-nums leading-[15px] ${it.claimed ? "text-[#a3a3a3]" : "text-[#131313]"}`}>+{fmt(r.xp)} XP</span>}
        {!masked && r.point > 0 && <span className={`text-[11px] font-black tabular-nums leading-[14px] ${it.claimed ? "text-[#a3a3a3]" : "text-[#2b8c80]"}`}>+{fmt(r.point)} 빙옥</span>}
      </div>
      {(isClaimable(it) || it.claimed) && <span className="shrink-0 w-[52px] flex justify-end"><ClaimBtn it={it} claimLocked={claimLocked} busy={busy} onClaim={onClaim} /></span>}
    </div>
  );
};

const RING = "outline-none focus-visible:ring-2 focus-visible:ring-[#131313]";
const Skel = ({ className = "" }) => <span aria-hidden className={`block bg-[#f2f2f2] animate-pulse ${className}`}></span>;
// 화면 크기 — 진열장 줄 높이 · 메달 크기를 정한다(창 안 스크롤 없이 12줄이 다 들어가게)
const useView = () => {
  const [v, setV] = useState({ w: 1440, h: 900 });
  useEffect(() => {
    const on = () => setV({ w: window.innerWidth, h: window.innerHeight });
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return v;
};
// 📌 12/20 운영자 "간격이 너무 좁다" — 줄 높이 = (창 최대 높이 − 머리 − 위아래 여백) ÷ 줄 수(40~64).
//    메달 = 48 · 40 · 32 중 줄 위아래 틈 8 이상 · 창 폭(라벨 96 + 메달 칸 + 틈 10 + 상세 290)에 맞는 가장 큰 것
const SHOW_GAP = 10, SHOW_LABEL = 96, SHOW_ASIDE = 290;
const showcaseSize = (view, nRows, maxN) => {
  const compact = view.h < 760;
  const winH = Math.min(view.h - 24, view.h * 0.96);
  const rowH = Math.max(40, Math.min(64, Math.floor((winH - (compact ? 51 : 69) - (compact ? 12 : 28)) / Math.max(1, nRows))));
  const winW = Math.min(view.w - 48, 1040);
  const fitsW = (m) => SHOW_LABEL + maxN * (m + 8) + (maxN - 1) * SHOW_GAP + 52 + SHOW_ASIDE <= winW;
  const medal = [48, 40, 32].find((m) => rowH - m >= 8 && fitsW(m)) || 32;
  return { compact, rowH, medal };
};

// 📌 업적 창 — 2026-12-20 운영자 "겸사겸사 업적 UI도 바꾸자" → 「진열장으로 가」. 흰 판, 창 안 스크롤 없음.
//    PC(lg 이상): 머리(업적 · N / M · 모두 받기 · 닫기) → 왼쪽 진열장(분야 줄마다 메달 48px, 쉬움 → 극악) + 오른쪽 상세 칸(누른 메달).
//    폰 · 태블릿(lg 미만, sm 이상은 가운데 560 판): 아래 시트 — 머리 → 첫 화면(분야 12칸, 칸마다 내가 딴 가장 높은 단계 메달 · 하나도 없으면 첫 단계 흐리게)
//    → 칸을 누르면 그 분야 단계 목록(‹ 뒤로 · 오른쪽으로 밀면 뒤로). 두 화면 높이는 같다(시트가 안 들썩이게). 낮은 화면은 줄을 줄인다
//    📌 12/20 운영자 "가장 얻기 힘든 메달 모아져 있는 화면에서 누르면 세부 화면으로" → 분야 쪽 넘기기(‹ 레벨 5/9 › · 점 줄)에서 바꿈
//    줄 차례 · 메달 차례는 서버 목록(코드 표) 그대로 — 받기를 눌러도 자리가 안 움직인다
export default function AchievementsModal({ open, onClose, data, status = "idle", busy = "", onClaim, onClaimAll, onRetry, onTone }) {
  const items = useMemo(() => (Array.isArray(data?.items) ? data.items : []), [data]);
  const rows = useMemo(() => rowsOf(items), [items]);
  const [sel, setSel] = useState("");
  const [cat, setCat] = useState(""); // 폰: "" = 첫 화면(분야 12칸) · 분야 id = 그 분야 단계 목록
  const [wasOpen, setWasOpen] = useState(open);
  const view = useView();
  const { compact, rowH, medal } = showcaseSize(view, rows.length || 12, Math.max(7, ...rows.map((r) => r.items.length)));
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
  const { shown, leaving } = usePresence(open, 220);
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
  const claimLocked = !!data?.claimLocked;
  const claimableN = items.filter(isClaimable).length;
  const allOn = !claimLocked && !!onClaimAll && (busy === "all" || claimableN >= 2);
  const failed = !data && status === "fail";
  const cur = items.find((i) => i.key === sel) || null;
  const row = rows.find((r) => r.id === cat) || null;
  const pick = (k) => { if (k === sel) return; setSel(k); onTone?.(); };
  const enter = (id) => { setCat(id); onTone?.(); };
  const back = () => { setCat(""); onTone?.(); };
  // 폰 본문 높이 — 첫 화면 · 분야 목록이 같은 높이(시트가 들썩이지 않게): 뒤로 줄 48 + 가장 긴 분야 줄 수 × 줄 높이 + 아래 12
  // 📌 12/20 운영자 "간격 늘려라"(폰 단계 목록) — 줄 높이 = 시트가 쓸 수 있는 높이 ÷ 가장 긴 분야 줄 수(48~68), 메달은 위아래 틈 12 이상 남는 48 · 40 · 32
  const isSm = view.w >= 640;
  const winMax = isSm ? Math.min(view.h * 0.96, view.h - 24) : view.h * 0.92;
  const headH = isSm ? (compact ? 51 : 69) : 73;
  const pMaxN = Math.max(6, ...rows.map((r) => r.items.length));
  const pRowH = Math.max(48, Math.min(68, Math.floor((winMax - headH - 8 - 48 - 12) / pMaxN)));
  const pMedal = [48, 40, 32].find((m) => pRowH - m >= 12) || 32;
  const bodyH = 48 + pMaxN * pRowH + 12;
  const tileMedal = (bodyH - 24) / 4 >= 118 ? 72 : 48;
  const cntOf = (r) => `${r.items.filter((i) => i.unlocked).length}/${r.items.length}`;

  return (
    <div
      className={`fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-6${leaving ? " pointer-events-none" : ""}`}
      style={{ background: "rgba(10,10,10,0.55)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)", animation: leaving ? "lvBgOut .22s ease-in forwards" : undefined }}
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="업적"
        data-fit-big=""
        onClick={(e) => e.stopPropagation()}
        className="ach-pop relative w-full sm:w-[560px] lg:w-auto fold:w-auto sm:max-w-[1040px] max-h-[92dvh] sm:max-h-[min(96dvh,calc(100dvh-24px))] overflow-hidden rounded-t-2xl sm:rounded-2xl bg-white text-[#131313] shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)] flex flex-col"
        style={{ animation: leaving ? (typeof window !== "undefined" && window.matchMedia?.("(max-width: 639.98px)").matches ? OUT_DOWN : OUT_ANIM) : "achIn .32s cubic-bezier(0.16,1,0.3,1)" }}
      >
        <style>{ACH_CSS}</style>

        {/* 모바일 바텀시트 손잡이 */}
        <div aria-hidden className="sm:hidden shrink-0 flex justify-center pt-2.5"><span className="w-10 h-1 rounded-full bg-[#d0d0d0]"></span></div>

        {/* 머리 — 업적 · N / M · 모두 받기 · 닫기 */}
        <div className={`shrink-0 flex items-center gap-2.5 px-[18px] sm:px-[22px] pt-3 pb-3 border-b border-[#131313] ${compact ? "sm:pt-2 sm:pb-2" : "sm:pt-[18px] sm:pb-4"}`}>
          <h3 className="text-[18px] font-black tracking-tight leading-none">업적</h3>
          <span className="text-[14px] font-extrabold text-[#a3a3a3] tabular-nums whitespace-nowrap">{data ? `${fmt(unlocked)} / ${fmt(total)}` : "— / —"}</span>
          <span className="ml-auto"></span>
          {allOn && (
            <button
              type="button"
              onClick={onClaimAll}
              disabled={!!busy}
              className="relative h-8 px-3.5 rounded-full bg-[#e91e3f] enabled:hover:bg-[#d01634] text-white text-[12px] font-black whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f] focus-visible:ring-offset-2 disabled:opacity-60"
            >
              <span className={busy === "all" ? "invisible" : undefined}>모두 받기 <b className="tabular-nums">{claimableN}</b></span>
              {busy === "all" && <span className="absolute inset-0 flex items-center justify-center">…</span>}
            </button>
          )}
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className={`shrink-0 w-[34px] h-[34px] rounded-full border border-[#a3a3a3] text-[#131313] hover:bg-[#f2f2f2] transition-colors flex items-center justify-center ${RING}`}
          >
            <svg aria-hidden viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2"><path d={ICON_PATHS.close} strokeLinecap="round" /></svg>
          </button>
        </div>

        {failed ? (
          <div className="h-[360px] flex flex-col items-center justify-center">
            <p className="text-[13px] font-bold text-[#5a5a5a]">불러오지 못했습니다</p>
            <button
              type="button"
              onClick={() => { onTone?.(); onRetry?.(); }}
              className={`mt-4 h-8 px-4 rounded-full border border-[#a3a3a3] text-[12px] font-extrabold text-[#131313] hover:bg-[#f2f2f2] transition-colors ${RING}`}
            >
              다시
            </button>
          </div>
        ) : (
          <>
            {/* ═══ PC — 진열장 + 상세 칸 ═══ */}
            <div className="hidden lg:flex fold:flex fold:flex-1 fold:justify-center">
              <div className={`px-[26px] ${compact ? "py-1.5" : "py-3.5"}`}>
                {!data
                  ? Array.from({ length: 12 }, (_, r) => (
                      <div key={r} className="flex items-center" style={{ height: rowH }}>
                        <Skel className="w-14 h-3.5 mr-8" />
                        <div className="flex" style={{ gap: SHOW_GAP }}>{Array.from({ length: 7 }, (_, i) => <span key={i} className="rounded-full bg-[#f2f2f2]" style={{ width: medal, height: medal, margin: 4 }}></span>)}</div>
                      </div>
                    ))
                  : rows.map((r) => (
                      <div key={r.id} className="flex items-center" style={{ height: rowH }}>
                        <div className="shrink-0 flex items-baseline gap-1.5 whitespace-nowrap" style={{ width: SHOW_LABEL }}>
                          <span className="text-[13px] font-black text-[#131313]">{r.label}</span>
                          <span className="text-[11px] font-extrabold text-[#a3a3a3] tabular-nums">{cntOf(r)}</span>
                        </div>
                        <div className="flex items-center" style={{ gap: SHOW_GAP }}>
                          {r.items.map((it) => {
                            const on = it.key === sel;
                            return (
                              <button
                                key={it.key}
                                type="button"
                                aria-pressed={on}
                                aria-label={it.title}
                                onClick={() => pick(it.key)}
                                className={`ach-slot rounded-lg flex items-center justify-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#131313] ${on ? "bg-[#ececec]" : "hover:bg-[#f5f5f5]"}`}
                                style={{ width: medal + 8, height: Math.min(medal + 8, rowH) }}
                              >
                                <AchArt it={it} size={medal} dot={isClaimable(it)} />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
              </div>
              <aside className={`shrink-0 border-l border-[#ededed] px-[26px] ${compact ? "pt-5 pb-4" : "pt-8 pb-6"}`} style={{ width: SHOW_ASIDE }}>
                {data ? <Detail it={cur} claimLocked={claimLocked} busy={busy} onClaim={onClaim} /> : (
                  <div aria-hidden className="flex flex-col items-center">
                    <span className="w-[76px] h-[76px] rounded-full bg-[#f2f2f2] animate-pulse"></span>
                    <Skel className="mt-6 h-5 w-32" />
                    <Skel className="mt-3 h-3.5 w-40" />
                  </div>
                )}
              </aside>
            </div>

            {/* ═══ 폰 · 태블릿 — 첫 화면(분야 12칸 · 내 최고 메달) → 누르면 그 분야 단계 목록 ═══ */}
            <div
              className="lg:hidden fold:hidden"
              style={{ height: bodyH, paddingBottom: "env(safe-area-inset-bottom)", boxSizing: "content-box" }}
              onTouchStart={(e) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY }; }}
              onTouchEnd={(e) => {
                const st = touch.current; touch.current = null;
                if (!st || !row) return;
                const t = e.changedTouches[0], dx = t.clientX - st.x, dy = t.clientY - st.y;
                if (dx > 56 && dx > Math.abs(dy) * 1.4) back();
              }}
            >
              {!row ? (
                <div key="home" className="ach-home h-full grid grid-cols-3 grid-rows-4 px-[12px] py-3">
                  {!data
                    ? Array.from({ length: 12 }, (_, i) => (
                        <div key={i} aria-hidden className="flex flex-col items-center justify-center">
                          <span className="rounded-full bg-[#f2f2f2] animate-pulse" style={{ width: tileMedal - 12, height: tileMedal - 12 }}></span>
                          <Skel className="mt-3 h-3 w-12" />
                        </div>
                      ))
                    : rows.map((r) => {
                        const b = bestOf(r);
                        const has = r.items.some((i) => i.unlocked);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => enter(r.id)}
                            aria-label={`${r.label} ${cntOf(r)}`}
                            className={`rounded-2xl flex flex-col items-center justify-center active:bg-[#f5f5f5] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#131313]`}
                          >
                            <AchArt it={b} size={tileMedal} dot={r.items.some(isClaimable)} />
                            <span className={`mt-2 text-[13px] font-black leading-[17px] whitespace-nowrap ${has ? "text-[#131313]" : "text-[#a3a3a3]"}`}>{r.label}</span>
                            <span className="mt-0.5 text-[11px] font-extrabold leading-[14px] text-[#a3a3a3] tabular-nums">{cntOf(r)}</span>
                          </button>
                        );
                      })}
                </div>
              ) : (
                <div key={row.id} className="ach-page h-full flex flex-col">
                  <div className="shrink-0 h-12 flex items-center gap-1 px-[8px]">
                    <button type="button" aria-label="뒤로" onClick={back} className={`w-10 h-10 rounded-full flex items-center justify-center text-[#131313] active:bg-[#f2f2f2] ${RING}`}>
                      <svg aria-hidden viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                    <span className="text-[15px] font-black text-[#131313] whitespace-nowrap">{row.label}</span>
                    <span className="text-[12px] font-extrabold text-[#a3a3a3] tabular-nums">{cntOf(row)}</span>
                  </div>
                  <div className="px-[18px]">
                    {row.items.map((it) => <PhoneRow key={it.key} it={it} claimLocked={claimLocked} busy={busy} onClaim={onClaim} rowH={pRowH} medal={pMedal} />)}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// 📌 달성 알림 — 토스트 자리(오른쪽 아래, 레벨 페이지 흰 바탕 위)에 흰 카드 하나. 누르면 업적 창. 6초 뒤 저절로 사라진다(훅)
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
      aria-label={`업적 달성 · ${notice.title}`}
      className={`pointer-events-auto w-[300px] max-w-[calc(100vw-32px)] flex items-center gap-3 p-3 pr-4 rounded-2xl bg-white border border-[#ededed] text-left text-[#131313] shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)] hover:border-[#a3a3a3] transition-colors ${RING}`}
      style={{ animation: "achNoteIn .45s cubic-bezier(0.16,1,0.3,1)" }}
    >
      <AchArt it={it} size={48} />
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-black tracking-[0.06em] text-[#e91e3f]">업적 달성</span>
        <span className="mt-1 flex items-baseline gap-1.5 min-w-0">
          <span className="min-w-0 truncate text-[13px] font-black text-[#131313]">{notice.title}</span>
          {notice.more > 0 && <span className="shrink-0 text-[11px] font-bold text-[#8a8a8a] tabular-nums">외 {notice.more}개</span>}
        </span>
      </span>
    </button>
    </>
  );
}

const ACH_CSS = `
@keyframes achIn { from { opacity: 0; transform: translateY(16px) scale(0.985); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes lvBgOut { to { background-color: transparent; -webkit-backdrop-filter: blur(0); backdrop-filter: blur(0); } }
@keyframes achFade { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
@keyframes achSlide { from { opacity: 0; transform: translateX(28px); } to { opacity: 1; transform: none; } }
@keyframes achBack { from { opacity: 0; transform: translateX(-20px); } to { opacity: 1; transform: none; } }
.ach-detail { animation: achFade .22s cubic-bezier(0.16,1,0.3,1); }
.ach-page { animation: achSlide .26s cubic-bezier(0.16,1,0.3,1); }
.ach-home { animation: achBack .24s cubic-bezier(0.16,1,0.3,1); }
@media (prefers-reduced-motion: reduce) { .ach-pop, .ach-detail, .ach-page, .ach-home { animation: none !important; } }
`;
const NOTE_CSS = `
@keyframes achNoteIn { 0% { opacity: 0; transform: translateY(-14px) scale(0.96); } 60% { opacity: 1; } 100% { opacity: 1; transform: translateY(0) scale(1); } }
@media (prefers-reduced-motion: reduce) { [aria-label^="업적 달성"] { animation: none !important; } }
`;
