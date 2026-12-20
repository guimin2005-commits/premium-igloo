"use client";

import React, { useState, useEffect, useLayoutEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Dropdown from "../../components/Dropdown";
import GrantDmBox from "./GrantDmBox";
import LoadPicker from "./LoadPicker";
import XpGrantDm from "./XpGrantDm";
import PromoOverlay from "@/app/level/PromoOverlay";
import { VOICE_TIERS, tierPaint, tierText } from "@/lib/voiceTiers";
import { POINT_RATE } from "@/lib/pointRate";
import { parseTargetKeys, MAX_TARGETS } from "@/lib/adminTargetKeys";
import { groupOrders } from "@/lib/orderGroups";
import { BOOSTER_LADDER_MAX } from "@/lib/booster";
import { QUEST_REASONS, QUEST_METRICS, QUEST_DAY_LABELS, questReasonOf, questCondLabel, questTimed } from "@/lib/questKinds";
import {
  AdminPage,
  AdminTabs,
  Segmented,
  Panel,
  PanelGrid,
  FieldRow,
  Inline,
  BigNum,
  StatCell,
  StatGrid,
  SetRow,
  HintLabel,
  inputClass,
  numClass,
  labelClass,
  fieldNote,
  Toggle,
  Switch,
  Btn,
  SaveBar,
  SearchInput,
  StatusChip,
  DataTable,
  DetailPane,
  useNotice,
  useToast,
  ChoiceChip,
  FormSheet,
  ConfirmDialog,
  useAdminGuard,
  backdropClose,
  MoreMenu,
  RowMenu,
  UnderlineTabs,
  dayLabel,
  useMedia,
  sfxTick,
} from "../ui";
import type { Column, MenuItem } from "../ui";
import { getLevelByXp } from "@/lib/leveling";
import { LedgerItem, PeriodPills, TargetTags, batchRows, byDay, dayHead, daySum, periodSpan, type LBatch, type LRow, type PeriodV, type StatusOf } from "./ledgerParts";
import ItemPicker from "../ItemPicker";

const CHANNEL_TYPE_LABEL: Record<string, string> = { text: "텍스트", voice: "음성", category: "카테고리" };
const CHANNEL_TYPE_ICON: Record<string, string> = { text: "#", voice: "🔊", category: "📁" };
const REASON_LABEL: Record<string, string> = { chat: "채팅", voice: "음성", attend: "출석", effect: "효과", "effect-levelup": "레벨업 효과" };
const PERIOD_LABEL: Record<string, string> = { daily: "일일", weekly: "주간", monthly: "월간" };

// 📌 주기별 무작위 노출 개수 — 등록된 퀘스트 중 매 주기마다 이 개수만큼 뽑아 보여준다 (0이면 전부)
//    rr: 주기별 퀘스트 바꾸기(리롤) 무료 횟수 — 유저마다 그 주기에 아직 달성하지 않은 퀘스트를 이만큼 무료로 다른 퀘스트로(0 = 무료 없음 · 최대 5, lib/questKinds.js "바꾸기")
//    price: 무료를 다 쓴 뒤 1회마다 내는 빙옥(0 = 유료 끔 · 0~100 · 횟수 제한 없음) · priceDef: 칸이 없을 때 값(2026-10-11)
const QUEST_PICK_FIELDS = [
  { period: "daily", key: "questPickDaily", rr: "questRerollDaily", price: "questRerollPriceDaily", priceDef: 1, every: "매일 자정" },
  { period: "weekly", key: "questPickWeekly", rr: "questRerollWeekly", price: "questRerollPriceWeekly", priceDef: 2, every: "매주 월요일" },
  { period: "monthly", key: "questPickMonthly", rr: "questRerollMonthly", price: "questRerollPriceMonthly", priceDef: 3, every: "매월 1일" },
];
const PICK_KEYS = QUEST_PICK_FIELDS.flatMap((f) => [f.key, f.rr, f.price]);
// 📌 무료 바꾸기 칸이 없을 때 값 — 3회(아래 SETTING_DEFAULT questReroll* 와 같은 값. 예전 1 이 칸 · 요약 · 되돌리기 바탕에 남아 있었다)
const REROLL_FREE_DEF = 3;
const pickDefault = (k: string) => QUEST_PICK_FIELDS.find((f) => f.price === k)?.priceDef ?? (k.startsWith("questReroll") ? REROLL_FREE_DEF : 0);
// 주기 요약의 바꾸기 꼬리 — "· 바꾸기 무료 1 · 그다음 빙옥 1" · 무료만 "· 바꾸기 무료 1" · 유료만 "· 바꾸기 빙옥 1" · 둘 다 0 이면 없음
const rerollSummary = (free: number, price: number) =>
  free > 0 && price > 0 ? ` · 바꾸기 무료 ${free} · 그다음 빙옥 ${price}`
  : free > 0 ? ` · 바꾸기 무료 ${free}`
  : price > 0 ? ` · 바꾸기 빙옥 ${price}`
  : "";

// 📌 강화 정책 — 채팅(구간 상승)·음성(가산) 각각 단계당 효과·최대 단계·비용 곡선 (lib/enhance.js 와 같은 키)
const ENHANCE_FIELDS: {
  kind: string;
  label: string;
  fields: { key: string; label: string; def: number; min: number; max: number; note?: string }[];
}[] = [
  { kind: "chat", label: "채팅", fields: [
    { key: "chatEnhanceStep", label: "단계당 +XP", def: 50, min: 0, max: 1_000_000, note: "최소·최대 양끝에 더해집니다" },
    { key: "chatEnhanceMax", label: "최대 단계", def: 10, min: 0, max: 100, note: "0 이면 강화 없음" },
    { key: "chatEnhanceBaseCost", label: "1단계 비용", def: 20000, min: 0, max: 1_000_000_000 },
    { key: "chatEnhanceCostGrowthPct", label: "단계당 비용 상승 %", def: 50, min: 0, max: 1000, note: "매 단계 복리로 오릅니다" },
  ] },
  { kind: "voice", label: "음성", fields: [
    { key: "voiceEnhanceStep", label: "단계당 +XP", def: 300, min: 0, max: 1_000_000, note: "음성 1회 지급에 더해집니다" },
    { key: "voiceEnhanceMax", label: "최대 단계", def: 10, min: 0, max: 100, note: "0 이면 강화 없음" },
    { key: "voiceEnhanceBaseCost", label: "1단계 비용", def: 50000, min: 0, max: 1_000_000_000 },
    { key: "voiceEnhanceCostGrowthPct", label: "단계당 비용 상승 %", def: 50, min: 0, max: 1000, note: "매 단계 복리로 오릅니다" },
  ] },
];
// 강화 표의 열 머리 — 채팅/음성이 같은 네 칸이라 행=종류, 열=항목인 작은 표로 그린다
const ENHANCE_COLS = ["단계당 +XP", "최대 단계", "1단계 비용", "비용 상승 %"];
// 📌 2026-11-14 시안 2 — 강화 표 머리 말풍선 · 값 단위(예전 표 아래 한 줄 설명을 머리 이름에 올리면 뜨게)
const ENHANCE_HINT = ["채팅은 최소와 최대 양끝, 음성은 1회 지급에 더해집니다", "0이면 강화 없음", undefined, "매 단계 복리로 오릅니다"];
const ENHANCE_UNIT = ["XP", "단계", "XP", "%"];
// 판 안 줄의 ✕(단계 · 규칙 삭제) — PC 는 줄에 올렸을 때만, 폰은 늘
const ROW_X = "absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 inline-flex items-center justify-center rounded-full text-[11px] text-[#a3a3a3] hover:text-[#d01634] transition-opacity outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100";
// 초 → 「5분」 · 「1분 30초」(1분 아래는 비움) — 음성 지급 주기 아래 작은 글
const secText = (v: unknown) => {
  const s = Math.floor(Number(v) || 0);
  if (s < 60) return "";
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ""}` : r ? `${m}분 ${r}초` : `${m}분`;
};

const MUTE_MODES = [{ v: "off", l: "제한 없음" }, { v: "reduce", l: "감소" }, { v: "block", l: "차단" }];
// 📌 2026-10-25 헤드셋 끔은 늘 차단(아래 「헤드셋 끔」 줄) — 그래서 any 는 사실상 마이크만 끈 사람에게 걸리고,
//    both 는 헤드셋까지 끈 사람(이미 차단)에게만 걸려 음소거 처리 · 감소 비율이 아무 효과가 없다(= 헤드셋 끔만 막음)
const MUTE_TARGETS = [{ v: "both", l: "헤드셋 끔만" }, { v: "any", l: "마이크만 꺼도" }];

// ── 탭 ──────────────────────────────────────────────────────
//    운영 흐름대로 네 갈래다: 규칙을 정하고(정책 — XP 가 얼마나 · 언제 더 붙는지) → 역할에 잇고(역할) →
//    돌릴 것을 만들고(퀘스트) → 주고 확인한다(지급·내역).
//    📌 2026-10-17 관리 화면 정리 — 「콘텐츠」 탭을 「퀘스트」로 바꿨다. 채널 정책 · 기간제 부스트는 XP 정책이라 정책 탭(XP 이벤트 · 채널 정책)으로 옮겼다.
//       알림 채널 패널 5개는 봇 메시지 「보내는 곳」, 서포터즈는 서포터즈 › 설정, RANKER 는 시즌 전환, ARCTIC 상점 공개는 상점 관리 › 설정으로 옮겼다.
const TAB_ORDER: { id: string; short: string }[] = [
  { id: "policy", short: "정책" },
  { id: "roles", short: "역할" },
  { id: "quests", short: "퀘스트" },
  { id: "ledger", short: "지급·내역" },
];

// 📌 ?sec= — 그 패널(id="sec-…")로 한 번 스크롤한다(기능 검색 · 다른 화면의 바로가기). 모르는 값이면 스크롤하지 않는다.
//    tier · inventory 는 옛 패널(음성 티어 역할 일괄 연결 · 인벤토리 표기) — 합친 표 / 역할 탭 첫 패널로
const SEC_ANCHOR: Record<string, Record<string, string>> = {
  // 📌 2026-11-14 시안 2 — 「XP 이벤트」 판을 핫타임 · 기간제 부스트 두 판으로 나눴다(events 는 핫타임 판으로)
  //    2026-11-14 개편 4단계 — 공개(public) · 승급 미리보기(promo) · XP 초기화(reset)는 머리 ⋯ 메뉴의 창(?open=), 기간제 부스트(boosts)는 「일정」
  policy: { xp: "xp", streak: "streak", booster: "booster", muting: "muting", afk: "afk", enhance: "enhance", channels: "channels" },
  roles: { reward: "reward", tier: "reward", inventory: "reward", protected: "protected" },
  quests: { quests: "quests" },
  ledger: { grant: "grant", logs: "logs" },
};
// 📌 다른 화면으로 옮긴 패널의 옛 주소 → 그 화면으로 넘겨준다(글쓰기 「채널 없음」 · ARCTIC 「비공개」 · 서포터즈 「역할 지정」 · 북마크).
//    mute 는 예전 '음소거 · 퇴장' 묶음의 공개 토글을 찾는 주소 — 그 주소를 쓰는 곳(ARCTIC 상점 비공개 안내)은 상점 공개를 찾는다 → 상점 관리 › 설정
const MOVED_SEC: Record<string, Record<string, string>> = {
  policy: {
    levelup: "/admin/messages?key=levelUp",
    rolegrant: "/admin/messages?key=roleGrant",
    attendnotice: "/admin/messages?key=autoAttend",
    notice: "/admin/messages?key=noticePost",
    expiry: "/admin/messages?key=expiryReminder",
    mute: "/admin/shop?open=settings",
    // 📌 2026-11-14 핫타임은 「일정」으로 옮겼다
    hottime: "/admin/schedule",
    events: "/admin/schedule",
    boosts: "/admin/schedule",
    public: "/admin/bot?tab=policy&open=levelPublic",
  },
  roles: {
    promo: "/admin/bot?tab=roles&open=promo",
    supporter: "/admin/supporters?tab=settings",
    ranker: "/admin/role-migration?tab=ranker",
  },
  ledger: {
    reset: "/admin/bot?tab=ledger&open=reset",
  },
};
// 옛 「콘텐츠」 탭 주소(기능 검색 · 북마크 — tab=content&sec=quests|boosts|channels) — 채널 정책 · 기간제 부스트는 정책 탭, 나머지는 퀘스트 탭
const fromContentTab = (sec: string) => (sec === "boosts" || sec === "channels" ? { tab: "policy", sec } : { tab: "quests", sec: "quests" });

const fmtDateTime = (v: string | Date) => {
  const d = new Date(v);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

// 같은 건(_id)은 한 번만 — 앞의 것을 남긴다(아이템 지급 내역 더 보기의 겹친 건 · app/admin/shop 과 같은 함수)
const uniqById = <T extends { _id?: unknown }>(rows: T[]) => {
  const seen = new Set<string>();
  return rows.filter((r) => {
    const k = String(r?._id);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};
// 📌 아이템 지급 내역 쪽 크기 · 다시 읽기 한도 — app/api/admin/items/grant 의 PAGE · PAGE_MAX 와 같은 값
const ITEM_GRANT_PAGE = 300;
const ITEM_GRANT_MAX = 3000;

// datetime-local 입력값 ↔ Date 변환 (로컬 시간 기준)
const toLocalInput = (v: string | Date) => {
  const d = new Date(v);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const ts = (v: string | Date) => new Date(v).getTime();

// 📌 지급 내역 한 줄 — 봇 자동 지급(XpLog) · 관리자 수동 지급(Payout) · 아이템 지급(Purchase 운영진 지급) · 지급 대기열(Payout 대기 · 실패)을
//    한 모양으로 맞춘 것. src 로 어느 쪽인지 구분하고, 한쪽에만 있는 값(채널명 · 처리 상태 · 수량)은 선택 항목으로 둔다.
//    payout · grant — 줄 끝 동작(지급 취소 · 지급 완료 · 사유 · 회수)이 쓰는 원본
type PayoutDoc = {
  _id: string; userName?: string; userId?: string; amount?: number; currency?: string; reason?: string;
  status?: string; error?: string; source?: string; kind?: string; createdAt: string;
};
type GrantGroup = {
  _id: string; ids?: string[]; userName?: string; userId?: string; itemRef?: string; itemName?: string; qty?: number;
  days?: number; adminNote?: string; status: string; createdAt: string;
};
// 📌 2026-11-15 지급 내역 두 보기 — 운영진 지급(수동 XP · 빙옥 · 아이템 · 대기열) | 봇 자동(채팅 · 음성 · 출석 · 효과, /api/xp-logs). 줄 모양은 ./ledgerParts
type LedgerView = "staff" | "bot";
const STAFF_FILTERS = [
  { v: "", l: "전체" },
  { v: "xp", l: "XP" },
  { v: "point", l: "빙옥" },
  { v: "item", l: "아이템" },
  { v: "pending", l: "대기" },
  { v: "failed", l: "실패" },
];
const BOT_FILTER_LIST = [
  { v: "", l: "전체" },
  { v: "chat", l: "채팅" },
  { v: "voice", l: "음성" },
  { v: "attend", l: "출석" },
  { v: "effect", l: "효과" },
];
// 예전 주소 ?filter= — 봇 사유는 봇 자동 보기로, manual(수동) · item · pending 은 운영진 지급 보기로
const viewOfFilter = (f: string | null): { view: LedgerView; filter: string } | null =>
  f === null ? null
  : BOT_FILTER_LIST.some((x) => x.v === f && f) ? { view: "bot", filter: f }
  : f === "manual" ? { view: "staff", filter: "" }
  : STAFF_FILTERS.some((x) => x.v === f) ? { view: "staff", filter: f }
  : { view: "staff", filter: "" };
// 지급 칸 — 금액 빠른 단추(더하기)
const QUICK_XP = [[10000, "+1만"], [50000, "+5만"], [100000, "+10만"], [500000, "+50만"]] as const;
const QUICK_POINT = [[10, "+10"], [50, "+50"], [100, "+100"], [500, "+500"]] as const;
// 📌 2026-11-15 지급 칸 ② 「사람마다」 금액 한 줄(1위 · 2위 …) · 「자주 쓰는 지급」 한 개(app/api/admin/grant-presets — 지금 칸에 적힌 그대로)
type GrantSlot = { target: string; amount: string };
const blankSlots = (): GrantSlot[] => [{ target: "", amount: "" }, { target: "", amount: "" }, { target: "", amount: "" }];
type GrantPreset = {
  id: string; name: string; kind: GrantKind; dir: "give" | "take"; mode: "same" | "each"; amount: number; target: string;
  slots: { amount: number; target: string }[]; reason: string; dm: boolean;
  item: { itemId: string; daysMode: string; days: string; qty: string } | null;
};
// 지급 대기열 출처(Payout.source) — 대기 줄의 구분 칩
const PAYOUT_SOURCE: Record<string, string> = { manual: "수동", admin: "수동", quest: "퀘스트", code: "코드", referral: "초대", etc: "기타" };
// 지급 대기열 상태 — 수동 · 대기 줄의 칩
const payoutChip = (s?: string | null): { l: string; tone: "ok" | "warn" | "bad" | "info" } =>
  s === "paid" ? { l: "완료", tone: "ok" } : s === "failed" ? { l: "실패", tone: "bad" } : s === "processing" ? { l: "처리 중", tone: "info" } : { l: "대기", tone: "warn" };
// 지급 취소 — 아직 지급되지 않은 XP 건(대기 · 실패)만(app/api/payout DELETE 와 같은 조건) · 지급 완료 — 대기로 남은 빙옥 기록만(PUT)
const payoutCancelable = (p?: PayoutDoc) => !!p && p.currency !== "point" && (p.status === "pending" || p.status === "failed");
const payoutCompletable = (p?: PayoutDoc) => !!p && p.currency === "point" && p.status === "pending";

// 📌 수동 지급 — 한 폼에서 XP · 빙옥 · 아이템을 고른다. 아이템 기간은 영구/7일/30일/직접 입력.
type GrantKind = "xp" | "point" | "item";
const GRANT_KINDS = [{ v: "xp", l: "XP" }, { v: "point", l: "빙옥" }, { v: "item", l: "아이템" }];
const ITEM_GRANT_DAYS = [{ v: "0", l: "영구" }, { v: "7", l: "7일" }, { v: "30", l: "30일" }, { v: "custom", l: "직접 입력" }];
// 📌 dm — 「DM 알림」(2026-10-28) 켜면 받은 사람마다 봇이 「운영진 지급」 DM 한 통(여러 개면 ×N 한 통 · 역할 아이템은 봇 지급 DM 이 이미 간다)
//    dmTitle · dmBody — 지급 창에서 고친 DM 제목 · 본문(2026-10-29, 이번 지급만 · null = 틀 그대로 — ./GrantDmBox.tsx)
const EMPTY_ITEM_GRANT = { itemId: "", daysMode: "0", days: "", target: "", reason: "", qty: "1", dm: false, dmTitle: null as string | null, dmBody: null as string | null };
const GRANT_STATUS: Record<string, { l: string; tone: "ok" | "warn" | "neutral" }> = {
  pending: { l: "지급 대기", tone: "warn" },
  completed: { l: "보유", tone: "ok" },
  expired: { l: "만료", tone: "neutral" },
  refunded: { l: "회수", tone: "neutral" },
  cancelled: { l: "취소", tone: "neutral" },
};

const EMPTY_ROLE = { roleId: "", rewardLevel: "", buffXp: "", attendBuffXp: "", exclusive: false };
const EMPTY_CHANNEL = { channelId: "", boostXp: "", excluded: false };
const EMPTY_QUEST = {
  id: "", name: "", desc: "", period: "daily", reason: "chat", metric: "count", hourFrom: "", hourTo: "",
  // 📌 2026-10-03 조건 칸 — 요일 · 채널 · 음성 상황 · 하루 기준(lib/questKinds.js normalizeQuestCond 가 대상에 맞게 정리)
  days: [] as number[], channelIds: [] as string[], minPeople: "", live: false, micOn: false, dayMin: "",
  target: 1, rewardXp: 0, rewardPoint: 0, enabled: true, order: 0,
};
// 저장된 퀘스트 → 편집 칸(빈 칸은 "" 로)
const questToForm = (q: any) => ({
  id: q._id, name: q.name, desc: q.desc || "", period: q.period || "daily", reason: q.reason, metric: q.metric,
  hourFrom: q.hourFrom ?? "", hourTo: q.hourTo ?? "",
  days: Array.isArray(q.days) ? q.days : [], channelIds: Array.isArray(q.channelIds) ? q.channelIds : [],
  minPeople: q.minPeople ? String(q.minPeople) : "", live: !!q.live, micOn: !!q.micOn, dayMin: q.dayMin ? String(q.dayMin) : "",
  target: q.target, rewardXp: q.rewardXp, rewardPoint: q.rewardPoint || 0, enabled: q.enabled, order: q.order,
});
const QUEST_WEEKDAYS = [1, 2, 3, 4, 5];
const QUEST_WEEKEND = [0, 6];

// 📌 퀘스트 측정 대상 고르기 — XP 지급 기록(채팅 · 음성 · 출석 · 효과 · 전체) · 활동(봇이 세는 메시지 · 답장 · 반응 …) ·
//    기록(연속 출석 · 구매 · 강화 · 패스 · 퀘스트 완료)을 묶어 보여 준다(lib/questKinds.js)
const QUEST_REASON_OPTIONS = [
  { value: "_log", label: "XP 지급 기록", group: true },
  ...QUEST_REASONS.filter((r) => r.src === "log").map((r) => ({ value: r.v, label: r.l, hint: r.hint, indent: true })),
  { value: "_act", label: "활동", group: true },
  ...QUEST_REASONS.filter((r) => r.src === "act").map((r) => ({ value: r.v, label: r.l, hint: r.hint, indent: true })),
  { value: "_rec", label: "기록", group: true },
  ...QUEST_REASONS.filter((r) => r.src !== "log" && r.src !== "act").map((r) => ({ value: r.v, label: r.l, hint: r.hint, indent: true })),
];
// 📌 대상 · 방식마다 바뀌는 안내(측정 방식 · 목표치)는 늘 두 줄 높이를 잡아 둔다 — 고를 때마다 아래 칸이 오르내리지 않게
//    (fieldNote 12px × leading-relaxed 1.625 × 2줄 ≈ 39px)
const HINT_2LINE = "block min-h-[39px]";
// 목표치 칸 아래 한 줄 — 대상 · 세는 방식마다
const questTargetHint =(reason: string, metric: string) => {
  if (reason === "streak") return "연속 출석 일수 — 주간 · 월간은 이 주기 안에서 이어진 날만 셉니다";
  if (reason === "shop" && metric === "xp") return "ARCTIC 구매에 쓴 XP 합계";
  if (reason === "shop" && metric === "point") return "ARCTIC 구매에 쓴 빙옥 합계";
  if (reason === "shop") return "ARCTIC 구매 건수 — 운영진 지급 · 시즌 패스 보상 · 환불 · 취소 제외";
  if (reason === "enhance") return "강화 횟수 — 1단계 = 1회";
  if (reason === "pass") return "시즌 패스 보상을 받은 칸 수";
  if (reason === "quest") return "이 주기에 보상을 받은 다른 퀘스트 수 (이 퀘스트는 제외)";
  if (metric === "xp") return "달성에 필요한 XP 합계";
  if (metric === "minute") return "달성에 필요한 접속 시간 (분) — 예: 2시간이면 120";
  if (metric === "day") return "기간 안에서 기록이 있는 날 수 (KST) — 하루 기준을 넣으면 그 이상인 날만";
  if (metric === "run") return "기록이 끊기지 않고 이어진 날 수 (KST, 가장 긴 구간)";
  if (metric === "channel") return "기록이 있는 서로 다른 채널 수";
  if (questReasonOf(reason)?.src === "act") return "달성에 필요한 횟수";
  return "달성에 필요한 지급 횟수";
};
// 측정 방식 칸 아래 한 줄 — 대상 · 방식마다
const questMetricHint = (reason: string, metric: string) => {
  const r = questReasonOf(reason);
  const src = r?.src || "log";
  if (src !== "log" && src !== "act" && !(r?.metrics.length && r.metrics.length > 1)) return "이 대상은 정해진 방식으로만 판정합니다.";
  if (metric === "xp") return reason === "shop" ? "쓴 XP의 합계로 판정합니다." : "받은 XP의 합계로 판정합니다.";
  if (metric === "point") return "쓴 빙옥의 합계로 판정합니다.";
  if (metric === "minute") return "음성 채널에 머문 시간(분)으로 판정합니다.";
  const voiceUnit = reason === "voice" ? " 음성은 지급 주기만큼 머문 것만 셉니다." : "";
  if (metric === "day") return `기록이 있는 서로 다른 날 수로 판정합니다. (KST)${voiceUnit}`;
  if (metric === "run") return `가장 길게 이어진 날 수로 판정합니다. (KST)${voiceUnit}`;
  if (metric === "channel") return `기록이 있는 서로 다른 채널 수로 판정합니다.${voiceUnit}`;
  if (src === "act") return reason === "msg" ? "보낸 메시지 수로 판정합니다. 같은 사람은 3초에 한 번만 셉니다." : reason === "vjoin" ? "음성 채널에 들어간 횟수로 판정합니다. 1분에 한 번만 셉니다." : reason === "react" || reason === "reacted" ? "같은 메시지 · 같은 이모지는 하루 한 번만 셉니다." : "횟수로 판정합니다.";
  if (reason === "shop") return "주문 한 줄 = 1건으로 판정합니다.";
  return "XP를 받은 횟수로 판정합니다. (음성은 머문 시간 ÷ 지급 주기)";
};

// 📌 연속 출석 보너스 규칙 — BotSetting.attendStreakRules 한 줄. 입력 중엔 글자로 들고, 정리는 app/api/bot-settings 가 한다
const EMPTY_STREAK_RULE = { days: "", xp: "", point: "", repeat: false };
const MAX_STREAK_RULES = 10; // app/api/bot-settings 와 같은 상한
const STREAK_COLS = ["연속 일수", "XP", "빙옥", "배수마다 반복"];
// 서버는 잘못된 줄(일수 범위 밖 · 보상 없음 · 같은 일수)을 말없이 버린다 — 저장 전에 알려 준다
const streakRuleError = (rows: any): string => {
  if (!Array.isArray(rows)) return "";
  const seen = new Set<number>();
  for (const r of rows) {
    const days = Number(r?.days);
    if (!Number.isInteger(days) || days < 1 || days > 365) return "연속 일수는 1~365 사이로 입력해 주세요.";
    // 서버는 소수점을 버린다(0.5 → 0) — 같은 기준으로 본다
    if (!(Math.floor(Number(r?.xp)) > 0) && !(Math.floor(Number(r?.point)) > 0)) return `${days}일 규칙에 보상이 없습니다.`;
    if (seen.has(days)) return `${days}일 규칙이 두 개입니다.`;
    seen.add(days);
  }
  return "";
};

// 📌 서버 부스터 보상(2026-10-25) — 연속 부스팅 단계 BotSetting.boosterLadder 한 줄. 입력 중엔 글자로 들고, 정리는 app/api/bot-settings(lib/booster.js boosterRewardsOf)가 한다
const EMPTY_LADDER_ROW = { months: "", xp: "", point: "" };
const LADDER_COLS = ["연속 개월", "XP", "빙옥"];
// 서버는 잘못된 줄(개월 범위 밖 · 보상 없음 · 같은 개월)을 말없이 버린다 — 저장 전에 알려 준다
const ladderError = (rows: any): string => {
  if (!Array.isArray(rows)) return "";
  const seen = new Set<number>();
  for (const r of rows) {
    const m = Number(r?.months);
    if (!Number.isInteger(m) || m < 1 || m > 120) return "연속 개월은 1~120 사이로 입력해 주세요.";
    if (!(Math.floor(Number(r?.xp)) > 0) && !(Math.floor(Number(r?.point)) > 0)) return `${m}개월 단계에 보상이 없습니다.`;
    if (seen.has(m)) return `${m}개월 단계가 두 개입니다.`;
    seen.add(m);
  }
  return "";
};

// ── 저장 줄(SaveBar) 용 ─────────────────────────────────────
//    설정은 BotSetting 단일 문서 하나라 정책 · 보호 역할 · 퀘스트 노출이 모두 같은 저장을 탄다.
//    그래서 저장 줄도 하나 — 불러온 값(스냅샷)과 지금 값을 비교해 바뀐 게 있으면 어느 탭에서든 뜬다
//    (예전에는 다른 탭에서 고친 값이 이 탭의 '저장'에 조용히 묻어 나갔다).
//    📌 다른 화면으로 옮긴 칸(알림 채널 · 서포터즈 · RANKER · 상점 공개)은 여기 없다 — POST 도 그 칸을 쓰지 않는다(app/api/bot-settings)
const SETTING_LABEL: Record<string, string> = {
  chatXpMin: "채팅 XP 최소",
  chatXpMax: "채팅 XP 최대",
  chatCooldownSec: "채팅 쿨타임",
  voiceXp: "음성 XP",
  voiceIntervalSec: "음성 지급 주기",
  attendXp: "출석체크 XP",
  attendVoiceMin: "출석 인정 시간",
  attendStreakEnabled: "연속 출석 보너스",
  attendStreakRules: "연속 출석 규칙",
  boosterStartXp: "최초 부스팅 XP",
  boosterStartPoint: "최초 부스팅 빙옥",
  boosterLadder: "연속 부스팅 단계",
  boosterLadderOn: "연속 부스팅 보상",
  ...Object.fromEntries(ENHANCE_FIELDS.flatMap((g) => g.fields.map((f) => [f.key, `${g.label} 강화 ${f.label}`]))),
  muteMode: "음소거 처리",
  muteReducePct: "감소 비율",
  muteTarget: "적용 기준",
  afkCheckOn: "AFK 방지 시스템",
  afkCheckFirstMin: "AFK 방지 첫 확인(혼자)",
  afkCheckMutedMin: "AFK 방지 첫 확인(마이크 끔)",
  afkCheckSanctionMin: "AFK 방지 첫 확인(제재 이력)",
  afkCheckMinMin: "AFK 방지 다음 확인 최소",
  afkCheckMaxMin: "AFK 방지 다음 확인 최대",
  afkCheckReplyMin: "AFK 방지 응답 시간",
  hotTimeOn: "핫타임",
  hotTimeName: "핫타임 이름",
  hotTimeFrom: "핫타임 시작",
  hotTimeUntil: "핫타임 끝",
  hotTimeWeekdayMult: "핫타임 평일 배수",
  hotTimeWeekendMult: "핫타임 금토일 배수",
  levelPublic: "SYSTEM : LEVEL 공개",
  resetOnLeave: "퇴장 시 XP 초기화",
  protectedRoleIds: "보호 역할",
  questPickDaily: "일일 노출 개수",
  questPickWeekly: "주간 노출 개수",
  questPickMonthly: "월간 노출 개수",
  questRerollDaily: "일일 무료 바꾸기",
  questRerollWeekly: "주간 무료 바꾸기",
  questRerollMonthly: "월간 무료 바꾸기",
  questRerollPriceDaily: "일일 유료 바꾸기 값",
  questRerollPriceWeekly: "주간 유료 바꾸기 값",
  questRerollPriceMonthly: "월간 유료 바꾸기 값",
};
// 화면이 비어 있을 때 대신 보여 주던 값 — 비교 · 변경 목록에서도 같은 값으로 친다
const SETTING_DEFAULT: Record<string, number> = {
  boosterStartXp: 150000,
  boosterStartPoint: 30,
  chatXpMin: 50,
  chatXpMax: 500,
  attendVoiceMin: 60,
  questPickDaily: 0,
  questPickWeekly: 0,
  questPickMonthly: 0,
  questRerollDaily: 3,
  questRerollWeekly: 3,
  questRerollMonthly: 3,
  questRerollPriceDaily: 1,
  questRerollPriceWeekly: 2,
  questRerollPriceMonthly: 3,
  ...Object.fromEntries(ENHANCE_FIELDS.flatMap((g) => g.fields.map((f) => [f.key, f.def]))),
};
const SETTING_TEXT = new Set(["attendStreakRules", "boosterLadder"]);
// 입력칸은 문자열, 서버 값은 숫자 · 빈 값은 기본값처럼 — 겉보기가 같으면 같은 값으로 본다
const normSetting = (k: string, v: any) => {
  if (k === "resetOnLeave" || k === "levelPublic" || k === "attendStreakEnabled" || k === "hotTimeOn" || k === "boosterLadderOn") return String(!!v);
  // 핫타임 기간 — 서버는 ISO 글자, 입력칸은 그날 0시(KST) ISO 로 넣으므로 시각으로 맞춰 비교한다
  if (k === "hotTimeFrom" || k === "hotTimeUntil") { const t = v ? new Date(v).getTime() : NaN; return Number.isFinite(t) ? String(t) : ""; }
  if (k === "hotTimeWeekdayMult" || k === "hotTimeWeekendMult") return v == null || v === "" ? "" : String(Number(v));
  if (k === "muteMode") return v || "off";
  if (k === "muteTarget") return v || "both";
  // 규칙 표 — 입력 중엔 글자("7"), 서버 값은 숫자(7)라 칸 모양으로 맞춰 비교한다
  if (k === "boosterLadder") {
    return Array.isArray(v) && v.length ? JSON.stringify(v.map((r: any) => [String(r?.months ?? ""), String(r?.xp ?? ""), String(r?.point ?? "")])) : "";
  }
  if (k === "attendStreakRules") {
    return Array.isArray(v) && v.length
      ? JSON.stringify(v.map((r: any) => [String(r?.days ?? ""), String(r?.xp ?? ""), String(r?.point ?? ""), !!r?.repeat]))
      : "";
  }
  if (Array.isArray(v)) return v.length ? JSON.stringify(v) : "";
  if (v == null && k in SETTING_DEFAULT) return String(SETTING_DEFAULT[k]);
  return v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
};

// 📌 좁은 판(상세 칸 · 지급 폼) 안의 입력 한 칸 — 이름 위 · 입력 · 아래 한 줄.
//    FieldRow 의 180px 이름 칸은 440px 판에선 입력칸을 너무 좁게 만든다.
function Field({ label, hint, children }: { label: React.ReactNode; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mb-4 last:mb-0">
      <div className={labelClass}>{label}</div>
      {children}
      {hint && <p className={fieldNote}>{hint}</p>}
    </div>
  );
}

const Req = () => <span className="text-[#e91e3f]">*</span>;

// 📌 수동 지급 대상 — 한 칸에 여러 명(줄바꿈 · 쉼표). 입력이 멈추면 400ms 뒤 /api/admin/targets 로 미리 확인해 칸 아래 칩으로 보인다.
//    키 나누기는 서버와 같은 lib/adminTargetKeys.js — 화면이 확인한 키 그대로 targets 로 보낸다(1명이면 서버가 한 명 경로로 받는다).
type TargetCheck = {
  found: { userId: string; name: string; username: string; xp?: number; level?: number; point?: number }[];
  missing: string[];
  ambiguous: { key: string; candidates: { userId: string; name: string }[] }[];
};
function useTargetCheck(text: string) {
  const keys: string[] = parseTargetKeys(text);
  const sig = keys.join("\n");
  const [res, setRes] = useState<{ sig: string; data: TargetCheck | null } | null>(null);
  // 다시 확인 — 지급이 404 · 409(못 찾음 · 이름 겹침)로 막히면 같은 입력이라도 다시 본다(그 사이 이름이 바뀐 경우)
  const [nonce, setNonce] = useState(0);
  const recheck = () => { setRes(null); setNonce((n) => n + 1); };
  // 요청 번호 — 늦게 온 옛 입력의 응답은 버린다
  const seq = useRef(0);
  useEffect(() => {
    const my = ++seq.current;
    if (!sig) return;
    const list = sig.split("\n");
    if (list.length > MAX_TARGETS) return;
    const t = setTimeout(() => {
      fetch("/api/admin/targets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keys: list }) })
        .then((r) => r.json().then((d) => (r.ok && d?.success ? (d.data as TargetCheck) : null)).catch(() => null))
        .catch(() => null)
        .then((data) => { if (my === seq.current) setRes({ sig, data }); });
    }, 400);
    return () => clearTimeout(t);
  }, [sig, nonce]);
  const fresh = res && res.sig === sig ? res : null;
  const data = fresh?.data || null;
  const tooMany = keys.length > MAX_TARGETS;
  const problems = !!data && (data.missing.length > 0 || data.ambiguous.length > 0);
  // 잠금 — 200명 초과 · 못 찾음 · 이름 겹침 · 여러 명인데 아직 확인 전(확인 창에 보일 이름이 없다). 1명은 확인 전이어도 서버가 다시 본다
  const locked = tooMany || problems || (keys.length > 1 && !data);
  return {
    keys,
    data,
    shown: sig ? res?.data || null : null, // 확인 중에는 직전 결과를 흐리게
    pending: !!sig && !tooMany && !fresh,
    failed: !!fresh && !fresh.data,
    tooMany,
    locked,
    recheck,
  };
}
type TargetCheckState = ReturnType<typeof useTargetCheck>;
// 지급 응답이 대상 때문에 막혔나 — 못 찾음(404) · 여러 명 409(missing · ambiguous) · 한 명 이름 겹침 409(candidates)
//    "이미 모두 보유" 같은 다른 409 는 대상 문제가 아니다
const targetRejected = (r: Response, d: { missing?: unknown; ambiguous?: unknown; candidates?: unknown } | null) =>
  r.status === 404 || (r.status === 409 && !!d && (Array.isArray(d.missing) || Array.isArray(d.ambiguous) || Array.isArray(d.candidates)));
// 겹치는 이름 칩에서 후보를 고르면 그 키를 유저 ID 로 바꾼다
const pickTargetKey = (keys: string[], key: string, userId: string) => keys.map((k) => (k === key ? userId : k)).join("\n");

// 대상 칸 — 한 줄로 시작해 내용만큼 자라고, 5줄쯤부터는 칸 안에서 스크롤
const TARGET_MAX_H = 124;
const fitTarget = (el: HTMLTextAreaElement) => {
  if (!el.offsetWidth) return; // 숨은 칸(폭 0)은 재지 않는다 — 보일 때 아래 감시가 다시 잰다
  el.style.height = "auto";
  const full = el.scrollHeight + (el.offsetHeight - el.clientHeight);
  el.style.height = `${Math.min(full, TARGET_MAX_H)}px`;
  el.style.overflowY = full > TARGET_MAX_H ? "auto" : "hidden";
};
function TargetInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (ref.current) fitTarget(ref.current);
  }, [value]);
  // 칸 폭이 바뀌면(창 크기 · 화면 회전) 줄바꿈이 달라진다 — 폭이 바뀔 때만 다시 잰다(높이 변화로는 다시 돌지 않게)
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let w = el.offsetWidth;
    const ro = new ResizeObserver(() => {
      if (el.offsetWidth === w) return;
      w = el.offsetWidth;
      fitTarget(el);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <textarea ref={ref} rows={1} value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false}
      placeholder="ID · 이름" className={`${inputClass} block resize-none`} />
  );
}

// 대상 칸 아래 한 줄 — 찾은 사람(앞 8명) · 못 찾은 키(✕) · 겹치는 이름(?, 누르면 후보)
const TARGET_CHIPS = 8;
const chipBtn = "inline-flex max-w-full min-w-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/20";
function TargetChips({ check, onPick }: { check: TargetCheckState; onPick: (key: string, userId: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const { keys, shown, pending, failed, tooMany } = check;
  if (!keys.length) return null;
  if (tooMany) {
    return (
      <div className="mt-1.5 flex flex-wrap gap-1 min-w-0">
        <StatusChip tone="bad">{keys.length.toLocaleString()}명 · 최대 {MAX_TARGETS}명</StatusChip>
      </div>
    );
  }
  const found = shown?.found || [];
  const missing = shown?.missing || [];
  const amb = shown?.ambiguous || [];
  const openAmb = amb.find((a) => a.key === open);
  return (
    <div className={`mt-1.5 min-w-0 transition-opacity ${pending && shown ? "opacity-50" : ""}`}>
      <div className="flex flex-wrap items-center gap-1 min-w-0">
        {!shown && (failed ? <StatusChip tone="bad">확인 실패</StatusChip> : <StatusChip>…</StatusChip>)}
        {found.slice(0, TARGET_CHIPS).map((f) => (
          <StatusChip key={`f${f.userId}`} tone="ok" className="max-w-full min-w-0"><span className="truncate" title={f.userId}>{f.name}</span></StatusChip>
        ))}
        {found.length > TARGET_CHIPS && <StatusChip>외 {(found.length - TARGET_CHIPS).toLocaleString()}명</StatusChip>}
        {missing.slice(0, TARGET_CHIPS).map((k) => (
          <StatusChip key={`m${k}`} tone="bad" className="max-w-full min-w-0"><span className="truncate">✕ {k}</span></StatusChip>
        ))}
        {missing.length > TARGET_CHIPS && <StatusChip tone="bad">✕ 외 {(missing.length - TARGET_CHIPS).toLocaleString()}개</StatusChip>}
        {amb.map((a) => (
          <button key={`a${a.key}`} type="button" className={chipBtn} aria-expanded={open === a.key}
            title={a.candidates.map((c) => `${c.name || "이름 없음"} ${c.userId}`).join("\n")}
            onClick={() => setOpen(open === a.key ? null : a.key)}>
            <StatusChip tone="warn" className="max-w-full min-w-0 cursor-pointer"><span className="truncate">{a.key} ?</span></StatusChip>
          </button>
        ))}
      </div>
      {openAmb && (
        <div className="mt-1 flex flex-wrap gap-1 min-w-0">
          {openAmb.candidates.map((c) => (
            <button key={c.userId} type="button" className={chipBtn} onClick={() => { onPick(openAmb.key, c.userId); setOpen(null); }}>
              <StatusChip className="max-w-full min-w-0 cursor-pointer hover:bg-[#e6e6e6]"><span className="truncate">{c.name || "이름 없음"} · {c.userId}</span></StatusChip>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// 📌 목록 편집 칸 — ＋ 추가나 줄을 누르면 PC 는 오른쪽 칸, 모바일은 아래 판으로 같은 폼이 뜬다.
//    예전의 접이식 폼은 목록을 아래로 밀어내고, 편집하려면 화면을 오르내려야 했다.
//    ⚠️ DetailPane 은 PC · 모바일 판을 둘 다 그려 두고 CSS 로 하나만 보인다 — form id 로 묶지 말고 버튼은 onClick 으로.
function EditPane({
  open,
  title,
  sub,
  badge,
  saveLabel,
  onSubmit,
  onCancel,
  onDelete,
  width,
  children,
}: {
  open: boolean;
  title: string;
  sub?: React.ReactNode;
  badge?: React.ReactNode;
  saveLabel: string;
  onSubmit: () => void;
  onCancel: () => void;
  onDelete?: () => void;
  width?: number;
  children: React.ReactNode;
}) {
  return (
    <DetailPane
      open={open}
      onClose={onCancel}
      title={title}
      sub={sub}
      badge={badge}
      width={width}
      footer={
        <>
          <Btn onClick={onSubmit}>{saveLabel}</Btn>
          <Btn variant="ghost" onClick={onCancel}>취소</Btn>
          {onDelete && <Btn variant="ghost" onClick={onDelete} className="ml-auto !text-[#d01634]">삭제</Btn>}
        </>
      }
    >
      <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
        {children}
        {/* 입력칸에서 Enter 로 저장 — 여러 칸짜리 폼은 폼 안에 제출 단추가 있어야 Enter 가 먹는다 */}
        <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true" />
      </form>
    </DetailPane>
  );
}

// 패널 안 빈 목록 — DataTable 의 점선 상자는 패널 안에서 상자가 두 겹이 된다
function PanelEmpty({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-10 text-center text-[13px] text-[#5a5a5a]">{children}</p>;
}

// 패널 제목 옆 개수
const Count = ({ n }: { n: number }) => <span className="ml-1.5 text-[13px] font-bold text-[#8a8a8a] tabular-nums">{n}</span>;
// 패널 안 작은 묶음 머리(XP 이벤트의 핫타임 · 기간제 부스트) — 이름 · 오른쪽 동작 한 줄
function SubHead({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 min-h-[52px] px-5 py-2.5 border-b border-[#ededed] bg-[#f7f7f7]">
      <h3 className="min-w-0 text-[13px] font-black">{children}</h3>
      {right && <div className="ml-auto flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

// 등급 사다리(lib/voiceTiers) 한 칸 — 등급 · 보상 역할 표의 위쪽 고정 줄
type Tier = { key: string; name: string; min: number };
const TIERS = VOICE_TIERS as Tier[];
// 역할 설정(RoleConfig) 한 줄
type RoleCfg = { _id: string; roleId: string; roleName?: string; rewardLevel?: number | null; buffXp?: number; attendBuffXp?: number; exclusive?: boolean };
// 등급 · 보상 역할 표 한 줄 — 등급 줄(tier, 연결된 역할 cfg 는 없을 수 있다) · 그 밖의 보상 역할 줄
type RoleRow = { k: string; tier: Tier | null; cfg: RoleCfg | null };
const EMPTY_TIER_FORM = { roleId: "", buffXp: "", attendBuffXp: "" };
// 표의 빈 칸 — 모바일 줄 카드에서는 대시가 줄줄이 붙지 않게 숨긴다
const Dash = () => <span className="hidden md:inline text-[#a3a3a3]">—</span>;

// 링크를 버튼(secondary · sm) 모양으로
const LINK_PILL =
  "inline-flex items-center justify-center gap-1.5 h-8 px-3.5 rounded-full text-[12px] font-bold whitespace-nowrap bg-white text-[#131313] border border-[#a3a3a3] hover:border-[#131313] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#e91e3f]/40";
// 공용 Dropdown(라이트)을 입력칸(inputClass)과 같은 높이 · 테두리로
const DD = "!px-3 !py-2 min-h-10 !text-[14px] !border-[#a3a3a3]";

// 📌 추천 퀘스트 창 — 목록(lib/questPresets.js · /api/admin/quests/presets)에서 골라 한 번에 등록한다. 같은 이름이 이미 있으면 잠근다(등록됨).
//    상점 관리의 추천 아이템 창(app/admin/shop PresetDialog)과 같은 모양 — 모바일은 아래에서 올라오는 판, PC 는 가운데 창.
//    머리 · 전체 선택 줄 · 아래 동작 줄은 고정이고 목록만 스크롤한다. 열 때만 그린다(열 때마다 목록을 다시 읽는다)
type QuestPresetRow = { key: string; period: string; name: string; desc: string; line: string; exists: boolean };
const PRESET_CHECK = "w-4 h-4 shrink-0 accent-[#131313] cursor-pointer disabled:cursor-default";
function QuestPresetDialog({
  onClose, onDone, notify,
}: {
  onClose: () => void;
  onDone: (d: { created?: string[]; skipped?: string[] }) => void;
  notify: (message: string, isError?: boolean) => void;
}) {
  const [rows, setRows] = useState<QuestPresetRow[] | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // 처음엔 아직 없는 것을 전부 골라 둔다
  useEffect(() => {
    let alive = true;
    fetch("/api/admin/quests/presets", { cache: "no-store" }).then((r) => r.json()).catch(() => null).then((d) => {
      if (!alive) return;
      const list: QuestPresetRow[] = d?.success && Array.isArray(d.data) ? d.data : [];
      setFailed(!d?.success);
      setRows(list);
      setSel(new Set(list.filter((r) => !r.exists).map((r) => r.key)));
    });
    return () => { alive = false; };
  }, []);

  const avail = (rows || []).filter((r) => !r.exists);
  const picked = avail.filter((r) => sel.has(r.key));
  const allOn = avail.length > 0 && picked.length === avail.length;
  const toggle = (k: string) => setSel((prev) => { const n = new Set(prev); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  const submit = async () => {
    if (busy || !picked.length) return;
    setBusy(true);
    const res = await fetch("/api/admin/quests/presets", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keys: picked.map((r) => r.key) }),
    }).catch(() => null);
    const d = await res?.json().catch(() => null);
    setBusy(false);
    if (res?.ok && d?.success) onDone(d);
    else notify(d?.message || "등록에 실패했습니다.", true);
  };

  return (
    <div className="fixed inset-0 z-[125] flex items-end sm:items-center justify-center bg-black/40 sm:p-4 overlay-in" {...backdropClose(busy ? undefined : onClose)}>
      <div role="dialog" aria-modal="true" aria-label="추천 퀘스트" onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[88dvh] sm:max-h-[84dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white border border-[#ededed] shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)] text-[#131313] pb-[env(safe-area-inset-bottom)] sm:pb-0">
        <div className="shrink-0 flex items-center gap-3 px-5 pt-5 pb-4 border-b border-[#ededed]">
          <h2 className="min-w-0 flex-1 text-[17px] font-black tracking-tight">추천 퀘스트</h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label="닫기" className="shrink-0 w-9 h-9 rounded-full bg-[#f2f2f2] text-[#5a5a5a] hover:text-[#131313] flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/30 disabled:opacity-40">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.2} stroke="currentColor"><path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        <div className="shrink-0 flex items-center gap-3 px-5 h-11 border-b border-[#ededed]">
          <label className="flex items-center gap-2 text-[13px] font-bold cursor-pointer">
            <input type="checkbox" className={PRESET_CHECK} checked={allOn} disabled={!avail.length || busy}
              onChange={() => setSel(allOn ? new Set() : new Set(avail.map((r) => r.key)))} />
            전체 선택
          </label>
          <span className="ml-auto text-[12px] font-bold text-[#8a8a8a] tabular-nums">{picked.length} / {avail.length}</span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-2">
          {rows == null ? (
            <p className="py-12 text-center text-[13px] text-[#8a8a8a]">불러오는 중…</p>
          ) : failed ? (
            <p className="py-12 text-center text-[13px] text-[#d01634]">목록을 불러오지 못했습니다.</p>
          ) : (
            rows.map((r, i) => (
              <React.Fragment key={r.key}>
                {r.period !== rows[i - 1]?.period && <p className="px-5 pt-4 pb-1 text-[11px] font-black text-[#8a8a8a]">{PERIOD_LABEL[r.period] || r.period}</p>}
                <label className={`flex items-center gap-3 px-5 py-2 ${r.exists ? "cursor-default" : "cursor-pointer hover:bg-[#f2f2f2]"}`}>
                  <input type="checkbox" className={PRESET_CHECK} checked={r.exists || sel.has(r.key)} disabled={r.exists || busy} onChange={() => toggle(r.key)} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[14px] font-bold ${r.exists ? "text-[#a3a3a3]" : ""}`}>{r.name}</span>
                    <span className="block truncate text-[12px] text-[#5a5a5a] tabular-nums">{r.line}</span>
                  </span>
                  {r.exists && <StatusChip className="shrink-0">등록됨</StatusChip>}
                </label>
              </React.Fragment>
            ))
          )}
        </div>

        <div className="shrink-0 border-t border-[#ededed] px-5 py-3.5 flex items-center justify-end gap-3">
          <Btn className="w-[88px] shrink-0" onClick={submit} disabled={busy || rows == null || !picked.length}>{busy ? "등록 중…" : "등록"}</Btn>
        </div>
      </div>
    </div>
  );
}

