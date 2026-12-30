"use client";

// ⚠ 시즌 2 까지 본 사이트에 보이는 예전 인벤토리 창 — 2026-12-25 운영자 "인벤 · 패스 · 강화 · 업적 · 출석 바뀐 거는 시즌 3때 공개". 그때 본 사이트 코드(6ce9dff) 그대로다.
//    고칠 일이 있으면 새 창을 고친다. 2027-01-01 0시부터는 아무도 쓰지 않는다(스위치 app/components/useSeason3Look.js) — 시즌 3 이 열린 뒤 지워도 된다

import { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from "react";
import { fitScale } from "@/lib/windowFit";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useSession } from "next-auth/react";
import { itemTypeLabel, itemTypeColor } from "@/lib/items";
import { splitItemName } from "@/lib/itemName";
import { resolveCategory, shortNameOf } from "@/lib/itemCategory";
import { playTone, playRelicSfx } from "@/lib/sfx";
import ItemIcon from "./ItemIcon";
import TierEmblem from "./TierEmblem";
import AvatarFrame from "./AvatarFrame";
import { SceneBack, barStyleOfKey, GhostTrailBar, CloverVineBar, EcBar, EcGemBar, EcOrbitBar, EcBandBar, EcVeinBar, EcMeteorBar, EcWakeBar, EcGoldBar, EcAuroraBar, EcIceBar, EcCrimsonBar } from "./SceneBack";
import { sceneMetaOf } from "@/lib/cardScenes";
import { VOICE_TIERS } from "@/lib/voiceTiers";
import { ICON_PATHS } from "./Icons";
import { PopShell } from "./PopShell";
import { usePresence, useFocusTrap } from "./usePresence";
import { toast, toastKindOf } from "./Toast";
import { artOfSkin, artOfScene, artOfBar, artOfFrame } from "@/lib/cosmeticArt";
import { useAdminView } from "./AdminView";
import { rarityOf, rarityRank, RARITIES } from "@/lib/rarity";
import { nickOf } from "@/lib/nick";
import { RELIC_KEY, RELIC_NAME, RELIC_COLOR, normPick, normCloset, relicOut, relicIconOf } from "@/lib/relic/meta";
import { PETS, PET_OF, PET_NONE, petArtOf, petInfoOf } from "@/lib/pets";
import { PETS_ON, ACHIEVEMENTS_LIVE } from "@/lib/wip";
import { CARD_ICON_KINDS, ICON_PACKS, ICON_PACK_OF, cardIconArtOf, sameCardIcons } from "@/lib/cardIcons";
const MYTH_BARS = { ecGold: EcGoldBar, ecAurora: EcAuroraBar, ecIce: EcIceBar, ecCrimson: EcCrimsonBar }; // 신화의 새해(2026-12-25)
const RARITY_TOP = RARITIES.length; // 등급 보상 — 모든 희귀도보다 앞
import {
  SKIN_OF, SKIN_NONE, FRAME_OF, SCENE_OF, BAR_OF, BARS, shownBarOf, SKIN_RANK_ALL, FRAME_ALL,
  MAX_BADGES, badgeSlotsOf, badgeOrderOf, firstEmptySlot, pickSlot, nextEmptySlot, putBadgeAt, takeBadgeAt,
  AUTO_SCOPE, scopeLabelOfKeys, scopeLabelOfKind, describeEffect, SKINS, SCENES, FRAMES,
} from "@/lib/itemEffects";
import { isOutSkin } from "@/lib/cardSkins/outKeys";

// 📌 장착 판 미리보기의 카드 테두리 · 카드 배경 그림(SkinFrame → lib/cardSkins, 그림 코드가 크다) — 꾸미기 탭을 열 때만 받는다(ARCTIC 목록 화면 짐을 늘리지 않게)
const PetRoom = () => null; // 펫은 이 창이 보이는 동안(시즌 2 본 사이트) 꺼져 있다(lib/wip PETS_ON)
const SkinFrame = dynamic(() => import("./SkinFrame"), { ssr: false });
// 📌 유물 「사건의 지평선」(2026-11-02) — 캔버스 그림 · 꾸미기 창 · 칸 그림은 따로 실어 온다(그림 코드가 크다). 한 묶음: 입으면 카드 배경 · 테두리 · 레벨바 · 프로필 테두리를 통째로
const RelicLayers = dynamic(() => import("./RelicLayers"), { ssr: false });
const RelicWindow = dynamic(() => import("./RelicWindow"), { ssr: false });
const RelicThumb = dynamic(() => import("./RelicThumb"), { ssr: false });
const RelicIcon = dynamic(() => import("./RelicIcon"), { ssr: false, loading: () => <span aria-hidden className="block w-6 h-6"></span> });

// 📌 인벤토리 — 레벨 대시보드의 가방 팝업을 내 정보 · ARCTIC 에서도 그 자리에 띄운다 (다른 화면으로 넘기지 않는다)

// 📌 인벤토리 분류 — 아이템 등록의 유형(type)이 기준이다.
//    탭 순서는 이 표를 따른다 (실제로 가진 분류만 만든다 — 빈 탭을 띄우지 않는다)
export const INV_GROUPS = [
  { id: "role", label: "역할" },
  { id: "perk", label: "권한" },
  { id: "item", label: "아이템" },
  { id: "cosmetic", label: "꾸미기" },
  { id: "pet", label: "펫" }, // 2026-11-07 운영자 "인벤토리의 펫 착용 탭도 있어야 해" — 펫 아이템(효과 pet)은 여기서 착용한다
  { id: "physical", label: "실물" },
];
export const INV_GROUP_ORDER = Object.fromEntries(INV_GROUPS.map((g, i) => [g.id, i]));

// 인벤토리 행의 보조 한 줄 — 설명이 있으면 그것, 없으면 유형 + 조건
export const invSubLabel = (it) => {
  if (it.description) return it.description;
  const base = it.source === "level" ? "레벨 보상" : itemTypeLabel(it.type || it.kind);
  if (it.source === "level") return it.rewardLevel != null ? `${base} · Lv.${it.rewardLevel} 도달` : base;
  if (it.source === "pass") return `${base} · 시즌 패스`;
  if (it.source === "event") return `${base} · 이벤트 패스`;
  if (it.source === "goedam") return `${base} · 괴담회`;
  if (it.source === "invite") return `${base} · 친구 초대`;
  if (it.source === "explore") return `${base} · 항해`;
  if (it.source === "grant") return `${base} · 운영진 지급`;
  if (it.source === "season") return `${base} · 시즌 ${it.seasonNo} 보상`;
  // 2026-10-24 서버 부스터 — 부스팅 중인 동안 가진 부스터 혜택 아이템(lib/inventory.js (C))
  if (it.source === "booster") return `${base} · 서버 부스터`;
  if (it.days > 0) return `${base} · ${it.days}일 이용권`;
  return base;
};

// 📌 자리 번호 말고 id 로 찾는다 — 분류가 늘면 번호가 밀린다
const invGroup = (id) => INV_GROUPS.find((g) => g.id === id);
export const invGroupOf = (it) => {
  if (it.source === "level") return invGroup("item"); // 등급 · 레벨 보상은 「아이템」 탭 맨 앞(2026-12-28 운영자 "탭 없애" — 따로 탭을 두지 않는다)
  if (it.petKey) return invGroup("pet"); // 유형은 꾸미기여도 펫은 「펫」 탭으로
  return invGroup(it.type || it.kind) || invGroup("item");
};
// 꾸미기 탭에 드는 칸(유형 꾸미기 — 시즌 등급 테두리 · 등급 카드 테두리 칸도 꾸미기). 다른 탭 상세의 「꾸미기에서 보기」가 이걸로 가른다
const isLookRow = (it) => invGroupOf(it).id === "cosmetic";

// 가진 항목으로 탭을 만든다 — 전체 · 유형별(INV_GROUPS 순) · 기간제. 하나도 없으면 [] (탭 없이 빈 가방)
export const buildInvGroups = (invAll) => {
  if (!invAll || invAll.length === 0) return [];
  const byId = new Map();
  for (const it of invAll) {
    const g = invGroupOf(it);
    if (!byId.has(g.id)) byId.set(g.id, { ...g, items: [] });
    byId.get(g.id).items.push(it);
  }
  // 탭 순서는 유형 표(INV_GROUPS) 순 — 어떤 것을 먼저 샀든 자리가 바뀌지 않는다
  const groups = [...byId.values()].sort((a, b) => (INV_GROUP_ORDER[a.id] ?? 99) - (INV_GROUP_ORDER[b.id] ?? 99));
  // 기간제는 유형과 겹쳐도 따로 모아 본다 — 언제 끝나는지 한눈에 보려는 사람이 많다
  const timed = invAll.filter((it) => it.expiresAt);
  return [{ id: "all", label: "전체", items: invAll }, ...groups, ...(timed.length ? [{ id: "timed", label: "기간제", items: timed }] : [])];
};

// 📌 정렬 — 기본(상점 관리에서 정한 순서, 서버가 준 순서 — 꾸미기 탭은 종류별로 묶음: sortCosmeticByKind) · 최신순(받은 날) · 만료 임박(기간제 먼저).
//    등급 · 레벨 보상은 어느 정렬에서든 맨 앞(받은 날이 없는 항목이라 뒤로 밀리지 않게). 날짜가 없는 것은 기본 순서로 뒤에.
//    📌 2026-10-17 「희귀도순」 — 높은 등급(lib/rarity — 유물 … 일반) 먼저, 같은 등급은 기본 순서. 안 고른 것("")은 일반
export const INV_SORTS = [
  { v: "default", l: "기본" },
  { v: "recent", l: "최신순" },
  { v: "expiry", l: "만료 임박" },
  { v: "rarity", l: "희귀도순" },
];
const INV_SORT_KEY = "iglooInvSort";
export const sortInvRows = (rows, sort) => {
  if (sort !== "recent" && sort !== "expiry" && sort !== "rarity") return rows;
  const t = (v) => (v ? new Date(v).getTime() : NaN);
  return rows
    .map((it, i) => ({ it, i }))
    .sort((a, b) => {
      const la = a.it.source === "level" ? 0 : 1;
      const lb = b.it.source === "level" ? 0 : 1;
      if (la !== lb) return la - lb;
      if (la === 0) return a.i - b.i;
      if (sort === "rarity") {
        // 등급 보상(희귀도 없음)은 유물보다 앞 — 레벨 보상은 위에서 이미 맨 앞
        const rk = (x) => (x.rarity == null && x.source === "season" ? RARITY_TOP : rarityRank(x.rarity));
        const d = rk(b.it) - rk(a.it);
        if (d) return d;
      } else if (sort === "recent") {
        const ta = t(a.it.acquiredAt), tb = t(b.it.acquiredAt);
        if (Number.isFinite(ta) !== Number.isFinite(tb)) return Number.isFinite(ta) ? -1 : 1;
        if (Number.isFinite(ta) && ta !== tb) return tb - ta;
      } else {
        const ta = t(a.it.expiresAt), tb = t(b.it.expiresAt);
        if (Number.isFinite(ta) !== Number.isFinite(tb)) return Number.isFinite(ta) ? -1 : 1;
        if (Number.isFinite(ta) && ta !== tb) return ta - tb;
      }
      return a.i - b.i;
    })
    .map((x) => x.it);
};

// 📌 아이템 아이콘은 공용 ItemIcon(app/components/ItemIcon) 이 그린다 — 이미지 > 프리셋 SVG > 이모지 > 유형 기본.
//    레벨 보상(source "level")은 유형 대신 "level" 을 넘겨 메달이 나오게 한다.
export const invIconType = (it) => (it.source === "level" ? "level" : it.type || it.kind || "item");

// 📌 등급 보상(아이언 · 브론즈 …) — 지급 레벨이 등급 시작 레벨과 같으면 그 등급의 엠블럼 · 색으로 그린다(메달 대신)
export const invTierOf = (it) => (it?.source === "level" && it.rewardLevel != null ? VOICE_TIERS.find((t) => t.min === it.rewardLevel) || null : null);
// 칸 · 상세의 아이콘 — 등급 보상은 엠블럼, 나머지는 공용 ItemIcon
// 📌 카드 단추 아이콘(2026-12-17 운영자 C안 — lib/cardIcons) 그림 조각 — 기본 선 아이콘(대시보드 카드 단추와 같은 모양) · 도트 그림(또렷하게)
function LineIcon({ kind, px, className = "text-white/60" }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={`block shrink-0 ${className}`} style={{ width: px, height: px }} fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d={ICON_PATHS[kind] || ICON_PATHS.bag} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function PixIcon({ pack, kind, px }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={cardIconArtOf(pack, kind)} alt="" draggable={false} className="block shrink-0" style={{ width: px, height: px, imageRendering: "pixelated" }} />;
}
const InvIcon = ({ it, size, color, dim }) => {
  if (it?.relicKey && !it.icon) return <RelicThumb pick={null} w={Math.round(size * 0.62)} />; // 유물 — 아이콘이 없으면 작은 카드 한 장(아이콘은 art:relic-horizon — 움직이는 도트)
  const tier = invTierOf(it);
  if (tier) return <TierEmblem tier={tier} size={Math.round(size * 1.15)} muted={dim} />;
  return <ItemIcon icon={it.icon} imageUrl={it.imageUrl} type={invIconType(it)} size={size} color={color} dim={dim} />;
};

// 색 — 등록된 색 > 유형 기본색 (lib/items.js). 레벨 보상은 서버가 분홍을 실어 보낸다.
//    잉크 패널 위라 너무 어두운 색(기프트카드 기본 #131313 등)은 밝은 회색으로 바꿔 칸 테두리가 보이게 한다
export const invAccentOf = (it) => {
  const c = invTierOf(it)?.c || it.color || itemTypeColor(it.type || it.kind);
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  if (!m) return c;
  const lum = (parseInt(m[1], 16) * 0.299 + parseInt(m[2], 16) * 0.587 + parseInt(m[3], 16) * 0.114) / 255;
  return lum < 0.18 ? "#d4d4d4" : c;
};
// 기간제 — 역할 기간제는 봇이 역할을 준 때부터 센다(2026-10-04). 아직 지급 대기(provisional)면 만료가 정해지지 않아 남은 기간을 세지 않는다
const ddayOf = (it) =>
  it.expiresAt && !it.provisional ? Math.max(0, Math.ceil((new Date(it.expiresAt).getTime() - Date.now()) / 86400000)) : null;
const untilOf = (it) =>
  it.expiresAt
    ? new Date(it.expiresAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })
    : "";

// 칸 이름 아래 상태 · 기간 줄이 있는 항목 (지급 대기 · 확인 필요 · 기간제 · 여러 개 묶음)
//    📌 ×N — 1개 단위 상품 · 소모품 묶음(서버 my-items 의 count). 2026-10-25 운영자 "인벤토리 오른 아래에 몇 개인지 적어" — 이 줄이 아니라 칸 오른쪽 아래에(1개여도)
const hasSlotStatus = (it) => it.status === "pending" || it.status === "missing" || !!it.expiresAt;

// 📌 2026-10-11 「다듬은 잉크 판」(운영자 "다듬으니까 좋네") — 칸 · 상세 이름은 유형 머리말(카드 테두리 · 배지 …)을 뗀 이름.
//    유형은 탭 · 상세의 유형 글자(invKindOf)가 알려 준다. 떼고 남는 글자가 없으면 원래 이름 그대로. title(마우스 올림)은 원래 이름
//    📌 2026-10-17 분류는 따로(lib/itemCategory.js 「자동 + 바꾸기」) — 서버(lib/inventory.js)가 칸마다 shortName(이름) · categoryLabel(유형 글자)을 싣는다.
//       그 칸이 없는 칸(옛 응답 · 이름만 넘기는 배지 창)만 예전처럼 이름 머리말을 뗀다(lib/itemName.js splitItemName — 「카드 스킨 · 」도 「카드 테두리 · 」도 카드 테두리)
export const invShortName = (it) => (typeof it?.shortName === "string" && it.shortName) || splitItemName(it?.name).short;
// 📌 「꾸미기」 안 고르기(위 탭은 지금 개수로 고정 — 2026-10-11 "고정 시키고 그 내부에서 고르는 게 나아") — 가진 종류만 칩으로.
//    2026-10-15 「카드 스킨」은 묶음 이름 → 카드 배경(sceneKey) · 카드 테두리(skinKey — 예전 카드 스킨 전부) · 프로필 테두리(frameKey — 예전 아바타 테두리)
export const COSMETIC_KINDS = [
  { id: "relic", label: "유물" }, // 2026-12-17 꾸미기 창 정리 — 유물은 자기 종류에만(예전엔 카드 배경 · 테두리 · 레벨바 · 프로필 테두리 · 아이콘 목록마다 맨 앞에 끼었다)
  { id: "scene", label: "카드 배경" },
  { id: "skin", label: "카드 테두리" },
  { id: "bar", label: "레벨바" }, // 2026-10-31 카드 배경에서 떼어 따로 끼운다
  { id: "frame", label: "프로필 테두리" },
  { id: "icon", label: "아이콘" }, // 2026-11-13 카드 단추 아이콘 — 2026-12-17 아이콘 팩(iconKey) 아이템
  { id: "badge", label: "배지" },
  { id: "etc", label: "기타" },
];
// 한 아이템이 여러 종류일 수 있다(카드 배경 + 카드 테두리 한 아이템) — 칩 · 장착 칸은 어느 쪽으로 걸러도 그 아이템이 보이게 종류 목록으로 본다
export const cosmeticKindsOf = (it) => {
  if (it.relicKey) return ["relic", ...(it.badgeId ? ["badge"] : [])]; // 유물 — 한 묶음이라 「유물」 종류 하나(2026-12-17 정리 — 한 종류 = 한 목록). 배지로도 달리면(11/2) 배지 목록에도
  const out = [];
  if (it.sceneKey) out.push("scene");
  if (it.skinKey || it.skinKeys?.length) out.push("skin");
  if (it.barKey) out.push("bar");
  if (it.frameKey || it.frameKeys?.length) out.push("frame");
  if (it.iconKey) out.push("icon");
  if (it.badgeId) out.push("badge");
  return out.length ? out : ["etc"];
};
export const cosmeticKindOf = (it) => cosmeticKindsOf(it)[0];
// 📌 2026-10-23 꾸미기 「기본」은 종류별로 묶는다(운영자 "너무 뒤죽박죽") — 칩 순서(카드 배경 → 카드 테두리 → 프로필 테두리 → 배지 → 기타),
//    같은 종류 안은 기본 순서(상점 관리 순서 — 같은 시즌 · 이벤트끼리 붙음). 두 종류를 가진 아이템은 앞 종류로. 등급 · 레벨 보상은 그대로 맨 앞
const COSMETIC_POS = Object.fromEntries(COSMETIC_KINDS.map((k, i) => [k.id, i]));
export const sortCosmeticByKind = (rows) =>
  rows
    .map((it, i) => ({ it, i }))
    .sort((a, b) => {
      const la = a.it.source === "level" ? 0 : 1;
      const lb = b.it.source === "level" ? 0 : 1;
      if (la !== lb) return la - lb;
      if (la === 0) return a.i - b.i;
      return COSMETIC_POS[cosmeticKindOf(a.it)] - COSMETIC_POS[cosmeticKindOf(b.it)] || a.i - b.i;
    })
    .map((x) => x.it);
// 📌 2026-10-18 꾸미기는 「효과」 대신 「적용 범위」(운영자 "효과라는 건 약간 이상하잖아") — 서버(lib/inventory)가 칸마다 isCosmetic · scopeLabel
//    (관리자가 고른 범위 > 종류마다 자동 — lib/itemEffects AUTO_SCOPE)을 싣는다. 그 칸이 없는 칸(옛 응답)만 꾸미기 키로 자동 값. 꾸미기가 아니면 ""
const SCOPE_KIND = { scene: "cardScene", skin: "cardSkin", bar: "cardBar", frame: "avatarFrame", badge: "profileBadge" };
export const invScopeOf = (it) => {
  if (!it) return "";
  if (typeof it.isCosmetic === "boolean") return it.isCosmetic ? it.scopeLabel || "" : "";
  return scopeLabelOfKeys((it.relicKey ? ["scene", "skin", "bar", "frame"] : cosmeticKindsOf(it)).flatMap((k) => AUTO_SCOPE[SCOPE_KIND[k]]?.keys || []));
};
// 보일 효과 줄 — 서버 줄 그대로. 옛 응답(isCosmetic 없음)만 예전 꾸미기 문장(「카드 테두리 · 골드」 …)을 뺀다(적용 범위 줄이 대신 — 같은 말이 두 번 보이지 않게).
//    예전 문장은 lib/itemEffects describeEffect 와 같은 식(레벨 페이지 FX_COSMETIC_LINES 와 같은 표) — 처음 쓸 때 한 번 만든다
let OLD_COSMETIC_LINES = null;
const oldCosmeticLine = (l) => {
  OLD_COSMETIC_LINES ??= new Set([
    ...["profileBadge", "cardSkin", "cardScene", "cardBar", "avatarFrame"].map((on) => describeEffect({ on })),
    ...BARS.map((b) => describeEffect({ on: "cardBar", bar: b.v })),
    ...SKINS.map((s) => describeEffect({ on: "cardSkin", skin: s.v })),
    ...SCENES.map((s) => describeEffect({ on: "cardScene", scene: s.v })),
    ...FRAMES.map((f) => describeEffect({ on: "avatarFrame", frame: f.v })),
    describeEffect({ on: "avatarFrame", frame: FRAME_ALL }),
  ]);
  return OLD_COSMETIC_LINES.has(l);
};
export const invEffectLinesOf = (it) => {
  const lines = Array.isArray(it?.effectLines) ? it.effectLines.filter(Boolean) : [];
  return typeof it?.isCosmetic === "boolean" || it?.effectCustom ? lines : lines.filter((l) => !oldCosmeticLine(l));
};
// 상세 이름 위 유형 글자 — 서버가 정한 분류(categoryLabel — 직접 정한 분류 > 옛 이름 머리말 > 자동, 등급 · 레벨 보상은 「등급 보상」 · 「레벨 보상」)
//    📌 그 칸이 없는 칸(옛 응답)만 예전 차례 — 꾸미기 키 → 이름 머리말 → 유형 이름.
//       효과 키가 없는 꾸미기(효과 없이 이름 · 아이콘만 온다)는 뗀 머리말로 — 머리말을 떼고 「꾸미기」만 남아 무엇인지 모르게 되지 않게
export const invKindOf = (it) => {
  if (typeof it.categoryLabel === "string" && it.categoryLabel) return it.categoryLabel;
  if (it.source === "level") return invTierOf(it) ? "등급 보상" : "레벨 보상";
  if (it.petKey) return "펫";
  if (it.sceneKey) return "카드 배경";
  if (it.skinKey || it.skinKeys?.length) return "카드 테두리";
  if (it.barKey) return "레벨바";
  if (it.frameKey || it.frameKeys?.length) return "프로필 테두리";
  if (it.badgeId) return "프로필 배지";
  const head = (it.type || it.kind) === "cosmetic" ? splitItemName(it.name).kind : "";
  return head || itemTypeLabel(it.type || it.kind);
};

// 📌 2026-11-14 인벤토리 움직임(운영자 "애니메이션 넣을 곳 · UI 개선 다 고쳐") — 가방이 열려 있는 동안 싣는다. 움직임 줄이기면 전부 꺼진다
//    inv-worn-in: 착용 꺾쇠가 바깥에서 안으로 두 칸 계단으로 조여 든다(도트 결) · inv-drop: 정렬 · 종류 목록 판 · inv-card-out: 무대 카드 갈아 끼울 때 옛 카드가 걷힌다
const INV_CSS = `
@keyframes invWornIn { from { translate: var(--wx) var(--wy); } }
.inv-worn-in { animation: invWornIn .16s steps(2, end) both; }
@keyframes invDrop { from { opacity: 0; transform: translateY(-4px); } }
.inv-drop { animation: invDrop .12s ease-out both; }
@keyframes invCardOut { to { opacity: 0; } }
.inv-card-out { animation: invCardOut .18s ease-out forwards; }
@media (prefers-reduced-motion: reduce) { .inv-worn-in, .inv-drop, .inv-card-out { animation: none; } .inv-card-out { display: none; } }
`;
const motionOff = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
// 처음 그릴 때(창이 열릴 때)는 가만히, 그 뒤에 새로 생긴 것만 움직인다 — 붙은 순간의 값을 쥐고 있다가 다시 그려도 클래스가 새로 붙지 않게
const useBornAnim = (on) => useState(!!on)[0];
// 칸이 처음 그려진 뒤인지 — 칸 안에서 새로 생기는 표시(착용 꺾쇠 · 배지 칸 그림)에 넘긴다
const useMountedRef = () => {
  const r = useRef(false);
  useEffect(() => { r.current = true; }, []);
  return r;
};

// 📌 인벤토리 탭 — 밑줄 탭(2026-10-11 운영자 "밑줄로 기~": 알약 대신 글자만, 고른 탭에 흰 밑줄 · 번호 없음). 다른 창(시즌 패스 …)은 PopTab 알약 그대로.
//    밑줄은 탭 줄 아래 선(PopShell 탭 줄 border-b)에 닿게 — 탭 줄 위아래 여백(py-4)만큼 늘려 둔다(-my-4 · h-16). 고른 탭도 굵기가 같아 글자 폭이 안 바뀐다
//    📌 탭 줄(PopShell)에 tablist 가 없어 role="tab" 대신 눌림 단추(aria-pressed — 정렬 · 칩과 같은 결). 키보드 포커스는 글자 둘레 테(밑줄 그림자를 안 덮게)
//    📌 2026-11-14 밑줄은 탭마다 그리지 않고 한 줄(InvTabLine)이 고른 탭 아래로 미끄러져 간다 — 탭 글자 자리 · 크기 · 굵기는 그대로
const InvTab = ({ on, onClick, label }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    // 📌 PC 는 큰 창(1100)에 맞춰 키운다 — 16px · 사이 24 · 줄 높이 72(2026-10-17 운영자 "탭줄도 키워봐"). 폰은 그대로
    //    폰은 줄이 접히므로(PopShell tabsWrap) 음수 여백 없이 높이 44 — 줄마다 밑줄이 제자리에
    className={`group shrink-0 sm:-my-4 fold:-my-2 mr-3.5 sm:mr-6 h-11 sm:h-[72px] fold:h-14 inline-flex items-center text-[13px] sm:text-[16px] font-extrabold whitespace-nowrap transition-colors outline-none focus-visible:text-white ${on ? "text-white" : "text-white/40 hover:text-white/75"}`}
  >
    <span className="rounded-sm group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-white/60">{label}</span>
  </button>
);
// 고른 탭 밑줄 — 탭 줄(PopShell, relative) 안에 겹쳐 놓는 2px 한 줄. 고른 탭(aria-pressed)의 자리 · 폭을 재서 left · width 만 0.2s 로 옮긴다.
//    탭 줄 배치에는 끼지 않는다(absolute). 폰에서 줄이 접혀 다른 줄로 가면 높이는 바로, 가로만 미끄러진다. 처음 자리는 그리기 전에 잰다(깜빡임 없음)
const InvTabLine = ({ on, n = 0 }) => {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  useLayoutEffect(() => {
    const row = ref.current?.parentElement;
    if (!row) return undefined;
    const fit = () => {
      const b = row.querySelector('button[aria-pressed="true"]');
      if (!b) { setPos(null); return; }
      const next = { x: b.offsetLeft, y: b.offsetTop + b.offsetHeight - 2, w: b.offsetWidth };
      setPos((p) => (p && p.x === next.x && p.y === next.y && p.w === next.w ? p : next));
    };
    fit();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(row);
    row.querySelectorAll("button").forEach((b) => ro?.observe(b));
    return () => ro?.disconnect();
  }, [on, n]);
  // 첫 자리는 움직이지 않고 바로 — 자리를 잡은 다음 그림부터 미끄러진다
  const [glide, setGlide] = useState(false);
  useEffect(() => {
    if (!pos || glide) return undefined;
    const id = requestAnimationFrame(() => setGlide(true));
    return () => cancelAnimationFrame(id);
  }, [pos, glide]);
  return (
    <span ref={ref} aria-hidden className={`absolute left-0 h-[2px] bg-white pointer-events-none ${glide ? "transition-[translate,width] duration-200 ease-out motion-reduce:transition-none" : ""}`}
      style={pos ? { top: pos.y, width: pos.w, translate: `${pos.x}px 0` } : { top: 0, width: 0, opacity: 0 }}></span>
  );
};

