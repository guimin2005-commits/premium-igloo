"use client";

// 📌 2026-11-15 관리 › 운영 › 음성채널 — 운영자 "음성 채널 생성과 관련 된건 … 왼쪽 탭" · "음성방 말고 음성채널" · "다양한 기능 추가" · 제재는 관리 › 제재로 옮김(2026-12-24) ·
//    "이 카드 섹션 디자인 좀 안쓰면 안되낭"(상자는 목록 표만) · 아이디어 열 가지 "다 넣어봐" · "바로바로 피드백 오게"
//    봇 bot/src/features/voiceRooms.js(TempVoice 대신 채널을 만든다) · API app/api/admin/voice-channels · 설정은 /api/bot-settings PATCH(voiceRoom* 칸)
//    탭(주소 ?tab=): 지금 열린 채널(숫자 · 번호 순 목록 · 디스코드 바로가기 · 줄 누르면 상세 칸 — 사람 · 기록 · 운영진 조치) · 기록(30일) · 통계 ·
//      권한 상품 · 설정(만들기 채널 여러 개 · 빈 채널 지우기 · 금칙어 · 자동 생성 금지)
//    📌 2026-12-24 채널 · 기록을 알림 발송과 같은 틀로(운영자 "알림 발송 시안처럼 다른 관리자 페이지 수정해") — 표 → 줄, 채널 상세는 옆에 붙는 칸(‹ › 넘기기), 기록은 날마다 묶고 종류 · 기간 거르기
//    봇은 10초마다 상태 신호(VoiceRoomStatus)를 남긴다 — 머리 칩(봇 연결됨 · 응답 없음), 설정 저장 뒤 「봇에 반영됨」을 기다려 알린다
//    운영진 조치는 봇이 5초마다 집어 처리한다 — 누른 뒤 결과가 올 때까지 기다렸다가 알린다

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Dropdown from "../../components/Dropdown";
import {
  AdminPage, AdminTabs, Toolbar, Segmented, StatusChip, EmptyRow, DetailPane, Btn, ConfirmDialog, DefRow,
  SetRow, Toggle, SaveBar, inputClass, useAdminGuard, useToast, sfxTick,
} from "../ui";
import { DayBar, ListBar, ListBody, ListEmpty, ListRow, ListSearch, ListSkeleton, MoreRow, PaneLabel, PeriodMenu, PillMenu, WRAP, daysOf, hm, msOf, navOf, periodSpan, useTail, type PeriodV } from "../listParts";

type Person = { id: string; name: string; since: string | null };
type Room = {
  channelId: string; num: number; name: string; ownerId: string; ownerName: string; people: Person[]; limit: number;
  locked: boolean; hidden: boolean; createdAt: string | null; guildId: string; hubId: string;
};
type Action = { id: string; channelId: string; action: string; value: string; by: string; createdAt: string | null; done: boolean; ok: boolean; message: string };
type Log = { id: string; channelId: string; num: number; name: string; kind: string; by: string; userId: string; userName: string; detail: string; at: string | null };
type AccessGroup = { key: string; label: string; items: { id: string; name: string; visible: boolean; boosterPerk: boolean; products: { id: string; name: string; price: number; active: boolean; bundle: boolean }[] }[] };
type Hub = { hubId: string; baseName: string; limit: number };
type Settings = {
  voiceRoomOn: boolean; voiceRoomHubs: Hub[]; voiceRoomBannedWords: string[]; voiceRoomDeleteDelaySec: number;
  voiceRoomWordHits: number; voiceRoomWordBanDays: number; voiceRoomWarnHits: number; voiceRoomWarnBanDays: number;
};
type Channel = { id: string; name: string; type: string; parentId: string | null; parentName: string | null };
type Status = { alive: boolean; beatAt: string | null; on: boolean; rooms: number; hubs: { hubId: string; name: string; found: boolean }[]; synced: boolean; savedAt: string | null };
type Stats = { days: number; total: number; closed: number; avgMin: number | null; blocked: number; autoBans: number; byDay: { day: string; n: number }[]; byHour: number[]; top: { userId: string; name: string; n: number }[] };

const TABS = [
  { id: "open", short: "지금 열린 채널" },
  { id: "logs", short: "기록" },
  { id: "stats", short: "통계" },
  { id: "access", short: "권한 상품" },
  { id: "settings", short: "설정" },
];
const tabOf = (v: string | null) => (TABS.some((t) => t.id === v) ? (v as string) : "open");
const PREFIX = "🎧┆";
const BASE = "VOICE #{번호}";
const KIND_L: Record<string, string> = {
  create: "만듦", close: "닫힘", rename: "이름 바꿈", limit: "인원 정함", lock: "잠금", unlock: "잠금 풀림",
  hide: "숨김", unhide: "숨김 풀림", owner: "방장 바뀜", memberAdd: "멤버 추가", memberRemove: "멤버 뺌", blocked: "생성 막힘", joinBlocked: "입장 막힘", bannedName: "금칙어 시도", autoBan: "자동 금지",
};
const BAD_KINDS = new Set(["blocked", "joinBlocked", "bannedName", "autoBan"]);
const kindCls = (k: string) => (BAD_KINDS.has(k) ? "text-[#d01634]" : k === "create" ? "text-[#0a7d4b]" : k === "close" ? "text-[#5a5a5a]" : "text-[#1f6fb2]");
const LOG_STEP = 60; // 기록은 이만큼씩 이어 그린다
const BY_L: Record<string, string> = { owner: "방장", auto: "봇", admin: "운영진" };
const DELAYS = [{ v: "0", l: "바로" }, { v: "30", l: "30초 뒤" }, { v: "60", l: "1분 뒤" }, { v: "180", l: "3분 뒤" }];
const STAT_DAYS = [{ v: "7", l: "7일" }, { v: "30", l: "30일" }];
const MAX_HUBS = 5;
const META = "text-[12px] text-[#8a8a8a]";
const NUM = "text-[28px] font-black tracking-[-0.02em] tabular-nums leading-none";
const DD = "!px-3 !py-2 min-h-10 !text-[14px] !border-[#a3a3a3]";

