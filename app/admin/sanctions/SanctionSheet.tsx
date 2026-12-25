"use client";

// 📌 제재 창 — 관리 › 제재 「제재하기」(대상을 고른다) · 유저 조회 「제재」(fixed — 사람 고정)가 같이 쓴다. 열려 있는 동안만 그린다(열 때마다 빈 칸)
//    2026-12-24 유저 조회에 있던 창(2026-12-14 운영자 「이대로 만들어」)을 떼어 왔다. 더한 것은 머리의 「대상」 칸과 사유 아래 스위치 둘뿐
//      서포터즈에게 보이기 — 켠 것만 서포터즈 화면 「제재」에 나온다 · 기록만 남기기 — 디스코드에서 직접 건 것을 적기만 한다(조치 없음, 시작 시각을 고른다)
//    PC 는 두 칸(왼쪽 종류 · 상태 · 기간 · 사유 | 오른쪽 알림 미리보기), 폰은 한 줄 흐름. 단추 글자는 종류마다, 추방 · 차단은 한 번 더 묻는다
//    종류: 레벨(음성 XP 정지 · XP 획득 중단 — XP 기록이 있어야 한다) · 디스코드(경고 · 타임아웃 · 추방 · 차단) · 음성채널(봇이 막는다)
//    이미 걸려 있는 레벨 제재 · 차단은 그 내용과 [해제]
import React, { useCallback, useEffect, useRef, useState } from "react";
import { RECORD_KINDS, VC_KINDS, XP_KINDS } from "@/lib/sanctionKinds";
import { NoticePreviews } from "../notify/previews";
import { Btn, ConfirmDialog, DateTimeInput, DefRow, FormSheet, Inline, Segmented, SwapLabel, Switch, inputClass, numClass } from "../ui";
import { LiftDialog, STOP_META, dt, type Kind, type Lift, type ModKind, type ModState, type SRow, type Say, type VcKind, type Who, type XpStop } from "./bits";
import TargetPick from "./TargetPick";

const isVc = (k: string): k is VcKind => (VC_KINDS as string[]).includes(k);
const isXp = (k: string) => (XP_KINDS as string[]).includes(k);
const isMod = (k: Kind): k is ModKind => !isXp(k);
const canRecord = (k: string) => (RECORD_KINDS as string[]).includes(k);
// 📌 2026-11-14 종류는 묶음마다 한 줄(둥근 단추, 고른 것 먹 · 추방 · 차단은 빨강), 아래 실행 단추 글자는 종류마다
const GROUPS: { l: string; kinds: Kind[] }[] = [
  { l: "레벨", kinds: ["voice", "xpstop"] },
  { l: "디스코드", kinds: ["warn", "timeout", "kick", "ban"] },
  { l: "음성채널", kinds: ["vcban", "vcpanel", "vcjoin"] },
];
const NAME: Record<Kind, string> = { voice: "음성 XP 정지", xpstop: "XP 획득 중단", warn: "경고", timeout: "타임아웃", kick: "추방", ban: "차단", vcban: "생성 금지", vcpanel: "조작판 금지", vcjoin: "입장 금지" };
const GO: Record<Kind, string> = { voice: "정지하기", xpstop: "중단하기", warn: "경고 보내기", timeout: "타임아웃 걸기", kick: "추방하기", ban: "차단하기", vcban: "금지하기", vcpanel: "금지하기", vcjoin: "금지하기" };
const DONE: Record<ModKind, string> = { warn: "경고를 기록했습니다.", timeout: "타임아웃을 적용했습니다.", kick: "추방했습니다.", ban: "차단했습니다.", vcban: "음성채널 생성을 금지했습니다.", vcpanel: "음성채널 조작판을 금지했습니다.", vcjoin: "음성채널 입장을 금지했습니다." };
// 📌 음성채널 제재 기간 — 일(0 = 기간 없음)
const VC_PICKS = [{ v: "1", l: "1일" }, { v: "3", l: "3일" }, { v: "7", l: "7일" }, { v: "30", l: "30일" }, { v: "0", l: "기간 없음" }];
// 실행 단추 — 가장 긴 「타임아웃 걸기」 폭을 늘 잡아 종류를 바꿔도 단추 줄이 그대로(폰은 취소와 반씩)
const SAN_BTN = "flex-1 md:flex-none md:w-[132px]";
const SAN_LAB = "block mb-2 text-[12px] font-bold text-[#8a8a8a]";
// 📌 2026-12-14 운영자 "위반 사유 200자는 좀 적은데" → 1000자(서버 app/api/admin/sanctions REASON_MAX · users/xp-stop 과 같은 값, 디스코드 감사 로그는 lib/discordModeration 이 512 바이트로 잘라 보낸다)
const REASON_MAX = 1000;
const END = "mt-2.5 text-[13px] font-bold text-[#8a8a8a] tabular-nums";
function SanState({ k, bad = false, children }: { k: string; bad?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 h-10 px-3.5 rounded-[10px] bg-[#f6f6f6]">
      <span className="text-[12px] font-bold text-[#8a8a8a]">{k}</span>
      <span className={`inline-flex items-center h-6 px-2.5 rounded-full border bg-white text-[11px] font-extrabold leading-[22px] whitespace-nowrap tabular-nums ${bad ? "border-[#e91e3f]/30 text-[#d01634]" : "border-[#e0e0e0] text-[#5a5a5a]"}`}>{children}</span>
    </div>
  );
}
// 고르기 칩(기간 · 시작) — 고른 것은 밑줄. 굵기 · 크기가 같아 골라도 움직이지 않는다
function PickChips({ options, value, onChange }: { options: { v: string; l: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-x-4">
      {options.map((o) => {
        const on = value === o.v;
        return (
          <button
            key={o.v}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.v)}
            className={`shrink-0 h-8 text-[13px] font-extrabold leading-8 whitespace-nowrap transition-colors outline-none focus-visible:underline ${on ? "text-[#131313] shadow-[inset_0_-2px_0_#131313]" : "text-[#5a5a5a] hover:text-[#131313]"}`}
          >
            {o.l}
          </button>
        );
      })}
    </div>
  );
}