// 📌 칸 틀 「홈 칸」(2026-10-11 운영자가 시안 A 를 골랐다 — 둥근 회색 테 칸은 "싼티나"):
//    각진 칸이 판에 파인 모양 — 판(#131313)보다 어두운 바닥 + 위 · 왼쪽 안쪽 그늘 + 아래 · 오른쪽 안쪽 밝은 선 + 바깥 1px 선.
//    고른 칸은 바깥 선 대신 흰 2px. 빈 칸 · 상세 큰 칸도 같은 틀
const SLOT_BG = "#0c0c0c";
// 📌 창 번짐 — 고른 아이템 색(2026-10-11 "붉은 번짐 말고도 그냥 아이템 색상 따라서 나오게"). 고른 게 없으면 투명(번짐 자리는 남겨 색이 부드럽게 넘어가게)
export const invGlowOf = (it) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(it ? invAccentOf(it) : "");
  return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},0.24)` : "rgba(0,0,0,0)";
};
// ring: 바깥 테만 바꿀 때(배지 창 — 끌어다 놓는 중인 칸은 흐린 흰 2px). 문자열을 잘라 붙이지 않게 인자로 받는다
const slotShadow = (on, empty = false, ring = "") =>
  `${ring || (on ? "0 0 0 2px #ffffff" : `0 0 0 1px ${empty ? "#1f1f1f" : "#262626"}`)}, inset 2px 2px 0 rgba(0,0,0,0.55)${empty ? "" : ", inset -1px -1px 0 rgba(255,255,255,0.06)"}`;
// 📌 키보드 포커스 테 — 칸은 그림자(box-shadow)로 테를 그려 ring 이 안 보이므로 outline. outline-none 이 테 모양(--tw-outline-style)까지 지우므로 solid 를 다시 준다
const SLOT_FOCUS = "outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70";

// ══ 희귀도(2026-10-17 운영자 — 일곱 등급, lib/rarity.js 표 한 곳 · 여기서는 그 값으로 그리기만 한다) ══
//    칸: 아래 띠(등급 색 — 단색) · 안쪽 아래 빛(glow) · 테(edge — 고른 칸은 흰 2px 그대로). 무지개 · 반짝이는 운영자 반려로 뺐다
//    상세: 이름 위 등급 알약 + 종류(회색). 폰 상세 줄(DetailMini)은 알약 없이
const rgbOf = (hex) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [255, 255, 255];
};
const rgbaOf = (hex, a) => `rgba(${rgbOf(hex).join(",")},${a})`;
// 알약 글자 — 등급 색에 흰빛을 섞은 밝은 색(어두운 판 위에서 읽히게)
const tintOf = (hex, t = 0.55) => `rgb(${rgbOf(hex).map((v) => Math.round(v + (255 - v) * t)).join(",")})`;
// 칸 바탕 · 테 — 안쪽 아래 빛은 바탕 겹으로(아이콘 위를 덮지 않게), 테는 바깥 1px
const rarityTileStyle = (r, on) => ({
  background: r && r.glow > 0 ? `linear-gradient(0deg, ${rgbaOf(r.c, r.glow)} 0%, ${rgbaOf(r.c, 0)} 58%), ${SLOT_BG}` : SLOT_BG,
  boxShadow: slotShadow(on, false, r && r.edge && !on ? `0 0 0 1px ${r.c}` : ""),
});
// 📌 희귀도 — 아이템 문서가 있는 칸만(rarity "" 은 일반). 레벨 · 등급 · 시즌 보상처럼 고를 수 없는 칸은 null → 예전 모습(아이템 색 띠 · 색 종류 글자)
const rarOf = (it) => (it?.rarity == null ? null : rarityOf(it.rarity));
const stripeOf = (rar, accent) => (rar ? rar.c : accent);
// ══ 즐겨찾기 별(2026-10-18 운영자 "★ 이런 디자인 말고 모서리가 둥근 별로 자체적으로") — 글자 ★ · ☆ 대신 그린 별, 꼭짓점마다 곡선 ══
//    on: 채운 별(넣음) · 아니면 테만(안 넣음 · 거르기 꺼짐). 색은 글자 색(currentColor). rim: 칸 위 작은 표시 — 어두운 테를 바깥에 둘러 어느 바탕에서도 또렷하게
const STAR_D = "M11.1 4.52Q12 2.7 12.9 4.52L14.52 7.8Q15 8.77 16.07 8.93L19.69 9.46Q21.7 9.75 20.25 11.17L17.63 13.72Q16.85 14.48 17.03 15.54L17.65 19.15Q18 21.15 16.2 20.21L12.96 18.5Q12 18 11.04 18.5L7.8 20.21Q6 21.15 6.35 19.15L6.97 15.54Q7.15 14.48 6.37 13.72L3.75 11.17Q2.3 9.75 4.31 9.46L7.93 8.93Q9 8.77 9.48 7.8Z";
const FavStar = ({ on, size = 16, rim = false }) => (
  <svg aria-hidden viewBox="0 0 24 24" width={size} height={size} className="block shrink-0 pointer-events-none">
    <path d={STAR_D} fill={on ? "currentColor" : "none"} stroke={rim ? "rgba(0,0,0,0.6)" : on ? "none" : "currentColor"} strokeWidth={rim ? 3.2 : 2} strokeLinejoin="round" paintOrder="stroke" />
  </svg>
);
// 📌 테 있는 h-7 알약(즐겨찾기 · 꾸미기 종류 칩) — 폭을 정수 px 로 올려(calc-size — 못 읽는 브라우저는 그대로) 글자 · 별이 0.5px 자리에 놓이지 않게.
//    줄 높이는 테 안 높이(26px) · 별은 짝수 px(14) — 위아래도 정수(2026-10-18 운영자 "알약 버튼이랑 글의 가로 중앙 배열 좀 맞춰줄래")
const PILL_W = { width: "calc-size(fit-content, round(up, size, 1px))" };
// 칸 장식 — r: rarOf(…)(지급 대기 · 확인 필요는 장식 없이 — dead). 등급이 없는 칸(r null)은 아이템 색 띠만(stripe). 즐겨찾기 별은 오른쪽 위
const RarityDeco = ({ r, fav, stripe = "" }) => {
  return (
    <>
      {(r || stripe) && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] pointer-events-none" style={{ background: stripeOf(r, stripe) }}></span>}
      {fav && <span aria-hidden className="absolute top-1 right-1 text-[#ffd34d] pointer-events-none"><FavStar on rim size={13} /></span>}
    </>
  );
};
// 등급 알약 — 둥근 알약 · 등급 색 테(70%) · 옅은 바탕(16%) · 밝은 글자
//    📌 글자 줄 높이 = 테 안 높이(18px) · 폭은 정수 px 로 올림(calc-size — 못 읽는 브라우저는 그대로) — 알약이 0.5px 같은 소수 위치에 놓여도
//    글자가 위 · 옆으로 1px 쏠리지 않는다(2026-10-17 「일반」 알약 글자 어긋남). 상품 상세 알약(app/arctic/item/[id])과 같은 값
const RarityPill = ({ r }) => {
  const style = { border: `1px solid ${rgbaOf(r.c, 0.7)}`, color: tintOf(r.c), background: rgbaOf(r.c, 0.16), width: "calc-size(fit-content, round(up, size, 1px))" };
  return <span className="shrink-0 inline-flex items-center justify-center h-5 px-2 rounded-full text-[11px] font-black leading-[18px] whitespace-nowrap" style={style}>{r.l}</span>;
};
// 상세 머리 — 등급 알약 + 종류(회색)
//    등급이 없는 칸(rarOf null — 레벨 · 등급 · 시즌 보상)은 알약 없이 종류 글자를 아이템 색으로(예전 모습)
// 📌 등급 보상(레벨 보상 등급 사다리 · 시즌 등급 테두리 · 등급 카드 스킨)은 희귀도가 없다 — 알약 자리에 「등급」(그 등급 색).
//    2026-10-17 운영자 "보상이던 등급에 관련한 건 등급으로 표기 … 이건 희귀도가 있지 않아". 직접 설정 상품 · 옛 표기 역할은 그대로(알약 없음)
const isTierRow = (it) => it?.rarity == null && (it?.source === "level" || it?.source === "season");
const RarityKind = ({ it, kind, className = "" }) => {
  const r = rarOf(it);
  const tier = !r && isTierRow(it);
  const pill = r || (tier ? { c: invAccentOf(it), l: "등급" } : null);
  return (
    <div className={`flex items-center gap-2 min-w-0 ${className}`}>
      {pill && <RarityPill r={pill} />}
      {/* 등급과 분류가 같은 글자면(유물 — 11/2) 한 번만 */}
      {!(pill && kind === pill.l) && <span className={`min-w-0 truncate text-[11px] leading-none ${pill ? "font-bold text-white/45" : "font-black"}`} style={pill ? undefined : { color: invAccentOf(it) }}>{kind}</span>}
    </div>
  );
};

// ══ 즐겨찾기(2026-10-17) — 계정마다(GET · POST /api/shop/inv-favorites). 상세의 별 단추로 넣고 빼고, 넣은 칸은 오른쪽 위 노란 별(FavStar) ══
//    2026-10-18 따로 탭은 없다(운영자 "필터가 따로 있는 거면 즐겨찾기 카테고리가 왜 있을까") — 탭마다 「즐겨찾기」 거르기 칩으로만 본다
//    저장 키는 물건 키(lib/inventory favKey — 같은 아이템이면 같은 키: 기간제 → 무제한으로 다시 사도 그대로), 없으면 칸 uid
const favKeyOf = (it) => it?.favKey || it?.uid || "";
const noop = () => {}; // 재는 칸(보이지 않는 상세)에 단추 자리만 잡을 때
//    상세 쪽 props — fav: 넣었으면 true · 안 넣었으면 false · 넣을 수 없는 아이템(관리자 체험 · 로그인 안 함)은 null(단추 없음), onFav(): 넣고 빼기
const FavButton = ({ on, onToggle, size = "w-9 h-9", className = "" }) => (
  <button type="button" aria-pressed={on} aria-label="즐겨찾기" title="즐겨찾기" onClick={onToggle}
    className={`shrink-0 ${size} rounded-full border flex items-center justify-center text-[16px] leading-none transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
      on ? "border-[#ffd34d]/50 text-[#ffd34d] hover:border-[#ffd34d]/80" : "border-white/15 text-white/45 hover:text-white hover:border-white/35"
    } ${className}`}>
    <FavStar on={on} size={17} />
  </button>
);

// 📌 가방 칸 하나 — 가방 격자와 아이템 등록 미리보기가 같은 칸을 쓴다(onClick 이 없으면 누를 수 없는 칸)
// 📌 착용 표시(2026-10-15 운영자 "착용 했다는 표기 있는 것도 좋고 · 그냥 착용이라 뜨는 건 좀 그래 · 체크 표기 짜침") —
//    글자 · 체크 없이 게임 장비창처럼: 네 모서리 꺾쇠(아이템 색 2px) + 칸 바닥에서 올라오는 아이템 색 빛
// 📌 2026-11-14 anim — 칸이 그려진 뒤 착용해 새로 생길 때만: 네 꺾쇠가 바깥 4px 에서 두 칸 계단(steps)으로 조여 들고 빛은 흐리게 들어온다. 창을 열 때 이미 낀 칸은 가만히
const WornMark = ({ accent, anim = false }) => {
  const L = 9, T = 2, O = 4;
  const a = useBornAnim(anim);
  const corner = (k, pos, dx, dy) => (
    <span key={k} aria-hidden className={`absolute pointer-events-none${a ? " inv-worn-in" : ""}`}
      style={{ width: L, height: L, ...pos, borderColor: accent, borderStyle: "solid", ...(a ? { "--wx": `${dx}px`, "--wy": `${dy}px` } : null) }}></span>
  );
  return (
    <>
      <span aria-hidden className={`absolute inset-0 pointer-events-none${a ? " ux-fade" : ""}`} style={{ background: `linear-gradient(0deg, ${accent}33 0%, ${accent}00 62%)` }}></span>
      {corner("lt", { left: 3, top: 3, borderWidth: `${T}px 0 0 ${T}px` }, -O, -O)}
      {corner("rt", { right: 3, top: 3, borderWidth: `${T}px ${T}px 0 0` }, O, -O)}
      {corner("lb", { left: 3, bottom: 6, borderWidth: `0 0 ${T}px ${T}px` }, -O, O)}
      {corner("rb", { right: 3, bottom: 6, borderWidth: `0 ${T}px ${T}px 0` }, O, O)}
    </>
  );
};
// 📌 2026-12-05 칸 이름 맞춤(말줄임 금지 — 운영자 "아이템 이름 길면 다 이상해지고") — 정한 줄 수(lines)에 안 들면 글자를 10 → 9 → 8px 로 줄이고,
//    그래도 넘치면 줄을 늘린다(잘리는 것보다 낫다). lift 를 주면(가방 칸) 늘어난 이름 · 상태 줄이 칸 바닥(아래 띠 위 7px)을 넘는 만큼 아이콘째 올린다(--lift)
// 📌 한 줄 글자 맞춤(2026-12-17 꾸미기 창 정리 — 「…」 말줄임 대신) — 높이가 정해진 자리(장착 칸 이름 등)는 칸 폭에 맞춰 글자를 줄이고(최소 min px), 그래도 넘치면 줄을 바꾼다
function FitLine({ text, className = "", min = 8 }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let lastW = -1;
    const fit = () => {
      const w = el.clientWidth;
      if (!w || w === lastW) return;
      lastW = w;
      el.style.fontSize = "";
      el.style.whiteSpace = "nowrap";
      let fs = parseFloat(getComputedStyle(el).fontSize) || 11;
      while (el.scrollWidth > w + 0.5 && fs > min) { fs = Math.max(min, fs - 0.5); el.style.fontSize = `${fs}px`; }
      if (el.scrollWidth > w + 0.5) el.style.whiteSpace = "normal";
    };
    fit();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [text, min]);
  return <span ref={ref} className={`block w-full text-center whitespace-nowrap break-keep ${className}`}>{text}</span>;
}
// 창 칸 이름(배지 창 · 아이콘 설정 창) — 두 줄까지 줄 바꿈, 넘치면 글자를 줄인다(말줄임 없음)
function BoxName({ text }) {
  const ref = useRef(null);
  useNameFit(ref, 2, text);
  return <span ref={ref} className="w-full text-[10px] font-black leading-tight text-center text-white/85 break-keep [overflow-wrap:anywhere]">{text}</span>;
}
function useNameFit(ref, lines, key, lift = false) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const tile = lift ? el.closest("[data-inv-slot]") : null;
    let lastW = -1;
    const fit = () => {
      const w = el.clientWidth;
      if (!w || w === lastW) return;
      lastW = w;
      el.style.fontSize = "";
      tile?.style.setProperty("--lift", "0px");
      for (const fs of [9, 8]) {
        if (el.offsetHeight <= parseFloat(getComputedStyle(el).lineHeight) * lines + 1) break;
        el.style.fontSize = `${fs}px`;
      }
      if (tile) {
        const g = el.parentElement;
        const tr = tile.getBoundingClientRect(), k = tr.height / (tile.offsetHeight || 1) || 1;
        const over = (g.getBoundingClientRect().bottom - tr.bottom) / k + 7;
        if (over > 0) tile.style.setProperty("--lift", `${-Math.ceil(over)}px`);
      }
    };
    fit();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [ref, lines, key, lift]);
}
// 📌 fav — 즐겨찾기에 넣은 칸(오른쪽 위 노란 별 — FavStar)
const InvSlot = ({ it, on, onClick, worn = false, fav = false, onWear }) => {
  const dead = it.status === "pending" || it.status === "missing";
  const accent = invAccentOf(it);
  const rar = dead ? null : rarOf(it);
  const dday = ddayOf(it);
  const Tag = onClick ? "button" : "div";
  const born = useMountedRef();
  const nameRef = useRef(null);
  const nameLines = hasSlotStatus(it) || it.count != null ? 1 : 2;
  useNameFit(nameRef, nameLines, `${invShortName(it)}|${hasSlotStatus(it)}`, true);
  return (
    <Tag
      {...(onClick ? { type: "button", onClick: onWear ? (e) => { if (e.detail > 1) return; onClick(e); } : onClick, ...(onWear ? { onDoubleClick: onWear } : {}) } : {})}
      title={it.name}
      data-inv-slot
      className={`relative aspect-square flex flex-col items-center justify-center px-1.5 transition-[filter] ${SLOT_FOCUS} ${onClick && !on ? "hover:brightness-125" : ""}`}
      style={rarityTileStyle(rar, on)}
    >
      {/* 📌 칸 아래 띠는 희귀도 색(2026-10-17 — 예전엔 유형 색) · 빛 · 테 · 반짝이 — 지급 대기 · 확인 필요는 장식 없이. 아이콘 · 착용 꺾쇠는 아이템 색 그대로 */}
      <RarityDeco r={rar} on={on} fav={fav} stripe={dead ? "" : accent} />
      {worn && !dead && <WornMark accent={accent} anim={born.current} />}
      {/* 수량 — 쌓이는 묶음(count 가 오면)만 칸 오른쪽 아래 */}
      {it.count != null && (
        <span aria-label={`수량 ${it.count}`} className={`absolute right-1.5 bottom-2 text-[10px] font-black tabular-nums leading-none ${dead ? "text-white/35" : "text-white/85"}`}>×{Number(it.count).toLocaleString()}</span>
      )}
      {/* 아이콘 자리는 늘 28px — 등급 문장(32)은 이 자리 가운데서 위아래로 2px 씩 넘친다(문장 그림에 여백이 있어 괜찮다).
          아이템 아이콘(28)과 칸마다 높이가 달라 아이콘이 오르내리지 않게 */}
      <span aria-hidden className="mb-1.5 h-7 flex items-center justify-center" style={{ translate: "0 var(--lift, 0px)" }}>
        <InvIcon it={it} size={28} color={accent} dim={dead} />
      </span>
      {/* 📌 가운데 맞춤은 '아이콘 + 이름 첫 줄'로만 — 이름 둘째 줄 · 상태 줄은 그 아래로 늘어뜨린다.
             그래서 이름 줄 수 · 상태 줄이 칸마다 달라도 아이콘 · 이름 첫 줄이 모든 칸에서 같은 높이, 한 줄짜리 칸은 예전처럼 한가운데.
             늘어뜨리는 건 한 줄까지 — 상태 줄이 있으면 이름은 한 줄(말줄임), 좁은 폰 칸에서도 칸 밖으로 넘치지 않게 */}
      <span className="relative w-full h-[12.5px]" style={{ translate: "0 var(--lift, 0px)" }}>
        <span className="absolute inset-x-0 top-0 flex flex-col items-center">
          {/* 이름은 낱말 단위로 줄바꿈(break-keep — "테/두리"처럼 끊기지 않게), 한 낱말이 칸보다 길 때만 그 안에서. 말줄임 없이 글자 크기로 맞춘다(useNameFit) */}
          <span ref={nameRef} className={`w-full text-[10px] font-black leading-tight text-center break-keep [overflow-wrap:anywhere] ${dead ? "text-white/35" : "text-white/85"}`}>
            {invShortName(it)}
          </span>
          {/* 상태 · 기간 — 모서리 배지 · 점 대신 이름 아래 한 줄 글자로 (3일 이하 · 확인 필요는 빨강) */}
          {hasSlotStatus(it) && (
            <span className={`mt-1 text-[9px] font-bold tabular-nums leading-none ${it.status === "missing" || (dday !== null && dday <= 3) ? "text-[#ff5c77]" : "text-white/45"}`}>
              {[it.status === "pending" ? "지급 대기" : it.status === "missing" ? "확인 필요" : "", dday !== null ? `D-${dday}` : ""].filter(Boolean).join(" ")}
            </span>
          )}
        </span>
      </span>
    </Tag>
  );
};

// 📌 가방 왼쪽 상세 — 큰 아이콘 · 이름 · 설명(줄바꿈 그대로) · 상태 · 기간 · (기간제면) 연장 · 효과.
//    compact 는 아이템 등록 미리보기용으로 크기만 줄인다(내용 · 순서는 같다). onGo 는 연장으로 떠날 때 가방을 닫는다
//    카드 배경 아이템(it.sceneKey)이면 착용 · 해제 버튼 — sceneOn: 지금 이 배경을 쓰는 중, onScene(키 | "none"). 카드 테두리와 따로 고르고 함께 입는다
//    카드 테두리 아이템(it.skinKey)이면 착용 · 해제 버튼 — skinOn: 지금 이 테두리를 쓰는 중, onSkin(키 | "none")
//    등급 전체(9종) 카드 테두리 아이템(it.skinKeys)이면 등급 칸 9개 — skinCur: 지금 쓰는 카드 테두리 키(프로필 테두리 전체 아이템과 같은 흐름)
//    프로필 배지 아이템(it.badgeId)이면 [배지 설정] 버튼 — 배지 창(BadgeWindow)을 그 자리에 연다. badgeSlot: 단 자리(0 · 1 · 2, 안 달았으면 -1), onBadgeOpen()
//    프로필 테두리 아이템(it.frameKey)이면 착용 · 해제 버튼 — frameOn: 지금 이 테두리를 쓰는 중, onFrame(키 | "none")
//    전체(9종) 테두리 아이템(it.frameKeys)이면 등급 칸 9개 — frameCur: 지금 쓰는 테두리 키, 누르면 그 테두리 · 낀 칸을 다시 누르면 해제
//    fav(true · false) · onFav 면 머리 오른쪽 위에 즐겨찾기 별(관리자 체험 · 미리보기는 null — 단추 없음)
//    onLook — 꾸미기 탭 밖(전체)에서 고른 꾸미기: 단추 맨 아래 「꾸미기에서 보기」(꾸미기 탭으로 넘어가 그 칸을 고른다 — 무대 카드에 입혀 보이는 전용 화면)
const InvDetail = ({ it, compact = false, onGo, petOn = false, onPet, petBusy = false, sceneOn = false, onScene, sceneBusy = false, barOn = false, onBar, barBusy = false, skinOn = false, skinCur = "", onSkin, skinBusy = false, badgeSlot = -1, onBadgeOpen, frameOn = false, frameCur = "", onFrame, frameBusy = false, fav = null, onFav, onLook }) => {
  const accent = invAccentOf(it);
  const rar = rarOf(it);
  const favOn = fav != null && !compact;
  const dday = ddayOf(it);
  const lines = invEffectLinesOf(it);
  // 📌 카드 배경 · 카드 테두리 · 배지 · 프로필 테두리 중 둘 이상인 아이템은 버튼이 여럿 — 어느 쪽인지 앞에 붙여 가른다(하나뿐이면 그냥 착용 · 착용 해제)
  // 📌 꾸미기 — 효과 줄 대신 「적용 범위」 줄(invScopeOf). 꾸미기 문장은 서버가 효과 줄에서 뺐다 — 남은 효과(채팅 XP 등)는 아래 효과 칸에 그대로
  const scope = it.petKey ? "" : invScopeOf(it);
  const both =[it.sceneKey, it.barKey, it.skinKey || it.skinKeys?.length, it.badgeId, it.frameKey || it.frameKeys?.length].filter(Boolean).length > 1;
  // 단추가 하나라도 있을 때만 단추 칸(빈 칸이 여백만 차지하지 않게) — 아래 단추들의 조건과 같다
  const hasActions = !compact && !!((it.expiresAt && it.renewId) || it.eventLink === "goedam" || it.eventLink === "xmas" || it.petKey || it.sceneKey || it.barKey || it.skinKey || it.skinKeys?.length > 1 || it.badgeId || it.frameKey || it.frameKeys?.length > 1 || onLook);
  const wearBtn = (on) =>
    `mt-1 w-full h-9 rounded-full text-[11px] font-black flex items-center justify-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-60 ${
      on ? "border border-white/20 hover:border-white/45 text-white/80 hover:text-white" : "bg-white text-[#131313] hover:bg-white/90"
    }`;
  // 📌 꾸미기에서 보기(onLook · 2026-10-18) — 첫 착용 단추와 한 줄에 반반(아래에 따로 두면 폰 상세 칸 높이 제한에 잘려 안 보였다).
  //    착용 단추가 없으면(등급 칸 묶음뿐) 그 칸 위에 전체 폭
  const lookBtn = onLook && !compact ? (
    <button type="button" onClick={onLook} className={wearBtn(true)}>꾸미기에서 보기</button>
  ) : null;
  const pairFirst = lookBtn ? (it.sceneKey ? "scene" : it.barKey ? "bar" : it.skinKey ? "skin" : it.badgeId ? "badge" : it.frameKey ? "frame" : "") : "";
  const withLook = (key, el) => (pairFirst === key ? <div className="grid grid-cols-2 gap-2">{el}{lookBtn}</div> : el);
  return (
    <div className="min-w-0">
      {/* 📌 2026-10-11 「다듬은 잉크 판」 — 이름 위 유형 글자(그 색) · 이름은 머리말을 뗀 것 · 칸과 같은 옅은 단색 바탕.
             폰(가방)은 큰 아이콘 옆에 이름(위쪽이 덜 길게), PC · 미리보기(compact)는 위아래 */}
      {/* 📌 2026-10-17 유형 글자(아이템 색) 대신 등급 알약 + 종류(회색) · 큰 칸 아래 띠 · 빛도 희귀도 색. 즐겨찾기 별은 머리 오른쪽 위 */}
      <div className={compact ? "" : "relative flex items-center gap-3.5 sm:block"}>
        <div
          className={`relative ${compact ? "w-16 h-16 mb-3.5" : "w-[72px] h-[72px] sm:w-24 sm:h-24 shrink-0 sm:mb-5"} flex items-center justify-center`}
          style={{ background: it.status === "completed" ? rarityTileStyle(rar, false).background : SLOT_BG, boxShadow: slotShadow(false) }}
        >
          <InvIcon it={it} size={compact ? 30 : 46} color={accent} dim={it.status !== "completed"} />
          {it.status === "completed" && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] pointer-events-none" style={{ background: stripeOf(rar, accent) }}></span>}
        </div>
        {favOn && <FavButton on={!!fav} onToggle={onFav} className="absolute right-0 top-0" />}
        <div className={`min-w-0 ${favOn ? "pr-11 sm:pr-0" : ""}`}>
          <RarityKind it={it} kind={invKindOf(it)} className="mb-2" />
          <p className={`${compact ? "text-[16px]" : "text-[17px] sm:text-[20px]"} font-black text-white leading-snug break-keep [overflow-wrap:anywhere]`}>{invShortName(it)}</p>
          <p className="text-[12px] font-bold text-white/50 mt-1.5 leading-relaxed break-keep break-words whitespace-pre-line">{invSubLabel(it)}</p>
        </div>
      </div>

      {/* 상태 · 기간 · 만료 · 남은 기간 · 레벨 — 줄 사이 가는 선 */}
      <div className={`${compact ? "mt-4" : "mt-5"} border-t border-white/[0.08]`}>
        <div className="flex items-center justify-between gap-3 h-9 border-b border-white/[0.08]">
          <span className="text-[11px] font-bold text-white/45">상태</span>
          <span className={`text-[12px] font-black ${it.status === "missing" ? "text-[#ff5c77]" : it.status === "pending" ? "text-white/60" : "text-emerald-400"}`}>
            {it.status === "pending" ? "지급 대기" : it.status === "missing" ? "확인 필요" : "보유 중"}
          </span>
        </div>
        {/* 📌 여러 개 묶음(count — 1개 단위 · 소모품)은 기간 줄 자리에 수량 — 줄 수가 그대로라 상세가 늘지 않는다 */}
        <div className="flex items-center justify-between gap-3 h-9 border-b border-white/[0.08]">
          <span className="text-[11px] font-bold text-white/45">{it.count != null ? "수량" : "기간"}</span>
          <span className="text-[12px] font-black text-white/80 tabular-nums">
            {it.count != null
              ? `×${Number(it.count).toLocaleString()}${it.pendingCount > 0 ? ` 지급 대기 ${it.pendingCount}` : ""}`
              : it.expiresAt ? `${it.days > 0 ? `${it.days}일 · ` : ""}기간제` : it.source === "season" ? "다음 시즌까지" : it.source === "booster" ? "부스팅 중" : "영구"}
          </span>
        </div>
        {it.expiresAt && !it.provisional && (
          <>
            <div className="flex items-center justify-between gap-3 h-9 border-b border-white/[0.08]">
              <span className="text-[11px] font-bold text-white/45">만료</span>
              <span className="text-[12px] font-black text-white/70 tabular-nums">{untilOf(it)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 h-9 border-b border-white/[0.08]">
              <span className="text-[11px] font-bold text-white/45">남은 기간</span>
              <span className={`text-[12px] font-black tabular-nums ${dday <= 3 ? "text-[#ff5c77]" : "text-white/70"}`}>
                D-{dday}
              </span>
            </div>
          </>
        )}
        {it.rewardLevel != null && (
          <div className="flex items-center justify-between gap-3 h-9 border-b border-white/[0.08]">
            <span className="text-[11px] font-bold text-white/45">레벨</span>
            <span className="text-[12px] font-black tabular-nums text-white/70">Lv.{it.rewardLevel}</span>
          </div>
        )}
        {/* 📌 펫 성장(2026-11-07 lib/pets.js) — 단계 이름 · 자란 XP 한 줄 + 다음 단계까지 막대. 마지막 단계는 막대 가득 + 자란 XP 만.
               폰 상세 칸은 높이 제한(DETAIL_CAP 280)이 있어 착용 단추가 잘리지 않게 두 줄로 줄이고, 적용 범위 줄은 뺐다(지금은 대시보드뿐) */}
        {it.petInfo && (
          <div className="py-2.5 border-b border-white/[0.08]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[12px] font-black leading-none text-white/80">{it.petInfo.stageLabel}</span>
              <span className="text-[11px] font-bold leading-none text-white/45 tabular-nums">
                {it.petInfo.growth.toLocaleString()}{it.petInfo.next > 0 ? ` / ${it.petInfo.next.toLocaleString()}` : ""} XP
              </span>
            </div>
            <div aria-hidden className="mt-2 h-1.5 bg-white/[0.08] overflow-hidden">
              <div className="h-full bg-white" style={{ width: `${it.petInfo.pct}%` }}></div>
            </div>
          </div>
        )}
        {/* 📌 적용 범위 — 이름 한 줄 위, 값 「대시보드 / 명령어 카드」 아래 줄(2026-10-18 운영자). 넷 다면 좁은 칸에서 낱말째 접힌다 */}
        {scope && (
          <div className="py-2.5 border-b border-white/[0.08]">
            <p className="text-[11px] font-bold leading-none text-white/45">적용 범위</p>
            <p className="mt-2 text-[12px] font-black leading-snug text-white/80 break-keep">{scope}</p>
          </div>
        )}
      </div>

      {/* 연장 · 착용 · 배지 설정 — 줄 목록 아래 */}
      <div className={hasActions ? "mt-3.5 space-y-3" : "hidden"}>
        {/* 📌 연장 — 상품 상세에서 기간을 이어 산다(지금 만료 뒤에 붙는다). 연장할 판매 상품이 있을 때만 서버(my-items)가 renewId 를 준다 */}
        {it.expiresAt && it.renewId && !compact && (
          <Link href={`/arctic/item/${it.renewId}`} onClick={onGo}
            className="mt-1 w-full h-9 rounded-full border border-white/20 hover:border-white/45 text-[11px] font-black text-white/80 hover:text-white flex items-center justify-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60">
            기간 연장
          </Link>
        )}
        {/* 📌 괴담회 추첨권 — 「사용」은 괴담회 이벤트 창으로(/level?event=goedam — 뽑기 · 추첨은 그 창에서). 가방은 닫는다(onGo) */}
        {it.eventLink === "goedam" && !compact && (
          <Link href="/level?event=goedam" onClick={onGo} className={wearBtn(false)}>
            사용
          </Link>
        )}
        {/* 📌 2026-12-20 크리스마스 코인 — 「사용」은 이벤트 상점(/level?event=xs) */}
        {it.eventLink === "xmas" && !compact && (
          <Link href="/level?event=xs" onClick={onGo} className={wearBtn(false)}>
            사용
          </Link>
        )}
        {/* 📌 펫(2026-11-07) — 한 마리만. 끼면 프로필 카드 위에 걸터앉고, 끼고 있는 동안 번 XP 만큼 자란다 */}
        {it.petKey && !compact && (
          <button type="button" disabled={petBusy} onClick={() => onPet?.(petOn ? PET_NONE : it.petKey)} className={wearBtn(petOn)}>
            {petOn ? "착용 해제" : "착용"}
          </button>
        )}
        {/* 📌 카드 배경 — 카드 바탕 그림 전체. 카드 테두리 · 레벨 막대와 따로 끼고 함께 입는다(배경 위에 테두리) */}
        {/* 착용 단추가 없는 꾸미기(등급 칸 묶음뿐)는 꾸미기에서 보기를 여기 전체 폭으로 */}
        {lookBtn && !pairFirst && lookBtn}
        {it.sceneKey && !compact && withLook("scene",
          <button type="button" disabled={sceneBusy} onClick={() => onScene?.(sceneOn ? SKIN_NONE : it.sceneKey)} className={wearBtn(sceneOn)}>
            {both ? (sceneOn ? "카드 배경 해제" : "카드 배경 착용") : sceneOn ? "착용 해제" : "착용"}
          </button>
        )}
        {/* 📌 레벨바(2026-10-31 — 카드 배경에서 떼어 따로 끼운다). 카드 배경의 짝 막대는 인벤토리에 따로 한 칸(lib/inventory) */}
        {it.barKey && !compact && withLook("bar",
          <button type="button" disabled={barBusy} onClick={() => onBar?.(barOn ? SKIN_NONE : it.barKey)} className={wearBtn(barOn)}>
            {both ? (barOn ? "레벨바 해제" : "레벨바 착용") : barOn ? "착용 해제" : "착용"}
          </button>
        )}
        {/* 📌 카드 테두리 — 가진 테두리 중 하나를 골라 봇 이미지 카드(레벨업 · /레벨 · /랭크 · /출석체크)와 내 프로필 카드에 씌운다.
               해제하면 기본 카드. 착용 여부는 버튼 글자로만(테두리 이름은 아래 효과 줄 — 같은 말을 두 번 쓰지 않는다).
               버튼은 전체 폭이라 글자가 바뀌어도 자리가 그대로 */}
        {it.skinKey && !compact && withLook("skin",
          <button type="button" disabled={skinBusy} onClick={() => onSkin?.(skinOn ? SKIN_NONE : it.skinKey)} className={wearBtn(skinOn)}>
            {both ? (skinOn ? "카드 테두리 해제" : "카드 테두리 착용") : skinOn ? "착용 해제" : "착용"}
          </button>
        )}
        {it.skinKeys?.length > 1 && !compact && (
          <div className="mt-1 grid grid-cols-3 gap-1.5">
            {it.skinKeys.map((k) => {
              const on = k === skinCur;
              return (
                <button key={k} type="button" disabled={skinBusy} aria-pressed={on} onClick={() => onSkin?.(on ? SKIN_NONE : k)}
                  className={`h-8 rounded-full text-[10px] font-black truncate px-1.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-60 ${
                    on ? "bg-white text-[#131313]" : "border border-white/20 hover:border-white/45 text-white/75 hover:text-white"
                  }`}>
                  {(SKIN_OF[k]?.l || k).replace(/ 등급$/, "")}
                </button>
              );
            })}
          </div>
        )}
        {/* 📌 프로필 배지 — 이름 옆(내 정보 · 랭킹)에 최대 3개. 직접 단 것만 보인다(2026-10-04 자동으로 달지 않음).
               달기 · 떼기 · 자리는 배지 창에서 — 버튼은 하나, 단 배지면 자리 번호만 붙인다 */}
        {it.badgeId && !compact && withLook("badge",
          <button type="button" onClick={() => onBadgeOpen?.()} className={`${wearBtn(badgeSlot >= 0)} gap-1.5`}>
            배지 설정
            {badgeSlot >= 0 && (
              <span aria-label={`${badgeSlot + 1}번 자리`} className="w-4 h-4 rounded-full bg-white/15 text-[9px] font-black tabular-nums flex items-center justify-center">{badgeSlot + 1}</span>
            )}
          </button>
        )}
        {/* 📌 프로필 테두리 — 가진 테두리 중 하나를 골라 프로필 사진에 씌운다. 해제하면 테두리 없음(카드 테두리와 같은 흐름) */}
        {it.frameKey && !compact && withLook("frame",
          <button type="button" disabled={frameBusy} onClick={() => onFrame?.(frameOn ? SKIN_NONE : it.frameKey)} className={wearBtn(frameOn)}>
            {both ? (frameOn ? "프로필 테두리 해제" : "프로필 테두리 착용") : frameOn ? "착용 해제" : "착용"}
          </button>
        )}
        {it.frameKeys?.length > 1 && !compact && (
          <div className="mt-1 grid grid-cols-3 gap-1.5">
            {it.frameKeys.map((k) => {
              const on = k === frameCur;
              return (
                <button key={k} type="button" disabled={frameBusy} aria-pressed={on} onClick={() => onFrame?.(on ? SKIN_NONE : k)}
                  className={`h-8 rounded-full text-[10px] font-black truncate px-1.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-60 ${
                    on ? "bg-white text-[#131313]" : "border border-white/20 hover:border-white/45 text-white/75 hover:text-white"
                  }`}>
                  {FRAME_OF[k]?.l || k}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 📌 효과 — 서버(/api/shop/my-items)가 붙인 문장(effectLines: 아이템 자체 효과 + 지금 가진 역할의 역할 버프)을 한 줄씩.
             아이템 효과 줄은 관리자가 직접 쓴 문구(effectCustom)면 그 줄, 아니면 자동 문장(2026-10-18) — 화면은 받은 줄 그대로 그린다 */}
      {lines.length > 0 && (
        <div className={compact ? "mt-4" : "mt-5"}>
          <p className="text-[11px] font-bold text-white/45 mb-1.5">효과</p>
          <ul className="space-y-1">
            {lines.map((l, i) => (
              <li key={i} className="text-[12px] font-bold text-white/70 leading-relaxed break-keep break-words">{l}</li>
            ))}
          </ul>
        </div>
      )}

      {it.status === "missing" && (
        <p className="text-[10px] text-[#ff5c77]/80 mt-4 leading-relaxed break-keep">
          구매 기록은 있는데 디스코드 역할이 확인되지 않습니다. 운영진에 문의해 주세요.
        </p>
      )}
    </div>
  );
};

// 📌 인벤토리 미리보기 — 아이템 등록 칸에서 "가방에 이렇게 보인다" 를 입력과 함께 바로 보여 준다.
//    가방(BagOverlay)과 같은 잉크 판 · 같은 상세 · 같은 칸을 작게. 상태는 늘 "보유 중", 기간은 영구로 둔다
//    (2026-10-25 넘겨준 count 가 있으면 「수량 ×N」 — 쌓이는 아이템, expiresAt 이 있으면 만료 줄 — 괴담회 추첨권. app/admin/shop/page.tsx regPreviewItem).
//    📌 2026-10-17 분류 · 짧은 이름 — 넘겨준 값(categoryLabel · shortName)이 있으면 그대로, 없으면 입력값으로 정한다(lib/itemCategory.js —
//       직접 정한 분류(category) > 이름 머리말 > 자동(유형 · 효과 effects)). 가방 칸 · 상세와 같은 글자가 보이게
export function InventoryItemPreview({ item, effectLines }) {
  const it = {
    status: "completed", ...item,
    categoryLabel: item?.categoryLabel || resolveCategory(item || {}),
    shortName: item?.shortName || shortNameOf(item?.name),
    effectLines: Array.isArray(effectLines) ? effectLines : [],
  };
  return (
    <div className="relative overflow-hidden rounded-2xl bg-[#131313] flex">
      {/* 번짐은 가방과 같이 이 아이템 색(2026-10-11 — 예전 붉은 번짐 대신) */}
      <div aria-hidden className="absolute -top-20 -right-12 w-52 h-52 blur-[80px] rounded-full pointer-events-none" style={{ background: invGlowOf(it), transition: "background-color .5s ease" }}></div>
      <div className="relative min-w-0 flex-1 px-4 py-4 border-r border-white/[0.08]">
        <InvDetail it={it} compact />
      </div>
      <div className="relative shrink-0 w-[104px] p-4">
        <InvSlot it={it} on />
      </div>
    </div>
  );
}

// 📌 배지 창 — 게임 장비창처럼 위에 단 배지 칸 3개(1 · 2 · 3번 자리 = 이름 옆 순서), 아래 상자에 가진 배지 전부.
//    가방(PopShell) 위에 겹쳐 뜬다(그 자리 팝업 — 화면 이동 없음). 모바일 바텀시트 · 데스크톱 가운데 모달, 닫기 · Esc · 바깥 누르면 닫힘.
//    조작: 늘 고른 칸이 하나 있다(처음 = 첫 빈 칸, 다 찼으면 1번). 칸을 누르면 그 칸을 고르고, 직접 고른 칸을 한 번 더 누르면 그 칸의 배지를 뺀다
//          (📌 저절로 골라진 칸 — 창을 열 때 · 넣은 뒤 — 은 처음 누르면 고르기만 한다(armed). 열자마자 1번 칸을 누르면 바로 빠지던 것 막음)
//          상자의 배지를 누르면 고른 칸에 넣는다(있던 건 빠짐 · 다른 칸에 있던 배지면 두 칸을 맞바꿈) → 고른 칸은 다음 빈 칸으로.
//          데스크톱은 끌어다 놓기도 — 상자 → 칸(넣기), 칸 → 칸(맞바꾸기), 칸 → 상자(빼기). 칸 계산은 lib/itemEffects(putBadgeAt …)
//          📌 칸은 늘 앞에서부터 찬다(칸 번호 = 이름 옆 순서) — 빼면 뒤 칸이 당겨지고, 빈 칸을 누르면 첫 빈 칸을 고른다(pickSlot)
//    저장: 바뀔 때마다 onSave(새 순서, 종류, 바꾸기 전 순서) — 저장하는 동안만 새 배치를 보이고(pending), 끝나면 badges 를 그대로 그린다
//          (실패면 저장 전 · 서버가 다시 준 목록으로). busy 동안은 바꾸지 않는다
//    items: 가진 배지 아이템(배지 id 마다 하나 — it.badgeId), badges: 지금 단 배지(순서 있음)
// 📌 2026-11-14 leaving — 닫히는 0.22s 동안 그려 둔다(판은 가방과 같은 닫힘 · 바탕막은 흐려짐). 넣기 · 빼기 · 맞바꾸기로 배지가 들어간 칸은 그림이 톡(ux-pop)
const BadgeIn = ({ anim, children }) => {
  const a = useBornAnim(anim);
  return <span aria-hidden className={`pointer-events-none flex items-center justify-center${a ? " ux-pop" : ""}`}>{children}</span>;
};
const WIN_PER = 12; // 배지 창 · 아이콘 설정 창 한 쪽 칸 수(4 × 3)
const BadgeWindow = ({ onClose, items, badges, busy = false, onSave, onTone, leaving = false }) => {
  const worn = Array.isArray(badges) ? badges : [];
  const wornIds = worn.map((b) => b.itemId);
  const [pending, setPending] = useState(null); // 저장 중인 배치
  const slots = pending ?? badgeSlotsOf(wornIds);
  const [selAt, setSel] = useState(() => firstEmptySlot(badgeSlotsOf(wornIds)));
  const sel = pickSlot(slots, selAt); // 밖에서 목록이 줄어 고른 칸이 비면 첫 빈 칸으로
  const [armed, setArmed] = useState(-1); // 유저가 직접 누른 칸 — 이 칸을 한 번 더 눌러야 뺀다
  const [over, setOver] = useState(-1); // 끌어다 놓는 중 위에 있는 칸
  // 칸 · 상자 그림 재료 — 가방 아이템 우선(가방과 같은 색 · 아이콘), 없으면 서버가 준 단 배지
  const info = new Map([...worn.map((b) => [b.itemId, b]), ...items.map((it) => [it.badgeId, it])]);
  const ownedIds = new Set(items.map((it) => it.badgeId));
  const short = (n) => invShortName({ name: n }); // 창 안 이름도 가방 칸과 같이 머리말("배지 · " …) 없이

  const closeRef = useRef(null);
  const panelRef = useRef(null);
  const ready = useMountedRef(); // 창이 그려진 뒤 — 칸 그림 톡은 이때부터
  // 📌 Tab 은 이 창 안에서만(가방 위 맨 위 창) · 닫히면 연 버튼(배지 설정)으로 돌려준다(useFocusTrap). 아래 포커스보다 먼저 걸어 연 버튼을 기억한다
  useFocusTrap(panelRef, !leaving);
  // 열리면 닫기 버튼에 포커스
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, []);
  // 📌 Esc 는 이 창만 닫는다 — 캡처 단계에서 먼저 받아 멈춰, 뒤 가방(PopShell)의 Esc 까지 가지 않게
  useEffect(() => {
    if (leaving) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose, leaving]);

  const commit = async (next, kind, nextSel) => {
    const prevSel = sel;
    setPending(next);
    setSel(nextSel);
    setArmed(-1);
    const ok = await onSave(badgeOrderOf(next), kind, badgeOrderOf(slots));
    setPending(null);
    if (!ok) setSel(prevSel);
  };
  const tapSlot = (i) => {
    const at = pickSlot(slots, i);
    if (at !== sel || armed !== at) { setSel(at); setArmed(at); onTone?.(); return; }
    if (!slots[at] || busy) return;
    const next = takeBadgeAt(slots, at);
    commit(next, "take", firstEmptySlot(next));
  };
  const tapBadge = (id) => {
    if (busy) return;
    const r = putBadgeAt(slots, sel, id);
    if (r.kind === "same") { onTone?.(); return; }
    commit(r.slots, r.kind, nextEmptySlot(r.slots, r.at));
  };
  // 끌어다 놓기 — 이 창 안에서 시작한 것만 받는다(dragRef: { id, from: "box" | "slot" }). 다른 곳에서 끌어온 글자는 무시
  const dragRef = useRef(null);
  const dragStart = (id, from) => (e) => {
    if (busy) { e.preventDefault(); return; }
    dragRef.current = { id, from };
    e.dataTransfer.setData("text/plain", ""); // 파이어폭스는 데이터가 있어야 끌기가 시작된다
    e.dataTransfer.effectAllowed = "move";
  };
  const dragEnd = () => { dragRef.current = null; setOver(-1); };
  const dropOnSlot = (i) => (e) => {
    e.preventDefault();
    const d = dragRef.current;
    dragEnd();
    if (!d || busy || !(ownedIds.has(d.id) || slots.includes(d.id))) return;
    const r = putBadgeAt(slots, i, d.id);
    if (r.kind === "same") { setSel(i); setArmed(i); return; }
    commit(r.slots, r.kind, r.at);
  };
  const dropOnBox = (e) => {
    e.preventDefault();
    const d = dragRef.current;
    dragEnd();
    const at = d?.from === "slot" ? slots.indexOf(d.id) : -1;
    if (at < 0 || busy) return;
    const next = takeBadgeAt(slots, at);
    commit(next, "take", firstEmptySlot(next));
  };

  // 4열 — 빈 자리는 빈 홈 칸으로 채운다. 📌 2026-12-17 넘치면 쪽 넘기기(4 × 3칸 · 창 안 스크롤 없음)
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(items.length / WIN_PER));
  const pg = Math.min(page, pages - 1);
  const part = items.slice(pg * WIN_PER, pg * WIN_PER + WIN_PER);
  const cells = pages > 1 ? WIN_PER : Math.max(8, Math.ceil(items.length / 4) * 4);
  return (
    <div
      className={`fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-6${leaving ? " ux-out-bg" : ""}`}
      style={{ background: "rgba(0,0,0,0.45)" }}
      onClick={leaving ? undefined : onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="배지"
        aria-busy={busy || undefined}
        onClick={(e) => e.stopPropagation()}
        // 열림 tierIn · 닫힘 pop-out — PopShell 의 POP_CSS(가방이 열려 있는 동안 늘 실려 있다)
        className={`pop-anim${leaving ? " pop-out" : ""} relative w-full sm:max-w-[440px] max-h-[86dvh] sm:max-h-[88vh] overflow-hidden rounded-t-2xl sm:rounded-2xl shadow-[0_40px_90px_-30px_rgba(0,0,0,0.8)] flex flex-col`}
        style={{ background: "#131313" }}
      >
        {/* 📌 2026-10-11 가방과 같은 판 — 격자 + 번짐은 고른 칸의 배지 색(빈 칸이면 번짐 없음) · 칸은 「홈 칸」 */}
        <div aria-hidden className="absolute inset-0 lux-grid-bg-dark opacity-60 pointer-events-none"></div>
        <div aria-hidden className="absolute -top-28 -right-16 w-72 h-72 blur-[100px] rounded-full pointer-events-none" style={{ background: invGlowOf(slots[sel] ? info.get(slots[sel]) : null), transition: "background-color .5s ease" }}></div>

        {/* 모바일 바텀시트 손잡이 */}
        <div aria-hidden className="sm:hidden relative z-10 flex justify-center pt-2.5"><span className="w-10 h-1 rounded-full bg-white/20"></span></div>

        {/* 머리 — 가방과 같은 문법(아이콘 · 제목 · 수 · 닫기) */}
        <div className="relative z-10 shrink-0 px-5 sm:px-7 pt-4 sm:pt-6 flex items-center justify-between gap-4">
          <div className="min-w-0 flex items-center gap-3">
            <svg aria-hidden viewBox="0 0 24 24" className="w-[22px] h-[22px] shrink-0 text-white/55" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d={ICON_PATHS.shieldCheck} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-none">배지</h3>
            <span className="shrink-0 text-sm font-black text-white/40 tabular-nums">{badgeOrderOf(slots).length}/{MAX_BADGES}</span>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="shrink-0 w-9 h-9 rounded-full border border-white/15 text-white/55 hover:text-white hover:border-white/35 transition-colors flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2"><path d={ICON_PATHS.close} strokeLinecap="round" /></svg>
          </button>
        </div>

        <div
          className="relative z-10 min-h-0 flex-1 px-5 sm:px-7 pt-6"
          style={{ paddingBottom: "max(24px, env(safe-area-inset-bottom))" }}
        >
          {/* 단 배지 칸 — 1 · 2 · 3번(이름 옆 순서). 고른 칸은 흰 2px, 끌어다 놓는 중인 칸은 흐린 흰 테. 배지가 든 칸은 아래 유형색 띠 */}
          <div aria-label="배지 칸" className="flex justify-center gap-3 sm:gap-4">
            {slots.map((id, i) => {
              const b = id ? info.get(id) : null;
              const accent = b ? invAccentOf(b) : "";
              const on = sel === i;
              const shadow = slotShadow(on, !b, over === i && !on ? "0 0 0 2px rgba(255,255,255,0.45)" : "");
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${i + 1}번 칸${b ? ` · ${short(b.name)}` : ""}`}
                  title={b ? short(b.name) : undefined}
                  draggable={!!b && !busy}
                  onDragStart={b ? dragStart(id, "slot") : undefined}
                  onDragEnd={dragEnd}
                  onDragOver={(e) => { if (!dragRef.current) return; e.preventDefault(); if (over !== i) setOver(i); }}
                  onDragLeave={() => setOver((v) => (v === i ? -1 : v))}
                  onDrop={dropOnSlot(i)}
                  onClick={() => tapSlot(i)}
                  className={`relative shrink-0 w-[84px] h-[84px] sm:w-24 sm:h-24 flex items-center justify-center transition-[box-shadow] duration-150 ${SLOT_FOCUS}`}
                  style={{ background: SLOT_BG, boxShadow: shadow }}
                >
                  {b && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] pointer-events-none" style={{ background: accent }}></span>}
                  <span aria-hidden className={`absolute top-1.5 left-2 text-[10px] font-black tabular-nums leading-none pointer-events-none ${on ? "text-white" : "text-white/40"}`}>{i + 1}</span>
                  {b && <BadgeIn key={id} anim={ready.current}><InvIcon it={b} size={46} color={accent} /></BadgeIn>}
                </button>
              );
            })}
          </div>

          {/* 상자 — 가진 배지 전부. 단 배지는 칸 번호 표식 + 살짝 어둡게 */}
          <div
            className="mt-6"
            onDragOver={(e) => { if (dragRef.current?.from === "slot") e.preventDefault(); }}
            onDrop={dropOnBox}
          >
            <div className="grid grid-cols-4 gap-2">
              {Array.from({ length: cells }, (_, n) => {
                const it = part[n];
                if (!it) return <div key={`empty-${n}`} aria-hidden className="aspect-square" style={{ background: SLOT_BG, boxShadow: slotShadow(false, true) }}></div>;
                const accent = invAccentOf(it);
                const at = slots.indexOf(it.badgeId);
                return (
                  <button
                    key={it.badgeId}
                    type="button"
                    title={short(it.name)}
                    aria-label={at >= 0 ? `${short(it.name)} · ${at + 1}번 칸` : short(it.name)}
                    draggable={!busy}
                    onDragStart={dragStart(it.badgeId, "box")}
                    onDragEnd={dragEnd}
                    onClick={() => tapBadge(it.badgeId)}
                    className={`relative aspect-square min-w-0 flex flex-col items-center justify-center px-1 transition-[filter] hover:brightness-125 ${SLOT_FOCUS}`}
                    style={{ background: SLOT_BG, boxShadow: slotShadow(false) }}
                  >
                    <span aria-hidden className={`absolute inset-x-0 bottom-0 h-[3px] pointer-events-none ${at >= 0 ? "opacity-40" : ""}`} style={{ background: accent }}></span>
                    <span className={`w-full flex flex-col items-center pointer-events-none ${at >= 0 ? "opacity-40" : ""}`}>
                      <span aria-hidden className="mb-1.5 h-7 flex items-center justify-center">
                        <InvIcon it={it} size={28} color={accent} />
                      </span>
                      <BoxName text={short(it.name)} />
                    </span>
                    {at >= 0 && (
                      <span aria-hidden className="absolute top-1 right-1 w-[18px] h-[18px] rounded-full bg-white text-[#131313] text-[10px] font-black tabular-nums flex items-center justify-center pointer-events-none">
                        {at + 1}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {pages > 1 && <InvPager page={pg} pages={pages} onPage={(p) => { setPage(p); onTone?.(); }} />}
          </div>
        </div>
      </div>
    </div>
  );
};

// ══ 장착 판(2026-10-15 운영자 시안 equip2 — 「꾸미기」 탭 맨 위) ══
//    가운데 내 카드 작은 미리보기(카드 배경 · 카드 테두리 · 프로필 테두리를 한 벌로 — 글자 자리 없이), 왼쪽 칸 프로필 테두리 · 배지(n/3), 오른쪽 칸 카드 배경 · 카드 테두리.
//    칸에서 카드로 점선. 칸을 누르면 아래 목록이 그 종류로 걸러지고(고른 칸은 흰 테), 빈 칸은 점선 「+」. 착용 · 해제하면 칸 · 미리보기가 바로 바뀐다(가방이 든 값 그대로)
//    폰 — 판은 상세 위(가방 왼쪽 칸 자리), PC — 목록 칸 맨 위. 판 폭을 재서 자리를 정한다(처음 재기 전엔 높이만 잡아 둔다 — 아무것도 밀지 않게)
const CARD_W = 360, CARD_H = 556; // 미리보기 카드 판(봇 /레벨 카드 · 카드 배경 그림과 같은 크기) — 이 크기로 그려 줄인다

// 내 카드 작은 미리보기 — 360 × 556 판에 레벨 페이지 카드와 같은 부품(잉크 바탕 · 격자 · SkinFrame · 사진 + AvatarFrame)을 그리고 w 폭으로 줄인다.
//    SkinFrame 은 카드 테두리(skin)와 카드 배경(scene)을 받는다. 레벨 막대 자리(data-skin-bar)는 늘 두고, 기본 막대 모양은 배경이 없을 때만(막대 모양은 배경 몫)
//    카드 배경은 맨 아래 겹(SceneBack — lib/cardScenes). 📌 bar — 레벨바 키(2026-10-31 따로 끼운다 · ""/없음 기본 막대 — 배경은 막대를 바꾸지 않는다)
// 📌 info — 막대 진행(pct)만 쓴다. 카드에 글자는 넣지 않는다 — 프로필 · 레벨 바만(2026-10-17 운영자 "레벨도 빼 어수선하다 닉네임이랑"). bare — 막대 없이(목록 칸 그림)
// 📌 icons(2026-11-13 장착 판 「아이콘」 칸) — 카드 단추 줄 자리에 아이콘 셋(글자 없이): 유물이면 그 모양, 아니면 기본 선 아이콘. 장착 판 무대 카드만 켠다
// 📌 2026-12-17 단추 줄은 대시보드와 같은 칸 수 — 업적이 열린 곳(ACHIEVEMENTS_LIVE)은 넷, 아니면 셋. 고른 단추 아이콘(cardIcons — 단추마다 팩 키)이 있으면 그 도트 그림
export const ICON_KINDS_ON = ACHIEVEMENTS_LIVE ? CARD_ICON_KINDS : CARD_ICON_KINDS.filter((k) => k.v !== "trophy");
const ICON_KIND_SET = new Set(ICON_KINDS_ON.map((k) => k.v));
const ICON_KIND_LABEL = Object.fromEntries(CARD_ICON_KINDS.map((k) => [k.v, k.l]));
const CARD_ICONS = ACHIEVEMENTS_LIVE ? [["bag", 66], ["star", 142], ["bolt", 218], ["trophy", 294]] : [["bag", 78], ["star", 180], ["bolt", 282]], CARD_ICON_Y = 415;
// 장착 칸 「아이콘」 그림 — 단추 넷(셋) 2×2: 낀 단추는 도트 그림, 안 낀 단추는 흐린 선 아이콘
function IconQuad({ icons, px }) {
  return (
    <span className="grid grid-cols-2 gap-[3px]">
      {ICON_KINDS_ON.map((k) => (icons?.[k.v] ? <PixIcon key={k.v} pack={icons[k.v]} kind={k.v} px={px} /> : <LineIcon key={k.v} kind={k.v} px={px} className="text-white/25" />))}
    </span>
  );
}
// 📌 아이콘 설정 창(2026-12-17 운영자 「꾸미기 창 정리」 — 배지 창과 같은 판) — 위 단추 칸(인벤토리 · 시즌 패스 · 강화 · 업적)에서 단추를 고르고,
//    아래에서 그 단추 그림을 고른다(「기본」 + 그 단추 그림을 가진 팩). 고르면 바로 저장(배지 창처럼) · 쓰는 칸은 흐리게 + 흰 체크. 넘치면 쪽 넘기기
function IconWindow({ onClose, packs, icons, busy = false, onSave, onTone, leaving = false, start = "" }) {
  const [kind, setKind] = useState(() => (ICON_KIND_SET.has(start) ? start : ICON_KINDS_ON[0].v));
  const [page, setPage] = useState(0);
  const closeRef = useRef(null);
  const panelRef = useRef(null);
  const ready = useMountedRef();
  useFocusTrap(panelRef, !leaving);
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (leaving) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose, leaving]);
  const label = ICON_KIND_LABEL[kind] || "";
  const packOf = (p) => packs.find((x) => x.pack === p) || null;
  const rows = [{ pack: "", name: "기본", accent: "" }, ...packs.filter((x) => x.kinds.includes(kind))];
  const pages = Math.max(1, Math.ceil(rows.length / WIN_PER));
  const pg = Math.min(page, pages - 1);
  const part = rows.slice(pg * WIN_PER, pg * WIN_PER + WIN_PER);
  const cells = pages > 1 ? WIN_PER : Math.max(8, Math.ceil(rows.length / 4) * 4);
  const setN = ICON_KINDS_ON.filter((k) => icons?.[k.v]).length;
  const glowAccent = packOf(icons?.[kind])?.accent || "";
  const tapKind = (v) => {
    if (v === kind) return;
    setKind(v);
    setPage(0);
    onTone?.();
  };
  const tapPack = (p) => {
    if (busy) return;
    if ((icons?.[kind] || "") === p) { onTone?.(); return; }
    const next = { ...(icons || {}) };
    if (p) next[kind] = p;
    else delete next[kind];
    onSave(next, p ? `${packOf(p)?.name || p} ${label} 아이콘을 착용했습니다` : `${label} 아이콘을 기본으로 바꿨습니다`, !!p);
  };
  return (
    <div
      className={`fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-6${leaving ? " ux-out-bg" : ""}`}
      style={{ background: "rgba(0,0,0,0.45)" }}
      onClick={leaving ? undefined : onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="아이콘"
        aria-busy={busy || undefined}
        onClick={(e) => e.stopPropagation()}
        className={`pop-anim${leaving ? " pop-out" : ""} relative w-full sm:max-w-[440px] max-h-[86dvh] sm:max-h-[88vh] overflow-hidden rounded-t-2xl sm:rounded-2xl shadow-[0_40px_90px_-30px_rgba(0,0,0,0.8)] flex flex-col`}
        style={{ background: "#131313" }}
      >
        <div aria-hidden className="absolute inset-0 lux-grid-bg-dark opacity-60 pointer-events-none"></div>
        <div aria-hidden className="absolute -top-28 -right-16 w-72 h-72 blur-[100px] rounded-full pointer-events-none" style={{ background: glowAccent ? invGlowOf({ color: glowAccent }) : "rgba(0,0,0,0)", transition: "background-color .5s ease" }}></div>

        <div aria-hidden className="sm:hidden relative z-10 flex justify-center pt-2.5"><span className="w-10 h-1 rounded-full bg-white/20"></span></div>

        <div className="relative z-10 shrink-0 px-5 sm:px-7 pt-4 sm:pt-6 flex items-center justify-between gap-4">
          <div className="min-w-0 flex items-center gap-3">
            <LineIcon kind="bag" px={22} className="text-white/55" />
            <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-none">아이콘</h3>
            <span className="shrink-0 text-sm font-black text-white/40 tabular-nums">{setN}/{ICON_KINDS_ON.length}</span>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="shrink-0 w-9 h-9 rounded-full border border-white/15 text-white/55 hover:text-white hover:border-white/35 transition-colors flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2"><path d={ICON_PATHS.close} strokeLinecap="round" /></svg>
          </button>
        </div>

        <div className="relative z-10 min-h-0 flex-1 px-5 sm:px-7 pt-6" style={{ paddingBottom: "max(24px, env(safe-area-inset-bottom))" }}>
          {/* 단추 칸 — 고른 칸은 흰 2px, 팩을 쓰는 칸은 그 팩 색 띠 · 도트 그림, 기본은 흐린 선 아이콘 */}
          <div role="tablist" aria-label="단추" className="flex justify-center gap-3 sm:gap-4">
            {ICON_KINDS_ON.map((k) => {
              const p = icons?.[k.v] || "";
              const on = kind === k.v;
              return (
                <button key={k.v} type="button" role="tab" aria-selected={on} aria-label={`${k.l} 아이콘 ${p ? packOf(p)?.name || "" : "기본"}`} onClick={() => tapKind(k.v)} className={`shrink-0 flex flex-col items-center ${SLOT_FOCUS}`}>
                  <span className="relative w-[72px] h-[72px] sm:w-[84px] sm:h-[84px] flex items-center justify-center transition-[box-shadow] duration-150" style={{ background: SLOT_BG, boxShadow: slotShadow(on, !p) }}>
                    {p && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] pointer-events-none" style={{ background: packOf(p)?.accent || "#d4d4d4" }}></span>}
                    {p ? <BadgeIn key={p} anim={ready.current}><PixIcon pack={p} kind={k.v} px={48} /></BadgeIn> : <LineIcon kind={k.v} px={30} className="text-white/30" />}
                  </span>
                  <span className={`mt-2 text-[11px] font-black leading-none whitespace-nowrap ${on ? "text-white" : "text-white/45"}`}>{k.l}</span>
                </button>
              );
            })}
          </div>

          {/* 고를 그림 — 「기본」 + 이 단추 그림을 가진 팩. 지금 쓰는 칸은 흐리게 + 흰 체크(배지 창의 단 배지 표식과 같은 자리) */}
          <div className="mt-6">
            <div className="grid grid-cols-4 gap-2">
              {Array.from({ length: cells }, (_, n) => {
                const r = part[n];
                if (!r) return <div key={`empty-${n}`} aria-hidden className="aspect-square" style={{ background: SLOT_BG, boxShadow: slotShadow(false, true) }}></div>;
                const using = (icons?.[kind] || "") === r.pack;
                return (
                  <button
                    key={r.pack || "default"}
                    type="button"
                    aria-pressed={using}
                    aria-label={r.name}
                    onClick={() => tapPack(r.pack)}
                    className={`relative aspect-square min-w-0 flex flex-col items-center justify-center px-1 transition-[filter] hover:brightness-125 ${SLOT_FOCUS}`}
                    style={{ background: SLOT_BG, boxShadow: slotShadow(false) }}
                  >
                    {r.pack && <span aria-hidden className={`absolute inset-x-0 bottom-0 h-[3px] pointer-events-none ${using ? "opacity-40" : ""}`} style={{ background: r.accent }}></span>}
                    <span className={`w-full flex flex-col items-center pointer-events-none ${using ? "opacity-40" : ""}`}>
                      <span aria-hidden className="mb-1.5 h-8 flex items-center justify-center">
                        {r.pack ? <PixIcon pack={r.pack} kind={kind} px={32} /> : <LineIcon kind={kind} px={22} />}
                      </span>
                      <BoxName text={r.name} />
                    </span>
                    {using && (
                      <span aria-hidden className="absolute top-1 right-1 w-[18px] h-[18px] rounded-full bg-white text-[#131313] flex items-center justify-center pointer-events-none">
                        <svg viewBox="0 0 20 20" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="3"><path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {pages > 1 && <InvPager page={pg} pages={pages} onPage={(p) => { setPage(p); onTone?.(); }} />}
          </div>
        </div>
      </div>
    </div>
  );
}
export function EquipCard({ w, skin, scene, bar, frame, relic = null, cardIcons = null, image, name, info = null, bare = false, icons = false }) {
  const k = w / CARD_W;
  const sceneBar = barStyleOfKey(bar || "");
  const pct = info ? Math.max(0, Math.min(100, Number(info.pct) || 0)) : 42;
  const rOut = relicOut(relic), out = rOut || (!relic && isOutSkin(skin)); // 카드 밖으로 나오는 테두리 — 상자가 자르지 않고 배경 겹만 둥글게 자른다 · 유물(rOut)은 바탕 · 얇은 테도 비운다(테두리 모양이 곧 카드 모양)
  // 📌 유물(2026-11-02) — 입으면 배경 · 테두리 · 막대 · 프로필 테두리를 통째로 그린다(다른 꾸미기 겹은 감춘다)
  return (
    <div className={`relative ${out ? "" : "overflow-hidden"}`} style={{ width: w, height: Math.round(CARD_H * k), borderRadius: 24 * k, boxShadow: `${rOut ? "" : "0 0 0 1px rgba(255,255,255,0.12), "}0 18px 40px -18px rgba(0,0,0,0.85)` }}>
      <div className={`absolute left-0 top-0 ${out ? "" : "overflow-hidden"}`} style={{ width: CARD_W, height: CARD_H, borderRadius: 24, transform: `scale(${k})`, transformOrigin: "0 0", background: rOut ? undefined : "linear-gradient(180deg, #1b1b1b 0%, #131313 55%)" }}>
        {relic ? <RelicLayers pick={relic} pct={pct / 100} preview still={bare} /> : sceneMetaOf(scene) ? <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none" style={{ borderRadius: 24 }}><SceneBack scene={scene} /></div> : <div aria-hidden className="absolute inset-0 lux-grid-bg-dark opacity-70 pointer-events-none"></div>}
        {skin && !relic && <SkinFrame skin={skin} scene={scene} />}
        <div className="absolute flex items-center justify-center" style={{ left: 28, top: 28, width: 96, height: 96 }}>
          {!frame && !relic && <span aria-hidden className="absolute inset-0 rounded-full" style={{ boxShadow: "inset 0 0 0 6px rgba(255,255,255,0.12)" }}></span>}
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" draggable={false} className="relative rounded-full object-cover" style={{ width: 68, height: 68 }} />
          ) : (
            <span className="relative rounded-full bg-white/10 flex items-center justify-center text-2xl font-black text-white/60" style={{ width: 68, height: 68 }}>{(name || "?").slice(0, 1)}</span>
          )}
          {!relic && <AvatarFrame frame={frame} px={68} />}
        </div>
        {icons && CARD_ICONS.map(([kind, x], i) => (
          <span key={kind} aria-hidden className="absolute" style={{ left: x - 12, top: CARD_ICON_Y - 12, zIndex: 5 }}>
            {relic?.icon ? <RelicIcon kind={kind} style={relicIconOf(relic, kind)} core={relic.core} /> : !relic && cardIcons?.[kind] ? <PixIcon pack={cardIcons[kind]} kind={kind} px={24} /> : (
              <svg viewBox="0 0 24 24" className="block w-6 h-6 text-white/45" fill="none" stroke="currentColor" strokeWidth="1.8"><path d={ICON_PATHS[kind]} strokeLinecap="round" strokeLinejoin="round" /></svg>
            )}
          </span>
        ))}
        {bare || relic ? null : sceneBar === "ghostTrail" ? (
          <div data-skin-bar className="absolute" style={{ left: 40, right: 28, top: 333 }}><GhostTrailBar pct={pct} /></div>
        ) : sceneBar === "cloverVine" ? (
          <div data-skin-bar className="absolute" style={{ left: 28, right: 28, top: 333 }}><CloverVineBar pct={pct} /></div>
        ) : String(sceneBar).startsWith("ec") ? (
          <div data-skin-bar className="absolute" style={{ left: 28, right: 28, top: 334 }}><EcBar kind={sceneBar} pct={pct} /></div>
        ) : (
          <div data-skin-bar className="absolute rounded-full overflow-hidden" style={{ left: 28, right: 28, top: 334, height: 10, background: "rgba(255,255,255,0.1)" }}>
            <div className="h-full rounded-full bg-[#e91e3f]" style={{ width: `${pct}%` }}></div>
          </div>
        )}
      </div>
    </div>
  );
}



// ───────────────────────── 꾸미기 A 「장비창」 ─────────────────────────
// 📌 2026-10-16 운영자 시안 A 선택("a가 낫다" — .claude/mockups/inventory/options/option-A.png, "인벤 크기 늘려도 돼"):
//    왼쪽 무대(내 카드 크게 · 양옆 장착 칸 넷 · 점선 · 받침 빛) + 아래 고른 아이템 상세, 오른쪽 종류 칩 + 실제 모습 칸.
//    폰은 무대 → 칩 → 칸, 고르면 상세가 아래에 붙는다. 무대 카드는 입은 것 그대로(고른 것을 입혀 보지 않는다 — 시안 A)

// 실제 모습 칸 그림 — 카드 배경 · 카드 테두리는 작은 카드, 프로필 테두리는 사진 둘레, 그 밖(배지 등)은 아이콘
function LookArt({ it, size, image, name }) {
  // 📌 아이콘 팩(2026-12-17) — 가진 단추 그림(둘 이상이면 2×2 · 48 = 24칸 × 2배라 또렷하게). 목록 칸 · 상세 줄이 같은 그림
  if (it.iconPack) {
    const px = size >= 72 ? 48 : 24;
    const ks = (it.iconKinds || []).filter((k) => ICON_KIND_SET.has(k));
    if (ks.length > 1) {
      return (
        <span className="grid grid-cols-2 gap-1" style={{ width: px + 4, height: px + 4 }}>
          {ks.map((k) => <PixIcon key={k} pack={it.iconPack} kind={k} px={px / 2} />)}
        </span>
      );
    }
    return <PixIcon pack={it.iconPack} kind={ks[0] || it.iconKinds?.[0] || "bag"} px={px} />;
  }
  if (it.relicKey) return <RelicThumb pick={null} w={Math.round(size * 0.6)} />;
  if (it.sceneKey) return <EquipCard w={Math.round(size * 0.6)} scene={it.sceneKey} image={image} name={name} bare />;
  // 레벨바(2026-10-31) — 실제 막대 그대로(작은 카드에 넣으면 막대가 안 보였다 · 운영자 "본 디자인이랑 너무 다르자나"). 칸이 크면 2배(2px 도트 그대로 또렷하게)
  if (it.barKey) {
    const st = barStyleOfKey(it.barKey);
    const Bar = st === "ghostTrail" ? GhostTrailBar : st === "cloverVine" ? CloverVineBar : st === "ecGem" ? EcGemBar : st === "ecOrbit" ? EcOrbitBar : st === "ecBand" ? EcBandBar : st === "ecVein" ? EcVeinBar : st === "ecMeteor" ? EcMeteorBar : st === "ecWake" ? EcWakeBar : MYTH_BARS[st] || null;
    if (Bar) {
      const ec = String(st).startsWith("ec"); // 시즌 3 막대는 앞머리 장식이 커서 2배로 키우면 칸 밖으로 넘친다 — 칸 그대로 · 앞머리를 가운데쯤에
      const k = size >= 72 && !ec ? 2 : 1;
      const lead = st === "ghostTrail" ? 18 : 0; // 유령 꼬리 랜턴은 막대 왼쪽 18px 바깥
      const w = Math.max(24, Math.floor((size * 0.86) / k) - lead);
      return (
        <span className="relative block pointer-events-none" style={{ width: (w + lead) * k, height: 22 * k }}>
          <span className="absolute left-0 top-0 origin-top-left" style={{ transform: k > 1 ? `scale(${k})` : undefined, width: w + lead, paddingLeft: lead, paddingTop: 5 }}>
            <Bar pct={ec ? 45 : 72} />
          </span>
        </span>
      );
    }
  }
  const skin = it.skinKey || it.skinKeys?.[0];
  if (skin) return <EquipCard w={Math.round(size * 0.6)} skin={skin} image={image} name={name} bare />;
  const frame = it.frameKey || it.frameKeys?.[0];
  if (frame) {
    const px = Math.round(size * 0.44);
    return (
      <span className="relative flex items-center justify-center" style={{ width: px, height: px }}>
        <span className="absolute inset-0 rounded-full bg-white/10 flex items-center justify-center font-black text-white/50" style={{ fontSize: Math.round(px * 0.36) }}>{(name || "?").slice(0, 1)}</span>
        <AvatarFrame frame={frame} px={px} />
      </span>
    );
  }
  return <InvIcon it={it} size={Math.round(size * 0.5)} color={invAccentOf(it)} />;
}
// 목록 칸(A) — 홈 칸 · 실제 모습 · 이름 · 아래 띠, 착용은 꺾쇠 테, 고른 칸은 흰 테
// 📌 두 번 누르면 바로 착용 · 해제(2026-10-17 운영자 "꾸미기 더블 클릭하면 좀 착용하게 해주고") — 두 번째 누름(detail 2)은 고르기를 풀지 않게 건너뛴다
// 📌 2026-10-17 희귀도 장식 · 즐겨찾기 별은 가방 칸(InvSlot)과 같다(RarityDeco). 이름은 반짝이 위에 오게 relative
function LookTileA({ it, on, worn, onClick, onWear, image, name, fav = false }) {
  const accent = invAccentOf(it);
  const rar = rarOf(it);
  const born = useMountedRef();
  const nameRef = useRef(null);
  useNameFit(nameRef, 1, invShortName(it));
  return (
    <button type="button" data-look-uid={it.uid} onClick={(e) => { if (e.detail > 1) return; onClick(); }} onDoubleClick={onWear} title={it.name} aria-pressed={on}
      className={`relative flex flex-col items-center pt-2 pb-2.5 px-1.5 aspect-[5/6] transition-[filter] ${SLOT_FOCUS} ${on ? "" : "hover:brightness-125"}`}
      style={rarityTileStyle(rar, on)}>
      <RarityDeco r={rar} on={on} fav={fav} stripe={accent} />
      {worn && <WornMark accent={accent} anim={born.current} />}
      <span aria-hidden className="flex-1 min-h-0 w-full flex items-center justify-center pointer-events-none"><LookArt it={it} size={84} image={image} name={name} /></span>
      <span ref={nameRef} className="relative mt-0.5 w-full text-[10px] font-black leading-tight text-center text-white/85 break-keep [overflow-wrap:anywhere]">{invShortName(it)}</span>
    </button>
  );
}
// 장착 칸(A) — 칸 + 종류 · 이름
function SlotA({ slot, sel, onClick, S, labelW, lines = 2 }) {
  const { kind, name, empty, accent, art } = slot;
  return (
    <div className="flex flex-col items-center" style={{ width: labelW }}>
      <button type="button" aria-pressed={sel} aria-label={`${kind} · ${empty ? "비어 있음" : name}`} title={empty ? kind : name} onClick={onClick}
        className={`relative shrink-0 flex items-center justify-center transition-[filter] ${SLOT_FOCUS} ${sel ? "" : "hover:brightness-125"}`}
        style={{ width: S, height: S, background: SLOT_BG, boxShadow: slotShadow(sel, empty) }}>
        {!empty && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] pointer-events-none" style={{ background: accent }}></span>}
        {!empty && <span aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(closest-side, ${accent}2e, transparent)` }}></span>}
        {empty ? <span aria-hidden className="text-[20px] font-black leading-none text-white/30">+</span> : <span aria-hidden className="relative pointer-events-none flex items-center justify-center">{art(S)}</span>}
      </button>
      {lines > 0 && <FitLine text={kind} className="mt-1.5 text-[11px] font-bold leading-none text-white/45" />}
      {lines > 1 && <FitLine text={empty ? "" : name} className={`mt-1 text-[12px] font-black leading-tight ${empty ? "text-white/30" : "text-white/92"}`} />}
    </div>
  );
}
// 고른 아이템 상세(A · 가로 한 줄) — 무대 아래에서 착용 단추까지 한눈에(2026-10-16 — 긴 상세는 단추가 창 아래로 밀렸다).
//    글씨 · 색 · 단추는 다른 탭 상세(InvDetail)와 같다: 아이콘 홈 칸 · 종류(아이템 색) · 이름 · 상태(보유 중 초록) · 기간 · 흰 알약 단추
//    📌 2026-10-17 종류 글자(회색) · 아이콘 칸 띠 · 빛은 희귀도 색 · 착용 단추 옆 즐겨찾기 별(fav — null 이면 없음). 2026-10-18 등급 알약은 뺐다(아래)
// 📌 2026-12-17 꾸미기 창 정리 — 그림은 목록 칸과 같은 실제 모습(LookArt · look: 내 사진 · 이름). 단추 자리 고정: 맨 오른쪽 「착용 / 착용 해제」, 그 왼쪽 테 단추 하나(setBtn — 배지 설정 · 커스텀 · 아이콘 설정)
function DetailRow({ it, worn, busy, onWear, setBtn = null, fav = null, onFav, kindText = "", look = null }) {
  const accent = invAccentOf(it);
  const rar = rarOf(it);
  const dday = ddayOf(it);
  // 종류 글자 — 서버가 정한 분류(categoryLabel), 없는 칸(옛 응답)만 꾸미기 키 → 유형 이름
  const kind = kindText || it.categoryLabel || (it.sceneKey ? "카드 배경" : it.skinKey ? "카드 테두리" : it.barKey ? "레벨바" : it.frameKey ? "프로필 테두리" : it.badgeId ? "프로필 배지" : itemTypeLabel(it.type || it.kind));
  const from = { shop: "상점", pass: "시즌 패스", event: "이벤트 패스", invite: "친구 초대", explore: "항해", grant: "지급", season: "시즌 보상", trial: "체험" }[it.source] || "";
  // 서버 부스터 혜택(부스팅 중인 동안 가진 것 — lib/inventory.js (C))은 기간 대신 출처 한 마디
  const sub = it.source === "booster" ? "서버 부스터" : [from, it.expiresAt ? (dday !== null ? `D-${dday}` : "기간제") : "영구"].filter(Boolean).join(" · ");
  // 📌 아래 줄 — 꾸미기는 「적용 범위」 아래 줄에 「대시보드 / …」(2026-10-18 운영자 — 예전「효과  프로필 배지」), 그 밖은 첫 효과 줄
  const scope = invScopeOf(it);
  const fx = scope ? "" : invEffectLinesOf(it)[0] || "";
  const line = fx ? `효과  ${fx}` : "";
  const btn = (on, pad = "px-7") => `shrink-0 h-10 ${pad} rounded-full text-[12px] font-black transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-60 ${on ? "border border-white/25 hover:border-white/45 text-white/85 hover:text-white" : "bg-white text-[#131313] hover:bg-white/90"}`;
  return (
    // 📌 2026-10-18 운영자 "카드 디자인 하지 말라고 · 기껏 없앴는데 왜 자꾸 만드냐고" — 상세 줄은 상자(테 · 바탕 · 둥근 모서리) 없이 창 바탕 위에 바로. 다시 감싸지 말 것
    // 📌 2026-10-18 운영자 "카드 상자를 뺐으면 그만큼 넓어졌지? 그에 맞는 UI로" — 상자 안쪽 여백(좌우 16)만큼 넓어진 줄을 가로 칸으로 나눠 쓴다:
    //    [아이콘 80] [종류 · 이름 · 출처] [적용 범위(꾸미기) · 효과(그 밖) — 이름 칸 옆 따로 한 칸] … [즐겨찾기 · 착용]. 세로로 쌓던 적용 범위가 옆으로 가 줄이 낮아지고
    //    가운데 빈자리가 없어진다. 좁은 PC 폭(640~760)에서는 넘치는 칸부터 다음 줄로 접힌다(단추는 늘 오른쪽)
    <div className="py-1">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <span className="relative shrink-0 w-20 h-20 flex items-center justify-center" style={{ background: rarityTileStyle(rar, false).background, boxShadow: slotShadow(false) }}>
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: stripeOf(rar, accent) }}></span>
          <LookArt it={it} size={80} image={look?.image || ""} name={look?.name || ""} />
        </span>
        {/* 📌 2026-10-18 운영자 "알약 디자인 집어 치우라고" — 꾸미기 상세 줄은 알약 없이 종류 글자(회색)만. 희귀도는 아이콘 칸 아래 띠 · 빛(폰 상세 줄 DetailMini 와 같다) */}
        <div className="min-w-[120px] flex-1">
          <p className="text-[11px] font-bold leading-tight text-white/45 break-keep">{kind}</p>
          <p className="mt-1.5 text-[18px] font-black text-white leading-tight break-keep [overflow-wrap:anywhere]">{invShortName(it)}</p>
          <p className="mt-2 text-[11px] font-bold leading-none text-white/45">{sub}</p>
        </div>
        {(scope || fx) && (
          <div className="min-w-[96px] max-w-[260px] shrink">
            <p className="text-[11px] font-bold leading-none text-white/45">{scope ? "적용 범위" : "효과"}</p>
            <p className="mt-2 text-[13px] font-bold leading-snug text-white/80 break-keep">{scope || fx}</p>
          </div>
        )}
        <div className="ml-auto shrink-0 flex items-center gap-2">
          {fav != null && <FavButton on={fav} onToggle={onFav} size="w-10 h-10" />}
          {/* 테 단추는 여백을 좁혀(px-5) 1440 PC 줄에 착용 단추까지 한 줄로 — 「아이콘 설정」이 길어 단추가 다음 줄로 접히며 무대가 작아졌다(12/17 실측) */}
          {setBtn && <button type="button" onClick={setBtn.onClick} className={btn(true, "px-5")}>{setBtn.label}</button>}
          {/* 착용 단추는 폭 고정(96) — 「착용」 ↔ 「착용 해제」로 바뀌어도 옆 단추 · 줄이 밀리지 않게 */}
          <button type="button" disabled={busy} onClick={onWear} className={`${btn(worn, "px-0")} w-24`}>{worn ? "착용 해제" : "착용"}</button>
        </div>
      </div>
    </div>
  );
}
// 📌 배지 줄(2026-11-13 운영자 "배지는 카드에 적용이 되지 않는데 UI 는 카드에 표기되는 것 같다" — 시안 relicstage.mjs 합격 "좋네")
//    배지는 카드가 아니라 랭킹 이름 옆에 붙는다 → 장착 판 아래 따로: 배지 칸 ── 점선 ── 랭킹 이름 줄(순위 · 사진 · 이름 · 단 배지 자리 점선 테 · 레벨)
function BadgeStrip({ slot, sel, onClick, info, image, name, S = 48, phone = false }) {
  const list = Array.isArray(slot?.list) ? slot.list : [];
  return (
    <div className="flex items-center">
      <button type="button" aria-pressed={sel} aria-label={`${slot.kind} · ${slot.empty ? "비어 있음" : slot.name}`} title={slot.empty ? slot.kind : slot.name} onClick={onClick}
        className={`relative shrink-0 flex items-center justify-center transition-[filter] ${SLOT_FOCUS} ${sel ? "" : "hover:brightness-125"}`}
        style={{ width: S, height: S, background: SLOT_BG, boxShadow: slotShadow(sel, slot.empty) }}>
        {!slot.empty && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] pointer-events-none" style={{ background: slot.accent }}></span>}
        {slot.empty ? <span aria-hidden className="text-[18px] font-black leading-none text-white/30">+</span> : <span aria-hidden className="relative pointer-events-none flex items-center justify-center">{slot.art(S)}</span>}
      </button>
      {!phone && (
        <span className="shrink-0 ml-3 w-[58px]">
          <span className="block text-[11px] font-bold leading-none text-white/45">배지</span>
          <span className="block mt-1 text-[11px] font-black leading-none text-white/70 tabular-nums">{slot.kind.replace(/^배지s*/, "")}</span>
        </span>
      )}
      <span aria-hidden className={`relative flex-1 ${phone ? "min-w-[14px] max-w-[28px] ml-2" : "min-w-[20px] max-w-[64px]"} h-px border-t border-dashed border-white/35`}><span className="absolute -right-[3px] -top-[3px] w-[5px] h-[5px] rounded-full bg-white/70"></span></span>
      <div className={`min-w-0 flex-1 flex items-center ${phone ? "min-h-11 py-1 px-3" : "min-h-11 py-1 px-3.5"} rounded-xl bg-white/[0.04] shadow-[0_0_0_1px_rgba(255,255,255,0.06)]`}>
        {info?.rank ? <span className="shrink-0 w-6 mr-1.5 text-center text-[12px] font-black text-white/45 tabular-nums">{info.rank}</span> : null}
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" draggable={false} className="shrink-0 w-[26px] h-[26px] rounded-full object-cover" />
        ) : (
          <span className="shrink-0 w-[26px] h-[26px] rounded-full bg-white/10 flex items-center justify-center text-[11px] font-black text-white/60">{(name || "?").slice(0, 1)}</span>
        )}
        <span className="min-w-0 ml-2.5 text-[13px] font-black leading-tight text-white break-all">{name || "—"}</span>
        <span className={`shrink-0 ml-2 inline-flex items-center gap-0.5 rounded-[5px] p-[3px] outline-dashed outline-1 outline-white/40 ${list.length ? "" : "w-[42px] h-[22px]"}`}>
          {list.slice(0, MAX_BADGES).map((b, i) => (
            <span key={b.itemId || b.uid || i} className="inline-flex w-4 h-4"><ItemIcon icon={b.icon} imageUrl={b.imageUrl} type={b.type} size={16} color={invAccentOf(b)} /></span>
          ))}
        </span>
        {!phone && info?.level ? <span className="shrink-0 ml-auto pl-3 text-[11px] font-black text-white/40 tabular-nums">LV {info.level}</span> : null}
      </div>
    </div>
  );
}
// 📌 2026-11-14 무대 카드 — 꾸밈(카드 배경 · 테두리 · 레벨바 · 프로필 테두리 · 유물)이 바뀌면(칸 고르기 · 착용 · 모두 해제) 0.18s 겹쳐 넘긴다:
//    새 카드는 아래에 바로 그리고, 옛 카드를 위에 잠깐 남겨 흐리게 걷는다. press — 값이 오르면(착용 순간) 카드가 한 번 살짝 눌렸다 돌아온다. 움직임 줄이기면 둘 다 없음
const cardSigOf = (c) => JSON.stringify([c.skin || "", c.scene || "", c.bar || "", c.frame || "", c.relic || null, c.cardIcons || null]);
function StageCard({ w, card, press = 0, ...rest }) {
  const sig = cardSigOf(card);
  const [cur, setCur] = useState({ sig, card });
  const [old, setOld] = useState(null);
  if (cur.sig !== sig) {
    setCur({ sig, card });
    setOld(motionOff() ? null : { sig: cur.sig, card: cur.card, n: (old?.n || 0) + 1 });
  }
  useEffect(() => {
    if (!old) return undefined;
    const t = setTimeout(() => setOld(null), 200);
    return () => clearTimeout(t);
  }, [old]);
  const boxRef = useRef(null);
  const pressSeen = useRef(press);
  useEffect(() => {
    if (pressSeen.current === press) return;
    pressSeen.current = press;
    const el = boxRef.current;
    if (!el || typeof el.animate !== "function" || motionOff()) return;
    el.animate([{ transform: "scale(1)" }, { transform: "scale(0.96)", offset: 0.4 }, { transform: "scale(1)" }], { duration: 240, easing: "ease-out" });
  }, [press]);
  return (
    <div ref={boxRef} className="relative">
      <EquipCard w={w} {...card} {...rest} />
      {old && (
        <div key={old.n} aria-hidden className="absolute inset-0 inv-card-out pointer-events-none">
          <EquipCard w={w} {...old.card} {...rest} />
        </div>
      )}
    </div>
  );
}
// 폰 무대(A) — 카드(글자 없이 꾸미기 모습만) + 아래 한 줄 칸 넷(종류 이름만). 2026-10-16 "폰쪽은 너무 답답해 · 너무 세부적인 걸 다 들어가게 하지마"
//    📌 2026-11-13 칸 다섯(카드 배경 · 카드 테두리 · 레벨바 · 프로필 테두리 · 아이콘) + 아래 배지 줄(BadgeStrip)
function StageMini({ slots, slotOn, onSlot, card, info, glow, image, name, onClearAll, clearOff, label = "장착 중", press = 0 }) {
  const order = ["scene", "skin", "bar", "frame", "icon"]; // 2026-10-31 레벨바 칸(카드 배경에서 뗐다) · 2026-11-13 배지 → 아이콘(배지는 아래 줄)
  const short = { scene: "카드 배경", skin: "카드 테두리", bar: "레벨바", frame: "프로필 테두리", icon: "아이콘" };
  return (
    <div className="relative shrink-0 rounded-[14px] border border-white/[0.06] bg-black/30 overflow-hidden">
      <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(60% 46% at 50% 36%, ${glow}, transparent 72%)` }}></div>
      <div className="relative flex items-center justify-between px-4 pt-3.5">
        <span key={label} className="ux-fade text-[11px] font-black text-white/50">{label}</span>
        <button type="button" disabled={clearOff} onClick={onClearAll}
          className="shrink-0 h-7 px-3.5 rounded-full border border-white/15 text-[11px] font-black leading-[26px] text-white/70 hover:text-white hover:border-white/35 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-35 disabled:pointer-events-none">
          모두 해제
        </button>
      </div>
      <div className="relative flex justify-center pt-3 pb-5">
        <span aria-hidden className="absolute bottom-2 left-1/2 -translate-x-1/2 w-[62%] h-5 rounded-[50%] pointer-events-none" style={{ background: `radial-gradient(closest-side, ${glow}, transparent)` }}></span>
        <div style={{ filter: "drop-shadow(0 12px 18px rgba(0,0,0,0.55))" }}><StageCard w={170} card={card} press={press} info={info} image={image} name={name} icons /></div>
      </div>
      <div className="relative grid grid-cols-5 gap-1.5 px-3 pb-4">
        {order.map((id) => {
          const sl = slots[id];
          const sel = slotOn === id;
          return (
            <button key={id} type="button" aria-pressed={sel} aria-label={`${sl.kind} · ${sl.empty ? "비어 있음" : sl.name}`} onClick={() => onSlot(id)} className={`min-w-0 flex flex-col items-center ${SLOT_FOCUS}`}>
              <span className="relative w-[52px] h-[52px] flex items-center justify-center" style={{ background: SLOT_BG, boxShadow: slotShadow(sel, sl.empty) }}>
                {!sl.empty && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: sl.accent }}></span>}
                {sl.empty ? <span aria-hidden className="text-[18px] font-black leading-none text-white/30">+</span> : <span aria-hidden className="pointer-events-none flex items-center justify-center">{sl.art(52)}</span>}
              </span>
              <FitLine text={short[id]} className={`mt-1.5 text-[10px] font-bold leading-none ${sel ? "text-white" : "text-white/45"}`} />
            </button>
          );
        })}
      </div>
      <div className="relative mx-3 mb-4 pt-3.5 border-t border-white/[0.07]">
        <BadgeStrip slot={slots.badge} sel={slotOn === "badge"} onClick={() => onSlot("badge")} info={info} image={image} name={name} S={52} phone />
      </div>
    </div>
  );
}
// 폰 상세(A) — 아래에 붙는 얇은 줄: 아이콘 · 이름 · 단추만
//    📌 2026-10-17 알약 없이(최소) — 아이콘 칸 띠만 희귀도 색, 단추 앞에 작은 즐겨찾기 별(fav — null 이면 없음)
function DetailMini({ it, worn, busy, onWear, setBtn = null, fav = null, onFav, look = null }) {
  const accent = invAccentOf(it);
  const rar = rarOf(it);
  // 단추가 둘(설정 · 착용)이면 단추 여백 · 사이를 좁혀 이름 자리를 남긴다(이름이 「크리스 / 마스」로 꺾이던 것 · 12/17 실측)
  const tight = !!setBtn;
  const btn = (on) => `shrink-0 h-9 ${tight ? "px-3.5" : "px-5"} rounded-full text-[12px] font-black transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-60 ${on ? "border border-white/25 text-white/85" : "bg-white text-[#131313]"}`;
  return (
    <div className={`flex items-center ${tight ? "gap-2" : "gap-3"}`}>
      <span className="relative shrink-0 w-11 h-11 flex items-center justify-center" style={{ background: SLOT_BG, boxShadow: slotShadow(false) }}>
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: stripeOf(rar, accent) }}></span>
        <LookArt it={it} size={44} image={look?.image || ""} name={look?.name || ""} />
      </span>
      {/* 이름은 자르지 않고 줄을 바꾼다(운영자 「글자 잘림 금지」 — 단추가 둘이면 자리가 좁다) */}
      <p className="min-w-0 flex-1 text-[14px] font-black leading-tight text-white break-keep [overflow-wrap:anywhere]">{invShortName(it)}</p>
      {fav != null && <FavButton on={fav} onToggle={onFav} />}
      {setBtn && <button type="button" onClick={setBtn.onClick} className={btn(true)}>{setBtn.label}</button>}
      <button type="button" disabled={busy} onClick={onWear} className={btn(worn)}>{worn ? "착용 해제" : "착용"}</button>
    </div>
  );
}
// 무대(A) — 내 카드 · 양옆 칸 넷 · 점선 · 받침 빛. 폭을 재서 카드 · 칸 자리를 정한다
// 📌 fitH(2026-11-13 운영자 "꾸미기에서 꾸미는 곳 스크롤 되는 문제 좀 없애") — 이 판이 쓸 수 있는 높이(왼쪽 칸 높이 − 상세 줄). 넘치면 칸 · 카드를 줄이고,
//    그래도 넘치면 칸 이름 둘째 줄(아이템 이름) → 첫째 줄(종류)까지 뺀다. 0 이면 예전 크기 그대로. 머리 44 + 판 여백 24 + 배지 줄 69 + 여유 4 = STAGE_FIX
const STAGE_FIX = 44 + 24 + 69 + 4;
function StageA({ slots, slotOn, onSlot, card, info, glow, image, name, onClearAll, clearOff, label = "장착 중", fitH = 0, press = 0 }) {
  const boxRef = useRef(null);
  const [W, setW] = useState(0);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const fit = () => setW(Math.round(el.clientWidth));
    fit();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  const big = W >= 520;
  const avail = fitH > 0 ? fitH - STAGE_FIX : Infinity;
  // 📌 2026-10-31 레벨바 칸 — 오른쪽 셋(카드 배경 · 카드 테두리 · 레벨바), 왼쪽 둘. 칸 하나 높이 = 칸 + 이름 두 줄(SlotA · 한 줄이면 18)
  const LINE = [4, 18, 36]; // 칸 이름 줄 수(0 · 1 · 2)마다 칸 아래 높이
  const need = (s, n) => 3 * (s + LINE[n]) + 12;
  let S = big ? 80 : 60, lines = 2;
  while (need(S, lines) > avail && S > 60) S -= 4;
  if (need(S, lines) > avail) lines = 1;
  while (need(S, lines) > avail && S > 48) S -= 4;
  if (need(S, lines) > avail) lines = 0;
  while (need(S, lines) > avail && S > 44) S -= 4;
  const cwH = avail < Infinity ? Math.floor(((avail - 26) * CARD_W) / CARD_H) : 999;
  const cw = Math.max(88, Math.min(big ? 220 : Math.min(150, Math.max(120, W - 2 * 92)), cwH)), ch = Math.round((cw * CARD_H) / CARD_W);
  const labelW = big ? 132 : 86;
  const gap = Math.max(4, Math.min(big ? 64 : 22, Math.floor((W - cw - 2 * labelW) / 2) - 4));
  const blockH = S + LINE[lines];
  const H = Math.max(ch + 26, 3 * blockH + 12);
  const cardX = Math.round((W - cw) / 2), cardY = Math.max(4, Math.round((H - 22 - ch) / 2));
  const colL = cardX - gap - labelW, colR = cardX + cw + gap;
  const step3 = Math.floor((H - 4 - blockH) / 2);
  const layout = [
    { id: "frame", side: -1, y: Math.round(cardY + ch * 0.1), ty: 0.14 },
    { id: "icon", side: -1, y: Math.round(cardY + ch * 0.56), ty: CARD_ICON_Y / CARD_H }, // 2026-11-13 배지 자리 → 아이콘(카드 단추 줄로). 배지는 아래 줄(BadgeStrip)
    { id: "scene", side: 1, y: 0, ty: 0.3 },
    { id: "skin", side: 1, y: step3, ty: 0.48 },
    { id: "bar", side: 1, y: 2 * step3, ty: 0.62 },
  ];
  return (
    <div className="relative shrink-0 rounded-[14px] border border-white/[0.06] bg-black/30 overflow-hidden">
      <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(60% 52% at 50% 40%, ${glow}, transparent 72%)`, transition: "background .5s ease" }}></div>
      <div className="relative flex items-center justify-between px-4 sm:px-5 pt-3.5 sm:pt-4">
        <span key={label} className="ux-fade text-[11px] font-black text-white/50">{label}</span>
        <button type="button" disabled={clearOff} onClick={onClearAll}
          className="shrink-0 h-7 px-3.5 rounded-full border border-white/15 text-[11px] font-black leading-[26px] text-white/70 hover:text-white hover:border-white/35 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-35 disabled:pointer-events-none">
          모두 해제
        </button>
      </div>
      <div ref={boxRef} className="relative mx-3 sm:mx-5 mt-2 mb-4" style={{ height: W ? H : Math.max(Math.round((220 * CARD_H) / CARD_W) + 26, 3 * 116 + 12) }}>
        {W > 0 && (
          <>
            <span aria-hidden className="absolute rounded-[50%] pointer-events-none" style={{ left: cardX - cw * 0.3, top: cardY + ch - 6, width: cw * 1.6, height: 22, background: `radial-gradient(closest-side, ${glow}, transparent)` }}></span>
            <svg aria-hidden width={W} height={H} className="absolute inset-0 pointer-events-none">
              {layout.map((l) => {
                const s = slots[l.id];
                const sx = l.side < 0 ? colL + labelW / 2 + S / 2 : colR + labelW / 2 - S / 2;
                const sy = l.y + S / 2;
                const ex = l.side < 0 ? cardX : cardX + cw;
                const ey = cardY + Math.round(l.ty * ch);
                const mx = Math.round((sx + ex) / 2);
                const c = s.empty ? "rgba(255,255,255,0.18)" : s.accent;
                return (
                  <g key={l.id}>
                    <path d={`M${sx} ${sy}H${mx}V${ey}H${ex}`} fill="none" stroke={c} strokeOpacity={s.empty ? 1 : 0.45} strokeWidth="1.2" strokeDasharray="3 3" />
                    <circle cx={ex} cy={ey} r="2.5" fill={c} fillOpacity={s.empty ? 1 : 0.85} />
                  </g>
                );
              })}
            </svg>
            <div className="absolute" style={{ left: cardX, top: cardY, filter: "drop-shadow(0 14px 22px rgba(0,0,0,0.6))" }}>
              <StageCard w={cw} card={card} press={press} image={image} name={name} info={info} icons />
            </div>
            {layout.map((l) => (
              <div key={l.id} className="absolute" style={{ left: l.side < 0 ? colL : colR, top: l.y }}>
                <SlotA slot={slots[l.id]} sel={slotOn === l.id} onClick={() => onSlot(l.id)} S={S} labelW={labelW} lines={lines} />
              </div>
            ))}
          </>
        )}
      </div>
      <div className="relative mx-3 sm:mx-5 mb-3 pt-3 border-t border-white/[0.07]">
        <BadgeStrip slot={slots.badge} sel={slotOn === "badge"} onClick={() => onSlot("badge")} info={info} image={image} name={name} S={40} />
      </div>
    </div>
  );
}



// 📌 가방 — 인벤토리를 대시보드에 펼치지 않고 오버레이로 연다.
//    껍데기는 TierModal 과 같은 문법(모바일 바텀시트 / 데스크톱 모달, 잉크 패널).
//    스크롤 잠금은 손대지 않는다 — 루트 className 에 "fixed inset-0" 이 붙어 있고
//    z-index 가 50 이상이면 ScrollLock 이 알아서 건다(iOS 대응 포함).
// 📌 cardSkin: 서버(my-items)가 준 지금 쓰는 스킨 키("" 이면 기본 카드). 착용 · 해제는 가방이 직접 저장하고(POST /api/xp/card-skin)
//    결과를 바로 보여 준다 — 다음 폴링으로 같은 값이 오면 그대로. onSkinChange(키) 가 있으면 부모에도 알린다(프로필 카드 장식)
// 📌 badges: 서버(my-items)가 준 지금 단 배지 목록(순서 = 이름 옆 자리). 배지 창(BadgeWindow)에서 바꿀 때마다 POST /api/xp/badge { order } 로 저장하고
//    onBadgesChange(목록) 로 부모에 알린다(스킨과 같은 흐름)
// 📌 avatarFrame: 서버(my-items)가 준 지금 쓰는 테두리 키("" 이면 없음). POST /api/xp/avatar-frame 로 저장하고 onFrameChange(키) 로 부모에 알린다(스킨과 같은 흐름)
// 📌 cardScene: 서버(my-items)가 준 지금 쓰는 카드 배경 키("" 이면 없음). POST /api/xp/card-scene 로 저장하고 onSceneChange(키) 로 부모에 알린다(카드 테두리와 같은 흐름 · 따로 고르고 함께 입는다)
// 📌 관리자 체험(2026-10-15 운영자 "관리자만 인벤토리에서 아무 아이템 꺼내서 써볼 수 있게 · 테스트 서버에서만") —
//    테스트 사이트(localhost)에서 관리자에게만 「체험」 탭: 모든 카드 배경 · 카드 테두리 · 레벨바 · 프로필 테두리를 가진 것처럼 끼워 본다(레벨바 2026-10-31).
//    안 가진 것을 끼우면 서버에 저장하지 않고 이 브라우저(localStorage)에만 — 실서버 DB · 봇 카드엔 안 간다. 가진 것을 끼우거나 해제하면 체험 값을 지우고 원래대로 저장
//    📌 2026-10-17 체험 탭 · 체험 값 덧씌우기는 관리자로 보는 중(useAdminView().admin)일 때만 — 「유저 화면으로 보기」나 같은 브라우저의 다른 계정엔 서버 값 그대로
const TRIAL_KEY = "inv-trial-v1";
const isTestHost = () => typeof window !== "undefined" && ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
export const readTrial = () => {
  if (!isTestHost()) return {};
  try { const t = JSON.parse(localStorage.getItem(TRIAL_KEY) || "{}"); return t && typeof t === "object" ? t : {}; } catch { return {}; }
};
const writeTrial = (patch) => {
  try {
    const t = { ...readTrial(), ...patch };
    for (const k of Object.keys(t)) if (!t[k]) delete t[k];
    localStorage.setItem(TRIAL_KEY, JSON.stringify(t));
  } catch {}
};
// 조회 결과(me · my-items)에 체험 값을 얹는다 — 레벨 페이지 keepSaved 가 부른다(체험 값이 없거나 on 이 아니면 그대로 · on = 관리자로 보는 중)
export const applyTrial = (data, on) => {
  if (!data || !on) return data;
  const t = readTrial();
  // 📌 펫 — 테스트 사이트 관리자는 아직 낀 펫이 없으면 처음부터 아기 펭귄이 카드 위에(2026-11-07 운영자 "카드 위로 나오게 해"). 해제하면 PET_NONE 으로 남겨 다시 안 나온다
  const trialPet = !PETS_ON ? "" : t.pet && t.pet !== PET_NONE ? t.pet : !t.pet && !data.pet && isTestHost() ? "penguin" : "";
  if (!t.skin && !t.scene && !t.bar && !t.frame && !t.relic && !t.icons && !trialPet && t.pet !== PET_NONE) return data;
  return { ...data, ...(trialPet ? { pet: petInfoOf(null, trialPet) } : t.pet === PET_NONE ? { pet: null } : {}), ...(t.skin ? { cardSkin: t.skin } : {}), ...(t.scene ? { cardScene: t.scene } : {}), ...(t.bar ? { cardBarPick: t.bar, cardBar: t.bar } : {}), ...(t.frame ? { avatarFrame: t.frame } : {}), ...(t.relic && typeof t.relic === "object" ? { relic: normPick(t.relic) } : {}), ...(t.icons && typeof t.icons === "object" ? { cardIcons: t.icons } : {}) };
};
// 📌 펫 체험 칸(2026-11-07) — 안 가진 펫을 「펫」 탭에 아이템 모양으로(꾸미기 체험과 같다 — 이 브라우저에만, 서버 저장 없음). 자란 값은 0
function trialPetsOf(owned) {
  const has = new Set(owned.filter((it) => it.petKey).map((it) => it.petKey));
  return PETS.filter((p) => !has.has(p.v)).map((p) => ({
    uid: `trial:pet:${p.v}`, kind: "cosmetic", type: "cosmetic", name: p.l, categoryLabel: "펫", shortName: p.l, description: "", icon: "", imageUrl: petArtOf(p.v), color: "#45b4ff",
    status: "completed", days: 0, expiresAt: null, provisional: false, acquiredAt: null, renewId: "", siteOnly: false, source: "trial", rewardLevel: null,
    trial: true, effectLines: [], effectCustom: false, isCosmetic: true, scopeLabel: scopeLabelOfKind("pet"), orderRef: "", petKey: p.v, petInfo: petInfoOf(null, p.v),
  }));
}
// 「펫」 탭에 체험 칸 넣기 — 탭이 없으면 유형 표 순서 자리에 새로
function withTrialPets(groups, extra) {
  if (!extra.length) return groups;
  if (groups.some((g) => g.id === "pet")) return groups.map((g) => (g.id === "pet" ? { ...g, items: [...g.items, ...extra] } : g));
  const at = groups.findIndex((g) => g.id === "timed" || (g.id !== "all" && (INV_GROUP_ORDER[g.id] ?? -1) > INV_GROUP_ORDER.pet));
  const row = { ...invGroup("pet"), items: extra };
  return at < 0 ? [...groups, row] : [...groups.slice(0, at), row, ...groups.slice(at)];
}
// 체험 칸 — 가진 것은 빼고 모든 키를 아이템 모양으로(가방 칸 · 상세가 그대로 그린다)
function trialItemsOf(owned) {
  const has = { skin: new Set(), scene: new Set(), bar: new Set(), frame: new Set(), icon: new Set() };
  for (const it of owned) {
    if (it.skinKey) has.skin.add(it.skinKey);
    (it.skinKeys || []).forEach((k) => has.skin.add(k));
    if (it.sceneKey) has.scene.add(it.sceneKey);
    if (it.barKey) has.bar.add(it.barKey);
    if (it.frameKey) has.frame.add(it.frameKey);
    (it.frameKeys || []).forEach((k) => has.frame.add(k));
    if (it.iconPack && (it.iconKinds || []).length > 1) has.icon.add(it.iconPack);
  }
  const mk = (kind, key, head, label, art, color) => ({
    uid: `trial:${kind}:${key}`, kind: "cosmetic", type: "cosmetic", name: `${head} · ${label}`, categoryLabel: head, shortName: label, description: "", icon: `art:${art}`, imageUrl: "", color,
    status: "completed", days: 0, expiresAt: null, provisional: false, acquiredAt: null, renewId: "", siteOnly: false, source: "trial", rewardLevel: null,
    // 📌 꾸미기 — 효과 줄 없이 적용 범위(그 종류의 자동 값 — 가방 칸과 같은 칸 이름)
    trial: true, effectLines: [], effectCustom: false, isCosmetic: true,
    scopeLabel: scopeLabelOfKind(kind === "scene" ? "cardScene" : kind === "skin" ? "cardSkin" : kind === "bar" ? "cardBar" : "avatarFrame"), orderRef: "",
    ...(kind === "scene" ? { sceneKey: key } : kind === "skin" ? { skinKey: key } : kind === "bar" ? { barKey: key } : { frameKey: key }),
  });
  // 📌 유물 「사건의 지평선」(2026-11-02) — 안 가진 관리자만 체험으로(이 브라우저에만 · 서버 저장 없음)
  const relicOwned = owned.some((it) => it.relicKey === RELIC_KEY);
  const relicIt = {
    ...mk("relic", RELIC_KEY, "아이템", RELIC_NAME, "", RELIC_COLOR), uid: `trial:relic:${RELIC_KEY}`, icon: "art:relic-horizon", relicKey: RELIC_KEY, rarity: "relic",
    scopeLabel: scopeLabelOfKind("relic"), frameKey: undefined,
  };
  return [
    ...(relicOwned ? [] : [relicIt]),
    ...Object.keys(SCENE_OF).filter((k) => !has.scene.has(k)).map((k) => mk("scene", k, "카드 배경", SCENE_OF[k].l, artOfScene(k), "#45b4ff")),
    ...Object.keys(SKIN_OF).filter((k) => k !== SKIN_RANK_ALL && !has.skin.has(k)).map((k) => mk("skin", k, "카드 테두리", SKIN_OF[k].l, artOfSkin(k), "#8a6bff")),
    ...Object.keys(BAR_OF).filter((k) => !has.bar.has(k)).map((k) => mk("bar", k, "레벨바", BAR_OF[k].l, artOfBar(k), "#2fbf71")),
    ...Object.keys(FRAME_OF).filter((k) => k !== FRAME_ALL && !has.frame.has(k)).map((k) => mk("frame", k, "프로필 테두리", FRAME_OF[k].l, artOfFrame(k), "#ff8a24")),
    // 📌 아이콘 팩(2026-12-17) — 한 벌로(단추마다 고르기는 「아이콘」 보기에서)
    ...ICON_PACKS.filter((p) => !has.icon.has(p.v)).map((p) => ({
      ...mk("icon", p.v, "아이콘", p.l, "", "#e91e3f"), icon: "", imageUrl: cardIconArtOf(p.v, "bag"), frameKey: undefined,
      scopeLabel: scopeLabelOfKind("cardIcon"), iconKey: p.v, iconPack: p.v, iconKinds: CARD_ICON_KINDS.map((k) => k.v),
    })),
  ];
}

// ══ 빈 칸 채우기(2026-10-18 운영자 — 마지막 줄을 다 채우고, 목록 칸이 바닥까지 빈 칸으로 차게. 모든 탭 · 거르기(즐겨찾기 · 종류)를 켠 때도 · PC · 폰) ══
//    격자 위쪽에서 스크롤 칸(PC 목록 칸 · 폰 본문) 바닥까지 — 아래 여백 · 격자 뒤에 붙는 것(폰 꾸미기 아래 상세 줄 등)을 빼고 — 온전히 들어가는 줄 수를 잰다.
//    바닥에 걸친 줄은 만들지 않는다(빈 칸 때문에 생기는 스크롤 없음 · 마지막 줄은 늘 온전)
const pxOf = (v) => parseFloat(v) || 0;
const scrollBoxOf = (el) => {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o === "auto" || o === "scroll") return p;
  }
  return null;
};
// 격자 아래로 스크롤 칸 바닥까지 붙는 높이 — 위로 올라가며 뒤 형제(겹쳐 뜨는 것 · 숨은 것 빼고) · 아래 여백 · 테를 더한다. 가로 줄(flex 가로)의 형제는 옆이라 안 센다.
//    k — 화면에 그려진 크기 ÷ 배치 크기(창이 뜨는 동안 tierIn 이 0.985 배로 줄여 그린다 — getBoundingClientRect 는 줄인 값)
const belowOf = (el, box, k = 1) => {
  let h = 0;
  for (let cur = el; cur && cur !== box; cur = cur.parentElement) {
    const p = cur.parentElement;
    if (!p) break;
    const ps = getComputedStyle(p);
    if (!(ps.display.includes("flex") && !ps.flexDirection.startsWith("column"))) {
      h += pxOf(getComputedStyle(cur).marginBottom);
      for (let s = cur.nextElementSibling; s; s = s.nextElementSibling) {
        const ss = getComputedStyle(s);
        if (ss.display === "none" || ss.position === "absolute" || ss.position === "fixed" || s.hasAttribute("data-pager")) continue;
        h += s.getBoundingClientRect().height / k + pxOf(ss.marginTop) + pxOf(ss.marginBottom);
      }
    }
    h += pxOf(ps.paddingBottom) + pxOf(ps.borderBottomWidth);
  }
  return h;
};
// 잰 값 { key, cols: 지금 칸 수(화면 폭마다 다르다), rows: 바닥까지 온전히 들어가는 줄 수 }. key — 잰 격자 모양(칸 수가 다른 격자의 값을 쓰지 않게),
//    sig — 다시 잴 때(탭 · 거르기 · 고른 칸 · 폰 상세 높이 …). 크기가 바뀌면(창 · 돌리기 · 격자) 저절로 다시 잰다
function useFitRows(ref, key, sig) {
  const [fit, setFit] = useState(null);
  useLayoutEffect(() => {
    const g = ref.current;
    if (!g) return;
    const box = scrollBoxOf(g);
    // 📌 줄 높이는 칸마다 다를 수 있다(그림 · 이름이 칸 비율보다 길면 그 줄이 늘어난다) — 아이템 칸 줄은 실제 바닥(가장 낮은 칸)까지 재고,
    //    그 아래 빈 칸 줄만 칸 폭 × 비율(data-ar — 가방 칸 1 · 그림 칸 6/5)로 센다. 빈 칸은 data-empty
    //    📌 창이 뜨는 동안(tierIn — 0.985 배)에 재므로 그려진 크기를 배치 크기로 되돌려(÷ k) 센다 — 아니면 칸이 작게 재져 한 줄 넘치게 채웠다
    const measure = () => {
      const cs = getComputedStyle(g);
      const cols = cs.gridTemplateColumns.split(" ").filter(Boolean).length || 1;
      const gap = pxOf(cs.rowGap);
      const kids = [...g.children];
      let rows = 0, cap = 0, capP = 0;
      const wide = window.matchMedia("(min-width: 640px)").matches;
      if (box && kids[0] && box.offsetHeight > 0) {
        const bb = box.getBoundingClientRect();
        const k = bb.height / box.offsetHeight || 1;
        const colW = kids[0].getBoundingClientRect().width / k;
        const gTop = g.getBoundingClientRect().top;
        const top = (gTop - bb.top) / k - box.clientTop + box.scrollTop;
        const full = kids.filter((c) => !c.hasAttribute("data-empty"));
        let used = 0;
        for (const c of full) used = Math.max(used, (c.getBoundingClientRect().bottom - gTop) / k);
        const emptyH = colW * (parseFloat(g.dataset.ar) || 1);
        const room = box.clientHeight - top - belowOf(g, box, k) - used + (full.length ? 0 : gap);
        // 바닥에 0.25px 은 남긴다 — 소수 높이가 반올림돼 1px 스크롤이 생기지 않게
        rows = Math.ceil(full.length / cols) + Math.max(0, Math.floor((room - 0.25) / (emptyH + gap)));
        // 📌 2026-12-05 쪽 넘기기(창 안 스크롤 금지) — 격자 위에서 칸 바닥까지 온전히 들어가는 줄 수(cap), 쪽 단추 줄(PAGER_H)을 둘 때(capP). PC · 폴드만(폰 시트는 예전처럼 본문째)
        if (wide) {
          const avail = box.clientHeight - top - belowOf(g, box, k);
          const capOf = (a) => Math.max(1, Math.floor((a + gap - 0.25) / (emptyH + gap)));
          cap = capOf(avail);
          capP = capOf(avail - PAGER_H);
        }
      }
      setFit((f) => (f && f.key === key && f.cols === cols && f.rows === rows && f.cap === cap && f.capP === capP ? f : { key, cols, rows, cap, capP }));
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(g);
    if (box) ro?.observe(box);
    window.addEventListener("resize", measure);
    return () => { ro?.disconnect(); window.removeEventListener("resize", measure); };
  }, [ref, key, sig]);
  return fit && fit.key === key ? fit : null;
}
// 쪽 단추 줄 높이(위 여백 12 + 단추 28) — 쪽마다 칸 수(perOf)를 셀 때 뺀다
const PAGER_H = 40;
// 한 쪽 칸 수 — 다 들어가면 0(쪽 넘기기 없음)
const perOf = (n, fit) => (fit?.cols && fit.cap && n > fit.cap * fit.cols ? Math.max(1, fit.capP) * fit.cols : 0);
// 쪽 단추 — ‹ 1 / 3 ›
const InvPager = ({ page, pages, onPage }) => (
  <div data-pager className="mt-3 flex items-center justify-center gap-3">
    <button type="button" aria-label="이전 쪽" disabled={page <= 0} onClick={() => onPage(page - 1)}
      className="w-7 h-7 rounded-full border border-white/15 text-white/70 flex items-center justify-center transition-colors enabled:hover:text-white enabled:hover:border-white/35 disabled:opacity-30 outline-none focus-visible:ring-2 focus-visible:ring-white/60">
      <svg aria-hidden viewBox="0 0 20 20" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M12 5l-5 5 5 5" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
    <span className="min-w-12 h-7 text-center text-[12px] leading-7 font-black tabular-nums text-white/70">{page + 1} / {pages}</span>
    <button type="button" aria-label="다음 쪽" disabled={page >= pages - 1} onClick={() => onPage(page + 1)}
      className="w-7 h-7 rounded-full border border-white/15 text-white/70 flex items-center justify-center transition-colors enabled:hover:text-white enabled:hover:border-white/35 disabled:opacity-30 outline-none focus-visible:ring-2 focus-visible:ring-white/60">
      <svg aria-hidden viewBox="0 0 20 20" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M8 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  </div>
);
// 칸 수 — 잰 값(fit)이 있으면 지금 칸 수로 마지막 줄 · 바닥까지, 재기 전 · 잴 격자가 아니면(fit null — 즐겨찾기 탭 위쪽 묶음) 마지막 줄만:
//    폰 m칸 · PC p칸 줄 중 큰 수만큼 그리고 그 폭의 줄 밖 빈 칸은 숨긴다(cls)
const fillOf = (n, m, p, fit) => {
  if (fit?.cols) return { total: Math.max(1, Math.ceil(n / fit.cols), fit.rows) * fit.cols, cls: () => "" };
  const rm = Math.max(1, Math.ceil(n / m)) * m, rp = Math.max(1, Math.ceil(n / p)) * p;
  return { total: Math.max(rm, rp), cls: (i) => `${i < rm ? "block" : "hidden"} ${i < rp ? "sm:block" : "sm:hidden"}` };
};
export const BagOverlay = ({ cardInfo = null, open, onClose, groups: groupsIn, tab, onTab, synced, onTone, loading = false, error = "", cardSkin = "", onSkinChange, cardScene = "", onSceneChange, cardBar = "", cardBarPick = "", onBarChange, badges, onBadgesChange, avatarFrame = "", onFrameChange, relic = null, onRelicChange, relicSaved = null, relicCloset = null, pet = "", onPetChange, cardIcons = null, onIconChange }) => {
  const { data: trialSession } = useSession();
  const { admin } = useAdminView();
  const trialOn = isTestHost() && admin;
  // 📌 2026-11-14 닫힘 움직임 — 닫혀도 0.22s(PopShell 과 같은 값) 그대로 그려 두고, 그동안 고른 칸 · 즐겨찾기 거르기 같은 상태도 지우지 않는다(다 닫힌 뒤 비운다)
  const { shown: bagShown } = usePresence(open, 220);
  const ownedKeys = useMemo(() => {
    const o = { skin: new Set(), scene: new Set(), bar: new Set(), frame: new Set(), relic: new Set(), pet: new Set(), icon: new Set() };
    for (const it of groupsIn[0]?.items || []) {
      if (it.petKey) o.pet.add(it.petKey);
      if (it.relicKey) o.relic.add(it.relicKey);
      if (it.skinKey) o.skin.add(it.skinKey);
      (it.skinKeys || []).forEach((k) => o.skin.add(k));
      if (it.sceneKey) o.scene.add(it.sceneKey);
      if (it.barKey) o.bar.add(it.barKey);
      if (it.frameKey) o.frame.add(it.frameKey);
      (it.frameKeys || []).forEach((k) => o.frame.add(k));
      if (it.iconPack) for (const k of it.iconKinds || []) o.icon.add(`${it.iconPack}:${k}`); // 아이콘 「팩:단추」(2026-12-17)
    }
    return o;
  }, [groupsIn]);
  // 📌 즐겨찾기(2026-10-17) — 계정마다 서버에(GET · POST /api/shop/inv-favorites, 인벤토리 uid 목록). 열 때마다 한 번 읽고, 못 읽으면 즐겨찾기 없음으로.
  //    넣고 빼기는 바로 보이고(낙관) 저장이 실패하면 되돌린다. favSeq — 넣고 빼는 사이 늦게 온 조회가 방금 바꾼 것을 덮지 않게
  const signedIn = !!trialSession?.user;
  const [favs, setFavs] = useState(() => new Set());
  const [favReady, setFavReady] = useState(false); // 첫 조회가 끝났는지 — 그전엔 별 단추를 숨긴다
  // 「즐겨찾기」 거르기 중 방금 뺀 것 — 탭을 바꾸거나 거르기를 끄거나 닫을 때까지 목록에 남겨(빈 별) 선택이 다른 칸으로 넘어가지 않게(실수로 또 누르면 다른 것까지 빠졌다)
  const [favKeep, setFavKeep] = useState(() => new Set());
  // 📌 2026-10-18 「즐겨찾기」 거르기 칩 — 탭마다(전체 · 아이템 · 꾸미기 · 그 밖 탭) 즐겨찾기한 것만. 탭을 바꿔도 켠 그대로, 가방을 닫으면 끈다(다시 열면 전부 보이게)
  const [favOnly, setFavOnly] = useState(false);
  if (!bagShown && favOnly) setFavOnly(false);
  const favSeq = useRef(0);
  const favBusy = useRef(new Set()); // 저장 중인 uid — 같은 칸을 겹쳐 누르면 무시
  useEffect(() => {
    if (!bagShown || !signedIn) return;
    let alive = true;
    const seq = favSeq.current;
    fetch("/api/shop/inv-favorites", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (alive && seq === favSeq.current && d?.success && Array.isArray(d.data?.uids)) setFavs(new Set(d.data.uids));
      })
      .catch(() => {})
      .finally(() => { if (alive) { setFavKeep(new Set()); setFavReady(true); } });
    // 닫으면(닫힘 움직임이 끝난 뒤) 다음에 열 때 다시 읽을 때까지 단추를 숨긴다
    return () => { alive = false; setFavReady(false); };
  }, [bagShown, signedIn]);
  // 📌 탭 — 받은 그대로(+ 관리자 체험). 즐겨찾기 탭은 2026-10-18 걷었다 — 꾸미기가 아이템 칸 크기로 섞이고 전용 화면(꾸미기 탭)을 못 썼다. 거르기 칩이 대신
  //    📌 2026-11-15 운영자 "ARCTIC에서 인벤토리 열면 자꾸 펫부터 나오는 문제" — 목록을 받기 전(빈 목록 + loading)에 체험 칸을 붙이면 탭이 「펫 · 체험」뿐이라
  //       첫 화면이 펫 방이었다가(groups[0]) 목록이 오면 「전체」로 튀었다. 받기 전엔 붙이지 않는다 — 「불러오는 중…」 뒤 「전체」부터
  //    📌 PETS_ON(lib/wip — 본 사이트는 아직 꺼 둠) 이 false 면 「펫」 탭 · 펫 칸 · 펫 체험 칸을 뺀다
  const groups = useMemo(() => {
    const src = PETS_ON ? groupsIn : groupsIn.filter((g) => g.id !== "pet").map((g) => (g.items?.some((it) => it.petKey) ? { ...g, items: g.items.filter((it) => !it.petKey) } : g));
    const all = src[0];
    if (!trialOn || (loading && !src.length)) return src;
    const items = trialItemsOf(all?.items || []);
    const base = PETS_ON ? withTrialPets(src, trialPetsOf(all?.items || [])) : src;
    return items.length ? [...base, { id: "trial", label: "체험", items }] : base;
  }, [groupsIn, trialOn, loading]);
  const [sel, setSel] = useState(null); // 선택한 아이템 uid
  const [skinNow, setSkinNow] = useState(null); // 방금 저장한 값(서버 값이 오기 전까지)
  const [skinBusy, setSkinBusy] = useState(false);
  const [sceneNow, setSceneNow] = useState(null); // 방금 저장한 카드 배경(서버 값이 오기 전까지)
  const [sceneBusy, setSceneBusy] = useState(false);
  const [badgeBusy, setBadgeBusy] = useState(false);
  const [badgeOpen, setBadgeOpen] = useState(false); // 배지 창
  // 가방이 닫히면 배지 창도 닫는다(다시 열 때 겹쳐 뜨지 않게)
  if (!open && badgeOpen) setBadgeOpen(false);
  const [frameNow, setFrameNow] = useState(null); // 방금 저장한 테두리(서버 값이 오기 전까지)
  const [frameBusy, setFrameBusy] = useState(false);
  const [clearBusy, setClearBusy] = useState(false); // 장착 판 「모두 해제」
  // 착용 순간 — 무대 카드가 한 번 살짝 눌린다(StageCard press). 카드 꾸미기를 끼울 때마다 하나씩 오른다
  const [pressN, setPressN] = useState(0);
  const bump = () => setPressN((n) => n + 1);
  useEffect(() => { setSkinNow(null); }, [cardSkin]);
  const curSkin = skinNow ?? cardSkin;
  // 서버 값이 바뀌면 방금 저장한 값을 버린다 — 효과 대신 그리는 자리에서(한 번 더 그리지 않게)
  const [sceneBase, setSceneBase] = useState(cardScene);
  if (sceneBase !== cardScene) { setSceneBase(cardScene); setSceneNow(null); }
  const curScene = sceneNow ?? cardScene;
  // 📌 레벨바(2026-10-31) — 고른 값(pick: "" 안 고름 · "none" 기본 · 키) + 서버가 확인한 막대(bar). 안 골랐으면 기본 막대(배경은 막대를 바꾸지 않는다 — shownBarOf)
  const [barNow, setBarNow] = useState(null); // 방금 저장한 { pick, bar }(서버 값이 오기 전까지)
  const [barBusy, setBarBusy] = useState(false);
  const [barBase, setBarBase] = useState(`${cardBarPick}|${cardBar}`);
  if (barBase !== `${cardBarPick}|${cardBar}`) { setBarBase(`${cardBarPick}|${cardBar}`); setBarNow(null); }
  const curBarPick = barNow ? barNow.pick : cardBarPick;
  const curBarResolved = barNow ? barNow.bar : cardBar;
  const curBar = shownBarOf(curBarPick, curBarResolved, curScene);
  // 📌 펫(2026-11-07) — 낀 펫 키("" 없음). 방금 저장한 값은 서버 값이 오기 전까지 그대로
  const [petNow, setPetNow] = useState(null);
  const [petBusy, setPetBusy] = useState(false);
  const [petBase, setPetBase] = useState(pet);
  if (petBase !== pet) { setPetBase(pet); setPetNow(null); }
  const curPet = petNow ?? pet;
  // 📌 카드 단추 아이콘(2026-12-17 C안) — 단추마다 팩 키 { bag: "xmas1", … }. 방금 저장한 값은 서버 값이 오기 전까지 그대로
  const [iconNow, setIconNow] = useState(null);
  const [iconBusy, setIconBusy] = useState(false);
  const iconSig = JSON.stringify(cardIcons || {});
  const [iconBase, setIconBase] = useState(iconSig);
  if (iconBase !== iconSig) { setIconBase(iconSig); setIconNow(null); }
  const curIcons = iconNow ?? (cardIcons || {});
  // 아이콘 설정 창(배지 창과 같은 판) — 열려 있으면 처음 고를 단추 키, 닫혀 있으면 ""
  const [iconWin, setIconWin] = useState("");
  if (!open && iconWin) setIconWin("");
  useEffect(() => { setFrameNow(null); }, [avatarFrame]);
  const curFrame = frameNow ?? avatarFrame;
  // 📌 유물(2026-11-02) — 입은 값({ core, frame, border, bg, bar } · 없으면 null). 방금 저장한 값(undefined = 없음)이 부모 값보다 먼저
  const [relicNow, setRelicNow] = useState(undefined);
  const relicKeyOf = JSON.stringify(relic || null);
  useEffect(() => { setRelicNow(undefined); }, [relicKeyOf]);
  const curRelic = relicNow !== undefined ? relicNow : relic;
  // 📌 2026-11-13 마지막 설정(벗어도 남음 — 다시 입으면 이 값) · 옷장 6칸. 방금 저장한 값이 부모 값보다 먼저(서버 값이 바뀌면 버린다)
  const [savedNow, setSavedNow] = useState(undefined);
  const [closetNow, setClosetNow] = useState(undefined);
  const savedKeyOf = JSON.stringify(relicSaved || null), closetKeyOf = JSON.stringify(relicCloset || null);
  useEffect(() => { setSavedNow(undefined); }, [savedKeyOf]);
  useEffect(() => { setClosetNow(undefined); }, [closetKeyOf]);
  const [relicOpen, setRelicOpen] = useState(false); // 꾸미기 창
  if (!open && relicOpen) setRelicOpen(false);
  // 📌 단 배지는 부모 값 그대로 — 저장 결과는 onBadgesChange 로 부모가 바로 반영한다(옛 조회가 덮지 않게 막는 건 keepSavedBadges)
  const wornIds = (Array.isArray(badges) ? badges : []).map((b) => b.itemId);
  // 배지 창 상자 — 가진 배지 아이템(같은 배지 id 는 한 번, 가방 순서)
  const badgeItems = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const g of groups) for (const it of g.items) if (it.badgeId && !seen.has(it.badgeId)) { seen.add(it.badgeId); out.push(it); }
    return out;
  }, [groups]);
  // 📌 2026-11-14 알림은 공용 토스트 한 벌(app/components/Toast — LEVEL · ARCTIC 같은 줄). kind: 착용 · 저장 성공 ok · 실패 err · 그 밖은 문구로 짐작(toastKindOf)
  const say = (msg, kind) => { if (msg) toast(msg, kind || toastKindOf(msg)); };
  // 📌 저장만(알림 없이) — 착용 단추와 장착 판 「모두 해제」가 같이 쓴다. 성공하면 { ok: true }, 아니면 { ok: false, error }
  const postJson = (url, body) =>
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => null);
  const postSkin = async (skin) => {
    if (trialOn && skin !== SKIN_NONE && !ownedKeys.skin.has(skin)) { writeTrial({ skin }); setSkinNow(skin); onSkinChange?.(skin); return { ok: true }; }
    if (trialOn) writeTrial({ skin: "" });
    const res = await postJson("/api/xp/card-skin", { skin });
    if (!res?.success) return { ok: false, error: res?.error };
    const next = res.data?.cardSkin || "";
    setSkinNow(next);
    onSkinChange?.(next);
    return { ok: true };
  };
  const postScene = async (scene) => {
    if (trialOn && scene !== SKIN_NONE && !ownedKeys.scene.has(scene)) { writeTrial({ scene }); setSceneNow(scene); onSceneChange?.(scene); return { ok: true }; }
    if (trialOn) writeTrial({ scene: "" });
    const res = await postJson("/api/xp/card-scene", { scene });
    if (!res?.success) return { ok: false, error: res?.error };
    const next = res.data?.cardScene || "";
    setSceneNow(next);
    onSceneChange?.(next);
    return { ok: true };
  };
  const postBar = async (bar) => {
    // 체험(안 가진 레벨바) — 이 브라우저에만(다른 꾸미기와 같다)
    if (trialOn && bar !== SKIN_NONE && !ownedKeys.bar.has(bar)) { writeTrial({ bar }); setBarNow({ pick: bar, bar }); onBarChange?.({ cardBarPick: bar, cardBar: bar }); return { ok: true }; }
    if (trialOn) writeTrial({ bar: "" });
    const res = await postJson("/api/xp/card-bar", { bar });
    if (!res?.success) return { ok: false, error: res?.error };
    const next = { pick: String(res.data?.cardBarPick ?? bar), bar: String(res.data?.cardBar || "") };
    setBarNow(next);
    onBarChange?.({ cardBarPick: next.pick, cardBar: next.bar });
    return { ok: true };
  };
  const postPet = async (key) => {
    // 체험(안 가진 펫) — 이 브라우저에만(다른 꾸미기와 같다)
    if (trialOn && key !== PET_NONE && !ownedKeys.pet.has(key)) { writeTrial({ pet: key }); setPetNow(key); onPetChange?.(petInfoOf(null, key)); return { ok: true }; }
    if (trialOn) writeTrial({ pet: key === PET_NONE ? PET_NONE : "" });
    const res = await postJson("/api/xp/pet", { pet: key });
    if (!res?.success) return { ok: false, error: res?.error };
    const info = res.data?.pet || null;
    setPetNow(info?.key || "");
    onPetChange?.(info);
    return { ok: true };
  };
  const postFrame = async (frame) => {
    if (trialOn && frame !== SKIN_NONE && !ownedKeys.frame.has(frame)) { writeTrial({ frame }); setFrameNow(frame); onFrameChange?.(frame); return { ok: true }; }
    if (trialOn) writeTrial({ frame: "" });
    const res = await postJson("/api/xp/avatar-frame", { frame });
    if (!res?.success) return { ok: false, error: res?.error };
    const next = res.data?.avatarFrame || "";
    setFrameNow(next);
    onFrameChange?.(next);
    return { ok: true };
  };
  // 📌 아이콘 — 단추 넷의 새 모습 한 벌(next)을 저장. 안 가진 팩이 끼면(관리자 체험) 이 브라우저에만
  const postIcons = async (next) => {
    const clean = Object.fromEntries(Object.entries(next || {}).filter(([, p]) => !!p));
    const owned = Object.entries(clean).every(([k, p]) => ownedKeys.icon.has(`${p}:${k}`));
    if (trialOn && !owned) { writeTrial({ icons: clean }); setIconNow(clean); onIconChange?.(clean); return { ok: true }; }
    if (trialOn) writeTrial({ icons: "" });
    const res = await postJson("/api/xp/card-icon", { set: clean });
    if (!res?.success) return { ok: false, error: res?.error };
    const v = res.data?.cardIcons || {};
    setIconNow(v);
    onIconChange?.(v);
    return { ok: true };
  };
  // base: 보고 있던 단 순서 — 서버 목록이 그새 바뀌었으면(다른 탭 · 역할 확인 실패로 빠져 보이던 배지) 409 + 지금 목록이 오고, 그 목록으로 다시 맞춘다
  const postBadges = async (order, base) => {
    const res = await postJson("/api/xp/badge", { order, base });
    if (res?.success) {
      onBadgesChange?.(Array.isArray(res.data?.badges) ? res.data.badges : []);
      return { ok: true };
    }
    if (Array.isArray(res?.data?.badges)) onBadgesChange?.(res.data.badges);
    // 3개를 넘기면 서버가 409 와 안내 문구를 준다
    return { ok: false, error: res?.error };
  };
  const failSay = (error) => {
    playTone(220, 0.09, "square", 0.02);
    say(error || "저장하지 못했습니다", "err");
  };
  // 📌 착용 알림 이름 — 그 키 하나만 가진 가방 아이템이면 그 이름(관리 화면에서 바꾼 이름 — 장착 칸 keySlot 과 같은 규칙), 없으면 키 이름
  const lookName = (field, key, fallback) => {
    const it = (allItems || []).find((x) => x[field] === key);
    return it ? invShortName(it) : fallback || "";
  };
  const saveSkin = async (skin) => {
    if (skinBusy || clearBusy) return;
    setSkinBusy(true);
    try {
      const r = await postSkin(skin);
      if (!r.ok) return failSay(r.error);
      playTone(skin === SKIN_NONE ? 523 : 784, 0.07, "sine", 0.03);
      if (skin !== SKIN_NONE) bump();
      say(skin === SKIN_NONE ? "카드 테두리를 해제했습니다" : `${lookName("skinKey", skin, SKIN_OF[skin]?.l)} 카드 테두리를 착용했습니다`, "ok");
    } finally {
      setSkinBusy(false);
    }
  };
  const saveScene = async (scene) => {
    if (sceneBusy || clearBusy) return;
    setSceneBusy(true);
    try {
      const r = await postScene(scene);
      if (!r.ok) return failSay(r.error);
      playTone(scene === SKIN_NONE ? 523 : 784, 0.07, "sine", 0.03);
      if (scene !== SKIN_NONE) bump();
      say(scene === SKIN_NONE ? "카드 배경을 해제했습니다" : `${lookName("sceneKey", scene, SCENE_OF[scene]?.l)} 카드 배경을 착용했습니다`, "ok");
    } finally {
      setSceneBusy(false);
    }
  };
  const saveBar = async (bar) => {
    if (barBusy || clearBusy) return;
    setBarBusy(true);
    try {
      const r = await postBar(bar);
      if (!r.ok) return failSay(r.error);
      playTone(bar === SKIN_NONE ? 523 : 784, 0.07, "sine", 0.03);
      if (bar !== SKIN_NONE) bump();
      say(bar === SKIN_NONE ? "레벨바를 해제했습니다" : `${lookName("barKey", bar, BAR_OF[bar]?.l)} 레벨바를 착용했습니다`, "ok");
    } finally {
      setBarBusy(false);
    }
  };
  const savePet = async (key) => {
    if (petBusy || clearBusy) return;
    setPetBusy(true);
    try {
      const r = await postPet(key);
      if (!r.ok) return failSay(r.error);
      playTone(key === PET_NONE ? 523 : 784, 0.07, "sine", 0.03);
      say(key === PET_NONE ? "펫을 해제했습니다" : `${lookName("petKey", key, PET_OF[key]?.l)} 펫을 착용했습니다`, "ok");
    } finally {
      setPetBusy(false);
    }
  };
  const saveFrame = async (frame) => {
    if (frameBusy || clearBusy) return;
    setFrameBusy(true);
    try {
      const r = await postFrame(frame);
      if (!r.ok) return failSay(r.error);
      playTone(frame === SKIN_NONE ? 523 : 784, 0.07, "sine", 0.03);
      if (frame !== SKIN_NONE) bump();
      say(frame === SKIN_NONE ? "프로필 테두리를 해제했습니다" : `${lookName("frameKey", frame, FRAME_OF[frame]?.l)} 프로필 테두리를 착용했습니다`, "ok");
    } finally {
      setFrameBusy(false);
    }
  };
  // 📌 아이콘 저장 — msg: 알림 글, wearing: 끼우는 쪽이면 높은 소리 · 무대 카드 눌림. 유물을 입은 채면 유물은 벗는다(다른 카드 꾸미기와 같다)
  const saveIcons = async (next, msg, wearing) => {
    if (iconBusy || clearBusy) return;
    setIconBusy(true);
    try {
      if (curRelic) saveRelic(null, `${RELIC_NAME}을 벗고 바꿔 입었습니다`);
      const r = await postIcons(next);
      if (!r.ok) return failSay(r.error);
      playTone(wearing ? 784 : 523, 0.07, "sine", 0.03);
      if (wearing) bump();
      say(msg, "ok");
    } finally {
      setIconBusy(false);
    }
  };
  // 📌 배지 창 저장 — 단 배지 전체를 이 순서로(order). kind: "put" 달기 · "swap" 자리 바꿈 · "take" 떼기. 성공하면 true(실패면 창이 되돌린다)
  //    base: 창이 보고 있던 순서(postBadges)
  const saveBadgeOrder = async (order, kind, base) => {
    if (badgeBusy || clearBusy) return false;
    setBadgeBusy(true);
    try {
      const r = await postBadges(order, base);
      if (!r.ok) { failSay(r.error); return false; }
      playTone(kind === "take" ? 523 : kind === "swap" ? 659 : 784, 0.07, "sine", 0.03);
      say(kind === "take" ? "배지를 뗐습니다" : kind === "swap" ? "자리를 바꿨습니다" : "배지를 달았습니다", "ok");
      return true;
    } finally {
      setBadgeBusy(false);
    }
  };
  // 📌 장착 판 「모두 해제」 — 낀 것(카드 배경 · 카드 테두리 · 프로필 테두리 · 단 배지)을 한 번에 뺀다. 확인 없이 한 번에(알림 · 소리는 한 번).
  //    배지는 배지 창과 같은 저장(POST /api/xp/badge { order: [] , base: 지금 단 순서}) — 하나라도 못 빼면 그 문구
  const clearAll = async () => {
    if (clearBusy || skinBusy || sceneBusy || barBusy || frameBusy || badgeBusy || iconBusy) return;
    const jobs = [];
    if (curScene) jobs.push(postScene(SKIN_NONE));
    // 레벨바는 직접 고른 것만 기본으로(안 고른 "" 은 이미 기본 막대)
    if (curBarPick && curBarPick !== SKIN_NONE) jobs.push(postBar(SKIN_NONE));
    if (curSkin) jobs.push(postSkin(SKIN_NONE));
    if (curFrame) jobs.push(postFrame(SKIN_NONE));
    if (wornIds.length) jobs.push(postBadges([], wornIds));
    if (Object.keys(curIcons).length) jobs.push(postIcons({}));
    // 유물도 함께 벗는다(가진 것은 서버 · 체험은 이 브라우저)
    if (curRelic) jobs.push(postRelic(null).then((r) => { if (r.ok) { setRelicNow(null); onRelicChange?.(null); } return r; }));
    if (!jobs.length) return;
    setClearBusy(true);
    try {
      const rs = await Promise.all(jobs);
      const bad = rs.find((r) => !r.ok);
      if (bad) return failSay(bad.error);
      playTone(523, 0.07, "sine", 0.03);
      say("모두 해제했습니다", "ok");
    } finally {
      setClearBusy(false);
    }
  };
  // 📌 즐겨찾기 넣고 빼기 — 바로 바꿔 보이고 알림 · 소리, 서버가 준 목록으로 맞춘다. 실패면 되돌리고 그 문구
  const toggleFav = async (it) => {
    const uid = it ? favKeyOf(it) : "";
    if (!uid || favBusy.current.has(uid)) return;
    const on = !favs.has(uid);
    const flip = (add) => setFavs((cur) => { const n = new Set(cur); if (add) n.add(uid); else n.delete(uid); return n; });
    favBusy.current.add(uid);
    const seq = ++favSeq.current;
    // 「즐겨찾기」 거르기 중이면 방금 뺀 것을 남겨 고른 칸이 다른 칸으로 넘어가지 않게
    if (!on && favOnly) setFavKeep((cur) => new Set(cur).add(uid));
    flip(on);
    onTone();
    say(on ? "즐겨찾기에 넣었습니다" : "즐겨찾기에서 뺐습니다", "ok");
    try {
      const res = await postJson("/api/shop/inv-favorites", { uid, on });
      if (res?.success) {
        if (seq === favSeq.current && Array.isArray(res.data?.uids)) setFavs(new Set(res.data.uids));
        return;
      }
      flip(!on);
      failSay(res?.error);
    } finally {
      favBusy.current.delete(uid);
    }
  };
  // 넣을 수 있는 아이템만 단추 — 넣었으면 true · 안 넣었으면 false · 관리자 체험 아이템 · 로그인 안 함은 null(상세 fav prop)
  const favOf = (it) => (signedIn && favReady && it?.uid && !it.trial && !String(it.uid).startsWith("trial:") ? favs.has(favKeyOf(it)) : null);
  // 📌 유물 착용 · 해제 · 꾸미기 저장(2026-11-02) — 가진 유물은 서버에(app/api/xp/relic — UserXp.relicPick), 안 가진 관리자는 체험(이 브라우저 localStorage)
  //    📌 2026-11-13 벗어도 마지막 설정(relicSaved)은 남고 · 옷장(relicCloset)은 따로 저장 — 체험은 같은 이름으로 이 브라우저에
  const relicOwned = ownedKeys.relic.has(RELIC_KEY);
  const trialRelic = !relicOwned && trialOn ? readTrial() : null;
  const curSaved = trialRelic ? (trialRelic.relicSaved ? normPick(trialRelic.relicSaved) : null) : savedNow !== undefined ? savedNow : relicSaved;
  const curCloset = normCloset(trialRelic ? trialRelic.relicCloset : closetNow !== undefined ? closetNow : relicCloset);
  const relicLook = curRelic || curSaved || normPick(null); // 안 입었으면 마지막 설정(없으면 기본)
  const postRelic = async (pick) => {
    if (relicOwned) {
      if (trialOn) writeTrial({ relic: "" });
      const res = await postJson("/api/xp/relic", pick ? { pick } : { off: true });
      if (!res?.success) return { ok: false, error: res?.error };
      if (res.data?.saved) setSavedNow(normPick(res.data.saved));
      return { ok: true, relic: res.data?.relic || null };
    }
    if (!trialOn) return { ok: false, error: "가지고 있지 않은 유물입니다" };
    writeTrial(pick ? { relic: pick, relicSaved: pick } : { relic: "", ...(curRelic ? { relicSaved: normPick(curRelic) } : {}) }); // 벗을 때 입던 값을 마지막 설정으로
    return { ok: true, relic: pick };
  };
  const saveCloset = async (slot, pick) => {
    if (relicOwned) {
      const res = await postJson("/api/xp/relic", { closet: { slot, pick: pick ? normPick(pick) : null } });
      if (!res?.success) { failSay(res?.error); return false; }
      setClosetNow(normCloset(res.data?.closet));
      return true;
    }
    if (!trialOn) { failSay("가지고 있지 않은 유물입니다"); return false; }
    const next = normCloset(readTrial().relicCloset);
    next[slot] = pick ? normPick(pick) : null;
    writeTrial({ relicCloset: next.some(Boolean) ? next : "" });
    setClosetNow(next);
    return true;
  };
  const [relicBusy, setRelicBusy] = useState(false);
  const saveRelic = async (pick, msg) => {
    if (relicBusy) return false;
    setRelicBusy(true);
    const r = await postRelic(pick ? normPick(pick) : null).finally(() => setRelicBusy(false));
    if (!r.ok) { failSay(r.error); return false; }
    const next = r.relic ? normPick(r.relic) : null;
    setRelicNow(next);
    onRelicChange?.(next);
    if (next) playRelicSfx("apply"); else playTone(523, 0.07, "sine", 0.03); // 입기 · 적용은 유물 전용 소리(11/13)
    if (next) bump();
    say(msg || (next ? `${RELIC_NAME}을 착용했습니다` : `${RELIC_NAME} 착용을 해제했습니다`), "ok");
    return true;
  };
  const openRelic = () => { setRelicOpen(true); playTone(660, 0.06, "sine", 0.03); };
  const closeRelic = useCallback(() => { setRelicOpen(false); playTone(523, 0.06, "sine", 0.025); }, []);
  const openBadges = () => { setBadgeOpen(true); playTone(660, 0.06, "sine", 0.03); };
  const closeBadges = useCallback(() => { setBadgeOpen(false); playTone(523, 0.06, "sine", 0.025); }, []);
  const openIcons = (it) => { setIconWin((it?.iconKinds || []).find((k) => ICON_KIND_SET.has(k)) || ICON_KINDS_ON[0].v); playTone(660, 0.06, "sine", 0.03); };
  const closeIcons = useCallback(() => { setIconWin(""); playTone(523, 0.06, "sine", 0.025); }, []);
  // 정렬 — 보는 사람 브라우저에 기억(편의용). 못 읽으면 기본
  const [sort, setSort] = useState("default");
  useEffect(() => {
    try { const v = localStorage.getItem(INV_SORT_KEY); if (INV_SORTS.some((o) => o.v === v)) setSort(v); } catch {}
  }, []);
  const [sortOpen, setSortOpen] = useState(false); // 폰 정렬 단추의 목록
  const [kindOpen, setKindOpen] = useState(false); // 꾸미기 「종류」 단추의 목록(2026-11-01 A안)
  // 📌 2026-11-14 목록을 연 채 Esc — 목록만 닫는다. 캡처 단계에서 먼저 받아 막아 두면(preventDefault) 가방 틀(PopShell)의 Esc 는 창을 닫지 않는다
  if (!bagShown && (sortOpen || kindOpen)) { setSortOpen(false); setKindOpen(false); }
  useEffect(() => {
    if (!open || (!sortOpen && !kindOpen)) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      setSortOpen(false);
      setKindOpen(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, sortOpen, kindOpen]);
  const pickSort = (v) => {
    setSort(v);
    onTone();
    try { localStorage.setItem(INV_SORT_KEY, v); } catch {}
  };

  const active = groups.find((g) => g.id === tab) || groups[0];
  // 📌 「꾸미기」 안 종류(카드 배경 · 카드 테두리 · 프로필 테두리 · 배지 · 기타) — 가진 종류만, 탭을 바꾸면 전체로(subOn 은 그 종류가 없어지면 전체)
  const [sub, setSub] = useState("all");
  const subKinds = useMemo(
    () => (active?.id === "cosmetic" || active?.id === "trial" ? COSMETIC_KINDS.filter((k) => active.items.some((it) => cosmeticKindsOf(it).includes(k.id))) : []),
    [active]
  );
  const subOn = subKinds.length > 1 && subKinds.some((k) => k.id === sub) ? sub : "all";
  // 장착 판의 고른 칸(흰 테) — 목록 거르기(subOn)와 따로. 종류가 하나뿐이어도(칩 없음) 누른 칸이 보이고 다시 누르면 풀린다
  const slotOn = subKinds.some((k) => k.id === sub) ? sub : "all";
  // 📌 「즐겨찾기」 칩이 있는 탭 — 관리자 체험(넣을 수 없음) · 로그인 안 함은 칩도 거르기도 없다
  const favChipOk = signedIn && !!active && active.id !== "trial";
  const favOnlyOn = favOnly && favChipOk;
  const rows = useMemo(() => {
    let list = active?.items || [];
    if (subOn !== "all") list = list.filter((it) => cosmeticKindsOf(it).includes(subOn));
    if (favOnlyOn) list = list.filter((it) => favs.has(favKeyOf(it)) || favKeep.has(favKeyOf(it)));
    const sorted = sortInvRows(list, sort);
    return sort === "default" && (active?.id === "cosmetic" || active?.id === "trial") ? sortCosmeticByKind(sorted) : sorted;
  }, [active, sort, subOn, favOnlyOn, favs, favKeep]);
  const firstRow = rows[0];
  // 📌 고른 칸이 목록에서 빠지면(꾸미기 칩으로 거름 · 폴링으로 사라짐) 그리는 자리에서 바로 첫 칸으로 — 상세 · 번짐이 빈 채로 남지 않게.
  //    첫 칸이 그대로면 아래 효과가 다시 돌지 않아 빈 상세가 남았다. 일부러 비운 것(고른 칸을 다시 누름 · null)은 그대로
  if (open && sel != null && !rows.some((r) => r.uid === sel)) setSel(firstRow?.uid ?? null);
  // 열 때 · 탭을 바꿀 때 첫 아이템을 골라 둔다 — 왼쪽 칸이 비지 않게
  //    📌 닫는 동안(닫힘 움직임)은 고른 칸을 그대로 두고, 다 닫힌 뒤 비운다 — 상세 · 번짐이 닫히다 말고 빈 판으로 바뀌지 않게
  useEffect(() => {
    if (!open) { if (!bagShown) setSel(null); return; }
    setSel((cur) => (cur && rows.some((r) => r.uid === cur) ? cur : firstRow?.uid ?? null));
  }, [open, bagShown, tab, firstRow?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // 📌 폰 상세 칸 높이 고정(2026-10-11 운영자 "탭마다 상세 높이 그런 건 수정해야") — 폰은 상세가 칸 격자 위에 쌓여, 고른 아이템마다 상세 높이가 달라
  //    탭 · 칸을 바꿀 때 격자가 오르내렸다. 가방 아이템 전부의 상세를 보이지 않게 한 번 그려(아래 재는 칸) 가장 긴 높이를 재고, 폰에서는 상세 칸을 그 높이로 잡는다.
  //    PC 는 상세가 옆 칸이라 격자에 영향이 없어 잡지 않는다(0). 폭이 바뀌면(돌리기 · 창 크기) 다시 잰다.
  //    📌 높이는 DETAIL_CAP(280px)까지만 — 가장 긴 상세에 다 맞추면 짧은 아이템 아래로 빈 공간이 크게 남았다(운영자 "그게 정상적인 표기야?").
  //       그보다 긴 상세(9종 테두리 · 효과 줄이 많은 아이템)는 그 칸 안에서 스크롤
  // 📌 PC 꾸미기 왼쪽 칸 — 장착 판이 쓸 높이 = 칸 높이 − 위아래 여백(48) − 상세 줄(+ 사이 16). 창 크기 · 고른 아이템(상세 높이)이 바뀌면 다시 잰다(StageA fitH — 11/13 스크롤 없애기)
  const stageColRef = useRef(null), stageDetailRef = useRef(null);
  const [stageFitH, setStageFitH] = useState(0);
  useLayoutEffect(() => {
    const col = stageColRef.current;
    if (!open || !col) return undefined;
    const fit = () => {
      if (!window.matchMedia("(min-width: 640px)").matches) { setStageFitH(0); return; }
      const d = stageDetailRef.current;
      setStageFitH(Math.max(0, col.clientHeight - 48 - (d ? d.offsetHeight + 16 : 0)));
    };
    fit();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(col);
    if (stageDetailRef.current) ro?.observe(stageDetailRef.current);
    window.addEventListener("resize", fit);
    return () => { ro?.disconnect(); window.removeEventListener("resize", fit); };
  }, [open, tab, sel]);
  const measureRef = useRef(null);
  const DETAIL_CAP = 280;
  const [detailMin, setDetailMin] = useState(0);
  const allItems = groups[0]?.items;
  useLayoutEffect(() => {
    if (!open) return;
    const box = measureRef.current;
    if (!box) return;
    const measure = () => {
      if (!window.matchMedia("(max-width: 639px)").matches) { setDetailMin(0); return; }
      let max = 0;
      for (const el of box.children) max = Math.max(max, el.offsetHeight);
      setDetailMin(Math.min(max, DETAIL_CAP));
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(box);
    window.addEventListener("resize", measure);
    return () => { ro?.disconnect(); window.removeEventListener("resize", measure); };
  }, [open, allItems, curSkin, curScene, curFrame, signedIn]);

  // 📌 빈 칸 채우기(useFitRows) — 목록 격자 하나를 잰다: 꾸미기 · 체험 탭은 그림 칸 격자(3칸), 그 밖은 가방 격자
  const fillRef = useRef(null);
  const fillKey = active?.id === "cosmetic" || active?.id === "trial" ? "look" : "inv";
  const fit = useFitRows(fillRef, fillKey, `${open}|${active?.id}|${rows.length}|${sel}|${detailMin}|${subOn}|${favOnlyOn}|${loading}|${error}|${synced}`);
  // 📌 2026-12-05 쪽 넘기기 — 목록이 칸 바닥을 넘으면 쪽으로 나눈다(창 안 스크롤 금지). 탭 · 종류 · 즐겨찾기 · 정렬을 바꾸면 첫 쪽.
  //    꾸미기에서 보기(goLook)로 넘어오면 그 칸이 든 쪽(pageJump)
  const [gridPage, setGridPage] = useState(0);
  const pageJump = useRef("");
  useEffect(() => { setGridPage(0); }, [open, active?.id, subOn, favOnlyOn, sort]);
  const gridPer = perOf(rows.length, fit);
  useEffect(() => {
    const uid = pageJump.current;
    if (!uid || !gridPer) return;
    const i = rows.findIndex((r) => r.uid === uid);
    if (i < 0) return;
    pageJump.current = "";
    setGridPage(Math.floor(i / gridPer));
  }, [rows, gridPer]);

  // 📌 꾸미기에서 보기(goLook)로 넘어오면 — PC 는 그림 칸 목록(data-look-list)만 그 칸이 보이게 굴린다(무대는 그대로).
  //    폰은 굴리지 않는다 — 새 탭 본문은 맨 위(무대 카드에 입혀 보임)부터, 고른 칸은 아래 붙는 상세 줄에
  const lookJump = useRef("");
  useEffect(() => {
    if (!lookJump.current || tab !== "cosmetic") return;
    const raf = requestAnimationFrame(() => {
      const uid = lookJump.current;
      lookJump.current = "";
      if (!uid || !window.matchMedia("(min-width: 640px)").matches) return;
      const el = document.querySelector(`[data-look-uid="${CSS.escape(uid)}"]`);
      const box = el?.closest("[data-look-list]");
      if (!el || !box) return;
      const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
      if (r.top < b.top || r.bottom > b.bottom) box.scrollTop += (r.top - b.top - (b.height - r.height) / 2) / fitScale(box);
    });
    return () => cancelAnimationFrame(raf);
  }, [tab]);

  // 📌 겹쳐 뜨는 창(유물 꾸미기 · 배지)도 닫힐 때 0.22s 그려 둔다(가방과 같은 닫힘)
  const relicP = usePresence(relicOpen, 220);
  const badgeP = usePresence(badgeOpen, 220);
  const iconP = usePresence(!!iconWin, 220);

  if (!bagShown) return null;

  // ── 장착 판(「꾸미기」 탭) — 낀 것 네 칸. 칸 그림은 가방의 그 아이템(같은 아이콘 · 색), 가방에 없으면(시즌 보상 등) 그 키의 아이콘 ──
  const bagAll = allItems || [];
  const short = (n) => invShortName({ name: n });
  const findWorn = (pred) => bagAll.find(pred) || null;
  const wornScene = curScene ? findWorn((it) => it.sceneKey === curScene) : null;
  const wornSkin = curSkin ? findWorn((it) => it.skinKey === curSkin) || findWorn((it) => it.skinKeys?.includes(curSkin)) : null;
  const wornFrame = curFrame ? findWorn((it) => it.frameKey === curFrame) || findWorn((it) => it.frameKeys?.includes(curFrame)) : null;
  const wornBar = curBar ? findWorn((it) => it.barKey === curBar) : null;
  const wornBadges = Array.isArray(badges) ? badges : [];
  const wornBadgeItem = wornIds.length ? findWorn((it) => it.badgeId === wornIds[0]) : null;
  const keySlot = (kind, key, item, label, artKey) => {
    if (!key) return { kind, empty: true, name: "", accent: "", glow: "", art: () => null };
    const accent = item ? invAccentOf(item) : "#d4d4d4";
    // 📌 이름은 가방의 그 아이템 이름이 먼저(관리 화면에서 바꾼 이름 — 아래 목록 칸과 같은 글자, 2026-10-26 「신비로운 깃털 궤도」가 칸에선 옛 이름).
    //    키 여럿을 가진 아이템(등급 전체 · 테두리 전체)에서 고른 키는 그 키 이름(더 좁은 말)
    const single = !!item && (item.sceneKey === key || item.skinKey === key || item.barKey === key || item.frameKey === key);
    return {
      kind, empty: false, name: single ? invShortName(item) : label || (item ? invShortName(item) : key), accent, glow: invGlowOf(item || { color: accent }),
      art: (size) => {
        const look = kind === "카드 배경" ? { sceneKey: key } : kind === "카드 테두리" ? { skinKey: key } : kind === "레벨바" ? { barKey: key } : kind === "프로필 테두리" ? { frameKey: key } : null;
        if (look) return <LookArt it={look} size={Math.round(size * 0.8)} image={trialSession?.user?.image || ""} name={nickOf(trialSession?.user)} />;
        return item ? <InvIcon it={item} size={size} color={accent} /> : <ItemIcon icon={`art:${artKey}`} type="cosmetic" size={size} color={accent} />;
      },
    };
  };
  const badgeAccent = wornBadges[0] ? invAccentOf(wornBadges[0]) : "";
  const equipSlots = {
    scene: keySlot("카드 배경", curScene, wornScene, SCENE_OF[curScene]?.l, artOfScene(curScene)),
    skin: keySlot("카드 테두리", curSkin, wornSkin, SKIN_OF[curSkin]?.l, artOfSkin(curSkin)),
    bar: keySlot("레벨바", curBar, wornBar, BAR_OF[curBar]?.l, artOfBar(curBar)),
    frame: keySlot("프로필 테두리", curFrame, wornFrame, FRAME_OF[curFrame]?.l, artOfFrame(curFrame)),
    badge: wornBadges.length
      ? {
          kind: `배지 ${wornBadges.length}/${MAX_BADGES}`, empty: false, accent: badgeAccent, glow: invGlowOf(wornBadges[0]), list: wornBadges,
          name: `${short(wornBadges[0].name)}${wornBadges.length > 1 ? ` 외 ${wornBadges.length - 1}` : ""}`,
          // 단 배지(최대 3) — 하나면 크게 하나. 📌 2026-10-19 운영자 "배지 나가잖아" → "겹치는 듯이 · 좌부터 맨 앞에 1 2 3 · 카드 겹치는 느낌":
          //    둘 이상이면 배지마다 작은 카드(짙은 판 · 가는 테 · 흐림 없는 오른쪽 그림자)를 오른쪽으로 조금씩 밀어 겹친다 — 1번(왼쪽)이 맨 앞.
          //    카드 폭 0.48 칸 · 한 장마다 0.22 칸씩(셋이어도 0.92 칸 — 칸 안)
          art: (size) => {
            const n = wornBadges.length;
            if (n < 2) return <ItemIcon icon={wornBadges[0].icon} imageUrl={wornBadges[0].imageUrl} type={wornBadges[0].type} size={Math.round(size * 0.85)} color={invAccentOf(wornBadges[0])} />;
            const c = Math.round(size * 0.48), step = Math.round(size * (n >= 3 ? 0.22 : 0.3));
            return (
              <span className="relative block" style={{ width: c + step * (n - 1), height: c }}>
                {wornBadges.map((b, i) => (
                  <span key={b.itemId || i} className="absolute top-0 flex items-center justify-center rounded-[6px]"
                    style={{ left: step * i, width: c, height: c, zIndex: n - i, background: "#17161f", border: "1px solid rgba(255,255,255,0.16)", boxShadow: "3px 0 0 rgba(0,0,0,0.55)" }}>
                    <ItemIcon icon={b.icon} imageUrl={b.imageUrl} type={b.type} size={Math.round(c * 0.76)} color={invAccentOf(b)} />
                  </span>
                ))}
              </span>
            );
          },
        }
      : { kind: `배지 0/${MAX_BADGES}`, empty: true, name: "", accent: "", glow: "", art: () => null, list: [] },
    // 📌 아이콘(2026-11-13 운영자 "아이콘 꾸미기도 나올 예정이니 추가") — 카드 단추 아이콘. 지금은 유물만 채운다(아래) · 비어 있으면 기본 선 아이콘
    icon: { kind: "아이콘", empty: true, name: "", accent: "", glow: "", art: () => null },
  };
  // 📌 아이콘(2026-12-17 C안) — 낀 단추 그림 2×2(안 낀 단추는 흐린 선 아이콘), 이름은 낀 팩(둘 이상이면 「… 외 N」)
  const iconPackItemOf = (p) => bagAll.find((x) => x.iconPack === p && (x.iconKinds || []).length > 1) || bagAll.find((x) => x.iconPack === p) || null;
  const wornIconPacks = [...new Set(ICON_KINDS_ON.map((k) => curIcons[k.v]).filter(Boolean))];
  // 아이콘 설정 창의 팩 — 이 탭에서 가진 팩(같은 팩은 한 줄 · 가진 단추를 합친다). 이름 · 색은 그 팩의 한 벌 아이템이 먼저
  const iconPackRows = [];
  for (const x of active?.items || []) {
    if (!x.iconPack) continue;
    const ks = (x.iconKinds || []).filter((k) => ICON_KIND_SET.has(k));
    const row = iconPackRows.find((r) => r.pack === x.iconPack);
    if (row) { row.kinds = [...new Set([...row.kinds, ...ks])]; continue; }
    const named = iconPackItemOf(x.iconPack) || x;
    iconPackRows.push({ pack: x.iconPack, kinds: ks, name: invShortName(named), accent: invAccentOf(named) });
  }
  if (wornIconPacks.length) {
    const item0 = iconPackItemOf(wornIconPacks[0]);
    const packName = (p) => { const x = iconPackItemOf(p); return x ? invShortName(x) : ICON_PACK_OF[p]?.l || p; };
    equipSlots.icon = {
      kind: "아이콘", empty: false, name: `${packName(wornIconPacks[0])}${wornIconPacks.length > 1 ? ` 외 ${wornIconPacks.length - 1}` : ""}`,
      accent: item0 ? invAccentOf(item0) : "#d4d4d4", glow: invGlowOf(item0 || { color: "#d4d4d4" }),
      art: (size) => <IconQuad icons={curIcons} px={Math.max(14, Math.round(size * 0.3))} />,
    };
  }
  // 📌 유물을 입으면 카드 꾸미기 칸 넷이 모두 유물(이름 = 유물 이름 · 그림 = 입은 모습 작은 카드)
  if (curRelic) {
    const rs = (kind) => ({ kind, empty: false, name: RELIC_NAME, accent: RELIC_COLOR, glow: invGlowOf({ color: RELIC_COLOR }), art: (size) => <RelicThumb pick={curRelic} w={Math.round(size * 0.5)} /> });
    Object.assign(equipSlots, { scene: rs("카드 배경"), skin: rs("카드 테두리"), bar: rs("레벨바"), frame: rs("프로필 테두리") });
    equipSlots.icon = { ...rs("아이콘"), art: (size) => <span className="relative block" style={{ transform: `scale(${(size / 52).toFixed(2)})` }}><RelicIcon kind="bag" style={relicIconOf(curRelic, "bag") || 1} core={curRelic.core} /></span> };
  }
  const wornItemOf = {
    scene: wornScene, skin: wornSkin, bar: wornBar, frame: wornFrame, badge: wornBadgeItem,
    icon: wornIconPacks.length ? (active?.items || []).find((x) => x.iconPack && wornIconPacks.includes(x.iconPack)) || null : null,
  };
  // 칸을 누르면 아래 목록이 그 종류로(같은 칸을 다시 누르면 전체로) — 낀 것이 있으면 그 아이템을 골라 상세(해제 단추)를 보인다
  const tapEquip = (id) => {
    onTone();
    if (slotOn === id) { setSub("all"); return; }
    if (subKinds.some((k) => k.id === id)) setSub(id);
    // 낀 것이 이 탭 목록에 있을 때만 고른다(다른 유형으로 등록된 배지 등 — 없는 uid 를 고르면 첫 칸 상세로 바뀌었다)
    const worn = wornItemOf[id];
    if (worn?.uid && cosmeticKindsOf(worn).includes(id) && active?.items.some((x) => x.uid === worn.uid) && (!favOnlyOn || favs.has(favKeyOf(worn)) || favKeep.has(favKeyOf(worn)))) setSel(worn.uid);
  };
  const anyWorn = !!(curRelic || curScene || (curBarPick && curBarPick !== SKIN_NONE) || curSkin || curFrame || wornIds.length || Object.keys(curIcons).length);

  // uid 로 되짚는다 — 30초 폴링이 배열을 갈아끼워도 엉뚱한 것을 가리키지 않는다
  const selItem = sel ? rows.find((r) => r.uid === sel) || null : null;
  // 📌 빈 칸 — 2026-10-11 운영자 "인벤토리 칸이 너무 남잖아"로 마지막 줄만 채웠다가(예전 20칸), 2026-10-18 운영자 결정으로 목록 칸 바닥까지 빈 칸(fillOf · useFitRows).
  //    줄 수는 잰 값 — 칸이 바닥을 넘는 탭은 예전처럼 마지막 줄만. 재기 전엔 마지막 줄만(폰 4칸 · PC 6칸 중 큰 수, 줄 밖 빈 칸은 그 폭에서 숨김)
  //    📌 PC 6칸 — 큰 창(1100)에서 5칸이면 칸이 너무 커지고(운영자 "창이 너무 커진 느낌"), 8칸은 "너무 가로로 길어"

  // 📌 장착 판 — 「꾸미기」(· 관리자 「체험」) 탭에서만, 상세 · 목록 위에 전체 폭(2026-10-15 운영자 "아까 이 예시랑 너무 다른데" — 시안처럼 판이 맨 위에 넓게).
  //    옷장(무대 · 큰 미리보기 칸)으로 바꿔 봤다가 운영자 "내가 원한 건 이게 아니야 · 걍 전으로 가자"로 되돌렸다
  // 📌 칩(꾸미기 종류) · 정렬 줄 — 꾸미기 A 오른쪽과 다른 탭 목록 머리가 같은 줄을 쓴다(2026-10-16 운영자 "카테고리 부분은 작게 · 지금 인벤토리 디자인이랑 안 맞는 것도 있어")
  // 📌 왼쪽 칩 — 「즐겨찾기」(별 + 글자 · 즐겨찾기한 것만 켜고 끄기 · 2026-10-18) 하나. 즐겨찾기 칩은 맨 앞 늘 같은 자리 · 같은 폭(켜면 채운 별 · 노란 테 — 글자 · 폭 그대로)
  //    📌 2026-11-01 꾸미기 종류 칩(전체 · 카드 배경 · 카드 테두리 · 레벨바 · 프로필 테두리 · 배지)은 뺐다 — 운영자 "꾸미기 너무 많지 않니"(세 줄로 접혔다).
  //       무대 칸 다섯이 같은 일을 한다: 칸을 누르면 그 종류로 거르고, 다시 누르면 전체(tapEquip)
  const chipsLeft = (
    <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5">
      {favChipOk && (
        <button type="button" aria-pressed={favOnly}
          onClick={() => { setFavOnly((v) => !v); setFavKeep(new Set()); onTone(); }}
          style={PILL_W} className={`shrink-0 h-7 px-2.5 rounded-full border inline-flex items-center justify-center gap-1 text-[11px] font-bold leading-[26px] whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${favOnly ? "border-[#ffd34d]/60 text-[#ffd34d]" : "border-white/15 text-white/45 hover:text-white/75"}`}>
          <FavStar on={favOnly} size={14} />
          즐겨찾기
        </button>
      )}
    </div>
  );
  const chipSortRow = (groups[0]?.items.length ?? 0) > 1 ? (
        <div className="flex items-center gap-3 mb-2.5 -mt-1">
          {/* 📌 2026-10-17 칩은 줄을 접는다(숨은 가로 스크롤 금지 — chipSortRowA 와 같게) */}
          {chipsLeft}
          {/* 📌 정렬 — 넓은 화면은 네 단추, 좁으면 단추 하나 「기본 ▾」(2026-10-11 운영자 "너무 좁아지면 그냥 단추 표기로 해" — 꾸미기 칩과 한 줄에 다 들어가게).
                 모든 탭에서 같은 모양(탭마다 다르지 않게).
                 2026-10-17 「희귀도순」이 늘어 네 단추(약 230px)가 640~660 폭의 목록 칸(약 204px)을 넘쳐, 단추 하나 구간을 768 미만까지 넓혔다 */}
          <div aria-hidden={rows.length > 1 ? undefined : true} className={`shrink-0 relative ${rows.length > 1 ? "" : "invisible"}`}>
            <div role="radiogroup" aria-label="정렬" className="hidden md:flex items-center gap-0.5">
              {INV_SORTS.map((o) => (
                <button key={o.v} type="button" role="radio" aria-checked={sort === o.v} onClick={() => pickSort(o.v)}
                  className={`h-7 px-2 rounded-md text-[11px] font-bold leading-[28px] whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${sort === o.v ? "text-white" : "text-white/35 hover:text-white/70"}`}>
                  {o.l}
                </button>
              ))}
            </div>
            <button type="button" aria-haspopup="listbox" aria-expanded={sortOpen} aria-label={`정렬 · ${INV_SORTS.find((o) => o.v === sort)?.l || "기본"}`} onClick={() => { setSortOpen((v) => !v); onTone(); }}
              className="md:hidden h-7 pl-2.5 pr-2 rounded-full border border-white/15 text-[11px] font-bold leading-[26px] text-white/80 inline-flex items-center gap-1 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-white/60">
              {INV_SORTS.find((o) => o.v === sort)?.l || "기본"}
              <svg aria-hidden viewBox="0 0 20 20" className={`w-3 h-3 transition-transform ${sortOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            {sortOpen && (
              <>
                {/* 바깥을 누르면 닫힘 */}
                <button type="button" aria-hidden tabIndex={-1} className="md:hidden fixed inset-0 z-20 cursor-default" onClick={() => setSortOpen(false)} />
                <div role="listbox" aria-label="정렬" className="inv-drop md:hidden absolute right-0 top-full mt-1.5 z-30 min-w-[116px] rounded-2xl bg-[#1d1d1d] border border-white/10 p-1 shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)]">
                  {INV_SORTS.map((o) => (
                    <button key={o.v} type="button" role="option" aria-selected={sort === o.v} onClick={() => { pickSort(o.v); setSortOpen(false); }}
                      className={`w-full h-9 px-3 rounded-xl text-left text-[12px] font-bold whitespace-nowrap flex items-center justify-between gap-3 transition-colors outline-none focus-visible:bg-white/10 ${sort === o.v ? "text-white bg-white/[0.06]" : "text-white/60 hover:text-white hover:bg-white/[0.04]"}`}>
                      {o.l}
                      {sort === o.v && <svg aria-hidden viewBox="0 0 20 20" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="3"><path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      ) : null;
  // 📌 꾸미기 「종류」 단추(2026-11-01 운영자 A안 — 종류 칩이 세 줄로 접혀 "너무 많지 않니" → 칩을 빼 보니 "좀 그렇잖아" → 정렬 옆 드롭다운).
  //    정렬 「기본 ▾」과 같은 모양 · 같은 목록 판. 가진 종류만(둘 이상일 때). 무대 칸을 눌러 거르면 이 단추도 그 종류로(같은 sub), 고르면 무대 칸도 그 칸이 밝아진다
  const kindLabel = subOn === "all" ? "종류" : subKinds.find((k) => k.id === subOn)?.label || "종류";
  const kindPick = subKinds.length > 1 ? (
    <div className="shrink-0 relative">
      <button type="button" aria-haspopup="listbox" aria-expanded={kindOpen} aria-label={`종류 · ${subOn === "all" ? "전체" : kindLabel}`} onClick={() => { setKindOpen((v) => !v); setSortOpen(false); onTone(); }}
        className={`h-7 pl-2.5 pr-2 rounded-full border text-[11px] font-bold leading-[26px] inline-flex items-center gap-1 whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${subOn === "all" ? "border-white/15 text-white/80" : "border-white/70 text-white"}`}>
        {kindLabel}
        <svg aria-hidden viewBox="0 0 20 20" className={`w-3 h-3 transition-transform ${kindOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {kindOpen && (
        <>
          {/* 바깥을 누르면 닫힘 */}
          <button type="button" aria-hidden tabIndex={-1} className="fixed inset-0 z-20 cursor-default" onClick={() => setKindOpen(false)} />
          <div role="listbox" aria-label="종류" className="inv-drop absolute right-0 top-full mt-1.5 z-30 min-w-[132px] rounded-2xl bg-[#1d1d1d] border border-white/10 p-1 shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)]">
            {[{ id: "all", label: "전체" }, ...subKinds].map((k) => (
              <button key={k.id} type="button" role="option" aria-selected={subOn === k.id} onClick={() => { setSub(k.id); setKindOpen(false); onTone(); }}
                className={`w-full h-9 px-3 rounded-xl text-left text-[12px] font-bold whitespace-nowrap flex items-center justify-between gap-3 transition-colors outline-none focus-visible:bg-white/10 ${subOn === k.id ? "text-white bg-white/[0.06]" : "text-white/60 hover:text-white hover:bg-white/[0.04]"}`}>
                {k.label}
                {subOn === k.id && <svg aria-hidden viewBox="0 0 20 20" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="3"><path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" /></svg>}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  ) : null;
  // 꾸미기 A 오른쪽 칸(좁다) — 왼쪽 「즐겨찾기」, 오른쪽 「종류 ▾」 · 「기본 ▾」 단추 둘(한 줄)
  const chipSortRowA = (groups[0]?.items.length ?? 0) > 1 ? (
        <div className="flex items-start gap-1.5 mb-3">
          {chipsLeft}
          {kindPick}
          {/* 📌 정렬 — 넓은 화면은 세 단추, 폰(640 미만)은 단추 하나 「기본 ▾」(2026-10-11 운영자 "너무 좁아지면 그냥 단추 표기로 해" — 꾸미기 칩과 한 줄에 다 들어가게).
                 모든 탭에서 같은 모양(탭마다 다르지 않게) */}
          <div aria-hidden={rows.length > 1 ? undefined : true} className={`shrink-0 relative ${rows.length > 1 ? "" : "invisible"}`}>
            <div role="radiogroup" aria-label="정렬" className="hidden">
              {INV_SORTS.map((o) => (
                <button key={o.v} type="button" role="radio" aria-checked={sort === o.v} onClick={() => pickSort(o.v)}
                  className={`h-7 px-2 rounded-md text-[11px] font-bold leading-[28px] whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${sort === o.v ? "text-white" : "text-white/35 hover:text-white/70"}`}>
                  {o.l}
                </button>
              ))}
            </div>
            <button type="button" aria-haspopup="listbox" aria-expanded={sortOpen} aria-label={`정렬 · ${INV_SORTS.find((o) => o.v === sort)?.l || "기본"}`} onClick={() => { setSortOpen((v) => !v); setKindOpen(false); onTone(); }}
              className="h-7 pl-2.5 pr-2 rounded-full border border-white/15 text-[11px] font-bold leading-[26px] text-white/80 inline-flex items-center gap-1 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-white/60">
              {INV_SORTS.find((o) => o.v === sort)?.l || "기본"}
              <svg aria-hidden viewBox="0 0 20 20" className={`w-3 h-3 transition-transform ${sortOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            {sortOpen && (
              <>
                {/* 바깥을 누르면 닫힘 */}
                <button type="button" aria-hidden tabIndex={-1} className="fixed inset-0 z-20 cursor-default" onClick={() => setSortOpen(false)} />
                <div role="listbox" aria-label="정렬" className="inv-drop absolute right-0 top-full mt-1.5 z-30 min-w-[116px] rounded-2xl bg-[#1d1d1d] border border-white/10 p-1 shadow-[0_28px_56px_-28px_rgba(0,0,0,0.25)]">
                  {INV_SORTS.map((o) => (
                    <button key={o.v} type="button" role="option" aria-selected={sort === o.v} onClick={() => { pickSort(o.v); setSortOpen(false); }}
                      className={`w-full h-9 px-3 rounded-xl text-left text-[12px] font-bold whitespace-nowrap flex items-center justify-between gap-3 transition-colors outline-none focus-visible:bg-white/10 ${sort === o.v ? "text-white bg-white/[0.06]" : "text-white/60 hover:text-white hover:bg-white/[0.04]"}`}>
                      {o.l}
                      {sort === o.v && <svg aria-hidden viewBox="0 0 20 20" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="3"><path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      ) : null;
  // ── 꾸미기 A(「꾸미기」 · 관리자 「체험」 탭) — 왼쪽 무대 + 상세, 오른쪽 칩 + 실제 모습 칸 ──
  const wardA = active?.id === "cosmetic" || active?.id === "trial";
  // 유물을 입으면 카드 꾸미기 넷은 가려져 「착용」이 아니다(배지는 따로)
  // 아이콘 팩 — 가진 단추가 다 그 팩일 때 착용(유물을 입으면 가려져 착용 아님). 배지 — 배지 목록에서 본 유물(배지 겸함)도 배지로(badgeMode)
  const iconKindsOf = (it) => (it.iconKinds || []).filter((k) => ICON_KIND_SET.has(k));
  const iconWornOf = (it) => !curRelic && iconKindsOf(it).length > 0 && iconKindsOf(it).every((k) => curIcons[k] === it.iconPack);
  const badgeMode = (it) => !!it?.badgeId && (!it.relicKey || subOn === "badge");
  const wornOf = (it) => (badgeMode(it) ? wornIds.includes(it.badgeId) : it.iconKey ? iconWornOf(it) : it.relicKey ? !!curRelic : (!curRelic && ((!!it.sceneKey && it.sceneKey === curScene) || (!!it.barKey && !it.sceneKey && it.barKey === curBar) || (!!it.skinKey && it.skinKey === curSkin) || (!!it.skinKeys && it.skinKeys.includes(curSkin)) || (!!it.frameKey && it.frameKey === curFrame) || (!!it.frameKeys && it.frameKeys.includes(curFrame)))) || (!!it.badgeId && wornIds.includes(it.badgeId)));
  const glowA = invGlowOf(selItem || wornScene || wornSkin || wornFrame || null).replace("0.24)", "0.3)");
  // 📌 2026-11-01 카드 그림 · 머리글자 이름은 서버 별명(lib/nick) — 장착 칸 그림(LookArt)도 같은 값
  const meImgA = trialSession?.user?.image || "", meNameA = nickOf(trialSession?.user);
  // 📌 미리 보기 — 고른 아이템을 무대 카드에 입혀 본다(착용 전). 착용해야 바깥(레벨 페이지 카드)이 바뀐다.
  //    2026-10-17 운영자 "아이템을 클릭하면 미리보기가 바뀌어야지 착용하면 바깥도 바뀌는 거고" · "그럴 거면 미리보기가 왜 있어?"
  //    장착 칸 넷은 낀 것 그대로(미리 보는 동안 머리 글자만 「미리 보기」). 여러 키 묶음(등급 테두리 등)은 낀 키가 그 안이면 그것, 아니면 첫 키
  const tryKey = (one, many, cur) => one || (many?.length ? (many.includes(cur) ? cur : many[0]) : "");
  const tryOn = selItem ? { scene: selItem.sceneKey || "", bar: selItem.barKey || "", skin: tryKey(selItem.skinKey, selItem.skinKeys, curSkin), frame: tryKey(selItem.frameKey, selItem.frameKeys, curFrame) } : {};
  // 레벨바 — 레벨바 아이템이면 그 막대, 아니면 지금 낀 막대(배경을 입혀 봐도 막대는 그대로 — 2026-10-31 분리)
  const cardA = { skin: tryOn.skin || curSkin, scene: tryOn.scene || curScene, frame: tryOn.frame || curFrame, bar: tryOn.bar || curBar };
  // 아이콘 — 팩을 고르면 가진 단추 전부에 입혀 본다
  cardA.cardIcons = curIcons;
  if (selItem && selItem.iconKey) {
    const n = { ...curIcons };
    for (const k of iconKindsOf(selItem)) n[k] = selItem.iconPack;
    cardA.cardIcons = n;
  }
  // 유물 — 유물을 고르면 입혀 보고(안 입었으면 기본 모습), 다른 카드 꾸미기를 고르면 유물 없이(입으면 유물을 벗으니까)
  const otherLook = !!selItem && !selItem.relicKey && !!(selItem.sceneKey || selItem.barKey || selItem.skinKey || selItem.frameKey || selItem.iconKey);
  cardA.relic = selItem?.relicKey ? relicLook : otherLook ? null : curRelic || null;
  const tryingA = cardA.skin !== curSkin || cardA.scene !== curScene || cardA.frame !== curFrame || cardA.bar !== curBar || !!cardA.relic !== !!curRelic || !sameCardIcons(cardA.cardIcons, curIcons);
  const stageLabelA = tryingA ? "미리 보기" : "장착 중";
  // 📌 꾸미기에서 보기(2026-10-18 운영자 "전체에서 꾸미기 아이템 클릭하면 꾸미기 탭으로 가기") — 꾸미기 탭 밖에서 고른 꾸미기만.
  //    꾸미기 탭으로 넘어가 그 칸을 고른다(무대 카드에 입혀 보임 · 종류 칩은 전체로 — 그 칸이 걸러지지 않게). 「즐겨찾기」 거르기는 켠 그대로(그 칸은 이미 목록에 있다)
  const lookTabOn = groups.some((g) => g.id === "cosmetic") && active?.id !== "cosmetic" && active?.id !== "trial";
  const goLook = (it) => {
    lookJump.current = it.uid;
    pageJump.current = it.uid;
    onTab("cosmetic");
    setSel(it.uid);
    setSub("all");
    onTone();
  };
  // 칸을 두 번 누름 — 그 칸을 고르고 바로 착용 · 해제(배지도 착용 단추처럼 빈 칸에 달기 · 떼기 — 2026-12-17 정리). 꾸미기 · 체험 탭 그림 칸이 같이 쓴다
  const wearNow = (it) => { setSel(it.uid); if (simpleA(it) && !(sceneBusy || barBusy || skinBusy || frameBusy || iconBusy || badgeBusy || clearBusy)) wearA(it); };
  const simpleA = (it) => !!it && !(it.skinKeys?.length > 1 || it.frameKeys?.length > 1 || (it.expiresAt && it.renewId)) && (!!it.relicKey || [it.sceneKey, !it.sceneKey && it.barKey, it.skinKey, it.frameKey, it.badgeId, it.iconKey].filter(Boolean).length === 1); // 유물은 배지를 겸해도(11/2) 한 줄 상세
  // 📌 아이콘 착용 · 해제(2026-12-17 꾸미기 창 정리 — 배지처럼) — 「착용」은 그 아이템이 가진 단추 전부를 그 팩으로, 「착용 해제」는 그 단추들을 기본으로. 단추마다 바꾸기는 「아이콘 설정」 창
  const iconNameOf = (it) => invShortName(iconPackItemOf(it.iconPack) || it);
  const wearIcon = (it) => {
    const ks = iconKindsOf(it);
    if (!ks.length) return;
    const n = { ...curIcons };
    if (iconWornOf(it)) {
      for (const k of ks) delete n[k];
      return saveIcons(n, `${iconNameOf(it)} 아이콘을 해제했습니다`, false);
    }
    for (const k of ks) n[k] = it.iconPack;
    return saveIcons(n, `${iconNameOf(it)} 아이콘을 착용했습니다`, true);
  };
  // 📌 배지 착용 · 해제(2026-12-17 정리) — 「착용」은 첫 빈 칸에 달고, 「착용 해제」는 그 칸에서 뗀다. 칸이 다 찼으면 배지 창을 연다(뺄 배지를 고르게)
  const wearBadge = (it) => {
    if (badgeBusy || clearBusy) return;
    const slots = badgeSlotsOf(wornIds);
    const at = slots.indexOf(it.badgeId);
    if (at >= 0) return saveBadgeOrder(badgeOrderOf(takeBadgeAt(slots, at)), "take", badgeOrderOf(slots));
    const free = slots.indexOf(null);
    if (free < 0) { say("배지 칸이 다 찼습니다", "err"); openBadges(); return; }
    return saveBadgeOrder(badgeOrderOf(putBadgeAt(slots, free, it.badgeId).slots), "put", badgeOrderOf(slots));
  };
  // 상세 줄 테 단추 — 따로 여는 창이 있는 것만(배지 설정 · 커스텀 · 아이콘 설정). 자리는 늘 착용 단추 바로 왼쪽
  const setBtnOf = (it) => (!it ? null : badgeMode(it) ? { label: "배지 설정", onClick: openBadges } : it.relicKey ? { label: "커스텀", onClick: openRelic } : it.iconKey ? { label: "아이콘 설정", onClick: () => openIcons(it) } : null);
  const lookA = { image: meImgA, name: meNameA };
  const wearA = (it) => {
    if (badgeMode(it)) return wearBadge(it);
    if (it.iconKey) return wearIcon(it);
    // 유물 — 한 묶음. 입으면 마지막 설정(처음이면 기본 보이드 · 1 1 1 1 · 궤도 — 11/13 벗어도 남음), 다시 누르면 벗는다
    if (it.relicKey) return saveRelic(curRelic ? null : relicLook);
    // 유물을 입은 채 다른 카드 꾸미기를 입으면 유물은 벗는다(섞어 입기 없음 — 운영자 "다른 거 못 끼게")
    if (curRelic && (it.sceneKey || it.barKey || it.skinKey || it.frameKey)) {
      saveRelic(null, `${RELIC_NAME}을 벗고 바꿔 입었습니다`);
      if (it.sceneKey && it.barKey) { saveBar(it.barKey); return saveScene(it.sceneKey); }
      if (it.sceneKey) return saveScene(it.sceneKey);
      if (it.barKey) return saveBar(it.barKey);
      if (it.skinKey) return saveSkin(it.skinKey);
      return saveFrame(it.frameKey);
    }
    // 배경 + 레벨바 한 아이템 — 둘을 함께 끼우고 함께 뺀다(착용 판정은 배경 기준 — wornOf)
    if (it.sceneKey && it.barKey) {
      const off = it.sceneKey === curScene;
      saveBar(off ? SKIN_NONE : it.barKey);
      return saveScene(off ? SKIN_NONE : it.sceneKey);
    }
    if (it.sceneKey) return saveScene(it.sceneKey === curScene ? SKIN_NONE : it.sceneKey);
    if (it.barKey) return saveBar(wornOf(it) ? SKIN_NONE : it.barKey);
    if (it.skinKey) return saveSkin(wornOf(it) ? SKIN_NONE : it.skinKey);
    if (it.frameKey) return saveFrame(wornOf(it) ? SKIN_NONE : it.frameKey);
  };

  // ── 목록 격자(가방 칸 · 그림 칸 · 빈 칸) — 전체 · 아이템 · 그 밖 탭 · 꾸미기 탭이 같이 쓴다 ──
  const invCell = (it, i) => {
    const on = sel === it.uid;
    return <InvSlot key={it.uid || `i-${i}`} it={it} on={on} worn={wornOf(it)} fav={favs.has(favKeyOf(it))} onClick={() => { setSel(on ? null : it.uid); onTone(); }} />;
  };
  // 그림 칸(꾸미기 탭과 같은 LookTileA — 카드 배경 · 카드 테두리는 작은 카드, 프로필 테두리는 사진 둘레, 착용은 꺾쇠). 두 번 누르면 착용
  const lookCell = (it) => {
    const on = sel === it.uid;
    return <LookTileA key={it.uid} it={it} on={on} worn={wornOf(it)} fav={favs.has(favKeyOf(it))} image={meImgA} name={meNameA} onClick={() => { setSel(on ? null : it.uid); onTone(); }} onWear={() => wearNow(it)} />;
  };
  // 빈 칸 — 가방 빈 칸과 같은 홈 칸. 그림 칸 격자는 그 칸 모양(5:6). 줄 높이에 맞춰 늘린다(좁은 폰에서 이름 두 줄 + 상태 줄 칸이 조금 길어져도 같은 줄 바닥이 맞게)
  const emptyCell = (i, look, cls) => (
    <div key={`empty-${i}`} aria-hidden data-empty className={`${look ? "aspect-[5/6]" : "aspect-square"} w-full self-stretch ${cls}`} style={{ background: SLOT_BG, boxShadow: slotShadow(false, true) }}></div>
  );
  // 격자 — list 칸 뒤를 빈 칸으로(fillOf). cols: 칸 수 class(글자 그대로 — Tailwind 가 읽게) · m/p: 폰 · PC 칸 수(재기 전 마지막 줄 채우기용).
  //    last: 바닥까지 채울 맨 아래 격자(잰 값 fit · fillRef). note: 빈 목록 글자 — 빈 칸 위 가운데(격자 뒤에 두면 빈 칸이 바닥까지 찬 아래로 밀린다)
  const gridOf = (list, look, cols, m, p, last, note = "") => {
    // 쪽 넘기기는 바닥까지 채우는 맨 아래 격자(last)만 — 한 쪽 칸 수(per)만큼 그리고 뒤는 빈 칸
    const per = last ? perOf(list.length, fit) : 0;
    const pages = per ? Math.ceil(list.length / per) : 1;
    const pg = per ? Math.min(gridPage, pages - 1) : 0;
    const part = per ? list.slice(pg * per, pg * per + per) : list;
    const f = per ? { total: per, cls: () => "" } : fillOf(list.length, m, p, last ? fit : null);
    return (
      <div className="relative">
        <div ref={last ? fillRef : undefined} data-ar={look ? 1.2 : 1} className={`grid ${cols} gap-2.5`}>
          {Array.from({ length: f.total }, (_, i) => (i < part.length ? (look ? lookCell(part[i]) : invCell(part[i], pg * per + i)) : emptyCell(i, look, f.cls(i))))}
        </div>
        {per > 0 && <InvPager page={pg} pages={pages} onPage={(n) => { setGridPage(n); onTone(); }} />}
        {note && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <p className="px-3 py-1.5 rounded-full bg-[#131313] text-[12px] font-bold text-white/35 text-center">{note}</p>
          </div>
        )}
      </div>
    );
  };
  const noteOf = () => (loading ? "불러오는 중…" : favOnlyOn ? "즐겨찾기한 아이템이 없습니다" : error || "아직 보유한 아이템이 없습니다");

  const detailA =selItem && simpleA(selItem) ? (
    <DetailRow it={selItem} worn={wornOf(selItem)} busy={sceneBusy || barBusy || skinBusy || frameBusy || iconBusy || badgeBusy || clearBusy} onWear={() => wearA(selItem)} setBtn={setBtnOf(selItem)} fav={favOf(selItem)} onFav={() => toggleFav(selItem)} look={lookA} />
  ) : selItem ? (
    <InvDetail it={selItem} onGo={onClose} fav={favOf(selItem)} onFav={() => toggleFav(selItem)}
      sceneOn={!!selItem.sceneKey && selItem.sceneKey === curScene} onScene={saveScene} sceneBusy={sceneBusy || clearBusy} barOn={!!selItem.barKey && selItem.barKey === curBar} onBar={saveBar} barBusy={barBusy || clearBusy}
      skinOn={!!selItem.skinKey && selItem.skinKey === curSkin} skinCur={curSkin} onSkin={saveSkin} skinBusy={skinBusy || clearBusy}
      badgeSlot={selItem.badgeId ? wornIds.indexOf(selItem.badgeId) : -1} onBadgeOpen={openBadges}
      frameOn={!!selItem.frameKey && selItem.frameKey === curFrame} frameCur={curFrame} onFrame={saveFrame} frameBusy={frameBusy || clearBusy} />
  ) : null;
  const bodyA = wardA ? (
    <div className="sm:h-full sm:flex">
      <div ref={stageColRef} className="min-w-0 sm:flex-1 sm:overflow-y-auto no-bar px-4 sm:px-6 pt-4 sm:py-6 flex flex-col gap-4">
        <div className="sm:hidden">
          <StageMini slots={equipSlots} slotOn={slotOn} onSlot={tapEquip} card={cardA} label={stageLabelA} info={cardInfo} glow={glowA} press={pressN}
            image={meImgA} name={meNameA} onClearAll={clearAll} clearOff={!anyWorn || clearBusy || skinBusy || sceneBusy || barBusy || frameBusy || badgeBusy || iconBusy} />
        </div>
        <div className="hidden sm:block">
          <StageA fitH={stageFitH} slots={equipSlots} slotOn={slotOn} onSlot={tapEquip} card={cardA} label={stageLabelA} info={cardInfo} glow={glowA} press={pressN}
            image={meImgA} name={meNameA} onClearAll={clearAll} clearOff={!anyWorn || clearBusy || skinBusy || sceneBusy || barBusy || frameBusy || badgeBusy || iconBusy} />
        </div>
        {/* 상세 — PC 는 무대 아래. 폰은 목록 아래에 붙는 얇은 줄(DetailMini) */}
        {detailA && <div ref={stageDetailRef} className="hidden sm:block pt-1">{detailA}</div>}
      </div>
      <div data-look-list className="min-w-0 sm:w-[372px] sm:shrink-0 sm:border-l border-white/[0.08] sm:overflow-y-auto pop-scroll px-4 sm:px-5 pt-4 pb-6 sm:py-6">
        {chipSortRowA}
        {/* 그림 칸 3칸 — 뒤는 빈 칸으로 바닥까지(폰은 아래 붙는 상세 줄 위까지) */}
        {gridOf(rows, true, "grid-cols-3", 3, 3, true, rows.length === 0 ? noteOf() : "")}
        {selItem && (
          simpleA(selItem) ? (
            <div className="sm:hidden sticky bottom-0 -mx-4 mt-4 px-4 py-3 bg-[#141414]/95 backdrop-blur border-t border-white/10">
              <DetailMini it={selItem} worn={wornOf(selItem)} busy={sceneBusy || barBusy || skinBusy || frameBusy || iconBusy || badgeBusy || clearBusy} onWear={() => wearA(selItem)} setBtn={setBtnOf(selItem)} fav={favOf(selItem)} onFav={() => toggleFav(selItem)} look={lookA} />
            </div>
          ) : (
            <div className="sm:hidden mt-5">{detailA}</div>
          )
        )}
      </div>
    </div>
  ) : null;

  return (
    <>
    <PopShell
      open={open}
      onClose={onClose}
      title="인벤토리"
      count={groups[0]?.items.length ?? 0}
      icon="bag"
      corner="2xl"
      // 📌 창은 모든 탭이 같은 큰 창 1100 × 800 — 탭마다 크기를 바꾸면 탭 줄이 움직인다(2026-10-17 운영자 "그냥 똑같은 크기로 맞추라니까" · "탭줄도 키워봐").
      //    탭 줄도 큰 창에 맞춰 PC 에서 키운다(InvTab). 전체 · 아이템은 원래 틀(왼쪽 상세 + 격자) 그대로, PC 격자 6칸
      size="xl"
      tabsWrap
      // 📌 2026-11-14 탭을 바꾸면 본문만 0.12s 흐리게 들어온다(투명도만 — 빈 칸 채우기가 본문 크기를 잰다). 탭 줄 · 창 크기는 그대로
      fadeKey={active?.id}
      // 📌 「펫」 탭은 아이템 칸 대신 장면 화면(2026-11-07 — app/components/PetRoom.js). 탭을 옮길 때마다 새로 그려 착용 중인 펫이 맨 앞에 선다
      body={active?.id === "pet" ? (
        <PetRoom
          key="pet-room"
          rows={active.items}
          cur={curPet}
          busy={petBusy || clearBusy}
          onWear={savePet}
          onTone={onTone}
          nameOf={invShortName}
          kindOf={(it) => <RarityKind it={it} kind={invKindOf(it)} />}
        />
      ) : bodyA}
      // 📌 2026-10-11 격자는 두고(운영자 "격자는 필요할 듯") 붉은 번짐 대신 고른 아이템 색 번짐
      theme="inkGrid"
      glow={invGlowOf(selItem)}
      // 📌 불러오는 동안은 탭 줄 높이만 잡아 둔다 — 목록이 오면서 탭 줄이 생겨 본문이 한 번 밀려 내려가지 않게
      tabs={groups.length > 1 ? [
        ...groups.map((g) => (
          // 📌 탭 옆 숫자는 뺀다(2026-10-11 "카테고리 옆에 숫자도 빼고") — 개수는 머리의 전체 수 하나
          //    지금 탭을 다시 누르면 칩만 「전체」로(고른 칸은 그대로 — 예전엔 고른 칸이 비고 다시 안 골라져 상세가 빈 채로 남았다)
          //    「즐겨찾기」 거르기(favOnly)는 탭을 바꿔도 그대로
          <InvTab key={g.id} on={active?.id === g.id} onClick={() => { if (active?.id !== g.id) { onTab(g.id); setSel(null); setFavKeep(new Set()); } setSub("all"); onTone(); }} label={g.label} />
        )),
        // 고른 탭 밑줄 한 줄 — 탭 사이를 미끄러져 옮겨 간다(탭 줄 배치에는 끼지 않는다)
        <InvTabLine key="tab-line" on={active?.id} n={groups.length} />,
      ] : loading ? <span aria-hidden className="h-8"></span> : null}
      left={
        <>
        {/* 상세 칸 — 폰에서는 가방에서 가장 긴 상세 높이로 잡아 둔다(detailMin — 격자가 안 오르내리게) */}
        <div className={`relative flex flex-col sm:flex-1 ${detailMin ? "overflow-y-auto overflow-x-hidden no-bar overscroll-contain" : ""}`} style={detailMin ? { height: detailMin } : undefined}>
        {selItem ? (
          <InvDetail it={selItem} onGo={onClose} fav={favOf(selItem)} onFav={() => toggleFav(selItem)} onLook={lookTabOn && isLookRow(selItem) ? () => goLook(selItem) : undefined}
            petOn={!!selItem.petKey && selItem.petKey === curPet} onPet={savePet} petBusy={petBusy || clearBusy}
            sceneOn={!!selItem.sceneKey && selItem.sceneKey === curScene} onScene={saveScene} sceneBusy={sceneBusy || clearBusy} barOn={!!selItem.barKey && selItem.barKey === curBar} onBar={saveBar} barBusy={barBusy || clearBusy}
            skinOn={!!selItem.skinKey && selItem.skinKey === curSkin} skinCur={curSkin} onSkin={saveSkin} skinBusy={skinBusy || clearBusy}
            badgeSlot={selItem.badgeId ? wornIds.indexOf(selItem.badgeId) : -1} onBadgeOpen={openBadges}
            frameOn={!!selItem.frameKey && selItem.frameKey === curFrame} frameCur={curFrame} onFrame={saveFrame} frameBusy={frameBusy || clearBusy} />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-6 sm:py-0">
            {/* 고른 칸이 없을 때 — 빈 가방 표시만(안내 문장은 운영자 "개짜침"으로 뺐다) */}
            <span aria-hidden className="w-14 h-14 rounded-2xl border border-dashed border-white/15 flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="1.6">
                <path d={ICON_PATHS.bag} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </div>
        )}
        {/* 재는 칸 — 가방 아이템 전부의 상세를 보이지 않게(높이 0 · 잘림 — 스크롤 길이도 안 늘린다). 폰에서만 쓴다 */}
        <div ref={measureRef} aria-hidden className="sm:hidden absolute inset-x-0 top-0 h-0 overflow-hidden invisible pointer-events-none">
          {(allItems || []).map((it) => (
            <div key={it.uid}>
              {/* 즐겨찾기 · 꾸미기에서 보기 단추 자리도 같게 — 누르는 일은 없다 */}
              <InvDetail it={it} petOn={!!it.petKey && it.petKey === curPet} sceneOn={!!it.sceneKey && it.sceneKey === curScene} barOn={!!it.barKey && it.barKey === curBar} skinOn={!!it.skinKey && it.skinKey === curSkin} skinCur={curSkin} badgeSlot={it.badgeId ? wornIds.indexOf(it.badgeId) : -1}
                frameOn={!!it.frameKey && it.frameKey === curFrame} frameCur={curFrame} fav={favOf(it) == null ? null : false} onLook={lookTabOn && isLookRow(it) ? noop : undefined} />
            </div>
          ))}
        </div>
        </div>
        </>
      }
      footer={
        synced === false ? (
          <div className="relative z-10 shrink-0 border-t border-white/[0.08] bg-white/[0.02] px-5 sm:px-7 py-3">
            <p className="text-[11px] text-white/30 break-keep">디스코드 역할을 확인하지 못해 구매 기록 기준으로 표시하고 있습니다.</p>
          </div>
        ) : null
      }
    >
      {/* 정렬 — 탭 줄이 아니라 목록 머리에(탭이 밀리지 않게). 고른 것만 밝게, 굵기는 같게
          📌 한 개뿐인 탭에서도 자리는 남긴다(가린다) — 탭을 오갈 때 격자가 이 줄만큼 오르내리지 않게 */}
      {/* 📌 같은 줄 왼쪽에 「즐겨찾기」(거르기) · 꾸미기 종류 칩(chipsLeft). 폰에서 넘치면 칩만 줄을 접는다(정렬은 제자리) */}
      {chipSortRow}
      {/* invGroups 는 보유 0개면 [] 를 돌려준다 — groups[0] 로 판정하면 신규 유저에게 문구가 안 뜬다 */}
      {gridOf(rows, false, "grid-cols-4 sm:grid-cols-6", 4, 6, true, rows.length === 0 ? noteOf() : "")}
    </PopShell>
    {/* 유물 꾸미기 창 — 코어 색 · 조각 1 · 2 · 3 · 주사위 · 적용 */}
    {relicP.shown && (
      <RelicWindow leaving={relicP.leaving} cur={relicLook} closet={curCloset} onCloset={saveCloset} onSay={say} busy={relicBusy} onClose={closeRelic} onSave={(p) => saveRelic(p, `${RELIC_NAME} 꾸미기를 적용했습니다`)} image={trialSession?.user?.image || ""} name={nickOf(trialSession?.user)} />
    )}
    {iconP.shown && (
      <IconWindow leaving={iconP.leaving} onClose={closeIcons} packs={iconPackRows} icons={curIcons} busy={iconBusy || clearBusy} onSave={saveIcons} onTone={onTone} start={iconWin} />
    )}
    {badgeP.shown && (
      <BadgeWindow leaving={badgeP.leaving} onClose={closeBadges} items={badgeItems} badges={badges} busy={badgeBusy} onSave={saveBadgeOrder} onTone={onTone} />
    )}
    {/* 📌 2026-11-14 착용 · 해제 알림은 공용 토스트(say → toast) — 가방 자체 흰 알약은 뺐다 */}
    <style>{INV_CSS}</style>
    </>
  );
};

// 📌 새 보유 목록을 받을 때 — 디스코드 역할 확인에 실패한 응답(synced:false)은 역할로 가진 것((B) r: 항목)이 빠져 온다.
//    그 응답이 멀쩡하던 목록을 덮으면 레벨 보상 · 역할 아이템이 새로고침 전까지 사라지므로, 직전 목록의 역할 항목을 남긴다.
//    다음에 확인에 성공한 응답(synced:true)이 오면 그대로 갈아끼운다(정말 뺏긴 역할은 그때 빠진다).
export function mergeMyItems(prev, next) {
  if (!next || next.synced !== false || !Array.isArray(prev?.items)) return next;
  const have = new Set((next.items || []).map((it) => it.uid));
  const keep = prev.items.filter((it) => String(it.uid || "").startsWith("r:") && !have.has(it.uid));
  if (!keep.length) return next;
  // 등급 · 레벨 보상은 서버 순서처럼 맨 앞
  const top = keep.filter((it) => it.source === "level");
  const rest = keep.filter((it) => it.source !== "level");
  return { ...next, items: [...top, ...(next.items || []), ...rest] };
}

// 📌 카드 스킨 저장보다 먼저 떠난 조회(폴링 · 가방 열기)가 늦게 도착하면 cardSkin 만 저장한 값으로 둔다 — 옛 스킨으로 되돌리지 않게.
//    t0: 조회를 시작한 시각, saved: { at: 저장 시각, v: 저장 결과 스킨 키 }
export function keepSavedSkin(data, t0, saved) {
  return data && saved && t0 < saved.at ? { ...data, cardSkin: saved.v } : data;
}
// 📌 배지도 같은 규칙 — 저장보다 먼저 떠난 조회는 badges 만 저장한 목록으로 둔다. saved: { at: 저장 시각, v: 저장 결과 배지 목록 }
export function keepSavedBadges(data, t0, saved) {
  return data && saved && t0 < saved.at ? { ...data, badges: saved.v } : data;
}
// 📌 아바타 테두리도 같은 규칙 — 저장보다 먼저 떠난 조회는 avatarFrame 만 저장한 키로 둔다. saved: { at: 저장 시각, v: 저장 결과 테두리 키 }
export function keepSavedFrame(data, t0, saved) {
  return data && saved && t0 < saved.at ? { ...data, avatarFrame: saved.v } : data;
}
// 📌 카드 배경도 같은 규칙 — 저장보다 먼저 떠난 조회는 cardScene 만 저장한 키로 둔다. saved: { at: 저장 시각, v: 저장 결과 배경 키 }
export function keepSavedScene(data, t0, saved) {
  return data && saved && t0 < saved.at ? { ...data, cardScene: saved.v } : data;
}
// 📌 레벨 막대도 같은 규칙(2026-10-31) — saved: { at: 저장 시각, v: { cardBarPick, cardBar } }
export function keepSavedBar(data, t0, saved) {
  return data && saved && saved.v && t0 < saved.at ? { ...data, cardBarPick: saved.v.cardBarPick, cardBar: saved.v.cardBar } : data;
}
// 📌 카드 단추 아이콘도 같은 규칙(2026-12-17) — saved: { at: 저장 시각, v: 저장한 { bag, star, … } }
export function keepSavedIcons(data, t0, saved) {
  return data && saved && saved.v && t0 < saved.at ? { ...data, cardIcons: saved.v } : data;
}
// 📌 펫도 같은 규칙(2026-11-07) — saved: { at: 저장 시각, v: 낀 펫 정보(해제면 null) }
export function keepSavedPet(data, t0, saved) {
  return data && saved && t0 < saved.at ? { ...data, pet: saved.v } : data;
}

// 📌 그 자리에서 여는 인벤토리 — 내 정보 · ARCTIC 이 쓴다. 열 때마다 /api/shop/my-items 를 새로 읽는다.
//    처음 읽기 전에는 빈 가방 문구 대신 불러오는 중. 여닫는 소리는 레벨 가방과 같다(낮은음 → 높은음 / 반대).
export function InventoryPopup({ open, onClose }) {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("all");
  const skinSaved = useRef({ at: 0, v: "" }); // 마지막 스킨 저장(keepSavedSkin)
  const badgeSaved = useRef({ at: 0, v: [] }); // 마지막 배지 저장(keepSavedBadges)
  const frameSaved = useRef({ at: 0, v: "" }); // 마지막 테두리 저장(keepSavedFrame)
  const sceneSaved = useRef({ at: 0, v: "" }); // 마지막 카드 배경 저장(keepSavedScene)
  const barSaved = useRef({ at: 0, v: null }); // 마지막 레벨 막대 저장(keepSavedBar)
  const iconSaved = useRef({ at: 0, v: null }); // 마지막 아이콘 저장(keepSavedIcons)
  useEffect(() => {
    if (!open) return;
    playTone(392, 0.06, "sine", 0.03);
    const t = setTimeout(() => playTone(587, 0.08, "sine", 0.03), 90);
    let alive = true;
    const t0 = Date.now();
    fetch("/api/shop/my-items", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        // 실패는 빈 가방과 구분한다 — 받아 둔 목록(과 지금 스킨 · 연동 여부)이 있으면 그대로 두고 문구만 바꾼다
        if (d?.success) setData((cur) => mergeMyItems(cur, keepSavedIcons(keepSavedBar(keepSavedScene(keepSavedFrame(keepSavedBadges(keepSavedSkin(d.data, t0, skinSaved.current), t0, badgeSaved.current), t0, frameSaved.current), t0, sceneSaved.current), t0, barSaved.current), t0, iconSaved.current)));
        else setData((cur) => ({ ...(cur || {}), items: cur?.items || [], error: d?.error || "불러오지 못했습니다" }));
      })
      .catch(() => { if (alive) setData((cur) => ({ ...(cur || {}), items: cur?.items || [], error: "불러오지 못했습니다" })); });
    return () => { alive = false; clearTimeout(t); };
  }, [open]);
  const groups = useMemo(() => buildInvGroups(data?.items || []), [data]);
  const close = () => {
    playTone(523, 0.06, "sine", 0.025);
    setTimeout(() => playTone(349, 0.08, "sine", 0.025), 90);
    onClose();
  };
  return (
    <BagOverlay
      open={open}
      onClose={close}
      groups={groups}
      tab={tab}
      onTab={setTab}
      synced={data?.synced}
      loading={data === null}
      error={data?.error}
      onTone={() => playTone(620, 0.04, "sine", 0.025)}
      cardSkin={data?.cardSkin || ""}
      onSkinChange={(k) => {
        skinSaved.current = { at: Date.now(), v: k };
        setData((cur) => (cur ? { ...cur, cardSkin: k } : cur));
      }}
      cardScene={data?.cardScene || ""}
      onSceneChange={(k) => {
        sceneSaved.current = { at: Date.now(), v: k };
        setData((cur) => (cur ? { ...cur, cardScene: k } : cur));
      }}
      cardBar={data?.cardBar || ""}
      cardBarPick={data?.cardBarPick || ""}
      onBarChange={(v) => {
        barSaved.current = { at: Date.now(), v };
        setData((cur) => (cur ? { ...cur, ...v } : cur));
      }}
      badges={data?.badges}
      onBadgesChange={(list) => {
        badgeSaved.current = { at: Date.now(), v: list };
        setData((cur) => (cur ? { ...cur, badges: list } : cur));
      }}
      avatarFrame={data?.avatarFrame || ""}
      onFrameChange={(k) => {
        frameSaved.current = { at: Date.now(), v: k };
        setData((cur) => (cur ? { ...cur, avatarFrame: k } : cur));
      }}
      cardIcons={data?.cardIcons || null}
      onIconChange={(v) => {
        iconSaved.current = { at: Date.now(), v };
        setData((cur) => (cur ? { ...cur, cardIcons: v } : cur));
      }}
    />
  );
}
