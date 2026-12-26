"use client";

// 📌 유저 조회 — 이름 · 디스코드 ID 로 찾아 한 유저의 지갑 · 내역 · 인벤토리 · 역할 · 쿠폰 · 알림 · 문의 · 지원서를 한 자리에서 본다.
//    목록 화면 틀: 머리 → 검색 한 줄 → 결과 표 → 줄을 누르면 오른쪽 상세 칸(모바일은 아래에서 올라오는 판).
//    📌 2026-10-17 정리 — 상세 칸 탭 다섯(내역 · 인벤토리 · 역할 · 쿠폰 · 알림·문의·지원, 주소 ?tab=), 아래 단추 셋(지급 · 알림 · 제재).
//      내역 = XP · 빙옥 원장(/api/xp/ledger — 완료된 지급 · 구매 차감이 다 들어 있다) · 구매(상태 칩) · 대기·실패(아직 안 들어간 지급).
//      지급 = 창 하나(XP · 빙옥 · 쿠폰 · 아이템), 제재 = 창 하나(음성 XP 정지 · XP 획득 중단). 잠금 조건은 예전 단추 그대로(XP 기록 없음이면 지급 · 제재 잠금, 알림은 됨).
//    쓰기 — 인벤토리 탭 1회 소모권 "1개 사용"(app/api/admin/users/consume) · 아이템 회수(app/api/admin/users/inventory — 지급 · 패스는 그냥 회수, 구매는 낸 값 환불) ·
//    역할 탭 역할 회수(app/api/admin/users/roles) · 지급 창 — XP · 빙옥 지급/제거(app/api/xp/grant) · 쿠폰 지급(app/api/shop/coupons/issue) · 아이템 지급(app/api/admin/items/grant) ·
//    알림 창(app/api/admin/notices — 관리 › 알림 발송과 같은 창) · 제재 창 — 음성 XP 정지/해제(app/api/admin/users/voice-stop) · XP 획득 중단 설정/해제(app/api/admin/users/xp-stop).
//    전부 기존 API 를 target / recipient = 이 유저 ID 로 부른다(다른 화면에서 ID 를 다시 넣지 않게).
//    주소에 ?q= · ?userId= · ?tab= 을 실어 새로고침해도 같은 화면이 다시 열린다. 이미 열린 화면에서 주소가 바뀌어도(기능 검색) 따라 연다.
//    📌 2026-11-14 운영자 「ㄱ」(.claude/notes/admin-sanctions-contract.md 묶음 U) —
//      들어가면 검색 없이 전체 목록(GET ?list=1 — XP 높은 순 50명씩 「더 보기」, 정렬 XP · 레벨 · 빙옥 · 최근 활동, 보기 전체 / 제재 중, 검색어는 이름 · ID 로 거르기).
//      주소에 ?sort= · ?filter= 도 싣는다. 상세 칸 ‹ › 는 불러온 목록 안에서 넘긴다.
//      상세 맨 위 프로필 카드(ProfileCardPreview — 서버가 대시보드 카드와 같은 결정으로 준 detail.profile) + 디스코드 상태 한 줄(타임아웃 · 차단 [해제]).
//      제재 창 — 음성 XP 정지 · XP 획득 중단 + 경고 · 타임아웃 · 추방 · 차단(POST /api/admin/sanctions, XP 기록 없어도 된다) · 걸 때마다 알림 칸(보내기 · 받을 곳 · 제목 · 본문 자동 채움)
//    📌 2026-11-14 운영자 「일단 ㄱ」 시안(.claude/mockups/tier-modal/시안-유저조회-제재.png · admin-mock.mjs) —
//      도구 줄 한 줄(검색 · 정렬 글자 탭 · 오른쪽 전체 N / 제재 중 N), 표는 디스코드 ID 칸 빼고 「상태」 칸(row.flags 칩) · 최근 활동은 「10분 전」, 폰은 줄 카드.
//      상세 — 카드(200 · 폰 140) 옆에 카드에 없는 정보만(디스코드 · 제재 · 빙옥 · 강화 · 패스 · 출석 · 마지막 출석), 예전 요약 칸 · 마지막 출석 줄은 뺐다. 탭은 밑줄 한 줄 + 내역 안 글자 탭.
//      제재 창 — PC 는 넓은 두 칸(왼쪽 종류 「레벨」 / 「디스코드」 묶음 · 기간 · 사유, 오른쪽 알림 = 받는 사람이 보는 모습 미리보기 · 「고치기」), 폰은 한 줄 흐름. 단추 글자는 종류마다
//    📌 2026-11-14 운영자 「ㄱ」 시안 2(.claude/mockups/admin-users-v2/시안-유저조회-개선.png · mock.mjs) —
//      표는 칸 폭 고정(이름만 늘어남) · 「상태」 칸 없애고 칩은 이름 옆 · 레벨 옆 등급 이름 · 정렬은 열 머리(높은 순만), 상세가 열리면 빙옥 칸 · 등급 이름을 뺀다.
//      도구 줄은 검색 · 「거르기」(등급 여럿 · 최근 활동 · 패스, 폰은 정렬도 판 안) · 전체 / 제재 중 한 줄, 켠 거르기는 아래 검은 칩. 주소 ?tier= · ?act= · ?pass=
//      상세 탭 한 줄(XP · 빙옥 · 구매 · 인벤토리 · 역할 · 쿠폰 · 알림함) — 예전 「내역」 안 글자 탭을 펼쳤다. 지급 대기는 그 재화 탭 맨 위에 있을 때만.
//      XP · 빙옥 내역은 한 건 한 줄(시각 · 종류 횟수 · 금액), 카드 옆 줄의 작은 글자는 값 옆으로

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AdminPage, SearchInput, Segmented, Btn, SwapLabel, DataTable, DetailPane, StatusChip, EmptyRow, ConfirmDialog, Inline, Toolbar,
  UnderlineTabs, FilterButton, FilterSection, ChoiceChip, ActiveFilters, useMedia, sfxTick,
  numClass, useAdminGuard, useToast, type Column, type PaneNav, type UnderlineTab,
} from "../ui";
import ItemIcon from "../../components/ItemIcon";
import TierEmblem from "../../components/TierEmblem";
import { invIconType, invTierOf } from "../../components/Inventory";
import { FitBox, ProfileCardPreview, type Who, type Badge } from "../../arctic/CosmeticPreview";
import { isOutSkin } from "@/lib/cardSkins/outKeys";
import { itemTypeLabel } from "@/lib/items";
import { getTier, tierPaint, VOICE_TIERS } from "@/lib/voiceTiers";
import { getCumulativeXpByLevel } from "@/lib/leveling";
import GrantSheet from "../grant/GrantSheet";
import SanctionSheet from "../sanctions/SanctionSheet";
import NoticeSheet from "../notify/NoticeSheet";
import { LiftDialog, STOP_META, labelOf, type Kind, type Lift, type ModState, type SRow, type XpStop } from "../sanctions/bits";
import { VC_KINDS } from "@/lib/sanctionKinds";

// activeAt — 최근 활동(마지막 활동 · 없으면 문서 갱신 시각, 목록 API 만 준다)
// 📌 2026-11-14 flags — 표 「상태」 칸 칩(app/api/admin/users docFlags · withModFlags). 예전 서버면 없다 — 칩 없이 그린다
type RowFlags = { voiceOff?: boolean; xpStop?: string | null; timeoutUntil?: string | null; banned?: boolean; vcban?: boolean };
type Row = { userId: string; username: string; displayName: string; xp: number; level: number; point: number; activeAt?: string | null; noXp?: boolean; flags?: RowFlags };
// 📌 2026-11-14 기본 목록 — key: 검색어 · 정렬 · 보기(다른 목록으로 바뀐 뒤 늦게 온 더 보기를 버린다)
//    at: 받은 시각 — 「10분 전」 · 타임아웃이 아직 걸려 있나를 이 시각으로 센다(그리는 중에 시계를 읽지 않게)
type ListSort = "xp" | "level" | "point" | "recent";
type ListFilter = "all" | "sanctioned";
type ListState = { key: string; rows: Row[]; total: number; page: number; hasMore: boolean; at: number };
// 📌 2026-11-14 보기 알약의 수 — 검색어 · 거르기(scope)마다 받은 보기의 total 만(다른 보기는 그 보기를 연 뒤에 뜬다 — 수를 세려고 따로 부르지 않는다)
type Totals = { scope: string; all: number | null; sanctioned: number | null };
const LIST_SORTS = [{ v: "xp", l: "XP" }, { v: "level", l: "레벨" }, { v: "point", l: "빙옥" }, { v: "recent", l: "최근 활동" }];
const LIST_FILTERS = [{ v: "all", l: "전체" }, { v: "sanctioned", l: "제재 중" }];
const toSort = (v: string | null): ListSort => (v === "level" || v === "point" || v === "recent" ? v : "xp");
const toFilter = (v: string | null): ListFilter => (v === "sanctioned" ? "sanctioned" : "all");
// 📌 2026-11-14 거르기(app/api/admin/users lookMatch) — 등급 여럿 · 최근 활동 하나 · 패스 하나
type ActKey = "" | "today" | "7d" | "30d";
type PassKey = "" | "bought" | "none";
const TIER_OPTS = VOICE_TIERS.map((t) => ({ v: t.key, l: t.name, t }));
const ACT_OPTS: { v: Exclude<ActKey, "">; l: string }[] = [{ v: "today", l: "오늘" }, { v: "7d", l: "7일 안" }, { v: "30d", l: "30일 넘게 없음" }];
const PASS_OPTS: { v: Exclude<PassKey, "">; l: string }[] = [{ v: "bought", l: "구매함" }, { v: "none", l: "안 함" }];
const toTiers = (v: string | null) => TIER_OPTS.map((o) => o.v).filter((k) => (v || "").split(",").includes(k)); // 등급 차례로
const toAct = (v: string | null): ActKey => (ACT_OPTS.some((o) => o.v === v) ? (v as ActKey) : "");
const toPass = (v: string | null): PassKey => (PASS_OPTS.some((o) => o.v === v) ? (v as PassKey) : "");
// 목록 하나를 가르는 값 — 검색어 · 정렬 · 보기 · 거르기
type Look = { q: string; sort: ListSort; filter: ListFilter; tiers: string[]; act: ActKey; pass: PassKey };
const scopeOf = (l: Look) => `${l.q}\n${l.tiers.join(",")}\n${l.act}\n${l.pass}`;
const listKeyOf = (l: Look) => `${scopeOf(l)}\n${l.sort}\n${l.filter}`;
// 표 열 ↔ 정렬 값
const SORT_COL: Record<ListSort, string> = { xp: "xp", level: "level", point: "point", recent: "active" };
const COL_SORT: Record<string, ListSort> = { xp: "xp", level: "level", point: "point", active: "recent" };
// 📌 상세 맨 위 — 프로필 카드 값(app/api/admin/users profileOf) · 디스코드 상태(lib/discordModeration memberModState) · 디스코드 제재 기록(Sanction 최근 20)
type Profile = { avatarUrl: string | null; cardSkin: string; cardScene: string; cardBar: string; avatarFrame: string; cardIcons?: Record<string, string>; badges: Badge[]; maxLevel?: number; rank: number; total: number };
type Pass = {
  season: number; current: boolean; unlocked: boolean; seasonXp: number | null; claimed: number;
  premiumBy?: "purchase" | "booster" | null; boosterUnknown?: boolean;
};
type UserSum = {
  userId: string; username: string; displayName: string;
  xp: number; level: number; point: number;
  chatEnhance: number; voiceEnhance: number;
  attendCount: number; attendStreak: number; attendBestStreak: number; lastAttendDate: string;
  voiceSeconds: number; needsRoleSync: boolean; updatedAt: string | null;
  voiceXpOff?: boolean; voiceXpOffAt?: string | null; voiceXpOffBy?: string; // 음성 XP 정지(app/api/admin/users/voice-stop)
  xpStop?: XpStop | null; // XP 획득 중단(app/api/admin/users/xp-stop) — 기록이 있으면(끝났지만 해제 안 한 것 포함)
  pass: Pass;
};
// ×N 묶음(1회 소모권 · 소모품) — thing: 묶음 키(인벤토리 칸 favKey 와 같은 키), pending: 그중 지급 대기
type Stack = { thing: string; name: string; count: number; pending: number };
type Detail = {
  stacks?: Stack[];
  profile?: Profile | null; discord?: ModState | null; mod?: SRow[];
  user: UserSum | null;
  purchases: any[]; payouts: any[]; coupons: any[];
  notifications: any[]; inquiries: any[]; applies: any[];
  seasons: { season: number; name: string; rank: number; xp: number; level: number }[];
};
type TabId = "xp" | "point" | "purchase" | "inv" | "role" | "coupon" | "inbox";
type Tone = "ok" | "warn" | "bad" | "info" | "neutral" | "ink";

