"use client";

// 📌 2026-11-15 관리 › 운영 › 음성채널 — 운영자 "음성 채널 생성과 관련 된건 … 왼쪽 탭" · "음성방 말고 음성채널" · "다양한 기능 추가" · 제재는 "둘 다"(여기 · 유저 조회 제재) ·
//    "이 카드 섹션 디자인 좀 안쓰면 안되낭"(상자는 목록 표만) · 아이디어 열 가지 "다 넣어봐" · "바로바로 피드백 오게"
//    봇 bot/src/features/voiceRooms.js(TempVoice 대신 채널을 만든다) · API app/api/admin/voice-channels · 설정은 /api/bot-settings PATCH(voiceRoom* 칸)
//    탭(주소 ?tab=): 지금 열린 채널(숫자 · 번호 순 목록 · 디스코드 바로가기 · 줄 누르면 상세 칸 — 사람 · 기록 · 운영진 조치) · 기록(30일) · 통계 ·
//      제재(생성 금지 — 방장도 못 됨 · 조작판 금지 · 입장 금지 — Sanction) · 권한 상품 · 설정(만들기 채널 여러 개 · 빈 채널 지우기 · 금칙어 · 자동 생성 금지)
//    봇은 10초마다 상태 신호(VoiceRoomStatus)를 남긴다 — 머리 칩(봇 연결됨 · 응답 없음), 설정 저장 뒤 「봇에 반영됨」을 기다려 알린다
//    운영진 조치는 봇이 5초마다 집어 처리한다 — 누른 뒤 결과가 올 때까지 기다렸다가 알린다

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Dropdown from "../../components/Dropdown";
import {
  AdminPage, AdminTabs, Toolbar, Segmented, SearchInput, DataTable, StatusChip, EmptyRow, DetailPane, DefRow, Btn, ConfirmDialog,
  SetRow, Toggle, SaveBar, inputClass, useAdminGuard, useToast, type Column,
} from "../ui";