const kst = (iso: string | null) => {
  if (!iso) return "";
  const k = new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString();
  return `${k.slice(5, 7)}.${k.slice(8, 10)} ${k.slice(11, 16)}`;
};
const ago = (iso: string | null, now: number) => {
  if (!iso) return "";
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return "방금";
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}시간${m % 60 ? ` ${m % 60}분` : ""}` : `${Math.floor(h / 24)}일`;
};
const minText = (m: number | null) => (m == null ? "-" : m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ""}`);
const stateOf = (r: Room) => (r.hidden ? "숨김" : r.locked ? "잠김" : "열림");
const stateCls = (r: Room) => (r.hidden ? "text-[#d01634]" : r.locked ? "text-[#b45309]" : "text-[#0a7d4b]");
const headOf = (r: Room) => `${r.people.length}${r.limit ? ` / ${r.limit}` : ""}명`;
const roomTitle = (r: Room) => r.name || `${PREFIX}VOICE #${r.num}`;
const discordUrl = (r: Room) => (r.guildId ? `https://discord.com/channels/${r.guildId}/${r.channelId}` : "");
const settingsOf = (s: any): Settings => ({
  voiceRoomOn: s?.voiceRoomOn === true,
  voiceRoomHubs: Array.isArray(s?.voiceRoomHubs) && s.voiceRoomHubs.length
    ? s.voiceRoomHubs.map((h: any) => ({ hubId: String(h?.hubId || ""), baseName: String(h?.baseName || BASE), limit: Number(h?.limit) || 0 }))
    : s?.voiceRoomHubId ? [{ hubId: String(s.voiceRoomHubId), baseName: String(s.voiceRoomBaseName || BASE), limit: Number(s.voiceRoomDefaultLimit) || 0 }] : [],
  voiceRoomBannedWords: Array.isArray(s?.voiceRoomBannedWords) ? s.voiceRoomBannedWords.map(String) : [],
  voiceRoomDeleteDelaySec: Number(s?.voiceRoomDeleteDelaySec) || 0,
  voiceRoomWordHits: s?.voiceRoomWordHits == null ? 3 : Number(s.voiceRoomWordHits) || 0,
  voiceRoomWordBanDays: Number(s?.voiceRoomWordBanDays) || 1,
  voiceRoomWarnHits: s?.voiceRoomWarnHits == null ? 3 : Number(s.voiceRoomWarnHits) || 0,
  voiceRoomWarnBanDays: Number(s?.voiceRoomWarnBanDays) || 7,
});
const wordsOf = (text: string) => [...new Set(text.split(/\r?\n/).map((w) => w.trim()).filter(Boolean))];
const clampInt = (v: string, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.floor(Number(v) || 0)));