const LIST_LIMIT = 50; // API 가 목록마다 최근 50건까지 준다
// 📌 탭 개수 자리
//    slot 2: 2자리 폭을 늘 잡는다 — 늦게 읽는 탭(인벤토리 · 역할)은 개수가 떠도, 50건 상한 탭은 자릿수가 바뀌어도 이름이 밀리지 않는다
//    slot 없음: 숫자만큼 — 알림함(최대 150, 맨 끝 탭이라 옆이 밀리지 않는다). 상세와 함께 처음부터 있다 · 내역은 개수 없음(원장은 쪽 단위)
//    📌 2026-11-14 밑줄 탭 한 줄(UnderlineTabs) · 「알림·문의·지원」 → 「알림함」(안의 알림 / 문의 / 지원서 묶음은 그대로)
//    📌 2026-11-14 시안 2 — 「내역」 안 글자 탭(XP · 빙옥 · 구매 · 지급 대기)을 한 줄로 펼쳤다. 지급 대기는 그 재화 탭 맨 위(있을 때만). 예전 주소 ?tab=history 는 XP 로
const TABS: { id: TabId; l: string; slot?: number }[] = [
  { id: "xp", l: "XP" },
  { id: "point", l: "빙옥" },
  { id: "purchase", l: "구매" }, // 개수 없음 — 서버가 최근 50건까지만 줘서 50건 넘는 사람도 「50」이 된다(XP · 빙옥처럼 비운다, 폰 한 줄 자리도 된다)
  { id: "inv", l: "인벤토리", slot: 2 },
  { id: "role", l: "역할", slot: 2 },
  { id: "coupon", l: "쿠폰", slot: 2 },
  { id: "inbox", l: "알림함" },
];
const isTabId = (v: string | null): v is TabId => !!v && TABS.some((t) => t.id === v);
// 📌 역할 탭 — 디스코드에서 지금 가진 역할(app/api/admin/users/roles). 레벨 보상 · 디스코드 관리 역할은 뗄 수 없다
type HeldRole = { id: string; name: string; color: string; managed: boolean; rewardLevel: number | null; item: string };
type RoleState = { key: string; loading: boolean; present: boolean; roles: HeldRole[]; error: string };

// 📌 인벤토리 탭 — 유저 화면 인벤토리와 같은 판정(app/api/admin/users/inventory)에 회수 방법(revoke)이 붙는다.
//    rows: 그 물건의 기록을 서버가 다시 모아 회수(key 를 그대로 돌려준다) · role: 구매 기록 없이 역할로 가진 것 → 역할 회수 API · locked: 손대지 않는다(lock 라벨)
//    units: 회수 순서대로 한 건씩 — 지급 · 패스(낸 값 없음) 먼저, 그다음 구매(xp · point = 돌려줄 값, clawXp = 돌려줄 XP 로 다 못 뺀 캐시백 — 지갑에서 빠짐)
type RevokeUnit = { src: "grant" | "pass" | "shop"; xp: number; point: number; clawXp: number };
type Revoke = { mode: "rows" | "role" | "locked"; key: string; roleId: string; lock: string; stack: boolean; max: number; tool: number; units: RevokeUnit[] };
type InvSource = "shop" | "grant" | "pass" | "event" | "goedam" | "invite" | "item" | "level" | "season" | "booster";
type InvCard = {
  uid: string; kind: string; type: string; name: string; description?: string;
  icon?: string; imageUrl?: string; color?: string;
  status: "pending" | "completed" | "missing";
  days?: number; expiresAt?: string | null; acquiredAt?: string | null; siteOnly?: boolean;
  source: InvSource; rewardLevel?: number | null; exclusive?: boolean;
  count?: number; pendingCount?: number; effectLines?: string[]; skinKey?: string; frameKey?: string; badgeId?: string;
  favKey?: string; // 같은 물건 키 — ×N 묶음(Stack.thing)과 같은 키라 그 줄에 [1개 사용]을 붙인다
  revoke: Revoke;
};
type InvState = { key: string; synced: boolean; canGrant: boolean; items: InvCard[]; error: string };
const INV_SOURCE: Record<InvSource, string> = { shop: "구매", grant: "지급", pass: "패스", event: "이벤트", goedam: "괴담회", invite: "친구 초대", item: "역할", level: "레벨 보상", season: "시즌 보상", booster: "부스터" };
const UNIT_SRC: { src: RevokeUnit["src"]; l: string }[] = [{ src: "grant", l: "지급" }, { src: "pass", l: "패스" }, { src: "shop", l: "구매" }];

const toInt = (v: unknown) => Math.max(0, Math.trunc(Number(v) || 0));
// 서버가 빠뜨린 칸이 있어도 화면이 깨지지 않게 — 모르는 회수 방법은 잠금으로
const normRevoke = (v: unknown): Revoke => {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Revoke>;
  return {
    mode: o.mode === "rows" || o.mode === "role" ? o.mode : "locked",
    key: String(o.key || ""),
    roleId: String(o.roleId || ""),
    lock: String(o.lock || ""),
    stack: !!o.stack,
    max: toInt(o.max),
    tool: toInt(o.tool),
    units: (Array.isArray(o.units) ? o.units : []).map((u: Partial<RevokeUnit>) => ({
      src: u?.src === "shop" || u?.src === "pass" ? u.src : "grant",
      xp: toInt(u?.xp),
      point: toInt(u?.point),
      clawXp: toInt(u?.clawXp),
    })),
  };
};
// 인벤토리 한 번 읽기 — 상태는 건드리지 않고 결과만 돌려준다(부르는 쪽이 key 로 늦은 응답을 버린다)
async function fetchInventory(userId: string): Promise<InvState> {
  const fail = (error: string): InvState => ({ key: userId, synced: true, canGrant: false, items: [], error });
  try {
    const r = await fetch(`/api/admin/users/inventory?userId=${encodeURIComponent(userId)}`, { cache: "no-store" });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d?.success) return fail(d?.message || d?.error || "인벤토리를 읽지 못했습니다.");
    const items: InvCard[] = (Array.isArray(d.data?.items) ? d.data.items : []).map((x: InvCard) => ({ ...x, name: String(x?.name || "—"), revoke: normRevoke(x?.revoke) }));
    return { key: userId, synced: d.data?.synced !== false, canGrant: !!d.data?.canGrant, items, error: "" };
  } catch {
    return fail("인벤토리를 읽지 못했습니다.");
  }
}

// 썸네일 — 등급 보상은 엠블럼, 그림이 있으면 칸을 꽉 채우고, 나머지는 공용 아이콘
function InvThumb({ it }: { it: InvCard }) {
  const tier = invTierOf(it);
  return (
    <span className="w-10 h-10 shrink-0 rounded-lg bg-[#f2f2f2] overflow-hidden inline-flex items-center justify-center">
      {tier ? <TierEmblem tier={tier} size={25} onDark={false} />
        : it.imageUrl ? <ItemIcon imageUrl={it.imageUrl} size={40} style={{ borderRadius: 0 }} />
        : <ItemIcon icon={it.icon} type={invIconType(it)} size={22} color={it.color || undefined} />}
    </span>
  );
}

const PURCHASE_STATUS: Record<string, { l: string; t: Tone }> = {
  pending: { l: "대기", t: "warn" },
  completed: { l: "완료", t: "ok" },
  expired: { l: "만료", t: "neutral" },
  cancelled: { l: "취소", t: "neutral" },
  refunded: { l: "환불", t: "bad" },
};
const PAYOUT_STATUS: Record<string, { l: string; t: Tone }> = {
  pending: { l: "대기", t: "warn" },
  processing: { l: "처리 중", t: "info" },
  paid: { l: "완료", t: "ok" },
  failed: { l: "실패", t: "bad" },
};
const PAYOUT_SOURCE: Record<string, string> = {
  referral: "초대", code: "코드", manual: "수동 지급", pass: "시즌 패스", quest: "퀘스트", shop: "상점",
  supporter: "서포터즈", level: "레벨", item: "아이템", admin: "운영진", etc: "기타", "role-refund": "역할 환불", achievement: "업적",
};
const ITEM_TYPE: Record<string, string> = { role: "역할", perk: "혜택", item: "아이템", cosmetic: "꾸미기", physical: "실물" };
const NOTI_TONE: Record<string, Tone> = { 경고: "bad", 제재: "warn", 안내: "info", 축하: "ok", 일반: "neutral" };

const num = (v: any) => (Number(v) || 0).toLocaleString();
// 표 안 일시는 짧게(KST) — 26. 09. 27. 14:05
const fmt = (d: any) =>
  d ? new Date(d).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", year: "2-digit", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }) : "";
const cur = (c: string) => (c === "point" ? "빙옥" : "XP");
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toLocaleString()}`;
// 📌 2026-11-14 메타 한 줄 — 가운데 점 대신 틈(8px)으로 띄운다(시안 「11. 14. 03:47  47회」). 남는 게 없으면 null
const joinMeta = (parts: any[]): React.ReactNode => {
  const xs = parts.filter(Boolean);
  return xs.length ? xs.map((p, i) => <span key={i} className={i ? "ml-2" : ""}>{p}</span>) : null;
};
// 📌 2026-11-14 짧은 날짜 · 상대 시각(KST) — 「11. 14.」 · 「방금」 「N분 전」 「N시간 전」 「어제」 「N일 전」(7일 안), 그 밖은 날짜
const kstParts = (ms: number) => {
  const d = new Date(ms + 9 * 3600e3);
  return { M: d.getUTCMonth() + 1, D: d.getUTCDate(), w: d.getUTCDay(), hm: `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}` };
};
const mdDot = (ms: number) => {
  const p = kstParts(ms);
  return `${p.M}. ${p.D}.`;
};
const relTime = (v: string | null | undefined, now: number) => {
  const t = v ? Date.parse(v) : NaN;
  if (!Number.isFinite(t)) return "—";
  const s = Math.max(0, now - t) / 1000;
  if (s < 60) return "방금";
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  if (s < 2 * 86400) return "어제";
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}일 전`;
  return mdDot(t);
};
// 마지막 출석 "2026-11-14" → 「11. 14.」
const mdOfDate = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || "");
  return m ? `${Number(m[2])}. ${Number(m[3])}.` : s || "—";
};

// 숫자 뒤 단위는 옅게 — 표 머리에 이미 이름이 있어 단위가 눈에 걸리지 않게
const Unit = ({ children }: { children: React.ReactNode }) => <span className="ml-0.5 text-[11px] font-normal text-[#a3a3a3]">{children}</span>;