export default function AdminBotPage() {
  const { isAdmin, gate } = useAdminGuard();
  // 결과 모달 — 효과음(성공 · 실패)은 useNotice 가 같이 울린다
  const { notify, noticeEl } = useNotice();
  // 📌 가벼운 저장 결과(설정 · 역할 · 채널 · 부스트 · 퀘스트 · 지급 대기 처리)는 효과음 붙은 한 줄 알림 — [확인]을 누르지 않아도 사라진다.
  //    놓치면 안 되는 결과(여러 명 지급 · 초기화 등)는 그대로 notify(모달)
  const { toast, toastEl } = useToast();
  const router = useRouter();

  // ── 탭 해석 ─────────────────────────────────
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab") || "";
  const rawSec = searchParams.get("sec") || "";

  let tab = rawTab;
  let sec = rawSec;
  if (tab === "content") ({ tab, sec } = fromContentTab(rawSec));
  else if (!TAB_ORDER.some((t) => t.id === tab)) {
    // 모르는 탭 — 첫 탭(옛 9개 탭 주소는 저장소 안에서 쓰지 않는다)
    tab = "policy";
    sec = "";
  }
  // 다른 화면으로 옮긴 패널의 옛 주소 — 그 화면으로 넘겨준다(아래 효과)
  const movedTo = MOVED_SEC[tab]?.[sec] || "";
  // 스크롤할 패널 (모르는 값이면 스크롤하지 않는다)
  const anchor = SEC_ANCHOR[tab]?.[sec] || "";
  useEffect(() => {
    if (movedTo) router.replace(movedTo);
  }, [movedTo, router]);

  const [isLoading, setIsLoading] = useState(true);
  const [deleteConfirm, setDeleteConfirm] = useState<{ kind: "role" | "channel" | "boost" | "quest"; id: string } | null>(null);

  // 공통 데이터
  const [guildRoles, setGuildRoles] = useState<any[]>([]);
  const [guildChannels, setGuildChannels] = useState<any[]>([]);
  const [configs, setConfigs] = useState<any[]>([]);
  const [channelConfigs, setChannelConfigs] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);
  // 📌 불러온(또는 마지막으로 저장한) 설정 — 저장 줄의 '바뀐 것'과 '되돌리기'가 이 값을 기준으로 한다
  const [settingsSnap, setSettingsSnap] = useState<any>(null);
  // fetchCore 가 목록 저장 뒤에도 불린다 — 그때 저장 안 한 설정 수정분을 지키려고 최신 스냅샷을 들고 있는다
  const settingsSnapRef = useRef<any>(null);
  useEffect(() => { settingsSnapRef.current = settingsSnap; }, [settingsSnap]);
  const [savingSettings, setSavingSettings] = useState(false);
  const [quests, setQuests] = useState<any[]>([]);
  // 📌 퀘스트 표 보기 — 전체 · 일일 · 주간 · 월간(2026-10-03). 알약 글자 · 굵기가 같아 골라도 줄이 밀리지 않는다
  // 📌 2026-11-14 개편 4단계 — 「전체」 보기는 뺐다(주기 칸이 줄마다 반복됐다). 일일 · 주간 · 월간 탭
  const [questView, setQuestView] = useState<"all" | "daily" | "weekly" | "monthly">("daily");
  const [dragQ, setDragQ] = useState<string | null>(null);
  const [overQ, setOverQ] = useState<string | null>(null);
  const [pickSaving, setPickSaving] = useState(false);
  // 📌 2026-11-15 지급 · 내역 다시 짜기(운영자 "퇴보 · 편의 기능 없음" 반려 뒤 시안 「이대로 만들어」) — 1280 이상은 오른쪽 지급 칸이 늘 붙어 있고(일정과 같은 틀),
  //    그보다 좁으면 「＋ 지급」으로 연다(grantOpen). 내역은 운영진 지급 | 봇 자동 · 이름 누르면 그 유저만 · 기간 · 한 번에 준 건 한 줄
  const [grantOpen, setGrantOpen] = useState(false);
  const paneWide = useMedia("(min-width: 1280px)");
  const [logBusy, setLogBusy] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const [ledgerUser, setLedgerUser] = useState<{ userId: string; name: string } | null>(null);
  const [ledgerUserInfo, setLedgerUserInfo] = useState<{ xp: number; point: number } | null>(null);
  const [ledgerPeriod, setLedgerPeriod] = useState<PeriodV>("all");
  const [openBatches, setOpenBatches] = useState<Set<string>>(() => new Set());
  // 방금 지급한 줄 강조 — 지급을 보낸 때(ms). 몇 초 뒤 0
  const [freshFrom, setFreshFrom] = useState(0);
  // 추천 퀘스트 창 (QuestPresetDialog)
  const [questPresetOpen, setQuestPresetOpen] = useState(false);

  // 지급 내역 (봇 자동 지급 XpLog)
  const [logs, setLogs] = useState<any[]>([]);
  const [logTotal, setLogTotal] = useState(0);
  const [logPage, setLogPage] = useState(0);
  const [logQuery, setLogQuery] = useState("");
  // LEDGER_FILTERS — "" 전체 · chat/voice/attend/effect 봇 사유 · manual 관리자 수동 지급(Payout) · item 아이템 지급 · pending 지급 대기열
  //    ?filter= 로 바로 열 수 있다(예: /admin/bot?tab=ledger&sec=logs&filter=pending — 옛 /payouts 대신 지급 대기열). 주소가 바뀌면 따라간다
  //    📌 2026-11-15 두 보기로 — ?filter= 는 viewOfFilter 로 보기 · 칩을 함께 고른다
  const filterParam = searchParams.get("filter");
  const fromUrl = viewOfFilter(filterParam);
  const [ledgerView, setLedgerView] = useState<LedgerView>(fromUrl?.view || "staff");
  const [ledgerFilter, setLedgerFilter] = useState(fromUrl?.filter || "");
  const [seenFilter, setSeenFilter] = useState(filterParam);
  if (filterParam !== seenFilter) {
    setSeenFilter(filterParam);
    if (fromUrl) { setLedgerView(fromUrl.view); setLedgerFilter(fromUrl.filter); setLogPage(0); }
  }
  // 기간 · 유저 — 세 목록(봇 · 수동 · 아이템) 요청에 같이 붙인다
  const ledgerSpan = periodSpan(ledgerPeriod);
  const ledgerQs = [ledgerUser ? `userId=${encodeURIComponent(ledgerUser.userId)}` : "", ledgerSpan.since ? `since=${encodeURIComponent(ledgerSpan.since)}` : "", ledgerSpan.until ? `until=${encodeURIComponent(ledgerSpan.until)}` : ""].filter(Boolean).join("&");
  // 지급 대기열(옛 /payouts 화면) — 대기 · 처리 중 · 실패 건. 줄 끝 「지급 취소」 · 「지급 완료」
  const [queue, setQueue] = useState<PayoutDoc[]>([]);
  const [payCancel, setPayCancel] = useState<PayoutDoc | null>(null);
  const [payBusy, setPayBusy] = useState(false);

  // 봇은 1분마다 설정을 다시 읽는다
  const saved = () => toast("저장했습니다.");

  // 편집 칸 — 한 번에 하나만 연다.
  // 어느 탭에서 열었는지를 함께 들고 있어서, 다른 탭으로 옮기면 저절로 닫힌 것으로 친다
  // (효과로 상태를 되돌리면 렌더가 한 번 더 도는데, 여기선 그럴 이유가 없다).
  // editId: 고친 줄의 _id — 표에서 그 줄을 표시하고 칸 안의 '삭제'가 쓴다 (새로 만들 땐 null)
  const [openForm, setOpenForm] = useState<{ tab: string; sec: string; kind: string } | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const openFormAt = (kind: string, id: string | null = null) => {
    setEditId(id);
    setOpenForm({ tab, sec: anchor, kind });
  };
  const closeForm = () => setOpenForm(null);
  const isFormOpen = (kind: string) =>
    !!openForm && openForm.kind === kind && openForm.tab === tab && openForm.sec === anchor;

  const [roleForm, setRoleForm] = useState<any>(EMPTY_ROLE);
  const [chForm, setChForm] = useState<any>(EMPTY_CHANNEL);
  const [questForm, setQuestForm] = useState<any>(EMPTY_QUEST);
  // 📌 노출 방식 칸은 자기 폼 상태 없이 공용 settings 를 바로 고친다.
  //    그래서 '취소'로 되돌리려면 연 시점의 값을 붙잡아 둬야 한다 —
  //    안 그러면 취소한 값이 다른 탭의 '저장'에 묻어 조용히 저장된다.
  const [pickSnapshot, setPickSnapshot] = useState<Record<string, any> | null>(null);
  const [isProtectedRoleOpen, setIsProtectedRoleOpen] = useState(false);
  const [rolesMoreOpen, setRolesMoreOpen] = useState(false);

  // ── 데이터 로드 ─────────────────────────────
  const fetchCore = useCallback(() => {
    Promise.all([
      fetch("/api/role-config", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: [] })),
      // 관리 역할(서버 부스터 등)도 받는다 — 부스트 대상 · 표시용. 지급 목록은 grantableRoles 가 거른다
      fetch("/api/discord-roles?includeManaged=1", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: [] })),
      fetch("/api/channel-config", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: [] })),
      fetch("/api/discord-channels", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: [] })),
      fetch("/api/bot-settings", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: null })),
      fetch("/api/daily-quest", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ data: [] })),
    ]).then(([cfg, roles, chCfg, channels, st, qst]) => {
      setConfigs(Array.isArray(cfg?.data) ? cfg.data : []);
      setGuildRoles(Array.isArray(roles?.data) ? roles.data : []);
      setChannelConfigs(Array.isArray(chCfg?.data) ? chCfg.data : []);
      setGuildChannels(Array.isArray(channels?.data) ? channels.data : []);
      if (st?.data) {
        // 📌 역할 · 퀘스트 · 채널 · 부스트를 저장/삭제한 뒤에도 여기로 온다. 그때 아직 저장 안 한 설정 수정분(저장 줄에 떠 있는 것)을
        //    서버 값으로 덮으면 말없이 사라진다 → 기준(스냅샷)은 서버 값으로 새로 하고, 바꾼 칸만 로컬 값을 얹는다
        const next = st.data;
        setSettings((prev: any) => {
          const snap = settingsSnapRef.current;
          if (!prev || !snap) return next;
          const changed = Object.keys({ ...snap, ...prev }).filter((k) => normSetting(k, prev[k]) !== normSetting(k, snap[k]));
          return changed.length ? { ...next, ...Object.fromEntries(changed.map((k) => [k, prev[k]])) } : next;
        });
        setSettingsSnap(next);
      }
      setQuests(Array.isArray(qst?.data) ? qst.data : []);
    }).finally(() => setIsLoading(false));
  }, []);

  useEffect(() => { if (isAdmin) fetchCore(); }, [isAdmin, fetchCore]);

  // 봇 자동 지급 로그 — 지급·내역 탭에서는 내역 표가 늘 보이므로 탭만 본다
  useEffect(() => {
    if (!isAdmin || tab !== "ledger") return;
    // 봇 로그는 「봇 자동」 보기에서만 부른다(운영진 지급 보기는 수동 · 아이템 · 대기열 목록만)
    if (ledgerView !== "bot") return;
    const qs = new URLSearchParams({ limit: "50", skip: String(logPage * 50) });
    if (ledgerFilter) qs.set("reason", ledgerFilter);
    if (!ledgerUser && logQuery.trim()) qs.set("q", logQuery.trim());
    if (ledgerUser) qs.set("userId", ledgerUser.userId);
    if (ledgerSpan.since) qs.set("since", ledgerSpan.since);
    if (ledgerSpan.until) qs.set("until", ledgerSpan.until);
    let alive = true;
    setLogBusy(true);
    fetch(`/api/xp-logs?${qs}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        const rows = Array.isArray(d?.data) ? d.data : [];
        setLogs((prev) => (logPage === 0 ? rows : uniqById([...prev, ...rows])));
        setLogTotal(d?.total || 0);
      })
      .catch(() => {})
      .finally(() => { if (alive) setLogBusy(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, tab, logPage, ledgerFilter, logQuery, ledgerView, ledgerQs]);
  // 봇 로그가 더 남았나 — 끝이 보이면 다음 50건(감시는 아래 운영진 지급 목록 계산 뒤 한 곳에서)
  const logsLeft = ledgerView === "bot" && logs.length < logTotal;
  // 다른 화면의 「지급」 바로가기(?tab=ledger&sec=grant) — 좁은 화면은 지급 판을 열어 둔다(넓은 화면은 늘 떠 있다)
  useEffect(() => { if (tab === "ledger" && sec === "grant") setGrantOpen(true); }, [tab, sec]);
  // 이름 누른 유저의 한 줄(레벨 · 보유) — 지급 대상 미리 확인과 같은 /api/admin/targets(쓰기 없음)
  useEffect(() => {
    if (!ledgerUser) { setLedgerUserInfo(null); return; }
    let alive = true;
    fetch("/api/admin/targets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keys: [ledgerUser.userId] }) })
      .then((r) => r.json())
      .then((d) => { const f = d?.data?.found?.[0]; if (alive) setLedgerUserInfo(f ? { xp: f.xp || 0, point: f.point || 0 } : null); })
      .catch(() => {});
    return () => { alive = false; };
  }, [ledgerUser]);

  // 지급 대기열 — 대기 · 처리 중 · 실패(app/api/payout ?status=). 완료 기록은 내역(수동)에 남는다
  const loadQueue = useCallback(() => {
    Promise.all(
      ["pending", "processing", "failed"].map((s) =>
        fetch(`/api/payout?status=${s}`, { cache: "no-store" })
          .then((r) => r.json())
          .then((d) => (d?.success && Array.isArray(d.data) ? (d.data as PayoutDoc[]) : []))
          .catch(() => [] as PayoutDoc[])
      )
    ).then((lists) => setQueue(lists.flat().sort((a, b) => ts(b.createdAt) - ts(a.createdAt))));
  }, []);

  // ── 설정 저장 ───────────────────────────────
  const postSettings = async () => {
    const res = await fetch("/api/bot-settings", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings),
    }).catch(() => null);
    if (res?.ok) { const d = await res.json(); setSettings(d.data); setSettingsSnap(d.data); saved(); return true; }
    notify("저장에 실패했습니다.", true);
    return false;
  };

  // 저장 줄의 '저장' — 설정 문서 전체를 기존 postSettings 로 보낸다
  const saveSettings = async () => {
    if (savingSettings) return;
    const ruleErr = streakRuleError(settings?.attendStreakRules) || ladderError(settings?.boosterLadder);
    if (ruleErr) { notify(ruleErr, true); return; }
    setSavingSettings(true);
    try { await postSettings(); } finally { setSavingSettings(false); }
  };

  // 퀘스트 노출 방식도 같은 문서를 저장한다
  // 📌 이 칸이 열린 동안은 저장 줄이 숨는다 — 전체를 보내면 다른 탭의 저장 안 한 수정분(레벨 공개 등)이
  //    보이지 않은 채 함께 저장됐다 → 불러온 값(스냅샷) 위에 노출 개수만 얹어 보낸다
  const savePicks = async () => {
    if (!settings || !settingsSnap) { notify("설정을 아직 불러오지 못했습니다.", true); return; }
    const pickKeys = new Set(PICK_KEYS);
    const picks = Object.fromEntries(PICK_KEYS.map((k) => [k, settings[k]]));
    const res = await fetch("/api/bot-settings", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...settingsSnap, ...picks }),
    }).catch(() => null);
    const d = res?.ok ? await res.json().catch(() => null) : null;
    if (!d?.data) { notify("저장에 실패했습니다.", true); return; }
    // 다른 칸의 저장 안 한 수정분은 저장 줄에 그대로 남긴다 (fetchCore 와 같은 방식)
    const changed = Object.keys({ ...settingsSnap, ...settings })
      .filter((k) => !pickKeys.has(k) && normSetting(k, settings[k]) !== normSetting(k, settingsSnap[k]));
    setSettings({ ...d.data, ...Object.fromEntries(changed.map((k) => [k, settings[k]])) });
    setSettingsSnap(d.data);
    saved();
    setPickSnapshot(null);
    closeForm();
  };

  // 📌 설정 몇 칸만 바로 저장 — 머리 ⋯ 메뉴(공개 · 퇴장 초기화) · 퀘스트 노출 방식. 불러온 값(스냅샷) 위에 그 칸만 얹어 보내고,
  //    다른 칸의 저장 안 한 수정분은 저장 줄에 그대로 남긴다(savePicks 와 같은 방식)
  const saveOnly = async (patch: Record<string, any>, done: string) => {
    if (!settings || !settingsSnap) { notify("설정을 아직 불러오지 못했습니다.", true); return false; }
    const keys = new Set(Object.keys(patch));
    const res = await fetch("/api/bot-settings", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...settingsSnap, ...patch }),
    }).catch(() => null);
    const d = res?.ok ? await res.json().catch(() => null) : null;
    if (!d?.data) { toast("저장하지 못했습니다.", true); return false; }
    const changed = Object.keys({ ...settingsSnap, ...settings })
      .filter((k) => !keys.has(k) && normSetting(k, settings[k]) !== normSetting(k, settingsSnap[k]));
    setSettings({ ...d.data, ...Object.fromEntries(changed.map((k) => [k, settings[k]])) });
    setSettingsSnap(d.data);
    toast(done);
    return true;
  };
  const runFlip = async () => {
    if (!flipAsk || flipBusy) return;
    const k = flipAsk;
    const next = !settingsSnap?.[k];
    setFlipBusy(true);
    const ok = await saveOnly({ [k]: next }, k === "levelPublic" ? (next ? "공개했습니다." : "비공개로 바꿨습니다.") : next ? "켰습니다." : "껐습니다.");
    setFlipBusy(false);
    if (ok) setFlipAsk(null);
  };

  // 노출 방식 칸 열기/취소 — 취소는 연 시점의 값으로 되돌린다
  const openPicks = () => {
    // 아직 설정을 못 불러왔으면 붙잡을 값이 없다 — 0 으로 채워 두면 취소가 오히려 값을 0 으로 만든다
    setPickSnapshot(settings ? Object.fromEntries(PICK_KEYS.map((k) => [k, settings[k] ?? pickDefault(k)])) : null);
    openFormAt("questPick");
  };
  const cancelPicks = () => {
    if (pickSnapshot && settings) setSettings({ ...settings, ...pickSnapshot });
    setPickSnapshot(null);
    closeForm();
  };

  // ── XP 수동 지급 ─────────────────────────────
  const [grantForm, setGrantForm] = useState({ target: "", amount: "", reason: "" });
  const [grantKind, setGrantKind] = useState<GrantKind>("xp");
  const grantUnit = grantKind === "point" ? "빙옥" : "XP";
  // 📌 2026-11-15 지급 | 회수 고르기(음수 입력 · 「XP 제거」 단추 대신) · 「전체 유저」 스위치(대상 칸 옆). 금액 칸은 숫자만(쉼표는 보이기만)
  const [grantDir, setGrantDir] = useState<"give" | "take">("give");
  const [grantAll, setGrantAll] = useState(false);
  const [itemAll, setItemAll] = useState(false);
  const grantAbs = Math.abs(Math.trunc(Number(String(grantForm.amount).replace(/[^\d]/g, "")) || 0));
  const grantSigned = grantDir === "take" ? -grantAbs : grantAbs;
  // 📌 2026-11-15 ② 사람마다 금액 — 줄마다 대상 · 금액. 대상 확인은 줄 대상을 모두 합쳐 한 번(eachCheck). 사람마다는 지급만(회수 없음)
  const [grantMode, setGrantMode] = useState<"same" | "each">("same");
  const [slots, setSlots] = useState<GrantSlot[]>(blankSlots);
  const [eachConfirm, setEachConfirm] = useState(false);
  // 📌 2026-11-15 ③ XP · 빙옥 「받은 사람에게 DM」 — 지급(양수)만, 봇 features/payoutDm.js 가 반영된 뒤 한 통
  const [grantDm, setGrantDm] = useState(false);
  // 아이템 지급
  const [itemGrant, setItemGrant] = useState(EMPTY_ITEM_GRANT);
  const [grantItems, setGrantItems] = useState<any[]>([]);
  const [itemGrants, setItemGrants] = useState<any[]>([]);
  const [confirmAllItem, setConfirmAllItem] = useState(false);
  // 📌 최근 아이템 지급 — 줄마다 사유 수정 · 회수. 역할 이전 · 역할 환불 · 역할 정리 기록은 그 도구가 다루므로 단추를 두지 않는다(API 도 막는다)
  const [noteEdit, setNoteEdit] = useState<{ key: string; ids: string[]; text: string } | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<{ _id: string; ids?: string[]; userName?: string; userId?: string; itemName?: string; qty?: number } | null>(null);
  const [grantRowBusy, setGrantRowBusy] = useState(false);
  const [grantLogs, setGrantLogs] = useState<any[]>([]);
  const [isGranting, setIsGranting] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  // "all" = 전체 초기화 단추, [키] = 칸에 적은 한 명 — 이름이 "all" 인 유저를 적어도 전체로 읽지 않게 모양을 나눈다
  const [confirmReset, setConfirmReset] = useState<"all" | [string] | null>(null);
  // 📌 XP 초기화 대상 — 수동 지급 대상 칸과 따로(예전엔 같은 값을 써서 한쪽에 적으면 다른 쪽도 바뀌었다)
  const [resetTarget, setResetTarget] = useState("");
  // 📌 여러 명 지급 · 제거 — 대상 칸의 미리 확인(useTargetCheck) 결과로 이름을 보여 주고 한 번 확인한 뒤 targets 로 보낸다
  const grantCheck = useTargetCheck(grantForm.target);
  const itemCheck = useTargetCheck(itemGrant.target);
  // ② 사람마다 — 줄 대상을 모두 합쳐 한 번에 확인(줄마다 훅을 두지 않게)
  const eachCheck = useTargetCheck(slots.map((s) => s.target).join("\n"));
  const resetCheck = useTargetCheck(resetTarget);
  const [multiConfirm, setMultiConfirm] = useState<{ kind: "grant" | "remove" | "item"; keys: string[]; names: string[]; amount: number } | null>(null);
  const openMulti = (kind: "grant" | "remove" | "item", check: TargetCheckState, amount = 0) =>
    setMultiConfirm({ kind, keys: check.keys, names: (check.data?.found || []).map((f) => f.name), amount });

  // 📌 2026-11-15 수동 지급 — 100건씩 + 이어 붙이기(before), 유저 · 기간(ledgerQs). 예전엔 최근 50건이 전부였다
  const [grantLogsMore, setGrantLogsMore] = useState(false);
  const [grantLogsBusy, setGrantLogsBusy] = useState(false);
  const [staffLoaded, setStaffLoaded] = useState(false);
  // 늦게 온 옛 조건(유저 · 기간)의 응답은 버린다 — 거르기를 바꾸자마자 앞 요청이 뒤에 도착해 목록을 덮던 것
  const qsNow = useRef(ledgerQs);
  qsNow.current = ledgerQs;
  const loadGrantLogs = useCallback(() => {
    const my = ledgerQs;
    fetch(`/api/xp/grant?limit=100${ledgerQs ? `&${ledgerQs}` : ""}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (qsNow.current !== my) return; setGrantLogs(Array.isArray(d?.data) ? d.data : []); setGrantLogsMore(!!d?.hasMore); setStaffLoaded(true); })
      .catch(() => setStaffLoaded(true));
  }, [ledgerQs]);
  const loadMoreGrantLogs = async () => {
    if (grantLogsBusy || !grantLogsMore || !grantLogs.length) return;
    setGrantLogsBusy(true);
    const my = ledgerQs;
    const before = grantLogs[grantLogs.length - 1]?.createdAt;
    const d = await fetch(`/api/xp/grant?limit=100&before=${encodeURIComponent(before)}${ledgerQs ? `&${ledgerQs}` : ""}`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    setGrantLogsBusy(false);
    if (qsNow.current !== my) return;
    if (!d?.success || !Array.isArray(d.data)) return notify("지급 내역을 더 불러오지 못했습니다.", true);
    setGrantLogs((prev) => uniqById([...prev, ...d.data]));
    setGrantLogsMore(!!d.hasMore);
  };

  // 📌 2026-10-04 추천대로: 아이템 지급 내역 '더 보기' — 오래된 지급도 이 목록에서 찾아 회수할 수 있게(한 번에 300건, 관리 › 상점 구매 내역과 같은 방식).
  //    itemGrantsNext: 다음 쪽 커서("" 이면 끝). itemGrantsDepth: 펼친 건 수 — 지급 · 회수 · 사유 수정 뒤 다시 읽을 때 그만큼(최대 3,000) 읽어 찾은 옛 건이 사라지지 않게
  const [itemGrantsNext, setItemGrantsNext] = useState("");
  const [itemGrantsBusy, setItemGrantsBusy] = useState(false);
  const itemGrantsDepth = useRef(0);
  // 유저 · 기간이 바뀌면 처음부터(펼친 깊이도 버린다)
  const itemQsSeen = useRef(ledgerQs);
  const loadItemGrants = useCallback(() => {
    if (itemQsSeen.current !== ledgerQs) { itemQsSeen.current = ledgerQs; itemGrantsDepth.current = 0; }
    const depth = itemGrantsDepth.current;
    const qs = [depth > ITEM_GRANT_PAGE ? `limit=${Math.min(ITEM_GRANT_MAX, depth)}` : "", ledgerQs].filter(Boolean).join("&");
    const my = ledgerQs;
    fetch(`/api/admin/items/grant${qs ? `?${qs}` : ""}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (qsNow.current !== my) return;
        const rows = Array.isArray(d?.data) ? uniqById(d.data) : [];
        setItemGrants(rows);
        itemGrantsDepth.current = rows.length;
        setItemGrantsNext(d?.hasMore && d?.next ? String(d.next) : "");
      })
      .catch(() => {});
  }, [ledgerQs]);
  // 다음 쪽 — 쪽 끝에 걸친 한 사람분 지급(같은 orderId)은 서버가 나머지 건까지 붙여 주므로 다음 쪽과 겹칠 수 있다(_id 로 뺀다)
  const loadMoreItemGrants = async () => {
    if (itemGrantsBusy || !itemGrantsNext) return;
    setItemGrantsBusy(true);
    const my = ledgerQs;
    const d = await fetch(`/api/admin/items/grant?before=${encodeURIComponent(itemGrantsNext)}${ledgerQs ? `&${ledgerQs}` : ""}`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    setItemGrantsBusy(false);
    if (qsNow.current !== my) return;
    if (!d?.success || !Array.isArray(d.data)) return notify("지급 내역을 더 불러오지 못했습니다.", true);
    setItemGrants((prev) => {
      const next = uniqById([...prev, ...d.data]);
      itemGrantsDepth.current = next.length;
      return next;
    });
    setItemGrantsNext(d.hasMore && d.next ? String(d.next) : "");
  };

  useEffect(() => {
    if (!isAdmin || tab !== "ledger") return;
    loadQueue();
    // 기프트카드는 수동 지급 대상이 아니다
    fetch("/api/admin/items", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setGrantItems((Array.isArray(d?.data) ? d.data : []).filter((it: any) => it.type !== "physical")))
      .catch(() => {});
  }, [isAdmin, tab, loadQueue]);
  // 수동 · 아이템 지급 — 유저 · 기간이 바뀌면 다시
  useEffect(() => {
    if (!isAdmin || tab !== "ledger") return;
    loadGrantLogs();
    loadItemGrants();
  }, [isAdmin, tab, loadGrantLogs, loadItemGrants]);

  const patchItemGrant = async (body: Record<string, unknown>, okMsg: string) => {
    if (grantRowBusy) return false;
    setGrantRowBusy(true);
    try {
      const res = await fetch("/api/admin/items/grant", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await res.json().catch(() => null);
      if (res.ok && d?.success) { toast(d.message || okMsg); loadItemGrants(); return true; }
      toast(d?.message || "처리에 실패했습니다.", true);
      return false;
    } catch {
      toast("서버와 통신 중 오류가 발생했습니다.", true);
      return false;
    } finally {
      setGrantRowBusy(false);
    }
  };

  // ── 지급 대기열 처리 — 옛 /payouts 화면의 「지급 취소」(대기 · 실패한 XP 건) · 「지급 완료」(대기로 남은 빙옥 기록) ──
  const afterPayout = () => { loadQueue(); loadGrantLogs(); };
  const cancelPayout = async () => {
    const p = payCancel;
    if (!p || payBusy) return;
    setPayBusy(true);
    try {
      const res = await fetch(`/api/payout?id=${encodeURIComponent(p._id)}`, { method: "DELETE" });
      const d = await res.json().catch(() => null);
      if (res.ok && d?.success) toast("지급을 취소했습니다.");
      else toast(d?.error || "취소하지 못했습니다.", true);
    } catch {
      toast("서버와 통신 중 오류가 발생했습니다.", true);
    } finally {
      setPayBusy(false);
      setPayCancel(null);
      afterPayout();
    }
  };
  const completePayout = async (p: PayoutDoc) => {
    if (payBusy) return;
    setPayBusy(true);
    try {
      const res = await fetch("/api/payout", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: p._id, status: "paid" }) });
      const d = await res.json().catch(() => null);
      if (res.ok && d?.success) toast("지급 완료로 바꿨습니다.");
      else toast(d?.error || "바꾸지 못했습니다.", true);
    } catch {
      toast("서버와 통신 중 오류가 발생했습니다.", true);
    } finally {
      setPayBusy(false);
      afterPayout();
    }
  };
  const saveGrantNote = async () => {
    if (!noteEdit) return;
    if (!noteEdit.text.trim()) return toast("사유를 입력해주세요.", true);
    if (await patchItemGrant({ ids: noteEdit.ids, adminNote: noteEdit.text }, "사유를 고쳤습니다.")) setNoteEdit(null);
  };

  // 대상 — "all"(전체 단추) 또는 칸에서 나눈 키 목록(targets, 1명이면 서버가 한 명 경로로 받는다)
  const runItemGrant = async (target: "all" | string[]) => {
    if (isGranting) return;
    const days = itemGrantDays;
    const sentAt = Date.now();
    setIsGranting(true);
    try {
      const res = await fetch("/api/admin/items/grant", {
        method: "POST", headers: { "Content-Type": "application/json" },
        // 수량 — ×N 으로 쌓이는 아이템(stackable)만. 나머지는 늘 1개(서버도 다시 판정한다)
        body: JSON.stringify({ itemId: itemGrant.itemId, ...(target === "all" ? { target } : { targets: target }), days, reason: itemGrant.reason, qty: grantQty, dm: itemGrant.dm,
          ...(itemGrant.dm && itemGrant.dmTitle != null ? { dmTitle: itemGrant.dmTitle } : {}),
          ...(itemGrant.dm && itemGrant.dmBody != null ? { dmBody: itemGrant.dmBody } : {}) }),
      });
      const d = await res.json();
      if (res.ok && d.success) {
        notify(d.message || "지급했습니다.");
        setItemGrant((g) => ({ ...g, target: "", reason: "", dmTitle: null, dmBody: null }));
        setItemAll(false);
        markFresh(sentAt);
        loadItemGrants();
      } else {
        notify(d.message || "지급에 실패했습니다.", true);
        // 못 찾음 · 이름 겹침 — 칩을 서버가 본 대로 다시 맞춘다
        if (target !== "all" && targetRejected(res, d)) itemCheck.recheck();
      }
    } catch {
      notify("서버와 통신 중 오류가 발생했습니다.", true);
    } finally {
      setIsGranting(false);
      setConfirmAllItem(false);
      setMultiConfirm(null);
    }
  };

  // 📌 고른 아이템이 ×N 으로 쌓이는지(1개 단위 상품이 가리키거나 역할 없는 소모형 — /api/admin/items 의 stackable)
  const grantItem: any = grantItems.find((it: any) => it._id === itemGrant.itemId) || null;
  const grantStackable = !!grantItem?.stackable;
  // 보낼 수량 — 1 ~ 99 로 자른 값. 확인 창 · 요청 · 서버가 같은 수를 쓴다
  const grantQty = grantStackable ? Math.min(99, Math.max(1, Math.trunc(Number(itemGrant.qty) || 1))) : 1;
  // 보낼 기간(일, 0 = 영구) — 확인 창 · 요청이 같은 수를 쓴다
  const itemGrantDays = itemGrant.daysMode === "custom" ? Math.max(1, Math.trunc(Number(itemGrant.days) || 0)) : Number(itemGrant.daysMode);

  const submitItemGrant = () => {
    if (!itemGrant.itemId) return notify("지급할 아이템을 선택해 주세요.", true);
    if (itemAll) return setConfirmAllItem(true);
    if (!itemCheck.keys.length) return notify("지급 대상을 입력해주세요.", true);
    if (itemCheck.locked) return notify("대상을 확인해 주세요.", true);
    if (itemCheck.keys.length > 1) return openMulti("item", itemCheck);
    runItemGrant(itemCheck.keys);
  };

  // amount를 넘기면 그 값으로, 넘기지 않으면 입력값 그대로 보낸다 (제거는 음수로 뒤집는다)
  //    대상 — "all"(전체 단추) 또는 칸에서 나눈 키 목록(targets, 1명이면 서버가 한 명 경로로 받는다)
  const runGrant = async (target: "all" | string[], override?: { amount?: number; mode?: "reset" }) => {
    if (isGranting) return;
    // 초기화는 자기 대상 칸(resetTarget)을 쓴다 — 지급 칸의 금액 · 사유는 보내지 않는다(사유가 비면 서버가 「관리자 초기화」로 적는다)
    const reset = override?.mode === "reset";
    const sentAt = Date.now();
    setIsGranting(true);
    try {
      const res = await fetch("/api/xp/grant", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(reset ? {} : { amount: grantSigned, reason: grantForm.reason, dm: grantDm && grantDir === "give" }),
          ...(target === "all" ? { target } : { targets: target }),
          currency: grantKind === "point" && !reset ? "point" : "xp", ...override,
        }),
      });
      const d = await res.json();
      if (res.ok && d.success) {
        notify(d.message || "처리했습니다.");
        if (reset) { setResetTarget(""); setResetOpen(false); }
        else { setGrantForm({ target: "", amount: "", reason: "" }); setGrantAll(false); markFresh(sentAt); }
        loadGrantLogs();
        loadQueue();
      } else {
        notify(d.message || "처리에 실패했습니다.", true);
        // 도중에 끊긴 빙옥 지급 — 반영된 사람의 기록이 남았다
        if (d?.partial) loadGrantLogs();
        // 못 찾음 · 이름 겹침 — 칩을 서버가 본 대로 다시 맞춘다
        if (target !== "all" && targetRejected(res, d)) (reset ? resetCheck : grantCheck).recheck();
      }
    } catch {
      notify("서버와 통신 중 오류가 발생했습니다.", true);
    } finally {
      setIsGranting(false);
      setConfirmAll(false);
      setConfirmReset(null);
      setMultiConfirm(null);
    }
  };

  // 📌 2026-11-15 지급 칸 단추 하나 — 지급 | 회수 고르기에 따라 부호를 붙여 보낸다(회수는 보유량을 넘지 않게 서버가 자른다).
  //    전체 유저 → 확인 창 · 여러 명 → 이름 보이는 확인 창 · 한 명 → 바로
  const submitGrant = () => {
    if (grantMode === "each") {
      if (!eachRows.length) return notify("대상을 입력해 주십시오.", true);
      if (eachRows.some((r) => !r.amount)) return notify(`${grantUnit}을 입력해 주십시오.`, true);
      if (eachCheck.locked) return notify("대상을 확인해 주십시오.", true);
      return setEachConfirm(true);
    }
    if (!grantAbs) return notify(`${grantUnit}을 입력해 주십시오.`, true);
    if (grantAll) return setConfirmAll(true);
    if (!grantCheck.keys.length) return notify("지급 대상을 입력해 주십시오.", true);
    if (grantCheck.locked) return notify("대상을 확인해 주십시오.", true);
    if (grantCheck.keys.length > 1) return openMulti(grantDir === "take" ? "remove" : "grant", grantCheck, grantSigned);
    runGrant(grantCheck.keys, { amount: grantSigned });
  };
  // 방금 지급한 줄 강조 — 서버 시각과 몇 초 어긋나도 잡히게 앞뒤 여유, 6초 뒤 끈다
  const freshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const markFresh = (at: number) => {
    setFreshFrom(at - 15e3);
    if (freshTimer.current) clearTimeout(freshTimer.current);
    freshTimer.current = setTimeout(() => setFreshFrom(0), 6000);
  };

  // ── 📌 2026-11-15 ② 사람마다 금액 — 줄마다 한 번씩 보낸다(확인 창에서 줄 · 이름 · 금액을 보고). 된 줄은 대상만 비우고, 안 된 줄은 그대로 둬 다시 누를 수 있게 ──
  const slotAbs = (s: GrantSlot) => Math.abs(Math.trunc(Number(String(s.amount).replace(/[^\d]/g, "")) || 0));
  const eachRows = slots.map((s, i) => ({ i, keys: parseTargetKeys(s.target) as string[], amount: slotAbs(s) })).filter((r) => r.keys.length);
  const eachPeople = eachRows.reduce((n, r) => n + r.keys.length, 0);
  const eachSum = eachRows.reduce((n, r) => n + r.keys.length * r.amount, 0);
  const eachFound = (k: string) => eachCheck.shown?.found.find((f) => f.userId === k || f.username === k || f.name === k);
  const runEach = async () => {
    if (isGranting) return;
    const sentAt = Date.now();
    setIsGranting(true);
    const done = new Set<number>();
    const fails: string[] = [];
    try {
      for (const r of eachRows) {
        const res = await fetch("/api/xp/grant", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targets: r.keys, amount: r.amount, reason: grantForm.reason, currency: grantKind === "point" ? "point" : "xp", dm: grantDm }),
        }).catch(() => null);
        const d = res ? await res.json().catch(() => null) : null;
        if (res?.ok && d?.success) done.add(r.i);
        else fails.push(`${r.i + 1}위`);
      }
    } finally {
      setIsGranting(false);
      setEachConfirm(false);
    }
    setSlots((prev) => prev.map((x, i) => (done.has(i) ? { ...x, target: "" } : x)));
    if (!fails.length) { notify(`${eachPeople.toLocaleString()}명에게 지급했습니다.`); markFresh(sentAt); }
    else notify(`${fails.join(", ")} 줄을 지급하지 못했습니다.${done.size ? " 나머지 줄은 지급했습니다." : ""}`, true);
    loadGrantLogs();
    loadQueue();
  };

  // ── 📌 2026-11-15 ① 불러오기 — 대상 칸에 더한다(이미 든 사람은 그대로 · 200명까지) ──
  const addTargets = (which: "grant" | "item", ids: string[], label: string) => {
    const cur: string[] = parseTargetKeys(which === "grant" ? grantForm.target : itemGrant.target);
    const next = [...cur];
    let added = 0;
    for (const id of ids) if (!next.includes(id)) { next.push(id); added++; }
    if (next.length > MAX_TARGETS) { toast(`한 번에 ${MAX_TARGETS}명까지입니다.`, true); return; }
    const text = next.join("\n");
    if (which === "grant") setGrantForm((f) => ({ ...f, target: text }));
    else setItemGrant((g) => ({ ...g, target: text }));
    sfxTick();
    toast(added ? `${label}에서 ${added.toLocaleString()}명을 넣었습니다.` : `${label}은 이미 모두 들어 있습니다.`);
  };

  // ── 📌 2026-11-15 ② 자주 쓰는 지급 — 지금 칸에 적힌 그대로(대상까지) 저장 · 고르면 그대로 채움 · 지우기는 되돌리기 ──
  const [presets, setPresets] = useState<GrantPreset[]>([]);
  const [presetId, setPresetId] = useState("");
  const [presetNaming, setPresetNaming] = useState<string | null>(null);
  const [presetBusy, setPresetBusy] = useState(false);
  useEffect(() => {
    if (!isAdmin || tab !== "ledger") return;
    fetch("/api/admin/grant-presets", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (d?.success) setPresets(Array.isArray(d.data?.presets) ? d.data.presets : []); })
      .catch(() => {});
  }, [isAdmin, tab]);
  const putPresets = async (next: GrantPreset[]) => {
    setPresetBusy(true);
    const r = await fetch("/api/admin/grant-presets", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ presets: next }) }).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    setPresetBusy(false);
    if (!r?.ok || !d?.success) { toast(d?.message || "저장하지 못했습니다.", true); return null; }
    setPresets(d.data.presets);
    return d.data.presets as GrantPreset[];
  };
  const savePreset = async () => {
    const name = (presetNaming || "").trim();
    if (!name) return toast("이름을 입력해 주십시오.", true);
    const item = grantKind === "item";
    const p: GrantPreset = {
      id: `p${Date.now().toString(36)}`,
      name,
      kind: grantKind,
      dir: grantDir,
      mode: item ? "same" : grantMode,
      amount: grantAbs,
      target: item ? itemGrant.target : grantForm.target,
      slots: slots.map((s) => ({ amount: slotAbs(s), target: s.target })),
      reason: item ? itemGrant.reason : grantForm.reason,
      dm: item ? itemGrant.dm : grantDm,
      item: item ? { itemId: itemGrant.itemId, daysMode: itemGrant.daysMode, days: itemGrant.days, qty: itemGrant.qty } : null,
    };
    if (await putPresets([...presets, p])) {
      setPresetNaming(null);
      setPresetId(p.id);
      sfxTick();
      toast(`‘${name}’을 자주 쓰는 지급에 저장했습니다.`);
    }
  };
  const applyPreset = (p: GrantPreset) => {
    sfxTick();
    setPresetId(p.id);
    setGrantKind(p.kind);
    if (p.kind === "item") {
      setItemAll(false);
      setItemGrant({ ...EMPTY_ITEM_GRANT, itemId: p.item?.itemId || "", daysMode: p.item?.daysMode || "0", days: p.item?.days || "", qty: p.item?.qty || "1", target: p.target, reason: p.reason, dm: p.dm });
    } else {
      setGrantAll(false);
      setGrantDir(p.mode === "each" ? "give" : p.dir);
      setGrantMode(p.mode);
      setGrantForm({ target: p.target, amount: p.amount ? String(p.amount) : "", reason: p.reason });
      setSlots(p.slots.length ? p.slots.map((s) => ({ target: s.target, amount: s.amount ? String(s.amount) : "" })) : blankSlots());
      setGrantDm(p.dm);
    }
  };
  const removePreset = async () => {
    const p = presets.find((x) => x.id === presetId);
    if (!p) return;
    const before = presets;
    if (await putPresets(presets.filter((x) => x.id !== p.id))) {
      setPresetId("");
      toast(`‘${p.name}’을 지웠습니다.`, false, {
        action: { label: "되돌리기", onClick: () => { putPresets(before).then((ok) => { if (ok) { setPresetId(p.id); toast("되돌렸습니다."); } }); } },
      });
    }
  };

  // ── 등급 · 보상 역할 ──────────────────────────
  //    📌 2026-10-17 「레벨 보상 역할」 표와 「음성 티어 역할 일괄 연결」을 한 표로 합쳤다 — 같은 RoleConfig 를 두 곳에서 고쳐,
  //       표에서 등급 역할의 지급 레벨을 바꾸면 등급 칸에서 말없이 빠졌다. 이제 등급 줄(위에 고정)은 등급 칸에서만 고친다:
  //       역할 · Boost 만 고치고 지급 레벨은 그 등급 시작 레벨 · 배타(최상위 하나만 유지)로 늘 저장한다.
  //    저장된 연결 — 배타 역할 중 지급 레벨이 그 등급 시작 레벨인 것(예전 일괄 연결 칸과 같은 판정)
  const cfgs: RoleCfg[] = configs;
  const savedTier: Record<string, string> = {};
  for (const t of TIERS) {
    const cfg = cfgs.find((c) => c.exclusive && Number(c.rewardLevel) === t.min);
    if (cfg) savedTier[t.key] = cfg.roleId;
  }
  const tierRoleIds = new Set(Object.values(savedTier));
  const [tierForm, setTierForm] = useState(EMPTY_TIER_FORM);
  const [tierSaving, setTierSaving] = useState(false);
  // 승급 화면 미리보기 — 고른 등급의 승급 화면을 소리째 띄운다. 서버에 아무것도 적지 않는다(2026-10-08 운영자 요청)
  const [promoPick, setPromoPick] = useState(3);
  const [promoPlay, setPromoPlay] = useState<number | null>(null);
  const [promoRun, setPromoRun] = useState(0);
  // 📌 2026-11-14 개편 4단계 — 공개 · 퇴장 초기화 · 승급 미리보기 · XP 초기화는 머리 ⋯ 메뉴(드물게 쓰고 위험한 것은 구석에)
  const [flipAsk, setFlipAsk] = useState<"levelPublic" | "resetOnLeave" | null>(null);
  const [flipBusy, setFlipBusy] = useState(false);
  const [promoOpen, setPromoOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetAll, setResetAll] = useState(false);

  // 등급 칸 열기 — 연결된 역할 · 그 역할의 Boost 로 채운다
  const openTier = (t: Tier) => {
    const cfg = cfgs.find((c) => c.roleId === savedTier[t.key]);
    setTierForm({
      roleId: savedTier[t.key] || "",
      buffXp: cfg?.buffXp ? String(cfg.buffXp) : "",
      attendBuffXp: cfg?.attendBuffXp ? String(cfg.attendBuffXp) : "",
    });
    openFormAt("tier", t.key);
  };
  // 역할을 바꾸면 Boost 칸은 그 역할에 이미 걸린 값으로(예전 일괄 연결과 같다 — 새로 붙는 역할의 Boost 를 0 으로 덮지 않는다)
  const pickTierRole = (roleId: string) => {
    const cfg = cfgs.find((c) => c.roleId === roleId);
    setTierForm({ roleId, buffXp: cfg?.buffXp ? String(cfg.buffXp) : "", attendBuffXp: cfg?.attendBuffXp ? String(cfg.attendBuffXp) : "" });
  };

  const saveTier = async () => {
    const t = TIERS.find((x) => x.key === editId);
    if (!t || tierSaving) return;
    const oldId = savedTier[t.key] || "";
    const newId = tierForm.roleId;
    // 같은 역할을 두 등급에 붙이면 지급 · 회수가 서로 싸운다
    if (newId && Object.entries(savedTier).some(([k, id]) => k !== t.key && id === newId)) return toast("같은 역할을 여러 등급에 연결할 수 없습니다.", true);
    if (!oldId && !newId) { closeForm(); return; }

    setTierSaving(true);
    let fail = 0;
    const post = (body: Record<string, unknown>) =>
      fetch("/api/role-config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
        .then((r) => r.ok).catch(() => false);
    // ① 등급에서 빠지는 역할 — Boost 가 있으면 Boost 만 남기고 등급만 풀고, 없으면 설정을 지운다
    if (oldId && oldId !== newId) {
      const cfg = cfgs.find((c) => c.roleId === oldId);
      if (cfg) {
        const ok = (cfg.buffXp || 0) > 0 || (cfg.attendBuffXp || 0) > 0
          ? await post({ roleId: oldId, roleName: cfg.roleName, rewardLevel: null, buffXp: cfg.buffXp || 0, attendBuffXp: cfg.attendBuffXp || 0, exclusive: false })
          : await fetch(`/api/role-config?id=${cfg._id}`, { method: "DELETE" }).then((r) => r.ok).catch(() => false);
        if (!ok) fail++;
      }
    }
    // ② 붙는(또는 그대로인) 역할 — 지급 레벨 = 등급 시작 레벨 · 배타(최상위 하나만 유지) · Boost 는 칸 값
    if (newId) {
      const ok = await post({
        roleId: newId,
        roleName: guildRoles.find((r) => r.id === newId)?.name || t.name,
        rewardLevel: t.min,
        buffXp: Number(tierForm.buffXp) || 0,
        attendBuffXp: Number(tierForm.attendBuffXp) || 0,
        exclusive: true,
      });
      if (!ok) fail++;
    }
    setTierSaving(false);
    fetchCore();
    if (!fail) { closeForm(); setTierForm(EMPTY_TIER_FORM); saved(); }
    else toast(`일부를 저장하지 못했습니다(${fail}건). 다시 시도해 주세요.`, true);
  };

  // ── 저장 핸들러 ─────────────────────────────
  const saveRole = async () => {
    if (!roleForm.roleId) return notify("역할을 선택해주세요.", true);
    // 등급 줄에 연결된 역할은 등급 칸에서만 고친다(이 칸으로 저장하면 지급 레벨 · 배타가 풀려 등급에서 빠진다)
    const own = editId ? cfgs.find((c) => c._id === editId) : null;
    if (tierRoleIds.has(roleForm.roleId) && own?.roleId !== roleForm.roleId) return toast("등급에 연결된 역할입니다. 등급 줄에서 고쳐 주세요.", true);
    const picked = guildRoles.find((r) => r.id === roleForm.roleId);
    const res = await fetch("/api/role-config", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roleId: roleForm.roleId, roleName: picked?.name || "",
        rewardLevel: roleForm.rewardLevel === "" ? null : Number(roleForm.rewardLevel),
        buffXp: Number(roleForm.buffXp) || 0, attendBuffXp: Number(roleForm.attendBuffXp) || 0,
        exclusive: !!roleForm.exclusive,
      }),
    }).catch(() => null);
    if (res?.ok) {
      // 📌 저장은 역할 ID 로 upsert 한다 — 수정 칸에서 역할을 바꾸면 새 역할 설정만 생기고 옛 설정이 남아
      //    그 레벨에서 두 역할을 다 받았다 → 대상이 바뀌었으면 옛 설정을 지운다
      const orig = editId ? configs.find((c) => c._id === editId) : null;
      const moved = orig && orig.roleId !== roleForm.roleId
        ? await fetch(`/api/role-config?id=${editId}`, { method: "DELETE" }).then((r) => r.ok).catch(() => false)
        : true;
      setRoleForm(EMPTY_ROLE); closeForm(); fetchCore();
      if (moved) saved(); else notify("기존 역할 설정을 지우지 못했습니다. 목록에서 삭제해 주세요.", true);
    }
    else notify("저장에 실패했습니다.", true);
  };

  const saveChannel = async () => {
    if (!chForm.channelId) return notify("채널을 선택해주세요.", true);
    if (!chForm.excluded && !(Number(chForm.boostXp) > 0)) return notify("Boost XP를 입력하거나 지급 제외를 선택해주세요.", true);
    const picked = guildChannels.find((c) => c.id === chForm.channelId);
    const res = await fetch("/api/channel-config", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channelId: chForm.channelId, channelName: picked?.name || "",
        channelType: picked?.type || "text",
        boostXp: chForm.excluded ? 0 : Number(chForm.boostXp) || 0, excluded: chForm.excluded,
      }),
    }).catch(() => null);
    if (res?.ok) {
      // 채널도 채널 ID 로 upsert 한다 — 수정 칸에서 채널을 바꿨으면 옛 채널 설정을 지운다
      const orig = editId ? channelConfigs.find((c) => c._id === editId) : null;
      const moved = orig && orig.channelId !== chForm.channelId
        ? await fetch(`/api/channel-config?id=${editId}`, { method: "DELETE" }).then((r) => r.ok).catch(() => false)
        : true;
      setChForm(EMPTY_CHANNEL); closeForm(); fetchCore();
      if (moved) saved(); else notify("기존 채널 설정을 지우지 못했습니다. 목록에서 삭제해 주세요.", true);
    }
    else notify("저장에 실패했습니다.", true);
  };

  const saveQuest = async () => {
    if (!questForm.name.trim()) return notify("퀘스트 이름을 입력해 주세요.", true);
    const res = await fetch("/api/daily-quest", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(questForm),
    }).catch(() => null);
    const d = await res?.json().catch(() => null);
    if (d?.success) { setQuestForm(EMPTY_QUEST); closeForm(); fetchCore(); toast("저장했습니다."); }
    else notify(d?.error || "저장에 실패했습니다.", true);
  };

  // 추천 퀘스트 등록 결과 — 창을 닫고 목록을 다시 불러온다
  const onQuestPresetDone = (d: { created?: string[]; skipped?: string[] }) => {
    setQuestPresetOpen(false);
    fetchCore();
    const made = d.created?.length || 0;
    const skip = d.skipped?.length || 0;
    notify([
      made ? `퀘스트 ${made}개를 등록했습니다.` : "새로 등록한 퀘스트가 없습니다.",
      skip ? `이미 있는 ${skip}개는 건너뛰었습니다.` : "",
    ].filter(Boolean).join("\n"));
  };

  const executeDelete = async () => {
    if (!deleteConfirm) return;
    const api = { role: "/api/role-config", channel: "/api/channel-config", boost: "/api/xp-boost", quest: "/api/daily-quest" }[deleteConfirm.kind];
    const res = await fetch(`${api}?id=${deleteConfirm.id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) { fetchCore(); toast("삭제했습니다."); }
    else toast("삭제하지 못했습니다.", true);
    setDeleteConfirm(null);
  };

  // 📌 ?sec= 로 들어오면(기능 검색 · 다른 화면의 바로가기) 그 패널로 한 번 데려간다.
  //    패널은 데이터가 와야 그려지거나 키가 바뀌므로, 불러오기가 끝난 뒤 한 번만 움직인다. 같은 화면에서 다른 sec 로 오면 다시 움직인다
  const scrolledTo = useRef("");
  const settingsReady = !!settings;
  useEffect(() => {
    if (!anchor || isLoading) return;
    const key = `${tab}:${anchor}`;
    if (scrolledTo.current === key) return;
    const el = document.getElementById(`sec-${anchor}`);
    if (!el) return;
    scrolledTo.current = key;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [tab, anchor, isLoading, settingsReady]);

  // 📌 기능 검색 — ?open=promo · reset · levelPublic · resetOnLeave 는 머리 ⋯ 메뉴의 그 창을 한 번 연다(공개 · 퇴장 초기화는 확인 창)
  const openParam = searchParams.get("open") || "";
  const openedOnce = useRef("");
  useEffect(() => {
    if (!openParam || openedOnce.current === openParam) return;
    if ((openParam === "levelPublic" || openParam === "resetOnLeave") && !settingsReady) return;
    openedOnce.current = openParam;
    if (openParam === "promo") setPromoOpen(true);
    else if (openParam === "reset") setResetOpen(true);
    else if (openParam === "levelPublic" || openParam === "resetOnLeave") setFlipAsk(openParam);
  }, [openParam, settingsReady]);

  // 화면 가리개일 뿐이다 — 실제 방어는 각 API 의 getServerSession + isAdminName 이 한다
  if (gate) return gate;

  // ── 파생값 ──────────────────────────────────
  // 봇이 실제로 지급할 수 있는 역할만 — 디스코드가 관리하는 역할(서버 부스트 등)은 줄 수 없다.
  // 부스트 대상 지정과 인벤토리 표시에는 관리 역할도 쓸 수 있으므로 그쪽은 guildRoles 를 그대로 쓴다.
  const grantableRoles = guildRoles.filter((r) => !r.managed);

  const roleOptions = (list: any[]) => list.map((r) => ({ value: r.id, label: r.name, color: r.color }));
  const channelOptions = guildChannels.map((c) => ({
    value: c.id,
    label: `${CHANNEL_TYPE_ICON[c.type] || "#"} ${c.name}`,
    hint: CHANNEL_TYPE_LABEL[c.type],
    indent: !!c.parentId,
  }));
  // 퀘스트 조건 줄의 채널 이름 — 지운 채널이면 null(조건 줄이 "채널 N곳"으로 적는다)
  const chNameOf = (id: string) => {
    const c = guildChannels.find((x) => x.id === id);
    return c ? `${CHANNEL_TYPE_ICON[c.type] || "#"}${c.name}` : "";
  };

  // 📌 시즌 전환 보호 역할 — 설정 문서(BotSetting)의 배열 하나라 저장은 기존 postSettings 를 그대로 쓴다
  const protectedRoleIds: string[] = Array.isArray(settings?.protectedRoleIds) ? settings.protectedRoleIds : [];
  const toggleProtectedRole = (id: string) =>
    setSettings({
      ...settings,
      protectedRoleIds: protectedRoleIds.includes(id)
        ? protectedRoleIds.filter((x) => x !== id)
        : [...protectedRoleIds, id],
    });

  // ── 설정 변경 추적(저장 줄) ─────────────────
  const settingsDirty =
    !!settings && !!settingsSnap &&
    Object.keys({ ...settingsSnap, ...settings }).some((k) => normSetting(k, settings[k]) !== normSetting(k, settingsSnap[k]));
  const chg = (k: string) => !!settings && !!settingsSnap && normSetting(k, settings[k]) !== normSetting(k, settingsSnap[k]);
  const fmtSetting = (k: string, v: any): string => {
    if (k === "levelPublic") return v ? "공개" : "비공개";
    if (k === "resetOnLeave") return v ? "초기화함" : "유지함";
    if (k === "muteMode") return MUTE_MODES.find((o) => o.v === (v || "off"))?.l || String(v);
    if (k === "muteTarget") return MUTE_TARGETS.find((o) => o.v === (v || "both"))?.l || String(v);
    if (k === "attendStreakEnabled" || k === "boosterLadderOn") return v ? "사용" : "사용 안 함";
    if (k === "protectedRoleIds") return `${Array.isArray(v) ? v.length : 0}개`;
    const raw = v == null && k in SETTING_DEFAULT ? SETTING_DEFAULT[k] : v;
    if (raw == null || raw === "") return "비움";
    const n = Number(raw);
    return Number.isFinite(n) ? n.toLocaleString() : String(raw);
  };
  const settingChanges: string[] = settingsDirty
    ? Object.keys(SETTING_LABEL)
        .filter((k) => chg(k))
        .map((k) => (SETTING_TEXT.has(k) ? `${SETTING_LABEL[k]} 수정` : `${SETTING_LABEL[k]} ${fmtSetting(k, settingsSnap[k])} → ${fmtSetting(k, settings[k])}`))
    : [];

  // ── 연속 출석 규칙 표 — 설정 문서의 배열이라 저장은 저장 줄(postSettings)을 탄다 ──
  const streakRules: any[] = Array.isArray(settings?.attendStreakRules) ? settings.attendStreakRules : [];
  const setStreakRule = (i: number, patch: Record<string, any>) =>
    setSettings({ ...settings, attendStreakRules: streakRules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const addStreakRule = () => setSettings({ ...settings, attendStreakRules: [...streakRules, { ...EMPTY_STREAK_RULE }] });
  const removeStreakRule = (i: number) => setSettings({ ...settings, attendStreakRules: streakRules.filter((_, j) => j !== i) });
  // ── 연속 부스팅 단계 표 — 같은 문서의 배열(저장 줄) ──
  const ladderRows: any[] = Array.isArray(settings?.boosterLadder) ? settings.boosterLadder : [];
  const setLadderRow = (i: number, patch: Record<string, any>) =>
    setSettings({ ...settings, boosterLadder: ladderRows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const addLadderRow = () => setSettings({ ...settings, boosterLadder: [...ladderRows, { ...EMPTY_LADDER_ROW }] });
  const removeLadderRow = (i: number) => setSettings({ ...settings, boosterLadder: ladderRows.filter((_, j) => j !== i) });

  // ── 📌 2026-11-14 정책 탭 시안 2 — 칸 오류 · 판 머리 칩 · 불러오는 중 ──
  //    범위가 뒤집힌 칸은 빨간 밑줄 + 한 줄(서버는 최대를 최소로 맞춰 저장한다 — 저장은 막지 않는다). 규칙 · 단계 오류는 저장 때도 막는다(saveSettings)
  const numOr = (v: unknown, d: number) => (v === "" || v == null || !Number.isFinite(Number(v)) ? d : Number(v));
  const chatRangeErr = !!settings && numOr(settings.chatXpMax, 500) < numOr(settings.chatXpMin, 50);
  const afkRangeErr = !!settings && numOr(settings.afkCheckMaxMin, 30) < numOr(settings.afkCheckMinMin, 20);
  const afkOff = settings?.afkCheckOn === false;
  const mutePct = Math.max(0, Math.min(100, Math.round(numOr(settings?.muteReducePct, 0))));
  const streakErr = streakRuleError(settings?.attendStreakRules);
  const ladderErr = ladderError(settings?.boosterLadder);
  //    불러오는 중 — 판 자리에 회색 줄이 숨 쉬듯(두 기둥 모양 그대로)
  const policySkeleton = (
    <div aria-busy="true" className="xl:flex xl:items-start xl:gap-5">
      {[0, 1].map((k) => (
        <div key={k} className={`min-w-0 py-2 ${k ? "xl:flex-[1] mt-5 xl:mt-0" : "xl:flex-[2]"}`}>
          {[40, 70, 55, 65, 50].map((w, j) => (
            <div key={j} className="h-3.5 my-3.5 rounded-md bg-[#f2f2f2] animate-pulse" style={{ width: `${w}%` }} />
          ))}
        </div>
      ))}
    </div>
  );

  // 노출 방식 칸은 자기 저장 · 취소가 있다 — 그 칸이 열린 동안 저장 줄까지 띄우면 저장 단추가 둘이 된다
  const showSaveBar = settingsDirty && !isFormOpen("questPick");

  // ── 지급 내역 — 📌 2026-11-15 두 보기 ──────────────
  //    운영진 지급 = 수동 XP · 빙옥(Payout manual/admin — 100건씩 이어 붙임) + 아이템 지급(Purchase 운영진 지급 — 300건씩).
  //      같은 때 같은 사유로 여러 명에게 준 건 한 줄(batchRows), 대기 · 실패 칩은 지급 대기열(퀘스트 · 코드 · 초대 포함).
  //    봇 자동 = XpLog(채팅 · 음성 · 출석 · 효과 — 50건씩).
  //    이름을 누르면 그 유저만(서버에서 거른다) · 기간도 서버에서. 검색 칸은 이름 부분 일치(봇은 서버, 운영진은 읽은 것 안에서)
  const logQ = ledgerUser ? "" : logQuery.trim().toLowerCase();
  const nameHit = (s: unknown) => !logQ || String(s || "").toLowerCase().includes(logQ);
  const userHit = (uid?: string) => !ledgerUser || uid === ledgerUser.userId;
  const inSpan = (at: string) => (!ledgerSpan.since || ts(at) >= ts(ledgerSpan.since)) && (!ledgerSpan.until || ts(at) < ts(ledgerSpan.until));
  const payoutRow = (g: PayoutDoc, src: "manual" | "pending"): LRow => ({
    k: (src === "pending" ? "p" : "m") + g._id,
    src,
    kind: src === "pending" ? PAYOUT_SOURCE[g.source || ""] || "기타" : "수동",
    at: g.createdAt,
    userId: g.userId || "",
    name: g.userName || g.userId || "",
    amount: g.amount || 0,
    unit: g.currency === "point" ? "빙옥" : "XP",
    note: g.reason || (src === "manual" ? "관리자 지급" : ""),
    status: g.status,
    error: g.error,
    payout: g,
  });
  const manualRows: LRow[] = (grantLogs as PayoutDoc[]).filter((g) => userHit(g.userId) && nameHit(g.userName || g.userId)).map((g) => payoutRow(g, "manual"));
  const queueRows: LRow[] = queue.filter((g) => userHit(g.userId) && nameHit(g.userName || g.userId) && inSpan(g.createdAt)).map((g) => payoutRow(g, "pending"));
  const waitCount = queue.filter((g) => g.status !== "failed").length;
  const failCount = queue.length - waitCount;
  // 한 사람에게 여러 개 준 건(같은 orderId)은 한 줄 ×N — lib/orderGroups.js
  const itemGroups = groupOrders(itemGrants) as GrantGroup[];
  const itemRows: LRow[] = itemGroups
    .filter((g) => userHit(g.userId) && nameHit(g.userName || g.userId))
    .map((g) => ({
      k: "i" + g._id,
      src: "item" as const,
      kind: "아이템",
      at: g.createdAt,
      userId: g.userId || "",
      name: g.userName || g.userId || "",
      qty: g.qty || 1,
      note: `${g.itemName || "아이템"} ${(g.days || 0) > 0 ? `${g.days}일` : "영구"}${g.adminNote && g.adminNote !== "관리자 지급" ? `, ${g.adminNote}` : ""}`,
      base: `${g.itemName || "아이템"} ${(g.days || 0) > 0 ? `${g.days}일` : "영구"}`,
      status: g.status,
      grant: g,
    }));
  const botRows: LRow[] = logs.map((l) => ({
    k: "b" + l._id,
    src: "bot" as const,
    kind: REASON_LABEL[l.reason] || "봇",
    at: l.createdAt,
    userId: l.userId || "",
    name: l.displayName || l.userId,
    amount: l.amount || 0,
    note: l.reason === "effect" || l.reason === "effect-levelup" ? "아이템 효과" : l.channelName ? `#${l.channelName}` : "",
  }));
  // 운영진 「전체」 — 수동 · 아이템을 둘 다 이어 붙이므로, 더 남은 쪽의 읽은 끝보다 새 것만 보인다(시간순이 어긋나지 않게)
  const manualCut = grantLogsMore && grantLogs.length ? ts(grantLogs[grantLogs.length - 1].createdAt) : -Infinity;
  const itemCut = itemGrantsNext && itemGrants.length ? ts(itemGrants[itemGrants.length - 1].createdAt) : -Infinity;
  const staffCut = Math.max(manualCut, itemCut);
  const ledgerRows: LRow[] =
    ledgerView === "bot" ? botRows
    : ledgerFilter === "xp" ? manualRows.filter((r) => r.unit === "XP")
    : ledgerFilter === "point" ? manualRows.filter((r) => r.unit === "빙옥")
    : ledgerFilter === "item" ? itemRows
    : ledgerFilter === "pending" ? queueRows.filter((r) => r.status !== "failed")
    : ledgerFilter === "failed" ? queueRows.filter((r) => r.status === "failed")
    : [...manualRows, ...itemRows].filter((r) => ts(r.at) >= staffCut).sort((a, b) => ts(b.at) - ts(a.at));
  const ledgerBatches: LBatch[] = ledgerView === "bot" ? ledgerRows.map((r) => ({ k: r.k, rows: [r] })) : batchRows(ledgerRows);
  // 더 불러오기 — 봇은 다음 50건, 운영진은 칩에 맞는 쪽(「전체」는 읽은 끝이 더 새로운 쪽부터 — 그쪽이 화면을 자르고 있다)
  const staffLeft = ledgerView === "staff" && (
    ledgerFilter === "xp" || ledgerFilter === "point" ? grantLogsMore
    : ledgerFilter === "item" ? !!itemGrantsNext
    : ledgerFilter === "" ? grantLogsMore || !!itemGrantsNext
    : false);
  const loadMoreStaff = () => {
    if (ledgerFilter === "item") { if (itemGrantsNext) void loadMoreItemGrants(); return; }
    if (ledgerFilter === "" && itemGrantsNext && (!grantLogsMore || itemCut >= manualCut)) { void loadMoreItemGrants(); return; }
    if (grantLogsMore) void loadMoreGrantLogs();
  };
  const moreBusy = ledgerView === "bot" ? logBusy : grantLogsBusy || itemGrantsBusy;
  const hasMore = ledgerView === "bot" ? logsLeft : staffLeft;
  const loadMoreRef = useRef<() => void>(() => {});
  loadMoreRef.current = ledgerView === "bot" ? () => setLogPage((p) => p + 1) : loadMoreStaff;
  useEffect(() => {
    const el = moreRef.current;
    if (!el || !hasMore || moreBusy || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) loadMoreRef.current(); }, { rootMargin: "240px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, moreBusy, tab, ledgerView, ledgerFilter, ledgerRows.length]);

  // ── 줄 동작 — 다시 지급 · 되돌리기(오른쪽 지급 칸을 채운다) · 아이템 사유 · 회수 · 대기열 지급 완료 · 지급 취소 ──
  //    역할 이전 · 역할 환불 · 역할 정리 기록은 그 도구가 다루므로 사유 · 회수를 두지 않는다(API 도 막는다)
  const statusOf: StatusOf = (r) => {
    if (r.payout) return r.payout.status === "paid" ? null : payoutChip(r.payout.status);
    if (r.grant) return r.grant.status === "completed" ? null : GRANT_STATUS[r.grant.status] || { l: r.grant.status, tone: "neutral" };
    return null;
  };
  const payoutActs = (p?: PayoutDoc): MenuItem[] => [
    ...(p && payoutCompletable(p) ? [{ key: "paid", label: "지급 완료", disabled: payBusy, onSelect: () => completePayout(p) }] : []),
    ...(p && payoutCancelable(p) ? [{ key: "cancel", label: "지급 취소", danger: true, onSelect: () => setPayCancel(p) }] : []),
  ];
  const roleToolNote = (g?: GrantGroup) => /^역할 (이전|환불|정리)/.test(String(g?.adminNote || ""));
  const itemLive = (g?: GrantGroup) => !!g && (g.status === "pending" || g.status === "completed");
  const refill = (rows: LRow[], undo: boolean) => {
    const r0 = rows[0];
    const ids = [...new Set(rows.map((r) => r.userId).filter(Boolean))];
    if (r0.src === "item") {
      const g = r0.grant;
      if (!g?.itemRef || !grantItems.some((it: any) => it._id === g.itemRef)) { toast("이 아이템은 지금 지급할 수 있는 목록에 없습니다.", true); return; }
      const days = g.days || 0;
      const mode = ["0", "7", "30"].includes(String(days)) ? String(days) : "custom";
      setGrantKind("item");
      setItemAll(false);
      setItemGrant({ ...EMPTY_ITEM_GRANT, itemId: g.itemRef, daysMode: mode, days: mode === "custom" ? String(days) : "", qty: String(r0.qty || 1), target: ids.join("\n"), reason: g.adminNote && g.adminNote !== "관리자 지급" ? g.adminNote : "" });
    } else {
      const amts = rows.map((r) => r.amount || 0);
      const same = amts.every((a) => a === amts[0]);
      const neg = amts[0] < 0;
      const reason = r0.note === "관리자 지급" || r0.note === "관리자 회수" ? "" : r0.note;
      setGrantKind(r0.unit === "빙옥" ? "point" : "xp");
      setGrantAll(false);
      setGrantMode("same");
      setGrantDir(undo ? (neg ? "give" : "take") : neg ? "take" : "give");
      setGrantForm({ target: ids.join("\n"), amount: same ? String(Math.abs(amts[0])) : "", reason: undo ? (reason ? `${reason} 되돌리기` : "되돌리기") : reason });
    }
    setGrantOpen(true);
    sfxTick();
    toast(undo ? "되돌릴 내용을 지급 칸에 채웠습니다." : "지급 칸에 채웠습니다.");
  };
  const batchActs = (b: LBatch): MenuItem[] => {
    const r0 = b.rows[0];
    if (r0.src === "bot") return [];
    if (r0.src === "pending") return payoutActs(r0.payout);
    if (r0.src === "manual") {
      return [
        { key: "again", label: "다시 지급", onSelect: () => refill(b.rows, false) },
        { key: "undo", label: "되돌리기", onSelect: () => refill(b.rows, true) },
        ...(b.rows.length === 1 ? payoutActs(r0.payout) : []),
      ];
    }
    const g = r0.grant;
    const acts: MenuItem[] = [{ key: "again", label: "다시 지급", onSelect: () => refill(b.rows, false) }];
    if (g && !roleToolNote(g)) {
      acts.push({ key: "note", label: "사유", disabled: grantRowBusy, onSelect: () => setNoteEdit({ key: g._id, ids: b.rows.flatMap((r) => (r.grant ? r.grant.ids || [String(r.grant._id)] : [])), text: g.adminNote || "" }) });
      if (b.rows.length === 1 && itemLive(g)) acts.push({ key: "revoke", label: "회수", danger: true, disabled: grantRowBusy, onSelect: () => setRevokeTarget(g) });
    }
    return acts;
  };
  const subActs = (r: LRow): MenuItem[] => {
    if (r.src === "manual") return payoutActs(r.payout);
    const g = r.grant;
    if (r.src !== "item" || !g || roleToolNote(g)) return [];
    return [
      { key: "note", label: "사유", disabled: grantRowBusy, onSelect: () => setNoteEdit({ key: g._id, ids: g.ids || [String(g._id)], text: g.adminNote || "" }) },
      ...(itemLive(g) ? [{ key: "revoke", label: "회수", danger: true, disabled: grantRowBusy, onSelect: () => setRevokeTarget(g) }] : []),
    ];
  };
  const toggleBatch = (k: string) => setOpenBatches((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const pickUser = (userId: string, name: string) => { sfxTick(); setLedgerUser({ userId, name }); setLogPage(0); setOpenBatches(new Set()); };
  const switchView = (v: string) => { setLedgerView(v as LedgerView); setLedgerFilter(""); setLogPage(0); setOpenBatches(new Set()); };

  // ── 지급 칸 — 대상 · 금액에 맞춘 단추 글, 최근 사유, 레벨 변화 미리보기 ──
  //    최근 사유 — 직접 적은 것만(「관리자 지급 · 회수 · 초기화 (이름)」처럼 서버가 채운 글은 칸의 흐린 글과 같아 뺀다)
  const recentReasons = [...new Set((grantLogs as PayoutDoc[]).map((g) => String(g.reason || "").trim()).filter((s) => s && s.length <= 24 && !s.startsWith("관리자 ")))].slice(0, 4);
  const targetWho = (all: boolean, check: TargetCheckState) => {
    if (all) return "전체 유저";
    const n = check.keys.length;
    if (!n) return "";
    if (n === 1) return check.shown?.found?.[0]?.name || check.keys[0];
    return `${n.toLocaleString()}명`;
  };
  const grantWho = targetWho(grantAll, grantCheck);
  const grantLabel = !grantWho || !grantAbs
    ? (grantDir === "take" ? "회수" : "지급")
    : grantDir === "take" ? `${grantWho}에게서 ${grantAbs.toLocaleString()} ${grantUnit} 회수` : `${grantWho}에게 ${grantAbs.toLocaleString()} ${grantUnit} 지급`;
  const grantReady = !isGranting && !!grantAbs && (grantAll || (!!grantCheck.keys.length && !grantCheck.locked));
  const itemWho = targetWho(itemAll, itemCheck);
  const itemShort = grantItem ? grantItem.shortName || grantItem.name : "";
  const itemLabel = itemWho && itemShort ? `${itemWho}에게 ${itemShort}${grantQty > 1 ? ` ×${grantQty}` : ""} 지급` : "지급";
  const itemReady = !isGranting && !!itemGrant.itemId && (itemAll || (!!itemCheck.keys.length && !itemCheck.locked));
  const previewList = grantKind !== "item" && !grantAll && grantAbs ? (grantCheck.shown?.found || []) : [];
  // ② 사람마다 — 단추 글 · 준비 · 미리보기(줄 금액으로)
  const eachLabel = eachPeople && eachSum ? `${eachPeople.toLocaleString()}명에게 ${eachSum.toLocaleString()} ${grantUnit} 지급` : "지급";
  const eachReady = !isGranting && eachRows.length > 0 && eachRows.every((r) => r.amount > 0) && !eachCheck.locked;
  const eachPreview = eachRows.flatMap((r) => r.keys.map((k) => ({ f: eachFound(k), amount: r.amount }))).filter((x): x is { f: NonNullable<ReturnType<typeof eachFound>>; amount: number } => !!x.f);
  // 미리보기 한 줄 — XP 는 레벨, 빙옥은 보유(회수는 0 아래로 안 내려간다)
  const previewLine = (f: { userId: string; name: string; xp?: number; point?: number }, delta: number, key = f.userId) => {
    if (grantKind === "point") {
      const before = f.point || 0;
      return (
        <p key={key} className="flex items-center gap-2.5 text-[13px] tabular-nums">
          <b className="w-[88px] shrink-0 truncate font-black">{f.name}</b>
          <span className="font-extrabold text-[#8a8a8a]">{before.toLocaleString()}</span>
          <span aria-hidden className="text-[#a3a3a3]">→</span>
          <b className="font-black text-[#2d7f75]">{Math.max(0, before + delta).toLocaleString()} 빙옥</b>
        </p>
      );
    }
    const a = getLevelByXp(f.xp || 0);
    const b = getLevelByXp(Math.max(0, (f.xp || 0) + delta));
    return (
      <p key={key} className="flex items-center gap-2.5 text-[13px] tabular-nums">
        <b className="w-[88px] shrink-0 truncate font-black">{f.name}</b>
        <span className="font-extrabold text-[#8a8a8a]">Lv.{a}</span>
        <span aria-hidden className="text-[#a3a3a3]">→</span>
        <b className={`font-black ${b > a ? "text-[#e91e3f]" : b < a ? "text-[#b45309]" : "text-[#131313]"}`}>Lv.{b}</b>
      </p>
    );
  };

  const hrefTab = (id: string) => `/admin/bot?tab=${id}`;

  const loadingRow = <div className="py-10 text-center text-[13px] text-[#8a8a8a]">불러오는 중…</div>;

  // ── 표 열 ───────────────────────────────────
  // 등급 · 보상 역할 — 위에 등급 줄(사다리 차례), 그 아래 그 밖의 보상 역할(지급 레벨 순 · 레벨 없는 Boost 역할은 끝)
  // 📌 2026-11-14 개편 4단계 — 등급 10줄은 늘 보이고, 그 밖의 역할은 아래 접힌 묶음(「효과 없음」 역할이 등급 표에 섞이지 않게)
  const tierRows: RoleRow[] = TIERS.map((t) => ({ k: `t:${t.key}`, tier: t, cfg: cfgs.find((c) => c.roleId === savedTier[t.key]) || null }));
  const otherRoleRows: RoleRow[] = [
    ...cfgs
      .filter((c) => !tierRoleIds.has(c.roleId))
      .sort((a, b) => (a.rewardLevel ?? Infinity) - (b.rewardLevel ?? Infinity) || String(a.roleName || "").localeCompare(String(b.roleName || ""), "ko"))
      .map((c) => ({ k: c._id, tier: null, cfg: c })),
  ];
  const boostCell = (n: number | undefined, mob: string) =>
    (n || 0) > 0 ? <span className="tabular-nums"><span className="md:hidden">{mob} </span>+{(n || 0).toLocaleString()}</span> : <Dash />;
  // 📌 첫 열 = 지급(등급 줄은 등급 · 시작 레벨) — 모바일 줄 카드 머리에 「◆ 브론즈 Lv.90+ · 역할」로 함께
  const roleCols: Column<RoleRow>[] = [
    {
      key: "lv", label: "지급", mobile: "title",
      render: ({ tier, cfg }) =>
        tier ? (
          <span className="inline-flex items-center gap-2 min-w-0">
            <span aria-hidden className="shrink-0 w-2.5 h-2.5 rotate-45" style={{ background: tierPaint(tier) }} />
            <span className="font-bold truncate" style={tierText(tier)}>{tier.name}</span>
            <span className="shrink-0 text-[12px] font-bold text-[#8a8a8a] tabular-nums">Lv.{tier.min}+</span>
          </span>
        ) : cfg?.rewardLevel != null ? (
          <span className="font-bold text-[#e91e3f] tabular-nums">Lv.{cfg.rewardLevel}</span>
        ) : (cfg?.buffXp || 0) > 0 || (cfg?.attendBuffXp || 0) > 0 ? <Dash /> : (
          <span className="text-[#5a5a5a]">효과 없음</span>
        ),
    },
    {
      key: "role", label: "역할", mobile: "title",
      render: ({ tier, cfg }) => {
        if (!cfg) return <span className="text-[#a3a3a3]">미연결</span>;
        const role = guildRoles.find((r) => r.id === cfg.roleId);
        return (
          <span className="inline-flex items-center gap-2.5 min-w-0">
            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: role?.color || "#99aab5" }} />
            <span className="font-bold truncate">{cfg.roleName || role?.name || cfg.roleId}</span>
            {!tier && cfg.exclusive && <StatusChip>배타</StatusChip>}
          </span>
        );
      },
    },
    { key: "buff", label: "채팅·음성 Boost", align: "right", render: ({ cfg }) => boostCell(cfg?.buffXp, "채팅/음성") },
    { key: "attend", label: "출석 Boost", align: "right", render: ({ cfg }) => boostCell(cfg?.attendBuffXp, "출석") },
  ];
  const openRoleRow = (r: RoleRow) => {
    if (r.tier) return openTier(r.tier);
    const c = r.cfg;
    if (!c) return;
    // exclusive 는 폼에 칸이 없다 — 옮겨 담지 않으면 배타 역할을 수정할 때 조용히 풀린다
    setRoleForm({
      roleId: c.roleId,
      rewardLevel: c.rewardLevel == null ? "" : String(c.rewardLevel),
      buffXp: c.buffXp ? String(c.buffXp) : "",
      attendBuffXp: c.attendBuffXp ? String(c.attendBuffXp) : "",
      exclusive: !!c.exclusive,
    });
    openFormAt("role", c._id);
  };
  // 열린 칸의 줄 — 등급 칸은 "t:<등급 키>", 역할 칸은 설정 _id
  const roleSelKey = isFormOpen("tier") ? `t:${editId}` : isFormOpen("role") ? editId : null;
  const openTierRow = TIERS.find((t) => t.key === editId) || null;
  // 등급 칸 역할 목록 — 다른 등급에 연결된 역할은 뺀다(같은 역할을 두 등급에 붙이지 않게)
  const tierRoleOptions = grantableRoles.filter((r) => !tierRoleIds.has(r.id) || r.id === savedTier[openTierRow?.key || ""]);
  // 보상 역할 칸 역할 목록 — 등급에 연결된 역할은 뺀다(그 칸에서 저장하면 등급에서 빠진다). 고치는 중인 역할은 남긴다
  const rewardRoleOptions = grantableRoles.filter((r) => !tierRoleIds.has(r.id) || r.id === roleForm.roleId);

  const channelCols: Column<any>[] = [
    {
      key: "ch", label: "채널", mobile: "title",
      render: (c) => {
        const live = guildChannels.find((g) => g.id === c.channelId);
        return (
          <span className="inline-flex items-center gap-2 min-w-0">
            <span className="text-[12px] text-[#8a8a8a] shrink-0">{CHANNEL_TYPE_ICON[c.channelType] || "#"}</span>
            <span className="font-bold truncate">{live?.name || c.channelName || c.channelId}</span>
          </span>
        );
      },
    },
    {
      key: "eff", label: "효과",
      render: (c) =>
        c.excluded ? <StatusChip tone="bad">XP 지급 제외</StatusChip>
        : c.boostXp > 0 ? <span className="font-bold text-[#e91e3f] tabular-nums">+{c.boostXp.toLocaleString()} XP</span>
        : <span className="text-[#5a5a5a]">효과 없음</span>,
    },
    {
      key: "scope", label: "범위",
      render: (c) => (c.channelType === "category" ? <span className="text-[#5a5a5a]">하위 채널 전체</span> : <Dash />),
    },
  ];

  // 📌 퀘스트 — 고른 주기 탭의 줄만(서버가 준 order 순). 줄은 이름 · 조건 · 보상만, 설명은 시트에서
  const questRows = quests.filter((q) => (q.period || "daily") === questView);
  const questCount = (p: string) => quests.filter((q) => (q.period || "daily") === p).length;
  //    탭 아래 한 줄 — 「매일 자정 초기화, 활성 27개 중 3개 무작위, 바꾸기 무료 3회, 그다음 빙옥 1」 → 누르면 그 자리에서 세 칸을 고친다
  const pf = QUEST_PICK_FIELDS.find((x) => x.period === questView) || QUEST_PICK_FIELDS[0];
  const pfOn = questRows.filter((q) => q.enabled).length;
  const pfPick = Number(settingsSnap?.[pf.key] ?? 0);
  const pfRr = Number(settingsSnap?.[pf.rr] ?? REROLL_FREE_DEF);
  const pfPrice = Number(settingsSnap?.[pf.price] ?? pf.priceDef);
  const pickLine = !settingsSnap ? "" : pfPick > 0 && pfOn > pfPick
    ? [`${pf.every} 초기화`, `활성 ${pfOn}개 중 ${pfPick}개 무작위`, pfRr > 0 ? `바꾸기 무료 ${pfRr}회` : "", pfPrice > 0 ? `그다음 빙옥 ${pfPrice}` : ""].filter(Boolean).join(", ")
    : `${pf.every} 초기화, 활성 ${pfOn}개 전부`;
  const picksOpen = isFormOpen("questPick");
  const savePicksBusy = async () => {
    if (pickSaving) return;
    setPickSaving(true);
    try { await savePicks(); } finally { setPickSaving(false); }
  };
  //    ⋮ — 복제(꺼진 사본) · 끄기/켜기(바로, 실패하면 되돌림) · 삭제(바로 → 되돌리기는 새로 만든다). 저장은 /api/daily-quest 줄 하나씩
  const postQuest = async (body: any) => {
    const r = await fetch("/api/daily-quest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    if (!d?.success) throw new Error(d?.error || "저장하지 못했습니다.");
    return d.data;
  };
  const questToggle = async (q: any) => {
    const before = quests;
    setQuests((l) => l.map((x) => (x._id === q._id ? { ...x, enabled: !q.enabled } : x)));
    try { await postQuest({ ...questToForm(q), enabled: !q.enabled }); toast(q.enabled ? "껐습니다." : "켰습니다."); }
    catch (e: any) { setQuests(before); toast(e?.message || "바꾸지 못했습니다.", true); }
  };
  const questDup = async (q: any) => {
    try { await postQuest({ ...questToForm(q), id: "", name: `${q.name} 사본`, enabled: false, order: (q.order || 0) + 1 }); fetchCore(); toast("꺼진 사본을 만들었습니다."); }
    catch (e: any) { toast(e?.message || "복제하지 못했습니다.", true); }
  };
  const questRemove = async (q: any) => {
    const before = quests;
    setQuests((l) => l.filter((x) => x._id !== q._id));
    if (isFormOpen("quest") && editId === q._id) closeForm();
    const r = await fetch(`/api/daily-quest?id=${q._id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { setQuests(before); toast("삭제하지 못했습니다.", true); return; }
    toast(`‘${q.name}’을 삭제했습니다.`, false, {
      action: { label: "되돌리기", onClick: () => { postQuest({ ...questToForm(q), id: "" }).then(() => { fetchCore(); toast("되돌렸습니다."); }).catch((e) => toast(e?.message || "되돌리지 못했습니다.", true)); } },
    });
  };
  //    끌어서 순서 — 같은 주기 안에서. 자리가 바뀐 줄만 order 를 1부터 다시 매겨 저장(실패하면 다시 불러온다)
  const questDrop = async (fromId: string, toId: string) => {
    if (fromId === toId) return;
    const list = [...questRows];
    const from = list.findIndex((q) => q._id === fromId);
    const to = list.findIndex((q) => q._id === toId);
    if (from < 0 || to < 0) return;
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    const changed = list.map((q, i) => ({ q, order: i + 1 })).filter(({ q, order }) => q.order !== order);
    if (!changed.length) return;
    const orderOf = new Map(changed.map(({ q, order }) => [q._id, order]));
    const pos = new Map(list.map((q, i) => [q._id, i]));
    setQuests((l) => l.map((x) => (orderOf.has(x._id) ? { ...x, order: orderOf.get(x._id) } : x))
      .sort((a, b) => ((a.period || "daily") === questView && (b.period || "daily") === questView ? (pos.get(a._id) ?? 0) - (pos.get(b._id) ?? 0) : 0)));
    try { await Promise.all(changed.map(({ q, order }) => postQuest({ ...questToForm(q), order }))); toast("순서를 바꿨습니다."); }
    catch { toast("순서를 저장하지 못했습니다.", true); fetchCore(); }
  };

  const tableFlat = "!border-0 !rounded-none";

  // 머리 ⋯ — 오른쪽 옅은 글은 저장된 상태(바로 저장되므로 스냅샷 기준)
  const headMenu: MenuItem[] = [
    { key: "pub", label: "SYSTEM : LEVEL 공개", hint: settingsSnap ? (settingsSnap.levelPublic ? "공개 중" : "비공개") : "", disabled: !settingsSnap, onSelect: () => setFlipAsk("levelPublic") },
    { key: "leave", label: "퇴장 시 XP 초기화", hint: settingsSnap ? (settingsSnap.resetOnLeave ? "켜짐" : "꺼짐") : "", disabled: !settingsSnap, onSelect: () => setFlipAsk("resetOnLeave") },
    { key: "promo", label: "승급 화면 미리보기", divider: true, onSelect: () => setPromoOpen(true) },
    { key: "reset", label: "XP 초기화", danger: true, divider: true, onSelect: () => setResetOpen(true) },
  ];
  const flipOn = flipAsk ? !!settingsSnap?.[flipAsk] : false;
  const resetName = resetCheck.data?.found?.[0]?.name || "";
  const resetReady = resetAll || (resetCheck.keys.length === 1 && !resetCheck.locked && !!resetName);

  return (
    <AdminPage
      section="SYSTEM : LEVEL"
      title="레벨 설정"
      tabs={<AdminTabs tabs={TAB_ORDER} current={tab} hrefOf={hrefTab} />}
      // 랭킹은 유저 화면이 상위호환이라 관리자 쪽에 따로 두지 않는다 — 머리의 바로가기 하나로만 남긴다
      // 탭마다 머리 단추가 생겼다 없어지면 모바일에서 줄바꿈이 달라져 탭 줄이 밀린다 — 늘 같은 단추(메모: tabs-never-move)
      // 📌 2026-11-14 개편 4단계 — 공개 · 퇴장 초기화 · 승급 미리보기 · XP 초기화는 이 ⋯ 하나에(판을 따로 두지 않는다). 탭마다 같은 단추라 탭 줄이 안 밀린다
      actions={
        <span className="inline-flex items-center gap-2">
          <Link href="/level?tab=rank" className={LINK_PILL}>랭킹 보기</Link>
          <MoreMenu label="레벨 설정 메뉴" align="end" width={252} items={headMenu} />
        </span>
      }
      footer={
        <SaveBar
          dirty={showSaveBar}
          changes={settingChanges}
          onSave={saveSettings}
          onReset={() => { if (settingsSnap) setSettings(settingsSnap); }}
          saving={savingSettings}
          float
        />
      }
    >
      {/* ═══════════ 정책 ═══════════
          📌 XP 가 얼마나 · 언제 더 붙는지를 한 탭에. 공개 토글 · 퇴장 초기화처럼 되돌리기 어려운 설정은 맨 아래 빨간 테두리 판 하나에 모았다.
          📌 2026-11-14 운영자 「ㄱ」 시안 2(.claude/mockups/admin-level/시안-레벨설정.png · mock.mjs) — 「가독성이 너무 떨어진다」 →
             벤토 배치: 넓은 기둥(지급량 · 강화 · 서버 부스터 · 연속 출석 | 기간제 부스트) + 좁은 기둥(핫타임 · 음소거 · AFK · 채널 정책), 아래 공개 · 초기화.
             값은 상자 없이 큰 숫자(BigNum — 쉼표 · 단위 · 키보드 ↑ ↓)로 그 자리에서 고치고, 칸 사이는 헤어라인(StatGrid). 설명 줄은 이름에 올리면 뜨는 말풍선.
             「버튼이 너무 많아 정신없다」로 − + 단추 · ⓘ · 섹션 칩 줄은 뺐다. 바뀐 칸은 이름 옆 빨간 점, 저장은 가운데 떠오르는 저장 줄(SaveBar float) */}
      {tab === "policy" && (settings ? (
        <>
          <div className="xl:flex xl:items-start xl:gap-5">
            {/* 넓은 기둥 */}
            <div className="min-w-0 xl:flex-[2] space-y-5">
              <Panel id="sec-xp" className="scroll-mt-24" title="지급량 · 주기" plainHead flush>
                <StatGrid cols={2} md={3}>
                  <StatCell label="채팅 XP" hint="메시지 1회당 최소와 최대 사이에서 무작위" changed={chg("chatXpMin") || chg("chatXpMax")} error={chatRangeErr ? "최대가 최소보다 작습니다." : undefined}>
                    <BigNum label="채팅 XP 최소" value={settings.chatXpMin ?? 50} onChange={(v) => setSettings({ ...settings, chatXpMin: v })} error={chatRangeErr} />
                    <span className="text-[13px] font-bold text-[#a3a3a3]">~</span>
                    <BigNum label="채팅 XP 최대" value={settings.chatXpMax ?? 500} onChange={(v) => setSettings({ ...settings, chatXpMax: v })} unit="XP" error={chatRangeErr} />
                  </StatCell>
                  <StatCell label="채팅 쿨타임" hint="이 시간 안의 추가 메시지는 지급 없음" changed={chg("chatCooldownSec")}>
                    <BigNum label="채팅 쿨타임" value={settings.chatCooldownSec} onChange={(v) => setSettings({ ...settings, chatCooldownSec: v })} unit="초" />
                  </StatCell>
                  <StatCell label="음성 XP" hint="음성 지급 1회당 기본 지급량" changed={chg("voiceXp")}>
                    <BigNum label="음성 XP" value={settings.voiceXp} onChange={(v) => setSettings({ ...settings, voiceXp: v })} unit="XP" />
                  </StatCell>
                  <StatCell label="음성 지급 주기" hint="사람마다 이 시간을 채울 때마다 1회분, 못 채우고 나가면 머문 만큼" changed={chg("voiceIntervalSec")} sub={secText(settings.voiceIntervalSec)}>
                    <BigNum label="음성 지급 주기" value={settings.voiceIntervalSec} onChange={(v) => setSettings({ ...settings, voiceIntervalSec: v })} unit="초" min={30} />
                  </StatCell>
                  <StatCell label="출석체크 XP" hint="일일 출석 보상(하루 한 번)" changed={chg("attendXp")}>
                    <BigNum label="출석체크 XP" value={settings.attendXp} onChange={(v) => setSettings({ ...settings, attendXp: v })} unit="XP" />
                  </StatCell>
                  <StatCell label="출석 인정 접속" hint="음성 채널에 하루 이만큼 머무르면 출석 보상" changed={chg("attendVoiceMin")}>
                    <BigNum label="출석 인정 접속 시간" value={settings.attendVoiceMin ?? 60} onChange={(v) => setSettings({ ...settings, attendVoiceMin: v })} unit="분" min={1} max={1440} />
                  </StatCell>
                </StatGrid>
              </Panel>

              {/* 📌 서버 부스터 보상(2026-10-25 운영자 "혜택은 나중에 내가 수정할테니까 추가해") — 봇 features/boosterBonus.js 가 지급, 부스터 화면(/booster)이 같은 값을 보인다.
                     최초 부스팅: 처음 부스트한 사람에게 한 번. 연속 부스팅: 디스코드 부스트 시작일부터 이어진 개월, 단계마다 사람당 한 번.
                     「사용」은 기본 꺼짐(2026-10-25 — 임시 수치로 오래된 부스터에게 한꺼번에 나가면 되돌릴 수 없다). 단계는 개월로 구분 — 개월을 바꾸면 새 단계라 다시 지급된다.
                     단계를 다 지우고 저장하면 연속 부스팅 보상은 꺼진다. 📌 시안 2 — 단계는 세 줄씩(폰 한 줄) 헤어라인, ✕ 는 PC 에서 올렸을 때만 */}
              <Panel
                id="sec-booster"
                className="scroll-mt-24"
                title={<>서버 부스터 보상<Count n={ladderRows.length} /></>}
                right={<Btn variant="ghost" size="sm" onClick={addLadderRow} disabled={ladderRows.length >= BOOSTER_LADDER_MAX}>＋ 단계</Btn>}
                plainHead
                flush
              >
                <StatGrid cols={1} md={2}>
                  <StatCell label="최초 부스팅" hint="처음 부스트한 사람에게 한 번" changed={chg("boosterStartXp") || chg("boosterStartPoint")}>
                    <BigNum label="최초 부스팅 XP" value={settings.boosterStartXp ?? 150000} onChange={(v) => setSettings({ ...settings, boosterStartXp: v })} unit="XP" />
                    <BigNum label="최초 부스팅 빙옥" value={settings.boosterStartPoint ?? 30} onChange={(v) => setSettings({ ...settings, boosterStartPoint: v })} unit="빙옥" />
                  </StatCell>
                  <StatCell label="연속 부스팅 보상" hint="켜면 봇이 지급하고 부스터 화면에 보입니다. 개월을 바꾸면 새 단계로 다시 지급됩니다" changed={chg("boosterLadderOn")}>
                    <span className="h-9 inline-flex items-center">
                      <Toggle on={!!settings.boosterLadderOn} onClick={() => setSettings({ ...settings, boosterLadderOn: !settings.boosterLadderOn })} onLabel="사용 중" offLabel="사용 안 함" />
                    </span>
                  </StatCell>
                </StatGrid>
                {ladderRows.length === 0 ? (
                  <PanelEmpty>연속 부스팅 단계가 없습니다.</PanelEmpty>
                ) : (
                  <StatGrid cols={1} md={3} className="border-t border-[#ededed]">
                    {ladderRows.map((r, i) => (
                      <div key={i} className="group relative flex flex-wrap items-baseline gap-x-1.5 gap-y-1 pl-4 md:pl-5 pr-7 py-2.5">
                        <BigNum size="sm" label={`${i + 1}번째 단계 연속 개월`} value={r?.months ?? ""} min={1} max={120} unit="개월" onChange={(v) => setLadderRow(i, { months: v })} />
                        <BigNum size="sm" label={`${i + 1}번째 단계 XP`} value={r?.xp ?? ""} max={10_000_000} unit="XP" onChange={(v) => setLadderRow(i, { xp: v })} />
                        <BigNum size="sm" label={`${i + 1}번째 단계 빙옥`} value={r?.point ?? ""} max={10_000_000} unit="빙옥" onChange={(v) => setLadderRow(i, { point: v })} />
                        <button type="button" aria-label={`${i + 1}번째 단계 삭제`} onClick={() => removeLadderRow(i)} className={ROW_X}>✕</button>
                      </div>
                    ))}
                  </StatGrid>
                )}
                {ladderErr && <p className="px-4 md:px-5 py-2.5 border-t border-[#ededed] text-[12px] font-bold text-[#d01634]">{ladderErr}</p>}
              </Panel>

              {/* 📌 연속 출석 보너스 — 켜기 + 규칙(설정 문서의 배열). 규칙 한 줄 = 연속 일수 · XP · 빙옥 · 배수마다 반복 */}
              <Panel
                id="sec-streak"
                className="scroll-mt-24"
                title={<>연속 출석 보너스<Count n={streakRules.length} /></>}
                right={<Btn variant="ghost" size="sm" onClick={addStreakRule} disabled={streakRules.length >= MAX_STREAK_RULES}>＋ 규칙</Btn>}
                plainHead
                flush
              >
                <SetRow label="사용" changed={chg("attendStreakEnabled")}>
                  <Toggle on={!!settings.attendStreakEnabled} onClick={() => setSettings({ ...settings, attendStreakEnabled: !settings.attendStreakEnabled })} onLabel="사용 중" offLabel="사용 안 함" />
                </SetRow>
                {streakRules.length === 0 ? (
                  <PanelEmpty>규칙이 없습니다.</PanelEmpty>
                ) : (
                  <StatGrid cols={1} md={2} className="border-t border-[#ededed]">
                    {streakRules.map((r, i) => (
                      <div key={i} className="group relative flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pl-4 md:pl-5 pr-9 py-2.5">
                        <BigNum size="sm" label={`${i + 1}번째 규칙 연속 일수`} value={r?.days ?? ""} min={1} max={365} unit="일" onChange={(v) => setStreakRule(i, { days: v })} />
                        <BigNum size="sm" label={`${i + 1}번째 규칙 XP`} value={r?.xp ?? ""} max={10_000_000} unit="XP" onChange={(v) => setStreakRule(i, { xp: v })} />
                        <BigNum size="sm" label={`${i + 1}번째 규칙 빙옥`} value={r?.point ?? ""} max={10_000_000} unit="빙옥" onChange={(v) => setStreakRule(i, { point: v })} />
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#5a5a5a]">
                          <Switch on={!!r?.repeat} onChange={(v) => setStreakRule(i, { repeat: v })} label={`${i + 1}번째 규칙 배수마다 반복`} />
                          반복
                        </span>
                        <button type="button" aria-label={`${i + 1}번째 규칙 삭제`} onClick={() => removeStreakRule(i)} className={ROW_X}>✕</button>
                      </div>
                    ))}
                  </StatGrid>
                )}
                {streakErr && <p className="px-4 md:px-5 py-2.5 border-t border-[#ededed] text-[12px] font-bold text-[#d01634]">{streakErr}</p>}
              </Panel>

              {/* 📌 기간제 부스트는 2026-11-14 「일정」(app/admin/schedule)으로 옮겼다 */}

              {/* 강화 — 유저가 XP·POINT 로 단계를 올려 채팅 구간·음성 지급을 영구히 키운다 (lib/enhance.js). PC 는 행=종류 · 열=항목, 폰은 종류마다 두 칸씩(작은 이름)
                     📌 2026-11-14 개편 4단계 — 거의 안 고치는 판이라 넓은 기둥 맨 아래로 */}
              <Panel id="sec-enhance" className="scroll-mt-24" title="강화" plainHead flush>
                <div className="px-4 md:px-5 pb-2">
                  <div className="hidden md:flex items-center gap-3 py-2 border-b border-[#ededed]">
                    <span className="w-12 shrink-0" />
                    {ENHANCE_COLS.map((c, j) => (
                      <span key={c} className="flex-1 min-w-0">
                        <HintLabel hint={ENHANCE_HINT[j]} className="!text-[12px]">{c}</HintLabel>
                      </span>
                    ))}
                  </div>
                  {ENHANCE_FIELDS.map((g, i) => (
                    <div key={g.kind} className={`md:flex md:items-center md:gap-3 py-3 ${i > 0 ? "border-t border-[#f2f2f2]" : ""}`}>
                      <span className="w-12 shrink-0 flex items-center gap-1.5 mb-1.5 md:mb-0 text-[14px] font-black">
                        {g.label}
                        {g.fields.some((f) => chg(f.key)) && <span aria-label="바뀜" className="admin-pop w-1.5 h-1.5 rounded-full bg-[#e91e3f]" />}
                      </span>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-2 md:flex md:flex-1 md:gap-3">
                        {g.fields.map((f, j) => (
                          <div key={f.key} className="min-w-0 md:flex-1">
                            <span className="md:hidden block text-[11px] font-bold text-[#8a8a8a]">{ENHANCE_COLS[j]}</span>
                            <BigNum size="md" label={`${g.label} ${f.label}`} value={settings[f.key] ?? f.def} min={f.min} max={f.max} unit={ENHANCE_UNIT[j]}
                              onChange={(v) => setSettings({ ...settings, [f.key]: v })} />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>

            {/* 좁은 기둥 */}
            <div className="min-w-0 xl:flex-[1] space-y-5 mt-5 xl:mt-0">
              {/* 📌 2026-11-14 핫타임 판은 「일정」(app/admin/schedule — 여러 개 예약 · 시간대)으로 옮겼다 */}
              <Panel id="sec-muting" className="scroll-mt-24" title="음소거 처리" plainHead flush>
                <SetRow label="처리" hint="차단은 지급과 음성 시간을 모두 건너뜁니다" changed={chg("muteMode")}>
                  <Segmented options={MUTE_MODES} value={settings.muteMode || "off"} onChange={(v) => setSettings({ ...settings, muteMode: v })} />
                </SetRow>
                <SetRow col label="감소 비율" changed={chg("muteReducePct")}>
                  <div className="flex items-center gap-3">
                    <input type="range" min={0} max={100} aria-label="감소 비율" value={mutePct} disabled={settings.muteMode !== "reduce"}
                      onChange={(e) => setSettings({ ...settings, muteReducePct: e.target.value })} className="flex-1 min-w-0 h-1 cursor-pointer accent-[#131313] disabled:cursor-default disabled:opacity-40" />
                    <span className={`shrink-0 w-14 text-right ${settings.muteMode !== "reduce" ? "opacity-40" : ""}`}>
                      <b className="text-[20px] font-black tabular-nums">{mutePct}</b>
                      <span className="ml-0.5 text-[12px] font-extrabold text-[#8a8a8a]">%</span>
                    </span>
                  </div>
                  {settings.muteMode === "reduce" && (
                    <p className="mt-1 text-[12px] font-bold text-[#8a8a8a]">원래의 <b className="text-[#131313] tabular-nums">{100 - mutePct}%</b>만 지급</p>
                  )}
                </SetRow>
                <SetRow label="적용 기준" hint="어떤 상태를 음소거로 볼지" changed={chg("muteTarget")}>
                  <Segmented options={MUTE_TARGETS} value={settings.muteTarget || "both"} onChange={(v) => setSettings({ ...settings, muteTarget: v })} />
                </SetRow>
                {/* 📌 2026-10-25 운영자 "헤드셋까지 끄면 XP 지급 차단 · 음성 시간 누적도 안 됨" — 설정과 상관없이 늘(봇 voiceTime.js multOf). 바꾸는 칸이 아니라 규칙만 보인다 */}
                <SetRow label="헤드셋 끔" hint="설정과 상관없이 늘 차단, 음성 시간도 안 쌓입니다">
                  <span className="text-[13px] font-black text-[#131313]">늘 차단</span>
                </SetRow>
              </Panel>

              {/* 📌 2026-10-04 AFK 방지 시스템(운영자 명칭) — 음성 채널에 혼자인 사람에게 그 채널 채팅으로 [확인] 버튼(본인만 누름). 관리자 · 서포터즈는 빠진다(bot/src/features/afkCheck.js)
                     2026-12-07 「잠수의 기준」 — 혼자(마이크 켬 · 끔) · 2인 이상에 마이크만 끔 두 경우, 헤드셋 끔과 2인 이상 마이크 켬은 확인 안 함 */}
              <Panel id="sec-afk" className="scroll-mt-24" title="AFK 방지 시스템" plainHead flush>
                <SetRow label="사용" hint="헤드셋을 끈 사람, 여럿이 있을 때 마이크를 켠 사람, 관리자와 서포터즈 제외" changed={chg("afkCheckOn")}>
                  <Toggle on={settings.afkCheckOn !== false} onClick={() => setSettings({ ...settings, afkCheckOn: settings.afkCheckOn === false })} onLabel="사용 중" offLabel="사용 안 함" />
                </SetRow>
                <StatGrid cols={2} className="border-t border-[#ededed]">
                  <StatCell label="첫 확인(혼자)" hint="혼자가 된 뒤, 마이크를 켜도 꺼도 같음" changed={chg("afkCheckFirstMin")}>
                    <BigNum label="첫 확인(혼자)" value={settings.afkCheckFirstMin ?? 15} min={1} unit="분" disabled={afkOff} onChange={(v) => setSettings({ ...settings, afkCheckFirstMin: v })} />
                  </StatCell>
                  <StatCell label="첫 확인(마이크 끔)" hint="다른 사람과 같이 있는데 마이크만 끈 뒤" changed={chg("afkCheckMutedMin")}>
                    <BigNum label="첫 확인(마이크 끔)" value={settings.afkCheckMutedMin ?? 30} min={1} unit="분" disabled={afkOff} onChange={(v) => setSettings({ ...settings, afkCheckMutedMin: v })} />
                  </StatCell>
                  <StatCell label="제재 이력" hint="음성 XP 정지나 XP 획득 중단 이력이 있는 사람의 첫 확인 최대, 잠수 이동마다 5분씩 줄어 10분까지" changed={chg("afkCheckSanctionMin")}>
                    <BigNum label="첫 확인(제재 이력)" value={settings.afkCheckSanctionMin ?? 30} min={1} unit="분" disabled={afkOff} onChange={(v) => setSettings({ ...settings, afkCheckSanctionMin: v })} />
                  </StatCell>
                  <StatCell label="다음 확인" hint="확인 뒤에도 대상이면 이 사이 무작위" changed={chg("afkCheckMinMin") || chg("afkCheckMaxMin")} error={afkRangeErr ? "최대가 최소보다 작습니다." : undefined}>
                    <BigNum label="다음 확인 최소" value={settings.afkCheckMinMin ?? 20} min={1} disabled={afkOff} error={afkRangeErr} onChange={(v) => setSettings({ ...settings, afkCheckMinMin: v })} />
                    <span className="text-[13px] font-bold text-[#a3a3a3]">~</span>
                    <BigNum label="다음 확인 최대" value={settings.afkCheckMaxMin ?? 30} min={1} unit="분" disabled={afkOff} error={afkRangeErr} onChange={(v) => setSettings({ ...settings, afkCheckMaxMin: v })} />
                  </StatCell>
                  <StatCell label="응답 시간" hint="안 누르면 서버 잠수 채널로 이동" changed={chg("afkCheckReplyMin")}>
                    <BigNum label="응답 시간" value={settings.afkCheckReplyMin ?? 5} min={1} max={60} unit="분" disabled={afkOff} onChange={(v) => setSettings({ ...settings, afkCheckReplyMin: v })} />
                  </StatCell>
                </StatGrid>
              </Panel>

              {/* 채널 정책 — 채널 · 카테고리별 Boost XP · 지급 제외(2026-10-17 콘텐츠 탭에서 옮김) */}
              <Panel
                id="sec-channels"
                className="scroll-mt-24"
                title={<>채널 정책<Count n={channelConfigs.length} /></>}
                right={<Btn variant="ghost" size="sm" onClick={() => { setChForm(EMPTY_CHANNEL); openFormAt("channel"); }}>＋ 추가</Btn>}
                plainHead
                flush
              >
                {isLoading ? loadingRow
                  : channelConfigs.length === 0 ? <PanelEmpty>설정된 채널이 없습니다.</PanelEmpty>
                  : (
                    <DataTable
                      className={tableFlat}
                      columns={channelCols}
                      rows={channelConfigs}
                      rowKey={(c) => c._id}
                      selectedKey={isFormOpen("channel") ? editId : null}
                      onRowClick={(c) => { setChForm({ channelId: c.channelId, boostXp: c.boostXp ? String(c.boostXp) : "", excluded: !!c.excluded }); openFormAt("channel", c._id); }}
                    />
                  )}
              </Panel>
            </div>
          </div>

          {/* 📌 공개 · 퇴장 초기화는 2026-11-14 머리 ⋯ 메뉴로 옮겼다(바꿀 때 확인 창 · 바로 저장) */}
        </>
      ) : policySkeleton)}

      {/* ═══════════ 역할 ═══════════
          📌 왼쪽은 등급 10줄 + 접힌 「그 밖의 역할」, 오른쪽은 시즌 전환 보호 역할(접힌 한 줄 → 체크 목록, 저장 줄로 저장) */}
      {tab === "roles" && (
        <PanelGrid>
          <div className="min-w-0 space-y-5">
            <Panel
              id="sec-reward"
              className="scroll-mt-24"
              title={<>등급 · 보상 역할<Count n={configs.length} /></>}
              right={<Btn variant="secondary" size="sm" onClick={() => { setRoleForm(EMPTY_ROLE); openFormAt("role"); }}>＋ 추가</Btn>}
              flush
            >
              {isLoading ? loadingRow : (
                <>
                  <DataTable
                    className={tableFlat}
                    columns={roleCols}
                    rows={tierRows}
                    rowKey={(r) => r.k}
                    selectedKey={roleSelKey}
                    onRowClick={openRoleRow}
                  />
                  {otherRoleRows.length > 0 && (
                    <div className="border-t border-[#ededed]">
                      <button
                        type="button"
                        aria-expanded={rolesMoreOpen}
                        onClick={() => setRolesMoreOpen((v) => !v)}
                        className="w-full flex items-center gap-2 px-4 md:px-5 py-3 text-left hover:bg-[#fafafa] outline-none focus-visible:bg-[#f7f7f7]"
                      >
                        <span className="text-[13px] font-black">그 밖의 역할</span>
                        <span className="text-[12px] font-bold text-[#8a8a8a] tabular-nums">{otherRoleRows.length}</span>
                        <svg aria-hidden viewBox="0 0 24 24" className={`ml-auto w-3.5 h-3.5 text-[#8a8a8a] transition-transform ${rolesMoreOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.6}><path d="m6 9 6 6 6-6" /></svg>
                      </button>
                      {rolesMoreOpen && (
                        <DataTable
                          className={`${tableFlat} !border-t !border-[#ededed]`}
                          columns={roleCols}
                          rows={otherRoleRows}
                          rowKey={(r) => r.k}
                          selectedKey={roleSelKey}
                          onRowClick={openRoleRow}
                        />
                      )}
                    </div>
                  )}
                </>
              )}
            </Panel>
          </div>

          <div className="min-w-0 space-y-5">
            {/* 📌 2026-11-14 개편 4단계 — 셀렉트 + 칩 여섯 줄 대신 접힌 한 줄(고른 이름) → 누르면 그 자리에서 체크 목록. 디스코드에서 지워진 역할도 ID 로 남겨 보인다 */}
            <Panel
              id="sec-protected"
              className="scroll-mt-24"
              title={<HintLabel hint="시즌 전환 때 디스코드에서 떼지 않습니다" changed={chg("protectedRoleIds")} className="!text-[15px] !font-black !text-[#131313]">시즌 전환 보호 역할</HintLabel>}
              plainHead
              flush
            >
              {!settings ? loadingRow : (
                <>
                  <button
                    type="button"
                    aria-expanded={isProtectedRoleOpen}
                    onClick={() => setIsProtectedRoleOpen((v) => !v)}
                    className="w-full flex items-center gap-3 px-4 md:px-5 py-3 border-t border-[#ededed] text-left hover:bg-[#fafafa] outline-none focus-visible:bg-[#f7f7f7]"
                  >
                    <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-[#5a5a5a]">
                      {protectedRoleIds.length ? protectedRoleIds.map((id) => guildRoles.find((g) => g.id === id)?.name || `삭제된 역할 (${id})`).join(", ") : "고른 역할 없음"}
                    </span>
                    <span className="shrink-0 text-[12px] font-extrabold text-[#131313] tabular-nums">{protectedRoleIds.length}개 고름</span>
                    <svg aria-hidden viewBox="0 0 24 24" className={`shrink-0 w-3.5 h-3.5 text-[#8a8a8a] transition-transform ${isProtectedRoleOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.6}><path d="m6 9 6 6 6-6" /></svg>
                  </button>
                  {isProtectedRoleOpen && (
                    <ul className="max-h-80 overflow-y-auto border-t border-[#ededed] py-1">
                      {[...guildRoles.map((r) => ({ id: r.id as string, name: r.name as string, color: r.color as string, gone: false })),
                        ...protectedRoleIds.filter((id) => !guildRoles.some((g) => g.id === id)).map((id) => ({ id, name: `삭제된 역할 (${id})`, color: "#c4c4c4", gone: true }))].map((r) => {
                        const picked = protectedRoleIds.includes(r.id);
                        return (
                          <li key={r.id}>
                            <label className={`flex items-center gap-2.5 px-4 md:px-5 py-2 cursor-pointer hover:bg-[#fafafa] text-[13px] ${picked ? "font-bold text-[#131313]" : "text-[#5a5a5a]"}`}>
                              <input type="checkbox" className={PRESET_CHECK} checked={picked} onChange={() => toggleProtectedRole(r.id)} />
                              <span aria-hidden className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: r.color || "#99aab5" }} />
                              <span className={`truncate ${r.gone ? "text-[#a3a3a3]" : ""}`}>{r.name}</span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </>
              )}
            </Panel>

            {/* 📌 승급 화면 미리보기는 2026-11-14 머리 ⋯ 메뉴로 옮겼다 */}
          </div>
        </PanelGrid>
      )}

      {/* ═══════════ 퀘스트 ═══════════
          📌 2026-10-17 「콘텐츠」 탭 이름을 바꿨다 — 채널 정책 · 기간제 부스트는 정책 탭으로. 줄을 누르면 편집 칸이 뜬다 */}
      {tab === "quests" && (
        <Panel
          id="sec-quests"
          className="scroll-mt-24"
          title={<>퀘스트<Count n={quests.length} /></>}
          right={
            <>
              {/* 📌 추천 퀘스트 — 모바일은 "추천" 두 글자 */}
              <Btn variant="ghost" size="sm" onClick={() => setQuestPresetOpen(true)}>
                <span className="md:hidden">추천</span>
                <span className="hidden md:inline">추천 퀘스트</span>
              </Btn>
              <Btn variant="secondary" size="sm" onClick={() => { setQuestForm({ ...EMPTY_QUEST, period: questView === "all" ? "daily" : questView }); openFormAt("quest"); }}>＋ 추가</Btn>
            </>
          }
          plainHead
          flush
        >
          <div className="px-4 md:px-5">
            <UnderlineTabs
              tabs={QUEST_PICK_FIELDS.map((x) => ({ id: x.period, l: PERIOD_LABEL[x.period], n: questCount(x.period), slot: 2 }))}
              value={questView}
              onChange={(v) => setQuestView(v as typeof questView)}
            />
          </div>
          {/* 노출 방식 한 줄 — 누르면 그 자리에서 펼쳐 고친다(시트 없음). 열린 동안 아래 저장 줄은 숨는다 */}
          <button
            type="button"
            aria-expanded={picksOpen}
            onClick={() => (picksOpen ? cancelPicks() : openPicks())}
            className="w-full flex items-center gap-3 px-4 md:px-5 py-2.5 text-left border-b border-[#ededed] hover:bg-[#fafafa] outline-none focus-visible:bg-[#f7f7f7]"
          >
            <span className="min-w-0 flex-1 text-[12px] md:text-[13px] font-bold text-[#5a5a5a] break-keep">{pickLine}</span>
            <span className="shrink-0 text-[12px] font-extrabold text-[#131313]">노출 방식</span>
            <svg aria-hidden viewBox="0 0 24 24" className={`shrink-0 w-3.5 h-3.5 text-[#8a8a8a] transition-transform ${picksOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.6}><path d="m6 9 6 6 6-6" /></svg>
          </button>
          {picksOpen && settings && (
            <div className="border-b border-[#ededed]">
              <StatGrid cols={1} md={3}>
                <StatCell label="노출 개수" hint={`0이면 활성 퀘스트를 전부, 아니면 ${pf.every}마다 유저마다 새로 뽑습니다`} changed={chg(pf.key)}>
                  <BigNum size="md" label={`${PERIOD_LABEL[pf.period]} 노출 개수`} value={settings[pf.key] ?? 0} min={0} max={20} unit="개" onChange={(v) => setSettings({ ...settings, [pf.key]: v })} />
                </StatCell>
                <StatCell label="무료 바꾸기" hint="아직 달성하지 않은 퀘스트를 다른 퀘스트로, 노출 개수가 활성 수보다 적을 때만" changed={chg(pf.rr)}>
                  <BigNum size="md" label={`${PERIOD_LABEL[pf.period]} 무료 바꾸기`} value={settings[pf.rr] ?? REROLL_FREE_DEF} min={0} max={5} unit="회" onChange={(v) => setSettings({ ...settings, [pf.rr]: v })} />
                </StatCell>
                <StatCell label="유료 바꾸기" hint="무료를 다 쓴 뒤 1회마다, 0이면 끔" changed={chg(pf.price)}>
                  <BigNum size="md" label={`${PERIOD_LABEL[pf.period]} 유료 바꾸기 값`} value={settings[pf.price] ?? pf.priceDef} min={0} max={100} unit="빙옥" onChange={(v) => setSettings({ ...settings, [pf.price]: v })} />
                </StatCell>
              </StatGrid>
              <div className="flex justify-end gap-2 px-4 md:px-5 py-2.5 border-t border-[#ededed]">
                <Btn variant="ghost" size="sm" onClick={cancelPicks} disabled={pickSaving}>취소</Btn>
                <Btn size="sm" busy={pickSaving} onClick={savePicksBusy}>저장</Btn>
              </div>
            </div>
          )}
          {isLoading ? loadingRow
            : questRows.length === 0 ? <PanelEmpty>{`등록된 ${PERIOD_LABEL[questView] || ""} 퀘스트가 없습니다.`}</PanelEmpty>
            : (
              <ul>
                {questRows.map((q) => {
                  const sel = isFormOpen("quest") && editId === q._id;
                  const openQ = () => { setQuestForm(questToForm(q)); openFormAt("quest", q._id); };
                  return (
                    <li
                      key={q._id}
                      draggable
                      onDragStart={(e) => { setDragQ(q._id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", q._id); }}
                      onDragOver={(e) => { if (!dragQ) return; e.preventDefault(); if (overQ !== q._id) setOverQ(q._id); }}
                      onDrop={(e) => { e.preventDefault(); const from = dragQ; setDragQ(null); setOverQ(null); if (from) questDrop(from, q._id); }}
                      onDragEnd={() => { setDragQ(null); setOverQ(null); }}
                      className={`border-b border-[#f2f2f2] last:border-b-0 transition-opacity ${dragQ === q._id ? "opacity-40" : ""} ${overQ === q._id && dragQ && dragQ !== q._id ? "shadow-[inset_0_2px_0_#131313]" : ""}`}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={openQ}
                        onKeyDown={(e) => { if (e.key === "Enter") openQ(); }}
                        className={`group flex items-center gap-3 px-3 md:px-5 py-2.5 cursor-pointer outline-none transition-colors focus-visible:bg-[#f7f7f7] ${sel ? "bg-[#f2f2f2]" : "hover:bg-[#fafafa]"}`}
                      >
                        {/* 끌어서 순서 — PC 만(터치는 시트의 순서 칸) */}
                        <svg aria-hidden viewBox="0 0 20 20" className="hidden md:block shrink-0 w-3.5 h-3.5 text-[#d4d4d4] group-hover:text-[#8a8a8a] cursor-grab" fill="currentColor">
                          <circle cx="7" cy="5" r="1.4" /><circle cx="13" cy="5" r="1.4" /><circle cx="7" cy="10" r="1.4" /><circle cx="13" cy="10" r="1.4" /><circle cx="7" cy="15" r="1.4" /><circle cx="13" cy="15" r="1.4" />
                        </svg>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 min-w-0">
                            <b className={`truncate text-[14px] font-black ${q.enabled ? "" : "text-[#a3a3a3]"}`}>{q.name}</b>
                            {!q.enabled && <span className="shrink-0 text-[12px] font-bold text-[#a3a3a3]">꺼짐</span>}
                          </span>
                          {/* 📌 조건 한 줄은 lib/questKinds.js questCondLabel — 추천 퀘스트 창과 같은 글 */}
                          <span className="block truncate text-[12px] font-bold text-[#8a8a8a] tabular-nums">{questCondLabel(q, chNameOf)}</span>
                        </span>
                        <span className="shrink-0 flex flex-col items-end text-[13px] font-black tabular-nums leading-snug">
                          {q.rewardXp > 0 && <span className="text-[#e91e3f]">+{q.rewardXp.toLocaleString()} XP</span>}
                          {(q.rewardPoint || 0) > 0 && <span className="text-[#3f9e93]">+{Number(q.rewardPoint).toLocaleString()} 빙옥</span>}
                          {q.rewardXp <= 0 && (q.rewardPoint || 0) <= 0 && <span className="text-[12px] font-bold text-[#a3a3a3]">보상 없음</span>}
                        </span>
                        <RowMenu
                          label={`${q.name} 메뉴`}
                          items={[
                            { key: "dup", label: "복제", onSelect: () => questDup(q) },
                            { key: "on", label: q.enabled ? "끄기" : "켜기", onSelect: () => questToggle(q) },
                            { key: "del", label: "삭제", danger: true, divider: true, onSelect: () => questRemove(q) },
                          ]}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
        </Panel>
      )}

      {/* ═══════════ 지급 · 내역 ═══════════
          📌 2026-11-15 다시 짜기(시안 .claude/mockups/admin-level/ledger/시안-지급내역.png, 운영자 「이대로 만들어」) —
          왼쪽 내역(운영진 지급 | 봇 자동 · 유저 · 기간 · 구분 칩 · 날짜 묶음), 오른쪽 지급 칸(아래 DetailPane — 1280 이상은 늘 붙어 있다).
          줄에서 다시 지급 · 되돌리기를 누르면 지급 칸이 채워진다. 이름을 누르면 그 유저만 + 위에 유저 한 줄 */}
      {tab === "ledger" && (
        <div id="sec-logs" className="min-w-0 scroll-mt-24">
          {/* 📌 2026-11-15 상자 걷기(운영자 "박스 UI 남발", 시안 ledger/시안-상자덜기.png) — 위 줄: 보기 글자 탭 + 오른쪽 기간, 아래 줄: 검색 칸 + 거르기 글자 */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-[#ededed]">
            <Segmented className="gap-x-6 [&>*]:!h-11 [&>*]:!text-[15px]" options={[{ v: "staff", l: "운영진 지급" }, { v: "bot", l: "봇 자동" }]} value={ledgerView} onChange={switchView} />
            <span className="ml-auto inline-flex items-center gap-4">
              <PeriodPills value={ledgerPeriod} onChange={(v) => { setLedgerPeriod(v); setLogPage(0); setOpenBatches(new Set()); }} />
              {/* 1280 미만 PC — 지급 칸을 여는 단추(넓은 화면은 칸이 늘 떠 있고, 폰은 아래 떠 있는 단추) */}
              <span className="hidden md:inline-flex xl:hidden"><Btn size="sm" onClick={() => setGrantOpen(true)}>＋ 지급</Btn></span>
            </span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="w-full sm:w-[260px]">
              {ledgerUser ? (
                <div className="flex items-center min-h-10 px-1.5 rounded-full border border-[#a3a3a3] bg-white">
                  <span className="inline-flex items-center gap-1.5 h-7 max-w-full pl-3 pr-1 rounded-full bg-[#131313] text-white text-[13px] font-extrabold">
                    <span className="min-w-0 truncate">{ledgerUser.name}</span>
                    <button type="button" aria-label="유저 거르기 풀기" onClick={() => { setLedgerUser(null); setLogPage(0); }}
                      className="shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-full bg-white/20 hover:bg-white/30 text-[10px] outline-none focus-visible:ring-2 focus-visible:ring-white/60">✕</button>
                  </span>
                </div>
              ) : (
                <SearchInput value={logQuery} onChange={(v) => { setLogQuery(v); setLogPage(0); }} placeholder="유저 이름" className="sm:!w-full" />
              )}
            </div>
          <div role="group" aria-label="구분" className="flex flex-wrap gap-x-2">
            {(ledgerView === "bot" ? BOT_FILTER_LIST : STAFF_FILTERS).map((f) => (
              <ChoiceChip key={f.v} on={ledgerFilter === f.v} n={ledgerView === "staff" ? (f.v === "pending" ? waitCount : f.v === "failed" ? failCount : undefined) : undefined}
                onClick={() => { setLedgerFilter(f.v); setLogPage(0); setOpenBatches(new Set()); }}>
                {f.l}
              </ChoiceChip>
            ))}
          </div>
          </div>
          {ledgerUser && (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 py-3 border-b border-[#ededed] text-[13px] font-bold text-[#5a5a5a] tabular-nums">
              <span aria-hidden className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#f2f2f2] text-[13px] font-black text-[#5a5a5a]">{ledgerUser.name.slice(0, 1)}</span>
              <b className="text-[15px] font-black text-[#131313]">{ledgerUser.name}</b>
              {ledgerUserInfo ? (
                <>
                  <span>Lv.{getLevelByXp(ledgerUserInfo.xp)}</span>
                  <span>보유 {ledgerUserInfo.xp.toLocaleString()} XP</span>
                  <span>빙옥 {ledgerUserInfo.point.toLocaleString()}</span>
                </>
              ) : (
                <span aria-hidden className="w-40 h-3.5 rounded bg-[#f2f2f2] animate-pulse" />
              )}
              <Link href={`/admin/users?userId=${encodeURIComponent(ledgerUser.userId)}`} className="ml-auto text-[13px] font-extrabold text-[#131313] hover:underline underline-offset-2">유저 조회 ›</Link>
            </div>
          )}
          {/* 목록 — 날짜 묶음(운영진 보기는 머리 오른쪽에 그날 합계) */}
          {(ledgerView === "staff" ? !staffLoaded : logBusy && !logs.length) ? (
            <div aria-busy="true" className="mt-4">
              {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-[52px] mb-1.5 rounded-xl bg-[#f7f7f7] animate-pulse" />)}
            </div>
          ) : ledgerBatches.length === 0 ? (
            <PanelEmpty>{ledgerFilter === "pending" ? "대기 중인 지급이 없습니다." : ledgerFilter === "failed" ? "실패한 지급이 없습니다." : "표시할 지급 내역이 없습니다."}</PanelEmpty>
          ) : (
            <div className="mt-1">
              {byDay(ledgerBatches).map((g) => (
                <section key={g.day}>
                  <div className="flex items-baseline justify-between gap-3 px-2 pt-5 pb-1.5 border-b border-[#ededed]">
                    <b className="text-[13px] font-black">{dayHead(g.day)}</b>
                    {ledgerView === "staff" && <span className="text-[12px] font-extrabold text-[#8a8a8a] tabular-nums">{daySum(g.items)}</span>}
                  </div>
                  <ul>
                    {g.items.map((b) => (
                      <LedgerItem key={b.k} batch={b} open={openBatches.has(b.k)} onToggle={() => toggleBatch(b.k)} onUser={pickUser}
                        actions={batchActs(b)} subActions={subActs} statusOf={statusOf}
                        fresh={!!freshFrom && b.rows.some((r) => r.src !== "bot" && ts(r.at) >= freshFrom)} />
                    ))}
                  </ul>
                </section>
              ))}
              {hasMore && (
                <div ref={moreRef} className="py-4 flex items-center justify-center gap-3">
                  {ledgerView === "bot" && <span className="text-[12px] font-bold text-[#8a8a8a] tabular-nums">{logs.length.toLocaleString()} / {logTotal.toLocaleString()}</span>}
                  <Btn variant="ghost" size="sm" busy={moreBusy} onClick={() => loadMoreRef.current()}>더 보기</Btn>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 폰 — 지급은 오른쪽 아래 떠 있는 단추 하나(아래에서 올라오는 판) */}
      {tab === "ledger" && !grantOpen && (
        <button
          type="button"
          onClick={() => setGrantOpen(true)}
          className="md:hidden fixed right-4 bottom-[96px] z-30 h-12 px-5 rounded-full bg-[#131313] text-white text-[13px] font-black shadow-[0_18px_44px_-14px_rgba(0,0,0,0.26)] active:scale-95 transition-transform"
        >
          ＋ 지급
        </button>
      )}

      {/* 지급 칸 — 1280 이상은 내역 옆에 늘 붙어 있다(닫기 없음), 그보다 좁으면 「＋ 지급」으로 열고 닫는다.
          ⚠️ DetailPane 은 PC · 폰 판을 둘 다 그려 둔다 — 안에 id · form 을 두지 않는다(단추는 onClick)
          📌 2026-11-15 운영자 「이대로 만들어」(시안 .claude/mockups/admin-level/ledger/시안-지급칸-1-3.png) —
             ① 대상 칸 위 「불러오기」(LoadPicker — 역할 · 음성 채널 · 지난 지급) ② 맨 위 「자주 쓰는 지급」 칩 + 금액 「모두 같게 | 사람마다」
             ③ XP · 빙옥 「받은 사람에게 DM」(XpGrantDm 미리보기 — 봇 features/payoutDm.js 가 보낸다) */}
      <DetailPane
        open={tab === "ledger" && (paneWide || grantOpen)}
        onClose={() => setGrantOpen(false)}
        docked
        dockKey="ledger-grant"
        width={440}
        hideClose={paneWide}
        title="지급"
        footer={
          grantKind === "item"
            ? <Btn className="w-full" busy={isGranting} disabled={!itemReady} onClick={submitItemGrant}>{itemLabel}</Btn>
            : grantMode === "each"
              ? <Btn className="w-full" busy={isGranting} disabled={!eachReady} onClick={submitGrant}>{eachLabel}</Btn>
              : <Btn className="w-full" variant={grantDir === "take" ? "danger" : "primary"} busy={isGranting} disabled={!grantReady} onClick={submitGrant}>{grantLabel}</Btn>
        }
      >
        <div className="space-y-5">
          {/* ② 자주 쓰는 지급 — 칩 하나로 칸 전체가 채워진다. 「＋ 지금 칸 저장」은 지금 칸에 적힌 그대로(대상까지) */}
          <div>
            {/* 이름표 줄 오른쪽에 「지우기」 · 「＋ 지금 칸 저장」(저장한 게 없을 때 단추만 홀로 다음 줄로 내려가지 않게) */}
            <div className="flex items-center gap-4 mb-1 min-h-6">
              <span className="mr-auto text-[12px] font-bold text-[#5a5a5a]">자주 쓰는 지급</span>
              {presetNaming === null && presetId && presets.some((p) => p.id === presetId) && (
                <button type="button" disabled={presetBusy} onClick={removePreset} className="text-[12px] font-extrabold text-[#8a8a8a] hover:text-[#d01634] outline-none focus-visible:underline disabled:opacity-40">지우기</button>
              )}
              {presetNaming === null && (
                <button type="button" onClick={() => setPresetNaming("")}
                  className="text-[12px] font-extrabold text-[#8a8a8a] outline-none transition-colors hover:text-[#131313] focus-visible:underline">
                  ＋ 지금 칸 저장
                </button>
              )}
            </div>
            {presetNaming === null ? (
              presets.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {presets.map((p) => (
                    <button key={p.id} type="button" aria-pressed={presetId === p.id} onClick={() => applyPreset(p)}
                      className={`h-7 text-[13px] font-extrabold outline-none transition-colors focus-visible:underline ${presetId === p.id ? "text-[#131313] shadow-[inset_0_-2px_0_#131313]" : "text-[#5a5a5a] hover:text-[#131313]"}`}>
                      {p.name}
                    </button>
                  ))}
                </div>
              )
            ) : (
              <div className="flex items-center gap-2">
                <input type="text" autoFocus value={presetNaming} maxLength={20} placeholder="이름(예: 랭커 보상)" aria-label="자주 쓰는 지급 이름"
                  onChange={(e) => setPresetNaming(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return;
                    if (e.key === "Enter") { e.preventDefault(); savePreset(); }
                    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setPresetNaming(null); }
                  }}
                  className={`${inputClass} flex-1 min-w-0`} />
                <Btn size="sm" busy={presetBusy} onClick={savePreset}>저장</Btn>
                <Btn size="sm" variant="ghost" onClick={() => setPresetNaming(null)}>취소</Btn>
              </div>
            )}
          </div>
          <div className="border-b border-[#ededed]"><Segmented className="gap-x-6 [&>*]:!h-9 [&>*]:!text-[14px]" options={GRANT_KINDS} value={grantKind} onChange={(v) => setGrantKind(v as GrantKind)} /></div>
          {grantKind !== "item" ? (
            <>
              {grantMode === "same" && (
                // 불러오기 판이 이 묶음 폭 그대로 단추 줄 아래에 뜬다(relative)
                <div className="relative">
                  <div className="flex items-center justify-between gap-3 mb-1.5">
                    <span className="text-[12px] font-bold text-[#5a5a5a]">대상</span>
                    <span className="inline-flex items-center gap-3">
                      <LoadPicker disabled={grantAll} onPick={(ids, label) => addTargets("grant", ids, label)} />
                      <span className="inline-flex items-center gap-2 text-[12px] font-bold text-[#5a5a5a]">전체 유저<Switch on={grantAll} onChange={setGrantAll} label="전체 유저" /></span>
                    </span>
                  </div>
                  <TargetTags value={grantForm.target} onChange={(v) => setGrantForm((f) => ({ ...f, target: v }))} shown={grantCheck.shown} pending={grantCheck.pending} disabled={grantAll} />
                </div>
              )}
              <div>
                <div className="flex items-center justify-between gap-3 mb-1.5">
                  {grantMode === "same" ? (
                    <Segmented className="gap-x-3 [&>*]:!h-7 [&>*]:!text-[14px]" options={[{ v: "give", l: "지급" }, { v: "take", l: "회수" }]} value={grantDir} onChange={(v) => setGrantDir(v as "give" | "take")} />
                  ) : (
                    <span className="text-[12px] font-bold text-[#5a5a5a]">금액</span>
                  )}
                  <Segmented
                    className="gap-x-3 [&>*]:!h-7 [&>*]:!text-[12px]"
                    options={[{ v: "same", l: "모두 같게" }, { v: "each", l: "사람마다" }]}
                    value={grantMode}
                    onChange={(v) => { setGrantMode(v as "same" | "each"); if (v === "each") { setGrantDir("give"); setGrantAll(false); } }}
                  />
                </div>
                {grantMode === "same" ? (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="relative flex-1 min-w-0">
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={`${grantUnit} 금액`}
                          value={grantAbs ? grantAbs.toLocaleString() : ""}
                          onChange={(e) => setGrantForm((f) => ({ ...f, amount: e.target.value.replace(/[^\d]/g, "").slice(0, 12) }))}
                          placeholder="0"
                          className={`${inputClass} pr-12 !text-[16px] font-black tabular-nums`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[12px] font-extrabold text-[#8a8a8a] pointer-events-none">{grantUnit}</span>
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-4">
                      {(grantKind === "point" ? QUICK_POINT : QUICK_XP).map(([v, l]) => (
                        <button key={v} type="button" onClick={() => setGrantForm((f) => ({ ...f, amount: String(grantAbs + v) }))}
                          className="h-7 text-[12px] font-extrabold text-[#5a5a5a] hover:text-[#131313] tabular-nums outline-none focus-visible:underline">
                          {l}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  // ② 사람마다 — 줄마다 대상(여러 명이면 그 줄 금액을 각자) · 금액
                  <div className="space-y-2">
                    {slots.map((s, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <span className="w-9 shrink-0 pt-2.5 text-[13px] font-black text-[#5a5a5a] tabular-nums">{i + 1}위</span>
                        <div className="min-w-0 flex-1">
                          <TargetTags value={s.target} onChange={(v) => setSlots((p) => p.map((x, j) => (j === i ? { ...x, target: v } : x)))} shown={eachCheck.shown} pending={eachCheck.pending} />
                        </div>
                        <span className="relative w-[108px] shrink-0">
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`${i + 1}위 ${grantUnit}`}
                            value={slotAbs(s) ? slotAbs(s).toLocaleString() : ""}
                            onChange={(e) => setSlots((p) => p.map((x, j) => (j === i ? { ...x, amount: e.target.value.replace(/[^\d]/g, "").slice(0, 12) } : x)))}
                            placeholder="0"
                            className={`${inputClass} pr-10 !text-[15px] font-black tabular-nums`}
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-extrabold text-[#8a8a8a] pointer-events-none">{grantUnit}</span>
                        </span>
                        {slots.length > 1 && (
                          <button type="button" aria-label={`${i + 1}위 줄 빼기`} onClick={() => setSlots((p) => p.filter((_, j) => j !== i))}
                            className="shrink-0 mt-2 w-6 h-6 rounded-full text-[13px] text-[#a3a3a3] hover:text-[#131313] hover:bg-[#f2f2f2] outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/30">×</button>
                        )}
                      </div>
                    ))}
                    {slots.length < 20 && (
                      <button type="button" onClick={() => setSlots((p) => [...p, { target: "", amount: "" }])}
                        className="ml-11 text-[12px] font-extrabold text-[#5a5a5a] hover:text-[#131313] outline-none focus-visible:underline">＋ 줄 더하기</button>
                    )}
                  </div>
                )}
                {grantKind === "point" && <p className="mt-1.5 text-[11px] font-bold text-[#8a8a8a] tabular-nums">1 빙옥 = {POINT_RATE.toLocaleString()} XP</p>}
              </div>
              <div>
                <span className="block mb-1.5 text-[12px] font-bold text-[#5a5a5a]">사유</span>
                <input type="text" value={grantForm.reason} maxLength={100} onChange={(e) => setGrantForm((f) => ({ ...f, reason: e.target.value }))}
                  placeholder={grantMode === "same" && grantDir === "take" ? "관리자 회수" : "관리자 지급"} className={inputClass} />
                {recentReasons.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-x-4">
                    {recentReasons.map((r) => (
                      <button key={r} type="button" onClick={() => setGrantForm((f) => ({ ...f, reason: r }))}
                        className={`h-7 text-[12px] font-extrabold underline underline-offset-[3px] outline-none ${grantForm.reason === r ? "text-[#131313] decoration-[#131313]" : "text-[#5a5a5a] decoration-[#d4d4d4] hover:text-[#131313]"}`}>
                        {r}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {/* ③ 받은 사람에게 DM — 지급만(회수는 DM 없음) */}
              {(grantMode === "each" || grantDir === "give") && (
                <div className="pt-4 border-t border-[#ededed] space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[13px] font-black">받은 사람에게 DM</span>
                    <Switch on={grantDm} onChange={setGrantDm} label="받은 사람에게 DM 보내기" />
                  </div>
                  {grantDm && (
                    <XpGrantDm amount={grantMode === "each" ? eachRows[0]?.amount || slotAbs(slots[0] || { target: "", amount: "" }) : grantAbs} point={grantKind === "point"} reason={grantForm.reason} />
                  )}
                </div>
              )}
              {grantMode === "same" && previewList.length > 0 && (
                <div className="pt-4 border-t border-[#ededed] space-y-2">
                  {previewList.slice(0, 6).map((f) => previewLine(f, grantSigned))}
                  {previewList.length > 6 && <p className="text-[12px] font-bold text-[#8a8a8a]">외 {(previewList.length - 6).toLocaleString()}명</p>}
                </div>
              )}
              {grantMode === "each" && eachPreview.length > 0 && (
                <div className="pt-4 border-t border-[#ededed] space-y-2">
                  {eachPreview.slice(0, 8).map((x, i) => previewLine(x.f, x.amount, `${x.f.userId}:${i}`))}
                  {eachPreview.length > 8 && <p className="text-[12px] font-bold text-[#8a8a8a]">외 {(eachPreview.length - 8).toLocaleString()}명</p>}
                </div>
              )}
            </>
          ) : (
            <>
              <div>
                <div className="flex items-center justify-between gap-3 mb-1.5">
                  <span className="text-[12px] font-bold text-[#5a5a5a]">아이템</span>
                  <Link href="/admin/shop?tab=items" className="text-[12px] font-bold text-[#e91e3f] hover:text-[#d01634] hover:underline">아이템 등록</Link>
                </div>
                <ItemPicker
                  items={grantItems}
                  value={itemGrant.itemId}
                  label="지급할 아이템"
                  // 아이템을 바꾸면 고친 DM 글(앞 아이템 이름이 든 글)은 버리고 새 아이템의 기본 글로
                  onChange={(v) => setItemGrant((g) => ({ ...g, itemId: v, ...(v !== g.itemId ? { dmTitle: null, dmBody: null } : {}) }))}
                />
              </div>
              <div className="flex flex-wrap items-start gap-x-5 gap-y-3">
                <div>
                  <span className="block mb-1.5 text-[12px] font-bold text-[#5a5a5a]">기간</span>
                  <Segmented options={ITEM_GRANT_DAYS} value={itemGrant.daysMode} onChange={(v) => setItemGrant({ ...itemGrant, daysMode: v })} />
                  {itemGrant.daysMode === "custom" && (
                    <Inline className="mt-2">
                      <input type="number" min={1} max={3650} value={itemGrant.days} onChange={(e) => setItemGrant({ ...itemGrant, days: e.target.value })} placeholder="일수" className={numClass} />
                      일
                    </Inline>
                  )}
                </div>
                {/* 📌 수량 — ×N 으로 쌓이는 아이템만 고칠 수 있다. 칸은 늘 두어(흐리게) 아이템을 바꿔도 아래 칸이 밀리지 않게 */}
                <div>
                  <span className="block mb-1.5 text-[12px] font-bold text-[#5a5a5a]">수량</span>
                  <Inline>
                    <input type="number" min={1} max={99} value={grantStackable ? itemGrant.qty : "1"} disabled={!grantStackable}
                      onChange={(e) => setItemGrant({ ...itemGrant, qty: e.target.value === "" ? "" : String(Math.min(99, Math.max(1, Math.trunc(Number(e.target.value) || 0)))) })}
                      onBlur={() => setItemGrant((g) => ({ ...g, qty: String(grantQty) }))} className={`${numClass} !w-20`} />
                    개
                  </Inline>
                </div>
              </div>
              <div className="relative">
                <div className="flex items-center justify-between gap-3 mb-1.5">
                  <span className="text-[12px] font-bold text-[#5a5a5a]">대상</span>
                  <span className="inline-flex items-center gap-3">
                    <LoadPicker disabled={itemAll} onPick={(ids, label) => addTargets("item", ids, label)} />
                    <span className="inline-flex items-center gap-2 text-[12px] font-bold text-[#5a5a5a]">전체 유저<Switch on={itemAll} onChange={setItemAll} label="전체 유저" /></span>
                  </span>
                </div>
                <TargetTags value={itemGrant.target} onChange={(v) => setItemGrant((g) => ({ ...g, target: v }))} shown={itemCheck.shown} pending={itemCheck.pending} disabled={itemAll} />
              </div>
              <div>
                <span className="block mb-1.5 text-[12px] font-bold text-[#5a5a5a]">사유</span>
                <input type="text" value={itemGrant.reason} maxLength={120} onChange={(e) => setItemGrant({ ...itemGrant, reason: e.target.value })} placeholder="관리자 지급" className={inputClass} />
              </div>
              <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#ededed]">
                <span className="text-[13px] font-black">받은 사람에게 DM</span>
                <Switch on={itemGrant.dm} onChange={(v) => setItemGrant((g) => ({ ...g, dm: v }))} label="받은 사람에게 DM 보내기" />
              </div>
              {/* 📌 DM 제목 · 본문 · 미리보기 — 아이템을 고르기 전에도 연다(2026-10-29 "내용이 없는데"). 역할 아이템은 봇 지급 DM 이 따로 가서(서버도 DM 을 세우지 않는다) 열지 않는다 */}
              {itemGrant.dm && !grantItem?.roleId && (
                <GrantDmBox
                  itemName={grantItem?.name || ""}
                  ticket={!!grantItem?.goedamTicket}
                  qty={grantQty}
                  reason={itemGrant.reason}
                  title={itemGrant.dmTitle}
                  body={itemGrant.dmBody}
                  onChange={(p) => setItemGrant((g) => ({ ...g, ...(p.title !== undefined ? { dmTitle: p.title } : {}), ...(p.body !== undefined ? { dmBody: p.body } : {}) }))}
                />
              )}
            </>
          )}
        </div>
      </DetailPane>

      {/* ② 사람마다 지급 — 줄 · 이름 · 금액을 보고 한 번 확인(줄마다 따로 보낸다) */}
      <ConfirmDialog
        open={eachConfirm}
        title={`${eachPeople.toLocaleString()}명에게 지급`}
        confirmLabel="지급"
        busy={isGranting}
        onCancel={() => setEachConfirm(false)}
        onConfirm={runEach}
        body={
          <ul className="space-y-1.5 text-[13px] tabular-nums">
            {eachRows.map((r) => (
              <li key={r.i} className="flex items-baseline gap-2">
                <b className="w-9 shrink-0 font-black">{r.i + 1}위</b>
                <span className="min-w-0 flex-1 break-keep">{r.keys.map((k) => eachFound(k)?.name || k).join(", ")}</span>
                <strong className={`shrink-0 font-black ${grantKind === "point" ? "text-[#2d7f75]" : "text-[#e91e3f]"}`}>+{r.amount.toLocaleString()} {grantUnit}</strong>
              </li>
            ))}
            {grantDm && <li className="pt-1 text-[12px] font-bold text-[#8a8a8a]">받은 사람마다 DM 이 갑니다.</li>}
          </ul>
        }
      />

      {/* ═══════════ 편집 칸 ═══════════ */}
      <EditPane
        open={isFormOpen("role")}
        title={editId ? "보상 역할 수정" : "보상 역할 추가"}
        badge={roleForm.exclusive ? <StatusChip>배타</StatusChip> : undefined}
        saveLabel="저장"
        onSubmit={saveRole}
        onCancel={() => { setRoleForm(EMPTY_ROLE); closeForm(); }}
        onDelete={editId ? () => setDeleteConfirm({ kind: "role", id: editId }) : undefined}
      >
        <Field label={<>디스코드 역할 <Req /></>} hint="디스코드가 관리하는 역할(서버 부스트 등)은 봇이 지급할 수 없어 목록에 없습니다">
          <Dropdown
            theme="light"
            buttonClassName={DD}
            value={roleForm.roleId}
            onChange={(v) => setRoleForm({ ...roleForm, roleId: v })}
            placeholder="역할을 선택하세요"
            options={roleOptions(rewardRoleOptions)}
          />
        </Field>
        <Field label="지급 레벨 (선택)" hint="비우면 Boost 효과만 적용">
          <input type="number" min={1} max={1000} placeholder="예: 100" value={roleForm.rewardLevel} onChange={(e) => setRoleForm({ ...roleForm, rewardLevel: e.target.value })} className={inputClass} />
        </Field>
        <Field label="채팅/음성 Boost XP" hint="보유자의 XP 지급마다 추가">
          <input type="number" min={0} placeholder="예: 300" value={roleForm.buffXp} onChange={(e) => setRoleForm({ ...roleForm, buffXp: e.target.value })} className={inputClass} />
        </Field>
        <Field label="출석 Boost XP" hint="출석체크 시 추가 지급">
          <input type="number" min={0} placeholder="예: 7000" value={roleForm.attendBuffXp} onChange={(e) => setRoleForm({ ...roleForm, attendBuffXp: e.target.value })} className={inputClass} />
        </Field>
        {roleForm.exclusive && (
          <p className={fieldNote}>배타 역할 — 더 높은 배타 역할을 받으면 회수됩니다.</p>
        )}
      </EditPane>

      {/* 등급 칸 — 그 등급에 붙일 디스코드 역할 · Boost. 지급 레벨은 등급 시작 레벨 · 배타로 늘 저장한다(saveTier). 연결을 풀려면 「연결 안 함」 */}
      <EditPane
        open={isFormOpen("tier") && !!openTierRow}
        title={openTierRow ? `${openTierRow.name} 등급` : ""}
        sub={openTierRow ? <span className="tabular-nums">Lv.{openTierRow.min}+</span> : undefined}
        saveLabel="저장"
        onSubmit={saveTier}
        onCancel={() => { setTierForm(EMPTY_TIER_FORM); closeForm(); }}
      >
        <Field label="디스코드 역할" hint="승급하면 아래 등급 역할은 회수됩니다">
          <Dropdown
            theme="light"
            buttonClassName={DD}
            value={tierForm.roleId}
            onChange={pickTierRole}
            options={[{ value: "", label: "연결 안 함" }, ...roleOptions(tierRoleOptions)]}
          />
        </Field>
        <Field label="채팅/음성 Boost XP" hint="보유자의 XP 지급마다 추가">
          <input type="number" min={0} placeholder="0" value={tierForm.buffXp} disabled={!tierForm.roleId} onChange={(e) => setTierForm({ ...tierForm, buffXp: e.target.value })} className={inputClass} />
        </Field>
        <Field label="출석 Boost XP" hint="출석체크 시 추가 지급">
          <input type="number" min={0} placeholder="0" value={tierForm.attendBuffXp} disabled={!tierForm.roleId} onChange={(e) => setTierForm({ ...tierForm, attendBuffXp: e.target.value })} className={inputClass} />
        </Field>
      </EditPane>

      <EditPane
        open={isFormOpen("channel")}
        title={editId ? "채널 정책 수정" : "채널 정책 추가"}
        saveLabel="저장"
        onSubmit={saveChannel}
        onCancel={() => { setChForm(EMPTY_CHANNEL); closeForm(); }}
        onDelete={editId ? () => setDeleteConfirm({ kind: "channel", id: editId }) : undefined}
      >
        <Field label={<>디스코드 채널 · 카테고리 <Req /></>} hint="카테고리를 선택하면 하위 채널 전체에 적용됩니다">
          <Dropdown
            theme="light"
            buttonClassName={DD}
            value={chForm.channelId}
            onChange={(v) => setChForm({ ...chForm, channelId: v })}
            placeholder="채널 또는 카테고리를 선택하세요"
            options={channelOptions}
          />
        </Field>
        <Field label="Boost XP" hint="이 채널에서의 XP 지급마다 추가">
          <input type="number" min={0} placeholder="예: 500" value={chForm.boostXp} onChange={(e) => setChForm({ ...chForm, boostXp: e.target.value })} disabled={chForm.excluded} className={inputClass} />
        </Field>
        <Field label="XP 지급 제외" hint="봇 명령어 채널 등에 사용">
          <Toggle
            on={!!chForm.excluded}
            onClick={() => setChForm({ ...chForm, excluded: !chForm.excluded })}
            onLabel="지급 안 함"
            offLabel="지급함 (기본)"
          />
        </Field>
      </EditPane>

      <EditPane
        open={isFormOpen("quest")}
        width={480}
        title={editId ? "퀘스트 수정" : "퀘스트 추가"}
        saveLabel={questForm.id ? "수정 저장" : "퀘스트 등록"}
        onSubmit={saveQuest}
        onCancel={() => { setQuestForm(EMPTY_QUEST); closeForm(); }}
        onDelete={editId ? () => setDeleteConfirm({ kind: "quest", id: editId }) : undefined}
      >
        <Field label="퀘스트 이름">
          <input value={questForm.name} onChange={(e) => setQuestForm({ ...questForm, name: e.target.value })}
            placeholder="예: 오늘의 수다" maxLength={40} className={inputClass} />
        </Field>
        <Field label="설명 (선택)" hint="유저 화면에서 퀘스트 이름 아래 회색으로 표시됩니다.">
          <input value={questForm.desc} onChange={(e) => setQuestForm({ ...questForm, desc: e.target.value })}
            placeholder="예: 채팅으로 XP를 5번 받으세요" maxLength={120} className={inputClass} />
        </Field>
        <Field label="초기화 주기" hint="진행도와 보상 수령이 이 주기마다 초기화됩니다 (KST) — 일일 매일 자정 · 주간 매주 월요일 · 월간 매월 1일">
          <Segmented
            options={[{ v: "daily", l: "일일" }, { v: "weekly", l: "주간" }, { v: "monthly", l: "월간" }]}
            value={questForm.period}
            onChange={(v) => setQuestForm({ ...questForm, period: v, ...(v === "daily" && questForm.metric === "run" ? { metric: questReasonOf(questForm.reason)?.metrics[0] || "count" } : {}) })}
          />
        </Field>
        {/* 📌 대상 · 방식 · 시간대 — 칸은 늘 같은 자리에 두고, 대상에 맞지 않는 방식 · 시간대는 흐리게만 한다(편집 칸 높이가 흔들리지 않게).
            고를 수 있는 조합은 lib/questKinds.js QUEST_REASONS — 저장 때 서버(normalizeQuestCond)가 한 번 더 맞춘다 */}
        <Field label="측정 대상" hint="XP 지급 기록은 봇이 XP를 준 기록, 활동은 봇이 세는 메시지 · 답장 · 반응 등, 기록은 출석 · 구매 · 강화 · 패스 · 퀘스트 수령 기록입니다.">
          <Dropdown
            theme="light"
            buttonClassName={DD}
            value={questForm.reason}
            onChange={(v) => {
              const r = questReasonOf(v);
              if (!r) return;
              const metric = r.metrics.includes(questForm.metric) ? questForm.metric : r.metrics[0];
              const timed = r.src === "log" || r.src === "act";
              setQuestForm({
                ...questForm,
                reason: v,
                metric,
                ...(timed ? {} : { hourFrom: "", hourTo: "", days: [] }),
                ...(r.ch ? {} : { channelIds: [] }),
                ...(r.voice ? {} : { minPeople: "", live: false, micOn: false }),
                ...(timed && metric === "day" ? {} : { dayMin: "" }),
              });
            }}
            options={QUEST_REASON_OPTIONS}
          />
        </Field>
        <Field
          label="측정 방식"
          hint={
            <span className={HINT_2LINE}>
              {questMetricHint(questForm.reason, questForm.metric)}
            </span>
          }
        >
          <Segmented
            options={QUEST_METRICS}
            value={questForm.metric}
            disabledValues={QUEST_METRICS.map((m) => m.v).filter((v) => !(questReasonOf(questForm.reason)?.metrics || []).includes(v) || (v === "run" && questForm.period === "daily"))}
            onChange={(v) => {
              if (!(questReasonOf(questForm.reason)?.metrics || []).includes(v)) return notify("이 측정 대상에서는 고를 수 없는 방식입니다.", true);
              if (v === "run" && questForm.period === "daily") return notify("일일 퀘스트에서는 연속 일수를 고를 수 없습니다.", true);
              setQuestForm({ ...questForm, metric: v, ...(v === "day" ? {} : { dayMin: "" }) });
            }}
          />
        </Field>
        <Field label="시간대 (선택)" hint="KST 기준 · 시작 ≤ 시각 < 끝 · 22 ~ 2 처럼 자정을 넘길 수 있습니다 · 비우면 하루 종일 (XP 지급 기록 · 활동만)">
          <div className="grid grid-cols-2 gap-3">
            <label className="block min-w-0">
              <span className="block mb-1 text-[12px] text-[#5a5a5a]">시작 (시)</span>
              <input type="number" min={0} max={23} value={questForm.hourFrom} placeholder="—"
                disabled={!questTimed(questForm.reason)}
                onChange={(e) => setQuestForm({ ...questForm, hourFrom: e.target.value })} className={`${inputClass} disabled:opacity-40`} />
            </label>
            <label className="block min-w-0">
              <span className="block mb-1 text-[12px] text-[#5a5a5a]">끝 (시)</span>
              <input type="number" min={0} max={24} value={questForm.hourTo} placeholder="—"
                disabled={!questTimed(questForm.reason)}
                onChange={(e) => setQuestForm({ ...questForm, hourTo: e.target.value })} className={`${inputClass} disabled:opacity-40`} />
            </label>
          </div>
        </Field>
        {/* 📌 2026-10-03 조건 칸 — 시간대와 같은 규칙: 칸은 늘 같은 자리, 대상에 맞지 않으면 흐리게만(편집 칸 높이가 흔들리지 않게) */}
        {(() => {
          const r = questReasonOf(questForm.reason);
          const timed = questTimed(questForm.reason);
          const days: number[] = Array.isArray(questForm.days) ? questForm.days : [];
          const dayKey = [...days].sort((a, b) => a - b).join(",");
          const dayPreset = days.length === 0 || days.length === 7 ? "all" : dayKey === "1,2,3,4,5" ? "wd" : dayKey === "0,6" ? "we" : "";
          const chIds: string[] = Array.isArray(questForm.channelIds) ? questForm.channelIds : [];
          const chPick = channelOptions.filter((o) => !chIds.includes(o.value));
          const off = "opacity-40 pointer-events-none";
          return (
            <>
              <Field label="요일 (선택)" hint="KST 기준 · 비우면 매일 (XP 지급 기록 · 활동만)">
                <div className={`flex flex-wrap items-center gap-2 ${timed ? "" : off}`}>
                  <Segmented
                    options={[{ v: "all", l: "매일" }, { v: "wd", l: "평일" }, { v: "we", l: "주말" }]}
                    value={dayPreset}
                    onChange={(v) => setQuestForm({ ...questForm, days: v === "wd" ? QUEST_WEEKDAYS : v === "we" ? QUEST_WEEKEND : [] })}
                  />
                  <div className="inline-flex gap-1" role="group" aria-label="요일">
                    {QUEST_DAY_LABELS.map((l, day) => {
                      const on = days.includes(day);
                      return (
                        <button key={day} type="button" aria-pressed={on}
                          onClick={() => setQuestForm({ ...questForm, days: on ? days.filter((x) => x !== day) : [...days, day].sort((a, b) => a - b) })}
                          className={`shrink-0 w-7 h-8 text-[13px] font-extrabold transition-colors outline-none focus-visible:underline ${on ? "text-[#131313] shadow-[inset_0_-2px_0_#131313]" : "text-[#5a5a5a] hover:text-[#131313]"}`}>
                          {l}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Field>
              <Field label="채널 (선택)" hint="고른 채널 · 카테고리 안에서만 셉니다 · 비우면 모든 채널 · 최대 20개 (채팅 · 음성 · 활동만)">
                <div className={r?.ch ? "" : off}>
                  {chIds.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {chIds.map((id) => (
                        <span key={id} className="inline-flex items-center gap-1 h-7 pl-2.5 pr-1 rounded-full bg-[#f2f2f2] text-[12px] font-bold text-[#131313] max-w-full">
                          <span className="min-w-0 truncate">{chNameOf(id) || `삭제된 채널 (${id})`}</span>
                          <button type="button" aria-label="채널 빼기" onClick={() => setQuestForm({ ...questForm, channelIds: chIds.filter((x) => x !== id) })}
                            className="shrink-0 w-5 h-5 rounded-full text-[#8a8a8a] hover:text-[#131313] flex items-center justify-center">
                            <svg viewBox="0 0 24 24" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2.6}><path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" /></svg>
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <Dropdown
                    theme="light"
                    buttonClassName={DD}
                    value=""
                    onChange={(v) => {
                      if (!v || chIds.includes(v)) return;
                      if (chIds.length >= 20) return notify("채널은 최대 20개까지 고를 수 있습니다.", true);
                      setQuestForm({ ...questForm, channelIds: [...chIds, v] });
                    }}
                    placeholder={chIds.length ? "채널 추가" : "모든 채널"}
                    options={chPick}
                  />
                </div>
              </Field>
              <Field label="음성 조건 (선택)" hint="그 채널 인원(본인 포함) · 화면 공유나 캠 · 마이크와 헤드셋을 켠 때만 셉니다 (음성만)">
                <div className={`flex flex-wrap items-center gap-3 ${r?.voice ? "" : off}`}>
                  <label className="inline-flex items-center gap-2 text-[13px] text-[#5a5a5a]">
                    <input type="number" min={2} max={50} value={questForm.minPeople} placeholder="—"
                      onChange={(e) => setQuestForm({ ...questForm, minPeople: e.target.value })} className={numClass} />
                    명 이상
                  </label>
                  <Toggle on={!!questForm.live} onClick={() => setQuestForm({ ...questForm, live: !questForm.live })} onLabel="화면 공유 · 캠 켠 때만" offLabel="화면 공유 · 캠 무관" />
                  <Toggle on={!!questForm.micOn} onClick={() => setQuestForm({ ...questForm, micOn: !questForm.micOn })} onLabel="마이크 켠 때만" offLabel="마이크 무관" />
                </div>
              </Field>
              <Field label="하루 기준 (선택)" hint={`일수 방식에서 하루에 이만큼 이상인 날만 셉니다 · ${questForm.reason === "voice" ? "음성은 분" : "횟수"} 기준 · 비우면 기록만 있으면`}>
                <input type="number" min={1} value={questForm.dayMin} placeholder="—"
                  disabled={!(timed && questForm.metric === "day")}
                  onChange={(e) => setQuestForm({ ...questForm, dayMin: e.target.value })} className={`${numClass} disabled:opacity-40`} />
              </Field>
            </>
          );
        })()}
        <Field label="목표치" hint={<span className={HINT_2LINE}>{questTargetHint(questForm.reason, questForm.metric)}</span>}>
          <input type="number" min={1} value={questForm.target} onChange={(e) => setQuestForm({ ...questForm, target: e.target.value })} className={inputClass} />
        </Field>
        {/* 보상 두 칸은 한 줄로 묶는다 — XP 와 빙옥이 서로 다른 줄로 갈라지지 않게 */}
        <Field label="보상" hint="둘 다 0이면 보상 없는 ‘목표’가 됩니다.">
          <div className="grid grid-cols-2 gap-3">
            <label className="block min-w-0">
              <span className="block mb-1 text-[12px] text-[#5a5a5a]">보상 XP</span>
              <input type="number" min={0} value={questForm.rewardXp} onChange={(e) => setQuestForm({ ...questForm, rewardXp: e.target.value })} className={inputClass} />
            </label>
            <label className="block min-w-0">
              <span className="block mb-1 text-[12px] text-[#5a5a5a]">보상 빙옥</span>
              <input type="number" min={0} value={questForm.rewardPoint} onChange={(e) => setQuestForm({ ...questForm, rewardPoint: e.target.value })} className={inputClass} />
            </label>
          </div>
        </Field>
        <Field label="표시 순서" hint="작을수록 위에 표시됩니다.">
          <input type="number" min={0} value={questForm.order} onChange={(e) => setQuestForm({ ...questForm, order: e.target.value })} className={numClass} />
        </Field>
        <Field label="유저 화면 표시">
          <Toggle
            on={!!questForm.enabled}
            onClick={() => setQuestForm({ ...questForm, enabled: !questForm.enabled })}
            onLabel="활성화됨 — 유저에게 표시"
            offLabel="비활성 — 숨김"
          />
        </Field>
      </EditPane>

      <ConfirmDialog
        open={!!deleteConfirm}
        danger
        title="삭제 확인"
        confirmLabel="삭제"
        onCancel={() => setDeleteConfirm(null)}
        onConfirm={async () => {
          // 편집 칸에서 지운 줄이면 칸도 닫는다 — 열어 두면 '저장'이 지운 것을 다시 만든다
          const id = deleteConfirm?.id;
          await executeDelete();
          if (id && id === editId) closeForm();
        }}
        body={
          deleteConfirm?.kind === "role" ? <>해당 역할 설정을 삭제하시겠습니까?<br/>이미 지급된 역할은 회수되지 않습니다.</>
          : deleteConfirm?.kind === "channel" ? <>해당 채널 설정을 삭제하시겠습니까?<br/>삭제 후 기본 XP 정책으로 돌아갑니다.</>
          : deleteConfirm?.kind === "boost" ? <>해당 부스트를 삭제하시겠습니까?<br/>진행 중이라면 즉시 중단됩니다.</>
          : <>해당 퀘스트를 삭제하시겠습니까?<br/>유저 화면에서 바로 사라집니다.</>
        }
      />

      {questPresetOpen && <QuestPresetDialog onClose={() => setQuestPresetOpen(false)} onDone={onQuestPresetDone} notify={notify} />}

      {/* 전체 유저 지급 — 되돌리기 어려우므로 한 번 더 확인 */}
      <ConfirmDialog
        open={confirmAll}
        title="전체 유저에게 지급"
        confirmLabel="전체 지급"
        busy={isGranting}
        onCancel={() => setConfirmAll(false)}
        onConfirm={() => runGrant("all")}
        body={
          <>
            <p className="mb-2 break-keep">
              XP 기록이 있는 <strong className="text-[#131313]">모든 유저</strong>에게{" "}
              <strong className={grantSigned >= 0 ? "text-[#e91e3f]" : "text-amber-700"}>
                {grantSigned >= 0 ? "+" : ""}{grantSigned.toLocaleString()} {grantUnit}
              </strong>
              를 반영합니다.
            </p>
            <p className="text-[12px] break-keep">되돌리려면 반대 부호로 다시 지급해야 합니다.</p>
          </>
        }
      />

      <ConfirmDialog
        open={!!revokeTarget}
        danger
        title="아이템 회수"
        confirmLabel="회수"
        busy={grantRowBusy}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={async () => {
          const g = revokeTarget;
          if (!g) return;
          if (await patchItemGrant({ ids: g.ids || [String(g._id)], revoke: true }, "회수했습니다.")) setRevokeTarget(null);
        }}
        body={revokeTarget ? <p className="break-keep">{revokeTarget.userName || revokeTarget.userId} · {revokeTarget.itemName}{(revokeTarget.qty || 1) > 1 ? ` ×${revokeTarget.qty}` : ""}</p> : null}
      />
      <ConfirmDialog
        open={confirmAllItem}
        title="전체 유저에게 아이템 지급"
        confirmLabel="전체 지급"
        busy={isGranting}
        onCancel={() => setConfirmAllItem(false)}
        onConfirm={() => runItemGrant("all")}
        body={
          <p className="break-keep">
            XP 기록이 있는 <strong className="text-[#131313]">모든 유저</strong>에게{" "}
            <strong className="text-[#e91e3f]">{grantItems.find((it) => it._id === itemGrant.itemId)?.name || "아이템"}</strong>
            을 {grantQty > 1 ? `${grantQty}개씩 ` : ""}지급합니다.{grantStackable ? "" : " 이미 보유한 유저는 건너뜁니다."}
            {itemGrant.dm && <> 받은 사람마다 <strong className="text-[#131313]">DM</strong>이 갑니다.</>}
          </p>
        }
      />

      {/* 📌 여러 명 지급 · 제거 — 미리 확인한 이름(앞 10명)과 금액 · 아이템을 보여 주고 한 번 확인한다 */}
      <ConfirmDialog
        open={!!multiConfirm}
        danger={multiConfirm?.kind === "remove"}
        title={multiConfirm ? `${multiConfirm.names.length.toLocaleString()}명${multiConfirm.kind === "remove" ? "에게서 제거" : "에게 지급"}` : ""}
        confirmLabel={multiConfirm?.kind === "remove" ? "제거" : "지급"}
        busy={isGranting}
        onCancel={() => setMultiConfirm(null)}
        onConfirm={() => {
          const m = multiConfirm;
          if (!m) return;
          if (m.kind === "item") runItemGrant(m.keys);
          else runGrant(m.keys, { amount: m.amount });
        }}
        body={multiConfirm ? (
          <>
            <p className="mb-2 break-keep">
              {multiConfirm.kind === "item" ? (
                <strong className="text-[#e91e3f]">
                  {grantItems.find((it) => it._id === itemGrant.itemId)?.name || "아이템"}{grantQty > 1 ? ` ×${grantQty}` : ""} · {itemGrantDays > 0 ? `${itemGrantDays}일` : "영구"}
                </strong>
              ) : (
                <strong className={multiConfirm.amount >= 0 ? "text-[#e91e3f]" : "text-amber-700"}>
                  {multiConfirm.amount >= 0 ? "+" : ""}{multiConfirm.amount.toLocaleString()} {grantUnit}
                </strong>
              )}
            </p>
            <p className="text-[12px] break-keep break-words">
              {multiConfirm.names.slice(0, 10).join(" · ")}
              {multiConfirm.names.length > 10 ? ` 외 ${(multiConfirm.names.length - 10).toLocaleString()}명` : ""}
            </p>
          </>
        ) : null}
      />

      {/* 📌 지급 취소 — 아직 지급되지 않은 XP 건(대기 · 실패)만 지운다. 지급된 기록은 남는다(app/api/payout DELETE) */}
      <ConfirmDialog
        open={!!payCancel}
        danger
        title="지급 취소"
        confirmLabel="지급 취소"
        cancelLabel="닫기"
        busy={payBusy}
        onCancel={() => setPayCancel(null)}
        onConfirm={cancelPayout}
        body={payCancel ? (
          <p className="break-keep tabular-nums">
            {payCancel.userName || payCancel.userId} · {(payCancel.amount || 0) >= 0 ? "+" : ""}{(payCancel.amount || 0).toLocaleString()} XP{payCancel.reason ? ` · ${payCancel.reason}` : ""}
          </p>
        ) : null}
      />

      {/* 아이템 지급 사유 고치기 */}
      <FormSheet
        open={!!noteEdit}
        onClose={() => setNoteEdit(null)}
        title="지급 사유"
        busy={grantRowBusy}
        width={560}
        onSubmit={saveGrantNote}
        footer={
          <>
            <Btn variant="ghost" onClick={() => setNoteEdit(null)}>취소</Btn>
            <Btn type="submit">저장</Btn>
          </>
        }
      >
        <input autoFocus type="text" maxLength={100} aria-label="사유" value={noteEdit?.text || ""}
          onChange={(e) => setNoteEdit((n) => (n ? { ...n, text: e.target.value } : n))}
          placeholder="사유" className={inputClass} />
      </FormSheet>

      {/* ── 머리 ⋯ 메뉴의 창 ── */}
      {/* 공개 · 퇴장 초기화 — 바꿀 때 한 번 확인하고 그 칸만 바로 저장(saveOnly) */}
      <ConfirmDialog
        open={flipAsk !== null}
        danger={flipAsk === "levelPublic" ? flipOn : !flipOn}
        title={flipAsk === "levelPublic" ? (flipOn ? "SYSTEM : LEVEL 비공개" : "SYSTEM : LEVEL 공개") : flipOn ? "퇴장 시 XP 초기화 끄기" : "퇴장 시 XP 초기화 켜기"}
        confirmLabel={flipAsk === "levelPublic" ? (flipOn ? "비공개로 전환" : "공개") : flipOn ? "끄기" : "켜기"}
        busy={flipBusy}
        onCancel={() => setFlipAsk(null)}
        onConfirm={runFlip}
        body={
          flipAsk === "levelPublic"
            ? (flipOn ? "/level 전체(ARCTIC, 시즌 패스, 랭킹 포함)가 예고 화면으로 바뀌고 메뉴에서 빠집니다. 관리자에게는 그대로 보입니다." : "모든 유저에게 /level 전체가 열립니다.")
            : flipOn ? "서버를 나간 유저의 XP 기록을 그대로 둡니다." : "서버를 나간 유저의 XP 기록이 삭제되며 복구할 수 없습니다."
        }
      />

      {/* 승급 화면 미리보기 — 2026-10-08 운영자 요청([등급 선택] [재생]). 서버에 아무것도 적지 않는다 */}
      <FormSheet
        open={promoOpen}
        onClose={() => setPromoOpen(false)}
        title="승급 화면 미리보기"
        width={560}
        onSubmit={() => { setPromoOpen(false); setPromoRun((n) => n + 1); setPromoPlay(promoPick); }}
        footer={<><Btn variant="ghost" onClick={() => setPromoOpen(false)}>닫기</Btn><Btn type="submit">재생</Btn></>}
      >
        <Field label="등급">
          <select value={promoPick} onChange={(e) => setPromoPick(Number(e.target.value))} className={inputClass}>
            {TIERS.map((t, i) => i > 0 && (
              <option key={t.key} value={i}>{TIERS[i - 1].name} → {t.name}</option>
            ))}
          </select>
        </Field>
      </FormSheet>
      {promoPlay != null && <PromoOverlay key={promoRun} from={promoPlay - 1} to={promoPlay} onClose={() => setPromoPlay(null)} />}

      {/* XP 초기화 — 한 명(대상 칸이 찾으면 초록 칩) · 전체 유저. 실행은 아래 확인 창에서 이름을 쳐야 풀린다 */}
      <FormSheet
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="XP 초기화"
        width={560}
        busy={isGranting}
        footer={
          <>
            <Btn variant="ghost" onClick={() => setResetOpen(false)}>닫기</Btn>
            {/* 초기화는 한 명씩 — 2명 이상 적혀 있으면 잠근다(서버도 400) */}
            <Btn variant="danger" disabled={isGranting || !resetReady} onClick={() => setConfirmReset(resetAll ? "all" : [resetCheck.keys[0]])}>초기화</Btn>
          </>
        }
      >
        <Field label="대상">
          <Segmented options={[{ v: "one", l: "한 명" }, { v: "all", l: "전체 유저" }]} value={resetAll ? "all" : "one"} onChange={(v) => setResetAll(v === "all")} />
        </Field>
        {!resetAll && (
          <Field label="유저">
            <TargetInput value={resetTarget} onChange={setResetTarget} />
            <TargetChips check={resetCheck} onPick={(k, id) => setResetTarget(pickTargetKey(resetCheck.keys, k, id))} />
          </Field>
        )}
        <p className="text-[12px] font-bold text-[#d01634] break-keep">되돌릴 수 없습니다. 레벨 보상 역할도 함께 회수되며 ARCTIC에서 구매한 역할만 남습니다.</p>
      </FormSheet>

      {/* 📌 초기화는 되돌릴 수 없어 한 번 더 확인한다 — 대상 이름(전체면 「전체 유저」)을 쳐야 실행 */}
      <ConfirmDialog
        open={confirmReset !== null}
        danger
        title={confirmReset === "all" ? "전체 유저 XP 초기화" : "XP 초기화"}
        confirmLabel="초기화"
        busy={isGranting}
        typeToConfirm={confirmReset === "all" ? "전체 유저" : resetName || confirmReset?.[0] || ""}
        onCancel={() => setConfirmReset(null)}
        onConfirm={() => { if (confirmReset) runGrant(confirmReset, { mode: "reset" }); }}
        body={
          <>
            <p className="mb-2 break-keep">
              {confirmReset === "all"
                ? <>XP 기록이 있는 <strong className="text-[#131313]">모든 유저</strong>의 보유 XP와 레벨이 <strong className="text-[#d01634]">0</strong>이 됩니다.</>
                : <><strong className="text-[#131313]">{resetName || confirmReset?.[0]}</strong> 님의 보유 XP와 레벨이 <strong className="text-[#d01634]">0</strong>이 됩니다.</>}
            </p>
            <p className="text-[12px] break-keep">되돌릴 수 없으며, 레벨 보상 역할도 함께 회수됩니다.</p>
          </>
        }
      />

      {noticeEl}
      {toastEl}
    </AdminPage>
  );
}