type Person = { id: string; name: string; since: string | null };
type Room = {
  channelId: string; num: number; name: string; ownerId: string; ownerName: string; people: Person[]; limit: number;
  locked: boolean; hidden: boolean; createdAt: string | null; guildId: string; hubId: string;
};
type Action = { id: string; channelId: string; action: string; value: string; by: string; createdAt: string | null; done: boolean; ok: boolean; message: string };
type Log = { id: string; channelId: string; num: number; name: string; kind: string; by: string; userId: string; userName: string; detail: string; at: string | null };
type VcKind = "vcban" | "vcpanel" | "vcjoin";
type Ban = { id: string; kind: VcKind; userId: string; name: string; from: string | null; until: string | null; reason: string; by: string; liftedAt: string | null; liftedBy: string; active: boolean };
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
  { id: "bans", short: "제재" },
  { id: "access", short: "권한 상품" },
  { id: "settings", short: "설정" },
];
const tabOf = (v: string | null) => (TABS.some((t) => t.id === v) ? (v as string) : "open");
const PREFIX = "🎧┆";
const BASE = "VOICE #{번호}";
const KIND_L: Record<string, string> = {
  create: "만듦", close: "닫힘", rename: "이름 바꿈", limit: "인원 정함", lock: "잠금", unlock: "잠금 풀림",
  hide: "숨김", unhide: "숨김 풀림", owner: "방장 바뀜", blocked: "생성 막힘", joinBlocked: "입장 막힘", bannedName: "금칙어 시도", autoBan: "자동 금지",
};
const BAD_KINDS = new Set(["blocked", "joinBlocked", "bannedName", "autoBan", "close"]);
const BY_L: Record<string, string> = { owner: "방장", auto: "봇", admin: "운영진" };
const VC_KINDS: { v: VcKind; l: string }[] = [
  { v: "vcban", l: "생성 금지" }, { v: "vcpanel", l: "조작판 금지" }, { v: "vcjoin", l: "입장 금지" },
];
const VC_L = Object.fromEntries(VC_KINDS.map((k) => [k.v, k.l])) as Record<VcKind, string>;
const BAN_DAYS = [{ v: "1", l: "1일" }, { v: "3", l: "3일" }, { v: "7", l: "7일" }, { v: "30", l: "30일" }, { v: "0", l: "기간 없음" }];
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
  const pickRoom = open?.rooms.find((r) => r.channelId === pick) || pane?.room || null;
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

  // ── 제재 ──
  const [bans, setBans] = useState<{ active: Ban[]; past: Ban[] } | null>(null);
  const loadBans = useCallback(async () => {
    try { setBans(await getJson("/api/admin/voice-channels?view=bans")); } catch { setBans({ active: [], past: [] }); }
  }, []);
  useEffect(() => { if (isAdmin && tab === "bans") loadBans(); }, [isAdmin, tab, loadBans]);
  const [banOpen, setBanOpen] = useState(false);
  const [banKind, setBanKind] = useState<VcKind>("vcban");
  const [banQ, setBanQ] = useState("");
  const [banHits, setBanHits] = useState<{ userId: string; displayName: string; username: string }[]>([]);
  const [banUser, setBanUser] = useState<{ userId: string; name: string } | null>(null);
  const [banDays, setBanDays] = useState("7");
  const [banReason, setBanReason] = useState("");
  const [unban, setUnban] = useState<Ban | null>(null);
  useEffect(() => {
    const q = banQ.trim();
    if (!banOpen || !q) { setBanHits([]); return; }
    const t = setTimeout(() => {
      getJson(`/api/admin/users?q=${encodeURIComponent(q)}`).then((d) => setBanHits(Array.isArray(d) ? d.slice(0, 8) : [])).catch(() => setBanHits([]));
    }, 300);
    return () => clearTimeout(t);
  }, [banQ, banOpen]);
  const closeBan = () => { setBanOpen(false); setBanQ(""); setBanUser(null); setBanReason(""); setBanDays("7"); setBanKind("vcban"); };
  const saveBan = async () => {
    if (!banUser) return toast("유저를 골라 주세요.", true);
    if (!banReason.trim()) return toast("사유를 입력해 주세요.", true);
    setBusy(true);
    try {
      await postJson("/api/admin/voice-channels", { op: "ban", kind: banKind, userId: banUser.userId, name: banUser.name, days: Number(banDays), reason: banReason });
      toast(`${banUser.name || banUser.userId} ${VC_L[banKind]}를 걸었습니다. 봇에는 30초 안에 반영됩니다.`);
      closeBan();
      loadBans();
    } catch (e) { toast(e instanceof Error ? e.message : "처리하지 못했습니다.", true); }
    finally { setBusy(false); }
  };
  const runUnban = async () => {
    if (!unban) return;
    setBusy(true);
    try {
      await postJson("/api/admin/voice-channels", { op: "unban", id: unban.id });
      toast(`${VC_L[unban.kind] || "제재"}를 해제했습니다.`);
      setUnban(null);
      loadBans();
    } catch (e) { toast(e instanceof Error ? e.message : "처리하지 못했습니다.", true); }
    finally { setBusy(false); }
  };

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

  // ── 표 열 ──
  const roomCols: Column<Room>[] = [
    { key: "num", label: "번호", className: "w-14", render: (r) => <span className="tabular-nums">{r.num}</span>, sortValue: (r) => r.num },
    { key: "name", label: "이름", mobile: "title", render: (r) => <span className="font-bold">{roomTitle(r)}</span> },
    { key: "owner", label: "방장", className: "w-32", render: (r) => r.ownerName || "-" },
    { key: "people", label: "인원", className: "w-20", align: "right", render: (r) => <span className="tabular-nums">{r.people.length}{r.limit ? ` / ${r.limit}` : ""}</span>, sortValue: (r) => r.people.length },
    { key: "state", label: "상태", className: "w-20", render: (r) => <StatusChip tone={r.hidden ? "ink" : r.locked ? "warn" : "neutral"}>{stateOf(r)}</StatusChip> },
    { key: "age", label: "연 지", className: "w-24", align: "right", render: (r) => <span className="tabular-nums text-[#5a5a5a]">{ago(r.createdAt, now)}</span>, sortValue: (r) => r.createdAt || "" },
    {
      key: "go", label: "", className: "w-16", align: "right", mobile: "hide",
      render: (r) => discordUrl(r) ? (
        <a href={discordUrl(r)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-[12px] font-bold text-[#e91e3f] hover:underline">열기</a>
      ) : null,
    },
  ];
  const logCols: Column<Log>[] = [
    { key: "at", label: "시각", className: "w-28", render: (l) => <span className="tabular-nums text-[#5a5a5a]">{kst(l.at)}</span> },
    { key: "room", label: "채널", mobile: "title", render: (l) => (l.channelId ? <span className="font-bold">{l.name || `#${l.num}`}</span> : <span className="text-[#5a5a5a]">만들기 채널</span>) },
    { key: "kind", label: "일", className: "w-24", render: (l) => <StatusChip tone={BAD_KINDS.has(l.kind) ? "warn" : "neutral"}>{KIND_L[l.kind] || l.kind}</StatusChip> },
    { key: "who", label: "누가", className: "w-36", render: (l) => <span>{BY_L[l.by] || l.by}{l.userName ? ` ${l.userName}` : ""}</span> },
    { key: "detail", label: "내용", wrap: true, render: (l) => <span className="text-[#5a5a5a] break-all">{l.detail}</span> },
  ];
  const banCols: Column<Ban>[] = [
    { key: "name", label: "유저", mobile: "title", render: (b) => <span className="font-bold">{b.name || b.userId}</span> },
    { key: "kind", label: "종류", className: "w-24", render: (b) => <StatusChip tone="warn">{VC_L[b.kind] || b.kind}</StatusChip> },
    { key: "until", label: "기간", className: "w-32", render: (b) => <span className="tabular-nums">{b.until ? `${kst(b.until)}까지` : "기간 없음"}</span> },
    { key: "reason", label: "사유", wrap: true, render: (b) => <span className="text-[#5a5a5a]">{b.reason}</span> },
    { key: "by", label: "건 사람", className: "w-24", render: (b) => b.by || "-" },
    { key: "act", label: "", className: "w-20", align: "right", render: (b) => <Btn variant="secondary" size="sm" className="-my-1" disabled={busy} onClick={(e: React.MouseEvent) => { e.stopPropagation(); setUnban(b); }}>해제</Btn> },
  ];
  const pastCols: Column<Ban>[] = [
    { key: "name", label: "유저", mobile: "title", render: (b) => <span className="font-bold">{b.name || b.userId}</span> },
    { key: "kind", label: "종류", className: "w-24", render: (b) => VC_L[b.kind] || b.kind },
    { key: "state", label: "끝", className: "w-40", render: (b) => <span className="tabular-nums text-[#5a5a5a]">{b.liftedAt ? `${kst(b.liftedAt)} 해제${b.liftedBy ? ` ${b.liftedBy}` : ""}` : `${kst(b.until)} 끝남`}</span> },
    { key: "reason", label: "사유", wrap: true, render: (b) => <span className="text-[#5a5a5a]">{b.reason}</span> },
  ];

  if (gate) return gate;
  const pend = (a: string) => !!pane?.pending?.some((p) => p.action === a);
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
        <span className="inline-flex flex-wrap items-center gap-1.5">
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
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-4 pb-5 border-b border-[#ededed]">
            {[["열린 채널", open?.stats.open], ["들어와 있는 사람", open?.stats.people], ["오늘 만든 채널", open?.stats.todayCreated]].map(([l, v]) => (
              <div key={String(l)} className="min-w-0">
                <p className="text-[12px] font-bold text-[#5a5a5a]">{l}</p>
                <p className={`mt-1.5 ${NUM}`}>{v ?? "-"}</p>
              </div>
            ))}
          </div>
          {!open ? (
            <EmptyRow>{openFailed ? "불러오지 못했습니다." : "불러오는 중…"}</EmptyRow>
          ) : (
            <DataTable columns={roomCols} rows={open.rooms} rowKey={(r) => r.channelId} onRowClick={(r) => setPick(r.channelId)} selectedKey={pick} empty="열린 채널이 없습니다." />
          )}
        </div>
      )}

      {tab === "logs" && (
        <>
          <Toolbar><SearchInput value={logQ} onChange={setLogQ} placeholder="채널 이름, 사람 이름" /></Toolbar>
          {!logs ? <EmptyRow>불러오는 중…</EmptyRow> : <DataTable columns={logCols} rows={logs} rowKey={(l) => l.id} empty="기록이 없습니다." />}
          <p className={`mt-3 ${META}`}>최근 300줄, 30일 보관</p>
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

      {tab === "bans" && (
        <>
          <Toolbar right={<Btn variant="primary" size="sm" onClick={() => setBanOpen(true)}>제재 추가</Btn>}>
            <span className="text-[13px] font-bold text-[#5a5a5a]">제재 중 {bans ? bans.active.length : "-"}건</span>
          </Toolbar>
          {!bans ? <EmptyRow>불러오는 중…</EmptyRow> : (
            <div className="space-y-6">
              <DataTable columns={banCols} rows={bans.active} rowKey={(b) => b.id} empty="음성채널 제재 중인 유저가 없습니다." />
              {bans.past.length > 0 && (
                <div>
                  <p className="mb-2 text-[13px] font-black">지난 30일</p>
                  <DataTable columns={pastCols} rows={bans.past} rowKey={(b) => b.id} />
                </div>
              )}
            </div>
          )}
        </>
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
        open={!!pick}
        onClose={() => setPick(null)}
        width={460}
        title={pickRoom ? roomTitle(pickRoom) : "채널"}
        sub={pickRoom ? (
          <span className="inline-flex items-center gap-2 tabular-nums">
            {pickRoom.num}번 채널
            {discordUrl(pickRoom) && <a href={discordUrl(pickRoom)} target="_blank" rel="noreferrer" className="font-bold text-[#e91e3f] hover:underline">디스코드에서 열기</a>}
          </span>
        ) : undefined}
        badge={pickRoom ? <StatusChip tone={pickRoom.hidden ? "ink" : pickRoom.locked ? "warn" : "neutral"}>{stateOf(pickRoom)}</StatusChip> : undefined}
        footer={pickRoom ? (
          <>
            <Btn variant="secondary" size="sm" disabled={busy || (!pickRoom.locked && !pickRoom.hidden) || pend("open")} onClick={() => runAct(pickRoom, "open")}>잠금 숨김 풀기</Btn>
            <Btn variant="secondary" size="sm" disabled={busy || pend("resetName")} onClick={() => runAct(pickRoom, "resetName")}>이름 되돌리기</Btn>
            <Btn variant="danger" size="sm" className="ml-auto" disabled={busy || pend("close")} onClick={() => setAsk(pickRoom)}>채널 닫기</Btn>
          </>
        ) : undefined}
      >
        {!pickRoom ? (
          <p className="py-10 text-center text-[13px] text-[#8a8a8a]">{pane ? "이미 닫힌 채널입니다." : "불러오는 중…"}</p>
        ) : (
          <>
            <dl>
              <DefRow k="방장">{pickRoom.ownerName || "-"}</DefRow>
              <DefRow k="인원"><span className="tabular-nums">{pickRoom.people.length}{pickRoom.limit ? ` / ${pickRoom.limit}명` : "명, 제한 없음"}</span></DefRow>
              <DefRow k="연 시각"><span className="tabular-nums">{kst(pickRoom.createdAt)}</span></DefRow>
              <DefRow k="안에 있는 사람">
                {pickRoom.people.length ? (
                  <ul className="space-y-1">
                    {pickRoom.people.map((p) => (
                      <li key={p.id} className="flex items-baseline gap-2">
                        <span>{p.name || p.id}</span>
                        {p.id === pickRoom.ownerId && <span className="text-[11px] font-black text-[#e91e3f]">방장</span>}
                        <span className={`ml-auto tabular-nums ${META}`}>{ago(p.since, now)}</span>
                      </li>
                    ))}
                  </ul>
                ) : "-"}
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
                  <span className={META}>0이면 제한 없음</span>
                  <Btn variant="secondary" size="sm" className="ml-auto" disabled={busy || limitTo === "" || pend("limit")} onClick={() => runAct(pickRoom, "limit", String(clampInt(limitTo, 0, 99)))}>바꾸기</Btn>
                </span>
              </DefRow>
            </dl>
            {!!pane?.pending?.length && <p className="mt-3 text-[12px] font-bold text-[#c27a00]">봇이 처리 중인 조치 {pane.pending.length}건</p>}
            <p className="mt-5 mb-2 text-[13px] font-black">기록</p>
            {pane?.logs?.length ? (
              <ul className="divide-y divide-[#f2f2f2] text-[13px]">
                {pane.logs.map((l) => (
                  <li key={l.id} className="py-2 flex gap-3">
                    <span className={`w-20 shrink-0 tabular-nums ${META}`}>{kst(l.at)}</span>
                    <span className="min-w-0">
                      <b>{KIND_L[l.kind] || l.kind}</b> <span className="text-[#5a5a5a]">{BY_L[l.by] || l.by}{l.userName ? ` ${l.userName}` : ""}</span>
                      {l.detail && <span className="block text-[#5a5a5a] break-all">{l.detail}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className={META}>{pane ? "기록이 없습니다." : "불러오는 중…"}</p>}
          </>
        )}
      </DetailPane>

      <DetailPane
        open={banOpen}
        onClose={closeBan}
        width={460}
        title="음성채널 제재"
        footer={<Btn variant="danger" size="sm" className="ml-auto" disabled={busy || !banUser || !banReason.trim()} onClick={saveBan}>걸기</Btn>}
      >
        <p className="mb-1.5 text-[13px] font-bold">종류</p>
        <Segmented options={VC_KINDS} value={banKind} onChange={(v) => setBanKind(v as VcKind)} />
        <p className="mt-5 mb-1.5 text-[13px] font-bold">유저</p>
        {banUser ? (
          <div className="flex items-center gap-2 text-[13px]">
            <span className="font-bold">{banUser.name || banUser.userId}</span>
            <span className={`tabular-nums ${META}`}>{banUser.userId}</span>
            <Btn variant="secondary" size="sm" className="ml-auto" onClick={() => setBanUser(null)}>바꾸기</Btn>
          </div>
        ) : (
          <>
            <SearchInput value={banQ} onChange={setBanQ} placeholder="이름, 디스코드 ID" />
            {banHits.length > 0 && (
              <ul className="mt-2 border-y border-[#ededed] divide-y divide-[#f2f2f2]">
                {banHits.map((u) => (
                  <li key={u.userId}>
                    <button type="button" className="w-full px-3 py-2 flex items-baseline gap-2 text-left text-[13px] hover:bg-[#f7f7f7]"
                      onClick={() => setBanUser({ userId: u.userId, name: u.displayName || u.username || "" })}>
                      <span className="font-bold">{u.displayName || u.username || u.userId}</span>
                      <span className={`ml-auto tabular-nums ${META}`}>{u.userId}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <p className="mt-5 mb-1.5 text-[13px] font-bold">기간</p>
        <Segmented options={BAN_DAYS} value={banDays} onChange={setBanDays} />
        <p className="mt-5 mb-1.5 text-[13px] font-bold">사유</p>
        <textarea aria-label="사유" rows={3} maxLength={200} className={`${inputClass} !h-auto py-2`} value={banReason} onChange={(e) => setBanReason(e.target.value)} />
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
      <ConfirmDialog
        open={!!unban}
        title={`${unban ? VC_L[unban.kind] || "제재" : "제재"} 해제`}
        confirmLabel="해제"
        busy={busy}
        onCancel={() => setUnban(null)}
        onConfirm={runUnban}
        body={unban ? <p className="font-bold text-[#131313] break-keep">{unban.name || unban.userId}</p> : null}
      />
      {toastEl}
    </AdminPage>
  );
}