// 📌 2026-11-14 시안 2 — withName: 레벨 옆 등급 이름(작은 회색 — 상세가 닫힌 넓은 표만)
function LevelText({ level, withName = false }: { level: number; withName?: boolean }) {
  const t = getTier(level);
  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums">
      <span aria-hidden className="w-2 h-2 rounded-full shrink-0" style={{ background: tierPaint(t) }} />
      Lv.{level}
      {withName && <span className="ml-1 text-[12px] font-bold text-[#a3a3a3]">{t.name}</span>}
    </span>
  );
}

// 📌 2026-11-14 표 「상태」 칸 칩 — row.flags(타임아웃 ~끝 날짜 · 차단 빨강, 음성 XP 정지 회색, XP 중단은 막는 중만 빨강) + XP 기록 없음.
//    at: 목록을 받은 시각(그 뒤 끝난 타임아웃은 뺀다)
function FlagChips({ r, at }: { r: Row; at: number }) {
  const f = r.flags || {};
  const out: React.ReactNode[] = [];
  if (f.timeoutUntil && Date.parse(f.timeoutUntil) > at) out.push(<StatusChip key="to" tone="bad">타임아웃 ~{mdDot(Date.parse(f.timeoutUntil))}</StatusChip>);
  if (f.banned) out.push(<StatusChip key="ban" tone="bad">차단</StatusChip>);
  if (f.vcban) out.push(<StatusChip key="vcban" tone="warn">음성채널 제재</StatusChip>);
  if (f.voiceOff) out.push(<StatusChip key="voice">음성 XP 정지</StatusChip>);
  const st = f.xpStop === "active" || f.xpStop === "reserved" || f.xpStop === "ended" ? f.xpStop : null;
  if (st) out.push(<StatusChip key="stop" tone={STOP_META[st].tone}>{STOP_META[st].chip}</StatusChip>);
  if (r.noXp) out.push(<StatusChip key="noxp">XP 기록 없음</StatusChip>);
  return out.length ? <span className="inline-flex flex-wrap justify-end md:justify-start gap-1">{out}</span> : null;
}