// 📌 타임아웃 — 지금부터, 디스코드 끝 28일(= 40320분, lib/discordModeration.js TIMEOUT_MAX_MIN). 고르기 + 직접(분 · 시간 · 일)
const TIMEOUT_MAX_MIN = 40320;
const TO_PICKS = [{ v: "60", l: "1시간" }, { v: "1440", l: "1일" }, { v: "4320", l: "3일" }, { v: "10080", l: "7일" }, { v: "40320", l: "28일" }, { v: "custom", l: "직접" }];
const TO_UNITS = [{ v: "m", l: "분" }, { v: "h", l: "시간" }, { v: "d", l: "일" }];
const TO_MUL: Record<string, number> = { m: 1, h: 60, d: 1440 };
const toUnitMax = (u: string) => Math.floor(TIMEOUT_MAX_MIN / (TO_MUL[u] || 1));
const durText = (min: number) => (min % 1440 === 0 ? `${min / 1440}일` : min % 60 === 0 ? `${min / 60}시간` : `${min}분`);
// 📌 알림 칸(걸 때만 — 해제에는 없음) — 보내기 · 받을 곳(알림함 + DM / 알림함만) · 제목 · 본문.
//    제목 · 본문은 종류 · 사유 · 기간으로 자동 채움(.claude/mockups/supporters/sanction-musun.cjs NOTICE 결), 한 번 고치면(edited) 그 뒤로는 자동 채움을 멈춘다
type NoticeForm = { send: boolean; dm: boolean; title: string; content: string; edited: boolean };
const EMPTY_NOTICE: NoticeForm = { send: true, dm: true, title: "", content: "", edited: false };
const NOTICE_TO = [{ v: "dm", l: "알림함 + DM" }, { v: "inbox", l: "알림함만" }];
// 알림 본문의 시각 — 11/8 03:30 (KST)
const kstAt = (ms: number) => new Date(ms + 9 * 3600e3);
const hhmm = (d: Date) => d.toISOString().slice(11, 16);
const mdhm = (ms: number) => { const d = kstAt(ms); return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${hhmm(d)}`; };
// 끝 시각 미리보기 — 11. 17.(화) 03:48
const fmtEnd = (ms: number) => { const d = kstAt(ms); return `${d.getUTCMonth() + 1}. ${d.getUTCDate()}.(${"일월화수목금토"[d.getUTCDay()]}) ${hhmm(d)}`; };
// what: 조치 줄 { 이름, 값 } — 값은 ==강조== 로 감싼다
function autoNotice(kind: Kind, name: string, reason: string, what: { k: string; v: string }) {
  const why = reason.trim();
  return {
    title: kind === "warn" ? "운영정책 위반에 따른 경고 안내" : "이용약관 위반에 따른 제재 조치 안내",
    content: [
      `${name ? `${name}님` : "회원님"}의 운영정책 위반 사항을 확인하였습니다.`,
      "",
      "이에 운영정책에 의거하여 아래와 같이 조치합니다.",
      "",
      "**[__상세 조치 내용__]**",
      ...(why ? [`**위반 사유:** ${why}`] : []),
      `**${what.k}:** ==${what.v}==`,
    ].join("\n"),
  };
}
// 알림 결과 한 문장 — n: 응답의 notice({ inboxId, dmSent } · 보내지 않았으면 null)
type Note = { text: string; bad: boolean };
const NO_NOTE: Note = { text: "", bad: false };
const noticeNote = (n: { inboxId?: string | null; dmSent?: boolean } | null | undefined, dm: boolean): Note =>
  !n ? { text: "알림은 보내지 못했습니다.", bad: true }
    : !n.inboxId ? { text: "알림 저장에 실패했습니다.", bad: true }
    : dm && !n.dmSent ? { text: "알림을 저장했습니다. DM 발송 실패", bad: true }
    : { text: "알림을 보냈습니다.", bad: false };
// 📌 XP 획득 중단 — 시작은 지금 · 지정 시각(KST), 기간은 일 단위. 끝나면 막기는 저절로 풀리고, 기록은 [해제]로 닫는다(닫기 전까지 봇은 제재 중으로 본다)
type StopForm = { start: "now" | "at"; at: string; days: string };
const STOP_START = [{ v: "now", l: "지금" }, { v: "at", l: "지정 시각" }];
const STOP_MAX_DAYS = 3650; // 서버(xp-stop)와 같은 끝 — 아이템 지급 기간 칸과 같다
// datetime-local 칸 값 "YYYY-MM-DDTHH:mm" ↔ 시각 — 관리자 브라우저 시간대와 상관없이 KST 로 읽고 쓴다(표의 fmt 와 같은 기준)
const kstInput = (ms: number) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 16);
const fromKstInput = (v: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? Date.parse(`${v}:00+09:00`) : NaN);

// 대상의 지금 — GET /api/admin/sanctions?userId=. 유저 조회는 이미 읽은 값을 준다(now)
export type Target = { hasXp: boolean; voiceOff: { at: string | null; by: string } | null; xpStop: XpStop | null; discord: ModState | null; mod: SRow[]; at: number };
type Loaded = { id: string; t: Target | null; failed?: boolean };
const startKind = (t: Target): Kind => (!t.hasXp ? "warn" : t.xpStop && !t.voiceOff ? "xpstop" : "voice");

function Reason({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="min-w-0 flex-1 flex flex-col">
      <p className={SAN_LAB}>사유</p>
      <textarea rows={3} maxLength={REASON_MAX} value={value} aria-label="사유" onChange={(e) => onChange(e.target.value)}
        className={`${inputClass} block flex-1 min-h-[136px] md:min-h-[72px] resize-none leading-relaxed`} />
      <p className="mt-1.5 text-right text-[11px] font-bold text-[#a3a3a3] tabular-nums">{value.length} / {REASON_MAX}</p>
    </div>
  );
}
function Toggle({ label, on, onChange, disabled }: { label: string; on: boolean; onChange: (v: boolean) => void; disabled: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2.5 text-[13px] font-extrabold ${disabled ? "text-[#a3a3a3]" : ""}`}>
      <span aria-hidden>{label}</span>
      <Switch on={on && !disabled} onChange={onChange} disabled={disabled} label={label} />
    </span>
  );
}