async function getJson(url: string) {
  const r = await fetch(url, { cache: "no-store" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d?.success === false) throw new Error(d?.message || "불러오지 못했습니다.");
  return d.data;
}
async function postJson(url: string, body: unknown, method = "POST") {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d?.success === false) throw new Error(d?.message || "처리하지 못했습니다.");
  return d.data;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function AdminVoiceChannelsPage() {
  const { isAdmin, gate } = useAdminGuard();
  const { toast, toastEl } = useToast();
  const sp = useSearchParams();
  const tab = tabOf(sp.get("tab"));
  const [now, setNow] = useState(() => Date.now());

  // ── 봇 상태(머리 칩) — 10초마다 ──
  const [status, setStatus] = useState<Status | null>(null);
  const loadStatus = useCallback(async () => { try { setStatus(await getJson("/api/admin/voice-channels?view=status")); } catch { /* 칩만 비운다 */ } }, []);
  useEffect(() => {
    if (!isAdmin) return;
    loadStatus();
    const t = setInterval(loadStatus, 10000);
    return () => clearInterval(t);
  }, [isAdmin, loadStatus]);

  // ── 설정 ──
  const [saved, setSaved] = useState<Settings | null>(null);
  const [form, setForm] = useState<Settings | null>(null);
  const [wordsText, setWordsText] = useState("");
  const [saving, setSaving] = useState(false);
  const [channels, setChannels] = useState<Channel[]>([]);
  const loadSettings = useCallback(async () => {
    try {
      const s = settingsOf(await getJson("/api/bot-settings"));
      setSaved(s); setForm(s); setWordsText(s.voiceRoomBannedWords.join("\n"));
    } catch (e) { toast(e instanceof Error ? e.message : "불러오지 못했습니다.", true); }
  }, [toast]);
  useEffect(() => { if (isAdmin) loadSettings(); }, [isAdmin, loadSettings]);
  useEffect(() => {
    if (!isAdmin || channels.length) return;
    fetch("/api/discord-channels", { cache: "no-store" }).then((r) => r.json()).then((d) => setChannels(Array.isArray(d?.data) ? d.data : [])).catch(() => {});
  }, [isAdmin, channels.length]);

  // ── 지금 열린 채널 — 5초마다(이름 · 인원 · 사람 바뀜이 바로 보이게) ──
  const [open, setOpen] = useState<{ rooms: Room[]; stats: { open: number; people: number; todayCreated: number }; pending: Action[] } | null>(null);
  const [openFailed, setOpenFailed] = useState(false);
  const loadOpen = useCallback(async () => {
    try {
      const d = await getJson("/api/admin/voice-channels?view=open");
      setOpen(d); if (d.status) setStatus(d.status); setOpenFailed(false); setNow(Date.now());
    } catch { setOpenFailed(true); }
  }, []);
  useEffect(() => {
    if (!isAdmin || tab !== "open") return;
    loadOpen();
    const t = setInterval(() => { if (document.visibilityState === "visible") loadOpen(); }, 5000);
    return () => clearInterval(t);
  }, [isAdmin, tab, loadOpen]);

  const [pick, setPick] = useState<string | null>(null);
  const [pane, setPane] = useState<{ channelId: string; room: Room | null; logs: Log[]; pending: Action[] } | null>(null);
  const loadPane = useCallback(async (channelId: string) => {
    try { setPane({ channelId, ...(await getJson(`/api/admin/voice-channels?view=room&channelId=${channelId}`)) }); }
    catch { setPane({ channelId, room: null, logs: [], pending: [] }); }
  }, []);
  useEffect(() => { if (pick) loadPane(pick); else setPane(null); }, [pick, loadPane]);
  useEffect(() => { if (pick && open) loadPane(pick); }, [open, pick, loadPane]); // 목록이 새로 오면 상세도
  const pickRoom = open?.rooms.find((r) => r.channelId === pick) || (pane?.channelId === pick ? pane?.room : null) || null;
  const [ownerTo, setOwnerTo] = useState("");
  const [limitTo, setLimitTo] = useState("");
  useEffect(() => { setOwnerTo(""); setLimitTo(pickRoom ? String(pickRoom.limit) : ""); }, [pick]); // eslint-disable-line react-hooks/exhaustive-deps

  // 운영진 조치 — 보내고 봇 처리(최대 30초)를 기다렸다 알린다. 닫기만 확인 창
  const [ask, setAsk] = useState<Room | null>(null);
  const [busy, setBusy] = useState(false);
  const runAct = async (room: Room, action: string, value?: string) => {
    setBusy(true);
    try {
      const a: Action = await postJson("/api/admin/voice-channels", { op: "action", channelId: room.channelId, action, value });
      toast("봇에 보냈습니다.", false, { sound: false });
      let res: Action = a;
      for (let i = 0; i < 20 && !res.done; i++) {
        await wait(1500);
        res = await getJson(`/api/admin/voice-channels?view=action&id=${a.id}`);
      }
      if (!res.done) toast("봇이 아직 처리하지 않았습니다. 봇 상태를 확인해 주세요.", true);
      else toast(res.message || (res.ok ? "처리했습니다." : "처리하지 못했습니다."), !res.ok);
      if (res.done && res.ok && action === "close") setPick(null);
      await loadOpen();
    } catch (e) {
      toast(e instanceof Error ? e.message : "처리하지 못했습니다.", true);
    } finally { setBusy(false); }
  };

  // ── 기록 ──
  const [logs, setLogs] = useState<Log[] | null>(null);
  const [logQ, setLogQ] = useState("");
  const [logKind, setLogKind] = useState("");
  const [logSpan, setLogSpan] = useState<PeriodV>("all");
  const [logN, setLogN] = useState(LOG_STEP);
  useEffect(() => {
    if (!isAdmin || tab !== "logs") return;
    const t = setTimeout(() => {
      getJson(`/api/admin/voice-channels?view=logs${logQ.trim() ? `&q=${encodeURIComponent(logQ.trim())}` : ""}`)
        .then((d) => setLogs(d.logs)).catch(() => setLogs([]));
    }, logQ ? 300 : 0);
    return () => clearTimeout(t);
  }, [isAdmin, tab, logQ]);

  // ── 통계 ──
  const [statDays, setStatDays] = useState("7");
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    if (!isAdmin || tab !== "stats") return;
    setStats(null);
    getJson(`/api/admin/voice-channels?view=stats&days=${statDays}`).then(setStats).catch(() => setStats({ days: Number(statDays), total: 0, closed: 0, avgMin: null, blocked: 0, autoBans: 0, byDay: [], byHour: Array(24).fill(0), top: [] }));
  }, [isAdmin, tab, statDays]);

  // ── 권한 상품 ──
  const [access, setAccess] = useState<AccessGroup[] | null>(null);
  useEffect(() => {
    if (!isAdmin || tab !== "access") return;
    getJson("/api/admin/voice-channels?view=access").then((d) => setAccess(d.groups)).catch(() => setAccess([]));
  }, [isAdmin, tab]);

  // ── 설정 저장 — 저장 뒤 봇이 읽었는지(상태 신호 synced)를 30초까지 기다려 알린다 ──
  const draft: Settings | null = form ? { ...form, voiceRoomBannedWords: wordsOf(wordsText) } : null;
  const KEYS: (keyof Settings)[] = ["voiceRoomOn", "voiceRoomHubs", "voiceRoomDeleteDelaySec", "voiceRoomBannedWords", "voiceRoomWordHits", "voiceRoomWordBanDays", "voiceRoomWarnHits", "voiceRoomWarnBanDays"];
  const LABEL: Record<keyof Settings, string> = {
    voiceRoomOn: "사용", voiceRoomHubs: "만들기 채널", voiceRoomDeleteDelaySec: "빈 채널 지우기", voiceRoomBannedWords: "금칙어",
    voiceRoomWordHits: "금칙어 자동 금지", voiceRoomWordBanDays: "금칙어 자동 금지 기간", voiceRoomWarnHits: "경고 자동 금지", voiceRoomWarnBanDays: "경고 자동 금지 기간",
  };
  const changed = (k: keyof Settings) => !!saved && !!draft && JSON.stringify(draft[k]) !== JSON.stringify(saved[k]);
  const dirtyKeys = KEYS.filter(changed);
  const hubErr = (() => {
    if (!draft) return "";
    const hs = draft.voiceRoomHubs;
    if (hs.some((h) => !h.hubId)) return "만들기 채널을 골라 주세요.";
    if (new Set(hs.map((h) => h.hubId)).size !== hs.length) return "같은 만들기 채널이 두 번 들어 있습니다.";
    if (hs.some((h) => (h.baseName.match(/\{번호\}/g) || []).length !== 1)) return "기본 이름에 {번호}를 한 번 넣어 주세요.";
    if (new Set(hs.map((h) => h.baseName.trim())).size !== hs.length) return "만들기 채널마다 기본 이름을 다르게 해 주세요.";
    return "";
  })();
  const setHub = (i: number, patch: Partial<Hub>) => form && setForm({ ...form, voiceRoomHubs: form.voiceRoomHubs.map((h, j) => (j === i ? { ...h, ...patch } : h)) });
  const saveSettings = async () => {
    if (!draft) return;
    if (hubErr) return toast(hubErr, true);
    setSaving(true);
    try {
      const body: Record<string, unknown> = {};
      for (const k of dirtyKeys) body[k] = draft[k];
      if (dirtyKeys.includes("voiceRoomHubs")) body.voiceRoomHubId = draft.voiceRoomHubs[0]?.hubId || ""; // 옛 한 칸도 첫 만들기 채널로
      await postJson("/api/bot-settings", body, "PATCH");
      await loadSettings();
      toast("저장했습니다. 봇 반영을 기다립니다…", false, { sound: false });
      let st: Status | null = null;
      for (let i = 0; i < 15; i++) {
        await wait(2000);
        st = await getJson("/api/admin/voice-channels?view=status").catch(() => null);
        if (st) setStatus(st);
        if (st?.synced) break;
      }
      if (st?.synced) toast("봇에 반영됐습니다.");
      else toast(st?.alive ? "봇이 아직 새 설정을 읽지 않았습니다." : "봇이 응답하지 않습니다. 봇이 음성채널 기능을 가진 판으로 돌고 있는지 확인해 주세요.", true);
    } catch (e) { toast(e instanceof Error ? e.message : "저장하지 못했습니다.", true); }
    finally { setSaving(false); }
  };
  const resetSettings = () => { if (saved) { setForm(saved); setWordsText(saved.voiceRoomBannedWords.join("\n")); } };
  const voiceOptions = useMemo(
    () => channels.filter((c) => c.type === "voice").map((c) => ({ value: c.id, label: `🔊 ${c.name}`, hint: c.parentName || "", indent: !!c.parentId })),
    [channels],
  );
  const chName = (id: string) => channels.find((c) => c.id === id)?.name || "";

  // ── 줄 ──
  const roomRow = (r: Room) => (
    <ListRow key={r.channelId} on={pick === r.channelId} onOpen={() => { sfxTick(); setPick(r.channelId); }}>
      <span className="w-8 shrink-0 text-[14px] font-black tabular-nums text-[#5a5a5a]">{r.num}</span>
      <div className="min-w-0 flex-1">
        <p className={`text-[14px] font-extrabold leading-normal ${WRAP}`}>{roomTitle(r)}</p>
        <p className="@2xl:hidden mt-0.5 flex flex-wrap items-baseline gap-x-2 text-[13px] font-bold text-[#5a5a5a] tabular-nums">
          <b className={`font-black ${stateCls(r)}`}>{stateOf(r)}</b><span className={WRAP}>{r.ownerName || "방장 없음"}</span><span>{headOf(r)}</span><span>{ago(r.createdAt, now)}</span>
        </p>
      </div>
      <span className={`hidden @2xl:block w-[132px] shrink-0 text-[13px] font-extrabold leading-normal ${WRAP}`}>{r.ownerName || "방장 없음"}</span>
      <span className="hidden @2xl:block w-[76px] shrink-0 text-right text-[13px] font-extrabold tabular-nums">{headOf(r)}</span>
      <span className={`hidden @2xl:block w-10 shrink-0 text-right text-[12px] font-black ${stateCls(r)}`}>{stateOf(r)}</span>
      <span className="hidden @2xl:block w-[92px] shrink-0 text-right text-[12px] font-bold text-[#8a8a8a] tabular-nums">{ago(r.createdAt, now)}</span>
    </ListRow>
  );
  const logRow = (l: Log) => {
    const room = l.channelId ? l.name || `#${l.num}` : "만들기 채널";
    const who = `${BY_L[l.by] || l.by}${l.userName ? ` ${l.userName}` : ""}`;
    return (
      <ListRow key={l.id}>
        <span className="hidden @2xl:block w-10 shrink-0 text-[12px] font-bold text-[#8a8a8a] tabular-nums">{l.at ? hm(l.at) : ""}</span>
        <span className={`hidden @2xl:block w-[76px] shrink-0 text-[13px] font-black ${kindCls(l.kind)}`}>{KIND_L[l.kind] || l.kind}</span>
        <div className="min-w-0 flex-1">
          <p className="@2xl:hidden mb-0.5 flex flex-wrap items-baseline gap-x-2 text-[12px] font-bold text-[#8a8a8a] tabular-nums"><b className={`text-[13px] font-black ${kindCls(l.kind)}`}>{KIND_L[l.kind] || l.kind}</b><span>{l.at ? hm(l.at) : ""}</span></p>
          <p className={`text-[14px] font-extrabold leading-normal ${WRAP} ${l.channelId ? "" : "text-[#5a5a5a]"}`}>{room}</p>
          {l.detail && <p className={`mt-0.5 text-[13px] font-bold leading-normal text-[#5a5a5a] ${WRAP}`}>{l.detail}</p>}
          <p className={`@2xl:hidden mt-0.5 text-[13px] font-bold text-[#5a5a5a] ${WRAP}`}>{who}</p>
        </div>
        <span className={`hidden @2xl:block w-[168px] shrink-0 text-right text-[13px] font-bold leading-normal text-[#5a5a5a] ${WRAP}`}>{who}</span>
      </ListRow>
    );
  };
  const span = periodSpan(logSpan);
  const logPool = (logs || []).filter((l) => (!span.since || msOf(l.at) >= msOf(span.since)) && (!span.until || msOf(l.at) < msOf(span.until)));
  const logList = logKind ? logPool.filter((l) => l.kind === logKind) : logPool;
  const logMore = () => setLogN((v) => Math.min(v + LOG_STEP, logList.length));
  const logTail = useTail(tab === "logs" && logN < logList.length, logMore, logN);
  const refilter = (go: () => void) => { setLogN(LOG_STEP); go(); };
  if (gate) return gate;  if (gate) return gate;
  const cur = pane && pane.channelId === pick ? pane : null; // 앞 채널 값이 잠깐 보이지 않게
  const pend = (a: string) => !!cur?.pending?.some((p) => p.action === a);
  const statusChip = !status ? null : !status.alive
    ? <StatusChip tone="bad">봇 응답 없음</StatusChip>
    : <StatusChip tone="ok">봇 연결됨</StatusChip>;
  const dayMax = Math.max(1, ...(stats?.byDay || []).map((d) => d.n));
  const hourMax = Math.max(1, ...(stats?.byHour || []));

  return (
    <AdminPage
      section="운영"
      title="음성채널"
      actions={saved ? (
        <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1">
          <StatusChip tone={saved.voiceRoomOn ? "ok" : "neutral"}>{saved.voiceRoomOn ? "사용 중" : "사용 안 함"}</StatusChip>
          {statusChip}
        </span>
      ) : null}
      tabs={<AdminTabs tabs={TABS} current={tab} hrefOf={(id) => (id === "open" ? "/admin/voice-channels" : `/admin/voice-channels?tab=${id}`)} />}
      footer={tab === "settings" ? (
        <SaveBar float dirty={dirtyKeys.length > 0} changes={dirtyKeys.map((k) => LABEL[k])} onSave={saveSettings} onReset={resetSettings} saving={saving} />
      ) : undefined}
    >
      {/* 📌 상자는 목록 표만 — 숫자 · 묶음은 흰 바탕에 글자 크기 · 헤어라인(운영자 "이 카드 섹션 디자인 좀 안쓰면 안되낭") */}
      {tab === "open" && (
        <div>
          <div className="grid grid-cols-3 gap-4 pb-5 border-b border-[#ededed]">
            {[["열린 채널", open?.stats.open], ["들어와 있는 사람", open?.stats.people], ["오늘 만든 채널", open?.stats.todayCreated]].map(([l, v]) => (
              <div key={String(l)} className="flex min-w-0 flex-col justify-between">
                <p className="text-[12px] font-bold text-[#5a5a5a] break-keep">{l}</p>
                <p className={`mt-1.5 ${NUM}`}>{v ?? "-"}</p>
              </div>
            ))}
          </div>
          {!open ? (openFailed ? <ListEmpty>채널을 불러오지 못했습니다.</ListEmpty> : <ListSkeleton />) : !open.rooms.length ? <ListEmpty>열린 채널이 없습니다.</ListEmpty> : (
            <ListBody paneOpen={!!pick}>{open.rooms.map(roomRow)}</ListBody>
          )}
        </div>
      )}

      {tab === "logs" && (
        <>
          <ListBar>
            <ListSearch value={logQ} onChange={(v) => refilter(() => setLogQ(v))} placeholder="채널 또는 사람" />
            <PillMenu name="종류" value={logKind} onChange={(v) => refilter(() => setLogKind(v))}
              options={[{ v: "", l: "전체" }, ...Object.keys(KIND_L).map((k) => ({ v: k, l: KIND_L[k], n: logPool.filter((l) => l.kind === k).length })).filter((o) => o.n || o.v === logKind)]} />
            <PeriodMenu value={logSpan} onChange={(v) => { sfxTick(); refilter(() => setLogSpan(v)); }} />
          </ListBar>
          {!logs ? <ListSkeleton /> : !logList.length ? <ListEmpty>{logQ.trim() || logKind || logSpan !== "all" ? "검색 결과가 없습니다." : "기록이 없습니다."}</ListEmpty> : (
            <ListBody>
              {daysOf(logList.slice(0, logN), (l) => l.at || "").map((d) => <section key={d.day}><DayBar title={d.head} sum={`${logList.filter((l) => l.at && d.day === new Date(msOf(l.at) + 9 * 3600e3).toISOString().slice(0, 10)).length}건`} />{d.items.map(logRow)}</section>)}
            </ListBody>
          )}
          {logN < logList.length ? <MoreRow tail={logTail} busy={false} onMore={logMore} /> : <p className={`mt-4 px-2 ${META}`}>최근 300줄, 30일 보관</p>}
        </>
      )}

      {tab === "stats" && (
        <div className="space-y-7">
          <Toolbar><Segmented options={STAT_DAYS} value={statDays} onChange={setStatDays} /></Toolbar>
          {!stats ? <EmptyRow>불러오는 중…</EmptyRow> : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pb-5 border-b border-[#ededed]">
                {[["만든 채널", String(stats.total)], ["평균 이용 시간", minText(stats.avgMin)], ["막힌 입장", String(stats.blocked)], ["자동 금지", String(stats.autoBans)]].map(([l, v]) => (
                  <div key={l} className="min-w-0">
                    <p className="text-[12px] font-bold text-[#5a5a5a]">{l}</p>
                    <p className={`mt-1.5 ${NUM}`}>{v}</p>
                  </div>
                ))}
              </div>
              <section>
                <h2 className="text-[15px] font-black tracking-tight">날마다 만든 채널</h2>
                <div className="mt-3 flex items-end gap-1 h-[120px]" role="img" aria-label="날마다 만든 채널 수">
                  {stats.byDay.map((d) => (
                    <div key={d.day} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full" title={`${d.day.slice(5).replace("-", ".")} ${d.n}개`}>
                      <span className="text-[10px] tabular-nums text-[#8a8a8a]">{d.n || ""}</span>
                      <div className="w-full max-w-[28px] bg-[#e91e3f]" style={{ height: `${Math.round((d.n / dayMax) * 92)}px` }} />
                    </div>
                  ))}
                </div>
                <div className="mt-1 flex gap-1">
                  {stats.byDay.map((d, i) => (
                    <span key={d.day} className="flex-1 min-w-0 text-center text-[10px] tabular-nums text-[#8a8a8a]">
                      {stats.days <= 7 || i % 5 === 0 ? d.day.slice(5).replace("-", ".") : ""}
                    </span>
                  ))}
                </div>
              </section>
              <section className="border-t border-[#ededed] pt-5">
                <h2 className="text-[15px] font-black tracking-tight">시간대</h2>
                <div className="mt-3 flex items-end gap-[3px] h-[96px]" role="img" aria-label="시간대마다 만든 채널 수">
                  {stats.byHour.map((n, h) => (
                    <div key={h} className="flex-1 min-w-0 flex flex-col justify-end h-full" title={`${h}시 ${n}개`}>
                      <div className="w-full bg-[#131313]" style={{ height: `${Math.round((n / hourMax) * 92)}px` }} />
                    </div>
                  ))}
                </div>
                <div className="mt-1 flex gap-[3px]">
                  {stats.byHour.map((_, h) => <span key={h} className="flex-1 text-center text-[10px] tabular-nums text-[#8a8a8a]">{h % 6 === 0 ? h : ""}</span>)}
                </div>
              </section>
              <section className="border-t border-[#ededed] pt-5">
                <h2 className="text-[15px] font-black tracking-tight">많이 만든 사람</h2>
                {stats.top.length ? (
                  <ol className="mt-2 divide-y divide-[#f2f2f2] max-w-[480px]">
                    {stats.top.map((t, i) => (
                      <li key={t.userId} className="py-2 flex items-baseline gap-3 text-[13px]">
                        <span className="w-5 tabular-nums text-[#8a8a8a]">{i + 1}</span>
                        <span className="font-bold">{t.name || t.userId}</span>
                        <span className="ml-auto tabular-nums">{t.n}개</span>
                      </li>
                    ))}
                  </ol>
                ) : <p className="mt-2 text-[13px] text-[#8a8a8a]">기록 없음</p>}
              </section>
            </>
          )}
        </div>
      )}

      {tab === "access" && (
        !access ? <EmptyRow>불러오는 중…</EmptyRow> : (
          <div>
            <div className="flex justify-end pb-2">
              <Link href="/admin/shop?tab=items" className="text-[12px] font-bold text-[#e91e3f] hover:underline">상점 관리</Link>
            </div>
            {access.map((g) => (
              <section key={g.key} className="border-t border-[#ededed] py-4">
                <h2 className="text-[15px] font-black tracking-tight">{g.label}</h2>
                {!g.items.length ? (
                  <p className="mt-2 text-[13px] text-[#8a8a8a]">아이템 없음</p>
                ) : (
                  <ul className="mt-1 divide-y divide-[#f2f2f2]">
                    {g.items.map((it) => (
                      <li key={it.id} className="py-2.5 flex flex-wrap items-center gap-2 text-[13px]">
                        <span className="font-bold">{it.name}</span>
                        {!it.visible && <StatusChip>숨김</StatusChip>}
                        {it.boosterPerk && <StatusChip tone="info">부스터 혜택</StatusChip>}
                        <span className="ml-auto text-[#5a5a5a]">
                          {it.products.length
                            ? it.products.map((p) => `${p.name}${p.bundle ? "(세트)" : ""} ${p.price.toLocaleString()} XP${p.active ? "" : " 판매 안 함"}`).join(", ")
                            : "연결된 상품 없음"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        )
      )}

      {tab === "settings" && (
        !form || !draft ? <EmptyRow>불러오는 중…</EmptyRow> : (
          <div className="max-w-[820px] border-t border-[#ededed] [&>div]:!px-0">
            <SetRow label="사용" hint="켜면 봇이 채널을 만듭니다" changed={changed("voiceRoomOn")}>
              <Toggle on={form.voiceRoomOn} onClick={() => setForm({ ...form, voiceRoomOn: !form.voiceRoomOn })} onLabel="사용 중" offLabel="사용 안 함" />
            </SetRow>
            <SetRow label="만들기 채널" hint="채널마다 기본 이름과 새 채널 인원(0이면 제한 없음)" changed={changed("voiceRoomHubs")} col>
              <div className="space-y-2">
                {form.voiceRoomHubs.map((h, i) => {
                  const st = status?.alive ? status.hubs.find((x) => x.hubId === h.hubId) : null;
                  return (
                    <div key={i} className="flex flex-wrap items-center gap-2">
                      <div className="w-[240px] max-w-full">
                        <Dropdown theme="light" buttonClassName={DD} value={h.hubId} onChange={(v: string) => setHub(i, { hubId: v })}
                          placeholder={chName(h.hubId) ? `🔊 ${chName(h.hubId)}` : "음성 채널을 고르세요"} options={voiceOptions} />
                      </div>
                      <span className="text-[14px] font-bold text-[#5a5a5a]">{PREFIX}</span>
                      <input aria-label="기본 이름" className={`${inputClass} !w-[170px]`} maxLength={40} value={h.baseName} onChange={(e) => setHub(i, { baseName: e.target.value })} />
                      <input aria-label="새 채널 인원" type="number" min={0} max={99} className={`${inputClass} !w-16 tabular-nums`} value={h.limit}
                        onChange={(e) => setHub(i, { limit: clampInt(e.target.value, 0, 99) })} />
                      <span className="text-[13px] font-bold text-[#5a5a5a]">명</span>
                      <Btn variant="ghost" size="sm" onClick={() => setForm({ ...form, voiceRoomHubs: form.voiceRoomHubs.filter((_, j) => j !== i) })}>빼기</Btn>
                      {st && !st.found && <span className="text-[12px] font-bold text-[#d01634]">봇이 채널을 찾지 못함</span>}
                    </div>
                  );
                })}
                {form.voiceRoomHubs.length < MAX_HUBS && (
                  <Btn variant="secondary" size="sm" onClick={() => setForm({ ...form, voiceRoomHubs: [...form.voiceRoomHubs, { hubId: "", baseName: form.voiceRoomHubs.length ? `채널 ${form.voiceRoomHubs.length + 1} #{번호}` : BASE, limit: 0 }] })}>
                    만들기 채널 추가
                  </Btn>
                )}
                {hubErr && <p className="text-[12px] font-bold text-[#d01634]">{hubErr}</p>}
              </div>
            </SetRow>
            <SetRow label="빈 채널 지우기" hint="잠깐 나갔다 들어와도 채널이 남게" changed={changed("voiceRoomDeleteDelaySec")}>
              <Segmented options={DELAYS} value={String(form.voiceRoomDeleteDelaySec)} onChange={(v) => setForm({ ...form, voiceRoomDeleteDelaySec: Number(v) })} />
            </SetRow>
            <SetRow label="금칙어 자동 금지" hint="24시간 안에 금칙어 이름을 이만큼 쓰면 생성 금지, 0이면 끔" changed={changed("voiceRoomWordHits") || changed("voiceRoomWordBanDays")}>
              <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#5a5a5a]">
                <input aria-label="금칙어 횟수" type="number" min={0} max={20} className={`${inputClass} !w-16 tabular-nums`} value={form.voiceRoomWordHits}
                  onChange={(e) => setForm({ ...form, voiceRoomWordHits: clampInt(e.target.value, 0, 20) })} />
                번이면
                <input aria-label="금칙어 금지 일수" type="number" min={1} max={365} className={`${inputClass} !w-16 tabular-nums`} value={form.voiceRoomWordBanDays}
                  onChange={(e) => setForm({ ...form, voiceRoomWordBanDays: clampInt(e.target.value, 1, 365) })} />
                일
              </span>
            </SetRow>
            <SetRow label="경고 자동 금지" hint="30일 안에 경고가 이만큼 쌓이면 생성 금지, 0이면 끔" changed={changed("voiceRoomWarnHits") || changed("voiceRoomWarnBanDays")}>
              <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#5a5a5a]">
                경고
                <input aria-label="경고 횟수" type="number" min={0} max={20} className={`${inputClass} !w-16 tabular-nums`} value={form.voiceRoomWarnHits}
                  onChange={(e) => setForm({ ...form, voiceRoomWarnHits: clampInt(e.target.value, 0, 20) })} />
                회면
                <input aria-label="경고 금지 일수" type="number" min={1} max={365} className={`${inputClass} !w-16 tabular-nums`} value={form.voiceRoomWarnBanDays}
                  onChange={(e) => setForm({ ...form, voiceRoomWarnBanDays: clampInt(e.target.value, 1, 365) })} />
                일
              </span>
            </SetRow>
            <SetRow label={<>금칙어 <span className="tabular-nums text-[#8a8a8a]">{draft.voiceRoomBannedWords.length}</span></>} hint="한 줄에 하나" changed={changed("voiceRoomBannedWords")} col>
              <textarea aria-label="금칙어" rows={6} className={`${inputClass} !h-auto py-2 leading-relaxed`} value={wordsText}
                onChange={(e) => setWordsText(e.target.value)} placeholder={"욕설\n광고"} />
            </SetRow>
          </div>
        )
      )}

      <DetailPane
        open={!!pick && tab === "open"}
        onClose={() => setPick(null)}
        docked
        dockKey="voice-channels"
        width={440}
        nav={pick && open ? navOf(open.rooms, open.rooms.findIndex((r) => r.channelId === pick), (r) => setPick(r.channelId)) : undefined}
        title={pickRoom ? roomTitle(pickRoom) : "채널"}
        footer={pickRoom ? (
          <>
            <Btn variant="ghost" className="!h-11" disabled={busy || pend("close")} onClick={() => { sfxTick(); setAsk(pickRoom); }}>채널 닫기</Btn>
            <span className="ml-auto flex items-center gap-2">
              <Btn variant="secondary" className="!h-11" disabled={busy || pend("resetName")} onClick={() => runAct(pickRoom, "resetName")}>이름 되돌리기</Btn>
              <Btn variant="secondary" className="!h-11" disabled={busy || (!pickRoom.locked && !pickRoom.hidden) || pend("open")} onClick={() => runAct(pickRoom, "open")}>잠금 풀기</Btn>
            </span>
          </>
        ) : undefined}
      >
        {!pickRoom ? (
          <p className="py-10 text-center text-[13px] text-[#8a8a8a]">{cur ? "이미 닫힌 채널입니다." : "불러오는 중…"}</p>
        ) : (
          <>
            <dl>
              <DefRow k="상태"><span className={stateCls(pickRoom)}>{stateOf(pickRoom)}</span>{discordUrl(pickRoom) && <a href={discordUrl(pickRoom)} target="_blank" rel="noreferrer" className="ml-3 text-[13px] font-bold underline underline-offset-4 decoration-[#c4c4c4] hover:decoration-[#131313]">디스코드에서 열기</a>}</DefRow>
              <DefRow k="방장">{pickRoom.ownerName || "없음"}</DefRow>
              <DefRow k="인원"><span className="tabular-nums">{pickRoom.people.length}{pickRoom.limit ? ` / ${pickRoom.limit}명` : "명, 제한 없음"}</span></DefRow>
              <DefRow k="연 시각"><span className="tabular-nums">{kst(pickRoom.createdAt)}</span></DefRow>
              <DefRow k="안에 있는 사람">
                {pickRoom.people.length ? (
                  <ul className="space-y-1">
                    {pickRoom.people.map((p) => (
                      <li key={p.id} className="flex items-baseline gap-2">
                        <span className={`min-w-0 ${WRAP}`}>{p.name || p.id}</span>
                        {p.id === pickRoom.ownerId && <span className="shrink-0 text-[12px] font-black text-[#d01634]">방장</span>}
                        <span className={`ml-auto shrink-0 tabular-nums ${META}`}>{ago(p.since, now)}</span>
                      </li>
                    ))}
                  </ul>
                ) : "없음"}
              </DefRow>
              <DefRow k="방장 바꾸기">
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1">
                    <Dropdown theme="light" buttonClassName={DD} value={ownerTo} onChange={(v: string) => setOwnerTo(v)} placeholder="채널에 있는 사람"
                      options={pickRoom.people.filter((p) => p.id !== pickRoom.ownerId).map((p) => ({ value: p.id, label: p.name || p.id }))} />
                  </span>
                  <Btn variant="secondary" size="sm" disabled={busy || !ownerTo || pend("owner")} onClick={() => runAct(pickRoom, "owner", ownerTo)}>바꾸기</Btn>
                </span>
              </DefRow>
              <DefRow k="인원 바꾸기">
                <span className="flex items-center gap-2">
                  <input aria-label="인원" type="number" min={0} max={99} className={`${inputClass} !w-20 tabular-nums`} value={limitTo} onChange={(e) => setLimitTo(e.target.value)} />
                  <span className={`${META} break-keep`}>0은 무제한</span>
                  <Btn variant="secondary" size="sm" className="ml-auto" disabled={busy || limitTo === "" || pend("limit")} onClick={() => runAct(pickRoom, "limit", String(clampInt(limitTo, 0, 99)))}>바꾸기</Btn>
                </span>
              </DefRow>
            </dl>
            {!!cur?.pending?.length && <p className="mt-3 text-[12px] font-bold text-[#c27a00]">봇이 처리 중 {cur.pending.length}건</p>}
            <PaneLabel>기록</PaneLabel>
            {cur?.logs?.length ? (
              <ul className="divide-y divide-[#f2f2f2] text-[13px]">
                {cur.logs.map((l) => (
                  <li key={l.id} className="py-2 flex gap-3">
                    <span className={`w-20 shrink-0 tabular-nums ${META}`}>{kst(l.at)}</span>
                    <span className="min-w-0">
                      <b>{KIND_L[l.kind] || l.kind}</b> <span className="text-[#5a5a5a]">{BY_L[l.by] || l.by}{l.userName ? ` ${l.userName}` : ""}</span>
                      {l.detail && <span className="block text-[#5a5a5a] break-all">{l.detail}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className={META}>{cur ? "기록이 없습니다." : "불러오는 중…"}</p>}
          </>
        )}
      </DetailPane>

      <ConfirmDialog
        open={!!ask}
        danger
        title="채널 닫기"
        confirmLabel="닫기"
        busy={busy}
        onCancel={() => setAsk(null)}
        onConfirm={() => { const r = ask; setAsk(null); if (r) runAct(r, "close"); }}
        body={ask ? <p className="font-bold text-[#131313] break-keep">{roomTitle(ask)}</p> : null}
      />
      {toastEl}
    </AdminPage>
  );
}