// 📌 2026-11-14 상세 맨 위 카드 옆 이름 · 값 줄 — 이름 왼쪽(회색) · 값 오른쪽(굵게). 폰은 한 단계 작게
//    📌 시안 2 — 작은 줄(sub)은 값 아래가 아니라 값 옆(한 줄에 한 칸). 폭이 모자라면 줄을 바꿔 감싼다
function Kv({ k, sub, children }: { k: string; sub?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-2.5 py-1.5 md:py-2 border-b border-[#f0f0f0] last:border-b-0 text-[12px] md:text-[13px]">
      <span className="shrink-0 leading-6 font-bold text-[#8a8a8a]">{k}</span>
      <span className="min-w-0 leading-6 text-right font-black text-[#131313] tabular-nums">
        {children}
        {sub && <span className="ml-2 text-[11px] font-bold text-[#8a8a8a]">{sub}</span>}
      </span>
    </div>
  );
}

// 📌 2026-11-14 시안 2 — XP · 빙옥 내역 한 줄(시각 · 종류 횟수 · 금액). 폰은 시각 칸을 조금 좁게
function LedgerLine({ at, kind, count, right, rightCls = "" }: { at: string; kind: React.ReactNode; count?: React.ReactNode; right: React.ReactNode; rightCls?: string }) {
  return (
    <li className="flex items-center gap-2 h-[38px] text-[12px] md:text-[13px]">
      <span className="shrink-0 w-[88px] md:w-[100px] font-medium text-[#8a8a8a] tabular-nums">{at}</span>
      <span className="min-w-0 flex-1 truncate font-black text-[#131313]">
        {kind}
        {count && <span className="ml-2 text-[11px] md:text-[12px] font-medium text-[#8a8a8a] tabular-nums">{count}</span>}
      </span>
      <span className={`shrink-0 text-[13px] md:text-[14px] font-black tabular-nums whitespace-nowrap ${rightCls}`}>{right}</span>
    </li>
  );
}
// 내역 줄의 시각 — 11. 14. 04:22 (KST, 연도 없이)
const fmtLedger = (d: any) => {
  if (!d) return "";
  const t = new Date(new Date(d).getTime() + 9 * 3600e3);
  if (!Number.isFinite(t.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(t.getUTCMonth() + 1)}. ${p(t.getUTCDate())}. ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}`;
};

// 상세 칸 목록 한 줄 — 제목(+칩) · 메타 한 줄 · 오른쪽 값
function Line({ title, chips, meta, right, rightCls = "", error }: { title: React.ReactNode; chips?: React.ReactNode; meta?: React.ReactNode; right?: React.ReactNode; rightCls?: string; error?: string }) {
  return (
    <li className="py-3 flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="min-w-0 truncate text-[14px] font-bold">{title}</span>
          {chips}
        </div>
        {meta && <p className="mt-1 text-[12px] text-[#8a8a8a] tabular-nums truncate">{meta}</p>}
        {error && <p className="mt-1 text-[12px] text-[#d01634] break-keep line-clamp-2">{error}</p>}
      </div>
      {right != null && <span className={`shrink-0 pt-px text-[14px] font-black tabular-nums whitespace-nowrap ${rightCls}`}>{right}</span>}
    </li>
  );
}

// compact: 한 탭 안에 묶음이 여럿일 때(알림·문의·지원) — 빈 묶음을 큰 점선 칸 대신 한 줄로
function List({ items, empty = "없음", capped = true, compact = false, children }: { items: any[]; empty?: string; capped?: boolean; compact?: boolean; children: React.ReactNode }) {
  if (items.length === 0) return compact ? <p className="py-2.5 text-[13px] text-[#a3a3a3]">{empty}</p> : <EmptyRow>{empty}</EmptyRow>;
  return (
    <>
      <ul className="divide-y divide-[#ededed]">{children}</ul>
      {capped && items.length >= LIST_LIMIT && <p className="pt-2 text-[12px] text-[#8a8a8a]">최근 {LIST_LIMIT}건</p>}
    </>
  );
}

// 한 탭 안의 작은 묶음 머리
const SubHead = ({ label, n }: { label: string; n: number }) => (
  <h3 className="flex items-center gap-1.5 pt-5 first:pt-0 pb-1 text-[12px] font-black text-[#5a5a5a]">
    {label}
    <span className="font-bold text-[#a3a3a3] tabular-nums">{n}</span>
  </h3>
);

// 📌 내역 탭 — XP · 빙옥은 원장 /api/xp/ledger?userId=&currency=xp|point&before= → data: { items: [{ at, currency, amount, label, kind, count? }], hasMore, nextBefore }
//    (완료된 지급 · 구매 차감이 다 들어 있다). 구매는 구매 기록(상태 칩 · 연장 · 사용 · 오류), 대기·실패는 아직 안 들어간 지급(Payout 대기 · 처리 중 · 실패)
type LedgerCur = "xp" | "point";
type Ledger = { key: string; items: any[]; loading: boolean; more: string | null };

// 디스코드 상태 줄의 끝 시각 — 11. 11. 03:30 (KST)
const fmtMd = (v: string | number) => {
  const d = new Date(new Date(v).getTime() + 9 * 3600e3);
  return `${d.getUTCMonth() + 1}. ${d.getUTCDate()}. ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};
type ActKind = "give" | "notice" | "sanction";
// 상세 칸 아래 줄 단추 셋 — 모바일은 폭을 나눠 갖고, PC 는 글자 폭
const FOOT_BTN = "flex-1 sm:flex-none";
const FOOT_ROW = "w-full sm:w-auto flex items-center gap-2";

// 주소 맞추기 — 쿼리만 바꾸고 이동은 하지 않는다(새로고침해도 같은 검색 · 같은 유저 · 같은 탭). null 이면 뺀다.
//    📌 history.replaceState 는 Next 라우터가 받아 useSearchParams 를 바로 바꾼다 — 아래 주소 따라가기 효과는 화면 값과 같으면 아무것도 안 한다
const putUrl = (patch: Record<string, string | null>) => {
  const sp = new URLSearchParams(window.location.search);
  for (const [k, v] of Object.entries(patch)) {
    if (v) sp.set(k, v);
    else sp.delete(k);
  }
  const qs = sp.toString();
  window.history.replaceState(null, "", qs ? `/admin/users?${qs}` : "/admin/users");
};

// 📌 2026-11-14 디스코드 타임아웃 끝 · 차단 — 디스코드 값(모르면 살아 있는 기록 mod 로). 타임아웃은 끝 시각이 at(상세를 받은 때)보다 뒤일 때만.
//    상세 칸 디스코드 줄 · 목록 줄 상태 칸(조치 뒤 다시 읽은 상세로 맞춘다)이 같이 쓴다
const liveModOf = (d: Detail | null, at: number) => {
  const ds = d?.discord || null;
  const mod = d?.mod || [];
  // 📌 2026-11-15 음성채널 제재 — 디스코드 값이 아니라 기록(mod)으로만(종류마다 가장 최근 살아 있는 것)
  const vcs = mod.filter((m, i) => m.active && (VC_KINDS as string[]).includes(m.kind) && mod.findIndex((x) => x.kind === m.kind && x.active) === i);
  if (ds && !ds.unknown) return { timeoutTil: ds.timeoutUntil && Date.parse(ds.timeoutUntil) > at ? ds.timeoutUntil : null, banned: !!ds.banned, vcs };
  return { timeoutTil: mod.find((m) => m.kind === "timeout" && m.active)?.until || null, banned: mod.some((m) => m.kind === "ban" && m.active), vcs };
};

export default function AdminUsersPage() {
  const { isAdmin, gate } = useAdminGuard();
  const { toast, toastEl } = useToast();
  const sp = useSearchParams();
  const spQ = (sp.get("q") || "").trim();
  const spUid = (sp.get("userId") || "").trim();
  const tq = sp.get("tab");
  const tab: TabId = isTabId(tq) ? tq : "xp";
  const setTab = (t: TabId) => putUrl({ tab: t === "xp" ? null : t });
  // 📌 2026-11-14 목록 정렬 · 보기 · 거르기 — 주소가 원본(loadList 가 먼저 주소를 바꾸고 읽는다)
  const spSort = toSort(sp.get("sort"));
  const spFilter = toFilter(sp.get("filter"));
  const tiersKey = toTiers(sp.get("tier")).join(",");
  const spAct = toAct(sp.get("act"));
  const spPass = toPass(sp.get("pass"));
  const look: Look = useMemo(
    () => ({ q: spQ, sort: spSort, filter: spFilter, tiers: tiersKey ? tiersKey.split(",") : [], act: spAct, pass: spPass }),
    [spQ, spSort, spFilter, tiersKey, spAct, spPass],
  );
  const wide = useMedia("(min-width: 768px)"); // 폰은 정렬을 거르기 판 맨 위에(PC 는 표 열 머리)

  const [query, setQuery] = useState("");
  const [list, setList] = useState<ListState | null>(null); // null = 아직 못 읽음
  const [totals, setTotals] = useState<Totals>({ scope: "", all: null, sanctioned: null });
  const [listBusy, setListBusy] = useState(true); // 첫 목록은 들어오자마자 읽는다 — 읽기 전 한 번 「다시 시도」가 비치지 않게
  const listKeyRef = useRef<string | null>(null); // 마지막으로 읽은 목록(검색어 · 정렬 · 보기) — 주소 따라가기가 같은 목록을 다시 읽지 않게
  const listReqRef = useRef(0); // 늦게 온 이전 목록 응답을 버린다

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailAt, setDetailAt] = useState(0); // 상세를 받은 시각 — 디스코드 타임아웃이 아직 걸려 있나 가른다(그리는 중에 시계를 읽지 않게)
  const [detailErr, setDetailErr] = useState("");
  const [ledger, setLedger] = useState<Ledger | null>(null); // key = "<userId>:<currency>"
  const reqRef = useRef(0); // 빠르게 다른 줄을 누르면 늦게 온 이전 응답을 버린다
  const [spendBusy, setSpendBusy] = useState(""); // 1개 사용 중인 묶음 키
  const selectedRef = useRef<string | null>(null); // 검색을 다시 해도 열어 둔 유저를 주소에 남기려고
  // 인벤토리 — 역할 탭과 같은 틀(key 가 이 유저 것이 아니면 불러오는 중). 상태는 다른 탭의 쓰기(역할 회수 · 1개 사용)도 비운다
  const [inv, setInv] = useState<InvState | null>(null);
  const invLoadingRef = useRef(""); // 지금 읽는 중인 유저 — 탭을 오가도 같은 요청을 겹쳐 보내지 않게
  // 역할 — 탭을 열 때 · 유저를 바꿀 때 디스코드에 새로 묻는다. 다른 유저로 바뀐 뒤 늦게 온 응답은 key 로 버린다
  const [roleState, setRoleState] = useState<RoleState | null>(null);
  // 창(지급 · 알림 · 제재)은 한 번에 하나
  const [act, setAct] = useState<ActKind | null>(null);

  const openUser = useCallback(async (id: string) => {
    const my = ++reqRef.current;
    selectedRef.current = id;
    setSelectedId(id);
    setDetail(null);
    setDetailErr("");
    setAct(null);
    // 같은 유저를 다시 열어도 새로 — 늦게 읽는 탭(인벤토리 · 역할 · 내역)도 열 때 다시 읽게 비운다
    setInv(null);
    invLoadingRef.current = "";
    setRoleState(null);
    setLedger(null);
    try {
      const r = await fetch(`/api/admin/users?userId=${encodeURIComponent(id)}`, { cache: "no-store" });
      const d = await r.json();
      if (my !== reqRef.current) return;
      if (!r.ok || !d?.success) throw new Error(d?.error || "불러오지 못했습니다.");
      setDetail(d.data);
      setDetailAt(Date.now());
    } catch (e: any) {
      if (my === reqRef.current) setDetailErr(e?.message || "불러오지 못했습니다.");
    }
  }, []);

  // 📌 2026-11-14 목록 — GET /api/admin/users?list=1&sort=&filter=&page=(&q=) → { data, total, page, hasMore }(50명씩).
  //    첫 쪽(page 0)은 갈아 끼우고 더 보기는 이어 붙인다(같은 사람은 한 번). 주소(q · sort · filter)를 먼저 바꿔 주소 따라가기가 같은 목록을 다시 읽지 않게 한다
  //    검색어로 한 명만 나오면 바로 연다(주소로 연 유저는 그대로 두고, 이미 열려 있는 그 유저면 다시 읽지 않는다 — 예전 검색과 같다)
  //    📌 2026-11-14 시안 2 — 거르기(tier · act · pass)도 주소 · 요청에 싣는다
  const loadList = useCallback(async (lk: Look, page: number, keepUser: string | null = null) => {
    const { q, sort, filter } = lk;
    const key = listKeyOf(lk);
    listKeyRef.current = key;
    const my = ++listReqRef.current;
    if (page === 0) {
      putUrl({
        q: q || null, sort: sort === "xp" ? null : sort, filter: filter === "all" ? null : filter,
        tier: lk.tiers.join(",") || null, act: lk.act || null, pass: lk.pass || null,
      });
    }
    setListBusy(true);
    try {
      const p = new URLSearchParams({ list: "1", sort, filter, page: String(page) });
      if (q) p.set("q", q);
      if (lk.tiers.length) p.set("tier", lk.tiers.join(","));
      if (lk.act) p.set("act", lk.act);
      if (lk.pass) p.set("pass", lk.pass);
      const r = await fetch(`/api/admin/users?${p.toString()}`, { cache: "no-store" });
      const d = await r.json().catch(() => null);
      if (my !== listReqRef.current) return;
      if (!r.ok || !d?.success) throw new Error(d?.error || "목록을 불러오지 못했습니다.");
      const rows: Row[] = Array.isArray(d.data) ? d.data : [];
      const total = Math.max(0, Number(d.total) || 0);
      const at = Date.now();
      setList((prev) => {
        const base = page > 0 && prev?.key === key ? prev.rows : [];
        const seen = new Set(base.map((x) => x.userId));
        return { key, rows: [...base, ...rows.filter((x) => !seen.has(x.userId))], total, page, hasMore: !!d.hasMore, at };
      });
      // 📌 2026-11-14 보기 알약의 수 — 같은 검색어 · 거르기면 다른 보기의 수는 그대로 두고, 바뀌면 다른 보기는 비운다
      const scope = scopeOf(lk);
      setTotals((prev) => ({ ...(prev.scope === scope ? prev : { scope, all: null, sanctioned: null }), [filter]: total }));
      if (page === 0 && q) {
        const single = !keepUser && rows.length === 1 && rows[0].userId !== selectedRef.current ? rows[0].userId : null;
        if (single) {
          openUser(single);
          putUrl({ userId: single });
        }
      }
    } catch (e: any) {
      if (my === listReqRef.current) toast(e?.message || "목록을 불러오지 못했습니다.", true);
    } finally {
      if (my === listReqRef.current) setListBusy(false);
    }
  }, [toast, openUser]);

  // 📌 주소의 ?q= · ?sort= · ?filter= · ?userId= 를 따라간다 — 처음 열 때(검색어 없으면 전체 목록), 그리고 이미 열린 화면에서 기능 검색이 주소를 바꿀 때(router.push).
  //    화면이 스스로 맞춘 주소(putUrl)는 지금 목록과 같아 아무것도 하지 않는다
  useEffect(() => {
    if (!isAdmin) return;
    if (spUid && spUid !== selectedRef.current) openUser(spUid);
    if (listKeyOf(look) !== listKeyRef.current) {
      setQuery(look.q);
      loadList(look, 0, spUid || null);
    }
  }, [isAdmin, look, spUid, openUser, loadList]);

  // 역할 회수
  const [roleRevoke, setRoleRevoke] = useState<HeldRole | null>(null);
  const [roleBusy, setRoleBusy] = useState(false);
  //    불러오는 중은 화면이 key 로 판단한다(roleState 가 이 유저 것이 아니면 불러오는 중) — 효과 안에서 바로 상태를 바꾸지 않게
  const loadRoles = useCallback(async (id: string) => {
    try {
      const r = await fetch(`/api/admin/users/roles?userId=${encodeURIComponent(id)}`, { cache: "no-store" });
      const d = await r.json().catch(() => null);
      setRoleState(() => (r.ok && d?.success ? { key: id, loading: false, present: !!d.data?.present, roles: Array.isArray(d.data?.roles) ? d.data.roles : [], error: "" }
        : { key: id, loading: false, present: true, roles: [], error: d?.message || "역할을 읽지 못했습니다." }));
    } catch {
      setRoleState({ key: id, loading: false, present: true, roles: [], error: "역할을 읽지 못했습니다." });
    }
  }, []);
  useEffect(() => {
    if (tab !== "role" || !selectedId || roleState?.key === selectedId) return;
    loadRoles(selectedId);
  }, [tab, selectedId, roleState?.key, loadRoles]);
  const revokeRole = useCallback(async () => {
    if (!roleRevoke || !selectedId || roleBusy) return;
    setRoleBusy(true);
    try {
      const r = await fetch("/api/admin/users/roles", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: selectedId, roleId: roleRevoke.id }) });
      const d = await r.json().catch(() => null);
      if (r.ok && d?.success) {
        toast(d.message || "회수했습니다.");
        // 그 자리에서 뺀다(디스코드 반영을 기다리지 않게)
        setRoleState((prev) => (prev?.key === selectedId ? { ...prev, roles: prev.roles.filter((x) => x.id !== roleRevoke.id) } : prev));
        // 역할로 가진 인벤토리 칸이 바뀌었을 수 있다 — 인벤토리 탭을 열 때 다시 읽게
        setInv((prev) => (prev?.key === selectedId ? null : prev));
        setRoleRevoke(null);
      } else toast(d?.message || "처리에 실패했습니다.", true);
    } catch {
      toast("서버와 통신 중 오류가 발생했습니다.", true);
    } finally {
      setRoleBusy(false);
    }
  }, [roleRevoke, selectedId, roleBusy, toast]);

  // 내역(XP · 빙옥 원장) — 첫 쪽(before 없음) 또는 더 보기(before). 다른 유저 · 재화로 바뀐 뒤 늦게 온 응답은 key 로 버린다
  const loadLedger = useCallback(async (id: string, c: LedgerCur, before: string | null) => {
    const key = `${id}:${c}`;
    setLedger((prev) => (before && prev?.key === key ? { ...prev, loading: true } : { key, items: [], loading: true, more: null }));
    try {
      const sp = new URLSearchParams({ userId: id, currency: c });
      if (before) sp.set("before", before);
      const r = await fetch(`/api/xp/ledger?${sp.toString()}`, { cache: "no-store" });
      const d = r.ok ? await r.json() : null;
      const items = Array.isArray(d?.data?.items) ? d.data.items : [];
      const more = d?.data?.hasMore ? d.data.nextBefore || null : null;
      setLedger((prev) => (prev?.key === key ? { key, items: before ? [...prev.items, ...items] : items, loading: false, more } : prev));
    } catch {
      setLedger((prev) => (prev?.key === key ? { ...prev, loading: false, more: null } : prev));
    }
  }, []);

  // XP · 빙옥 탭을 열 때 · 유저나 재화를 바꿀 때 첫 쪽을 읽는다
  const ledgerCur: LedgerCur | null = tab === "xp" || tab === "point" ? tab : null;
  useEffect(() => {
    if (!ledgerCur || !selectedId || ledger?.key === `${selectedId}:${ledgerCur}`) return;
    loadLedger(selectedId, ledgerCur, null);
  }, [tab, selectedId, ledgerCur, ledger?.key, loadLedger]);

  // ── 인벤토리 ──
  //    탭을 열 때 · 유저를 바꿀 때 읽는다. 결과는 콜백에서 넣고, 그사이 다른 유저로 바뀌었으면 버린다
  useEffect(() => {
    if (tab !== "inv" || !selectedId || inv?.key === selectedId || invLoadingRef.current === selectedId) return;
    const id = selectedId;
    invLoadingRef.current = id;
    fetchInventory(id).then((next) => {
      if (invLoadingRef.current === id) invLoadingRef.current = "";
      setInv((prev) => (selectedRef.current === id ? next : prev));
    });
  }, [tab, selectedId, inv?.key]);
  //    조용히 다시 읽기 — 목록을 비우지 않는다(깜빡임 · 줄 튐 없이). 실패하면 보던 목록을 그대로 둔다
  const reloadInv = useCallback((id: string) => {
    invLoadingRef.current = id;
    fetchInventory(id).then((next) => {
      if (invLoadingRef.current === id) invLoadingRef.current = "";
      setInv((prev) => (selectedRef.current !== id ? prev : next.error && prev?.key === id && !prev.error ? prev : next));
    });
  }, []);
  //    상세(내역 · 쿠폰 · 알림 탭 · 요약)도 조용히 — setDetail(null) 없이. 그사이 다른 유저를 열었으면(reqRef) 버린다
  const refreshDetail = useCallback(async (id: string) => {
    const my = reqRef.current;
    try {
      const r = await fetch(`/api/admin/users?userId=${encodeURIComponent(id)}`, { cache: "no-store" });
      const d = await r.json();
      if (my !== reqRef.current || selectedRef.current !== id) return;
      if (r.ok && d?.success) {
        setDetail(d.data);
        setDetailAt(Date.now());
        // 목록 표의 같은 줄도 — 환불로 바뀐 XP · 빙옥 · 레벨이 옆 요약과 같게
        //    📌 2026-11-14 상태 칸 칩(flags)도 — 제재 · 해제 뒤 다시 읽은 상세로(XP 기록이 지워졌으면 숫자는 그대로 두고 칩만)
        const su: UserSum | null = d.data?.user || null;
        const lm = liveModOf(d.data, Date.now());
        const flags: RowFlags = { voiceOff: !!su?.voiceXpOff, xpStop: su?.xpStop?.status ?? null, timeoutUntil: lm.timeoutTil, banned: lm.banned };
        setList((ls) => (ls ? { ...ls, rows: ls.rows.map((x) => (x.userId === id ? { ...x, ...(su ? { xp: su.xp, point: su.point, level: su.level, noXp: false } : {}), flags } : x)) } : ls));
      }
    } catch {
      // 보던 상세를 그대로 둔다
    }
  }, []);
  //    회수 · 지급 뒤 — 인벤토리 · 상세는 조용히 다시 읽고, 역할 · 내역(원장)은 열 때 다시 읽게 비운다(환불 · 캐시백 회수 줄)
  const afterWrite = useCallback((id: string) => {
    reloadInv(id);
    setRoleState(null);
    setLedger((prev) => (prev && prev.key.startsWith(`${id}:`) ? null : prev));
    refreshDetail(id);
  }, [reloadInv, refreshDetail]);

  // 📌 1회 소모권 1개 사용(인벤토리 탭) — 먼저 끝나는 것 · 먼저 받은 것부터 1개(lib/itemConsume.js).
  //    묶음 수는 그 자리에서 고치고(줄이 튀지 않게), 인벤토리 ×N 은 조용히 다시 읽는다
  const spendOne = useCallback(async (userId: string, s: Stack) => {
    if (spendBusy) return;
    setSpendBusy(s.thing);
    try {
      const r = await fetch("/api/admin/users/consume", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, thing: s.thing }),
      });
      const d = await r.json().catch(() => null);
      const stacks: Stack[] | null = Array.isArray(d?.data?.stacks) ? d.data.stacks : null;
      const usedId = d?.data?.id ? String(d.data.id) : "";
      // 📌 다 쓴 묶음도 ×0 으로 자리를 지킨다(버튼만 잠김) — 유저를 다시 열면 서버 목록 그대로(0 인 것은 없다)
      const keep = (old: Stack[] | undefined): Stack[] | null => (stacks && old
        ? [
            ...old.map((o) => stacks.find((x) => x.thing === o.thing) || { ...o, count: 0, pending: 0 }),
            ...stacks.filter((x) => !old.some((o) => o.thing === x.thing)),
          ]
        : stacks);
      setDetail((prev) => (prev && selectedRef.current === userId ? {
        ...prev,
        ...(stacks ? { stacks: keep(prev.stacks) || stacks } : {}),
        purchases: usedId ? prev.purchases.map((p: any) => (String(p._id) === usedId ? { ...p, consumedAt: new Date().toISOString() } : p)) : prev.purchases,
      } : prev));
      if (r.ok && d?.success) {
        toast(`${s.name} 1개를 사용했습니다. 남은 수량 ${Number(d.data.left) || 0}개`);
        reloadInv(userId);
      } else toast(d?.message || "처리에 실패했습니다.", true);
    } catch {
      toast("서버와 통신 중 오류가 발생했습니다.", true);
    } finally {
      setSpendBusy("");
    }
  }, [spendBusy, toast, reloadInv]);

  // 📌 아이템 회수 — rows: 서버가 그 물건의 기록을 다시 모아 고른다(expect = 화면이 본 max, 다르면 409) · role: 역할 회수 API
  const [invRevoke, setInvRevoke] = useState<InvCard | null>(null);
  const [invQty, setInvQty] = useState("1");
  const [invBusy, setInvBusy] = useState(false);
  const revokeQty = (rv: Revoke) => (rv.stack ? Math.min(Math.max(1, rv.max), Math.max(1, Math.trunc(Number(invQty)) || 1)) : rv.max);
  const revokeInv = async () => {
    const c = invRevoke;
    const id = selectedId;
    if (!c || !id || invBusy) return;
    const rv = c.revoke;
    if (rv.mode === "locked" || (rv.mode === "rows" && (!rv.key || rv.max < 1)) || (rv.mode === "role" && !rv.roleId)) return;
    setInvBusy(true);
    try {
      const r = rv.mode === "role"
        ? await fetch("/api/admin/users/roles", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id, roleId: rv.roleId }) })
        : await fetch("/api/admin/users/inventory", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: id, key: rv.key, qty: rv.stack ? revokeQty(rv) : undefined, expect: rv.max }),
          });
      const d = await r.json().catch(() => null);
      if (r.ok && d?.success) {
        toast(d.message || "회수했습니다.");
        setInvRevoke(null);
        // 역할로 가진 칸은 그 자리에서 뺀다(디스코드 반영을 기다리지 않게) — 다시 읽기가 맞춘다
        if (rv.mode === "role") setInv((prev) => (prev?.key === id ? { ...prev, items: prev.items.filter((x) => x.uid !== c.uid) } : prev));
        afterWrite(id);
      } else {
        toast(d?.message || "처리에 실패했습니다.", true);
        // 목록이 바뀌었다 — 창을 닫고 다시 읽는다
        if (r.status === 409) {
          setInvRevoke(null);
          reloadInv(id);
        }
      }
    } catch {
      toast("서버와 통신 중 오류가 발생했습니다.", true);
    } finally {
      setInvBusy(false);
    }
  };

  const hasXp = !!detail?.user;
  // 목록 줄 · 상세 이름(서버 별명 → 계정 이름) — 상세 칸 머리 · 창 이름 · 알림 본문 · 제재 기록 이름(name)이 같이 쓴다
  const listRows = list?.rows || [];
  const row = listRows.find((r) => r.userId === selectedId) || null;
  const u = detail?.user || null;
  const paneTitle = u?.displayName || u?.username || row?.displayName || row?.username || selectedId || "";

  // ── 지급 창 — 관리 › 지급과 같은 칸(../grant/GrantSheet, 받는 사람만 이 유저로 고정). 창은 페이지 끝에서 그린다 ──
  const invMine = inv && inv.key === selectedId && !inv.error ? inv : null;

  // ── 제재 — 창은 관리 › 제재와 같은 것(../sanctions/SanctionSheet, 사람만 고정). 상세 칸의 [해제]도 같은 확인창 ──
  const ds = detail?.discord || null;
  const { timeoutTil, banned, vcs } = liveModOf(detail, detailAt);
  const [lift, setLift] = useState<Lift | null>(null);
  const askLift = (kind: Kind, line?: string) => selectedId && setLift({ userId: selectedId, name: paneTitle, kind, line });

  const closeUser = useCallback(() => {
    reqRef.current++;
    selectedRef.current = null;
    setSelectedId(null);
    setDetail(null);
    setDetailErr("");
    putUrl({ userId: null, tab: null });
  }, []);

  if (gate) return gate;

  const pickRow = (r: Row) => {
    openUser(r.userId);
    putUrl({ userId: r.userId });
  };

  // 📌 2026-11-14 시안 — 디스코드 ID 칸은 빼고(상세 머리에 있다) 「상태」 칸, 최근 활동은 상대 시각(목록을 받은 때 기준). 이름 옆 @계정 이름은 늘
  const listAt = list?.at || 0;
  const nameOf = (r: Row) => r.displayName || r.username || (r.noXp ? r.userId : "") || "—";
  // 📌 2026-11-14 시안 2 — 칸 폭 고정(이름만 늘어나고 숫자는 오른쪽에 모인다) · 「상태」 칸 없애고 칩은 이름 옆 · 정렬은 열 머리(sortValue — 서버 순서와 같은 값).
  //    상세가 열리면(목록이 좁아짐) 빙옥 칸 · 등급 이름 · XP 단위를 빼고 칸을 좁힌다. 이름 칸은 최대 폭을 잡아 긴 이름이 표를 밀지 않게(넘치면 …)
  const paneOpen = !!selectedId;
  const columns: Column<Row>[] = [
    {
      key: "name",
      label: "이름",
      render: (r) => (
        <span className={`flex items-center gap-1.5 min-w-0 ${paneOpen ? "max-w-[260px]" : "max-w-[620px]"}`}>
          <span className="truncate font-black text-[#131313]">{nameOf(r)}</span>
          {r.username && <span className="min-w-0 truncate text-[12px] font-bold text-[#8a8a8a]">@{r.username}</span>}
          <span className="shrink-0 ml-1 empty:hidden"><FlagChips r={r} at={listAt} /></span>
        </span>
      ),
    },
    {
      key: "level", label: "레벨", className: paneOpen ? "w-[92px]" : "w-[200px]",
      sortValue: (r) => (r.noXp ? null : r.level),
      render: (r) => (r.noXp ? "—" : <span className="font-bold"><LevelText level={r.level} withName={!paneOpen} /></span>),
    },
    {
      key: "xp", label: "XP", align: "right", className: paneOpen ? "w-[124px]" : "w-[170px]",
      sortValue: (r) => (r.noXp ? null : r.xp),
      render: (r) => (r.noXp ? "—" : <span className="font-bold tabular-nums">{num(r.xp)}{!paneOpen && <Unit>XP</Unit>}</span>),
    },
    ...(paneOpen ? [] : [{
      key: "point", label: "빙옥", align: "right" as const, className: "w-[110px]",
      sortValue: (r: Row) => (r.noXp ? null : r.point),
      render: (r: Row) => (r.noXp ? "—" : <span className="font-bold tabular-nums">{num(r.point)}</span>),
    }]),
    {
      key: "active", label: "최근 활동", align: "right", className: paneOpen ? "w-[96px]" : "w-[130px]",
      sortValue: (r) => Date.parse(r.activeAt || "") || null,
      render: (r) => <span className="tabular-nums text-[#8a8a8a]">{relTime(r.activeAt, listAt)}</span>,
    },
  ];
  // 📌 2026-11-14 거르기 — 고르면 바로 다시 읽는다(첫 쪽부터). 등급은 여럿(등급 차례로 맞춘다), 최근 활동 · 패스는 하나(다시 누르면 끔)
  const setLook = (patch: Partial<Look>) => {
    sfxTick();
    loadList({ ...look, ...patch }, 0);
  };
  const lookCount = look.tiers.length + (look.act ? 1 : 0) + (look.pass ? 1 : 0);
  const clearLook = () => setLook({ tiers: [], act: "", pass: "" });
  const toggleTier = (k: string) => setLook({ tiers: toTiers((look.tiers.includes(k) ? look.tiers.filter((x) => x !== k) : [...look.tiers, k]).join(",")) });
  const activeFilters = [
    ...look.tiers.map((k) => ({ key: `tier:${k}`, label: TIER_OPTS.find((o) => o.v === k)?.l || k, onRemove: () => toggleTier(k) })),
    ...(look.act ? [{ key: "act", label: ACT_OPTS.find((o) => o.v === look.act)?.l || look.act, onRemove: () => setLook({ act: "" }) }] : []),
    ...(look.pass ? [{ key: "pass", label: `패스 ${PASS_OPTS.find((o) => o.v === look.pass)?.l || look.pass}`, onRemove: () => setLook({ pass: "" }) }] : []),
  ];
  const emptyText = spQ ? "검색 결과가 없습니다." : lookCount ? "조건에 맞는 유저가 없습니다." : spFilter === "sanctioned" ? "제재 중인 유저가 없습니다." : "유저가 없습니다.";

  // ── 상세 칸 ──
  // 📌 2026-11-14 ‹ › — 불러온 목록 안에서 넘긴다(목록에 없는 유저를 주소로 열었으면 「–」, › 는 첫 줄로)
  const navIndex = selectedId ? listRows.findIndex((r) => r.userId === selectedId) : -1;
  const nav: PaneNav | undefined = listRows.length
    ? {
        index: navIndex,
        total: listRows.length,
        onPrev: () => { if (navIndex > 0) pickRow(listRows[navIndex - 1]); },
        onNext: () => { if (navIndex < listRows.length - 1) pickRow(listRows[navIndex + 1]); },
      }
    : undefined;
  const paneUsername = u?.username || row?.username || "";
  // 📌 2026-11-14 프로필 카드의 사람 — 대시보드 카드와 같은 값(진행은 lib/leveling 누적 XP, 오늘 획득은 모름 「—」)
  const profile = detail?.profile || null;
  const who: Who | null = profile
    ? (() => {
        const lv = Math.max(0, Math.floor(Number(u?.level) || 0));
        const xp = Number(u?.xp) || 0;
        const base = getCumulativeXpByLevel(lv);
        const nextCum = getCumulativeXpByLevel(lv + 1);
        return {
          name: paneTitle, image: profile.avatarUrl || "", level: lv, rank: Number(profile.rank) || 0, total: Number(profile.total) || 0, xp,
          cur: Math.max(0, xp - base), req: Math.max(1, nextCum - base), need: Math.max(0, nextCum - xp),
          attendCount: u?.attendCount || 0, voiceSeconds: u?.voiceSeconds || 0, attendStreak: u?.attendStreak || 0, maxLevel: Number(profile.maxLevel) || 0, badges: Array.isArray(profile.badges) ? profile.badges : [], today: null,
        };
      })()
    : null;
  const warnCount = (detail?.mod || []).filter((m) => m.kind === "warn").length;
  const counts: Record<TabId, number | null> = {
    xp: null, // 원장은 쪽 단위라 개수를 달지 않는다
    point: null,
    purchase: null,
    inv: invMine ? invMine.items.length : null,
    role: roleState && roleState.key === selectedId && !roleState.loading ? roleState.roles.length : null,
    coupon: detail ? detail.coupons.length : null,
    inbox: detail ? detail.notifications.length + detail.inquiries.length + detail.applies.length : null,
  };

  // 📌 2026-11-14 예전 요약 칸(XP · 빙옥 · 레벨 · 강화 · 패스 · 출석)은 뺐다 — XP · 레벨은 카드 · 목록에, 나머지는 카드 옆 줄(Kv)로.
  //    패스: 서버 부스터는 사지 않아도 프리미엄이 열린다 — 구매 해금과 나눠 보인다
  const passText = !u ? "—"
    : !u.pass.current ? "—"
    : u.pass.premiumBy === "booster" ? "부스터 해금"
    : u.pass.unlocked ? "해금"
    : u.pass.boosterUnknown ? "확인 불가"
    : "미해금";
  // 제재 줄 칩 — 레벨 쪽 제재(음성 XP 정지 · XP 획득 중단). 디스코드 타임아웃 · 차단은 디스코드 줄에 [해제]와 함께
  const sanChips: React.ReactNode[] = [
    ...(u?.voiceXpOff ? [<StatusChip key="voice">음성 XP 정지</StatusChip>] : []),
    ...(u?.xpStop ? [<StatusChip key="stop" tone={STOP_META[u.xpStop.status].tone}>{STOP_META[u.xpStop.status].chip}</StatusChip>] : []),
    ...vcs.flatMap((m) => [
      <StatusChip key={m.kind} tone="warn">{labelOf(m.kind)}{m.until ? ` ~${fmtMd(m.until)}` : ""}</StatusChip>,
      <Btn key={`${m.kind}-lift`} variant="ghost" size="sm" className="!h-6 !px-2" onClick={() => askLift(m.kind, m.until ? `~ ${fmt(m.until)}` : "기간 없음")}>해제</Btn>,
    ]),
  ];
  const liftBtn = (k: "timeout" | "ban") => (
    <Btn variant="ghost" size="sm" className="!h-6 !px-2" onClick={() => askLift(k, k === "timeout" && timeoutTil ? `~ ${fmt(timeoutTil)}` : undefined)}>해제</Btn>
  );

  const tabBody = (() => {
    if (!detail) return null;
    if (tab === "purchase") {
      return (
          <List items={detail.purchases} empty="구매 없음">
            {detail.purchases.map((p: any) => {
              const st = PURCHASE_STATUS[p.status] || { l: p.status || "—", t: "neutral" as Tone };
              // 실제로 낸 값(혼합 결제면 둘 다). 옛 기록처럼 낸 값이 비어 있으면 가격을 보인다
              const paid = [p.paidXp > 0 && `${num(p.paidXp)} XP`, p.paidPoint > 0 && `${num(p.paidPoint)} 빙옥`, p.paidCoin > 0 && `${num(p.paidCoin)} 코인`].filter(Boolean).join(" + ")
                || (p.price > 0 ? `${num(p.price)} XP` : "0");
              return (
                <Line
                  key={p._id}
                  title={p.itemName || p.itemId}
                  chips={
                    <>
                      <StatusChip tone={st.t} className="shrink-0">{st.l}</StatusChip>
                      {p.renewOf && <StatusChip tone="info" className="shrink-0">연장</StatusChip>}
                      {p.consumedAt && <StatusChip className="shrink-0">사용</StatusChip>}
                    </>
                  }
                  meta={joinMeta([
                    fmt(p.createdAt),
                    (p.spend && p.categoryLabel) || ITEM_TYPE[p.itemType] || p.itemType,
                    p.days > 0 && `${p.days}일`,
                    // 📌 역할 기간제 새 구매는 봇이 역할을 준 시각부터 센다(2026-10-04 #127) — 지급 대기 동안의 만료는 임시라 적지 않는다
                    p.expiresAt && !(p.status === "pending" && p.roleId && !p.renewOf) && `~ ${fmt(p.expiresAt)}`,
                    p.siteOnly && "사이트 보유",
                  ])}
                  right={paid}
                  error={p.error}
                />
              );
            })}
          </List>
      );
    }
    if (tab === "xp" || tab === "point") {
      // 📌 2026-11-14 시안 2 — 지급 대기(예전 「대기·실패」 · 「지급 대기」 글자 탭): 아직 지갑에 안 들어간 이 재화의 지급(대기 · 처리 중 · 실패).
      //    있을 때만 맨 위에(완료된 지급은 원장에 있다). 재화가 빙옥이 아니면 XP 쪽
      const waiting = detail.payouts.filter((p) => p?.status !== "paid" && (p?.currency === "point" ? "point" : "xp") === tab);
      const waitBlock = waiting.length > 0 && (
        <div className="mb-3">
          <SubHead label="지급 대기" n={waiting.length} />
          <List items={waiting} compact capped={false}>
            {waiting.map((p: any) => {
              const st = PAYOUT_STATUS[p.status] || { l: p.status || "—", t: "neutral" as Tone };
              const amt = Number(p.amount) || 0;
              return (
                <Line
                  key={p._id}
                  title={p.reason || PAYOUT_SOURCE[p.source] || "지급"}
                  chips={<StatusChip tone={st.t} className="shrink-0">{st.l}</StatusChip>}
                  meta={joinMeta([fmt(p.createdAt), PAYOUT_SOURCE[p.source] || p.source])}
                  right={<>{signed(amt)}<Unit>{cur(p.currency)}</Unit></>}
                  rightCls={amt < 0 ? "text-[#d01634]" : ""}
                  error={p.error}
                />
              );
            })}
          </List>
        </div>
      );
      // XP · 빙옥 원장 — 50줄씩, 더 보기로 이어 받는다. 📌 시안 2 — 한 건 한 줄(LedgerLine: 시각 · 종류 횟수 · 금액)
      const lg = ledgerCur && ledger && ledger.key === `${selectedId}:${ledgerCur}` ? ledger : null;
      return (
        <>
          {waitBlock}
          {!lg || (lg.loading && lg.items.length === 0) ? (
            <p className="py-10 text-center text-[13px] text-[#8a8a8a]">불러오는 중…</p>
          ) : (
            <>
              <List items={lg.items} empty="내역 없음" capped={false}>
                {lg.items.map((e: any, i: number) => {
                  const amt = Number(e?.amount) || 0;
                  return (
                    <LedgerLine
                      key={`${e?.kind || ""}:${e?.at || ""}:${i}`}
                      at={fmtLedger(e?.at)}
                      kind={e?.label || "—"}
                      count={e?.count > 1 ? `${num(e.count)}회` : undefined}
                      right={<>{signed(amt)}<Unit>{cur(e?.currency || ledgerCur || "xp")}</Unit></>}
                      rightCls={amt < 0 ? "text-[#d01634]" : ""}
                    />
                  );
                })}
              </List>
              {lg.more && (
                <div className="pt-3 flex justify-center">
                  <Btn variant="secondary" size="sm" disabled={lg.loading} onClick={() => selectedId && ledgerCur && loadLedger(selectedId, ledgerCur, lg.more)}>더 보기</Btn>
                </div>
              )}
            </>
          )}
        </>
      );
    }
    if (tab === "coupon") {
      return (
        <List items={detail.coupons}>
          {detail.coupons.map((c: any) => (
            <Line
              key={c._id}
              title={c.name || c.code}
              chips={
                <>
                  <StatusChip tone={c.status === "used" ? "neutral" : "info"} className="shrink-0">{c.status === "used" ? "사용" : "미사용"}</StatusChip>
                  {c.missing && <StatusChip className="shrink-0">삭제됨</StatusChip>}
                </>
              }
              meta={joinMeta([
                c.code,
                `발급 ${fmt(c.issuedAt)}`,
                c.usedAt && `사용 ${fmt(c.usedAt)}`,
                c.source === "code" ? "코드 등록" : "운영진 지급",
              ])}
              right={
                c.kind === "reward" ? "보상"
                  : c.kind === "discount" ? (c.type === "flat" ? <>{num(c.value)}<Unit>XP</Unit></> : `${num(c.value)}%`)
                  : null
              }
              rightCls="!text-[13px]"
            />
          ))}
        </List>
      );
    }
    if (tab === "inbox") {
      return (
        <div>
          <SubHead label="알림" n={detail.notifications.length} />
          <List items={detail.notifications} compact>
            {detail.notifications.map((n: any) => (
              <Line
                key={n._id}
                title={n.title}
                chips={<StatusChip tone={NOTI_TONE[n.type] || "neutral"} className="shrink-0 order-first">{n.type || "알림"}</StatusChip>}
                meta={joinMeta([fmt(n.createdAt), n.read ? "읽음" : "안 읽음", n.dmSent ? "DM 발송" : "DM 미발송", n.hiddenAt && "유저가 지움", n.sentBy])}
              />
            ))}
          </List>
          <SubHead label="문의" n={detail.inquiries.length} />
          <List items={detail.inquiries} compact>
            {detail.inquiries.map((q: any) => (
              <Line
                key={q._id}
                title={q.title || joinMeta([q.mainType, q.subType]) || "문의"}
                chips={<StatusChip tone={q.status === "답변 완료" ? "ok" : "warn"} className="shrink-0">{q.status || "접수 중"}</StatusChip>}
                meta={joinMeta([fmt(q.createdAt), q.mainType, q.answeredAt && `답변 ${fmt(q.answeredAt)}`])}
              />
            ))}
          </List>
          <SubHead label="지원서" n={detail.applies.length} />
          <List items={detail.applies} compact>
            {detail.applies.map((a: any) => {
              const s = a.status || "심사 중";
              return (
                <Line
                  key={a._id}
                  title={a.position || "지원서"}
                  chips={<StatusChip tone={s === "합격" ? "ok" : s === "심사 중" ? "warn" : "neutral"} className="shrink-0">{s}</StatusChip>}
                  meta={fmt(a.createdAt)}
                />
              );
            })}
          </List>
        </div>
      );
    }
    if (tab === "inv") {
      const iv = inv && inv.key === selectedId ? inv : null;
      if (!iv) return <p className="py-10 text-center text-[13px] text-[#8a8a8a]">불러오는 중…</p>;
      // 📌 1회 소모권 — 같은 물건 키(favKey = Stack.thing)의 첫 칸에 [1개 사용]. 칸을 못 찾은 묶음(인벤토리를 못 읽음 등)만 위에 따로
      const stacks = detail.stacks || [];
      const stackAt = new Map<string, Stack>(); // 칸 uid → 묶음
      if (!iv.error) {
        const taken = new Set<string>();
        for (const it of iv.items) {
          const s = it.favKey ? stacks.find((x) => x.thing === it.favKey) : undefined;
          if (s && !taken.has(s.thing)) {
            taken.add(s.thing);
            stackAt.set(it.uid, s);
          }
        }
      }
      const placed = new Set([...stackAt.values()].map((s) => s.thing));
      const loose = stacks.filter((s) => !placed.has(s.thing) && s.count > 0);
      const spendBtn = (s: Stack) => (
        <Btn variant="secondary" size="sm" className="shrink-0 w-[76px]" disabled={!!spendBusy || !selectedId || s.count <= 0}
          onClick={() => selectedId && spendOne(selectedId, s)}>
          <SwapLabel swap={spendBusy === s.thing} to="처리 중…">1개 사용</SwapLabel>
        </Btn>
      );
      return (
        <>
          {!iv.error && !iv.synced && <div className="mb-1"><StatusChip tone="warn">역할 확인 불가</StatusChip></div>}
          {loose.length > 0 && (
            <>
              <SubHead label="소모권" n={loose.length} />
              <ul className="divide-y divide-[#ededed] mb-2">
                {loose.map((s) => (
                  <li key={s.thing} className="py-2.5 flex items-center gap-3">
                    <span className="min-w-0 flex-1 truncate text-[14px] font-bold">{s.name}</span>
                    <span className="shrink-0 w-14 text-right text-[14px] font-black tabular-nums">×{num(s.count)}</span>
                    {spendBtn(s)}
                  </li>
                ))}
              </ul>
              {!iv.error && <SubHead label="아이템" n={iv.items.length} />}
            </>
          )}
          {iv.error ? (
            <div className="py-10 text-center">
              <p className="text-[13px] text-[#d01634]">{iv.error}</p>
              <Btn variant="secondary" size="sm" className="mt-3" onClick={() => selectedId && reloadInv(selectedId)}>다시 시도</Btn>
            </div>
          ) : (
            <List items={iv.items} empty="아이템 없음" capped={false}>
              {iv.items.map((it) => {
                const rv = it.revoke;
                const locked = rv.mode === "locked" || (rv.mode === "rows" && (!rv.key || rv.max < 1)) || (rv.mode === "role" && !rv.roleId);
                const src = INV_SOURCE[it.source] || "";
                const lockChip = locked && rv.lock && rv.lock !== src ? rv.lock : "";
                const st = stackAt.get(it.uid);
                return (
                  <li key={it.uid} className="py-2.5 flex items-center gap-3 min-w-0">
                    <InvThumb it={it} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="min-w-0 truncate text-[14px] font-bold">{it.name}</span>
                        {src && <StatusChip className="shrink-0">{src}</StatusChip>}
                        {it.status === "pending" && <StatusChip tone="warn" className="shrink-0">대기</StatusChip>}
                        {it.status === "missing" && <StatusChip tone="bad" className="shrink-0">확인 필요</StatusChip>}
                        {lockChip && <StatusChip className="shrink-0">{lockChip}</StatusChip>}
                      </div>
                      <p className="mt-1 text-[12px] text-[#8a8a8a] tabular-nums truncate">
                        {joinMeta([
                          itemTypeLabel(it.type || it.kind),
                          (it.count || 0) > 1 && `×${num(it.count)}`,
                          // 📌 지급 대기인 기간제는 만료가 아직 임시(역할을 준 시각부터 센다 — 2026-10-04 #127) — 날짜 대신 기간만
                          it.expiresAt ? (it.status === "pending" ? ((it.days || 0) > 0 ? `${num(it.days)}일` : "지급 대기") : `~ ${fmt(it.expiresAt)}`) : it.source === "season" ? "다음 시즌까지" : "무기한",
                          it.siteOnly && "사이트 보유",
                        ])}
                      </p>
                    </div>
                    {st && spendBtn(st)}
                    <Btn variant="secondary" size="sm" className="shrink-0 w-[64px]" disabled={locked || invBusy}
                      onClick={() => { setInvQty("1"); setInvRevoke(it); }}>
                      회수
                    </Btn>
                  </li>
                );
              })}
            </List>
          )}
        </>
      );
    }
    // 역할
    const rs = roleState && roleState.key === selectedId ? roleState : null;
    if (!rs || rs.loading) return <p className="py-10 text-center text-[13px] text-[#8a8a8a]">불러오는 중…</p>;
    if (rs.error) return <p className="py-10 text-center text-[13px] text-[#d01634]">{rs.error}</p>;
    if (!rs.present) return <p className="py-10 text-center text-[13px] text-[#8a8a8a]">서버에 없는 유저</p>;
    return (
      <List items={rs.roles} empty="역할 없음" capped={false}>
        {rs.roles.map((r) => {
          const locked = r.managed || r.rewardLevel != null;
          return (
            <li key={r.id} className="py-2.5 flex items-center gap-3 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: r.color }}></span>
              <span className="min-w-0 flex-1 truncate text-[14px] font-bold">{r.name}</span>
              {r.rewardLevel != null && <StatusChip className="shrink-0">레벨 보상 Lv.{r.rewardLevel}</StatusChip>}
              {r.managed && <StatusChip className="shrink-0">디스코드 관리</StatusChip>}
              {r.item && <StatusChip tone="info" className="shrink-0 max-w-[40%] truncate">보유 {r.item}</StatusChip>}
              <Btn variant="secondary" size="sm" className="shrink-0" disabled={locked || roleBusy} onClick={() => setRoleRevoke(r)}>회수</Btn>
            </li>
          );
        })}
      </List>
    );
  })();

  const noXpTitle = detail && !hasXp ? "XP 기록 없음" : undefined;
  const listNow = listKeyOf(look);

  return (
    <AdminPage section="운영" title="유저 조회">
      {/* 📌 2026-11-14 도구 줄 한 줄 — 검색(이름 · ID 로 거르기 · Enter, 지우면 전체 목록) · 거르기, 오른쪽 보기 알약(전체 N / 제재 중 N — 받은 보기만 수).
             📌 시안 2 — 정렬 글자 탭은 표 열 머리로(폰은 거르기 판 맨 위). 상세가 열려 목록이 좁아져도 한 줄(검색 칸이 줄어든다).
             모바일은 검색이 한 줄을 다 쓰고 그 아래 거르기 · 보기. 켠 거르기는 그 아래 검은 칩(누르면 끔) */}
      <Toolbar
        className="sm:flex-nowrap"
        right={
          <Segmented
            options={LIST_FILTERS.map((f) => ({ ...f, n: (totals.scope === scopeOf(look) ? totals[f.v as ListFilter] : null) ?? undefined }))}
            value={spFilter}
            onChange={(v) => { if (v !== spFilter) loadList({ ...look, filter: toFilter(v) }, 0); }}
          />
        }
      >
        <form onSubmit={(e) => { e.preventDefault(); loadList({ ...look, q: query.trim() }, 0); }} className="w-full sm:w-auto sm:flex-1 sm:min-w-[140px] sm:max-w-[280px]">
          <SearchInput
            value={query}
            onChange={(v) => {
              setQuery(v);
              if (!v.trim() && spQ) loadList({ ...look, q: "" }, 0);
            }}
            placeholder="이름 또는 디스코드 ID"
            className="sm:!w-full"
          />
        </form>
        <FilterButton count={lookCount} onClear={clearLook}>
          {!wide && (
            <FilterSection label="정렬">
              {LIST_SORTS.map((o) => (
                <ChoiceChip key={o.v} on={spSort === o.v} onClick={() => { if (o.v !== spSort) setLook({ sort: toSort(o.v) }); }}>{o.l}</ChoiceChip>
              ))}
            </FilterSection>
          )}
          <FilterSection label="등급">
            {TIER_OPTS.map((o) => (
              <ChoiceChip key={o.v} on={look.tiers.includes(o.v)} onClick={() => toggleTier(o.v)}>
                <span aria-hidden className="w-2 h-2 rounded-full shrink-0" style={{ background: tierPaint(o.t) }} />
                {o.l}
              </ChoiceChip>
            ))}
          </FilterSection>
          <FilterSection label="최근 활동">
            {ACT_OPTS.map((o) => (
              <ChoiceChip key={o.v} on={look.act === o.v} onClick={() => setLook({ act: look.act === o.v ? "" : o.v })}>{o.l}</ChoiceChip>
            ))}
          </FilterSection>
          <FilterSection label="패스">
            {PASS_OPTS.map((o) => (
              <ChoiceChip key={o.v} on={look.pass === o.v} onClick={() => setLook({ pass: look.pass === o.v ? "" : o.v })}>{o.l}</ChoiceChip>
            ))}
          </FilterSection>
        </FilterButton>
      </Toolbar>
      <ActiveFilters items={activeFilters} onClear={clearLook} className="-mt-1" />

      {list ? (
        <>
          {/* PC 는 표, 폰은 줄 카드(시안 — 이름 @계정 / Lv · XP · 빙옥, 오른쪽 최근 활동 + 상태 칩) */}
          <div className="hidden md:block">
            <DataTable
              columns={columns}
              rows={list.rows}
              rowKey={(r) => r.userId}
              onRowClick={pickRow}
              selectedKey={selectedId}
              empty={emptyText}
              sortState={{ key: SORT_COL[spSort], dir: "desc" }}
              onSortChange={(next) => {
                // 높은 순만 — 다른 열을 누르면 그 열로, 지금 열을 다시 누른 것(오름 · 기본으로 가는 차례)은 그대로 둔다
                const s = next ? COL_SORT[next.key] : null;
                if (s && s !== spSort) setLook({ sort: s });
              }}
            />
          </div>
          <div className="md:hidden">
            {list.rows.length === 0 ? (
              <EmptyRow>{emptyText}</EmptyRow>
            ) : (
              <div className="divide-y divide-[#ededed] border-y border-[#ededed]">
                {list.rows.map((r) => (
                  <button
                    key={r.userId}
                    type="button"
                    onClick={() => pickRow(r)}
                    className={`w-full flex items-center gap-3 px-1 py-2.5 text-left ${r.userId === selectedId ? "bg-[#f2f2f2]" : "active:bg-[#f7f7f7]"}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-1.5 min-w-0">
                        <span className="min-w-0 truncate text-[14px] font-black text-[#131313]">{nameOf(r)}</span>
                        {r.username && <span className="min-w-0 truncate text-[12px] font-bold text-[#8a8a8a]">@{r.username}</span>}
                      </span>
                      {!r.noXp && (
                        <span className="mt-0.5 flex items-center text-[12px] font-bold text-[#5a5a5a] tabular-nums whitespace-nowrap">
                          <LevelText level={r.level} />
                          <span className="ml-2 text-[#8a8a8a]">{num(r.xp)} XP</span>
                          <span className="ml-2 text-[#8a8a8a]">{num(r.point)} 빙옥</span>
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 max-w-[45%] flex flex-col items-end">
                      <span className="text-[12px] font-bold text-[#8a8a8a] tabular-nums">{relTime(r.activeAt, listAt)}</span>
                      <span className="mt-1 empty:hidden"><FlagChips r={r} at={listAt} /></span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {/* 불러온 수 / 전체 · 더 보기(50명씩) — 다른 목록을 읽는 동안은 잠근다 */}
          {list.rows.length > 0 && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <span className="text-[12px] font-bold text-[#8a8a8a] tabular-nums">{num(list.rows.length)} / {num(list.total)}</span>
              {list.hasMore && (
                <Btn variant="secondary" className="w-[116px]" disabled={listBusy || list.key !== listNow} onClick={() => loadList(look, list.page + 1)}>
                  더 보기
                </Btn>
              )}
            </div>
          )}
        </>
      ) : listBusy ? (
        <p className="py-10 text-center text-[13px] text-[#8a8a8a]">불러오는 중…</p>
      ) : (
        <div className="py-10 text-center">
          <Btn variant="secondary" size="sm" onClick={() => loadList(look, 0)}>다시 시도</Btn>
        </div>
      )}

      {/* 📌 상세 칸 아래 동작 줄(footer) — 칸이 열릴 때부터 늘 있다(상세를 읽는 동안은 잠금만). 다 읽은 뒤 줄이 생기며 본문 높이가 바뀌지 않게.
             단추 셋(지급 · 알림 · 제재) — 모바일은 폭을 나눠 갖고, PC 는 글자 폭. 잠금은 예전 단추 그대로(XP 기록 없음이면 지급),
             📌 2026-11-14 제재는 XP 기록이 없어도 연다(경고 · 타임아웃 · 추방 · 차단 — 예전 두 가지만 창 안에서 잠근다) */}
      <DetailPane
        open={!!selectedId}
        onClose={closeUser}
        width={560}
        nav={nav}
        // 📌 2026-11-14 머리는 이름 · 「@계정 이름  디스코드 ID」만(예전 머리 칩 — XP 기록 없음 · 역할 맞춤 대기 · 음성 XP 정지 · XP 중단 — 은 카드 옆 줄로 옮겼다)
        title={paneTitle}
        sub={
          <span className="tabular-nums">
            {paneUsername && <span className="mr-2">@{paneUsername}</span>}
            <span>{selectedId}</span>
          </span>
        }
        footer={selectedId ? (
          <div className={FOOT_ROW}>
            <Btn variant="secondary" className={FOOT_BTN} disabled={!hasXp} title={noXpTitle} onClick={() => setAct("give")}>지급</Btn>
            <Btn variant="secondary" className={FOOT_BTN} disabled={!detail} onClick={() => setAct("notice")}>알림</Btn>
            <Btn variant="secondary" className={FOOT_BTN} disabled={!detail} onClick={() => setAct("sanction")}>제재</Btn>
          </div>
        ) : undefined}
      >
        {detailErr ? (
          <div className="py-10 text-center">
            <p className="text-[13px] text-[#d01634]">{detailErr}</p>
            <Btn variant="secondary" size="sm" className="mt-3" onClick={() => selectedId && openUser(selectedId)}>다시 시도</Btn>
          </div>
        ) : !detail ? (
          <p className="py-10 text-center text-[13px] text-[#8a8a8a]">불러오는 중…</p>
        ) : (
          <>
            {/* 📌 2026-11-14 맨 위(시안) — 왼쪽 실제 프로필 카드(PC 200 · 폰 140 폭, FitBox 로 줄인다 — 칸 크기를 먼저 잡아 사진이 늦게 와도 밀리지 않는다),
                   오른쪽 카드에 없는 정보만 이름 · 값 줄로. 디스코드 줄에 타임아웃 · 차단 [해제], 제재 줄에 음성 XP 정지 · XP 중단(경고 횟수는 제재 기록 최근 20 안) */}
            <div className="flex items-start gap-4 md:gap-5">
              {who && profile && (
                <div className="relative shrink-0 w-[140px] h-[218px] md:w-[200px] md:h-[312px]">
                  <FitBox pad={isOutSkin(profile.cardSkin) ? 0.9 : 1} max={1}>
                    <ProfileCardPreview who={who} skin={profile.cardSkin || ""} scene={profile.cardScene || ""} bar={profile.cardBar || ""} frame={profile.avatarFrame || ""} cardIcons={profile.cardIcons} />
                  </FitBox>
                </div>
              )}
              <div className="min-w-0 flex-1">
                <Kv k="디스코드">
                  <span className="inline-flex flex-wrap items-center justify-end gap-1">
                    {banned ? (
                      <>
                        <StatusChip tone="bad">차단됨</StatusChip>
                        {liftBtn("ban")}
                      </>
                    ) : timeoutTil ? (
                      <>
                        <StatusChip tone="bad">타임아웃 ~{fmtMd(timeoutTil)}</StatusChip>
                        {liftBtn("timeout")}
                      </>
                    ) : !ds || ds.unknown ? (
                      <StatusChip>확인 불가</StatusChip>
                    ) : (
                      <StatusChip tone={ds.present ? "ok" : "neutral"}>{ds.present ? "서버에 있음" : "서버에 없음"}</StatusChip>
                    )}
                    {u?.needsRoleSync && <StatusChip tone="warn">역할 맞춤 대기</StatusChip>}
                  </span>
                </Kv>
                <Kv k="제재" sub={sanChips.length && warnCount > 0 ? `경고 ${warnCount}회` : undefined}>
                  {sanChips.length ? (
                    <span className="inline-flex flex-wrap items-center justify-end gap-1">{sanChips}</span>
                  ) : warnCount > 0 ? (
                    `경고 ${warnCount}회`
                  ) : (
                    <span className="text-[#a3a3a3]">없음</span>
                  )}
                </Kv>
                {u ? (
                  <>
                    <Kv k="빙옥">{num(u.point)}</Kv>
                    <Kv k="강화" sub={`음성 ${u.voiceEnhance}`}>채팅 {u.chatEnhance}</Kv>
                    <Kv k="패스" sub={u.pass.current ? `${u.pass.season >= 3 ? "패스 경험치" : "시즌 XP"} ${num(u.pass.seasonXp)}` : undefined}>{passText}</Kv>
                    <Kv k="출석" sub={`연속 ${u.attendStreak} 최고 ${u.attendBestStreak}`}>{num(u.attendCount)}일</Kv>
                    <Kv k="마지막 출석">{mdOfDate(u.lastAttendDate)}</Kv>
                  </>
                ) : (
                  <Kv k="XP"><span className="text-[#a3a3a3]">기록 없음</span></Kv>
                )}
                {detail.seasons.length > 0 && (
                  <Kv k="시즌 순위">
                    <span className="inline-flex flex-wrap items-center justify-end gap-1">
                      {detail.seasons.map((s) => (
                        <StatusChip key={s.season} tone="ink">시즌 {s.season} {s.rank}위</StatusChip>
                      ))}
                    </span>
                  </Kv>
                )}
              </div>
            </div>

            {/* 📌 2026-11-14 탭 한 줄 — 밑줄 탭(시안 「내역 인벤토리 N 역할 N 쿠폰 N 알림함 N」). 굵기가 같고 개수 자리는 2자리를 늘 잡아(slot) 골라도 · 늦게 떠도 밀리지 않는다.
                   칸을 내려도 탭은 위에 붙는다 */}
            <div className="sticky top-0 z-[1] -mx-5 px-5 pt-4 bg-white">
              <UnderlineTabs
                tabs={TABS.map((t): UnderlineTab => ({ id: t.id, l: t.l, n: counts[t.id], slot: t.slot }))}
                dense
                value={tab}
                onChange={(id) => { if (isTabId(id)) setTab(id); }}
              />
            </div>
            <div className="pt-2">{tabBody}</div>
          </>
        )}
      </DetailPane>

      <ConfirmDialog
        open={!!roleRevoke}
        danger
        title="역할 회수"
        confirmLabel="회수"
        busy={roleBusy}
        onCancel={() => setRoleRevoke(null)}
        onConfirm={revokeRole}
        body={roleRevoke ? (
          <>
            <p className="font-bold text-[#131313] break-keep">{detail?.user?.displayName || detail?.user?.username || selectedId}</p>
            <p className="mt-1 break-keep">{roleRevoke.name}</p>
          </>
        ) : null}
      />
      <ConfirmDialog
        open={!!invRevoke}
        danger
        title="아이템 회수"
        confirmLabel="회수"
        busy={invBusy}
        onCancel={() => setInvRevoke(null)}
        onConfirm={revokeInv}
        body={invRevoke ? (() => {
          const rv = invRevoke.revoke;
          if (rv.mode === "role") {
            return (
              <>
                <p className="font-bold text-[#131313] break-keep">{invRevoke.name}</p>
                <p className="mt-1">디스코드 역할</p>
              </>
            );
          }
          // 고른 수량만큼 회수 순서(units) 앞에서부터 센다 — 서버도 같은 순서로 고른다
          const picked = rv.units.slice(0, revokeQty(rv));
          const parts = UNIT_SRC.map((g) => ({ l: g.l, n: picked.filter((x) => x.src === g.src).length })).filter((g) => g.n > 0);
          const xp = picked.reduce((s, x) => s + x.xp, 0);
          const point = picked.reduce((s, x) => s + x.point, 0);
          const claw = picked.reduce((s, x) => s + x.clawXp, 0);
          return (
            <>
              <p className="font-bold text-[#131313] break-keep">{invRevoke.name}</p>
              {rv.stack && (
                <Inline className="mt-3">
                  <input type="number" min={1} max={rv.max} value={invQty} disabled={invBusy} aria-label="수량"
                    onChange={(e) => setInvQty(e.target.value === "" ? "" : String(Math.min(Math.max(1, rv.max), Math.max(1, Math.trunc(Number(e.target.value)) || 1))))}
                    onBlur={() => setInvQty(String(revokeQty(rv)))} className={numClass} />
                  <span className="tabular-nums">/ {num(rv.max)}</span>
                </Inline>
              )}
              {parts.length > 0 && <p className="mt-2 tabular-nums">{joinMeta(parts.map((g) => `${g.l} ${num(g.n)}`))}</p>}
              {(xp > 0 || point > 0) && (
                <p className="mt-1 font-bold text-[#131313] tabular-nums">환불 {joinMeta([xp > 0 && `${num(xp)} XP`, point > 0 && `${num(point)} 빙옥`])}</p>
              )}
              {claw > 0 && <p className="mt-1 font-bold text-[#131313] tabular-nums">캐시백 회수 {num(claw)} XP</p>}
              {rv.tool > 0 && <p className="mt-1 text-[#8a8a8a] tabular-nums">역할 이전 {num(rv.tool)}건 제외</p>}
            </>
          );
        })() : null}
      />

      {act === "give" && selectedId && u && (
        <GrantSheet fixed={{ userId: selectedId, name: paneTitle, xp: u.xp || 0, point: u.point || 0 }} toast={toast} onClose={() => setAct(null)} onDone={() => afterWrite(selectedId)} />
      )}

      {act === "sanction" && selectedId && detail && (
        <SanctionSheet fixed={{ userId: selectedId, name: paneTitle, username: paneUsername }} toast={toast} onClose={() => setAct(null)} onDone={refreshDetail}
          now={{ hasXp, voiceOff: u?.voiceXpOff ? { at: u.voiceXpOffAt || null, by: u.voiceXpOffBy || "" } : null, xpStop: u?.xpStop || null, discord: ds, mod: detail.mod || [], at: detailAt }} />
      )}
      <LiftDialog lift={lift} onClose={() => setLift(null)} toast={toast} onDone={(l) => refreshDetail(l.userId)} />

      {act === "notice" && selectedId && (
        <NoticeSheet fixed={{ userId: selectedId, name: paneTitle, username: paneUsername }} toast={toast} onClose={() => setAct(null)} onDone={() => refreshDetail(selectedId)} />
      )}
      {toastEl}
    </AdminPage>
  );
}