export default function SanctionSheet({ fixed, now, kind: startAt, onClose, onDone, toast }: {
  fixed?: Who; now?: Target; kind?: Kind; onClose: () => void; onDone: (userId: string) => void; toast: Say;
}) {
  const [clock] = useState(() => Date.now()); // 창을 연 시각 — "지금" 시작의 끝 미리보기(실제 시작은 서버가 받은 때)
  const [who, setWho] = useState<Who | null>(fixed || null);
  const [loaded, setLoaded] = useState<Loaded | null>(fixed && now ? { id: fixed.userId, t: now } : null);
  const [kind, setKind] = useState<Kind>(startAt || (now ? startKind(now) : "warn"));
  const [reason, setReason] = useState("");
  const [toPick, setToPick] = useState("60");
  const [toNum, setToNum] = useState("");
  const [toUnit, setToUnit] = useState("h");
  const [vcDays, setVcDays] = useState("7"); // 음성채널 제재 기간(일, 0 = 기간 없음)
  const [stop, setStop] = useState<StopForm>({ start: "now", at: kstInput(clock), days: "" });
  const [notice, setNotice] = useState<NoticeForm>(EMPTY_NOTICE);
  const [noticeEdit, setNoticeEdit] = useState(false); // 미리보기(기본) ↔ 고치기(제목 · 본문 칸)
  const [visible, setVisible] = useState(false);
  const [recordOn, setRecordOn] = useState(false);
  const [recordAt, setRecordAt] = useState(() => kstInput(clock));
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [lift, setLift] = useState<Lift | null>(null);
  const asked = useRef("");

  // 대상의 지금 상태 — 늦게 온 다른 사람 응답은 버린다. 못 읽어도 걸 수는 있다(서버가 조치 전에 다시 확인한다)
  const loadTarget = useCallback(async (id: string) => {
    asked.current = id;
    const r = await fetch(`/api/admin/sanctions?userId=${encodeURIComponent(id)}`, { cache: "no-store" }).catch(() => null);
    const d = await r?.json().catch(() => null);
    if (asked.current !== id) return;
    if (!r?.ok || !d?.success) return setLoaded({ id, t: null, failed: true });
    const x = d.data;
    const t: Target = { hasXp: !!x.user, voiceOff: x.user?.voiceOff || null, xpStop: x.user?.xpStop || null, discord: x.discord || null, mod: Array.isArray(x.mod) ? x.mod : [], at: Date.now() };
    setLoaded({ id, t });
    if (!t.hasXp) setKind((k) => (isXp(k) ? "warn" : k));
  }, []);
  const given = !!(fixed && now);
  const fixedId = fixed?.userId || "";
  useEffect(() => { if (fixedId && !given) void (async () => { await loadTarget(fixedId); })(); }, [fixedId, given, loadTarget]);

  const cur = who && loaded?.id === who.userId ? loaded : null;
  const t = cur?.t || null;
  const wait = !!who && !cur; // 고른 사람을 읽는 중
  const voiceOff = t?.voiceOff || null;
  const xpStop = t?.xpStop || null;
  const ds = t?.discord && !t.discord.unknown ? t.discord : null;
  // 타임아웃 · 차단은 디스코드 값, 디스코드를 못 읽었으면 살아 있는 기록으로. 음성채널 제재는 늘 기록으로
  const live = (k: Kind) => t?.mod.find((m) => m.kind === k && m.active) || null;
  const timeoutTil = ds ? (ds.timeoutUntil && Date.parse(ds.timeoutUntil) > (t?.at || 0) ? ds.timeoutUntil : null) : live("timeout")?.until || null;
  const banned = ds ? ds.banned : !!live("ban");
  const inGuild = !ds || ds.present;
  const vcNow = isVc(kind) ? live(kind) : null;
  const record = recordOn && canRecord(kind);
  // 이미 걸려 있어 새로 걸 수 없는 것 — 그 내용과 [해제]만
  const held = kind === "voice" ? !!voiceOff : kind === "xpstop" ? !!xpStop : kind === "ban" && banned && !record;

  const from = record ? fromKstInput(recordAt) : clock;
  const fromOk = !record || (Number.isFinite(from) && from <= clock + 60000);
  const stopDays = Math.trunc(Number(stop.days));
  const stopFrom = stop.start === "now" ? clock : fromKstInput(stop.at);
  const stopEnd = stop.days.trim() !== "" && stopDays >= 1 && stopDays <= STOP_MAX_DAYS && Number.isFinite(stopFrom) ? stopFrom + stopDays * 86400000 : NaN;
  // 타임아웃 길이(분) — 고르기 값 또는 직접(수 × 단위), 1분 ~ 28일
  const toCustom = toPick === "custom";
  const toMin = toCustom ? (toNum.trim() === "" ? NaN : Math.trunc(Number(toNum)) * (TO_MUL[toUnit] || 1)) : Number(toPick);
  const toOk = Number.isFinite(toMin) && toMin >= 1 && toMin <= TIMEOUT_MAX_MIN;
  const toEnd = toOk && Number.isFinite(from) ? from + toMin * 60000 : NaN;
  const vcEnd = vcDays === "0" ? NaN : clock + Number(vcDays) * 86400000;

  // ── 알림 — 제목 · 본문은 종류 · 사유 · 기간으로 자동 채움. 한 번 고치면 그 뒤로는 손대지 않는다 ──
  const what: { k: string; v: string } =
    kind === "voice" ? { k: "조치", v: "음성 XP 정지" }
      : kind === "xpstop" ? { k: "XP 획득 중단", v: Number.isFinite(stopEnd) ? `${stopDays}일(${mdhm(stopFrom)} ~ ${mdhm(stopEnd)} KST)` : "XP 획득 중단" }
      : kind === "warn" ? { k: "조치", v: "경고" }
      : kind === "timeout" ? { k: "계정 이용 제한", v: Number.isFinite(toEnd) ? `TIME OUT ${durText(toMin)}(${mdhm(from)} ~ ${mdhm(toEnd)} KST)` : "TIME OUT" }
      : kind === "kick" ? { k: "조치", v: "서버 추방" }
      : isVc(kind) ? { k: `음성채널 ${NAME[kind]}`, v: vcDays === "0" ? "기간 없음" : `${vcDays}일(${mdhm(clock)} ~ ${mdhm(vcEnd)} KST)` }
      : { k: "조치", v: "서버 차단" };
  // 이름을 모르면(ID 로만 고른 XP 기록 없는 유저) 「회원님」
  const auto = autoNotice(kind, who && who.name !== who.userId ? who.name : "", reason, what);
  const noticeTitle = notice.edited ? notice.title : auto.title;
  const noticeContent = notice.edited ? notice.content : auto.content;
  const noticeType = kind === "warn" ? "경고" : "제재"; // 서버가 보내는 알림 종류와 같다
  const editNotice = (patch: Partial<Pick<NoticeForm, "title" | "content">>) =>
    setNotice((n) => ({ ...n, title: n.edited ? n.title : auto.title, content: n.edited ? n.content : auto.content, ...patch, edited: true }));
  const noticeOn = !held;
  const noticeReady = !notice.send || (!!noticeTitle.trim() && !!noticeContent.trim());

  const reasonOk = reason.trim().length >= 1;
  const ready = !!who && !wait && !busy && !held && noticeReady && fromOk && (
    kind === "voice" ? !!t?.hasXp
      : kind === "xpstop" ? !!t?.hasXp && Number.isFinite(stopEnd) && stopEnd > clock
      : reasonOk && (kind !== "timeout" || toOk) && (record || kind === "warn" || isVc(kind) || inGuild));

  const post = async (url: string, body: object) => {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    return { ok: !!r?.ok && !!d?.success, d, error: r ? d?.error || d?.message || "처리에 실패했습니다." : "서버와 통신 중 오류가 발생했습니다." };
  };
  const run = async () => {
    if (!who || !ready) return;
    const userId = who.userId;
    const out = { send: notice.send, dm: notice.dm, title: noticeTitle.trim(), content: noticeContent.trim() };
    setBusy(true);
    let note = NO_NOTE;
    let r;
    if (isMod(kind)) {
      r = await post("/api/admin/sanctions", {
        userId, action: kind, reason: reason.trim(), name: who.name, notice: out, visible,
        ...(kind === "timeout" ? { minutes: toMin } : {}), ...(isVc(kind) ? { days: Number(vcDays) } : {}),
        ...(record ? { record: true, from: new Date(from).toISOString() } : {}),
      });
      if (r.ok && out.send) note = noticeNote(r.d.data?.notice, out.dm);
    } else {
      // 레벨 제재 — 건 다음 그 기록의 알림으로 따로 보낸다
      r = kind === "voice"
        ? await post("/api/admin/users/voice-stop", { userId, off: true, reason: reason.trim(), visible })
        : await post("/api/admin/users/xp-stop", { userId, on: true, from: stop.start === "now" ? "now" : new Date(stopFrom).toISOString(), days: stopDays, reason: reason.trim(), visible });
      if (r.ok && out.send) {
        const n = await post("/api/admin/sanctions", { action: "notice", userId, name: who.name, notice: out, sanctionId: r.d.data?.sanctionId || "" });
        note = n.ok ? noticeNote(n.d.data?.notice, out.dm) : { text: "알림 발송에 실패했습니다.", bad: true };
      }
    }
    setBusy(false);
    setConfirm(false);
    if (r.ok) {
      const msg = isMod(kind) && !record ? DONE[kind] : r.d.message || "처리했습니다.";
      toast(`${msg}${note.text ? ` ${note.text}` : ""}`, note.bad);
      onDone(userId);
      onClose();
      return;
    }
    // 추방 · 차단은 알림을 먼저 보낸다 — 조치가 실패해도 알림이 갔으면 함께 알린다
    const sent = !!(r.d?.data?.notice?.inboxId || r.d?.data?.notice?.dmSent);
    toast(`${r.error}${sent ? " 알림은 이미 보냈습니다." : ""}`, true);
    if (sent) onDone(userId);
  };
  const submit = () => {
    if (!ready) return;
    if (!record && (kind === "kick" || kind === "ban")) setConfirm(true);
    else void run();
  };
  const pickKind = (k: Kind) => {
    if (t && !t.hasXp && isXp(k)) return toast("XP 기록이 없는 유저입니다.", true);
    // 기록만 남길 수 없는 종류로 바꾸면 알림을 다시 켠다(기록만을 켤 때 꺼 둔 것)
    if (recordOn && !canRecord(k)) { setRecordOn(false); setNotice((n) => ({ ...n, send: true })); }
    setKind(k);
  };
  const askLift = (k: Kind, line?: string) => who && setLift({ userId: who.userId, name: who.name, kind: k, line });
  const red = !record && (kind === "kick" || kind === "ban");
  const state = (v: string) => (!who ? "—" : wait ? "확인 중" : cur?.failed ? "확인 못 함" : v);

  return (
    <>
      <FormSheet open onClose={onClose} title="제재" width={1080} flush busy={busy} onSubmit={submit}
        sub={fixed ? (
          <>
            <span>{fixed.name}</span>
            {fixed.username && <span className="ml-2 text-[#8a8a8a]">@{fixed.username}</span>}
          </>
        ) : undefined}
        head={fixed ? undefined : <TargetPick who={who} onPick={(w) => { setWho(w); setLoaded(null); void loadTarget(w.userId); }} onClear={() => { asked.current = ""; setWho(null); setLoaded(null); }} />}
        footer={
          <>
            <Btn variant="secondary" className="flex-1 md:flex-none" onClick={onClose}>{held ? "닫기" : "취소"}</Btn>
            {held ? (
              <Btn className={SAN_BTN} onClick={() => askLift(kind, kind === "xpstop" && xpStop ? `${dt(xpStop.from)} ~ ${dt(xpStop.until)}` : kind === "voice" && voiceOff?.at ? `${dt(voiceOff.at)}부터` : undefined)}>해제</Btn>
            ) : (
              <Btn type="submit" variant={red ? "danger" : "primary"} className={SAN_BTN} disabled={!ready}>
                <SwapLabel swap={busy} to="처리 중…">{record ? "기록하기" : GO[kind]}</SwapLabel>
              </Btn>
            )}
          </>
        }
      >
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {/* md 최소 높이 — 종류를 바꿔도 창 높이가 그대로. 화면이 낮으면 창이 다 들어가게 줄고(사유 칸이 줄어든다) 안쪽 스크롤은 없다 */}
          <div className="flex flex-col md:flex-row min-h-[730px] md:min-h-[min(668px,calc(84dvh-154px))]">
            {/* 왼쪽 — 종류 · 지금 상태 · 기간 · 사유 · 스위치 둘 */}
            <div className="shrink-0 md:w-[420px] min-w-0 px-5 md:px-6 pt-5 pb-6 flex flex-col">
              <p className={SAN_LAB}>종류</p>
              {GROUPS.map((g, gi) => (
                <div key={g.l} className={`md:flex md:items-center md:gap-3 py-2.5 ${gi < GROUPS.length - 1 ? "border-b border-[#f0f0f0]" : ""}`}>
                  <p className="shrink-0 md:w-[52px] mb-2 md:mb-0 text-[12px] font-bold text-[#8a8a8a]">{g.l}</p>
                  <div className="min-w-0 flex flex-wrap gap-1.5">
                    {g.kinds.map((k) => {
                      const on = kind === k;
                      const off = !on && !!t && !t.hasXp && isXp(k);
                      return (
                        <button key={k} type="button" aria-pressed={on} aria-disabled={off || undefined} onClick={() => pickKind(k)}
                          className={`shrink-0 h-8 px-3.5 rounded-full border text-[13px] font-bold leading-[30px] whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/30 ${
                            on ? (k === "kick" || k === "ban" ? "bg-[#e91e3f] border-[#e91e3f] text-white" : "bg-[#131313] border-[#131313] text-white")
                              : off ? "bg-white border-[#e0e0e0] text-[#8a8a8a] opacity-40 cursor-default"
                              : "bg-white border-[#e0e0e0] text-[#5a5a5a] hover:border-[#131313] hover:text-[#131313]"
                          }`}>
                          {NAME[k]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {/* 📌 2026-12-14 운영자 "사유 칸 넘 작아" — 사유 칸이 왼쪽 판 남는 높이를 다 채운다 */}
              <div className="mt-4 flex-1 flex flex-col">
                {kind === "voice" && (
                  <div className="mb-4">
                    <SanState k="음성 XP" bad={!!voiceOff}>{state(voiceOff ? "정지 중" : "정상")}</SanState>
                    {voiceOff && (
                      <dl className="mt-3">
                        {voiceOff.at && <DefRow k="정지"><span className="tabular-nums">{dt(voiceOff.at)}</span></DefRow>}
                        {voiceOff.by && <DefRow k="처리">{voiceOff.by}</DefRow>}
                      </dl>
                    )}
                  </div>
                )}
                {kind === "xpstop" && (xpStop ? (
                  <>
                    <SanState k="XP 획득" bad={STOP_META[xpStop.status].tone === "bad"}>{STOP_META[xpStop.status].state}</SanState>
                    <dl className="mt-3">
                      <DefRow k="기간"><span className="tabular-nums">{dt(xpStop.from)} ~ {dt(xpStop.until)}</span></DefRow>
                      {xpStop.by && <DefRow k="처리">{xpStop.by}</DefRow>}
                      {xpStop.reason && <DefRow k="사유">{xpStop.reason}</DefRow>}
                    </dl>
                  </>
                ) : (
                  <>
                    <div className="min-w-0">
                      <p className={SAN_LAB}>시작</p>
                      <PickChips options={STOP_START} value={stop.start} onChange={(v) => setStop((f) => ({ ...f, start: v === "at" ? "at" : "now" }))} />
                      <DateTimeInput aria-label="시작 시각" disabled={stop.start !== "at"} value={stop.at} onChange={(e) => setStop((f) => ({ ...f, at: e.target.value }))} className={`${inputClass} mt-2 tabular-nums sm:!w-60`} />
                    </div>
                    <div className="mt-4 mb-4 min-w-0">
                      <p className={SAN_LAB}>기간</p>
                      <Inline>
                        <input type="number" min={1} max={STOP_MAX_DAYS} aria-label="일수" placeholder="일수" value={stop.days}
                          onChange={(e) => setStop((f) => ({ ...f, days: e.target.value === "" ? "" : String(Math.min(STOP_MAX_DAYS, Math.max(1, Math.trunc(Number(e.target.value)) || 1))) }))}
                          className={numClass} />
                        일
                      </Inline>
                      <p className={END}>끝<b className="ml-1.5 text-[#131313]">{Number.isFinite(stopEnd) ? fmtEnd(stopEnd) : "—"}</b></p>
                    </div>
                  </>
                ))}
                {/* 기록만 — 디스코드에서 직접 건 시각 / 아니면 디스코드 상태 한 줄(경고 · 음성채널 제재엔 없다) */}
                {record ? (
                  <div className="mb-4 min-w-0">
                    <p className={SAN_LAB}>시작</p>
                    <DateTimeInput aria-label="시작 시각" value={recordAt} max={kstInput(clock)} onChange={(e) => setRecordAt(e.target.value)} className={`${inputClass} tabular-nums sm:!w-60`} />
                  </div>
                ) : (kind === "timeout" || kind === "kick" || kind === "ban") && (
                  <div className="mb-4">
                    <SanState k="디스코드" bad={banned || !!timeoutTil}>
                      {state(banned ? "차단됨" : !ds ? "확인 못 함" : !inGuild ? "서버에 없음" : timeoutTil ? `타임아웃 ~${dt(timeoutTil)}` : "서버에 있음")}
                    </SanState>
                  </div>
                )}
                {/* 📌 2026-11-15 음성채널 제재 — 걸려 있으면 지금 끝과 [해제], 다시 걸면 새 기간으로 바뀐다 */}
                {isVc(kind) && (
                  <div className="mb-4 min-w-0">
                    {vcNow && (
                      <dl className="mb-4">
                        <DefRow k="현재">
                          <span className="inline-flex items-center gap-2 tabular-nums">{vcNow.until ? `~${dt(vcNow.until)}` : "기간 없음"}
                            <Btn variant="ghost" size="sm" className="!h-6 !px-2" onClick={() => askLift(kind, vcNow.until ? `~ ${dt(vcNow.until)}` : "기간 없음")}>해제</Btn>
                          </span>
                        </DefRow>
                      </dl>
                    )}
                    <p className={SAN_LAB}>기간</p>
                    <PickChips options={VC_PICKS} value={vcDays} onChange={setVcDays} />
                    <p className={END}>끝<b className="ml-1.5 text-[#131313]">{vcDays === "0" ? "기간 없음" : fmtEnd(vcEnd)}</b></p>
                  </div>
                )}
                {/* 타임아웃 기간 — 고르기 칩, 「직접」이면 수 · 단위 칸(그 단위의 끝 28일까지) */}
                {kind === "timeout" && (
                  <div className="mb-4 min-w-0">
                    <p className={SAN_LAB}>기간</p>
                    <PickChips options={TO_PICKS} value={toPick} onChange={setToPick} />
                    {toCustom && (
                      <Inline className="mt-2">
                        <input type="number" min={1} max={toUnitMax(toUnit)} aria-label="길이" placeholder="길이" autoFocus value={toNum}
                          onChange={(e) => setToNum(e.target.value === "" ? "" : String(Math.min(toUnitMax(toUnit), Math.max(1, Math.trunc(Number(e.target.value)) || 1))))}
                          className={numClass} />
                        <Segmented options={TO_UNITS} value={toUnit}
                          onChange={(v) => {
                            setToUnit(v);
                            setToNum((n) => (n === "" ? "" : String(Math.min(toUnitMax(v), Math.max(1, Math.trunc(Number(n)) || 1)))));
                          }} />
                      </Inline>
                    )}
                    <p className={END}>끝<b className="ml-1.5 text-[#131313]">{Number.isFinite(toEnd) ? fmtEnd(toEnd) : "—"}</b></p>
                  </div>
                )}
                {!held && <Reason value={reason} onChange={setReason} />}
                {(!held || kind === "ban") && (
                  <div className={`${held ? "" : "mt-3"} flex flex-wrap items-center gap-x-7 gap-y-3`}>
                    <Toggle label="서포터즈에게 보이기" on={visible} onChange={setVisible} disabled={held} />
                    <Toggle label="기록만 남기기" on={record} disabled={!canRecord(kind)}
                      onChange={(v) => { setRecordOn(v); setNotice((n) => ({ ...n, send: !v })); }} />
                  </div>
                )}
              </div>
            </div>
            {/* 오른쪽 — 알림(걸 때만 — 해제 · 이미 차단된 사람에는 잠긴 스위치만). 끄면 미리보기 · 칸을 둔 채 흐리게 */}
            <div className="flex-1 min-w-0 px-5 md:px-6 pt-5 pb-6 bg-[#fafafa] border-t md:border-t-0 md:border-l border-[#ededed]">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
                <span className="text-[14px] font-black text-[#131313]">알림</span>
                {noticeOn ? (
                  <>
                    <Switch on={notice.send} onChange={(v) => setNotice((n) => ({ ...n, send: v }))} label="알림 보내기" />
                    <Segmented options={NOTICE_TO} value={notice.dm ? "dm" : "inbox"} disabled={!notice.send}
                      onChange={(v) => setNotice((n) => ({ ...n, dm: v === "dm" }))} className="ml-auto" />
                    <button type="button" disabled={!notice.send} onClick={() => setNoticeEdit((v) => !v)}
                      className="shrink-0 ml-1 rounded text-[12px] font-bold text-[#131313] underline underline-offset-[3px] outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/30 disabled:opacity-40">
                      {noticeEdit ? "미리보기" : "고치기"}
                    </button>
                  </>
                ) : (
                  <Switch on={false} onChange={() => {}} disabled label="알림 보내기" />
                )}
              </div>
              {noticeOn && (
                <>
                  <div className={`mt-4 ${notice.send ? "" : "opacity-40"}`}>
                    {noticeEdit ? (
                      <>
                        <div className="min-w-0">
                          <p className={SAN_LAB}>제목</p>
                          <input type="text" maxLength={100} value={noticeTitle} aria-label="알림 제목" disabled={!notice.send}
                            onChange={(e) => editNotice({ title: e.target.value })}
                            className={inputClass} />
                        </div>
                        <div className="mt-4 min-w-0">
                          <p className={SAN_LAB}>본문</p>
                          <textarea rows={9} maxLength={2000} value={noticeContent} aria-label="알림 본문" disabled={!notice.send}
                            onChange={(e) => editNotice({ content: e.target.value })}
                            className={`${inputClass} block resize-none leading-relaxed`} />
                        </div>
                      </>
                    ) : (
                      // 📌 2026-12-14 운영자 "디코에서 받는 알림화면이랑 사이트와서 보는 제재 내용 둘 다" — 「알림함만」이면 DM 은 흐리게 두고 「보내지 않음」(자리는 그대로)
                      <NoticePreviews notice={{ type: noticeType, title: noticeTitle.trim(), content: noticeContent }} to={who?.name || ""} at={clock} dm={notice.dm} />
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </FormSheet>
      <ConfirmDialog open={confirm} danger busy={busy} title={kind === "ban" ? "차단" : "추방"} confirmLabel={kind === "ban" ? "차단" : "추방"} onCancel={() => setConfirm(false)} onConfirm={run}
        body={confirm && who ? (
          <>
            <p className="font-bold text-[#131313] break-keep">{who.name}</p>
            <p className="mt-1 break-keep whitespace-pre-line">{reason.trim()}</p>
            <p className="mt-1">{notice.send ? (notice.dm ? "알림함 + DM" : "알림함만") : "알림 없음"}</p>
          </>
        ) : null} />
      <LiftDialog lift={lift} onClose={() => setLift(null)} toast={toast} onDone={(l) => { onDone(l.userId); onClose(); }} />
    </>
  );
}
