"use client";

import { Fragment, useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from "react";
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
import { useInvFit, isTightW, InvShell, toneOf, tileSubOf, FitText, DetailText, GearLv, Facts, Actions, FavFilter, FavBtn, ClearBtn, SortWords, Drop, Tile, TilePages, PictureHalf, Bob, EquipSlot, BadgeSlots, BADGE_BACK, INV_WINDOW_CSS } from "./InventoryWindow";
import { GearHandle, GearBoard, GearPanel, GEAR_CSS } from "./GearWindow";
import { usePresence, useFocusTrap } from "./usePresence";
import { toast, toastKindOf } from "./Toast";
import { artOfSkin, artOfScene, artOfBar, artOfFrame } from "@/lib/cosmeticArt";
import { useAdminView } from "./AdminView";
import { rarityRank, RARITIES } from "@/lib/rarity";
import { nickOf } from "@/lib/nick";
import { RELIC_KEY, RELIC_NAME, RELIC_COLOR, normPick, normCloset, relicOut, relicIconOf } from "@/lib/relic/meta";
import { PETS, PET_OF, PET_NONE, petArtOf, petInfoOf } from "@/lib/pets";
import { PETS_ON, ACHIEVEMENTS_LIVE } from "@/lib/wip";
import { CARD_ICON_KINDS, ICON_PACKS, ICON_PACK_OF, cardIconArtOf } from "@/lib/cardIcons";
import { PetScene, PetGrowth } from "./PetRoom";
import { artKeyOf, itemArtBody } from "@/lib/itemArt";
import { artBoxOf } from "@/lib/itemArtBox";
const RARITY_TOP = RARITIES.length; // 등급 보상 — 모든 희귀도보다 앞
import {
  SKIN_OF, SKIN_NONE, FRAME_OF, SCENE_OF, BAR_OF, BARS, shownBarOf, SKIN_RANK_ALL, FRAME_ALL,
  MAX_BADGES, badgeSlotsOf, badgeOrderOf, firstEmptySlot, pickSlot, putBadgeAt, takeBadgeAt,
  AUTO_SCOPE, scopeLabelOfKeys, scopeLabelOfKind, describeEffect, SKINS, SCENES, FRAMES,
} from "@/lib/itemEffects";
import { isOutSkin } from "@/lib/cardSkins/outKeys";

// 📌 장착 판 미리보기의 카드 테두리 · 카드 배경 그림(SkinFrame → lib/cardSkins, 그림 코드가 크다) — 꾸미기 탭을 열 때만 받는다(ARCTIC 목록 화면 짐을 늘리지 않게)
const SkinFrame = dynamic(() => import("./SkinFrame"), { ssr: false });
// 📌 유물 「사건의 지평선」(2026-11-02) — 캔버스 그림 · 꾸미기 창 · 칸 그림은 따로 실어 온다(그림 코드가 크다). 한 묶음: 입으면 카드 배경 · 테두리 · 레벨바 · 프로필 테두리를 통째로
const RelicLayers = dynamic(() => import("./RelicLayers"), { ssr: false });
const RelicWindow = dynamic(() => import("./RelicWindow"), { ssr: false });
const RelicThumb = dynamic(() => import("./RelicThumb"), { ssr: false });
const RelicIcon = dynamic(() => import("./RelicIcon"), { ssr: false, loading: () => <span aria-hidden className="block w-6 h-6"></span> });

// 📌 인벤토리 — 레벨 대시보드의 가방 팝업을 내 정보 · ARCTIC 에서도 그 자리에 띄운다 (다른 화면으로 넘기지 않는다)

// 📌 인벤토리 분류 — 아이템 등록의 유형(type)이 기준이다.
//    탭 순서는 이 표를 따른다 (실제로 가진 분류만 만든다 — 빈 탭을 띄우지 않는다. 「역할」도 같다: 2026-12-28 늘 띄워 봤다가 운영자 "역할 없으면 그냥 역할 탭이 없는 게 낫겠는데")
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
// 기간제 — 역할 기간제는 봇이 역할을 준 때부터 센다(2026-10-04). 아직 지급 대기(provisional)면 남은 기간을 세지 않는다(InventoryWindow leftOf)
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

// 📌 2026-11-14 무대 카드 갈아 끼울 때 옛 카드가 걷힌다 — 가방이 열려 있는 동안 싣는다. 움직임 줄이기면 꺼진다
const INV_CSS = `
@keyframes invCardOut { to { opacity: 0; } }
.inv-card-out { animation: invCardOut .18s ease-out forwards; }
@media (prefers-reduced-motion: reduce) { .inv-card-out { animation: none; display: none; } }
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

// 📌 겹쳐 뜨는 창(배지 · 아이콘 설정)의 칸 — 2026-12-21 인벤토리 새 창과 같은 남색 면 · 둥근 모서리 11 · 고른 칸은 크림 테(그 전 「홈 칸」)
const SLOT_BG = "#17223b";
// ring: 바깥 테만 바꿀 때(배지 창 — 끌어다 놓는 중인 칸은 흐린 크림 2px)
const slotShadow = (on, ring = "") => ring || (on ? "0 0 0 2px #0d1526, 0 0 0 5px #fff4dc" : "none");
// 📌 키보드 포커스 테 — 칸은 그림자(box-shadow)로 테를 그려 ring 이 안 보이므로 outline. outline-none 이 테 모양(--tw-outline-style)까지 지우므로 solid 를 다시 준다
const SLOT_FOCUS = "outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70";

// ══ 즐겨찾기(2026-10-17) — 계정마다(GET · POST /api/shop/inv-favorites). 상세의 별 단추로 넣고 빼고, 넣은 칸은 오른쪽 위 노란 별(FavStar) ══
//    2026-10-18 따로 탭은 없다(운영자 "필터가 따로 있는 거면 즐겨찾기 카테고리가 왜 있을까") — 탭마다 「즐겨찾기」 거르기 칩으로만 본다
//    저장 키는 물건 키(lib/inventory favKey — 같은 아이템이면 같은 키: 기간제 → 무제한으로 다시 사도 그대로), 없으면 칸 uid
const favKeyOf = (it) => it?.favKey || it?.uid || "";
// 📌 2026-12-05 칸 이름 맞춤(말줄임 금지 — 운영자 "아이템 이름 길면 다 이상해지고") — 정한 줄 수(lines)에 안 들면 글자를 10 → 9 → 8px 로 줄이고,
//    그래도 넘치면 줄을 늘린다(잘리는 것보다 낫다). lift 를 주면(가방 칸) 늘어난 이름 · 상태 줄이 칸 바닥(아래 띠 위 7px)을 넘는 만큼 아이콘째 올린다(--lift)
// 창 칸 이름(배지 창 · 아이콘 설정 창) — 두 줄까지 줄 바꿈, 넘치면 글자를 줄인다(말줄임 없음)
function BoxName({ text }) {
  const ref = useRef(null);
  useNameFit(ref, 2, text);
  return <span ref={ref} className="w-full text-[10px] font-black leading-tight text-center text-[#fff4dc] break-keep [overflow-wrap:anywhere]">{text}</span>;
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
// ══ 2026-12-21 새 인벤토리 창(app/components/InventoryWindow.js — 남색 판)의 그림 · 자리 ══
//    「전체」 등은 아이콘을 크게, 「꾸미기」는 실제 모습(LookArt). 도트 아이콘은 ItemIcon 이 정수 배로만 그린다
// 📌 고른 크기 아이콘(2026-12-21 운영자 "아이콘 크기를 좀 맞춰야 하지 않을까") — 도트마다 칸 수(16 · 24 · 32 …)와 둘레 여백이 달라 크기가 들쭉날쭉했다.
//    칸 수와 상관없이 판을 size 한 크기로 그리고(보통 화면은 도트가 고르게 정수 배) 몸통(artBoxOf) 가운데를 자리 가운데에 놓는다. 📌 첫 판은 몸통 키를 64 에 맞췄다가 "비율이 더 안 맞잖아 · 너무 커" — 목록 칸은 48
export function EvenIcon({ it, size, dim = false }) {
  const tier = invTierOf(it), key = tier || it.imageUrl ? "" : artKeyOf(it.icon);
  const html = useMemo(() => ({ __html: key ? itemArtBody(key) : "" }), [key]);
  if (!key) return <InvIcon it={it} size={Math.round(size * (tier ? (size > 90 ? 0.72 : 0.84) : it.imageUrl || it.relicKey ? 1 : 0.84))} color={invAccentOf(it)} dim={dim} />;
  const b = artBoxOf(key), big = b.n > 24, raw = (size * (b.n > 32 ? 1.12 : 1)) / b.n;
  const k = big || (typeof window !== "undefined" && window.devicePixelRatio >= 2) ? raw : Math.max(1, Math.round(raw));
  return (
    <span aria-hidden className="relative block shrink-0" style={{ width: b.w * k, height: b.h * k, opacity: dim ? 0.35 : 1 }}>
      <svg viewBox={`0 0 ${b.n} ${b.n}`} width={b.n * k} height={b.n * k} shapeRendering="crispEdges" className="absolute max-w-none" style={{ left: -b.x * k, top: -b.y * k, overflow: "visible" }} dangerouslySetInnerHTML={html} />
    </span>
  );
}
// 큰 그림 — 선 아이콘은 꽉 채우면 뚱뚱해 조금 작게
function BigArt({ it, size }) {
  const k = invTierOf(it) || artKeyOf(it.icon) || it.imageUrl || it.relicKey ? 1 : 0.76;
  return <EvenIcon it={it} size={Math.round(size * k)} dim={it.status !== "completed"} />;
}
// 설명 — 비어 있으면 종류와 받은 곳
const FROM_TEXT = { pass: "시즌 패스 보상", event: "이벤트 패스 보상", goedam: "괴담회 보상", invite: "친구 초대 보상", explore: "항해 보상", grant: "운영진 지급", booster: "서버 부스터 혜택" };
const invDescOf = (it) => {
  if (it.description) return it.description;
  if (it.source === "level") return it.rewardLevel != null ? `Lv.${it.rewardLevel} 도달 보상` : "레벨 보상";
  const from = it.source === "season" ? `시즌 ${it.seasonNo} 보상` : FROM_TEXT[it.source] || "";
  return [invKindOf(it), from].filter(Boolean).join("\n");
};
// 효과 위 줄 — 레벨 · 적용 범위
const invFactRows = (it) => {
  const scope = it.petKey ? "" : invScopeOf(it);
  return [...(it.rewardLevel != null && it.description ? [["레벨", `Lv.${it.rewardLevel}`]] : []), ...(scope ? [["적용 범위", scope]] : []), ...(it.use || [])];
};
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
// 목록 칸 자리 — kind: all(전체 · 아이템 …) · look(꾸미기 · 체험) · pet. 판 키가 낮으면 칸 키가 줄고, 넓으면 칸이 늘어난다
const phoneCardH = (H) => clampN(300 - (760 - H), 220, 300); // 폰 꾸미기 카드 키
const phoneCut = (H) => clampN(627 - H, 0, 62); // 키 작은 폰 — 위 상세를 이만큼 줄여 목록 두 줄을 지킨다
const WIDE_L = 284; // 펼친 폴드 — 왼쪽(고른 아이템) 칸 폭
// 폰 · 폴드 장비 화면 — 폰: 아홉 칸 + 능력 합 / 고른 아이템 / 목록. 폴드: 왼쪽 아홉 칸 + 능력 합, 오른쪽 고른 아이템 + 목록
const gearLay = ({ wide, W, H }) => {
  if (wide) { const h = clampN(Math.floor((H - 240) / 3), 72, 104), sum = 62 + h * 3 + 12 + 16; return { h, sum: { left: 18, width: WIDE_L - 36, top: sum }, room: H - sum - 20, grid: { left: 16, width: WIDE_L - 32, top: 62 }, x: WIDE_L + 16, pick: 62, list: 188 }; }
  const gw = clampN(W - 50 - 168, 150, 264), h = clampN(Math.min(58 + Math.floor((H - 560) / 6), Math.round((gw - 12) / 3) + 6), 54, 84), pick = 58 + h * 3 + 12 + 14; // 오른쪽 능력 합 자리(168)는 늘 남긴다 — 「매일 음성 60분 +1,000 XP」가 들어가는 폭
  return { h, grid: { left: 16, width: gw, top: 58 }, sum: { left: 16 + gw + 18, right: 16, top: 58 }, room: h * 3 + 12, x: 16, pick, list: pick + 122 };
};
function invGridOf({ pc, wide, W, H }, kind) {
  if (kind === "gear") {
    const g = gearLay({ wide, W, H }), left = wide ? WIDE_L : 0, w = W - left, cols = Math.max(wide ? 3 : 4, Math.floor((w - 24) / 92)), room = H - g.list - 22, rows = Math.max(wide ? 2 : 1, Math.floor(room / 82));
    return { box: { left, top: g.list, width: w }, padX: 16, cols, rows, h: Math.min(110, Math.floor(room / rows) - 8), gap: 8, plate: 34 };
  }
  if (wide && kind === "all") {
    const cols = Math.max(3, Math.floor((W - WIDE_L - 24) / 90)), rows = Math.max(2, Math.floor((H - 150) / 102));
    return { box: { left: WIDE_L, top: 128, width: W - WIDE_L }, padX: 16, cols, rows, h: Math.min(124, Math.floor((H - 150) / rows) - 8), gap: 8, plate: 34 };
  }
  if (pc && kind === "all") {
    const rows = Math.max(5, Math.floor((H - 150) / 130)), cols = Math.max(3, Math.floor((W - 410) / 115));
    return { box: { left: 372, top: 128, width: W - 372 }, padX: 24, cols, rows, h: Math.floor((H - 150) / rows) - 10, gap: 10, plate: 38 };
  }
  if (pc) {
    const rows = Math.max(4, Math.floor((H - 152) / 162));
    return { box: { left: W - 384, top: 128, width: 384 }, padX: 24, cols: 3, rows, h: Math.floor((H - 152) / rows) - 11, gap: 11, plate: 42 };
  }

  const top = kind === "all" ? 417 - phoneCut(H) : kind === "pet" ? 450 : phoneCardH(H) + 200;
  const cols = Math.max(4, Math.floor((W - 24) / 92));
  const rows = kind === "all" ? Math.max(2, Math.floor((H - top - 22) / 94)) : 2; // 짧은 화면(접은 폴드 · 주소 줄 있는 폰)도 두 줄은 지킨다(2027-01-01 "인벤토리 한 줄만 나오는 건 무슨 초식이냐")
  return { box: { left: 0, top, width: W }, padX: 16, cols, rows, h: Math.min(124, Math.floor((H - top - 22) / rows) - 8), gap: 8, plate: kind === "all" ? 34 : 0 };
}
// 꾸미기 칸 그림 크기 — 칸 폭 w · 그림 자리 키 s 안에서 종류마다(LookArt 는 카드 0.6 · 사진 0.44 · 아이콘 0.5 배로 그린다)
const lookSizeOf = (it, w, s) => Math.round(
  it.barKey && !it.sceneKey ? w * 0.86
    : it.relicKey || it.sceneKey || it.skinKey || it.skinKeys?.length ? Math.min(w * 1.01, s * 0.97)
      : it.frameKey || it.frameKeys?.length ? Math.min(w * 1.24, s * 1.22)
        : Math.min(w * 1.18, s * 1.13)
);

// 📌 인벤토리 미리보기 — 아이템 등록 칸에서 "가방에 이렇게 보인다" 를 입력과 함께 바로 보여 준다.
//    가방과 같은 그림 판 · 상세 글 · 칸. 상태는 늘 "보유 중", 기간은 영구로 둔다
//    (2026-10-25 넘겨준 count 가 있으면 수량, expiresAt 이 있으면 남은 기간 — 괴담회 추첨권. app/admin/shop/page.tsx regPreviewItem).
//    📌 2026-10-17 분류 · 짧은 이름 — 넘겨준 값(categoryLabel · shortName)이 있으면 그대로, 없으면 입력값으로 정한다(lib/itemCategory.js —
//       직접 정한 분류(category) > 이름 머리말 > 자동(유형 · 효과 effects)). 가방 칸 · 상세와 같은 글자가 보이게
export function InventoryItemPreview({ item, effectLines }) {
  const it = {
    status: "completed", ...item,
    categoryLabel: item?.categoryLabel || resolveCategory(item || {}),
    shortName: item?.shortName || shortNameOf(item?.name),
    effectLines: Array.isArray(effectLines) ? effectLines : [],
  };
  const tone = toneOf(it, invAccentOf(it));
  return (
    <div className="iv m rounded-2xl" style={{ background: "#0d1526" }}>
      <style dangerouslySetInnerHTML={{ __html: INV_WINDOW_CSS }} />
      <div className="relative" style={{ height: 148 }}>
        <PictureHalf tone={tone} box={{ left: 0, top: 0, width: "100%", height: 148 }}><Bob id="p"><BigArt it={it} size={112} /></Bob></PictureHalf>
      </div>
      <div className="flex items-start gap-3 p-4">
        <div className="min-w-0 flex-1">
          <DetailText it={it} tone={tone} name={invShortName(it)} desc={invDescOf(it)} />
          <div className="iv-more"><Facts rows={invFactRows(it)} lines={invEffectLinesOf(it)} /></div>
        </div>
        <div className="shrink-0 grid" style={{ width: 88, height: 102 }}>
          <Tile name={invShortName(it)} title={it.name} tone={tone} sub={tileSubOf(it)} plate={36} art={<EvenIcon it={it} size={48} />} />
        </div>
      </div>
    </div>
  );
}

// 쪽 단추(배지 창 · 아이콘 설정 창) ‹ 1 / 3 ›
const InvPager = ({ page, pages, onPage }) => {
  const btn = "w-9 h-9 rounded-full bg-[#24345a] text-[#fff4dc] flex items-center justify-center transition-colors enabled:hover:bg-[#2d406d] disabled:opacity-30 outline-none focus-visible:ring-2 focus-visible:ring-[#fff4dc]";
  const arrow = (d) => <svg aria-hidden viewBox="0 0 20 20" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.6"><path d={d} strokeLinecap="round" strokeLinejoin="round" /></svg>;
  return (
    <div className="mt-3 flex items-center justify-center gap-3">
      <button type="button" aria-label="이전 쪽" disabled={page <= 0} onClick={() => onPage(page - 1)} className={btn}>{arrow("M12 5l-5 5 5 5")}</button>
      <span className="min-w-12 text-center text-[12px] leading-9 font-black tabular-nums text-[#aebcdb]">{page + 1} / {pages}</span>
      <button type="button" aria-label="다음 쪽" disabled={page >= pages - 1} onClick={() => onPage(page + 1)} className={btn}>{arrow("M8 5l5 5-5 5")}</button>
    </div>
  );
};

// 배지 칸 셋은 InventoryWindow 의 BadgeSlots(2026-12-27 배지 창을 없앰 — 꾸미기 카드 아래 줄에서 바로). 저장 규칙은 아래 putBadges
// 겹쳐 뜨는 창(아이콘 설정)에서 새로 든 그림이 톡(ux-pop)
const BadgeIn = ({ anim, children }) => {
  const a = useBornAnim(anim);
  return <span aria-hidden className={`pointer-events-none flex items-center justify-center${a ? " ux-pop" : ""}`}>{children}</span>;
};
const WIN_PER = 12; // 아이콘 설정 창 한 쪽 칸 수(4 × 3)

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
        style={{ background: "#0d1526" }}
      >

        <div aria-hidden className="sm:hidden relative z-10 flex justify-center pt-2.5"><span className="w-10 h-1 rounded-full bg-[#34486c]"></span></div>

        <div className="relative z-10 shrink-0 px-5 sm:px-7 pt-4 sm:pt-6 flex items-center justify-between gap-4">
          <div className="min-w-0 flex items-center gap-3">
            <LineIcon kind="bag" px={22} className="text-[#9fb0d0]" />
            <h3 className="text-xl sm:text-2xl font-black text-[#fff4dc] tracking-tight leading-none">아이콘</h3>
            <span className="shrink-0 text-sm font-black text-[#9fb0d0] tabular-nums">{setN}/{ICON_KINDS_ON.length}</span>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="shrink-0 w-9 h-9 rounded-lg text-[#fff4dc] hover:bg-[rgba(255,244,220,0.1)] transition-colors flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-white/60"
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
                  <span className="relative w-[72px] h-[72px] sm:w-[84px] sm:h-[84px] rounded-[11px] flex items-center justify-center transition-[box-shadow] duration-150" style={{ background: SLOT_BG, boxShadow: slotShadow(on) }}>
                    {p && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[11px] rounded-b-[11px] [clip-path:inset(8px_0_0_0)] pointer-events-none" style={{ background: packOf(p)?.accent || "#d4d4d4" }}></span>}
                    {p ? <BadgeIn key={p} anim={ready.current}><PixIcon pack={p} kind={k.v} px={48} /></BadgeIn> : <LineIcon kind={k.v} px={30} className="text-white/30" />}
                  </span>
                  <span className={`mt-2 text-[11px] font-black leading-none whitespace-nowrap ${on ? "text-[#fff4dc]" : "text-[#9fb0d0]"}`}>{k.l}</span>
                </button>
              );
            })}
          </div>

          {/* 고를 그림 — 「기본」 + 이 단추 그림을 가진 팩. 지금 쓰는 칸은 흐리게 + 흰 체크(배지 창의 단 배지 표식과 같은 자리) */}
          <div className="mt-6">
            <div className="grid grid-cols-4 gap-2">
              {Array.from({ length: cells }, (_, n) => {
                const r = part[n];
                if (!r) return <div key={`empty-${n}`} aria-hidden className="aspect-square rounded-[11px]" style={{ background: "#0a1120" }}></div>;
                const using = (icons?.[kind] || "") === r.pack;
                return (
                  <button
                    key={r.pack || "default"}
                    type="button"
                    aria-pressed={using}
                    aria-label={r.name}
                    onClick={() => tapPack(r.pack)}
                    className={`relative aspect-square min-w-0 rounded-[11px] overflow-hidden flex flex-col items-center justify-center px-1 transition-[filter] hover:brightness-125 ${SLOT_FOCUS}`}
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
                      <span aria-hidden className="absolute top-1 right-1 w-[18px] h-[18px] rounded-full bg-[#fff4dc] text-[#0e1630] flex items-center justify-center pointer-events-none">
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
const MYTH_BARS = { ecGold: EcGoldBar, ecAurora: EcAuroraBar, ecIce: EcIceBar, ecCrimson: EcCrimsonBar }; // 신화의 새해(2026-12-25)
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
      const lead = st === "ghostTrail" ? 18 : 0; // 유령 꼬리 랜턴은 막대 왼쪽 18px 바깥
      const k = size >= (24 + lead) * 2 && !ec ? 2 : 1; // 2배는 가장 짧은 막대(24)째 칸 안에 들어갈 때만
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
        <span className="absolute inset-0 rounded-full bg-white/10" />
        <AvatarFrame frame={frame} px={px} />
      </span>
    );
  }
  return <EvenIcon it={it} size={Math.round(size * 0.4)} />;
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

export const BagOverlay = ({ cardInfo = null, nav = null, open, onClose, groups: groupsIn, tab, onTab, synced, onTone, loading = false, error = "", cardSkin = "", onSkinChange, cardScene = "", onSceneChange, cardBar = "", cardBarPick = "", onBarChange, badges, onBadgesChange, avatarFrame = "", onFrameChange, relic = null, onRelicChange, relicSaved = null, relicCloset = null, pet = "", onPetChange, cardIcons = null, onIconChange, gear = null, onGearChange, onRoleChange, balance = null, onBalance, onEnhanceItem }) => {
  const { data: trialSession } = useSession();
  const { admin } = useAdminView();
  const trialOn = isTestHost() && admin;
  // 📌 2026-11-14 닫힘 움직임 — 닫혀도 0.22s(PopShell 과 같은 값) 그대로 그려 두고, 그동안 고른 칸 · 즐겨찾기 거르기 같은 상태도 지우지 않는다(다 닫힌 뒤 비운다)
  const { shown: bagShown } = usePresence(open, 220, !!nav?.swap);
  // 📌 2026-12-27 장착 창(app/components/GearWindow) — gear: 서버가 준 { on, slots, free, nextCost }(시즌 3 전 · 관리자 조회는 null). 방금 저장한 값(gearNow)이 부모 값보다 먼저
  const [gearNow, setGearNow] = useState(null);
  const gearSig = JSON.stringify(gear || null);
  const [gearBase, setGearBase] = useState(gearSig);
  if (gearBase !== gearSig) { setGearBase(gearSig); setGearNow(null); }
  const curGear = gear ? gearNow || gear : null;
  const [gearWin, setGearWin] = useState(false);
  const [gearBusy, setGearBusy] = useState(false);
  const [roleBusy, setRoleBusy] = useState(false); // 역할 착용 저장 중(2026-12-28)
  const fitW = useInvFit(!curGear ? 0 : gearWin ? 2 : 1, !!nav); // 창 크기 · 배율(PC 판 · 폰 판)
  const gearFull = !!curGear && gearWin && !fitW.pc; // 폰 · 폴드 — 창 전체가 장비 화면
  if (gearFull && !bagShown) setGearWin(false); // 닫았다 다시 열면 인벤토리부터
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
  const [jump, setJump] = useState(""); // 이 칸이 든 쪽으로 넘길 uid
  const [skinNow, setSkinNow] = useState(null); // 방금 저장한 값(서버 값이 오기 전까지)
  const [skinBusy, setSkinBusy] = useState(false);
  const [sceneNow, setSceneNow] = useState(null); // 방금 저장한 카드 배경(서버 값이 오기 전까지)
  const [sceneBusy, setSceneBusy] = useState(false);
  const [badgeBusy, setBadgeBusy] = useState(false);
  const [badgeAt, setBadgeAt] = useState(null); // 배지 줄에서 누른 칸(0 · 1 · 2) — 고른 배지가 들어갈 자리. null 이면 첫 빈 칸
  const [badgePend, setBadgePend] = useState(null); // 저장하는 동안 보일 배지 칸
  const [badgeGone, setBadgeGone] = useState(""); // 방금 뗀 배지 — 고른 채라도 칸에 미리 보이지 않게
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
      say(kind === "take" ? "배지를 해제했습니다" : kind === "swap" ? "자리를 바꿨습니다" : "배지를 착용했습니다", "ok");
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
    say(on ? "즐겨찾기에 추가했습니다" : "즐겨찾기를 해제했습니다", "ok");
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
    () => (active?.id === "cosmetic" || active?.id === "trial" ? COSMETIC_KINDS.filter((k) => active.items.some((it) => cosmeticKindsOf(it).includes(k.id)) || (k.id === "badge" && active.id === "cosmetic" && badgeItems.length > 0)) : []),
    [active, badgeItems]
  );
  const subOn = subKinds.length > 1 && subKinds.some((k) => k.id === sub) ? sub : "all";
  // 장착 판의 고른 칸(흰 테) — 목록 거르기(subOn)와 따로. 종류가 하나뿐이어도(칩 없음) 누른 칸이 보이고 다시 누르면 풀린다
  const slotOn = subKinds.some((k) => k.id === sub) ? sub : "all";
  // 📌 「즐겨찾기」 칩이 있는 탭 — 관리자 체험(넣을 수 없음) · 로그인 안 함은 칩도 거르기도 없다
  const favChipOk = signedIn && !!active && active.id !== "trial";
  // 폰 꾸미기 · 펫 탭에는 거르기 단추가 없다 — 보이지 않는 거르기가 걸리지 않게
  const lookTab = !gearFull && (active?.id === "cosmetic" || active?.id === "trial");
  const favOnlyOn = !gearFull && favOnly && favChipOk && active?.id !== "pet" && !(lookTab && !fitW.pc);
  const everyItem = groups[0]?.items;
  const rows = useMemo(() => {
    if (gearFull) return sortInvRows((everyItem || []).filter((it) => it.gear), "default"); // 장비 화면 — 장착할 수 있는 것만
    let list = active?.items || [];
    if (subOn !== "all") list = list.filter((it) => cosmeticKindsOf(it).includes(subOn));
    // 배지 목록에는 다른 탭의 배지(SERVER BOOSTER+ 처럼 배지를 겸하는 것)도 — 배지 창이 하던 몫
    if (subOn === "badge" && active?.id === "cosmetic") list = [...list, ...badgeItems.filter((b) => !list.some((x) => x.badgeId === b.badgeId))];
    if (favOnlyOn) list = list.filter((it) => favs.has(favKeyOf(it)) || favKeep.has(favKeyOf(it)));
    const sorted = sortInvRows(list, sort);
    return sort === "default" && (active?.id === "cosmetic" || active?.id === "trial") ? sortCosmeticByKind(sorted) : sorted;
  }, [active, badgeItems, sort, subOn, favOnlyOn, favs, favKeep, gearFull, everyItem]);
  // 「펫」 탭은 착용 중인 펫부터
  const firstRow = (active?.id === "pet" && rows.find((r) => r.petKey === curPet)) || rows[0];
  // 📌 고른 칸이 목록에서 빠지면(꾸미기 칩으로 거름 · 폴링으로 사라짐) 그리는 자리에서 바로 첫 칸으로 — 상세 · 번짐이 빈 채로 남지 않게.
  //    첫 칸이 그대로면 아래 효과가 다시 돌지 않아 빈 상세가 남았다. 일부러 비운 것(고른 칸을 다시 누름 · null)은 그대로
  if (open && sel != null && !rows.some((r) => r.uid === sel)) setSel(firstRow?.uid ?? null);
  if (open && sel == null && firstRow) setSel(firstRow.uid); // 비어 있으면 첫 칸 — 그리는 자리에서(상세가 한 번 비었다 차지 않게)
  // 열 때 · 탭을 바꿀 때 첫 아이템을 골라 둔다 — 왼쪽 칸이 비지 않게
  //    📌 닫는 동안(닫힘 움직임)은 고른 칸을 그대로 두고, 다 닫힌 뒤 비운다 — 상세 · 번짐이 닫히다 말고 빈 판으로 바뀌지 않게
  useEffect(() => {
    if (!open) { if (!bagShown) setSel(null); return; }
    setSel((cur) => (cur && rows.some((r) => r.uid === cur) ? cur : firstRow?.uid ?? null));
  }, [open, bagShown, tab, firstRow?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const allItems = groups[0]?.items;
  // 📌 2026-12-21 목록은 한 쪽씩 옆으로 넘긴다(창 안 스크롤 금지 · 폰은 밀기). 한 쪽 칸 수는 판 크기로 정해진다(invGridOf).
  //    탭 · 종류 · 즐겨찾기 · 정렬을 바꾸면 첫 쪽, 꾸미기에서 보기 · 장착 칸 누름은 그 칸이 든 쪽(setJump)
  const gridKind = gearFull ? "all" : active?.id === "pet" ? "pet" : lookTab ? "look" : "all";
  // 좁은 화면은 장착 창과 「꾸미기 · 펫」 큰 판이 같이 못 선다 — 그 탭으로 가면 접는다
  if (gearWin && fitW.tight && gridKind !== "all") setGearWin(false);
  const grid = invGridOf(fitW, gearFull ? "gear" : gridKind);
  const [gridPage, setGridPage] = useState(0);
  const pageSig = `${open}|${gearFull ? "gear" : active?.id}|${subOn}|${favOnlyOn}|${sort}`;
  const [pageBase, setPageBase] = useState(pageSig);
  if (pageBase !== pageSig) { setPageBase(pageSig); setGridPage(0); }
  if (jump) {
    const at = rows.findIndex((r) => r.uid === jump);
    setJump("");
    if (at >= 0) setGridPage(Math.floor(at / (grid.cols * grid.rows)));
  }

  // 📌 겹쳐 뜨는 창(유물 꾸미기 · 배지)도 닫힐 때 0.22s 그려 둔다(가방과 같은 닫힘)
  const relicP = usePresence(relicOpen, 220);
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
    if (!key) return { kind, empty: true, name: "", tone: null, art: () => null };
    const accent = item ? invAccentOf(item) : "#d4d4d4";
    // 📌 이름은 가방의 그 아이템 이름이 먼저(관리 화면에서 바꾼 이름 — 아래 목록 칸과 같은 글자, 2026-10-26 「신비로운 깃털 궤도」가 칸에선 옛 이름).
    //    키 여럿을 가진 아이템(등급 전체 · 테두리 전체)에서 고른 키는 그 키 이름(더 좁은 말)
    const single = !!item && (item.sceneKey === key || item.skinKey === key || item.barKey === key || item.frameKey === key);
    return {
      kind, empty: false, name: single ? invShortName(item) : label || (item ? invShortName(item) : key), tone: toneOf(item, accent),
      art: (size) => {
        const look = kind === "카드 배경" ? { sceneKey: key } : kind === "카드 테두리" ? { skinKey: key } : kind === "레벨바" ? { barKey: key } : kind === "프로필 테두리" ? { frameKey: key } : null;
        if (look) return <LookArt it={look} size={Math.round(size * 0.8)} image={trialSession?.user?.image || ""} name={nickOf(trialSession?.user)} />;
        return item ? <InvIcon it={item} size={size} color={accent} /> : <ItemIcon icon={`art:${artKey}`} type="cosmetic" size={size} color={accent} />;
      },
    };
  };
  const equipSlots = {
    scene: keySlot("카드 배경", curScene, wornScene, SCENE_OF[curScene]?.l, artOfScene(curScene)),
    skin: keySlot("카드 테두리", curSkin, wornSkin, SKIN_OF[curSkin]?.l, artOfSkin(curSkin)),
    bar: keySlot("레벨바", curBar, wornBar, BAR_OF[curBar]?.l, artOfBar(curBar)),
    frame: keySlot("프로필 테두리", curFrame, wornFrame, FRAME_OF[curFrame]?.l, artOfFrame(curFrame)),
    badge: wornBadges.length
      ? {
          kind: `배지 ${wornBadges.length}/${MAX_BADGES}`, empty: false, tone: toneOf(wornBadgeItem || wornBadges[0], invAccentOf(wornBadges[0])), list: wornBadges,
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
                    style={{ left: step * i, width: c, height: c, zIndex: n - i, background: "#24345a", boxShadow: "2px 0 0 #0d1526" }}>
                    <ItemIcon icon={b.icon} imageUrl={b.imageUrl} type={b.type} size={Math.round(c * 0.76)} color={invAccentOf(b)} />
                  </span>
                ))}
              </span>
            );
          },
        }
      : { kind: `배지 0/${MAX_BADGES}`, empty: true, name: "", tone: null, art: () => null, list: [] },
    // 📌 아이콘(2026-11-13 운영자 "아이콘 꾸미기도 나올 예정이니 추가") — 카드 단추 아이콘. 지금은 유물만 채운다(아래) · 비어 있으면 기본 선 아이콘
    icon: { kind: "아이콘", empty: true, name: "", tone: null, art: () => null },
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
      tone: toneOf(item0, item0 ? invAccentOf(item0) : "#d4d4d4"),
      art: (size) => <IconQuad icons={curIcons} px={Math.max(14, Math.round(size * 0.3))} />,
    };
  }
  // 📌 유물을 입으면 카드 꾸미기 칸 넷이 모두 유물(이름 = 유물 이름 · 그림 = 입은 모습 작은 카드)
  if (curRelic) {
    const rs = (kind) => ({ kind, empty: false, name: RELIC_NAME, flat: true, tone: toneOf({ rarity: "relic" }, RELIC_COLOR), art: (size) => <RelicThumb pick={curRelic} w={Math.round(size * 0.5)} /> });
    Object.assign(equipSlots, { scene: rs("카드 배경"), skin: rs("카드 테두리"), bar: rs("레벨바"), frame: rs("프로필 테두리") });
    equipSlots.icon = { ...rs("아이콘"), art: (size) => <span className="relative block" style={{ transform: `scale(${(size / 52).toFixed(2)})` }}><RelicIcon kind="bag" style={relicIconOf(curRelic, "bag") || 1} core={curRelic.core} /></span> };
  }
  const wornItemOf = {
    scene: wornScene, skin: wornSkin, bar: wornBar, frame: wornFrame, badge: wornBadgeItem,
    icon: wornIconPacks.length ? (active?.items || []).find((x) => x.iconPack && wornIconPacks.includes(x.iconPack)) || null : null,
  };
  // 칸을 누르면 아래 목록이 그 종류로(같은 칸을 다시 누르면 전체로) — 낀 것이 있으면 그 아이템을 골라 상세(해제 단추)를 보인다
  const tapEquip = (id) => {
    if (id === "badge") { tapBadge(0); return; }
    onTone();
    if (slotOn === id) { setSub("all"); return; }
    // 가진 것이 없는 칸 — 아무 일도 없으면 고장 같으니 한 줄로 알린다. 폰의 「아이콘」은 바로 아이콘 설정 창으로(단추마다 고르는 칸이라)
    if (!(active?.items || []).some((x) => cosmeticKindsOf(x).includes(id))) { say(`가진 ${COSMETIC_KINDS.find((k) => k.id === id)?.label || "아이템"}${id === "badge" ? "가" : id === "skin" || id === "frame" ? "가" : id === "bar" ? "가" : "이"} 없습니다`, "err"); return; }
    if (id === "icon" && !fitW.pc) { openIcons(null); return; }
    if (subKinds.some((k) => k.id === id)) setSub(id);
    // 낀 것이 이 탭 목록에 있을 때만 고른다(다른 유형으로 등록된 배지 등 — 없는 uid 를 고르면 첫 칸 상세로 바뀌었다)
    const worn = wornItemOf[id];
    if (worn?.uid && cosmeticKindsOf(worn).includes(id) && active?.items.some((x) => x.uid === worn.uid) && (!favOnlyOn || favs.has(favKeyOf(worn)) || favKeep.has(favKeyOf(worn)))) { setSel(worn.uid); setJump(worn.uid); }
  };
  const anyWorn = !!(curRelic || curScene || (curBarPick && curBarPick !== SKIN_NONE) || curSkin || curFrame || wornIds.length || Object.keys(curIcons).length);

  // uid 로 되짚는다 — 30초 폴링이 배열을 갈아끼워도 엉뚱한 것을 가리키지 않는다
  const selItem = sel ? rows.find((r) => r.uid === sel) || null : null;
  // ── 꾸미기 A(「꾸미기」 · 관리자 「체험」 탭) — 왼쪽 무대 + 상세, 오른쪽 칩 + 실제 모습 칸 ──
  // 유물을 입으면 카드 꾸미기 넷은 가려져 「착용」이 아니다(배지는 따로)
  // 아이콘 팩 — 가진 단추가 다 그 팩일 때 착용(유물을 입으면 가려져 착용 아님). 배지 — 배지 목록에서 본 유물(배지 겸함)도 배지로(badgeMode)
  const iconKindsOf = (it) => (it.iconKinds || []).filter((k) => ICON_KIND_SET.has(k));
  const iconWornOf = (it) => !curRelic && iconKindsOf(it).length > 0 && iconKindsOf(it).every((k) => curIcons[k] === it.iconPack);
  const badgeMode = (it) => !!it?.badgeId && (!it.relicKey || subOn === "badge");
  const wornOf = (it) => (badgeMode(it) ? wornIds.includes(it.badgeId) : it.iconKey ? iconWornOf(it) : it.relicKey ? !!curRelic : (!curRelic && ((!!it.sceneKey && it.sceneKey === curScene) || (!!it.barKey && !it.sceneKey && it.barKey === curBar) || (!!it.skinKey && it.skinKey === curSkin) || (!!it.skinKeys && it.skinKeys.includes(curSkin)) || (!!it.frameKey && it.frameKey === curFrame) || (!!it.frameKeys && it.frameKeys.includes(curFrame)))) || (!!it.badgeId && wornIds.includes(it.badgeId)));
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
  // 📌 꾸미기에서 보기(2026-10-18 운영자 "전체에서 꾸미기 아이템 클릭하면 꾸미기 탭으로 가기") — 꾸미기 탭 밖에서 고른 꾸미기만.
  //    꾸미기 탭으로 넘어가 그 칸을 고른다(무대 카드에 입혀 보임 · 종류 칩은 전체로 — 그 칸이 걸러지지 않게). 「즐겨찾기」 거르기는 켠 그대로(그 칸은 이미 목록에 있다)
  const lookTabOn = groups.some((g) => g.id === "cosmetic") && active?.id !== "cosmetic" && active?.id !== "trial";
  const goLook = (it) => {
    setJump(it.uid);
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
  // 📌 배지(2026-12-27 — 창 없이 여기서). 칸 셋은 늘 앞에서부터 찬다(칸 번호 = 이름 옆 순서). 고른 배지는 들어갈 칸에 미리 보이고 「착용」으로 단다
  //    들어갈 칸: 누른 칸 > 첫 빈 칸 > (다 찼으면) 마지막 칸 — 찬 칸이면 그 자리에 있던 배지와 바뀐다
  const bSlots = badgePend ?? badgeSlotsOf(wornIds);
  const bSel = lookTab && selItem && badgeMode(selItem) ? selItem : null;
  const bSelAt = bSel ? bSlots.indexOf(bSel.badgeId) : -1;
  const bAim = badgeAt != null && slotOn === "badge" ? pickSlot(bSlots, badgeAt) : bSlots.includes(null) ? firstEmptySlot(bSlots) : MAX_BADGES - 1;
  const bTry = bSel && bSelAt < 0 && badgeGone !== bSel.badgeId ? bSel : null;
  const bOn = bSelAt >= 0 ? bSelAt : bTry || slotOn === "badge" ? bAim : -1;
  const bInfo = new Map([...wornBadges.map((b) => [b.itemId, b]), ...badgeItems.map((it) => [it.badgeId, it])]);
  const bCells = bSlots.map((id, i) => {
    const b = bTry && i === bAim ? bTry : id ? bInfo.get(id) : null;
    if (!b) return null;
    const c = invAccentOf(b);
    return { key: b.badgeId || b.itemId, name: invShortName(b), tone: toneOf(b, c), worn: b !== bTry, art: (size) => <ItemIcon icon={b.icon} imageUrl={b.imageUrl} type={b.type} size={size} color={c} /> };
  });
  const putBadges = async (next, kind) => {
    setBadgePend(next);
    const ok = await saveBadgeOrder(badgeOrderOf(next), kind, badgeOrderOf(badgeSlotsOf(wornIds)));
    setBadgePend(null);
    if (ok) setBadgeAt(null);
    return ok;
  };
  const wearBadge = async (it) => {
    if (badgeBusy || clearBusy) return;
    const slots = badgeSlotsOf(wornIds), at = slots.indexOf(it.badgeId);
    if (at >= 0) { setBadgeGone(it.badgeId); await putBadges(takeBadgeAt(slots, at), "take"); return; }
    // 꾸미기 탭 밖에서는 칸이 안 보인다 — 다 찼으면 꾸미기로 가서 바꿀 칸을 고르게
    if (!lookTab && !slots.includes(null)) { say("배지 칸이 다 찼습니다", "err"); goLook(it); setSub("badge"); setBadgeAt(MAX_BADGES - 1); return; }
    setBadgeGone("");
    await putBadges(putBadgeAt(slots, lookTab ? bAim : firstEmptySlot(slots), it.badgeId).slots, "put");
  };
  const moveBadge = (from, to) => {
    const slots = badgeSlotsOf(wornIds), next = putBadgeAt(slots, to, slots[from]).slots;
    if (!slots[from] || badgeOrderOf(next).join() === badgeOrderOf(slots).join()) return;
    putBadges(next, "swap");
  };
  // 칸 누름 — 목록이 배지만으로. 찬 칸이면 그 배지(착용 해제), 빈 칸이면 아직 안 단 첫 배지를 고른다. PC 에서 같은 칸을 또 누르면 전체로
  const tapBadge = (i) => {
    onTone();
    const at = pickSlot(bSlots, i), id = bSlots[at];
    if (pc && slotOn === "badge" && at === bOn) { setSub("all"); return; }
    const it = id ? badgeItems.find((x) => x.badgeId === id) : badgeItems.find((x) => !wornIds.includes(x.badgeId));
    if (!badgeItems.length) { say("가진 배지가 없습니다", "err"); return; }
    setSub("badge");
    setBadgeAt(at);
    setBadgeGone("");
    if (it) { setSel(it.uid); setJump(it.uid); }
  };
  // 상세 줄 테 단추 — 따로 여는 창이 있는 것만(커스텀 · 아이콘 설정). 자리는 늘 착용 단추 바로 왼쪽
  const setBtnOf = (it) => (!it ? null : badgeMode(it) ? null : it.relicKey ? { label: "커스텀", onClick: openRelic } : it.iconKey ? { label: "아이콘 설정", onClick: () => openIcons(it) } : null);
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

  // ══ 2026-12-21 새 창(운영자 시안 9 + 11 「왼쪽」 → 13) — 틀 · 칸 · 단추 모양은 InventoryWindow, 여기는 무엇을 어디에 놓는지 ══
  const { pc, W, H } = fitW;
  const petTab = gridKind === "pet";
  const wearBusy = sceneBusy || barBusy || skinBusy || frameBusy || iconBusy || badgeBusy || relicBusy || clearBusy;
  const isWorn = (it) => (it.petKey ? it.petKey === curPet : wornOf(it));
  const flipFav = (it) => toggleFav(it);
  const tone = selItem ? toneOf(selItem, invAccentOf(selItem)) : null;

  // ── 장착 ── 장착한 아이템(장착 차례) · 장착 · 해제 · 칸 열기 · 옆 창에서 고르기
  const gearItemOf = (id) => bagAll.find((x) => x.gear?.id === id) || null;
  const gearItems = curGear ? curGear.on.map(gearItemOf).filter(Boolean) : [];
  const gearOnOf = (it) => !!it?.gear && !!curGear && curGear.on.includes(it.gear.id);
  const sendGear = async (body, soft) => {
    if (gearBusy) return null;
    setGearBusy(true);
    if (soft) setGearNow(soft); // 바로 보이고, 안 되면 되돌린다
    try {
      const res = await postJson("/api/xp/gear", body);
      if (res?.gear) { setGearNow(res.gear); onGearChange?.(res.gear); } else if (soft) setGearNow(curGear);
      if (!res?.success) { failSay(res?.error); return null; }
      return res;
    } finally {
      setGearBusy(false);
    }
  };
  const putGear = async (it) => {
    if (!it?.gear || !curGear || gearBusy) return;
    const id = it.gear.id, off = gearOnOf(it), name = invShortName(it);
    if (!off && curGear.on.length >= curGear.slots) { failSay("장비 칸이 다 찼습니다"); return; }
    playTone(off ? 523 : 784, 0.07, "sine", 0.03);
    const res = await sendGear({ op: off ? "off" : "on", id }, { ...curGear, on: off ? curGear.on.filter((x) => x !== id) : [...curGear.on, id] });
    if (res) say(`${name} ${off ? "장착을 해제했습니다" : "장착했습니다"}`, "ok");
  };
  // 📌 역할 착용 · 해제(2026-12-28) — 디스코드 역할이 실제로 붙고 빠진다. 한 번에 하나라 다른 것을 착용하면 앞의 것은 빠진다(규칙 lib/roleWear.js)
  const putRole = async (it) => {
    if (!it?.roleWear || roleBusy) return;
    const on = !it.roleWear.on, name = invShortName(it);
    setRoleBusy(true);
    try {
      const res = await postJson("/api/xp/role-wear", { roleId: it.roleWear.id, on });
      if (Array.isArray(res?.worn)) onRoleChange?.(res.worn);
      if (!res?.success) { failSay(res?.error); return; }
      playTone(on ? 784 : 523, 0.07, "sine", 0.03);
      say(`${name} ${on ? "착용했습니다" : "착용을 해제했습니다"}`, "ok");
    } finally {
      setRoleBusy(false);
    }
  };
  const buySlot = async (cost, payMethod) => {
    const res = await sendGear({ op: "slot", expectedCost: cost, payMethod });
    if (!res) return;
    [523, 659, 784].forEach((f, i) => setTimeout(() => playTone(f, 0.09, "sine", 0.03), i * 90));
    say(res.message, "ok");
    onBalance?.();
  };
  const pickGear = (it) => {
    if (!it) return;
    if (!rows.some((r) => r.uid === it.uid)) { if (favOnly) setFavOnly(false); setSub("all"); if (active?.id !== groups[0]?.id) onTab(groups[0].id); }
    setJump(it.uid);
    setSel(it.uid);
    onTone();
  };
  const pickEmpty = () => {
    const next = bagAll.find((x) => x.gear && !gearOnOf(x));
    if (next) pickGear(next); else say("장착할 아이템이 없습니다", "err");
  };
  const openGear = () => {
    // 좁은 화면에서는 「전체」 탭으로 옮겨서 연다(위 tight)
    if (gridKind !== "all" && fitW.pc && typeof window !== "undefined" && (fitW.full || isTightW(window.innerWidth))) { onTab(groups[0].id); setSub("all"); }
    setGearWin(true);
    playTone(660, 0.06, "sine", 0.03);
  };
  const closeGear = () => { setGearWin(false); if (gearFull && sel) setJump(sel); playTone(523, 0.06, "sine", 0.025); };
  const gearArt = (it, size) => <EvenIcon it={it} size={size} />;
  const gearTone = (it) => toneOf(it, invAccentOf(it));

  // ── 목록 칸 ──
  const cellW = (grid.box.width - 2 * grid.padX - (grid.cols - 1) * grid.gap) / grid.cols;
  const bare = gridKind !== "all" && !pc; // 폰 꾸미기 · 펫 — 그림만
  // 장착 창을 연 동안 칸에 못 넣는 아이템은 어둡게(넣을 것이 하나도 없는 탭은 그대로)
  const dimRest = gearWin && !!curGear && gridKind === "all" && rows.some((x) => x.gear);
  const cell = (it) => (
    <Tile key={it.uid} uid={it.uid} title={it.name} name={invShortName(it)} tone={toneOf(it, invAccentOf(it))} on={sel === it.uid} worn={it.roleWear ? it.roleWear.on : isWorn(it) || gearOnOf(it)} off={dimRest && !it.gear}
      fav={!bare && favs.has(favKeyOf(it))} dead={it.status === "pending" || it.status === "missing"} sub={bare ? [] : tileSubOf(it)} plate={grid.plate} bare={bare}
      art={gridKind === "look"
        ? <LookArt it={it} size={lookSizeOf(it, cellW, grid.h - grid.plate - 3)} image={meImgA} name={meNameA} />
        : <EvenIcon it={it} size={petTab ? Math.round(Math.min(cellW, grid.h - grid.plate) * 0.8) : Math.min(pc ? 48 : 40, grid.h - grid.plate - 14)} />}
      onPick={() => { setSel(it.uid); setBadgeGone(""); if (it.badgeId && wornIds.includes(it.badgeId)) setBadgeAt(null); onTone(); }}
      // 두 번 누르면 바로 착용 · 해제(꾸미기 · 펫)
      onWear={gridKind === "all" ? (it.gear && curGear ? () => { setSel(it.uid); putGear(it); } : undefined) : () => (petTab ? (setSel(it.uid), savePet(it.petKey === curPet ? PET_NONE : it.petKey)) : wearNow(it))} />
  );
  const pages = (
    <TilePages key={`${pageSig}|${pc}`} pc={pc} {...grid} list={rows} page={gridPage} cell={cell}
      onPage={(n) => { setGridPage(n); onTone(); }}
      note={rows.length ? "" : loading ? "불러오는 중…" : favOnlyOn ? "즐겨찾기한 아이템이 없습니다" : error || (gearFull ? "장착할 수 있는 아이템이 없습니다" : "아직 보유한 아이템이 없습니다")} />
  );

  // ── 단추 — 마지막이 크림 단추 ──
  const wearBtn = (part, name = "") => {
    const on = isWorn(part);
    return { label: name ? `${name} ${on ? "해제" : "착용"}` : on ? "착용 해제" : "착용", main: !on, disabled: wearBusy, onClick: () => wearA(part) };
  };
  const actionsOf = (it) => {
    const out = [];
    if (it.expiresAt && it.renewId) out.push({ label: "기간 연장", href: `/arctic/item/${it.renewId}`, onClick: onClose });
    const toLook = lookTabOn && isLookRow(it);
    if (toLook) out.push({ label: "꾸미기에서 보기", onClick: () => goLook(it) });
    // 괴담회 추첨권 · 크리스마스 코인 — 「사용」은 그 이벤트 창으로
    if (it.eventLink === "goedam") out.push({ label: "사용", main: true, href: "/level?event=goedam", onClick: onClose });
    if (it.eventLink === "xmas") out.push({ label: "사용", main: true, href: "/level?event=xs", onClick: onClose });
    if (it.gear && curGear) {
      const on = gearOnOf(it);
      out.push({ label: on ? "장착 해제" : "장착", main: !on, disabled: gearBusy, onClick: () => putGear(it) });
      if (onEnhanceItem) out.push({ label: "강화", main: on, onClick: () => onEnhanceItem(it.gear.id) });
    }
    if (it.petKey) {
      const on = it.petKey === curPet;
      out.push({ label: on ? "착용 해제" : "착용", main: !on, disabled: petBusy || clearBusy, onClick: () => savePet(on ? PET_NONE : it.petKey) });
      return out;
    }
    if (it.relicKey) return [...out, ...(lookTab ? [setBtnOf(it)] : []), wearBtn(it)].filter(Boolean);
    // 한 아이템이 여러 종류면 종류마다 단추(배경 + 레벨바 한 아이템은 한 번에)
    const parts = [
      it.sceneKey && [it.barKey ? { sceneKey: it.sceneKey, barKey: it.barKey } : { sceneKey: it.sceneKey }, "카드 배경"],
      it.barKey && !it.sceneKey && [{ barKey: it.barKey }, "레벨바"],
      it.skinKey && [{ skinKey: it.skinKey }, "카드 테두리"],
      it.frameKey && [{ frameKey: it.frameKey }, "프로필 테두리"],
      it.iconKey && [it, "아이콘"],
    ].filter(Boolean);
    const many = parts.length + (it.badgeId ? 1 : 0) + (it.roleWear ? 1 : 0) > 1;
    if (it.roleWear) out.push({ label: it.roleWear.on ? "착용 해제" : "착용", main: !it.roleWear.on, disabled: roleBusy, onClick: () => putRole(it) });
    if (it.iconKey && lookTab) out.push(setBtnOf(it));
    if (it.badgeId) out.push(wearBtn(many ? { badgeId: it.badgeId } : it, many ? "배지" : ""));
    for (const [part, name] of parts) out.push(wearBtn(part, many ? name : ""));
    return out;
  };
  const acts = selItem ? actionsOf(selItem) : [];
  // 장착 · 강화 없이 가진 것만으로 적용되는 아이템 — 「상시 적용」: 능력이 있거나(SERVER BOOSTER+ 처럼 배지 단추가 있어도) 늘 붙어 있는 역할이면(서포터즈). 착용하는 역할(roleWear) · 꾸미기 탭 · 펫 · 이벤트 재화는 뺀다. 폰은 단추 줄이 한 줄이라 단추 둘까지만
  const noEnh = !!(curGear && onEnhanceItem && selItem && !selItem.gear && !selItem.roleWear && !lookTab && !selItem.petKey && !selItem.eventLink && selItem.status === "completed" && (invEffectLinesOf(selItem).length > 0 || (selItem.type || selItem.kind) === "role") && (pc || acts.length < 3));
  // 등급마다 고르는 묶음(카드 테두리 9종 · 프로필 테두리 9종) — 문장 단추. 다른 탭에선 「꾸미기에서 보기」로
  const gradeRow = (keys, cur, save, busy, table) => (keys?.length > 1 ? (
    <div className={`iv-grade${pc || !lookTab ? "" : phoneCardH(H) >= 280 ? " three" : " low"}`} style={pc || !lookTab ? { gridTemplateColumns: `repeat(${keys.length}, minmax(0, 1fr))`, gap: 4 } : undefined}>
      {keys.map((k) => {
        const on = k === cur, t = VOICE_TIERS.find((x) => x.key === k.replace(/^rank_/, "")), l = (table[k]?.l || k).replace(/ 등급$/, "");
        return <button key={k} type="button" disabled={busy || clearBusy} aria-pressed={on} aria-label={l} title={l} onClick={() => save(on ? SKIN_NONE : k)}>{t ? <TierEmblem tier={t} size={pc || phoneCardH(H) < 280 ? 20 : 24} /> : l}</button>;
      })}
    </div>
  ) : null);
  const grades = selItem && (lookTab || !isLookRow(selItem)) ? (
    <>
      {gradeRow(selItem.skinKeys, curSkin, saveSkin, skinBusy, SKIN_OF)}
      {gradeRow(selItem.frameKeys, curFrame, saveFrame, frameBusy, FRAME_OF)}
    </>
  ) : null;

  // ── 상세 글 ──
  const fav = selItem ? favOf(selItem) : null;
  const lines = selItem ? invEffectLinesOf(selItem) : [];
  const facts = selItem ? invFactRows(selItem) : [];
  const dep = selItem ? `${selItem.uid}|${selItem.name}|${selItem.description}|${lines.join("|")}|${facts.length}|${W}|${H}|${acts.length}` : "";
  const text = selItem && <DetailText it={selItem} tone={tone} name={invShortName(selItem)} desc={invDescOf(selItem)} />;
  const factsEl = <Facts rows={facts} lines={lines} />;
  const favBtn = { fav, onFav: () => flipFav(selItem) };
  const big = (size) => selItem && <Bob id={selItem.uid}><span className="iv-hop block"><BigArt it={selItem} size={size} /></span></Bob>;

  // ── 머리 오른쪽 도구 ──
  const canSort = (allItems?.length ?? 0) > 1;
  const favTool = favChipOk && <FavFilter on={favOnly} onClick={() => { setFavOnly((v) => !v); setFavKeep(new Set()); onTone(); }} />;
  const sortDrop = (right) => canSort && (
    <Drop name="정렬" label={INV_SORTS.find((o) => o.v === sort)?.l || "기본"} list={INV_SORTS} value={sort} right={right} open={sortOpen}
      onOpen={(v) => { setSortOpen(v); setKindOpen(false); if (v) onTone(); }} onPick={(v) => { pickSort(v); setSortOpen(false); }} />
  );
  const kindDrop = subKinds.length > 1 && (
    <Drop name="종류" label={subOn === "all" ? "종류" : subKinds.find((k) => k.id === subOn)?.label || "종류"} list={[{ v: "all", l: "전체" }, ...subKinds.map((k) => ({ v: k.id, l: k.label }))]} value={subOn} right open={kindOpen}
      onOpen={(v) => { setKindOpen(v); setSortOpen(false); if (v) onTone(); }} onPick={(v) => { setSub(v); setKindOpen(false); onTone(); }} />
  );
  const clearBtn = <ClearBtn off={!anyWorn || wearBusy} onClick={clearAll} />;

  // ── 폰 · 폴드 장비 화면 — 창 전체 ──
  const gearBoard = { gear: curGear, items: gearItems, sel: selItem?.gear?.id || "", nameOf: invShortName, art: gearArt, tone: gearTone, onPick: pickGear, onOff: putGear, onEmpty: pickEmpty, balance, onBuy: buySlot, busy: gearBusy, onTone };
  const bodyGear = () => {
    const g = gearLay(fitW), list = selItem ? actionsOf(selItem).filter((a) => /^(장착|장착 해제|강화)$/.test(a.label)) : [];
    return (
      <>
        <GearBoard named={fitW.wide && g.h >= 84} grid={g.grid} sum={g.sum} h={g.h} room={g.room} {...gearBoard} />
        {selItem && (
          <>
            <PictureHalf round tone={tone} b={80} top="#17223b" box={{ left: g.x, top: g.pick, width: 60, height: 60 }}>{big(44)}</PictureHalf>
            <div className="iv-col iv-mini" style={{ left: g.x + 74, right: 16, top: g.pick - 1, height: 62 }}>
              <FitText dep={`gear|${dep}`} min={0.6}>
                <p className="iv-nm">{invShortName(selItem)}<GearLv gear={selItem.gear} /></p>
                {factsEl}
              </FitText>
            </div>
            <div className="iv-ab" style={{ left: g.x, right: 16, top: g.pick + 72 }}><Actions list={list} /></div>
          </>
        )}
        {pages}
      </>
    );
  };

  // ── 전체 · 아이템 · 그 밖 ──
  const bodyAll = () => {
    if (pc) {
      const HO = clampN(H - 408, 312, 440);
      return (
        <>
          <PictureHalf tone={tone} box={{ left: 0, top: 108, width: 372, height: HO - 108 }}>{big(Math.min(176, HO - 168))}</PictureHalf>
          {fav != null && <FavBtn on={fav} onClick={favBtn.onFav} style={{ position: "absolute", zIndex: 5, left: 306, top: 126 }} />}
          {selItem && (
            <div className="iv-col" style={{ left: 36, width: 300, top: HO + 20, bottom: 28 }}>
              <FitText dep={dep}>
                {text}
                <div className="iv-more">{selItem.petInfo && <div className="mb-4"><PetGrowth info={selItem.petInfo} /></div>}{factsEl}</div>
              </FitText>
              {grades}
              <Actions list={acts} noEnh={noEnh} />
            </div>
          )}
          <div className="iv-panel" style={{ left: 372 }}></div>
          <div className="iv-tools">
            {canSort && <SortWords list={INV_SORTS} value={sort} onPick={pickSort} />}
            {canSort && favTool && <i aria-hidden className="iv-sp"></i>}
            {favTool}
          </div>
          {pages}
        </>
      );
    }
    // 📌 2027-01-01 펼친 폴드 — 왼쪽에 고른 아이템(그림 · 글 · 단추), 오른쪽에 목록
    if (fitW.wide) {
      const ph = clampN(H - 420, 96, 256), lw = WIDE_L - 32;
      return (
        <>
          <PictureHalf round tone={tone} b={80} top="#17223b" box={{ left: 16, top: 92, width: lw, height: ph }}>{big(Math.min(168, ph - 28))}</PictureHalf>
          {selItem && (
            <div className="iv-col" style={{ left: 18, width: lw - 4, top: 108 + ph, bottom: 20 }}>
              <FitText dep={dep}>
                {text}
                <div className="iv-more">{selItem.petInfo && <div className="mb-3"><PetGrowth info={selItem.petInfo} /></div>}{factsEl}</div>
              </FitText>
              {grades}
              <Actions list={acts} noEnh={noEnh} {...favBtn} />
            </div>
          )}
          <div className="iv-tools" style={{ left: WIDE_L + 16, top: 94 }}>{favTool}{sortDrop(false)}</div>
          {pages}
        </>
      );
    }
    const cut = phoneCut(H);
    return (
      <>
        <PictureHalf round tone={tone} b={80} top="#17223b" box={{ left: 16, top: 92, width: 148 - cut, height: 148 - cut }}>{big(112 - cut)}</PictureHalf>
        {selItem && (
          <>
            <div className="iv-col" style={{ left: 180 - cut, right: 16, top: 93, height: 150 - cut }}><FitText dep={dep}>{text}</FitText></div>
            <div className="iv-col" style={{ left: 16, right: 16, top: 250 - cut, height: 124 }}>
              <FitText dep={dep}>{selItem.petInfo && <PetGrowth info={selItem.petInfo} />}{factsEl}</FitText>
              {grades}
              <Actions list={acts} noEnh={noEnh} {...favBtn} />
            </div>
          </>
        )}
        <div className="iv-tools" style={{ top: 385 - cut }}>{favTool}{sortDrop(false)}</div>
        {pages}
      </>
    );
  };

  // ── 꾸미기 · 체험 — 내 카드(고른 것을 입혀 본 모습)와 둘레 칸 ──
  const LX = W - 384; // PC 왼쪽 판 폭
  const slot = (id, o) => <EquipSlot id={id} slot={equipSlots[id]} on={slotOn === id} onClick={() => tapEquip(id)} {...o} />;
  const stage = (w) => <Bob id="card"><StageCard w={w} card={cardA} press={pressN} image={meImgA} name={meNameA} info={cardInfo} icons /></Bob>;
  // PC 아래 두 칸 — 왼쪽 글, 오른쪽 사실 · 단추
  const under = (HO, side) => selItem && (
    <>
      <div className="iv-col" style={{ left: 36, width: LX - 386, top: HO + 88, bottom: 24 }}><FitText dep={dep}>{text}</FitText></div>
      <div className="iv-col iv-tight" style={{ left: LX - 312, width: 276, top: HO + 80, bottom: 32 }}>
        <FitText dep={dep}>{side}</FitText>
        {grades}
        <Actions list={acts} noEnh={noEnh} {...favBtn} />
      </div>
    </>
  );
  // 폰 — 앞 단추는 위로 한 줄씩, 마지막 단추 옆에 별
  const stacked = (
    <>
      {acts.length > 1 && <Actions list={acts.slice(0, -1)} stack />}
      <Actions list={acts.slice(-1)} {...favBtn} />
    </>
  );
  const pillBadges = bCells.some(Boolean) && <span className="bd">{bCells.filter(Boolean).map((c) => <Fragment key={c.key}>{c.art(18)}</Fragment>)}</span>;
  const bodyLook = () => {
    if (pc) {
      const HO = H - 264, ch = Math.min(384, HO - 152), cw = Math.round((ch * CARD_W) / CARD_H), cx = Math.round(LX / 2);
      const pitch = Math.min(135, (HO - 126) / 3), S = Math.round(clampN(pitch - 42, 52, 80));
      const spots = [["frame", -1, 0.52], ["icon", -1, 1.645], ["scene", 1, 0], ["skin", 1, 1], ["bar", 1, 2]].map(([id, side, k]) => ({ id, side, x: side < 0 ? cx - 198 - S : cx + 198, y: Math.round(126 + pitch * k) }));
      return (
        <>
          <PictureHalf tone={tone || toneOf({}, "#9fb0d0")} box={{ left: 0, top: 108, width: LX, height: HO - 108 }} k={1} a={22} b={52} />
          {spots.map((s) => {
            const x = s.side < 0 ? s.x + S + 8 : cx + cw / 2 + 8;
            return <i key={s.id} aria-hidden className="iv-wire" style={{ left: x, top: s.y + S / 2, width: (s.side < 0 ? cx - cw / 2 - 8 : s.x - 8) - x }}></i>;
          })}
          <div className="iv-ab" style={{ left: cx - Math.round(cw / 2), top: 130 }}>{stage(cw)}</div>
          {spots.map((s) => (
            <div key={s.id} className="iv-ab" style={{ left: s.x + S / 2 - 79, top: s.y }}>{slot(s.id, { size: S, width: 158, label: equipSlots[s.id].kind, showName: true, lines: s.side < 0 ? 2 : 1 })}</div>
          ))}
          <div className="iv-ab" style={{ left: 36, top: 126 }}>{clearBtn}</div>
          <div className="iv-badge" style={{ left: 36, top: HO + 18, width: LX - 72 }}>
            <BadgeSlots cells={bCells} on={bOn} z={fitW.z} busy={badgeBusy || clearBusy} onTap={tapBadge} onMove={moveBadge} />
            <p className="n">배지<b>{badgeOrderOf(bSlots).length}/{MAX_BADGES}</b></p>
            <i aria-hidden className="w"></i>
            <div className="iv-pill">
              {cardInfo?.rank ? <span className="s">{cardInfo.rank}</span> : null}
              {meImgA
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={meImgA} alt="" draggable={false} className="w-[26px] h-[26px] rounded-full object-cover" />
                : <span className="shrink-0 w-[26px] h-[26px] rounded-full bg-[#24345a] grid place-items-center text-[11px]">{(meNameA || "?").slice(0, 1)}</span>}
              <span className="u">{meNameA || "—"}</span>
              {pillBadges}
              {cardInfo?.level ? <span className="s ml-auto">LV {cardInfo.level}</span> : null}
            </div>
          </div>
          {under(HO, factsEl)}
          <div className="iv-panel" style={{ left: LX }}></div>
          <div className="iv-tools">{favTool}{kindDrop}{sortDrop(true)}</div>
          {pages}
        </>
      );
    }
    const ch = phoneCardH(H), cw = Math.round((ch * CARD_W) / CARD_H), S = 50, step = (W - 32 - S) / 5;
    return (
      <>
        <div className="iv-ab" style={{ right: curGear ? 146 : 52, top: 20 }}>{clearBtn}</div>
        <div className="iv-ab" style={{ left: 16, top: 94 }}>{stage(cw)}</div>
        {selItem && (
          <div className={`iv-col${acts.length > 2 || ch < 280 ? " slim" : ""}`} style={{ left: 34 + cw, right: 16, top: 98, height: ch - 4, gap: 8 }}>
            <FitText dep={dep}>{text}</FitText>
            {grades}
            {stacked}
          </div>
        )}
        {slotOn === "badge" ? (
          // 배지 칸을 누르면 여섯 칸 줄이 배지 칸 셋으로 — 「‹」로 돌아간다
          <div className="iv-bgm" style={{ left: 8, right: 16, top: ch + 118 }}>
            <button type="button" className="bk" aria-label="뒤로" onClick={() => { setSub("all"); onTone(); }}>{BADGE_BACK}</button>
            <BadgeSlots cells={bCells} on={bOn} z={fitW.z} busy={badgeBusy || clearBusy} onTap={tapBadge} onMove={moveBadge} />
            <div className="iv-pill"><span className="u">{meNameA || "—"}</span>{pillBadges}</div>
          </div>
        ) : ["scene", "skin", "bar", "frame", "icon", "badge"].map((id, i) => (
          <div key={id} className="iv-ab" style={{ left: Math.round(16 + i * step + S / 2 - 31), top: ch + 112 }}>{slot(id, { size: S, width: 62, label: id === "badge" ? "배지" : equipSlots[id].kind })}</div>
        ))}
        {pages}
      </>
    );
  };

  // ── 펫 — 장면 위에 선 펫 · 성장 · 착용 ──
  const bodyPet = () => {
    const growth = selItem?.petInfo && <PetGrowth info={selItem.petInfo} />;
    const w = pc ? LX : W - 32, top = pc ? 108 : 92, h = pc ? H - 302 : 204;
    const z = Math.max(1, w / (pc ? 770 : 480)); // 장면 그림보다 넓은 화면은 장면째 키운다
    const scene = <PetScene pc={pc} petKey={selItem?.petKey || ""} name={selItem ? invShortName(selItem) : ""} cur={curPet} style={{ left: (pc ? 0 : 16) / z, top: top / z, width: w / z, height: h / z, borderRadius: pc ? 0 : 11, zoom: z > 1 ? z : undefined }} />;
    if (pc) return <>{scene}{under(H - 264, <div className="pt-3">{growth}</div>)}<div className="iv-panel" style={{ left: LX }}></div>{pages}</>;
    const y = top + h + 10;
    return (
      <>
        {scene}
        {selItem && (
          <>
            <div className="iv-col" style={{ left: 16, width: Math.round(W / 2) - 28, top: y, height: grid.box.top - y - 64 }}><FitText dep={dep}>{text}</FitText></div>
            <div className="iv-ab" style={{ left: Math.round(W / 2) + 4, right: 16, top: y + 6 }}>{growth}</div>
            <div className="iv-ab" style={{ left: 16, right: 16, top: grid.box.top - 54 }}><Actions list={acts} noEnh={noEnh} {...favBtn} /></div>
          </>
        )}
        {pages}
      </>
    );
  };

  return (
    <>
    <InvShell
      open={open}
      onClose={onClose}
      nav={nav}
      fit={fitW}
      sideKey={curGear && pc && gearWin ? "on" : ""}
      side={curGear && pc && gearWin ? <GearPanel z={fitW.z} drop={fitW.tab} H={H} W={fitW.sideW} full={fitW.full} {...gearBoard} onClose={closeGear} /> : null}
      sub={gearFull ? { title: "장비", note: `${curGear.on.length} / ${curGear.slots}`, back: closeGear } : null}
      handle={curGear && pc && !gearWin && !fitW.full ? <GearHandle gear={curGear} z={fitW.z} drop={fitW.tab} onOpen={openGear} /> : null}
      headBtn={curGear && !gearWin && (!pc || fitW.full) ? <GearHandle gear={curGear} inHead onOpen={openGear} /> : null}
      count={allItems?.length ?? 0}
      // 역할 확인에 실패하면 구매 기록 기준 목록이다
      warn={synced === false ? "디스코드 역할 확인 실패" : ""}
      tabs={groups.length > 1 ? groups : []}
      tab={active?.id}
      avail={pc ? W - 430 : W - 28}
      // 지금 탭을 다시 누르면 종류 거르기만 「전체」로. 즐겨찾기 거르기는 탭을 바꿔도 그대로
      onTab={(id) => {
        if (active?.id !== id) {
          onTab(id);
          setSel(null);
          setFavKeep(new Set());
          if (id === "pet") setJump(groups.find((g) => g.id === id)?.items.find((r) => r.petKey === curPet)?.uid || "");
        }
        setSub("all");
        onTone();
      }}
    >
      {gearFull ? bodyGear() : petTab ? bodyPet() : lookTab ? bodyLook() : bodyAll()}
    </InvShell>
    {/* 유물 꾸미기 창 — 코어 색 · 조각 1 · 2 · 3 · 주사위 · 적용 */}
    {relicP.shown && (
      <RelicWindow leaving={relicP.leaving} cur={relicLook} closet={curCloset} onCloset={saveCloset} onSay={say} busy={relicBusy} onClose={closeRelic} onSave={(p) => saveRelic(p, `${RELIC_NAME} 꾸미기를 적용했습니다`)} image={trialSession?.user?.image || ""} name={nickOf(trialSession?.user)} />
    )}
    {iconP.shown && (
      <IconWindow leaving={iconP.leaving} onClose={closeIcons} packs={iconPackRows} icons={curIcons} busy={iconBusy || clearBusy} onSave={saveIcons} onTone={onTone} start={iconWin} />
    )}
    <style>{INV_CSS}</style>
    {curGear && <style dangerouslySetInnerHTML={{ __html: GEAR_CSS }} />}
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

// 📌 장착 · 아이템 강화도 같은 규칙(2026-12-27) — saved: { at: 저장 시각, v: 저장 결과 { on, slots, … }, lv: { 아이템 id: { lv, fails } } }
export function keepSavedGear(data, t0, saved) {
  return data && saved && t0 < saved.at ? patchGear(data, saved.v, saved.lv, saved.roles) : data;
}
// 보유 목록에 장착 상태(v) · 강화 단계(lv) · 착용 중인 역할(roles — id 목록)을 끼운다 — 효과 글은 다음 조회가 가져온다
export function patchGear(dataIn, v, lv, roles) {
  if (!dataIn) return dataIn;
  const data = roles && dataIn.items ? { ...dataIn, items: dataIn.items.map((it) => (it.roleWear ? { ...it, roleWear: { ...it.roleWear, on: roles.includes(it.roleWear.id) } } : it)) } : dataIn;
  const ids = lv && Object.keys(lv).length ? lv : null;
  return { ...data, ...(v && data.gear ? { gear: v } : {}), ...(ids && data.items ? { items: data.items.map((it) => (it.gear && ids[it.gear.id] ? { ...it, gear: { ...it.gear, ...ids[it.gear.id] } } : it)) } : {}) };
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
  const gearSaved = useRef({ at: 0, v: null }); // 마지막 장착 · 역할 착용 저장(keepSavedGear)
  const readRef = useRef(null); // 보유 목록 다시 읽기
  useEffect(() => {
    if (!open) return;
    playTone(392, 0.06, "sine", 0.03);
    const t = setTimeout(() => playTone(587, 0.08, "sine", 0.03), 90);
    let alive = true;
    readRef.current = () => {
    const t0 = Date.now();
    fetch("/api/shop/my-items", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        // 실패는 빈 가방과 구분한다 — 받아 둔 목록(과 지금 스킨 · 연동 여부)이 있으면 그대로 두고 문구만 바꾼다
        if (d?.success) setData((cur) => mergeMyItems(cur, keepSavedGear(keepSavedIcons(keepSavedBar(keepSavedScene(keepSavedFrame(keepSavedBadges(keepSavedSkin(d.data, t0, skinSaved.current), t0, badgeSaved.current), t0, frameSaved.current), t0, sceneSaved.current), t0, barSaved.current), t0, iconSaved.current), t0, gearSaved.current)));
        else setData((cur) => ({ ...(cur || {}), items: cur?.items || [], error: d?.error || "불러오지 못했습니다" }));
      })
      .catch(() => { if (alive) setData((cur) => ({ ...(cur || {}), items: cur?.items || [], error: "불러오지 못했습니다" })); });
    };
    readRef.current();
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
      gear={data?.gear || null}
      onGearChange={(v) => {
        gearSaved.current = { ...gearSaved.current, at: Date.now(), v };
        setData((cur) => patchGear(cur, v));
      }}
      onRoleChange={(roles) => {
        gearSaved.current = { ...gearSaved.current, at: Date.now(), roles };
        setData((cur) => patchGear(cur, null, null, roles));
        readRef.current?.();
      }}
      cardIcons={data?.cardIcons || null}
      onIconChange={(v) => {
        iconSaved.current = { at: Date.now(), v };
        setData((cur) => (cur ? { ...cur, cardIcons: v } : cur));
      }}
    />
  );
}
