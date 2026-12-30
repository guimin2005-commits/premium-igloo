/* 📌 봇 메시지 이미지 카드 — 레벨업 · 역할 지급 · /레벨 · /랭크 · /출석체크 · /퀘스트 · /인벤토리 · /시즌패스 · 시즌 RANKER 발표를 PNG 로 그려 메시지에 붙인다(attachment://card.png).
   ⚠️ 아래 "공용 블록" 은 사이트 lib/botCards.js 와 글자 하나까지 같아야 한다 (봇은 별도 배포라 import 불가).
   renderCard(kind, data) → PNG Buffer | null — satori(요소 → SVG) → @resvg/resvg-js(SVG → PNG). 3초 안에 못 끝내면 null(글만 보낸다).
   fetchAvatarDataUri(url) → 디스코드 아바타 png 256 data URI | null (2초).
   글꼴: bot/assets/fonts/ 의 Pretendard(OFL) — 처음 한 번 읽어 둔다. */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import satori from "satori";
import { renderAsync } from "@resvg/resvg-js";
import { relicCardSvgs, relicColors, relicOutPad } from "./relic/svg.js";
import { normPick as normRelic } from "./relic/meta.js";
import gifenc from "gifenc";
import { itemArtSvg } from "./itemArt.js";

// 시즌 2 카드 스킨 그림(문자열 함수) — 사이트 lib/cardSkins 의 사본
import { STRING_SKINS, RANK_SKIN_KEYS } from "./cardSkins/index.js";
// 카드 밖으로 나오는 테두리(골드 · 오로라 · 아이스 · 크림슨 그림 · 키 목록)
import { OUT_SKINS, OUT_PAD } from "./cardSkins/out.js";
import { isOutSkin } from "./cardSkins/outKeys.js";
import { ecBarArt } from "./cardSkins/ec.js";
// 카드 배경 — 목록(cardScenes/index.js) · 그림(art.js sceneLayer — 장면 PNG data URI, renderCard 가 buildCard opts.scene 으로 넣는다). 사이트 lib/cardScenes 의 사본(같은 파일).
//    봇은 사이트 public/ 그림을 못 읽어 그림을 모듈에 담는다
import { STRING_SCENES } from "./cardScenes/index.js";
import { sceneLayer } from "./cardScenes/art.js";
// /시즌패스 카드의 시즌 그림 · 재화 도트 — 사이트 lib/passCardArt.js 와 같은 파일(scripts/gen-pass-card-art.mjs 가 두 곳에 만든다)
import { passCardArt } from "./passCardArt.js";
// 아바타 테두리 정지 그림 — 사이트 lib/avatarFrameArt.js · 봇 bot/src/avatarFrameArt.js(같은 파일, 생성기가 만든다)
import { FRAME_ART, FRAME_REACH } from "./avatarFrameArt.js";
// 등급 엠블럼 도트 그림 — 사이트 lib/tierEmblemArt.js 의 사본(scripts/gen-tier-emblems.mjs 가 두 곳에 같이 만든다)
import { EMBLEM_ART } from "./tierEmblemArt.js";
// 📌 2026-10-17 아이템 희귀도 표 — 사이트 lib/rarity.js 의 사본(bot/src/rarity.js — 머리 두 줄 아래가 같다). 가방 칸(bagCard) 바탕 · 테 · 아래 띠 색
import { rarityOf } from "./rarity.js";
// 📌 2026-10-18 /랭크 「기준」 — 큰 제목(rankPeriodOf) · 음성 시간 글자(voiceTimeText). 사이트 lib/rankBoards.js · 봇 bot/src/rankBoards.js(같은 공용 블록)
import { rankPeriodOf, voiceTimeText, isAttendPeriod } from "./rankBoards.js";

// ═══ 공용 블록 시작 — lib/botCards.js 와 bot/src/botCards.js 의 이 구간은 글자 하나까지 같아야 한다 ═══

export const CARD_FONT = "Pretendard";
// 굵기 → 파일 (assets/fonts/ 아래)
export const CARD_FONT_FILES = [
  { weight: 500, file: "Pretendard-Medium.otf" },
  { weight: 700, file: "Pretendard-Bold.otf" },
  { weight: 900, file: "Pretendard-Black.otf" },
];

// 📌 가로 1200 기준 — 디스코드 임베드 안에서는 폭 400~520px(약 0.35~0.43배)로 줄어 보인다.
//    그래서 가장 작은 글자도 26px 이상, 핵심 숫자는 크게 둔다. /레벨 · /랭크는 같은 프로필 카드.
export const CARD_SIZE = {
  levelUp: { width: 1200, height: 630 },
  roleGrant: { width: 1200, height: 630 }, // 레벨업 카드와 한 벌
  cmdLevel: { width: 1200, height: 630 },
  cmdRank: { width: 1200, height: 900 }, // 서버 순위표 — 10줄 + 내 줄이라 세로로 길다
  cmdAttend: { width: 1200, height: 630 },
  autoAttend: { width: 1200, height: 630 }, // 음성 자동 출석 — /출석체크 카드와 같은 그림(attendCard)
  rankerAnnounce: { width: 1200, height: 675 },
  cmdQuest: { width: 1200, height: 698 }, // 일일 · 주간 · 월간 세 칸 — 높이는 퀘스트가 가장 많은 칸에 맞춰 준다(cardSizeOf). 이 값은 가장 클 때(한 칸 4줄 — questHeight)
  cmdInventory: { width: 1200, height: 690 }, // 가방 6칸 × 2줄 — 시즌 2까지의 카드 높이(가장 클 때). 시즌 3부터는 BAG_CARD_H(cardSizeOf)
  cmdPass: { width: 1200, height: 823 }, // 다음 보상 칸이 한 줄(PASS_SHOW)을 넘으면 두 줄 — 높이는 칸 수에 맞춰 준다(cardSizeOf). 이 값은 두 줄일 때. 시즌 3부터는 PW_H(800)
};
export const CARD_KINDS = Object.keys(CARD_SIZE);
export const isCardKind = (k) => Object.prototype.hasOwnProperty.call(CARD_SIZE, k);

// 📌 카드별 data 모양 — "?" 칸은 없으면 그 칸을 그리지 않는다.
//    avatar: 아바타 data URI(png · jpeg) — 없거나 못 받으면 이름 첫 글자 원형. 원격 주소는 받지 않는다(fetchAvatarDataUri 로 먼저 바꾼다)
//    progress: 다음 레벨까지 진행률 0~1 · need: 다음 레벨까지 남은 XP · 등급은 level 로 정한다(CARD_TIERS)
//    skin: 카드 테두리 키(CARD_SKINS) — 아이템 효과 cardSkin. 없거나 모르는 키면 기본 카드
//    scene: 카드 배경 키(CARD_SCENES) — 아이템 효과 cardScene. 카드 테두리와 따로, 함께 입는다(배경 위에 테두리). 없거나 모르는 키면 기본 바탕
export const CARD_FIELDS = {
  //  frame: 아바타 테두리 키(등급 키 — FRAME_ART) — 끼면 등급 색 링 · 엠블럼 배지 대신 테두리(사진을 줄여 테두리 자리를 낸다)
  levelUp: ["avatar", "name", "level", "prevLevel", "xp", "need", "progress", "skin?", "scene?", "bar?", "frame?"],
  //  roleColor: 디스코드 역할 색 "#rrggbb"(role.hexColor — "#000000" 은 색 없음 = 흰색) · level: 그 역할의 지급 레벨
  //  tier: 등급 키 · 번호(CARD_TIERS) — 없으면 역할 이름이 등급 이름일 때 그 등급. 등급 역할이면 역할 색 대신 등급 색 · 엠블럼
  roleGrant: ["avatar", "name", "role", "roleColor?", "level?", "tier?", "skin?", "scene?"],
  //  frame: 아바타 테두리 키(등급 키 — FRAME_ART) — 끼면 진행 링 · 엠블럼 배지 대신 테두리(진행도는 아래 막대)
  cmdLevel: ["avatar", "name", "level", "xp", "need", "progress", "rank?", "total?", "skin?", "scene?", "bar?", "frame?", "badges?: [{ name, type, icon, image?, color? }] — 단 배지(등급 아래 한 줄, 최대 3개)"],
  //  top · me 의 frame: 아바타 테두리 키 — 낀 사람 줄만 사진에 테두리(테두리가 줄 밖으로 나가는 만큼 그 줄 위 · 아래를 띄우고 카드가 그만큼 길어진다 — cardSizeOf)
  //  period: 순위 기준(rankBoards RANK_PERIODS — all 현재 · total 누적 · month 이번 달 · voice 음성 시간 · attend 누적 출석 · streak 연속 출석, 없으면 현재) — 큰 제목 · 값 칸이 바뀐다.
  //  xp 는 그 기준의 XP(현재 · 누적 · 이번 달), 음성 시간 기준은 voiceSeconds(초)를 「12시간 30분」으로. level 은 늘 지금 레벨 · total 은 그 기준에 오른 인원
  cmdRank: ["season", "seasonName", "period?", "total", "top: [{ rank, name, avatar, level, xp, voiceSeconds?, days?, frame? }] — 1위부터 최대 10명", "me?: { rank, name, avatar, level, xp, voiceSeconds?, days?, frame? }", "skin?", "scene?"],
  cmdAttend: ["avatar", "name", "amount", "streak", "bestStreak", "attendCount", "passXp? — 이 출석의 패스 XP(시즌 3부터)", "streakBonus?", "skin?", "scene?"],
  autoAttend: ["avatar", "name", "amount", "streak", "bestStreak", "attendCount", "passXp? — 이 출석의 패스 XP(시즌 3부터)", "streakBonus?", "skin?", "scene?"],
  rankerAnnounce: ["season", "seasonName", "top: [{ name, avatar, xp }] — 1위부터 최대 3명"],
  //  item: { name, type, icon("art:키" · "svg:키" · 짧은 글자), image?(png · jpeg data URI — 원격 주소는 받지 않는다), color? } — 그림은 itemIconEl
  cmdQuest: ["name", "claimable", "periods: [{ key: daily|weekly|monthly, left: 초기화까지 ms, quests: [{ name, metric: count|minute|xp|day|run|channel|point, unit?: 회|분|일|곳|건|개|빙옥, current, target, rewardXp, rewardPoint, done, claimed, claimable }] }]", "skin?", "scene?"],
  cmdInventory: ["season — 지금 시즌 번호(BAG_NEW_FROM 부터 새 카드, 없으면 예전 카드)", "name", "total", "items: [item + { count, stack?: 쌓이는 묶음(칸 오른쪽 아래 ×N — 1개여도), days?: 남은 일수(영구면 없음), pending?, worn?, rarity?: 희귀도 키(\"\" = 일반 · 없으면 등급 없는 칸) }] — 앞에서 BAG_SLOTS 칸까지", "skin?", "scene?"],
  cmdPass: ["season", "seasonName", "tier", "maxTier", "progress — 다음 티어까지 0~1", "need — 다음 티어까지 남은 XP", "claimFree", "claimPaid", "premium", "nextTier — 다음 보상 티어(다 넘었으면 0)", "next: [{ kind: xp|point|role|item, amount?, label?, premium, ...item }] — 그 티어의 무료 → 프리미엄 전부(최대 PASS_MAX)", "시즌 3부터(PASS_NEW_FROM) — cur · span: 이번 단계 경험치, dday · ended, hero, steps — 위 passWindowCard"],
};

// 📌 카드 스킨 — 아이템 효과 cardSkin 의 skin 키. 테두리 · 무늬만 바꾼다(바탕 톤 · 글자 · 사진 링 · 막대 · 등급 빛은 그대로).
//    ⚠️ 등급 색(오른쪽 위 빛 · 링 · 문장)과 헷갈리지 않게 스킨은 카드를 색으로 물들이거나 번지는 빛을 얹지 않는다
//    레벨업 · 역할 지급 · /레벨 · /랭크 · /출석체크 · /퀘스트 · /인벤토리 · /시즌패스 카드에만 — RANKER 발표는 스킨 없음. 모르는 키 · 빈 값은 기본 카드.
//    grid: 무늬("line" 격자 · "dot" 도트 · "hatch" 빗금) · tint/gridOp: 무늬 색 · 진하기
export const CARD_SKINS = {
  gold: { label: "골드", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  aurora: { label: "오로라", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  ice: { label: "아이스", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  crimson: { label: "크림슨", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  // 시즌 2 「A New World」 — 그림은 cardSkins(사이트 lib/cardSkins · 봇 bot/src/cardSkins 같은 파일)
  newworld: { label: "새로운 세계", grid: "line", tint: "#ffe3c4", gridOp: 0.045 },
  chart: { label: "항해도", grid: "line", tint: "#e9d6ae", gridOp: 0.05 },
  airship: { label: "비공정", grid: "line", tint: "#b9c8ce", gridOp: 0.045 },
  // 등급 카드 스킨 「랭크 깃발」(rank_<등급>) — 시즌 티어 보상. 무늬는 기본 카드 그대로, 그림은 cardSkins/rank.js
  ...Object.fromEntries(RANK_SKIN_KEYS.map((k) => [k, { label: STRING_SKINS[k].meta.label, grid: "line", tint: "#ffffff", gridOp: 0.05 }])),
  // 📌 할로윈 시즌 카드 스킨(2026-10) — 그림은 cardSkins/hw_*.js(사이트 프로필 카드와 같은 그림 함수). 무늬는 옅은 도트(바탕 보라 · 달빛 · 사탕 빛)
  hw_pumpkin: { label: "호박 밭", grid: "dot", tint: "#b48cff", gridOp: 0.07 },
  hw_ghost: { label: "유령 파티", grid: "dot", tint: "#cfc4f0", gridOp: 0.08 },
  hw_witch: { label: "마녀의 밤", grid: "dot", tint: "#ffe9a0", gridOp: 0.07 },
  hw_candy: { label: "사탕 가게", grid: "dot", tint: "#ffc4dc", gridOp: 0.07 },
  hw_grave: { label: "달빛 묘지", grid: "dot", tint: "#cdbcff", gridOp: 0.08 },
  hw_blackcat: { label: "검은 고양이", grid: "dot", tint: "#8f88c8", gridOp: 0.07 },
  // 📌 할로윈 「유령 펭귄의 초대」 이벤트 카드 테두리(2026-10) — 그림은 cardSkins/ev_ghost.js. 바탕 결이 없는 테라 무늬는 기본 카드 그대로
  ev_ghost: { label: "유령 펭귄의 초대", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  // 📌 친구 초대 「네잎클로버 덩굴」 카드 테두리(2026-10-25) — 그림은 cardSkins/ev_clover.js. 카드를 칠하지 않는 덩굴 테라 무늬는 기본 카드 그대로
  ev_clover: { label: "네잎클로버 덩굴", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  // 📌 서버 부스터 전용 「흩날리는 깃털과 엔젤 링」 카드 테두리(2026-10-25) — 그림은 cardSkins/bs_feather.js. 카드를 칠하지 않는 테라 무늬는 기본 카드 그대로
  bs_feather: { label: "흩날리는 깃털과 엔젤 링", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  // 📌 시즌 3 일식 카드 테두리 넷(2026-11-07) — 그림은 cardSkins/ec.js. 카드를 칠하지 않는 테라 무늬는 기본 카드 그대로
  ec_ring: { label: "다이아몬드 링", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  ec_multi: { label: "다중 노출", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  ec_rogue: { label: "떠도는 행성", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  ec_crystal: { label: "각성 결정", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  ec_voyage: { label: "열두 항구", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  ec_cloud: { label: "꽃구름", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  // 📌 2026-12-17 크리스마스 카드 테두리 둘 — 그림은 cardSkins/xm.js. 카드를 칠하지 않는 테라 무늬는 기본 카드 그대로
  xm_bells: { label: "황금 종소리", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  xm_sleigh: { label: "한밤의 썰매", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  // 📌 랭커 전용 「사자 문고리」 카드 테두리 셋(2026-12-30) — 그림은 cardSkins/lion.js
  lion_gold: { label: "황금 사자", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  lion_silver: { label: "은빛 사자", grid: "line", tint: "#ffffff", gridOp: 0.05 },
  lion_bronze: { label: "청동 사자", grid: "line", tint: "#ffffff", gridOp: 0.05 },
};
export const CARD_SKIN_KEYS = Object.keys(CARD_SKINS);
export const SKIN_CARD_KINDS = ["levelUp", "roleGrant", "cmdLevel", "cmdRank", "cmdAttend", "autoAttend", "cmdQuest", "cmdInventory", "cmdPass"];
export function cardSkinOf(key) {
  const k = String(key ?? "").trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(CARD_SKINS, k) ? { key: k, ...CARD_SKINS[k] } : null;
}
// 📌 카드 배경(2026-10-15) — 아이템 효과 cardScene 의 scene 키. 카드 바탕 장면을 통째로 바꾼다(meta.bar = 그 배경의 짝 레벨 막대 — 2026-10-31 막대는 따로 끼운다, 아래 CARD_BARS).
//    카드 테두리(CARD_SKINS)와 따로 고르고 함께 입는다 — 겹: 배경 → 등급 빛(meta.glow 배) → 테두리(바탕 결 rect 는 빼고) → 글자. SKIN_CARD_KINDS 에만.
//    목록은 배경 모듈 meta(cardScenes/index.js). 그림은 buildCard opts.scene(key, w, h) → { src, x, y, width, height } 가 준다(없으면 배경 바탕색 · 등급 빛만).
//    v1 은 어두운 배경만(글자는 흰색 그대로)
export const CARD_SCENES = Object.fromEntries(Object.keys(STRING_SCENES).map((k) => [k, STRING_SCENES[k].meta]));
export const CARD_SCENE_KEYS = Object.keys(CARD_SCENES);
export function cardSceneOf(key) {
  const k = String(key ?? "").trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(CARD_SCENES, k) ? { ...CARD_SCENES[k], key: k } : null;
}
// 📌 레벨 막대(2026-10-31 운영자 "카드 배경과 레벨바 디자인을 분리 · 따로 착용") — 아이템 효과 cardBar 의 bar 키 → 그리는 모양(ghostBar · cloverBar).
//    data.bar: 막대 키(bar_*) · 모양 이름(ghostTrail · cloverVine) · "" / "none" / 없음 = 기본 막대. 배경(meta.bar)은 막대를 바꾸지 않는다(2026-10-31 "분리 안 됐잖아").
//    사이트 lib/itemEffects.js BARS · 봇 bot/src/itemEffects.js BAR_STYLE 과 같은 키여야 한다
export const CARD_BARS = { bar_ghost: "ghostTrail", bar_clover: "cloverVine", bar_ecgem: "ecGem", bar_ecorbit: "ecOrbit", bar_ecband: "ecBand", bar_ecvein: "ecVein", bar_ecmeteor: "ecMeteor", bar_ecwake: "ecWake", bar_gold: "ecGold", bar_aurora: "ecAurora", bar_ice: "ecIce", bar_crimson: "ecCrimson" };
export const CARD_BAR_KEYS = Object.keys(CARD_BARS);
const BAR_STYLES = new Set(Object.values(CARD_BARS));
export function cardBarStyleOf(bar) {
  const b = String(bar ?? "").trim();
  if (BAR_STYLES.has(b)) return b;
  return CARD_BARS[b.toLowerCase()] || "";
}

// 📌 등급 — lib/voiceTiers.js 의 VOICE_TIERS 사본(이름 · 영문 · 하한 레벨 · 색). 거기를 고치면 여기도 고칠 것.
export const CARD_TIERS = [
  { key: "iron", name: "아이언", en: "IRON", min: 1, c: "#8a8a8a" },
  { key: "bronze", name: "브론즈", en: "BRONZE", min: 90, c: "#a06a3c" },
  { key: "silver", name: "실버", en: "SILVER", min: 160, c: "#8d99a6" },
  { key: "gold", name: "골드", en: "GOLD", min: 240, c: "#c39220" },
  { key: "platinum", name: "플래티넘", en: "PLATINUM", min: 330, c: "#3f9e93" },
  { key: "diamond", name: "다이아몬드", en: "DIAMOND", min: 430, c: "#5a6ad8" },
  { key: "master", name: "마스터", en: "MASTER", min: 540, c: "#8557b0" },
  { key: "grandmaster", name: "그랜드마스터", en: "GRANDMASTER", min: 650, c: "#d8352a" },
  { key: "challenger", name: "챌린저", en: "CHALLENGER", min: 760, c: "#2f9cf0" },
  { key: "igloo", name: "이글루", en: "IGLOO", min: 880, c: "#e0609e" },
];

// 만렙 — lib/leveling.js getLevelByXp 의 상한과 같다. 여기서는 "다음 레벨까지" 대신 MAX 를 쓴다
export const CARD_MAX_LEVEL = 1000;

export function cardTierIndex(level) {
  const lv = Number(level) || 0;
  let idx = 0;
  for (let i = 0; i < CARD_TIERS.length; i++) if (lv >= CARD_TIERS[i].min) idx = i;
  return idx;
}

const INK = "#131313";
const ACCENT = "#e91e3f";
const W = (a) => `rgba(255,255,255,${a})`;

const int = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : 0;
};
const num = (v) => String(int(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const clamp01 = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
};

// 등급 색 → 흰색(toWhite) / 검정 쪽으로 t 만큼 — app/components/TierEmblem.js 와 같은 계산
const mix = (hex, t, toWhite) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
  if (!m) return hex;
  const f = (h) => {
    const v = parseInt(h, 16);
    return Math.round(v + ((toWhite ? 255 : 0) - v) * t).toString(16).padStart(2, "0");
  };
  return `#${f(m[1])}${f(m[2])}${f(m[3])}`;
};
const rgba = (hex, a) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
  return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : W(a);
};

const b64 = (s) => (typeof Buffer !== "undefined" ? Buffer.from(s, "utf8").toString("base64") : btoa(s));
const svgUri = (svg) => `data:image/svg+xml;base64,${b64(svg)}`;

// ── 글자 — 글꼴에 없는 글자(이모지 · 한자 등)는 satori 가 줄무늬 네모로 그린다. 그리기 전에 뺀다 ──
const EMOJI_RE = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}‍︎️⃣]/gu;

/** has(codePoint) 가 있으면 글꼴에 있는 글자만, 없으면 이모지만 뺀다 */
export function cardText(s, has) {
  let t = String(s ?? "");
  t = typeof has === "function" ? Array.from(t).filter((ch) => /\s/.test(ch) || has(ch.codePointAt(0))).join("") : t.replace(EMOJI_RE, "");
  return t.replace(/\s+/g, " ").trim();
}

/** 글꼴(OTF · TTF) cmap → has(codePoint). 읽지 못하면 null */
export function fontCoverage(buf) {
  try {
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const numTables = dv.getUint16(4);
    let cmap = -1;
    for (let i = 0; i < numTables; i++) {
      const r = 12 + i * 16;
      if (String.fromCharCode(u8[r], u8[r + 1], u8[r + 2], u8[r + 3]) === "cmap") cmap = dv.getUint32(r + 8);
    }
    if (cmap < 0) return null;
    // 표 고르기 — (3,10) 형식 12 가 있으면 그것, 없으면 (3,1)/(0,*) 형식 4
    let sub12 = -1;
    let sub4 = -1;
    const n = dv.getUint16(cmap + 2);
    for (let i = 0; i < n; i++) {
      const r = cmap + 4 + i * 8;
      const pid = dv.getUint16(r);
      const eid = dv.getUint16(r + 2);
      const off = cmap + dv.getUint32(r + 4);
      const fmt = dv.getUint16(off);
      if (fmt === 12 && (pid === 3 || pid === 0)) sub12 = off;
      else if (fmt === 4 && ((pid === 3 && eid === 1) || pid === 0)) sub4 = off;
    }
    const ranges = [];
    if (sub12 >= 0) {
      const groups = dv.getUint32(sub12 + 12);
      for (let i = 0; i < groups; i++) {
        const g = sub12 + 16 + i * 12;
        ranges.push([dv.getUint32(g), dv.getUint32(g + 4)]);
      }
    } else if (sub4 >= 0) {
      const seg = dv.getUint16(sub4 + 6) / 2;
      const ends = sub4 + 14;
      const starts = ends + seg * 2 + 2;
      const deltas = starts + seg * 2;
      const rangeOffs = deltas + seg * 2;
      for (let i = 0; i < seg; i++) {
        const end = dv.getUint16(ends + i * 2);
        const start = dv.getUint16(starts + i * 2);
        const delta = dv.getUint16(deltas + i * 2);
        const ro = dv.getUint16(rangeOffs + i * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let gid;
          if (ro === 0) gid = (c + delta) & 0xffff;
          else {
            const p = rangeOffs + i * 2 + ro + (c - start) * 2;
            gid = p + 1 < u8.byteLength ? dv.getUint16(p) : 0;
            if (gid) gid = (gid + delta) & 0xffff;
          }
          if (!gid) continue;
          const last = ranges[ranges.length - 1];
          if (last && last[1] === c - 1) last[1] = c;
          else ranges.push([c, c]);
        }
      }
    } else return null;
    ranges.sort((a, b) => a[0] - b[0]);
    return (cp) => {
      let lo = 0;
      let hi = ranges.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (cp < ranges[mid][0]) hi = mid - 1;
        else if (cp > ranges[mid][1]) lo = mid + 1;
        else return true;
      }
      return false;
    };
  } catch {
    return null;
  }
}

// ── 아바타 — 디스코드 아바타(png 256)를 data URI 로. 2초 안에 못 받으면 null (카드는 첫 글자 원형으로 그린다) ──
export async function fetchAvatarDataUri(url, timeoutMs = 2000) {
  // 📌 디스코드 CDN 주소만 받는다 — 아무 주소나 서버가 대신 받아 오게 두지 않는다
  let u = String(url || "");
  if (!/^https:\/\/(cdn\.discordapp\.com|media\.discordapp\.net)\//i.test(u)) return null;
  // satori 는 webp · gif 를 못 읽는다 — png 256 으로 바꿔 받는다
  u = u.replace(/\.(webp|gif|jpg|jpeg)(?=\?|$)/i, ".png").replace(/([?&])size=\d+/i, "$1size=256");
  if (!/[?&]size=/.test(u)) u += (u.includes("?") ? "&" : "?") + "size=256";
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetch(u, ctrl ? { signal: ctrl.signal } : undefined);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length < 8 || bytes.length > 3 * 1024 * 1024) return null;
    // 파일 머리로 형식을 본다 — png · jpeg 만
    const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (!png && !jpg) return null;
    let bin = "";
    if (typeof Buffer !== "undefined") bin = Buffer.from(bytes).toString("base64");
    else {
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      bin = btoa(bin);
    }
    return `data:image/${png ? "png" : "jpeg"};base64,${bin}`;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ── 그림 조각(SVG) ──

// 등급 엠블럼 — 사이트 app/components/TierEmblem.js 와 같은 날개 도트(scripts/gen-tier-emblems.mjs 가 만든 EMBLEM_ART — 32 · 48칸 판).
//   2026-10-10 운영자 "CMDRANK 에도 도트 엠블럼" — 예전 육각 각인(금속 그라데이션 판)을 걷고 사이트와 같은 그림으로.
//   size × size 칸 안에 그림 영역만 잘라 맞춘다(가로도 size 안). 📌 판은 늘 48칸 하나 — 32칸 판은 같은 그림을 줄여 다시 찍은 것이라 고티어(챌린저 · 이글루)는
//   모양이 꽤 달라 카드마다 엠블럼이 달라 보였다(2026-10-10 "다른 거랑 계속 디자인이 달라지네"). 칸은 늘 또렷하게(crispEdges — 어떤 배율이든)
//   카드 바탕이 어두워 뒤에 은은한 등급색 빛(사이트 onDark 와 같은 색 · 진하기)
export function emblemSvg(tierIndex, size = 96) {
  const r = Math.min(CARD_TIERS.length - 1, Math.max(0, int(tierIndex)));
  const { key, c } = CARD_TIERS[r];
  const E = EMBLEM_ART[key];
  if (!E) return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"/>`;
  // 📌 등급마다 자기 그림이 자리에 꽉 차는 배율 그대로(사이트 TierEmblem 과 같다 — 반 칸 단위로 끊으면 등급마다 크기가 들쭉날쭉, 모든 등급 같은 배율이면 낮은 등급이 너무 작았다).
  //    아이언만 브론즈 배율(꽉 채우면 칸이 뚱뚱해진다)
  const n = 48, [bx, by, bw, bh] = E.box[n], [, , fw, fh] = (key === "iron" && EMBLEM_ART.bronze ? EMBLEM_ART.bronze : E).box[n];
  const s = Math.min(size / fw, size / fh);
  // 📌 눈으로 보이는 가운데(EMBLEM_ART mid — 밝은 칸 무게중심)를 자리 가운데에 — 그림 상자 가운데로 맞추면 아래가 짙은 그림(이글루 등)이 위로 떠 보였다.
  //    가로는 좌우 대칭이라 상자 가운데, 세로만 옮기고 그림이 자리 밖으로 나가지 않게 막는다
  const side = size / s, cx = bx + bw / 2, room = Math.max(0, (side - bh) / 2);
  const cy = Math.min(by + bh / 2 + room, Math.max(by + bh / 2 - room, E.mid?.[n]?.[1] ?? by + bh / 2));
  const vb = `${+(cx - side / 2).toFixed(3)} ${+(cy - side / 2).toFixed(3)} ${+side.toFixed(3)} ${+side.toFixed(3)}`;
  const gw = Math.min(Math.max(bw, bh) * 0.75, side * 0.5), gh = Math.min(Math.max(bw, bh) * 0.625, side * 0.5);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${size}" height="${size}">
<defs><radialGradient id="eg" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${mix(c, 0.55, true)}" stop-opacity="0.36"/><stop offset="0.55" stop-color="${mix(c, 0.15, true)}" stop-opacity="0.15"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>
<ellipse cx="${cx}" cy="${cy}" rx="${+gw.toFixed(3)}" ry="${+gh.toFixed(3)}" fill="url(#eg)"/>
<g shape-rendering="crispEdges">${E.art[n]}</g>
</svg>`;
}

// 진행 링 — 12시에서 시계 방향. 바탕 테는 흰색 10%
function ringSvg(size, stroke, pct, color) {
  const c = size / 2;
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const p = clamp01(pct);
  const arc =
    p <= 0
      ? ""
      : `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${(C * p).toFixed(2)} ${C.toFixed(2)}" transform="rotate(-90 ${c} ${c})"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#ffffff" stroke-opacity="0.1" stroke-width="${stroke}"/>${arc}</svg>`;
}

// 바탕 — 잉크 + 등급 빛(오른쪽 위) + 왼쪽 위에서 번지는 옅은 격자. 레벨 대시보드 프로필 카드와 같은 문법
//   skin(cardSkinOf) 이 있으면 무늬를 바꾸고 스킨 장식(SKIN_DECO — 테두리 등)을 얹는다(바탕 톤은 그대로)
//   📌 scene(cardSceneOf — 카드 배경) 이 있으면 잉크 바탕을 비운다(배경 장면은 frame 이 이 그림 아래에 따로 깐다 — 그림 SVG 안의 PNG 는 resvg 가 못 읽는다) →
//      등급 빛(meta.glow 배로 옅게) → 테두리 장식(onScene — 카드 전체 바탕 결은 빼고). 격자 무늬는 배경 몫(meta.grid — 없으면 무늬 없음)
//   flat: 단색 바탕(격자 · 등급 빛 없음) — "none" 이면 바탕도 비운다(밑에 깔린 그림이 보이게)
function bgSvg(w, h, glow, skin, kind = "", scene = null, flat = "") {
  const sc = !!scene;
  const look = sc ? scene : skin;
  const grid = flat && !sc ? "" : look ? look.grid || "" : "line";
  let d = "";
  if (grid === "dot") {
    // 도트 — 28px 칸마다 4px 네모
    for (let x = 28; x < w; x += 28) for (let y = 28; y < h; y += 28) d += `M${x - 2} ${y - 2}h4v4h-4z`;
  } else if (grid === "hatch") {
    // 빗금 — 45° 가는 선
    for (let x = -h; x < w; x += 26) d += `M${x} 0L${x + h} ${h}`;
  } else if (grid) {
    const step = 56;
    for (let x = step; x < w; x += step) d += `M${x} 0V${h}`;
    for (let y = step; y < h; y += step) d += `M0 ${y}H${w}`;
  }
  const tint = look ? look.tint || "#ffffff" : "#ffffff";
  const op = look ? Number(look.gridOp) || 0 : 0.05;
  const glowOp = flat ? 0 : sc ? Math.round(0.3 * Math.max(0, Math.min(1, Number(scene.glow) || 0)) * 1000) / 1000 : 0.3;
  const deco = skin && !skin.out && SKIN_DECO[skin.key] ? SKIN_DECO[skin.key](w, h, kind, { onScene: sc }) : null;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs>
<linearGradient id="base" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c1c1c"/><stop offset="0.6" stop-color="${INK}"/></linearGradient>
<radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="${w * 0.86}" cy="${h * 0.3}" r="${w * 0.48}"><stop offset="0" stop-color="${glow}" stop-opacity="${glowOp}"/><stop offset="0.72" stop-color="${glow}" stop-opacity="0"/></radialGradient>
<radialGradient id="fade" gradientUnits="userSpaceOnUse" cx="${w * 0.3}" cy="0" r="${w * 0.75}"><stop offset="0.3" stop-color="#ffffff"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
<mask id="m"><rect width="${w}" height="${h}" fill="url(#fade)"/></mask>
${deco ? deco.defs : ""}</defs>
${sc ? "" : `<rect width="${w}" height="${h}" fill="${flat || "url(#base)"}"/>`}
<rect width="${w}" height="${h}" fill="url(#glow)"/>
${deco ? deco.under : ""}${!d ? "" : grid === "dot"
    ? `<path d="${d}" fill="${tint}" fill-opacity="${op}" mask="url(#m)"/>`
    : `<path d="${d}" stroke="${tint}" stroke-opacity="${op}" stroke-width="1.5" fill="none" mask="url(#m)"/>`}
${deco ? deco.over : ""}</svg>`;
}

// ── 스킨 장식 — (w, h, kind, { onScene }) → { defs, under(무늬 아래), over(맨 위 — 테두리) }. 글자가 없는 가장자리(안쪽 14~40px)에만 그린다 ──
//    onScene: 카드 배경을 낀 카드 — 테두리 그림이 카드 전체 바탕 결(무늬 rect)을 빼고 테 · 장식만(cardSkins ctx.onScene)
//    ⚠️ 카드 전체를 칠하는 번짐(방사형 빛 · 틴트 · 굵은 빛 띠)은 넣지 않는다 — 등급 빛(오른쪽 위)과 헷갈린다. 테두리 · 무늬 · 가는 선만
// 스킨 장식 도구 — 사이트 프로필 카드(app/components/SkinFrame.js)와 같은 모양 말. 카드는 1200 폭이라 디스코드에서 약 0.4배로 보인다 —
//   장식 크기는 SK 배로 키워 프로필 카드와 같은 크기로 보이게
const SK = 2.2;
const r1 = (n) => Math.round(n * 10) / 10;
const diaPath = (x, y, r) => `M${r1(x)} ${r1(y - r)}L${r1(x + r)} ${r1(y)}L${r1(x)} ${r1(y + r)}L${r1(x - r)} ${r1(y)}Z`;
const star4 = (x, y, r) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;
// 스킨마다 같은 자리에 찍히도록 씨앗 고정 난수
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const RANK_FLAG_KINDS = ["levelUp", "roleGrant"];
// 📌 카드 밖으로 나오는 테두리(2026-12-30 운영자 "다른 테두리들 변경한 것들도") — 사이트 프로필 카드와 같은 그림(cardSkins 의 out 판)을 키워 카드 밖 OUT_M px 까지 그린다.
//    카드 몸은 둥글게 자르고 바깥은 투명. 크기(outScale): 가운데 정렬 카드(레벨업 · 역할 지급)는 2배, 오른쪽까지 글이 있는 카드는 큰 장식이 있는 테두리만 작게
//    큰 장식(유령 펭귄 · 썰매 · 행성 · 호박 무리 등)은 글이 없는 오른쪽 빈자리에 세운다 — OUT_SPOT: 발끝 높이(카드 px). 빈자리가 없는 카드(/랭크 · /퀘스트 · /인벤토리 · /시즌패스)는 뺀다
const OUT_M = 36;
const OUT_BIG = ["levelUp", "roleGrant"];
const OUT_SPOT = { levelUp: 548, roleGrant: 600, cmdLevel: 534, cmdAttend: 436, autoAttend: 436 };
const outScale = (key, kind) => (key === "crimson" || (key === "ec_cloud" && kind !== "roleGrant") ? 1 : OUT_BIG.includes(kind) || key.startsWith("rank_") || ["bs_feather", "ec_multi", "chart"].includes(key) ? 2 : key.startsWith("hw_") ? 1.5 : ["ec_ring", "ec_cloud", "crimson"].includes(key) ? 1 : 4 / 3);
const outOf = (d) => (cardSkinOf(d?.skin) && isOutSkin(cardSkinOf(d.skin).key) ? OUT_M : 0);
function outSkinSvgs(key, w, h, kind, onScene) {
  const S = outScale(key, kind), W2 = w / S, H2 = h / S, m = OUT_M / S, spot = OUT_SPOT[kind], big = OUT_BIG.includes(kind);
  const wrap = (body, defs = "") => `<svg xmlns="http://www.w3.org/2000/svg" width="${w + OUT_M * 2}" height="${h + OUT_M * 2}" viewBox="${-m} ${-m} ${W2 + m * 2} ${H2 + m * 2}">${defs ? `<defs>${defs}</defs>` : ""}${body}</svg>`;
  if (OUT_SKINS[key]) return { base: wrap(`<g transform="translate(${-OUT_PAD} ${-OUT_PAD})">${OUT_SKINS[key].still(W2 + OUT_PAD * 2, H2 + OUT_PAD * 2).map(([c, d]) => `<path d="${d}" fill="${c}"/>`).join("")}</g>`), top: "" };
  const foot = spot ? spot / S : H2 + 400; // 자리가 없으면 그림 밖에 세운다
  const cell = 3 * S, at = big ? { dy: key === "xm_sleigh" ? -6 : 0 } : spot ? { dy: kind === "cmdLevel" ? 21 : 0, py: Math.round((kind === "cmdLevel" ? 396 : 270) / cell) } : { bare: true, py: Math.round(H2 / 6) };
  const d = STRING_SKINS[key].deco(W2, H2, 1, true, { w: W2, h: H2, out: true, onScene, flag: RANK_FLAG_KINDS.includes(kind), barY: foot + 5, barBottom: foot + 10, short: !big, ...(["ec_ring", "ec_crystal"].includes(key) ? { small: !big } : {}), ...at });
  return { base: wrap((d.under || "") + (d.over || ""), d.defs), top: d.top ? wrap(d.top, d.defs) : "" };
}
const SKIN_DECO = {
  // 시즌 2 — 사이트 프로필 카드(SkinFrame)와 같은 그림 함수(S=SK 배율)
  newworld: (w, h, kind, o = {}) => STRING_SKINS.newworld.deco(w, h, SK, false, { onScene: !!o.onScene }),
  chart: (w, h, kind, o = {}) => STRING_SKINS.chart.deco(w, h, SK, false, { onScene: !!o.onScene }),
  airship: (w, h, kind, o = {}) => STRING_SKINS.airship.deco(w, h, SK, false, { onScene: !!o.onScene }),
  // 등급 카드 스킨 — 사이트 프로필 카드와 같은 그림 함수(그림 한 장 — 펄럭임 없음). 테는 모든 카드에, 깃발은 옆이 비는 가운데 정렬 카드(레벨업 · 역할 지급)에만 —
  //   다른 카드는 오른쪽 위까지 글 · 칸이 차서 깃발이 레벨 숫자 · 인벤토리 칸 · 퀘스트 칸을 덮었다
  ...Object.fromEntries(RANK_SKIN_KEYS.map((k) => [k, (w, h, kind, o = {}) => STRING_SKINS[k].deco(w, h, SK, false, { flag: RANK_FLAG_KINDS.includes(kind), onScene: !!o.onScene })])),
  // 할로윈 시즌 — 사이트 프로필 카드와 같은 그림 함수(S=SK 배율 · 그림 한 장 — 움직임은 사이트에서만).
  //   카드 종류(kind)를 넘긴다 — 오른쪽 위 달 · 빼꼼은 레벨업 · 역할 지급, 바닥 큰 무리(솥 · 큰 유령)는 역할 지급 카드에만(cardSkins/hwFloor.js botTopOpen · botFloorOpen)
  //   「유령 펭귄의 초대」(ev_ghost — 이벤트) 도 같은 규칙: 테 · 메달 · 안개는 모든 카드, 랜턴 든 유령 펭귄은 레벨업 · 역할 지급 카드에만
  //   「네잎클로버 덩굴」(ev_clover — 친구 초대) 도: 덩굴 · 싹 · 꽃은 모든 카드, 네잎 덤불은 역할 지급(아래 오른쪽 구석) · 레벨업(아래 막대 위)에만
  //   크리스마스(xm_bells · xm_sleigh — 2026-12-17) 도: 테는 모든 카드, 위 오른쪽 가랜드 · 금종 · 썰매는 레벨업 · 역할 지급 카드에만(cardSkins/xm.js)
  ...Object.fromEntries(["hw_pumpkin", "hw_ghost", "hw_witch", "hw_candy", "hw_grave", "hw_blackcat", "ev_ghost", "ev_clover", "bs_feather", "ec_ring", "ec_multi", "ec_rogue", "ec_crystal", "ec_voyage", "ec_cloud", "xm_bells", "xm_sleigh", "gold", "aurora", "ice", "crimson", "lion_gold", "lion_silver", "lion_bronze"].map((k) => [k, (w, h, kind, o = {}) => STRING_SKINS[k].deco(w, h, SK, false, { kind, onScene: !!o.onScene })])),
};

const checkSvg = (color, sw = 3.2) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48" height="48"><path d="M5 12.6l4.4 4.4L19 7.4" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const arrowSvg = (color) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48" height="48"><path d="M4 12h15M13.5 6.5 19 12l-5.5 5.5" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// 📌 satori 는 글자 폭을 커닝 없이 재고(글자마다 따로) 그릴 때는 커닝을 넣는다 — "2,830,674" · "1,000" 처럼 커닝 쌍이 있는 글은
//    잰 폭보다 좁게 그려져 뒤에 빈틈이 생기고(누적 N  XP) 오른쪽 · 가운데 정렬이 어긋난다.
//    글자 사이에 WORD JOINER(U+2060 · 폭 0 · Pretendard 에 있음)를 끼워 커닝 쌍을 끊으면 잰 폭 = 그린 폭이 된다.
const WJ = "\u2060";
const unkern = (s) => Array.from(s).join(WJ);

// ── 요소 만들기 — h 를 감싼다. 자식 배열은 풀어서 넘긴다(React 의 key 경고가 나지 않게) ──
function kit(h) {
  const kids = (list) =>
    list
      .flat(Infinity)
      .filter((k) => k !== null && k !== undefined && k !== false && k !== "")
      .map((k) => (typeof k === "number" || typeof k === "string" ? unkern(String(k)) : k));
  // 📌 satori 는 자식이 둘 이상인 div 에 display:flex 를 요구한다 — 모든 칸을 flex 로 둔다
  //    letterSpacing 은 끼운 WORD JOINER 에도 붙는다 — 절반만 주면 보이는 글자 사이 간격이 적은 값 그대로다(끝 여백만 절반)
  const box = (style, ...children) =>
    h("div", { style: { display: "flex", ...style, ...(style.letterSpacing ? { letterSpacing: style.letterSpacing / 2 } : null) } }, ...kids(children));
  const img = (src, w, hh, style) => h("img", { src, width: w, height: hh, style: { width: w, height: hh, ...style } });
  // 한 줄 글자 — 넘치면 말줄임
  const line = (text, style) => box({ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", ...style }, text);
  // 여러 줄 글자(최대 lines 줄, 넘치면 말줄임) — 줄이 바뀌어야 해서 WORD JOINER 를 끼우지 않는다(커닝 폭 차이는 숫자 정렬에서만 문제). 띄어쓰기에서만 줄을 바꾼다
  //    📌 가운데 맞춤은 textAlign 과 justifyContent 를 함께 — satori 는 한 줄짜리 글에 textAlign 만으로는 가운데로 보내지 않는다
  const para = (text, lines, style) =>
    h("div", { style: { display: "block", lineClamp: lines, wordBreak: "keep-all", overflow: "hidden", ...style } }, String(text ?? ""));
  return { box, img, line, para };
}

const initialOf = (name) => (Array.from(String(name || "").trim())[0] || "?").toUpperCase();

// 📌 flexShrink 0 — 옆 이름이 길면 줄어 타원이 되지 않게
function avatarEl(k, src, size, name) {
  if (typeof src === "string" && /^data:image\/(png|jpeg);base64,/i.test(src)) {
    return k.img(src, size, size, { borderRadius: size / 2, objectFit: "cover", flexShrink: 0 });
  }
  return k.box(
    {
      width: size,
      height: size,
      flexShrink: 0,
      borderRadius: size / 2,
      backgroundColor: "#2a2a2a",
      alignItems: "center",
      justifyContent: "center",
      fontSize: Math.round(size * 0.42),
      fontWeight: 900,
      color: W(0.62),
    },
    initialOf(name)
  );
}

// 사진 + 진행 링 + (아래 가운데) 배지
// 📌 아바타 테두리 — 키가 맞으면 정지 그림 SVG, 아니면 ""(테두리 없음)
const frameArtOf = (key) => (typeof key === "string" && Object.prototype.hasOwnProperty.call(FRAME_ART, key) ? FRAME_ART[key] : "");
// 📌 테두리 낀 사진의 크기 · 자리 — 그림이 사진 가운데에서 뻗는 거리(FRAME_REACH, 128칸 · 구멍 48칸 → 한 칸 = 사진 지름 × 0.92/48)를 사진 지름 배수로 바꿔 맞춘다.
//    사진은 maxD(링 자리를 채우는 크기 — 테두리를 끼면 링이 빠지므로)까지 키우되, 테두리 위 · 아래 끝이 [top, bottom] 안에 들게 줄인다.
//    가운데는 cy(링이 있을 때의 가운데)에 두고, 위 · 아래로 넘치면 그만큼 옮긴다. 반환: { D: 사진 지름, y: 사진 가운데, up · down · side: 가운데에서 끝까지(px) }
//    2026-10-10 운영자 "레벨업 카드 테두리와 랭크에 적용되는 건 이번에 바뀐 걸로" — 새 테두리(엠블럼 받침 + 겹선 테)는 예전보다 작아 사진을 키웠다
const FRAME_CELL = 0.92 / 48;
function frameFit(key, { maxD, top, bottom, cy }) {
  const r = Object.prototype.hasOwnProperty.call(FRAME_REACH, key) ? FRAME_REACH[key] : [0, 0, 0];
  const up = Math.max(0.5, r[0] * FRAME_CELL), down = Math.max(0.5, r[1] * FRAME_CELL), side = Math.max(0.5, r[2] * FRAME_CELL);
  const D = Math.floor(Math.min(maxD, (bottom - top) / (up + down)));
  const y = Math.round(Math.min(Math.max(cy, top + up * D), bottom - down * D));
  return { D, y, up: Math.ceil(up * D), down: Math.ceil(down * D), side: Math.ceil(side * D) };
}
// 작은 사진(순위표 줄) + 테두리 — 사진 칸 크기는 그대로, 테두리는 밖으로 겹친다
function framedSmallAvatar(k, avatar, size, name, art) {
  const F = Math.round((size * 0.92 * 128) / 48);
  return k.box(
    { position: "relative", width: size, height: size, flexShrink: 0 },
    avatarEl(k, avatar, size, name),
    k.img(svgUri(art), F, F, { position: "absolute", left: (size - F) / 2, top: (size - F) / 2 })
  );
}

function ringAvatar(k, o) {
  // o.frame(테두리 그림)을 끼면 진행 링 · 배지 없이 사진을 꽉 채우고 테두리가 사진을 감싼다 — 링 자리를 테두리가 대신(사이트 대시보드와 같은 규칙)
  //   테두리 그림은 128칸 · 구멍 48칸 → 사진 지름 × 0.92 × 128/48 (app/components/AvatarFrame 과 같은 비율)
  const inset = o.frame ? 0 : o.stroke + o.gap;
  const inner = o.size - inset * 2;
  const F = o.frame ? Math.round((inner * 0.92 * 128) / 48) : 0;
  return k.box(
    { position: "relative", width: o.size, height: o.size, flexShrink: 0 },
    o.frame || o.bare ? null : k.img(svgUri(ringSvg(o.size, o.stroke, o.pct, o.color)), o.size, o.size, { position: "absolute", left: 0, top: 0 }), // bare — 유물(링 자리를 유물 프로필 테두리가 대신)
    k.box({ position: "absolute", left: inset, top: inset }, avatarEl(k, o.avatar, inner, o.name)),
    o.frame ? k.img(svgUri(o.frame), F, F, { position: "absolute", left: (o.size - F) / 2, top: (o.size - F) / 2 }) : o.badge || null
  );
}

// 링 아래에 걸치는 등급 엠블럼 — 잉크 원(스킨이면 스킨 바탕색)을 깔아 링을 끊는다. icon 을 주면 엠블럼 대신 그것(역할 지급 — 등급이 아닌 역할의 방패)
//   📌 2026-10-10 등급 엠블럼이 날개 도트로 바뀌며(브론즈 · 아이언은 그림이 가늘어) 잉크 원 안이 비어 보였다("전에는 색깔이 꽉 차니") —
//      등급 엠블럼이면 원을 짙은 등급색으로 채우고 밝은 등급색 테 한 줄(운영자 고른 A). 역할 지급의 역할 아이콘(icon)은 잉크 원 그대로
function emblemBadge(k, ringSize, ti, size, icon) {
  const pad = Math.round(size * 0.16);
  const outer = size + pad * 2;
  const c = icon ? "" : CARD_TIERS[Math.min(CARD_TIERS.length - 1, Math.max(0, int(ti)))].c;
  return k.box(
    {
      position: "absolute",
      left: (ringSize - outer) / 2,
      top: ringSize - outer * 0.62,
      width: outer,
      height: outer,
      borderRadius: outer / 2,
      backgroundColor: c ? mix(c, 0.62, false) : k.scene?.bg || INK, // 카드 배경을 끼면 배경 바탕색으로 링을 끊는다
      ...(c ? { border: `3px solid ${mix(c, 0.12, true)}` } : {}),
      alignItems: "center",
      justifyContent: "center",
    },
    icon || k.img(svgUri(emblemSvg(ti, size)), size, size)
  );
}

const brand = (k, style) =>
  k.box(
    { alignItems: "center", fontSize: 26, fontWeight: 700, color: W(0.46), letterSpacing: 0.5, ...style },
    k.box({ width: 10, height: 10, backgroundColor: ACCENT, marginRight: 14 }),
    "고급 이글루 · SYSTEM : LEVEL"
  );

// 카드 틀 — k.skin(buildCard 가 정한 스킨)이 있으면 무늬 · 테두리를 그 스킨으로, k.scene(카드 배경)이 있으면 바탕을 그 장면으로. 크기는 k.size(buildCard 가 정한 cardSizeOf)
//   📌 배경 장면은 맨 아래 <img> 한 장(k.sceneArt — buildCard opts.scene) → 그 위에 바탕 SVG(등급 빛 · 테두리 · 무늬). 그림을 못 받으면 배경 바탕색만.
//      봇 가로 카드 그림은 글 자리에 걸친 별 · 반짝이 · 도깨비불을 지운 벌(사이트 세로 카드와 글 자리가 달라서 — lib/cardScenes/art.js · scripts/gen-card-scenes.mjs)
//      오른쪽 위 구석에 글이 있는 카드(가운데 정렬 레벨업 · 역할 지급 밖 — /레벨 LEVEL 숫자 · /퀘스트 받을 보상 등)는 배경 위쪽(달 · 오로라)을 건너뛴다(clear — 배경 meta.clear 칸)
const SCENE_TOP_KINDS = ["levelUp", "roleGrant"];
// 📌 유물 「사건의 지평선」(2026-11-02) 카드 자리 — 그림 px = 카드 px ÷ 2.5(칸 3px 이 디스코드에서 사이트 카드 칸과 비슷하게 보인다). 1200 × 630 → 480 × 252
//    사진 가운데 · 반지름(링 칸 크기 − 링 · 틈) · 이름 왼쪽 끝 · 막대 양끝 · 가운데 줄 · 글자 자리 — 아래 카드 함수의 자리와 같아야 한다(바꾸면 함께)
const RS = 2.5;
const relicGeo = ({ cx, cy, r, nx, bx0, bx1, by, text }) => ({
  W: 480, H: 252, CW: 160, CH: 84, R: 0, CX: cx / RS, CY: cy / RS, PR: r / RS, NX: nx / RS, BX0: bx0 / RS, BX1: bx1 / RS, BY: by / RS,
  BW: Math.round((bx1 - bx0) / RS / 3), TEXT: text.map((b) => b.map((v) => v / RS)),
});
const RELIC_ATTEND = relicGeo({ cx: 154, cy: 120, r: 58, nx: 272, bx0: 72, bx1: 1128, by: 567, text: [[268, 85, 700, 155], [880, 85, 1128, 155], [72, 245, 1000, 440], [72, 455, 1128, 578]] });
const RELIC_GEO = {
  // 레벨업 — 가운데 사진(링 250 · 위 46 → 가운데 171, 사진 지름 198) · 막대 88~1112 · 바닥 56(14 높이) · 글 = LEVEL UP 줄 + Lv 줄(가운데)
  levelUp: relicGeo({ cx: 600, cy: 171, r: 99, nx: 1400, bx0: 88, bx1: 1112, by: 567, text: [[200, 380, 1000, 535]] }),
  // /레벨 — 왼쪽 사진(링 236 · 72 · 58 → 가운데 190, 176, 사진 지름 184) · 이름 356 부터 · 막대 212~988 · 바닥 54(16 높이) · 글 = 이름 · 등급 · LEVEL · 칸 셋 · 막대 양끝 Lv
  cmdLevel: relicGeo({ cx: 190, cy: 176, r: 92, nx: 356, bx0: 212, bx1: 988, by: 568, text: [[356, 100, 860, 260], [800, 58, 1128, 270], [72, 360, 1128, 500], [72, 545, 212, 592], [988, 545, 1128, 592]] }),
  // 출석 — 사진 지름 116(가운데 154, 120) · 막대 없음 · 글 = 이름 · 출석 완료 · 받은 XP · 도장 줄
  cmdAttend: RELIC_ATTEND, autoAttend: RELIC_ATTEND,
};
//   📌 k.flat 이 있으면 격자 · 등급 빛 없이 그 색만(사이트 창과 같은 판 — /인벤토리 · /시즌패스), k.pic 은 그 위에 까는 그림 { src, w, h, y, top: 그림 위 빈 줄 색 }(카드 테두리보다 아래)
function frame(k, kind, glow, ...children) {
  const { width, height } = k.size || CARD_SIZE[kind];
  // 유물 GIF — 글 · 사진만 투명 바탕으로(유물 바탕 · 앞 겹은 renderRelicGif 가 장마다 따로 그려 겹친다)
  if (k.relic && k.relicGif) return k.box({ width, height, position: "relative", color: "#ffffff", fontFamily: CARD_FONT, overflow: "hidden" }, children);
  // 유물 — 맨 아래 유물 바탕 한 장 · 글 · 맨 위 유물 앞 겹(사진 앞 그림 · 막대 · 테두리). 등급 빛 · 무늬 바탕은 그리지 않는다
  if (k.relicArt) {
    return k.box(
      { width, height, position: "relative", backgroundColor: "#06050a", color: "#ffffff", fontFamily: CARD_FONT, overflow: "hidden" },
      k.img(svgUri(k.relicArt.under), width, height, { position: "absolute", left: 0, top: 0 }),
      children,
      k.img(svgUri(k.relicArt.over), width, height, { position: "absolute", left: 0, top: 0 })
    );
  }
  if (k.out) {
    const art = outSkinSvgs(k.skin.key, width, height, kind, !!k.scene), sc = k.scene && k.sceneArt ? k.sceneArt(k.scene.key, width, height, { clear: !SCENE_TOP_KINDS.includes(kind), kind }) : null;
    const W1 = width + OUT_M * 2, H1 = height + OUT_M * 2;
    return k.box(
      { width: W1, height: H1, position: "relative", color: "#ffffff", fontFamily: CARD_FONT },
      k.box(
        { position: "absolute", left: OUT_M, top: OUT_M, width, height, borderRadius: 24 * outScale(k.skin.key, kind), overflow: "hidden", backgroundColor: k.scene?.bg || k.flat || INK },
        sc && sc.src ? k.img(sc.src, sc.width, sc.height, { position: "absolute", left: sc.x, top: sc.y }) : null,
        k.pic?.y ? k.box({ position: "absolute", left: 0, top: 0, width, height: k.pic.y, backgroundColor: k.pic.top }) : null,
        k.pic ? k.img(k.pic.src, k.pic.w, k.pic.h, { position: "absolute", left: 0, top: k.pic.y || 0 }) : null,
        k.img(svgUri(bgSvg(width, height, glow, { ...k.skin, out: true }, kind, k.scene, k.pic ? "none" : k.flat)), width, height, { position: "absolute", left: 0, top: 0 })
      ),
      k.img(svgUri(art.base), W1, H1, { position: "absolute", left: 0, top: 0 }),
      k.box({ position: "absolute", left: OUT_M, top: OUT_M, width, height }, children),
      art.top ? k.img(svgUri(art.top), W1, H1, { position: "absolute", left: 0, top: 0 }) : null
    );
  }
  const sl = k.scene && k.sceneArt ? k.sceneArt(k.scene.key, width, height, { clear: !SCENE_TOP_KINDS.includes(kind), kind }) : null;
  return k.box(
    { width, height, position: "relative", backgroundColor: k.scene?.bg || k.flat || INK, color: "#ffffff", fontFamily: CARD_FONT, overflow: "hidden" },
    sl && sl.src ? k.img(sl.src, sl.width, sl.height, { position: "absolute", left: sl.x, top: sl.y }) : null,
    k.pic?.y ? k.box({ position: "absolute", left: 0, top: 0, width, height: k.pic.y, backgroundColor: k.pic.top }) : null,
    k.pic ? k.img(k.pic.src, k.pic.w, k.pic.h, { position: "absolute", left: 0, top: k.pic.y || 0 }) : null,
    k.img(svgUri(bgSvg(width, height, glow, k.skin, kind, k.scene, k.pic ? "none" : k.flat)), width, height, { position: "absolute", left: 0, top: 0 }),
    children
  );
}

// 막대 — 바탕 흰 10%, 채움은 강조색(대시보드와 같다). 아주 조금이라도 진행했으면 둥근 끝이 보이게 최소 폭
//   color 가 "linear-gradient(…)" 면 그 결로 채운다(시즌 패스)
function bar(k, pct, height, color) {
  const p = clamp01(pct);
  const fill = String(color).startsWith("linear-gradient") ? { backgroundImage: color } : { backgroundColor: color };
  return k.box(
    { width: "100%", height, borderRadius: height / 2, backgroundColor: W(0.1), overflow: "hidden" },
    p > 0 ? k.box({ width: `${Math.max(p * 100, 1.6)}%`, height, borderRadius: height / 2, ...fill }) : null
  );
}

// 📌 「유령 꼬리」 막대(카드 배경 sc_ghost — meta.bar "ghostTrail") — 사이트 app/components/SceneBack GhostTrailBar 와 같은 그림을 칸 GHOST_C px 로.
//    왼쪽 랜턴(7 × 11칸) · 2칸 띄고 짙은 테 상자(테 1칸 #0a0716 · 안 4줄 — 위에서 #3f86c4 #b4ecf9 #eafcff #3f86c4 · 빈 자리 #221a52) · 빛 끝 흰 1칸.
//    빛 맨 위 줄에 #72c3e6 반짝 칸(빛 처음부터 11칸마다 1 · 9번째 칸 — 빛 끝 4칸 앞까지). 칸 구분선 · 앞머리 유령 얼굴 없음(시안 .claude/mockups/ghost-event/cos/card.mjs BARS.mix(f, false)).
//    자리도 시안대로 — 랜턴은 글 줄보다 3칸 바깥(왼쪽으로 삐져나온다), 상자는 글 줄 + 6칸부터. width: 글 줄부터 막대 끝까지 폭(px), 높이는 GHOST_H
const GHOST_LANT = ["..GG...", ".G..G..", "..gg...", ".dgggd.", "dLffFLd", "dLfWfLd", "dLFWFLd", "dLFfFLd", "dLLFLLd", ".dgggd.", "..ddd.."];
const GHOST_LANT_PAL = { G: "#e2b04a", g: "#ffe08a", d: "#5a3a12", L: "#1a3a52", f: "#45b4ff", F: "#9ff8ff", W: "#ffffff" };
const GHOST_C = 4;
const GHOST_H = 11 * GHOST_C;
const GHOST_OUT = 3 * GHOST_C; // 랜턴이 글 줄 왼쪽으로 나가는 폭
function ghostBar(k, pct, width) {
  const c = GHOST_C, p = clamp01(pct), W0 = width + GHOST_OUT;
  const px = (x, y, w, hh, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${hh}" fill="${fill}"/>`;
  let s = "";
  GHOST_LANT.forEach((row, j) => [...row].forEach((ch, i) => { if (GHOST_LANT_PAL[ch]) s += px(i * c, j * c, c, c, GHOST_LANT_PAL[ch]); }));
  const bx = 9 * c, by = Math.round(2.5 * c), bw = Math.max(6 * c, W0 - bx);
  const ix = bx + c, iy = by + c, iw = bw - 2 * c;
  s += px(bx, by, bw, 6 * c, "#0a0716") + px(ix, iy, iw, 4 * c, "#221a52");
  const fw = p > 0 ? Math.min(iw, Math.max(3 * c, Math.round((p * iw) / c) * c)) : 0;
  if (fw > 0) {
    ["#3f86c4", "#b4ecf9", "#eafcff", "#3f86c4"].forEach((fill, j) => { s += px(ix, iy + j * c, fw, c, fill); });
    for (let n = 0; n < fw / c - 4; n++) if (n % 11 === 1 || n % 11 === 9) s += px(ix + n * c, iy, c, c, "#72c3e6");
    s += px(ix + fw - c, iy, c, 4 * c, "#ffffff");
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W0}" height="${GHOST_H}" viewBox="0 0 ${W0} ${GHOST_H}" shape-rendering="crispEdges">${s}</svg>`;
  return k.img(svgUri(svg), W0, GHOST_H, { flexShrink: 0, marginLeft: -GHOST_OUT });
}
const ghostBarOn = (k) => k.bar === "ghostTrail";
// 📌 「덩굴 줄기」 막대(카드 배경 sc_clover — meta.bar "cloverVine") — 사이트 app/components/SceneBack CloverVineBar 와 같은 그림을 칸 VINE_C px 로(6칸 높이).
//    0줄 위 잎 · 1줄 테 · 2 · 3줄 빈 관(두 톤) / 채운 곳은 줄기 밝음 · 몸 · 4줄 테 자리에 줄기 밑 · 5줄 아래 잎. 잎은 9칸마다 위아래 번갈아(줄기 끝 7칸 앞까지), 줄기 끝 다음 칸에 세잎 봉오리(6 × 6 — 끝까지 차면 n−7 ~ n−2칸)
const VINE_C = 4;
const VINE_H = 6 * VINE_C;
const VINE_PAL = { frame: "#0a1517", track: "#1f3537", track2: "#182a2c", s1: "#a6e57c", s2: "#5aa83e", s3: "#24502a", lL: "#c8f2a0", lM: "#6cc24a", lD: "#3f8a35" };
const VINE_BUD = [".oLLo.", "oLMMDo", "oLDWMo", "LMDDMD", "oMDoDo", ".oo.o."];
const VINE_BUD_PAL = { o: "#0a1517", L: "#c8f2a0", M: "#8fd46a", D: "#4c9a3a", W: "#ffffff" };
function cloverBar(k, pct, width) {
  const c = VINE_C, n = Math.floor(width / c), P = VINE_PAL;
  let s = "";
  const r = (i, j, w, fill, hh = 1) => { if (w > 0) s += `<rect x="${i * c}" y="${j * c}" width="${w * c}" height="${hh * c}" fill="${fill}"/>`; };
  r(1, 1, n - 2, P.frame); r(1, 4, n - 2, P.frame); r(0, 2, 1, P.frame, 2); r(n - 1, 2, 1, P.frame, 2);
  r(1, 2, n - 2, P.track); r(1, 3, n - 2, P.track2);
  // 줄기 칸 수 — 사이트와 같은 비율(끝 테 · 봉오리 자리 8칸을 뺀 길이 × 진행). 조금이라도 진행했으면 한 칸(봉오리가 보이게) · 끝까지 차도 봉오리는 끝 테 안
  const p = clamp01(pct), f = p > 0 ? Math.max(1, Math.min(n - 8, Math.round((n - 8) * p))) : 0;
  if (f > 0) {
    r(1, 2, f, P.s1); r(1, 3, f, P.s2); r(1, 4, f, P.s3);
    let up = true;
    for (let i = 5; i < f - 7; i += 9) {
      if (up) { r(i, 0, 2, P.lL); r(i + 2, 0, 1, P.lM); r(i - 1, 1, 1, P.s2); r(i, 1, 2, P.lM); }
      else { r(i - 1, 4, 1, P.s2); r(i, 4, 2, P.lM); r(i, 5, 1, P.lM); r(i + 1, 5, 2, P.lD); }
      up = !up;
    }
    VINE_BUD.forEach((row, j) => [...row].forEach((ch, i) => { if (VINE_BUD_PAL[ch]) r(1 + f + i, j, 1, VINE_BUD_PAL[ch]); }));
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${VINE_H}" viewBox="0 0 ${width} ${VINE_H}" shape-rendering="crispEdges">${s}</svg>`;
  return k.img(svgUri(svg), width, VINE_H, { flexShrink: 0 });
}
const cloverBarOn = (k) => k.bar === "cloverVine";
// 📌 시즌 3 일식 레벨바 「보석 사슬」 · 「일식 궤도」(2026-11-07) — 사이트 app/components/SceneBack EcBar 와 같은 그림(칸 3px × 2). 장식이 막대 밖으로 나가므로 음수 여백으로 16px 자리만 차지한다
const EC_BAR_H = 16;
function ecBar(k, pct, width) {
  const a = ecBarArt(k.bar, clamp01(pct), width, 2, EC_BAR_H, true);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${a.width}" height="${a.height}" viewBox="${a.left} ${a.top} ${a.width} ${a.height}">${a.body}</svg>`;
  return k.img(svgUri(svg), a.width, a.height, { flexShrink: 0, marginLeft: a.left, marginTop: a.top, marginBottom: EC_BAR_H - (a.top + a.height), marginRight: width - (a.left + a.width) });
}
const ecBarOn = (k) => String(k.bar || "").startsWith("ec");

// 글자 폭(em) — Pretendard Black 실측(숫자 0.64 · 쉼표 0.31 · 한글 0.86 · W 1.06)을 조금 넉넉히
const emOf = (ch) =>
  /[0-9]/.test(ch) ? 0.64
  : /[,.:;'|!iljI]/.test(ch) ? 0.31
  : /[#+]/.test(ch) ? 0.67
  : /[ᄀ-ᇿ㄰-㆏가-힯]/.test(ch) ? 0.88
  : /[WM]/.test(ch) ? 1.06
  : /[wm]/.test(ch) ? 0.92
  : /[A-Z]/.test(ch) ? 0.77
  : /[frt]/.test(ch) ? 0.43
  : /[a-z_]/.test(ch) ? 0.64
  : /\s/.test(ch) ? 0.23
  : 0.9;
const emWidth = (s) => {
  let em = 0;
  for (const ch of String(s)) em += emOf(ch);
  return em;
};
// 폭에 맞춰 글자 크기를 줄인다(min ~ max). ls: 글자 사이 간격(px) — 음수면 그만큼 더 들어간다
const fitSize = (text, width, max, ls = 0, min = 26) => {
  const n = Array.from(String(text)).length;
  return Math.max(min, Math.min(max, Math.floor((width - ls * n) / Math.max(emWidth(text), 0.1))));
};

// ── 카드 ──

// 레벨업 — 가운데 배치(2026-09 사용자 확정). 가운데 사진(등급 색 테두리 + 엠블럼), 그 아래 LEVEL UP(승급이면 옆에 알약) ·
//   Lv.이전 → Lv.새 레벨, 맨 아래 막대. 진행은 막대가 맡으므로 사진 테두리는 가득 채운 등급 색. 브랜드 줄 · 현재 XP 는 넣지 않는다("난잡하다")
function levelUpCard(k, kind, d, text) {
  const level = Math.max(1, int(d.level));
  const prev = d.prevLevel == null || d.prevLevel === "" ? level - 1 : int(d.prevLevel);
  const ti = cardTierIndex(level);
  const t = CARD_TIERS[ti];
  const tierUp = cardTierIndex(prev) < ti;
  const maxed = level >= CARD_MAX_LEVEL;
  const pct = maxed ? 1 : d.progress;
  const raw = text(d.name);
  const R = 250;
  if (k.relic && !k.relicGif) k.relicArt = relicCardSvgs(k.relic, RELIC_GEO.levelUp, pct, 1200, 630);
  // 테두리를 끼면 링 · 배지 없이 사진이 링 자리를 채운다(frameFit — 최대 236). 테두리 위 끝은 카드 위 18 아래, 아래 끝은 LEVEL UP 줄(374부터) 위 352 까지 — 등급은 LEVEL UP 옆 글자로(아래)
  const avFrame = k.relic ? null : frameArtOf(d.frame); // (frame 은 카드 바탕 함수 이름이라 avFrame) · 유물이면 테두리 없음
  const fit = avFrame ? frameFit(d.frame, { maxD: 236, top: 18, bottom: 352, cy: 46 + R / 2 }) : null;
  return frame(
    k,
    kind,
    t.c,
    k.box(
      { position: "absolute", left: 0, right: 0, top: fit ? fit.y - fit.D / 2 : 46, justifyContent: "center" },
      fit
        ? ringAvatar(k, { size: fit.D, stroke: 12, gap: 14, pct: 1, color: t.c, avatar: d.avatar, name: raw, frame: avFrame })
        : k.relic
          ? ringAvatar(k, { size: R, stroke: 12, gap: 14, pct: 1, color: t.c, avatar: d.avatar, name: raw, bare: true })
          : ringAvatar(k, { size: R, stroke: 12, gap: 14, pct: 1, color: t.c, avatar: d.avatar, name: raw, badge: emblemBadge(k, R, ti, 72) })
    ),
    k.box(
      { position: "absolute", left: 88, right: 88, bottom: 100, flexDirection: "column", alignItems: "center" },
      k.box(
        { alignItems: "center", height: 44 },
        k.box({ fontSize: 30, fontWeight: 900, letterSpacing: 9, color: ACCENT, marginRight: tierUp || fit || k.relic ? 9 : -9 }, "LEVEL UP"),
        // 📌 LEVEL UP 옆 「· 문장 + 등급 이름」(승급이면 「○○ 승급」) — 알약 없이 등급 색 글자. 테두리를 꼈으면 늘(사진 아래 등급 문장이 빠지므로),
        //    테두리가 없으면 승급일 때만(평소엔 사진 아래 문장이 등급을 보인다). 2026-10-18 운영자 "레벨업 카드는 얘기가 다르잖아" → 시안 A4,
        //    "테두리 없음 승급 표기도 똑같이 가라" — 옛 「○○ 승급」 알약을 걷고 같은 글자로. /레벨 카드는 이름 아래 등급 글자가 있어 테두리 때 그대로 뺀다
        fit || tierUp || k.relic // 유물 — 사진 아래 엠블럼이 빠지므로 등급을 LEVEL UP 옆에(테두리와 같다)
          ? k.box(
              { marginLeft: 8, alignItems: "center" },
              k.box({ width: 6, height: 6, backgroundColor: W(0.3), marginRight: 16 }),
              k.img(svgUri(emblemSvg(ti, 50)), 50, 50, { marginRight: 8 }),
              k.box({ fontSize: 34, fontWeight: 900, color: withLightness(t.c, 0.66), whiteSpace: "nowrap" }, tierUp ? `${t.name} 승급` : t.name)
            )
          : null
      ),
      k.box(
        { alignItems: "center", marginTop: 6 },
        k.box({ fontSize: 50, fontWeight: 700, color: W(0.34), whiteSpace: "nowrap" }, `Lv.${num(prev)}`),
        k.img(svgUri(arrowSvg(W(0.34))), 44, 44, { marginLeft: 20, marginRight: 20 }),
        k.box({ fontSize: 88, fontWeight: 900, color: "#ffffff", whiteSpace: "nowrap", letterSpacing: -2 }, `Lv.${num(level)}`)
      )
    ),
    // 막대 — 카드 배경이 막대 모양을 정하면(유령 꼬리) 그 막대(막대 가운데 높이는 그대로)
    // 유물이면 막대는 유물 그림이 그린다
    k.relic
      ? null
      : ghostBarOn(k)
      ? k.box({ position: "absolute", left: 88, right: 88, bottom: 56 + 7 - GHOST_H / 2 }, ghostBar(k, pct, 1200 - 88 * 2))
      : cloverBarOn(k)
        ? k.box({ position: "absolute", left: 88, right: 88, bottom: 56 + 7 - VINE_H / 2 }, cloverBar(k, pct, 1200 - 88 * 2))
        : ecBarOn(k)
        ? k.box({ position: "absolute", left: 88, right: 88, bottom: 56 + 7 - EC_BAR_H / 2 }, ecBar(k, pct, 1200 - 88 * 2))
        : k.box({ position: "absolute", left: 88, right: 88, bottom: 56 }, bar(k, pct, 14, ACCENT))
  );
}

// 상대 휘도(0~1) — sRGB 감마를 풀어 잰다
const lumOf = (hex) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
  if (!m) return 1;
  const ch = (h) => {
    const v = parseInt(h, 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(m[1]) + 0.7152 * ch(m[2]) + 0.0722 * ch(m[3]);
};
// HSL 밝기(l)만 바꾼 색 — 색상 · 채도는 그대로
function withLightness(hex, l) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l0 = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l0 - 1));
  let h = 0;
  if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const [r1, g1, b1] = h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x];
  const o = l - c / 2;
  return `#${[r1, g1, b1].map((v) => Math.round(Math.min(1, Math.max(0, v + o)) * 255).toString(16).padStart(2, "0")).join("")}`;
}
// 📌 잉크 바탕에서 보이는 역할 색 — "#rgb" · "#rrggbb" 만. "#000000"(디스코드 '색 없음') · 잘못된 값은 null(흰색으로 그린다).
//    휘도 0.15(잉크와 대비 약 3.5:1) 아래면 색상 · 채도는 두고 밝기만 4%씩 올린다(흰색을 섞으면 회색이 된다).
//    등급 색은 이 함수를 거치지 않는다(CARD_TIERS 그대로)
function visibleColor(v) {
  let c = String(v ?? "").trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(c)) c = `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`;
  if (!/^#[0-9a-f]{6}$/.test(c) || c === "#000000") return null;
  if (lumOf(c) >= 0.15) return c;
  const n = [1, 2, 3].map((i) => parseInt(c.slice(i * 2 - 1, i * 2 + 1), 16) / 255);
  let l = (Math.max(...n) + Math.min(...n)) / 2;
  let out = c;
  while (lumOf(out) < 0.15 && l < 0.96) {
    l = Math.min(0.96, l + 0.04);
    out = withLightness(c, l);
  }
  return out;
}
// 📌 오른쪽 위 빛 — 밝은 역할 색(노랑 · 흰색 · 파스텔)은 같은 진하기로도 카드가 뿌옇게 떠서, 휘도 0.3(등급 빛 가운데 밝은 골드 · 실버 정도)까지
//    밝기만 4%씩 내린다. 색 없는 역할(null)은 회색 빛
function glowOf(c) {
  if (!c) return "#737373";
  if (lumOf(c) <= 0.3) return c;
  const n = [1, 2, 3].map((i) => parseInt(c.slice(i * 2 - 1, i * 2 + 1), 16) / 255);
  let l = (Math.max(...n) + Math.min(...n)) / 2;
  let out = c;
  while (lumOf(out) > 0.3 && l > 0.04) {
    l = Math.max(0.04, l - 0.04);
    out = withLightness(c, l);
  }
  return out;
}
// 등급 역할인지 → 등급 번호 | -1. tier(키 · 번호 · 이름)를 주면 그것, 없으면 역할 이름이 등급 이름(한글 · 영문)과 같을 때
function roleTierOf(tier, role) {
  const byName = (s) => {
    const v = String(s ?? "").trim().toLowerCase();
    return v ? CARD_TIERS.findIndex((t) => t.key === v || t.name === v || t.en.toLowerCase() === v) : -1;
  };
  const n = typeof tier === "number" ? tier : /^\d+$/.test(String(tier ?? "").trim()) ? Number(String(tier).trim()) : NaN;
  if (Number.isInteger(n) && n >= 0 && n < CARD_TIERS.length) return n;
  const a = byName(tier);
  return a >= 0 ? a : byName(role);
}

// 역할 지급 — 레벨업 카드와 한 벌(2026-10). 가운데 사진(역할 색 테두리 + 등급 역할이면 등급 엠블럼, 아니면 역할 색 방패) ·
//   NEW ROLE(레벨업의 LEVEL UP 자리) · 역할 이름 크게(앞에 역할 색 점) · 맨 아래 "Lv.n 달성 보상" 한 줄(레벨업 막대 자리).
//   역할 색: 등급 역할이면 등급 색 > 디스코드 역할 색(어두우면 밝혀서) > 흰색. 빛(오른쪽 위)도 그 색(너무 밝으면 낮춰서 — glowOf)
function roleGrantCard(k, kind, d, text) {
  const role = text(d.role) || "역할";
  const ti = roleTierOf(d.tier, role);
  const t = ti >= 0 ? CARD_TIERS[ti] : null;
  const tinted = t ? t.c : visibleColor(d.roleColor);
  const color = tinted || "#ffffff";
  const level = int(d.level);
  const raw = text(d.name);
  const R = 250;
  const DOT = 30;
  const GAP = 26;
  // 역할 이름 — 점 반대쪽에도 같은 폭을 비워 이름이 한가운데 오게. 88 에서 남은 폭(1024 - 56 × 2)에 맞춰 줄이고 52 아래로는 말줄임
  const nameSize = fitSize(role, 1200 - 88 * 2 - (DOT + GAP) * 2, 88, -2, 52);
  return frame(
    k,
    kind,
    // 등급 색은 그대로, 역할 색은 너무 밝으면 낮춰서, 색 없는 역할은 회색 빛 — 흰 빛은 카드 전체가 뿌옇게 뜬다
    t ? t.c : glowOf(tinted),
    k.box(
      { position: "absolute", left: 0, right: 0, top: 46, justifyContent: "center" },
      ringAvatar(k, {
        size: R,
        stroke: 12,
        gap: 14,
        pct: 1,
        color,
        avatar: d.avatar,
        name: raw,
        badge: t ? emblemBadge(k, R, ti, 72) : emblemBadge(k, R, 0, 72, glyph(k, "shield", color, 60)),
      })
    ),
    k.box(
      { position: "absolute", left: 88, right: 88, bottom: 100, flexDirection: "column", alignItems: "center" },
      k.box({ alignItems: "center", height: 44 }, k.box({ fontSize: 30, fontWeight: 900, letterSpacing: 9, color: ACCENT, marginRight: -9 }, "NEW ROLE")),
      k.box(
        { alignItems: "center", justifyContent: "center", maxWidth: "100%", height: 106, marginTop: 6, paddingRight: DOT + GAP },
        k.box({ width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: color, marginRight: GAP, flexShrink: 0 }),
        k.line(role, { fontSize: nameSize, fontWeight: 900, letterSpacing: -2, color: "#ffffff", minWidth: 0, flexShrink: 1 })
      )
    ),
    // 📌 Lv 줄 — 레벨업 막대보다 글자가 높아 아래 스킨 장식(크림슨 산 · 새로운 세계 구름)에 닿지 않게 bottom 58
    level > 0
      ? k.box(
          { position: "absolute", left: 88, right: 88, bottom: 58, height: 40, alignItems: "center" },
          k.box({ flexGrow: 1, height: 2, backgroundColor: W(0.1) }),
          k.box({ marginLeft: 28, fontSize: 30, fontWeight: 900, color: W(0.8), whiteSpace: "nowrap" }, `Lv.${num(level)}`),
          k.box({ marginLeft: 12, marginRight: 28, fontSize: 30, fontWeight: 700, color: W(0.45), whiteSpace: "nowrap" }, "달성 보상"),
          k.box({ flexGrow: 1, height: 2, backgroundColor: W(0.1) })
        )
      : null
  );
}

// 프로필(/레벨) — 내 정보의 잉크 헤더 게임 프로필. 사진 링 + 엠블럼 · 이름 · 등급, 오른쪽 큰 LEVEL,
//   아래 칸: 서버 순위(있을 때만 — #n 옆에 '상위 n%') · 현재 XP · 다음 레벨까지, 맨 아래 막대(Lv.n → Lv.n+1)
//   📌 배지(2026-12-25 운영자 「디코 레벨 카드에서는 등급 아래에 넣으면」) — d.badges 앞에서 셋까지 64px 한 줄. 없으면 줄이 없어 예전 카드 그대로
function profileCard(k, kind, d, text, art) {
  const pins = (Array.isArray(d.badges) ? d.badges : []).filter(Boolean).slice(0, 3);
  const level = Math.max(1, int(d.level));
  const ti = cardTierIndex(level);
  const t = CARD_TIERS[ti];
  const tc = mix(t.c, 0.22, true);
  const raw = text(d.name);
  const hasRank = int(d.rank) > 0;
  const maxed = level >= CARD_MAX_LEVEL;
  const pct = maxed ? 1 : d.progress;
  const RING = 236;
  if (k.relic && !k.relicGif) k.relicArt = relicCardSvgs(k.relic, RELIC_GEO.cmdLevel, pct, 1200, 630);
  // 테두리를 끼면 링 · 배지 없이 사진이 링 자리를 채운다(frameFit — 최대 220). 테두리 위 끝은 카드 위 14 아래, 아래 끝은 구분선(350) 위 342 까지.
  //   옆은 카드 왼쪽 16 까지 넘쳐도 되고(사진 가운데를 그만큼 안쪽으로), 이름은 테두리 오른쪽 끝에서 32 떨어진다 — 이름 칸 폭(nameW)도 그만큼
  const avFrame = k.relic ? null : frameArtOf(d.frame); // (frame 은 카드 바탕 함수 이름이라 avFrame) · 유물이면 테두리 없음
  const fit = avFrame ? frameFit(d.frame, { maxD: 220, top: 14, bottom: 342, cy: 58 + RING / 2 }) : null;
  const fcx = fit ? Math.max(fit.D / 2, fit.side - 56) : 0; // 사진 가운데(칸 왼쪽 기준)
  const fW = fit ? Math.ceil(fcx + Math.max(fit.D / 2, fit.side)) : 0; // 사진 칸 폭 = 테두리 오른쪽 끝까지
  const avW = fit ? fW + 32 : RING + 48;
  const INNER = 1200 - 144;
  const cells = [
    // 상위 % — 레벨 페이지 프로필과 같은 식(올림, 최소 1%)
    hasRank ? { l: "서버 순위", v: `#${num(d.rank)}`, sub: int(d.total) > 0 ? `상위 ${Math.max(1, Math.ceil((int(d.rank) / int(d.total)) * 100))}%` : "" } : null,
    { l: "현재 XP", v: num(d.xp), sub: "" },
    maxed ? { l: "다음 레벨까지", v: "MAX", sub: "" } : { l: "다음 레벨까지", v: num(d.need), sub: "XP" },
  ].filter(Boolean);
  const cellW = Math.floor(INNER / cells.length);
  // 📌 칸마다 숫자 크기가 다르면 줄이 들쭉날쭉하다 — 가장 긴 값에 맞춘 한 크기로 쓴다(뒤 작은 글자 폭 · 칸 여백을 뺀다)
  const valSize = Math.min(...cells.map((c, i) => fitSize(c.v, cellW - (i ? 36 : 0) - 40 - (c.sub ? c.sub.length * 17 + 12 : 0), 64, -1)));
  const LV = 150;
  const lvSize = fitSize(num(level), 330, LV, -5);
  // 이름 칸 폭 — 사진 · 오른쪽 LEVEL 숫자(또는 LEVEL 글자)를 뺀 나머지. 이름은 58 → 40 까지 줄여 보고 그래도 길면 말줄임
  const nameW = INNER - avW - 32 - Math.max(150, Math.ceil(lvSize * emWidth(num(level)) - 5 * num(level).length));
  // 📌 등급 줄 — 그랜드마스터처럼 긴 등급은 세 자리 레벨 숫자에 닿는다(2026-10-11 운영자 "Lv 705"). 이름 칸 폭(nameW — 숫자와 32 띄운 자리)에 안 들어가면
  //    등급 · 영문 · 사이를 같은 비율로 줄인다(0.8 배까지). 그래도 넘치면(넓은 테두리) 영문을 빼고 한글만 맞춘다. 들어가는 등급은 그대로(42 · 26)
  const tierFull = 42 * emWidth(t.name) + 14 + 26 * emWidth(t.en) + 5 * Array.from(t.en).length;
  const tierS = Math.min(1, nameW / tierFull);
  const tierEn = tierS >= 0.8;
  const tS = tierEn ? tierS : Math.min(1, nameW / (42 * emWidth(t.name)));
  return frame(
    k,
    kind,
    t.c,
    k.box(
      { position: "absolute", left: 72, right: 72, top: 58, alignItems: "center" },
      fit
        ? k.box(
            { position: "relative", width: fW, height: RING, flexShrink: 0 },
            k.box(
              { position: "absolute", left: Math.round(fcx - fit.D / 2), top: Math.round(RING / 2 - fit.D / 2 + (fit.y - (58 + RING / 2))) },
              ringAvatar(k, { size: fit.D, stroke: 13, gap: 13, pct, color: t.c, avatar: d.avatar, name: raw, frame: avFrame })
            )
          )
        : k.relic
          ? ringAvatar(k, { size: RING, stroke: 13, gap: 13, pct, color: t.c, avatar: d.avatar, name: raw, bare: true })
          : ringAvatar(k, { size: RING, stroke: 13, gap: 13, pct, color: t.c, avatar: d.avatar, name: raw, badge: emblemBadge(k, RING, ti, 68) }),
      k.box(
        { flexDirection: "column", marginLeft: avFrame ? 32 : 48, flexGrow: 1, flexShrink: 1, minWidth: 0 },
        k.line(raw || "이름 없음", { fontSize: fitSize(raw || "이름 없음", nameW, 58, -1, 40), fontWeight: 900, letterSpacing: -1, color: "#ffffff" }),
        k.box(
          { alignItems: "center", marginTop: 16 },
          k.box({ fontSize: Math.floor(42 * tS), fontWeight: 900, color: tc, whiteSpace: "nowrap" }, t.name),
          tierEn
            ? k.box({ fontSize: Math.floor(26 * tS), fontWeight: 700, color: W(0.5), letterSpacing: Math.round(5 * tS), marginLeft: Math.round(14 * tS), marginTop: Math.round(4 * tS), whiteSpace: "nowrap" }, t.en)
            : null
        ),
        pins.length
          ? k.box({ alignItems: "center", marginTop: 14 }, pins.map((b, i) => k.box({ width: 64, height: 64, marginLeft: i ? 12 : 0, flexShrink: 0 }, itemIconEl(k, b, 64, text, art))))
          : null
      ),
      k.box(
        { flexDirection: "column", alignItems: "flex-end", marginLeft: 32, flexShrink: 0 },
        k.box({ fontSize: 26, fontWeight: 900, letterSpacing: 8, color: W(0.42), marginRight: -4 }, "LEVEL"),
        k.box({ fontSize: lvSize, fontWeight: 900, lineHeight: 0.84, letterSpacing: -5, marginTop: 16 }, num(level))
      )
    ),
    k.box(
      { position: "absolute", left: 72, right: 72, top: 350, borderTop: `2px solid ${W(0.1)}` },
      cells.map((c, i) =>
        k.box(
          {
            width: cellW,
            flexDirection: "column",
            paddingTop: 26,
            paddingLeft: i === 0 ? 0 : 36,
            borderLeft: i === 0 ? "none" : `2px solid ${W(0.1)}`,
          },
          k.box({ fontSize: 28, fontWeight: 700, color: W(0.45) }, c.l),
          k.box(
            { alignItems: "flex-end", marginTop: 12 },
            k.box({ fontSize: valSize, fontWeight: 900, letterSpacing: -1, lineHeight: 1 }, c.v),
            c.sub ? k.box({ fontSize: 28, fontWeight: 700, color: W(0.5), marginLeft: 12, marginBottom: 2 }, c.sub) : null
          )
        )
      )
    ),
    // 막대 — 양끝에 지금 · 다음 레벨. 양쪽 글자 칸 폭을 고정해 막대 길이가 레벨 자릿수에 흔들리지 않게
    k.box(
      { position: "absolute", left: 72, right: 72, bottom: 54, alignItems: "center" },
      k.box({ width: 140, fontSize: 28, fontWeight: 900, color: W(0.75) }, `Lv.${num(level)}`),
      k.box({ width: INNER - 280 }, k.relic ? null : ghostBarOn(k) ? ghostBar(k, pct, INNER - 280) : cloverBarOn(k) ? cloverBar(k, pct, INNER - 280) : ecBarOn(k) ? ecBar(k, pct, INNER - 280) : bar(k, pct, 16, ACCENT)),
      k.box({ width: 140, justifyContent: "flex-end", fontSize: 28, fontWeight: 900, color: W(0.4) }, maxed ? "MAX" : `Lv.${num(level + 1)}`)
    )
  );
}

// 출석 — 출석 완료 표시 · +받은 XP 크게 · 연속 보너스 한 줄 · 7칸 도장(이번 주기 진행) · 최고 연속 · 누적 출석
function attendCard(k, kind, d, text) {
  const raw = text(d.name);
  const streak = Math.max(0, int(d.streak));
  const today = streak > 0 ? ((streak - 1) % 7) + 1 : 0; // 이번 주기에서 오늘이 몇 번째 칸인지
  const amount = `+${num(d.amount)}`;
  const STAMP = 72;
  // 유물을 입으면(봇) 알약 · 도장이 유물 색, 사진은 유물 고리 자리에 맞춰 크게
  const RC = k.relicColors || null, AC = RC ? RC.p3 : ACCENT, ON = RC ? "#0a0812" : "#ffffff";
  const dim = W(k.scene ? 0.8 : 0.5); // 이름표 · 단위 — 카드 배경을 꼈으면 더 밝게(그림 위에서 읽히게)
  // 📌 2026-12-28 운영자 "1안" — 큰 숫자 바로 아래 한 줄에 오늘 같이 받은 것(패스 XP · 연속 보너스), 맨 아래 도장과 기록 세 칸. 색 글자 · 테두리 알약 · 세로선 없음
  //    연속 보너스 글(attend.js streakBonusText 「연속 5일 보너스 +3,000 XP · 빙옥 +5」)은 이름과 값으로 갈라 적는다
  const bonus = text(d.streakBonus);
  const cut = bonus.search(/\+|빙옥/);
  const got = [
    int(d.passXp) > 0 ? { l: "패스 XP", v: `+${num(d.passXp)}` } : null,
    bonus ? (cut > 0 ? { l: bonus.slice(0, cut).trim(), v: bonus.slice(cut).replace(/빙옥 (\+[\d,]+)/, "$1 빙옥").replace(" · ", ", ") } : { l: "", v: bonus }) : null,
  ].filter(Boolean);
  const stats = [
    { l: "연속", v: num(streak) },
    { l: "최고 연속", v: num(d.bestStreak) },
    { l: "누적 출석", v: num(d.attendCount) },
  ];
  const statSize = Math.min(...stats.map((c) => fitSize(c.v, 92, 56, -1))); // 세 칸 같은 크기 — 네 자리(1,234)도 도장과 안 겹치게
  // 📌 출석은 등급과 상관없는 일 — 빛은 강조색 하나. 세 줄(위 · 가운데 · 아래)을 위아래로 벌려 둘째 줄이 없어도 가운데가 비지 않게
  return frame(
    k,
    kind,
    ACCENT,
    k.box(
      { position: "absolute", left: 72, right: 72, top: RC ? 62 : 56, bottom: 56, flexDirection: "column", justifyContent: "space-between" },
      // 윗줄 — 사진 · 이름 · 출석 완료
      k.box(
        { alignItems: "center" },
        RC ? k.box({ marginLeft: 24 }, avatarEl(k, d.avatar, 116, raw)) : avatarEl(k, d.avatar, 84, raw),
        k.line(raw || "이름 없음", { marginLeft: RC ? 60 : 26, marginRight: 24, fontSize: RC ? 48 : 40, fontWeight: 900, color: "#ffffff", flexShrink: 1, minWidth: 0 }),
        k.box(
          { marginLeft: "auto", height: 60, paddingLeft: 20, paddingRight: 26, borderRadius: 30, backgroundColor: AC, alignItems: "center", flexShrink: 0 },
          k.img(svgUri(checkSvg(ON)), 34, 34, { marginRight: 10 }),
          k.box({ fontSize: 28, fontWeight: 900, color: ON, whiteSpace: "nowrap" }, "출석 완료")
        )
      ),
      // 가운데 — 받은 XP, 그 아래 패스 XP(시즌 3부터) · 연속 보너스
      k.box(
        { flexDirection: "column", alignItems: "flex-start", marginTop: RC ? 34 : 0 },
        k.box(
          { alignItems: "flex-end" },
          k.box({ fontSize: fitSize(amount, 860, RC ? 132 : 150, -4), fontWeight: 900, lineHeight: 0.84, letterSpacing: -4 }, amount),
          k.box({ fontSize: 52, fontWeight: 900, color: dim, marginLeft: 10, marginBottom: 2 }, "XP")
        ),
        got.length
          ? k.box(
              { marginTop: 40 },
              got.map((g, i) =>
                k.box(
                  { alignItems: "flex-end", marginLeft: i ? 48 : 0 },
                  g.l ? k.box({ fontSize: 28, fontWeight: 700, color: dim, marginRight: 12, marginBottom: 2, whiteSpace: "nowrap" }, g.l) : null,
                  k.box({ fontSize: 38, fontWeight: 900, lineHeight: 1, letterSpacing: -1, whiteSpace: "nowrap" }, g.v)
                )
              )
            )
          : null
      ),
      // 아랫줄 — 7칸 도장 · 연속 · 최고 연속 · 누적 출석
      k.box(
        { alignItems: "flex-end" },
        k.box(
          {},
          [1, 2, 3, 4, 5, 6, 7].map((n) => {
            const done = n <= today;
            const isToday = n === today;
            return k.box(
              {
                width: STAMP,
                height: STAMP,
                borderRadius: STAMP / 2,
                marginRight: n < 7 ? 10 : 0,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: done ? (isToday ? AC : rgba(AC, 0.3)) : k.scene ? "rgba(0,0,0,0.35)" : W(0.05),
                fontSize: 28,
                fontWeight: 900,
                color: W(k.scene ? 0.6 : 0.35),
              },
              done ? k.img(svgUri(checkSvg(isToday ? ON : W(0.85))), 40, 40) : String(n)
            );
          })
        ),
        k.box(
          { marginLeft: "auto" },
          stats.map((c, i) =>
            k.box(
              { flexDirection: "column", marginLeft: i ? 50 : 0 },
              k.box({ fontSize: 28, fontWeight: 700, color: dim, whiteSpace: "nowrap" }, c.l),
              k.box(
                { alignItems: "flex-end", marginTop: 10 },
                k.box({ fontSize: statSize, fontWeight: 900, lineHeight: 1, letterSpacing: -1 }, c.v),
                k.box({ fontSize: 28, fontWeight: 700, color: dim, marginLeft: 6, marginBottom: statSize >= 50 ? 4 : 1 }, "일")
              )
            )
          )
        )
      )
    )
  );
}

// 시즌 RANKER — SEASON n · 이름, RANKER, 1 · 2 · 3위 포디움(1위 가운데 높게) — 사진 · 이름 · XP
const MEDAL = ["#d4a531", "#a9b4bf", "#b8794a"];
function rankerCard(k, kind, d, text) {
  const { height } = CARD_SIZE[kind];
  const top = Array.isArray(d.top) ? d.top.slice(0, 3) : [];
  const season = int(d.season);
  const seasonName = text(d.seasonName);
  const COL = 340;
  const order = [1, 0, 2]; // 2위 · 1위 · 3위
  const podium = (i) => {
    const p = top[i];
    const first = i === 0;
    const av = first ? 160 : 124;
    const ring = av + 24;
    const color = MEDAL[i];
    const raw = p ? text(p.name) : "";
    const label = p ? raw || "이름 없음" : "—";
    const block = [132, 92, 60][i];
    return k.box(
      { width: COL, flexDirection: "column", alignItems: "center", marginLeft: first ? 20 : 0, marginRight: first ? 20 : 0 },
      k.box(
        { position: "relative", width: ring, height: ring },
        k.box({ position: "absolute", left: 0, top: 0, width: ring, height: ring, borderRadius: ring / 2, border: `6px solid ${p ? color : W(0.14)}` }),
        k.box({ position: "absolute", left: 12, top: 12 }, p ? avatarEl(k, p.avatar, av, raw) : k.box({ width: av, height: av, borderRadius: av / 2, backgroundColor: W(0.05) })),
        k.box(
          {
            position: "absolute",
            left: ring / 2 - 29,
            top: ring - 38,
            width: 58,
            height: 58,
            borderRadius: 29,
            backgroundColor: p ? color : "#2a2a2a",
            border: `5px solid ${INK}`,
            alignItems: "center",
            justifyContent: "center",
            fontSize: 28,
            fontWeight: 900,
            color: p ? INK : W(0.4),
          },
          String(i + 1)
        )
      ),
      k.line(label, { marginTop: 30, maxWidth: COL - 24, fontSize: fitSize(label, COL - 24, first ? 40 : 34, 0, 28), fontWeight: 900, color: p ? "#ffffff" : W(0.3) }),
      k.box({ marginTop: 6, height: 36, fontSize: first ? 30 : 28, fontWeight: 700, color: W(0.55), alignItems: "center" }, p ? `${num(p.xp)} XP` : ""),
      k.box({
        marginTop: 20,
        width: "100%",
        height: block,
        borderTop: `4px solid ${p ? color : W(0.14)}`,
        backgroundImage: `linear-gradient(180deg, ${rgba(p ? color : "#ffffff", p ? 0.3 : 0.05)} 0%, ${rgba(p ? color : "#ffffff", 0)} 100%)`,
      })
    );
  };
  return frame(
    k,
    kind,
    MEDAL[0],
    k.box(
      { position: "absolute", left: 0, right: 0, top: 44, flexDirection: "column", alignItems: "center" },
      k.box(
        { maxWidth: 1056, alignItems: "center", fontSize: 28, fontWeight: 900, color: W(0.55), whiteSpace: "nowrap" },
        k.box({ letterSpacing: 6, flexShrink: 0 }, `SEASON ${season}`),
        seasonName ? k.line(`· ${seasonName}`, { marginLeft: 8, color: W(0.5), letterSpacing: 1, minWidth: 0, flexShrink: 1 }) : null
      ),
      k.box({ marginTop: 2, fontSize: 88, fontWeight: 900, letterSpacing: 18, marginRight: -9, lineHeight: 1.05 }, "RANKER")
    ),
    k.box({ position: "absolute", left: 0, right: 0, bottom: 0, height: height - 196, justifyContent: "center", alignItems: "flex-end" }, order.map(podium))
  );
}

// /랭크 — 서버 순위표. 머리(SEASON n · 이름 / 순위 / 전체 인원) → 1~10위 줄(순위 · 사진 · 이름 · 등급 문장 + Lv · 그 기준 값)
//   📌 2026-10-18 기준(d.period) — 큰 제목(서버 순위 · 누적 순위 · 이번 달 순위 · 음성 시간 순위)과 값 칸(XP 숫자 · 음성은 「12시간 30분」)만 바뀐다
//   → 구분선 → 맨 아래 '나' 줄(10위 안이면 위 목록의 내 줄도 옅게 칠한다). 1~3위 순위 숫자는 RANKER 메달 색
// 📌 순위표 줄의 테두리 여백 — 사진(줄 40 · 내 줄 48) 가운데에서 테두리 위 · 아래 끝이 줄 밖으로 나가는 만큼 { t, b } (테두리 없으면 0)
function rankFrameGap(p, big) {
  const key = p && typeof p.frame === "string" ? p.frame : "";
  if (!frameArtOf(key)) return { t: 0, b: 0 };
  const size = big ? 48 : 40, h = big ? 72 : 56;
  const r = FRAME_REACH[key];
  return { t: Math.max(0, Math.ceil(r[0] * FRAME_CELL * size - h / 2)), b: Math.max(0, Math.ceil(r[1] * FRAME_CELL * size - h / 2)) };
}
// 테두리 낀 줄이 늘린 카드 높이(cardSizeOf)
function rankExtra(d) {
  const top = Array.isArray(d?.top) ? d.top.slice(0, 10) : [];
  const me = d?.me && int(d.me.rank) > 0 ? d.me : null;
  let add = 0;
  for (const p of top) { const g = rankFrameGap(p, false); add += g.t + g.b; }
  if (me) { const g = rankFrameGap(me, true); add += g.t + g.b; }
  return add;
}
function rankBoardCard(k, kind, d, text) {
  const period = rankPeriodOf(d.period);
  const voice = period.v === "voice";
  const attend = isAttendPeriod(period.v); // 출석 — 값 칸 「85일」(2026-12-25)
  const top = Array.isArray(d.top) ? d.top.slice(0, 10) : [];
  const me = d.me && int(d.me.rank) > 0 ? d.me : null;
  const season = int(d.season);
  const seasonName = text(d.seasonName);
  const INNER = 1200 - 144;
  const ROW = 56;
  const NUM_W = 76;
  const AV = 40;
  const LV_W = 168;
  const XP_W = 250;
  const nameW = INNER - NUM_W - AV - 20 - LV_W - XP_W - 16;
  const ME_PILL = 76; // '나' 알약 자리(알약 + 사이)
  const row = (p, i, mine, big) => {
    const rank = int(p.rank) || i + 1;
    const raw = text(p.name);
    const label = raw || "이름 없음";
    const level = Math.max(1, int(p.level));
    const ti = cardTierIndex(level);
    const medal = rank <= 3 ? MEDAL[rank - 1] : null;
    const h = big ? 72 : ROW;
    // 📌 '나' 줄은 앞에 알약(ME_PILL)이 붙어 그만큼 좁다 — 이름 칸에서 빼서 레벨 · XP 가 위 줄들과 같은 자리에 오게(2026-12-25)
    const rowW = big ? INNER - ME_PILL : INNER + 32;
    // 테두리 — 낀 사람 줄만: 위 · 아래로 넘치는 만큼 줄을 띄우고, 옆으로 넘치는 만큼 이름을 민다
    const art = frameArtOf(typeof p.frame === "string" ? p.frame : "");
    const gap = rankFrameGap(p, big);
    const avSize = big ? 48 : AV;
    const push = art ? Math.max(0, Math.ceil(FRAME_REACH[p.frame][2] * FRAME_CELL * avSize - avSize / 2) - 14) : 0;
    const rankText = big ? `#${num(rank)}` : String(rank);
    const numW = big ? Math.max(NUM_W, Math.ceil(emWidth(rankText) * 34) + 14) : NUM_W; // 순위가 세 자리 이상이어도 사진에 닿지 않게
    const nW = (big ? nameW - ME_PILL - (numW - NUM_W) - (avSize - AV) : nameW) - push;
    // '나' 줄 이름이 한 줄에 안 들면 두 줄로 나눈다(말줄임 없음) — 가운데에 가까운 띄어쓰기에서, 없으면 글자 가운데에서
    let two = null;
    if (big && emWidth(label) * 24 > nW) {
      const chars = Array.from(label), half = Math.ceil(chars.length / 2);
      const at = chars.reduce((b, c, j) => (c === " " && Math.abs(j - half) < Math.abs(b - half) ? j : b), -99);
      const cut = at > chars.length / 4 && at < (chars.length * 3) / 4 ? at : half;
      two = [chars.slice(0, cut).join(""), chars.slice(cut).join("").trim()];
    }
    return k.box(
      {
        width: rowW,
        height: h,
        alignItems: "center",
        paddingLeft: big ? 0 : 16,
        paddingRight: big ? 0 : 16,
        marginLeft: big ? 0 : -16,
        marginTop: gap.t,
        marginBottom: gap.b,
        borderRadius: 14,
        backgroundColor: mine && !big ? W(0.06) : "transparent",
      },
      k.box(
        { width: numW, flexShrink: 0, fontSize: big ? 34 : 30, fontWeight: 900, color: medal || (mine ? "#ffffff" : W(0.5)), letterSpacing: -1 },
        rankText
      ),
      art ? framedSmallAvatar(k, p.avatar, avSize, raw, art) : avatarEl(k, p.avatar, avSize, raw),
      two
        ? k.box(
            { width: nW, marginLeft: 20 + push, flexDirection: "column", lineHeight: 1.2, whiteSpace: "nowrap", fontSize: Math.min(26, fitSize(two[0], nW, 26, 0, 16), fitSize(two[1], nW, 26, 0, 16)), fontWeight: 900, color: "#ffffff" },
            two.map((t) => k.box({}, t))
          )
        : k.line(label, { width: nW, marginLeft: 20 + push, fontSize: fitSize(label, nW, big ? 34 : 30, 0, 24), fontWeight: mine ? 900 : 700, color: mine ? "#ffffff" : W(0.85) }),
      k.box(
        { width: LV_W, alignItems: "center", justifyContent: "flex-end" },
        k.img(svgUri(emblemSvg(ti, 30)), 30, 30),
        k.box({ marginLeft: 10, fontSize: 26, fontWeight: 700, color: W(0.6), whiteSpace: "nowrap" }, `Lv.${num(level)}`)
      ),
      k.box(
        { width: XP_W, justifyContent: "flex-end", alignItems: "flex-end", whiteSpace: "nowrap" },
        k.box({ fontSize: big ? 32 : 28, fontWeight: 900, letterSpacing: -0.5, color: mine ? "#ffffff" : W(0.9) }, voice ? voiceTimeText(p.voiceSeconds) : attend ? `${num(p.days)}일` : num(p.xp)),
        voice || attend ? null : k.box({ fontSize: 22, fontWeight: 700, color: W(0.45), marginLeft: 8, marginBottom: 2 }, "XP")
      )
    );
  };
  return frame(
    k,
    kind,
    MEDAL[0],
    k.box(
      { position: "absolute", left: 72, right: 72, top: 56, alignItems: "flex-end", justifyContent: "space-between" },
      k.box(
        { flexDirection: "column", minWidth: 0, flexShrink: 1 },
        season
          ? k.box(
              { alignItems: "center", fontSize: 26, fontWeight: 900, color: W(0.5), whiteSpace: "nowrap" },
              k.box({ letterSpacing: 6, flexShrink: 0 }, `SEASON ${season}`),
              seasonName ? k.line(`· ${seasonName}`, { marginLeft: 8, letterSpacing: 1, minWidth: 0, flexShrink: 1 }) : null
            )
          : null,
        k.box({ marginTop: 6, fontSize: 64, fontWeight: 900, letterSpacing: -1, lineHeight: 1.05 }, period.title)
      ),
      int(d.total) > 0
        ? k.box({ fontSize: 30, fontWeight: 700, color: W(0.5), marginBottom: 8, whiteSpace: "nowrap", flexShrink: 0 }, `${num(d.total)}명`)
        : null
    ),
    k.box(
      { position: "absolute", left: 72, right: 72, top: 200, flexDirection: "column" },
      top.length
        ? top.map((p, i) => row(p, i, !!me && int(p.rank || i + 1) === int(me.rank), false))
        : k.box({ height: ROW, alignItems: "center", fontSize: 30, fontWeight: 700, color: W(0.4) }, "아직 순위가 없습니다")
    ),
    me
      ? k.box(
          { position: "absolute", left: 72, right: 72, bottom: 44, flexDirection: "column", borderTop: `2px solid ${W(0.1)}`, paddingTop: 18 },
          k.box(
            { alignItems: "center" },
            k.box(
              { width: ME_PILL, flexShrink: 0 },
              k.box({ height: 36, paddingLeft: 16, paddingRight: 16, borderRadius: 18, backgroundColor: ACCENT, alignItems: "center", fontSize: 22, fontWeight: 900, color: "#ffffff", flexShrink: 0 }, "나")
            ),
            row(me, 0, true, true)
          )
        )
      : null
  );
}

// ── 아이템 · 보상 아이콘 (/인벤토리 · /시즌패스) ──
// 📌 선 아이콘(24×24 · 선 1.7) — app/components/ItemIcon.tsx 의 SHAPES(프리셋 "svg:<키>") 사본 + 카드 전용 몇 개(shieldCheck · crownFill · clock).
//    ItemIcon.tsx(· Icons.tsx ICON_PATHS)의 프리셋 그림을 고치거나 늘리면 여기도 같이 고칠 것 — 여기 없는 키는 유형 기본 모양으로 그린다.
//    fill: 채움형 · f: 연하게(28%) 채우는 면 · dash: 마지막 선 점선
const GLYPHS = {
  bolt: { d: ["M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z"] },
  shield: { fill: true, d: ["M12 2.6 20 5.4V12c0 4.6-3.4 7.6-8 9.2C7.4 19.6 4 16.6 4 12V5.4Z"] },
  key: { d: ["M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z"] },
  cube: { d: ["M12 3.2 20 7.6v8.8L12 20.8 4 16.4V7.6Z", "M4 7.6 12 12l8-4.4M12 12v8.8"], f: ["M4 7.6 12 3.2 20 7.6 12 12Z"] },
  box: { d: ["M4 10.5V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v2.5", "M3.5 10.5h17v8.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5Z", "M10.5 10.5V14h3v-3.5"], f: ["M4 10.5V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v2.5Z"] },
  medal: { d: ["M12 9a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z", "M8.5 9 6.5 3h11l-2 6"] },
  star: { d: ["M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.562.562 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"] },
  crown: { d: ["M4.5 18.5h15", "M4.5 18.5 3.2 7.5l4.9 3.6L12 5l3.9 6.1 4.9-3.6-1.3 11Z"] },
  gem: { d: ["M7 4h10l4 5.2L12 20 3 9.2Z", "M3 9.2h18", "M9.5 9.2 12 20l2.5-10.8"] },
  flame: { d: ["M15.362 5.214A8.252 8.252 0 0112 21 8.25 8.25 0 016.038 7.048 8.287 8.287 0 009 9.6a8.983 8.983 0 013.361-6.867 8.21 8.21 0 003 2.48z M12 18a3.75 3.75 0 00.495-7.467 5.99 5.99 0 00-1.925 3.546 5.974 5.974 0 01-2.133-1A3.75 3.75 0 0012 18z"] },
  bell: { d: ["M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"] },
  ribbon: { d: ["M7 3h10v11l-5-3-5 3Z", "M9 16.5 7 21l5-2.6L17 21l-2-4.5"] },
  ticket: { d: ["M3.5 9V7.5A1.5 1.5 0 0 1 5 6h14a1.5 1.5 0 0 1 1.5 1.5V9a3 3 0 0 0 0 6v1.5A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5V15a3 3 0 0 0 0-6Z", "M14.5 6.5v11"], dash: "2 2" },
  gift: { d: ["M21 11.25v8.25a1.5 1.5 0 01-1.5 1.5H5.25a1.5 1.5 0 01-1.5-1.5v-8.25M12 4.875A2.625 2.625 0 109.375 7.5H12m0-2.625V7.5m0-2.625A2.625 2.625 0 1114.625 7.5H12m0 0V21m-8.625-9.75h18c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125h-18c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z"] },
  music: { d: ["M9 9l10.5-3m0 6.553v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 11-.99-3.467l2.31-.66a2.25 2.25 0 001.632-2.163zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 01-.99-3.467l2.31-.66A2.25 2.25 0 009 15.553z"] },
  mic: { d: ["M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z"] },
  heart: { d: ["M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"] },
  snow: { d: ["M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9", "M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5"] },
  unlock: { d: ["M13.5 10.5V6.75a4.5 4.5 0 119 0v3.75M3.75 21.75h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H3.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"] },
  lock: { d: ["M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"] },
  badge: { d: ["M12 3.8A3.9 3.9 0 0 1 17.8 6.2A3.9 3.9 0 0 1 20.2 12A3.9 3.9 0 0 1 17.8 17.8A3.9 3.9 0 0 1 12 20.2A3.9 3.9 0 0 1 6.2 17.8A3.9 3.9 0 0 1 3.8 12A3.9 3.9 0 0 1 6.2 6.2A3.9 3.9 0 0 1 12 3.8Z", "M8.8 12.2l2.2 2.2 4.4-4.6"] },
  door: { d: ["M6 21V4h10v17", "M3 21h18", "M13 12v.8"] },
  eye: { d: ["M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z M15 12a3 3 0 11-6 0 3 3 0 016 0z"] },
  chat: { d: ["M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z"] },
  image: { d: ["M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"] },
  link: { d: ["M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244"] },
  pin: { d: ["M15 10.5a3 3 0 11-6 0 3 3 0 016 0z M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z"] },
  video: { d: ["M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z"] },
  speaker: { d: ["M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z"] },
  headset: { d: ["M4.5 14v-2a7.5 7.5 0 0 1 15 0v2", "M4.5 14H7v5H4.5ZM17 14h2.5v5H17Z", "M19.5 19a3 3 0 0 1-3 2.5H14"] },
  gear: { d: ["M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z", "M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"] },
  flag: { d: ["M3 3v1.5M3 21v-6m0 0l2.77-.693a9 9 0 016.208.682l.108.054a9 9 0 006.086.71l3.114-.732a48.524 48.524 0 01-.005-10.499l-3.11.732a9 9 0 01-6.085-.711l-.108-.054a9 9 0 00-6.208-.682L3 4.5M3 15V4.5"] },
  sparkles: { d: ["M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z"] },
  clock: { d: ["M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"] },
  hand: { d: ["M7 11.5V6.5a1.5 1.5 0 0 1 3 0V11", "M10 11V4.5a1.5 1.5 0 0 1 3 0V11", "M13 11V5.5a1.5 1.5 0 0 1 3 0v6", "M16 11.5V8a1.5 1.5 0 0 1 3 0v6.5a6.5 6.5 0 0 1-6.5 6.5H11a6 6 0 0 1-4.9-2.5L3.8 15a1.6 1.6 0 0 1 2.5-2L7 14"] },
  // ── 카드 전용 ──
  shieldCheck: { d: ["M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"] },
  crownFill: { fill: true, d: ["M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z"] }, // 시즌 패스 프리미엄 왕관(사이트 패스 창 CROWN)
};
function glyphSvg(name, color, size, sw = 1.7) {
  const g = GLYPHS[name] || GLYPHS.cube;
  if (g.fill) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}">${g.d.map((p) => `<path d="${p}" fill="${color}"/>`).join("")}</svg>`;
  const faces = (g.f || []).map((p) => `<path d="${p}" fill="${color}" fill-opacity="0.28" stroke="none"/>`).join("");
  const lines = g.d.map((p, i) => `<path d="${p}"${g.dash && i === g.d.length - 1 ? ` stroke-dasharray="${g.dash}"` : ""}/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${faces}${lines}</svg>`;
}
const glyph = (k, name, color, size, style) => k.img(svgUri(glyphSvg(name, color, size)), size, size, { flexShrink: 0, ...style });

// 유형 기본 모양 · 색 — app/components/ItemIcon.tsx TYPE_DEFAULT · lib/items.js ITEM_TYPE_COLOR 와 같다
const TYPE_GLYPH = { role: "shield", perk: "key", item: "cube", cosmetic: "sparkles", physical: "box", level: "medal" };
const TYPE_COLOR = { role: "#e91e3f", perk: "#2f6fb0", item: "#3f9e93", cosmetic: "#8557b0", physical: "#131313" };
// 아이템 색 — 등록한 색 > 유형 기본색. 잉크 바탕이라 너무 어두우면(기프트카드 #131313 등) 밝은 회색 (app/components/Inventory.js invAccentOf 와 같은 기준)
function itemAccent(it) {
  const c = /^#[0-9a-f]{6}$/i.test(String(it?.color || "")) ? it.color : TYPE_COLOR[it?.type] || TYPE_COLOR.item;
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  const lum = (parseInt(m[1], 16) * 0.299 + parseInt(m[2], 16) * 0.587 + parseInt(m[3], 16) * 0.114) / 255;
  return lum < 0.18 ? "#d4d4d4" : c;
}

// 📌 아이템 아이콘 — 이미지(png · jpeg data URI) > 도트 그림("art:<키>" — art(키) → SVG 문자열, buildCard 의 opts.art) > 선 프리셋("svg:<키>")
//    > 짧은 글자 > 유형 기본 모양. app/components/ItemIcon.tsx 와 같은 순서. 이모지만인 아이콘 · 목록에 없는 키는 유형 기본 모양.
//    도트 그림은 16칸 그림이라 size 를 16 의 배수로 줘야 칸이 번지지 않는다. dim: 35%(지급 대기)
function itemIconEl(k, it, size, text, art, dim = false) {
  const style = { flexShrink: 0, ...(dim ? { opacity: 0.35 } : null) };
  const icon = String(it?.icon || "");
  if (typeof it?.image === "string" && /^data:image\/(png|jpeg);base64,/i.test(it.image)) {
    return k.img(it.image, size, size, { ...style, borderRadius: Math.max(6, Math.round(size * 0.28)), objectFit: "cover" });
  }
  const ak = icon.startsWith("art:") ? icon.slice(4) : "";
  const svg = ak && typeof art === "function" ? art(ak) : "";
  if (svg) return k.img(svgUri(svg), size, size, style);
  const color = itemAccent(it);
  const pk = icon.startsWith("svg:") ? icon.slice(4) : "";
  if (pk && GLYPHS[pk]) return glyph(k, pk, color, size, style);
  const t = icon && !/^(art|svg):/.test(icon) ? text(icon) : "";
  if (t) {
    return k.box(
      { ...style, width: size, height: size, alignItems: "center", justifyContent: "center", overflow: "hidden", whiteSpace: "nowrap", fontSize: fitSize(t, size, Math.round(size * 0.6)), fontWeight: 900, color },
      t
    );
  }
  return glyph(k, TYPE_GLYPH[it?.type] || "cube", color, size, style);
}

// 남은 시간 → "3일 5시간" · "5시간" · "12분"
const leftText = (ms) => {
  const m = Math.max(1, Math.floor((Number(ms) || 0) / 60000));
  if (m >= 1440) {
    const dd = Math.floor(m / 1440);
    const hh = Math.floor((m % 1440) / 60);
    return hh ? `${dd}일 ${hh}시간` : `${dd}일`;
  }
  return m >= 60 ? `${Math.floor(m / 60)}시간` : `${m}분`;
};
// 큰 수 줄여 쓰기 — 1만 이상 "12.3만" · 100만 이상 "1234만" · 1억 이상 "1.2억"(내림 — 진행이 다 찬 것처럼 보이지 않게). 좁은 칸에서만
const shortNum = (v) => {
  const n = int(v);
  if (Math.abs(n) >= 1e8) return `${Math.floor(n / 1e7) / 10}억`;
  if (Math.abs(n) >= 1e6) return `${Math.floor(n / 1e4)}만`;
  if (Math.abs(n) >= 1e4) return `${Math.floor(n / 1e3) / 10}만`;
  return num(n);
};

// 칸 바탕 — 거의 불투명한 잉크 판 위에 옅은 결. 스킨 장식 · 격자가 칸 안으로 비쳐 글자를 흐리지 않게
const PANEL = "rgba(25,25,25,0.9)";
const panelBg = (a, b = a) => ({ backgroundColor: PANEL, backgroundImage: `linear-gradient(160deg, ${a} 0%, ${b} 100%)` });

// 새 카드 머리(/퀘스트 · /인벤토리 · /시즌패스) — 위 작은 줄(caption) + 큰 제목, 오른쪽 right(아래 맞춤). /랭크 머리와 같은 크기
function cardHead(k, caption, title, right) {
  return k.box(
    { position: "absolute", left: 72, right: 72, top: 56, alignItems: "flex-end", justifyContent: "space-between" },
    k.box(
      { flexDirection: "column", minWidth: 0, flexShrink: 1 },
      caption,
      k.box({ marginTop: caption ? 6 : 0, fontSize: 64, fontWeight: 900, letterSpacing: -1, lineHeight: 1.05, whiteSpace: "nowrap" }, title)
    ),
    right
  );
}
const nameCaption = (k, name) => (name ? k.line(name, { maxWidth: 620, fontSize: 28, fontWeight: 700, color: W(0.5) }) : null);
// 오른쪽 큰 숫자 + 단위 (머리 오른쪽)
const headStat = (k, value, unit, color = "#ffffff") =>
  k.box(
    { alignItems: "flex-end", flexShrink: 0, marginLeft: 32, marginBottom: 2 },
    k.box({ fontSize: 64, fontWeight: 900, letterSpacing: -1, lineHeight: 1, color }, value),
    k.box({ fontSize: 30, fontWeight: 700, color: W(0.5), marginLeft: 4, marginBottom: 4 }, unit)
  );

// /퀘스트 — 머리(이름 · 퀘스트 · 받을 보상 n개) → 일일 · 주간 · 월간 세 칸. 칸 머리에 받을 수 있는 수(빨간 알) · 초기화까지 남은 시간,
//   그 아래 줄 목록(상자 없이 가는 선으로 나눔). 한 줄 = 왼쪽(이름 · 얇은 막대 · 진행/목표) · 오른쪽(보상 — 둘이면 XP 위 · 빙옥 아래, 하나면 가운데).
//   받을 수 있으면 이름 앞 빨간 점 · 보상 색, 끝났으면 초록 체크, 받은 줄은 흐리게. 칸마다 QUEST_SHOW 줄까지 — 넘으면 마지막 줄 "외 n개", 비었으면 "—".
//   상태 색은 사이트 퀘스트 목록(app/level)과 같은 말 — 받을 수 있으면 강조색, 끝났으면 초록. 카드 높이는 가장 긴 칸에 맞춘다(cardSizeOf)
export const QUEST_SHOW = 4;
const QUEST_TOP = 194; // 세 칸이 시작하는 높이
const QUEST_HEAD = 62; // 칸 머리 + 아래 여백
const QUEST_LINE = 2; // 목록 위 · 줄 사이 선
const QUEST_ROW = 96; // 퀘스트 한 줄(아래 선 포함)
const QUEST_SUB = 64; // "외 n개" · "—" 줄
const QUEST_BOTTOM = 56;
const QUEST_W = 336; // (1056 - 24 × 2) / 3
const GREEN = "#3ecf8e";
const XP_C = "#ff7d93"; // 보상 XP — 강조색을 잉크 위에서 읽히게 밝힌 것
const POINT_C = "#5ce0b2"; // 보상 빙옥 — 사이트 퀘스트 목록의 청록을 잉크 위에서 읽히게 밝힌 것
const PERIOD_LABEL = { daily: "일일", weekly: "주간", monthly: "월간" };
// 칸 하나의 목록 높이 — 비었으면 "—" 한 줄, QUEST_SHOW 를 넘으면 (QUEST_SHOW - 1)줄 + "외 n개"
const questListH = (n) => {
  const len = int(n);
  if (len <= 0) return QUEST_SUB;
  return len > QUEST_SHOW ? (QUEST_SHOW - 1) * QUEST_ROW + QUEST_SUB : len * QUEST_ROW;
};
// 가장 긴 칸의 목록 높이(위 선 포함)
const questListMax = (periods) => QUEST_LINE + Math.max(QUEST_SUB, ...periods.map((p) => questListH(Array.isArray(p?.quests) ? p.quests.length : 0)));
function questHeight(d) {
  const periods = Array.isArray(d?.periods) ? d.periods.slice(0, 3) : [];
  return QUEST_TOP + QUEST_HEAD + questListMax(periods) + QUEST_BOTTOM;
}

// 📌 줄 폭 — 칸 폭 336 = 왼쪽(막대 + PROG_GAP + 진행 PW) + RW_GAP + 보상 RW. 한 칸 안에서 RW · PW 를 같게 둬 막대 길이 · 글자 끝을 맞춘다.
//    보상은 shortNum("+1,500" · "+1.5만" · "+99.9만"), RW 는 그 칸에서 가장 긴 보상 폭(RW_MAX 까지 — 넘는 보상은 글자를 줄인다).
//    진행은 다 쓴 글("8,423/12,000분")이 남는 폭(막대 BAR_MIN 을 뺀 것)을 넘으면 줄여 쓰고("8,423/1.2만분"), 그래도 넘으면 글자를 줄인다(PROG_MIN 까지)
const RW_MAX = 140;
const RW_GAP = 14;
const RW_UNIT = 20; // 보상 단위(XP · 빙옥) 글자 크기
const rwSize = (n) => (n > 1 ? 24 : 26); // 보상 숫자 글자 크기 — 둘이면 조금 작게
const BAR_MIN = 56;
const PROG_GAP = 10;
const PROG_SIZE = 22;
const PROG_MIN = 16;
// 폭 어림 — emWidth 는 Black 실측보다 숫자가 2~3% 좁아 보상은 4% 넉넉히, "/" 는 기본값(0.9em)이 실측(0.4em)의 두 배라 따로 센다
const rwNumW = (t, size) => emWidth(t) * size * 1.04;
const rwW = (r, size) => rwNumW(r.t, size) + 4 + emWidth(r.u) * RW_UNIT;
const progW = (s, size = PROG_SIZE) => {
  const str = String(s);
  return (emWidth(str.replace(/\//g, "")) + 0.42 * (str.split("/").length - 1)) * size;
};
// 진행/목표 — 회 · 분은 단위까지, XP 는 1만 이상을 줄여 쓰고 단위는 뺀다. 회 · 분도 max 를 넘으면 1만 이상을 줄여 쓴다
function questProg(q, max = Infinity) {
  const target = Math.max(1, int(q.target));
  const cur = Math.min(target, Math.max(0, int(q.current)));
  if (q.metric === "xp") return `${shortNum(cur)}/${shortNum(target)}`;
  // unit — 퀘스트 계산이 정한 단위(사이트 lib/questKinds.js questUnit · 봇 views/quests.js 사본). 없으면 세는 방식으로
  const unit = q.unit && q.unit !== "XP" ? String(q.unit) : q.metric === "minute" ? "분" : "회";
  const full = `${num(cur)}/${num(target)}${unit}`;
  return progW(full) <= max ? full : `${shortNum(cur)}/${shortNum(target)}${unit}`;
}
// 보상 — 재화는 글자만. 0 이면 뺀다
const questRewards = (q) =>
  [
    int(q.rewardXp) > 0 ? { t: `+${shortNum(q.rewardXp)}`, u: "XP", c: XP_C } : null,
    int(q.rewardPoint) > 0 ? { t: `+${shortNum(q.rewardPoint)}`, u: "빙옥", c: POINT_C } : null,
  ].filter(Boolean);
// 한 칸의 폭 — rw: 보상 칸 · pw: 진행 글자 칸 · progs: 줄마다 진행 글
function questLayout(list) {
  const need = Math.max(
    Math.ceil(emWidth("—") * 26),
    ...list.map((q) => {
      const rs = questRewards(q);
      return Math.max(0, ...rs.map((r) => rwW(r, rwSize(rs.length))));
    })
  );
  const rw = Math.min(RW_MAX, Math.ceil(need));
  const progMax = QUEST_W - RW_GAP - rw - PROG_GAP - BAR_MIN;
  const progs = list.map((q) => questProg(q, progMax));
  const pw = Math.min(progMax, Math.ceil(Math.max(0, ...progs.map((s) => progW(s)))));
  return { rw, pw, progs };
}
function questRow(k, q, text, L, prog, last) {
  const target = Math.max(1, int(q.target));
  const cur = Math.min(target, Math.max(0, int(q.current)));
  const dim = !!q.claimed;
  const fin = !!(q.done || q.claimed);
  const rs = questRewards(q);
  const size = rwSize(rs.length);
  const unitW = (r) => emWidth(r.u) * RW_UNIT;
  // 칸보다 긴 보상 · 진행은 글자를 줄인다
  const rSize = (r) => (rwW(r, size) <= L.rw ? size : Math.max(16, Math.floor((L.rw - 4 - unitW(r)) / Math.max(rwNumW(r.t, 1), 0.1))));
  const pSize = progW(prog) <= L.pw ? PROG_SIZE : Math.max(PROG_MIN, Math.floor(L.pw / Math.max(progW(prog, 1), 0.1)));
  return k.box(
    { width: QUEST_W, height: QUEST_ROW, flexShrink: 0, alignItems: "center", borderBottom: last ? "none" : `${QUEST_LINE}px solid ${W(0.07)}` },
    // 왼쪽 — 이름(받을 수 있으면 빨간 점 · 끝났으면 초록 체크) · 막대 · 진행/목표
    k.box(
      { flexDirection: "column", width: QUEST_W - RW_GAP - L.rw, flexShrink: 0 },
      k.box(
        { alignItems: "center", height: 40 },
        q.claimable
          ? k.box({ width: 12, height: 12, borderRadius: 6, backgroundColor: ACCENT, marginRight: 10, flexShrink: 0 })
          : fin
            ? k.img(svgUri(checkSvg(dim ? rgba(GREEN, 0.6) : GREEN, 3.4)), 26, 26, { marginRight: 8, flexShrink: 0 })
            : null,
        k.line(text(q.name) || "퀘스트", { flexGrow: 1, flexShrink: 1, minWidth: 0, fontSize: 28, fontWeight: 900, color: dim ? W(0.4) : "#ffffff" })
      ),
      k.box(
        { alignItems: "center", height: 30 },
        k.box({ flexGrow: 1, flexShrink: 1, minWidth: 0 }, bar(k, cur / target, 6, fin ? (dim ? rgba(GREEN, 0.45) : GREEN) : ACCENT)),
        k.box({ width: L.pw, marginLeft: PROG_GAP, flexShrink: 0, justifyContent: "flex-end", fontSize: pSize, fontWeight: 700, color: W(dim ? 0.3 : 0.5), whiteSpace: "nowrap" }, prog)
      )
    ),
    // 오른쪽 — 보상. 받을 수 있는 줄만 보상 색
    k.box(
      { width: L.rw, marginLeft: RW_GAP, flexShrink: 0, flexDirection: "column", alignItems: "flex-end", justifyContent: "center" },
      rs.length
        ? rs.map((r) =>
            k.box(
              { alignItems: "flex-end", height: rs.length > 1 ? 32 : 36, whiteSpace: "nowrap" },
              k.box({ fontSize: rSize(r), fontWeight: 900, color: dim ? W(0.35) : q.claimable ? r.c : W(0.75) }, r.t),
              k.box({ fontSize: RW_UNIT, fontWeight: 700, color: W(dim ? 0.3 : 0.45), marginLeft: 4 }, r.u)
            )
          )
        : k.box({ fontSize: 26, fontWeight: 700, color: W(0.3) }, "—")
    )
  );
}
// 잉크 막 — 목록 자리(가로 72 ~ cw - 72, 세로 top ~ top + h)보다 VEIL_M 넓은 둥근 판을 흐려 가장자리를 번지게.
//   SVG 그림으로 그린다 — satori boxShadow 는 판 둘레에 밝은 실금이 남는다
const VEIL_M = 16;
const VEIL_B = 8; // 흐림 표준편차 — 판 밖 3배까지 번진다
function questVeil(k, cw, top, h) {
  const e = VEIL_B * 3;
  const w = cw - 72 * 2 + VEIL_M * 2;
  const vh = h + VEIL_M * 2;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w + e * 2}" height="${vh + e * 2}" viewBox="0 0 ${w + e * 2} ${vh + e * 2}">` +
    `<defs><filter id="v" x="0" y="0" width="${w + e * 2}" height="${vh + e * 2}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${VEIL_B}"/></filter></defs>` +
    `<rect x="${e}" y="${e}" width="${w}" height="${vh}" rx="24" fill="${k.scene?.bg || INK}" fill-opacity="0.9" filter="url(#v)"/></svg>`;
  return k.img(svgUri(svg), w + e * 2, vh + e * 2, { position: "absolute", left: 72 - VEIL_M - e, top: top - VEIL_M - e });
}
function questCard(k, kind, d, text) {
  const periods = (Array.isArray(d.periods) ? d.periods : []).slice(0, 3);
  const claimable = Math.max(0, int(d.claimable));
  const sub = (child) => k.box({ height: QUEST_SUB, flexShrink: 0, alignItems: "center", fontSize: 26, fontWeight: 700, color: W(0.4) }, child);
  const column = (p, i) => {
    const list = Array.isArray(p?.quests) ? p.quests : [];
    const over = list.length > QUEST_SHOW;
    const shown = list.slice(0, over ? QUEST_SHOW - 1 : QUEST_SHOW);
    const n = list.filter((q) => q?.claimable).length;
    const L = questLayout(shown);
    return k.box(
      { width: QUEST_W, flexDirection: "column", marginLeft: i ? 24 : 0 },
      // 칸 머리 — 이름 · (받을 수 있는 수) · 초기화까지
      k.box(
        { alignItems: "center", height: 44, marginBottom: QUEST_HEAD - 44 },
        k.box({ fontSize: 32, fontWeight: 900, color: "#ffffff" }, PERIOD_LABEL[p?.key] || "퀘스트"),
        n > 0
          ? k.box({ marginLeft: 10, minWidth: 36, height: 36, paddingLeft: 10, paddingRight: 10, borderRadius: 18, backgroundColor: ACCENT, alignItems: "center", justifyContent: "center", fontSize: 26, fontWeight: 900, color: "#ffffff" }, String(n))
          : null,
        Number(p?.left) > 0
          ? k.box(
              { marginLeft: "auto", alignItems: "center", fontSize: 26, fontWeight: 700, color: W(0.5), whiteSpace: "nowrap" },
              glyph(k, "clock", W(0.45), 26, { marginRight: 6 }),
              leftText(p.left)
            )
          : null
      ),
      // 줄 목록
      k.box(
        { flexDirection: "column", borderTop: `${QUEST_LINE}px solid ${W(0.1)}` },
        list.length
          ? [
              shown.map((q, j) => questRow(k, q, text, L, L.progs[j], j === shown.length - 1 && !over)),
              over ? sub(`외 ${num(list.length - shown.length)}개`) : null,
            ]
          : sub("—")
      )
    );
  };
  return frame(
    k,
    kind,
    ACCENT,
    cardHead(
      k,
      nameCaption(k, text(d.name)),
      "퀘스트",
      k.box(
        { flexDirection: "column", alignItems: "flex-end", flexShrink: 0, marginLeft: 32 },
        k.box({ fontSize: 26, fontWeight: 700, color: W(0.45), whiteSpace: "nowrap" }, "받을 보상"),
        headStat(k, num(claimable), "개", claimable > 0 ? "#ffffff" : W(0.4))
      )
    ),
    // 📌 스킨 카드 — 줄에는 칸 바탕이 없어 스킨 장식(항해도 배 · 항로 · 해안 등)이 글자 뒤로 비친다. 목록 자리에만 잉크 막(가장자리는 흐리게 · 카드 배경이면 배경 바탕색)
    k.skin || k.scene ? questVeil(k, k.size.width, QUEST_TOP + QUEST_HEAD, questListMax(periods)) : null,
    k.box({ position: "absolute", left: 72, right: 72, top: QUEST_TOP, alignItems: "flex-start" }, periods.map(column))
  );
}

export const BAG_SLOTS = 12;
const CREAM = "#fff4dc";
// 📌 옛 이름 머리말(카드 테두리 · · 배지 · 등) — lib/itemName.js ITEM_NAME_HEAD_RE 와 같은 글자
const NAME_HEAD = /^(카드\s*배경|레벨바|카드\s*테두리|카드\s*스킨|프로필\s*테두리|아바타\s*테두리|프로필\s*배지|배지|테두리)\s*·\s*/;
// /인벤토리 — 📌 2026-12-25 사이트 인벤토리 창(app/components/InventoryWindow.js)과 같은 남색 판 · 칸(RAMP · tileBg · 아래 등급 줄 · 착용 세모). 운영자 "현재 웹사이트에 있는 디자인과 다르다는 게 문제"
//   머리(이름 · 인벤토리 + 보유 수) → 가방 BAG_COLS × 2줄. 칸 = 도트 아이콘 · 이름(길면 두 줄) · 상태 줄(시계 n일 — 3일 이하 빨강 · ×N · 지급 대기). 착용 중이면 오른쪽 위 크림 세모 체크.
//   남는 칸은 빈 칸, 보유가 칸보다 많으면 마지막 칸에 "+n". 칸에 들어갈 아이템 고르기 · 순서는 부르는 쪽(봇 views/inventory.js)이 정한다
//   칸 색은 희귀도(rarityOf). rarity 가 없는 칸(시즌 보상 등)은 아이템 색과 가까운 계단(bagRampOf)
const BAG_BG = "#0d1526";
const BAG_TILE = "#17223b";
const BAG_RAMP = {
  relic: ["#12303f", "#154651", "#1a5f66"],
  mythic: ["#1f1b3d", "#381c49", "#561f55"],
  legendary: ["#1f203b", "#33263f", "#523342"],
  epic: ["#1c1f4a", "#281f60", "#382979"],
  rare: ["#142a4c", "#17375f", "#1a4a78"],
  uncommon: ["#132d40", "#164046", "#1b5249"],
  common: ["#1a2439", "#222e47", "#2b3957"],
};
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const midHex = (a, b, t) => `rgb(${hexRgb(a).map((v, i) => Math.round(v + (hexRgb(b)[i] - v) * t)).join(",")})`;
// 희귀도가 없는 칸은 제 색과 가까운 계단으로(사이트 rampByColor)
function bagRampOf(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || "")) return BAG_RAMP.common;
  const [r, g, b] = hexRgb(hex).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 0.12) return BAG_RAMP.common;
  const h = 60 * (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return h < 14 || h >= 300 ? BAG_RAMP.mythic : h < 65 ? BAG_RAMP.legendary : h < 160 ? BAG_RAMP.uncommon : h < 192 ? BAG_RAMP.relic : h < 238 ? BAG_RAMP.rare : BAG_RAMP.epic;
}
const BAG_COLS = 6;
const BAG_W = 160;
const BAG_H = 194;
const BAG_GAP = 19; // (1056 - 160 × 6) / 5
const BAG_R = 17;
const BAG_PLATE = 64;
// 📌 카드 테두리를 입으면 테 그림(안쪽 40px 안팎)에 글 · 칸이 닿지 않게 카드를 늘리고 내용을 내린다 — /인벤토리 · 새 /시즌패스
const SKIN_PAD = 58;
const SKIN_DY = 14;
const skinPad = (d) => (cardSkinOf(d?.skin) ? SKIN_PAD : 0);
const padded = (k, ...children) => k.box({ position: "absolute", left: 0, top: k.skin ? SKIN_DY : 0, width: k.size.width, height: k.size.height }, children);
const BAG_CK = 38;
function bagTileSvg({ ramp, c, dead, worn }) {
  const w = BAG_W, h = BAG_H, r = BAG_R, s = BAG_CK;
  const g = dead ? "#141d33" : "url(#g)";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${midHex(ramp[1], ramp[2], 0.55)}"/><stop offset="0.22" stop-color="${ramp[1]}"/><stop offset="0.48" stop-color="${ramp[0]}"/><stop offset="0.78" stop-color="${BAG_TILE}"/></linearGradient></defs>
${dead ? "" : `<rect y="${h / 2}" width="${w}" height="${h / 2}" rx="${r}" fill="${c}"/>`}<rect width="${w}" height="${dead ? h : h - 5}" rx="${r}" fill="${g}"/>
${worn ? `<path d="M${w - s} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${s}Z" fill="${CREAM}"/><path d="M${w - 19} 13.2l4.2 4.2L${w - 7} 8.6" fill="none" stroke="#1a2440" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>` : ""}</svg>`;
}
const CLOCK_SVG = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 6.8V12l3.6 2.2"/></svg>`;
// 도트 그림 — 칸이 고르게 보이는 크기로(정수 배). 32칸부터는 그대로
const evenSize = (svg, size) => {
  const n = Number((/viewBox="0 0 (\d+)/.exec(svg || "") || [])[1]) || 0;
  return n && n <= 24 ? Math.max(1, Math.round(size / n)) * n : size;
};
// 두 줄로 — 폭이 비슷하게 띄어쓰기에서 나누고, 띄어쓰기가 없으면 글자 가운데에서
const twoLines = (s) => {
  const w = String(s).split(" ");
  if (w.length < 2) { const c = Array.from(String(s)), h = Math.ceil(c.length / 2); return [c.slice(0, h).join(""), c.slice(h).join("")]; }
  let best = null;
  for (let i = 1; i < w.length; i++) { const a = w.slice(0, i).join(" "), b = w.slice(i).join(" "), m = Math.max(emWidth(a), emWidth(b)); if (!best || m < best.m) best = { m, a, b }; }
  return [best.a, best.b];
};
const nameLines = (k, name, W, fs1, fs2, min, style = {}) => {
  const one = Math.floor(W / Math.max(emWidth(name), 0.1));
  if (one >= Math.min(fs1, fs2 + 1)) return { n: 1, el: k.box({ fontSize: Math.min(fs1, one), fontWeight: 900, lineHeight: 1.18, whiteSpace: "nowrap", ...style }, name) };
  const two = twoLines(name), fs = Math.max(min, Math.min(fs2, Math.floor(W / Math.max(emWidth(two[0]), emWidth(two[1]), 0.1))));
  return { n: 2, el: k.box({ flexDirection: "column", alignItems: "center", fontSize: fs, fontWeight: 900, lineHeight: 1.18, whiteSpace: "nowrap", ...style }, two.map((t) => k.box({}, t))) };
};
// 받은 보상 — 회색으로(사이트 grayscale)
const grayArt = (svg) => String(svg).replace(/^(<svg[^>]*>)/, '$1<filter id="gy" x="0" y="0" width="1" height="1"><feColorMatrix type="saturate" values="0"/></filter><g filter="url(#gy)" opacity="0.5">').replace(/<\/svg>\s*$/, "</g></svg>");
const artIconEl = (k, it, size, text, art, dim) => {
  const ic = String(it?.icon || "");
  return itemIconEl(k, it, !it?.image && ic.startsWith("art:") && art ? evenSize(art(ic.slice(4)), size) : Math.round(size * (it?.image ? 1 : 0.8)), text, art, dim);
};
function bagCard(k, kind, d, text, art) {
  const items = Array.isArray(d.items) ? d.items : [];
  const total = Math.max(items.length, int(d.total));
  const over = total > BAG_SLOTS;
  const shown = items.slice(0, over ? BAG_SLOTS - 1 : BAG_SLOTS);
  const sc = !!k.scene;
  // 📌 이름은 앞머리(카드 테두리 · · 배지 · 등)를 뗀 것 — 사이트 인벤토리 invShortName 과 같은 규칙(NAME_HEAD). 떼면 비는 이름은 그대로
  const bagName = (n) => { const raw = String(n || ""), cut = raw.replace(NAME_HEAD, ""); return cut.trim() ? cut : raw; };
  const cell = (style, ...children) => k.box({ width: BAG_W, height: BAG_H, flexShrink: 0, position: "relative", overflow: "hidden", borderRadius: BAG_R, ...style }, ...children);
  const slot = (it) => {
    const dead = !!it.pending;
    const rar = typeof it.rarity === "string" ? rarityOf(it.rarity) : null;
    const c = rar ? rar.c : itemAccent(it);
    const ramp = rar ? BAG_RAMP[rar.v] || BAG_RAMP.common : bagRampOf(c);
    const days = it.days == null || it.days === "" ? null : Math.max(0, int(it.days));
    const qty = it.stack || int(it.count) > 1 ? int(it.count) : 0;
    const sub = [
      dead ? { t: "지급 대기", c: "#c0cde8" } : null,
      days != null && !dead ? { t: `${num(days)}일`, c: days <= 3 ? "#ff8a9c" : "#c0cde8", clock: true } : null,
      qty > 0 ? { t: `×${num(qty)}`, c: "#c0cde8" } : null,
    ].filter(Boolean);
    const name = text(bagName(it.name)) || "아이템";
    const W1 = BAG_W - 14;
    const nm = nameLines(k, name, W1, 22, sub.length ? 18 : 21, 13, { color: CREAM });
    const plate = nm.n === 2 && sub.length ? BAG_PLATE + 14 : BAG_PLATE;
    return cell(
      {},
      k.img(svgUri(bagTileSvg({ ramp, c, dead, worn: !!it.worn && !dead })), BAG_W, BAG_H, { position: "absolute", left: 0, top: 0 }),
      k.box({ position: "absolute", left: 0, right: 0, top: 0, height: BAG_H - plate, alignItems: "center", justifyContent: "center", paddingTop: 8 }, artIconEl(k, it, 80, text, art, dead)),
      k.box(
        { position: "absolute", left: 0, right: 0, bottom: 0, height: plate, paddingBottom: 12, flexDirection: "column", alignItems: "center", justifyContent: "center" },
        nm.el,
        sub.length
          ? k.box(
              { marginTop: 1, alignItems: "center", whiteSpace: "nowrap", fontSize: 20, fontWeight: 900, lineHeight: 1.15 },
              sub.map((s, j) => k.box({ alignItems: "center", color: s.c, marginLeft: j ? 11 : 0 }, s.clock ? k.img(svgUri(CLOCK_SVG(s.c)), 19, 19, { marginRight: 5 }) : null, s.t))
            )
          : null
      )
    );
  };
  const cells = Array.from({ length: BAG_SLOTS }, (_, i) => {
    if (i < shown.length) return slot(shown[i] || {});
    if (over && i === BAG_SLOTS - 1) return cell({ alignItems: "center", justifyContent: "center", backgroundColor: BAG_TILE, fontSize: 38, fontWeight: 900, color: "#aebcdb" }, `+${num(total - shown.length)}`);
    return cell({ backgroundColor: sc ? "rgba(13,21,38,0.6)" : "#0f1930" });
  });
  const name = text(d.name);
  k.flat = BAG_BG;
  return frame(
    k, kind, BAG_BG,
    padded(k,
    sc || k.skin ? null : k.box({ position: "absolute", left: 0, right: 0, top: 158, bottom: 0, backgroundColor: "#0a1120", borderTop: "2px solid #1c2a46" }),
    k.box(
      { position: "absolute", left: 72, right: 72, top: 40, flexDirection: "column" },
      name ? k.line(name, { fontSize: 26, fontWeight: 900, color: "#9fb0d0", lineHeight: 1.2 }) : null,
      k.box(
        { marginTop: 2, alignItems: "flex-end" },
        k.box({ fontSize: 56, fontWeight: 900, letterSpacing: -1, lineHeight: 1.1, color: CREAM }, "인벤토리"),
        k.box({ marginLeft: 14, fontSize: 56, fontWeight: 900, letterSpacing: -1, lineHeight: 1.1, color: "#6f80a8" }, num(total))
      )
    ),
    k.box(
      { position: "absolute", left: 72, right: 72, top: 188, flexDirection: "column" },
      [cells.slice(0, BAG_COLS), cells.slice(BAG_COLS, BAG_COLS * 2)].map((r, i) => k.box({ marginTop: i ? BAG_GAP : 0 }, r.map((c, j) => k.box({ marginLeft: j ? BAG_GAP : 0 }, c))))
    ))
  );
}

// /인벤토리(시즌 2까지) — 운영자 2026-12-25 「시즌 3까지 숨겨」: 위 새 카드는 시즌 3부터. 시즌 3이 열리면 이 함수와 BAG_H_S2 는 지워도 된다
const BAG_NEW_FROM = 3;
const BAG_CARD_H = 626;
const BAG_H_S2 = 190;
const bagNew = (d) => int(d?.season) >= BAG_NEW_FROM;
function bagCardS2(k, kind, d, text, art) {
  const items = Array.isArray(d.items) ? d.items : [];
  const total = Math.max(items.length, int(d.total));
  const over = total > BAG_SLOTS;
  const shown = items.slice(0, over ? BAG_SLOTS - 1 : BAG_SLOTS);
  const cell = (style, ...children) => k.box({ width: BAG_W, height: BAG_H_S2, flexShrink: 0, position: "relative", overflow: "hidden", ...style }, ...children);
  // 📌 2026-10-17 사이트 인벤토리 「홈 칸」과 같은 칸(운영자 "봇 카드 디자인 좀 바꿔라 · 인벤토리 지금 형식이랑도 맞지도 않는데") —
  //    각진 칸 · 판보다 어두운 바닥(#0c0c0c) · 위 · 왼쪽 안쪽 그늘 + 아래 · 오른쪽 밝은 선 · 바깥 1px 선(#262626),
  //    아래 띠 = 희귀도 색(없으면 아이템 색) · 희귀부터 안쪽 아래 빛 · 영웅부터 테가 등급 색, 착용은 네 모서리 꺾쇠(아이템 색 — 글자 없이)
  const HOME_BG = "#0c0c0c";
  // 📌 이름은 앞머리(카드 테두리 · · 배지 · 등)를 뗀 것 — 사이트 인벤토리 invShortName 과 같은 규칙(lib/itemName.js ITEM_NAME_HEAD_RE 와 같은 글자). 떼면 비는 이름은 그대로
  const bagName = (n) => { const raw = String(n || ""); const cut = raw.replace(NAME_HEAD, ""); return cut.trim() ? cut : raw; };
  const shade = (edge) => [
    k.box({ position: "absolute", left: 0, top: 0, right: 0, height: 4, backgroundColor: "rgba(0,0,0,0.55)" }),
    k.box({ position: "absolute", left: 0, top: 0, bottom: 0, width: 4, backgroundColor: "rgba(0,0,0,0.55)" }),
    edge ? k.box({ position: "absolute", left: 0, right: 0, bottom: 0, height: 2, backgroundColor: "rgba(255,255,255,0.06)" }) : null,
    edge ? k.box({ position: "absolute", top: 0, bottom: 0, right: 0, width: 2, backgroundColor: "rgba(255,255,255,0.06)" }) : null,
  ];
  const corners = (c) => {
    const L = 18, T = 4, o = 6;
    return [
      k.box({ position: "absolute", left: o, top: o, width: L, height: L, borderTop: `${T}px solid ${c}`, borderLeft: `${T}px solid ${c}` }),
      k.box({ position: "absolute", right: o, top: o, width: L, height: L, borderTop: `${T}px solid ${c}`, borderRight: `${T}px solid ${c}` }),
      k.box({ position: "absolute", left: o, bottom: o + 6, width: L, height: L, borderBottom: `${T}px solid ${c}`, borderLeft: `${T}px solid ${c}` }),
      k.box({ position: "absolute", right: o, bottom: o + 6, width: L, height: L, borderBottom: `${T}px solid ${c}`, borderRight: `${T}px solid ${c}` }),
    ];
  };
  const slot = (it) => {
    const accent = itemAccent(it);
    const dead = !!it.pending;
    // 희귀도 — rarity 가 문자열인 칸만(""은 일반). 지급 대기는 띠 · 빛 없이 흐리게
    const rar = typeof it.rarity === "string" && !dead ? rarityOf(it.rarity) : null;
    const days = it.days == null || it.days === "" ? null : Math.max(0, int(it.days));
    // 📌 2026-10-25 운영자 "인벤토리 오른 아래에 몇 개인지 적어" — 수량은 상태 줄이 아니라 칸 오른쪽 아래(쌓이는 묶음이면 1개여도)
    const qty = it.stack || int(it.count) > 1 ? int(it.count) : 0;
    let status = [
      dead ? { k: "pending", t: "지급 대기", c: W(0.45) } : null,
      days != null ? { k: "days", t: `D-${days}`, c: days <= 3 ? "#ff5c77" : W(0.55) } : null,
    ].filter(Boolean);
    const statusW = (list) => list.reduce((a, x, j) => a + emWidth(x.t) * 22 * 0.95 + (j ? 8 : 0), 0);
    const wide = () => statusW(status) > BAG_W - 24;
    if (wide() && dead) status = status.map((x) => (x.k === "pending" ? { ...x, t: "대기" } : x));
    while (status.length > 1 && wide()) status = status.slice(0, -1);
    const band = dead ? null : rar ? rar.c : accent;
    return cell(
      {
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        paddingLeft: 10,
        paddingRight: 10,
        paddingBottom: 6,
        backgroundColor: HOME_BG,
        ...(rar && rar.glow > 0 ? { backgroundImage: `linear-gradient(0deg, ${rgba(rar.c, rar.glow)} 0%, ${rgba(rar.c, 0)} 58%)` } : null),
        border: `2px solid ${rar && rar.edge ? rar.c : "#262626"}`,
      },
      ...shade(true),
      it.worn && !dead ? k.box({ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundImage: `linear-gradient(0deg, ${rgba(accent, 0.2)} 0%, ${rgba(accent, 0)} 62%)` }) : null,
      ...(it.worn && !dead ? corners(accent) : []),
      band ? k.box({ position: "absolute", left: 0, right: 0, bottom: 0, height: 6, backgroundColor: band }) : null,
      qty > 0 ? k.box({ position: "absolute", right: 12, bottom: 14, fontSize: 21, fontWeight: 900, lineHeight: 1, color: dead ? W(0.4) : W(0.9) }, `×${num(qty)}`) : null,
      itemIconEl(k, it, 64, text, art, dead),
      k.para(text(bagName(it.name)) || "아이템", 2, { marginTop: 10, width: BAG_W - 24, textAlign: "center", justifyContent: "center", fontSize: 22, fontWeight: 900, lineHeight: 1.15, color: dead ? W(0.4) : W(0.88) }),
      status.length
        ? k.box(
            { marginTop: 4, maxWidth: BAG_W - 24, overflow: "hidden", whiteSpace: "nowrap", fontSize: 19, fontWeight: 700 },
            status.map((s, j) => k.box({ color: s.c, marginLeft: j ? 8 : 0, flexShrink: 0 }, s.t))
          )
        : null
    );
  };
  const cells = Array.from({ length: BAG_SLOTS }, (_, i) => {
    if (i < shown.length) return slot(shown[i] || {});
    if (over && i === BAG_SLOTS - 1) {
      return cell(
        { alignItems: "center", justifyContent: "center", backgroundColor: HOME_BG, border: "2px solid #1f1f1f", fontSize: 40, fontWeight: 900, color: W(0.55) },
        ...shade(false),
        `+${num(total - shown.length)}`
      );
    }
    return cell({ backgroundColor: HOME_BG, border: "2px solid #1f1f1f" }, ...shade(false));
  });
  const rows = [cells.slice(0, BAG_COLS), cells.slice(BAG_COLS, BAG_COLS * 2)];
  return frame(
    k,
    kind,
    ACCENT,
    cardHead(k, nameCaption(k, text(d.name)), "인벤토리", headStat(k, num(total), "개")),
    k.box(
      { position: "absolute", left: 72, right: 72, top: 190, flexDirection: "column" },
      rows.map((r, i) => k.box({ marginTop: i ? 20 : 0 }, r.map((c, j) => k.box({ marginLeft: j ? BAG_GAP : 0 }, c))))
    )
  );
}

// /시즌패스(시즌 2까지 — 시즌 3부터는 아래 passWindowCard) — 머리(SEASON n · 이름 · 시즌 패스 · 프리미엄 알약) → 티어(지금 / 전체) · 다음 티어까지 · 받을 보상(무료 · 프리미엄)
//   → 막대(지금 티어 → 다음 티어 — 이번 시즌에 번 XP 기준) → 다음 보상(다음 티어 하나의 무료 → 프리미엄 전부 — XP · 빙옥은 글자만, 역할 · 아이템은 아이콘 + 이름).
//   📌 다음 보상 머리에 티어를 한 번만 적고("다음 보상 · T8"), 칸은 한 줄 PASS_SHOW 칸 — 넘으면 무료 줄 · 프리미엄 줄 두 줄(사이트 티어 표의 트랙 결)로
//      카드가 길어진다(cardSizeOf). 색은 사이트 시즌 패스 창의 보라 → 분홍 결. 칸 머리는 사이트 티어 표와 같은 말(무료 · 왕관 프리미엄), 해금 전이면 자물쇠 + 흐리게
export const PASS_SHOW = 4; // 한 줄 칸 수 — 한 트랙 최대 보상 수(lib/seasonPass.js MAX_REWARDS)와 같다
export const PASS_MAX = PASS_SHOW * 2; // 다음 보상 칸 최대 — 한 티어의 무료 4 + 프리미엄 4 (bot/src/views/pass.js PASS_CARD_MAX 와 같다)
const PASS_TILE_H = 132;
const PASS_GAP = 16;
const PASS_H1 = 675; // 다음 보상이 한 줄일 때 카드 높이
// 📌 다음 보상 줄 — 다 합쳐 PASS_SHOW 칸 이하면 한 줄(무료 → 프리미엄), 넘으면 무료 줄 · 프리미엄 줄(트랙마다 최대 PASS_SHOW).
//    다 넘었거나(MAX) 티어가 없으면 비운다. 카드 크기(passHeight)와 그림(passCard)이 같은 줄을 본다
const passRows = (d) => {
  const maxTier = Math.max(0, int(d?.maxTier));
  if (maxTier === 0 || Math.max(0, int(d?.tier)) >= maxTier) return [];
  const list = (Array.isArray(d?.next) ? d.next : []).filter((r) => r && typeof r === "object");
  const free = list.filter((r) => !r.premium).slice(0, PASS_SHOW);
  const paid = list.filter((r) => !!r.premium).slice(0, PASS_SHOW);
  const all = [...free, ...paid];
  return !all.length ? [] : all.length <= PASS_SHOW ? [all] : [free, paid];
};
const passHeight = (d) => passNew(d) ? PW_H + skinPad(d) : PASS_H1 + (passRows(d).length > 1 ? PASS_TILE_H + PASS_GAP : 0);
const PASS_A = "#9b6bff";
const PASS_B = "#e05bb5";
const PASS_GRAD = `linear-gradient(90deg, ${PASS_A} 0%, ${PASS_B} 100%)`;
function passCard(k, kind, d, text, art) {
  const maxTier = Math.max(0, int(d.maxTier));
  const tier = Math.max(0, int(d.tier));
  const maxed = maxTier > 0 && tier >= maxTier;
  const none = maxTier === 0; // 티어를 아직 안 만든 패스
  const premium = !!d.premium;
  const season = int(d.season);
  const seasonName = text(d.seasonName);
  const nextRows = passRows(d);
  const nextTier = maxed || none ? 0 : Math.max(0, int(d.nextTier)) || tier + 1;
  const INNER = 1056;
  const LEFT_W = 330;
  const cellW = Math.floor((INNER - LEFT_W) / 2);
  const tierSize = fitSize(String(tier), 200, 120, -4);
  const needV = none ? "—" : maxed ? "MAX" : num(d.need);
  const needSize = fitSize(needV, cellW - 36 - (maxed || none ? 0 : 52), 56, -1);
  const claim = [
    { l: "무료", v: Math.max(0, int(d.claimFree)) },
    { l: "프리미엄", v: Math.max(0, int(d.claimPaid)) },
  ];
  // 받을 보상 숫자 크기 — 두 자리 · 세 자리(안 받고 쌓인 티어)여도 칸(cellW - 왼쪽 여백 36) 안에 들게 줄인다
  const claimW = (fs) => claim.reduce((a, c, i) => a + (i ? 26 : 0) + emWidth(c.l) * 28 * 0.95 + 10 + emWidth(num(c.v)) * fs, 0);
  let claimSize = 56;
  while (claimSize > 36 && claimW(claimSize) > cellW - 36) claimSize -= 2;
  const TILE_W = Math.floor((INNER - PASS_GAP * (PASS_SHOW - 1)) / PASS_SHOW);
  const LABEL_W = TILE_W - 40 - 4 - 48 - 14; // 이름 칸 폭 — 칸 안쪽(좌우 여백 · 테두리 뺀 것) - 아이콘 - 사이
  const tile = (r, i) => {
    const paid = !!r.premium;
    const locked = paid && !premium;
    const label = text(r.label) || (r.kind === "role" ? "역할" : "아이템");
    // 📌 이름이 한 줄(28px)에 안 들면 두 줄(24px)로 — 잘라 숨기지 않게
    const oneLine = emWidth(label) * 28 <= LABEL_W;
    // 📌 11/15 항해 연료(fuel) · 연료 탱크(tank — 「+2」 칸)도 재화처럼 숫자 + 단위
    const money = r.kind === "xp" || r.kind === "point" || r.kind === "fuel" || r.kind === "tank";
    const unit = r.kind === "xp" ? "XP" : r.kind === "fuel" ? "연료" : r.kind === "tank" ? "탱크 칸" : "빙옥";
    const v = r.kind === "tank" ? `+${num(r.amount)}` : num(r.amount);
    return k.box(
      {
        width: TILE_W,
        height: PASS_TILE_H,
        marginLeft: i ? PASS_GAP : 0,
        flexDirection: "column",
        justifyContent: "space-between",
        paddingTop: 16,
        paddingBottom: 18,
        paddingLeft: 20,
        paddingRight: 20,
        borderRadius: 20,
        ...(paid
          ? { ...panelBg(rgba(PASS_A, 0.24), rgba(PASS_B, 0.12)), border: `2px solid ${rgba("#d6b4ff", 0.4)}` }
          : { ...panelBg(W(0.05)), border: `2px solid ${W(0.09)}` }),
      },
      // 📌 칸 머리 — 같은 티어뿐이라 T 번호 대신 트랙(무료 · 왕관 프리미엄)
      k.box(
        { alignItems: "center", height: 30 },
        paid ? glyph(k, "crownFill", "#d6b4ff", 26, { marginRight: 8 }) : null,
        k.box({ fontSize: 26, fontWeight: 900, color: paid ? rgba("#d6b4ff", 0.85) : W(0.5), whiteSpace: "nowrap" }, paid ? "프리미엄" : "무료"),
        locked ? glyph(k, "lock", W(0.5), 28, { marginLeft: "auto" }) : null
      ),
      k.box(
        { alignItems: money ? "flex-end" : "center", opacity: locked ? 0.45 : 1, height: 56 },
        money
          ? [
              k.box({ flexShrink: 0, fontSize: fitSize(v, TILE_W - 40 - Math.ceil(emWidth(unit) * 26) - 8 - 14, 44, -1), fontWeight: 900, letterSpacing: -1, lineHeight: 1 }, v),
              k.box({ flexShrink: 0, fontSize: 26, fontWeight: 700, color: W(0.55), marginLeft: 8, marginBottom: 2 }, unit),
            ]
          : [
              r.kind === "role" ? glyph(k, "shieldCheck", "#ffffff", 48) : itemIconEl(k, r, 48, text, art),
              oneLine
                ? k.line(label, { marginLeft: 14, flexGrow: 1, flexShrink: 1, minWidth: 0, fontSize: 28, fontWeight: 900 })
                : k.para(label, 2, { marginLeft: 14, width: LABEL_W, flexShrink: 0, fontSize: 24, fontWeight: 900, lineHeight: 1.15, ...(/\s/.test(label) ? null : { wordBreak: "break-all" }) }),
            ]
      )
    );
  };
  return frame(
    k,
    kind,
    PASS_A,
    cardHead(
      k,
      season
        ? k.box(
            { alignItems: "center", fontSize: 26, fontWeight: 900, color: W(0.5), whiteSpace: "nowrap", maxWidth: 680 },
            k.box({ letterSpacing: 6, flexShrink: 0 }, `SEASON ${season}`),
            seasonName ? k.line(`· ${seasonName}`, { marginLeft: 8, letterSpacing: 1, minWidth: 0, flexShrink: 1 }) : null
          )
        : null,
      "시즌 패스",
      premium
        ? k.box(
            { height: 60, paddingLeft: 22, paddingRight: 26, borderRadius: 30, backgroundImage: PASS_GRAD, alignItems: "center", flexShrink: 0, marginLeft: 32, marginBottom: 4 },
            glyph(k, "crownFill", "#ffffff", 30, { marginRight: 10 }),
            k.box({ fontSize: 28, fontWeight: 900, color: "#ffffff", whiteSpace: "nowrap" }, "프리미엄")
          )
        : k.box(
            { height: 60, paddingLeft: 22, paddingRight: 26, borderRadius: 30, border: `2px solid ${W(0.2)}`, alignItems: "center", flexShrink: 0, marginLeft: 32, marginBottom: 4 },
            glyph(k, "lock", W(0.55), 30, { marginRight: 10 }),
            k.box({ fontSize: 28, fontWeight: 900, color: W(0.6), whiteSpace: "nowrap" }, "프리미엄 미해금")
          )
    ),
    // 티어 · 다음 티어까지 · 받을 보상
    k.box(
      { position: "absolute", left: 72, right: 72, top: 196, alignItems: "flex-end" },
      k.box(
        { width: LEFT_W, flexDirection: "column", flexShrink: 0 },
        k.box({ fontSize: 26, fontWeight: 900, letterSpacing: 8, color: W(0.42) }, "TIER"),
        k.box(
          { alignItems: "flex-end", marginTop: 12 },
          k.box({ fontSize: tierSize, fontWeight: 900, lineHeight: 0.84, letterSpacing: -4 }, String(tier)),
          k.box({ fontSize: 44, fontWeight: 700, color: W(0.4), marginLeft: 14, whiteSpace: "nowrap" }, `/ ${num(maxTier)}`)
        )
      ),
      k.box(
        { width: cellW, flexDirection: "column", paddingLeft: 36, borderLeft: `2px solid ${W(0.1)}` },
        k.box({ fontSize: 28, fontWeight: 700, color: W(0.45) }, "다음 티어까지"),
        k.box(
          { alignItems: "flex-end", marginTop: 12, height: 56 },
          k.box({ fontSize: needSize, fontWeight: 900, letterSpacing: -1, lineHeight: 1 }, needV),
          maxed || none ? null : k.box({ fontSize: 28, fontWeight: 700, color: W(0.5), marginLeft: 10, marginBottom: 2 }, "XP")
        )
      ),
      k.box(
        { width: cellW, flexDirection: "column", paddingLeft: 36, borderLeft: `2px solid ${W(0.1)}` },
        k.box({ fontSize: 28, fontWeight: 700, color: W(0.45) }, "받을 보상"),
        k.box(
          { alignItems: "flex-end", marginTop: 12, height: 56 },
          claim.map((c, i) =>
            k.box(
              { alignItems: "flex-end", marginLeft: i ? 26 : 0, flexShrink: 0 },
              k.box({ fontSize: 28, fontWeight: 700, color: W(0.5), marginRight: 10, marginBottom: 2 }, c.l),
              k.box({ fontSize: claimSize, fontWeight: 900, lineHeight: 1, color: c.v > 0 ? "#ffffff" : W(0.35) }, num(c.v))
            )
          )
        )
      )
    ),
    // 막대 — 지금 티어 → 다음 티어 (양쪽 글자 칸 폭 고정)
    k.box(
      { position: "absolute", left: 72, right: 72, top: 374, alignItems: "center" },
      k.box({ width: 96, fontSize: 28, fontWeight: 900, color: W(0.75) }, `T${num(tier)}`),
      k.box({ width: INNER - 192 }, bar(k, maxed ? 1 : d.progress, 16, PASS_GRAD)),
      k.box({ width: 96, justifyContent: "flex-end", fontSize: 28, fontWeight: 900, color: W(0.4) }, none ? "—" : maxed ? "MAX" : `T${num(tier + 1)}`)
    ),
    // 다음 보상 — 머리에 티어 한 번("다음 보상 · T8"), 한 줄이거나 무료 줄 · 프리미엄 줄(passRows). 없으면 "—"(다 넘었으면 MAX)
    k.box(
      { position: "absolute", left: 72, right: 72, top: 438, flexDirection: "column" },
      k.box(
        { alignItems: "center", marginBottom: 16, fontSize: 28, whiteSpace: "nowrap" },
        k.box({ fontWeight: 700, color: W(0.45) }, "다음 보상"),
        nextTier ? k.box({ marginLeft: 10, fontWeight: 700, color: W(0.3) }, "·") : null,
        nextTier ? k.box({ marginLeft: 10, fontWeight: 900, color: W(0.75) }, `T${num(nextTier)}`) : null
      ),
      nextRows.length
        ? k.box({ flexDirection: "column" }, nextRows.map((row, ri) => k.box({ marginTop: ri ? PASS_GAP : 0 }, row.map(tile))))
        : k.box({ height: PASS_TILE_H, borderRadius: 20, border: `2px solid ${W(0.06)}`, backgroundColor: PANEL, alignItems: "center", justifyContent: "center", fontSize: 28, fontWeight: maxed ? 900 : 700, color: W(0.35) }, maxed ? "MAX" : "—")
    )
  );
}

// 📌 2026-12-25 시즌 3부터 — 사이트 새 시즌 패스 창(app/level/PassWindow.js — NEW_PASS_FROM)과 같은 모습. 하늘 · 제목 그림 위에
//    왼쪽 단계 · 패스 경험치 · 업그레이드 | 가운데 앞으로 받을 가장 좋은 보상(hero) | 아래 보상 칸(지금 단계부터 PASS_CELLS 칸) + 단계 줄. 카드 배경은 깔지 않는다(카드 테두리는 그대로)
//    d.steps: [{ level, reached, rewards: [{ kind, amount, label, cat, type, icon, image, color, rarity, days, free, claimed }] }] · d.hero: 보상 하나 · cur · span: 이번 단계 경험치
export const PASS_NEW_FROM = 3;
const passNew = (d) => int(d?.season) >= PASS_NEW_FROM && Array.isArray(d?.steps);
export const PASS_CELLS = 6;
const PW = { bg: "#190d22", sub: "#b9a8d8", gold: "#f2b544", line: "#3a2a52", ink: "#24152f" };
const PW_TONE = { epic: ["#9b52f5", "#ffffff", "#fde9ff"], legendary: ["#ffb020", "#2a1206", "#6a3c06"], mythic: ["#e0409a", "#ffffff", "#fde9ff"], relic: ["#3fe0d0", "#0d2b28", "#1f5a54"] };
const PW_RAR = { epic: "#b98cff", mythic: "#ff5fb4", legendary: "#ffb020", relic: "#3fe0d0" };
const PW_MONEY = { xp: "XP", point: "빙옥", fuel: "연료", tank: "연료 탱크" };
const PW_H = 800;
const PW_CWM = 162, PW_CH = 222, PW_CG = 10, PW_Y = 482;
const passArtEl = (k, r, size, text, art) => {
  const money = PW_MONEY[r.kind] && typeof art === "function" ? art(r.kind === "xp" ? "xp-bolt" : `money:${r.kind}`) : "";
  if (money) return k.img(svgUri(money), evenSize(money, size), evenSize(money, size), { flexShrink: 0 });
  if (r.kind === "role") return glyph(k, "shieldCheck", "currentColor", size, {});
  return artIconEl(k, r, size, text, art, false);
};
function passWindowCard(k, kind, d, text, art) {
  const max = Math.max(0, int(d.maxTier)), tier = Math.max(0, int(d.tier)), maxed = max > 0 && tier >= max, up = !!d.premium;
  const pic = (typeof k.passArt === "function" && k.passArt(int(d.season))) || {}; // 시즌 그림 — buildCard opts.pass
  // 재화 그림은 시즌 그림 묶음에 있다(도트 아이콘 목록에는 없다)
  const itemArt = art;
  art = (key) => (String(key).startsWith("money:") ? pic.coins?.[key.slice(6)] || "" : itemArt ? itemArt(key) : "");
  const steps = (Array.isArray(d.steps) ? d.steps : []).filter((s) => s && Array.isArray(s.rewards) && s.rewards.length);
  const n = steps.reduce((a, s) => a + s.rewards.length, 0);
  // 칸 폭 — 여섯 칸까지는 크게, 한 단계 보상이 그보다 많으면 좁힌다. 남는 폭은 단계 사이로
  const PW_CW = Math.min(PW_CWM, Math.floor((1056 - (n - steps.length) * PW_CG - (steps.length - 1) * 16) / Math.max(1, n)));
  const Q = PW_CW / PW_CWM;
  const free = 1056 - n * PW_CW - (n - steps.length) * PW_CG;
  const SG = steps.length > 1 ? Math.min(130, Math.floor(free / (steps.length - 1))) : 0;
  const claim = Math.max(0, int(d.claimFree)) + Math.max(0, int(d.claimPaid));
  const short = (r) => String(r.label || "").replace(NAME_HEAD, "");
  const cellOf = (r) => {
    const got = !!r.claimed, lock = !r.free && !up && !got, money = PW_MONEY[r.kind];
    const [bg, fg, sub] = got ? ["#2b2140", "#8a7aa8", "#6d5f87"] : r.kind === "item" && PW_TONE[r.rarity] ? PW_TONE[r.rarity] : [CREAM, PW.ink, "#8b6f9c"];
    const t1 = money ? (r.kind === "tank" ? `+${num(r.amount)}칸` : num(r.amount)) : text(short(r)) || (r.kind === "role" ? "역할" : "아이템");
    const t2 = money || (r.kind === "role" ? "역할" : text(r.cat) || "아이템");
    const cw = PW_CW - 12, IC = Q > 0.8 ? 80 : 64;
    const mark = got || lock, chip = { top: 0, height: 34, alignItems: "center", fontSize: 21, fontWeight: 900 };
    return k.box(
      { position: "relative", width: PW_CW, height: PW_CH, borderRadius: 16, overflow: "hidden", backgroundColor: bg, color: fg, flexDirection: "column", alignItems: "center", paddingTop: 40, flexShrink: 0 },
      k.box({ width: IC, height: IC, alignItems: "center", justifyContent: "center" }, passArtEl(k, r, IC, text, got ? (x) => { const s = art(x); return s ? grayArt(s) : s; } : art)),
      k.box({ marginTop: 5, height: 54, flexDirection: "column", alignItems: "center", justifyContent: "center" }, money ? k.box({ fontSize: fitSize(t1, cw, 32, 0, 18), fontWeight: 900, lineHeight: 1.1, whiteSpace: "nowrap" }, t1) : nameLines(k, t1, cw, 27, 23, 14, { lineHeight: 1.12 }).el),
      k.box({ marginTop: 0, fontSize: fitSize(t2, cw, 22, 0, 14), fontWeight: 900, lineHeight: 1.2, whiteSpace: "nowrap", color: sub }, t2),
      r.free ? k.box({ position: "absolute", left: 0, ...chip, paddingLeft: 13, paddingRight: 14, borderBottomRightRadius: 13, backgroundColor: got ? "#4a3c64" : "#d9ccff", color: got ? PW.sub : "#2b1a4a" }, "무료") : null,
      int(r.days) > 0 && !mark ? k.box({ position: "absolute", right: 0, ...chip, paddingLeft: 13, paddingRight: 12, borderBottomLeftRadius: 13, backgroundColor: PW.ink, color: CREAM }, `${int(r.days)}일`) : null,
      mark ? k.img(svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 42"><path d="M0 0H42V42Z" fill="${got ? CREAM : PW.ink}"/>${got ? `<path d="M23 12.4l4.4 4.4L35 8.6" fill="none" stroke="#2b2140" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>` : `<rect x="23.5" y="12.5" width="12" height="9.4" rx="2" fill="${CREAM}"/><path d="M26.3 13v-2.4a3.2 3.2 0 016.4 0V13" fill="none" stroke="${CREAM}" stroke-width="2.4"/>`}</svg>`), 50, 50, { position: "absolute", right: 0, top: 0 }) : null
    );
  };
  // 자리 — 칸 묶음 가운데 아래에 마름모 · 단계 숫자
  let x = 72;
  const groups = steps.map((s, i) => { const w = s.rewards.length * PW_CW + (s.rewards.length - 1) * PW_CG, g = { s, x, w, mid: x + w / 2 }; x += w + SG; return g; });
  const last = groups.filter((g) => g.s.reached).pop(), nextG = groups.find((g) => !g.s.reached);
  const pct = maxed ? 1 : clamp01(d.progress);
  const fill = !groups.length ? 0 : maxed || !nextG ? 1056 : last ? last.mid - 72 + (nextG.mid - last.mid) * pct : (nextG.mid - 72) * pct;
  const railY = PW_Y + PW_CH + 22;
  // 고른 보상 — 앞으로 받을 가장 좋은 보상(사이트 처음 화면과 같게)
  const hero = d.hero && typeof d.hero === "object" ? d.hero : null;
  const hr = hero && hero.kind === "item" ? rarityOf(hero.rarity || "") : null;
  const heroName = hero ? (PW_MONEY[hero.kind] ? `${num(hero.amount)} ${PW_MONEY[hero.kind]}` : text(short(hero)) || "아이템") : "";
  k.flat = PW.bg;
  k.pic = pic.sky ? { src: pic.sky, w: pic.skyW, h: pic.skyH, y: k.skin ? SKIN_DY : 0, top: "#07060c" } : null; // 카드 테두리가 하늘 위에 오게 frame 이 바탕에 깐다
  k.scene = null; // 창 전체가 시즌 그림 — 카드 배경은 깔지 않는다(카드 테두리는 그대로)
  const barW = 372;
  return frame(
    k, kind, PW.bg,
    padded(k,
    k.box(
      { position: "absolute", left: 72, top: 40, fontSize: 26, fontWeight: 900, lineHeight: 1.2 },
      k.box({ color: PW.sub }, "시즌 패스"),
      d.ended || d.dday != null ? k.box({ marginLeft: 12, color: PW.gold }, d.ended ? "종료" : `${num(d.dday)}일 남음`) : null
    ),
    pic.title ? k.img(pic.title, pic.titleW, pic.titleH, { position: "absolute", left: 72, top: 80 }) : k.box({ position: "absolute", left: 72, top: 78, fontSize: 60, fontWeight: 900, color: CREAM }, text(d.seasonName) || `SEASON ${int(d.season)}`),
    k.box({ position: "absolute", left: 70, top: 184, alignItems: "flex-end", color: CREAM }, k.box({ fontSize: 118, fontWeight: 900, lineHeight: 0.9, letterSpacing: -3 }, String(tier)), k.box({ marginLeft: 8, marginBottom: 6, fontSize: 34, fontWeight: 900 }, "단계")),
    k.box(
      { position: "absolute", left: 72, top: 316, width: barW, flexDirection: "column" },
      k.box(
        { justifyContent: "space-between", fontSize: 24, fontWeight: 700, color: PW.sub, whiteSpace: "nowrap" },
        k.box({}, "패스 XP"),
        !max ? null : maxed ? k.box({ fontWeight: 900, color: CREAM }, "MAX") : k.box({}, k.box({ fontWeight: 900, color: CREAM }, num(d.cur)), k.box({ marginLeft: 7 }, `/ ${num(d.span)}`))
      ),
      k.box({ marginTop: 10, width: barW, height: 22, borderRadius: 11, backgroundColor: "#0e0915", border: "3px solid #0e0915", overflow: "hidden" }, pct > 0 ? k.box({ width: Math.max(16, Math.round((barW - 6) * pct)), height: 16, borderRadius: 8, backgroundColor: PW.gold }) : null),
      up
        ? k.box({ marginTop: 8, height: 68, alignItems: "center", color: CREAM, whiteSpace: "nowrap" }, pic.card ? k.img(pic.card, 48, 68, { marginLeft: 4, marginRight: 20, transform: "rotate(-7deg)" }) : null, k.box({ flexDirection: "column", lineHeight: 1.15 }, k.box({ fontSize: 19, fontWeight: 900, color: "#c9b8ea" }, "시즌 패스"), k.box({ fontSize: 33, fontWeight: 900 }, "업그레이드")))
        : null
    ),
    hero
      ? [
          k.img(svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 230 26"><ellipse cx="115" cy="13" rx="115" ry="13" fill="#0b0610"/></svg>`), 230, 26, { position: "absolute", left: 535, top: 398 }),
          k.box({ position: "absolute", left: 535, top: 170, width: 230, height: 216, alignItems: "center", justifyContent: "center", color: CREAM }, passArtEl(k, hero, 192, text, art)),
          k.box({ position: "absolute", left: 806, top: 292, width: 322, flexDirection: "column" },
            nameLines(k, heroName, 322, 40, 32, 18, { alignItems: "flex-start", lineHeight: 1.15, letterSpacing: -0.5, color: CREAM }).el,
            k.box({ marginTop: 8, fontSize: 25, fontWeight: 900, whiteSpace: "nowrap" }, hr ? k.box({ color: PW_RAR[hr.v] || hr.c, marginRight: 9 }, hr.l) : null, k.box({ color: PW.sub }, [PW_MONEY[hero.kind] || text(hero.cat) === hr?.l ? "" : text(hero.cat), int(hero.days) > 0 ? `${int(hero.days)}일` : ""].filter(Boolean).join(" ")))
          ),
        ]
      : null,
    claim > 0
      ? k.box({ position: "absolute", left: 500, width: 460, top: 36, justifyContent: "center" }, k.box({ height: 52, borderRadius: 14, paddingLeft: 22, paddingRight: 24, alignItems: "center", backgroundColor: CREAM, fontSize: 25, fontWeight: 900, color: PW.ink }, `받을 보상 ${num(claim)}개`))
      : null,
    groups.map((g) => k.box({ position: "absolute", left: g.x, top: PW_Y }, g.s.rewards.map((r, i) => k.box({ marginLeft: i ? PW_CG : 0 }, cellOf(r))))),
    groups.length
      ? [
          k.box({ position: "absolute", left: 72, top: railY, width: 1056, height: 8, borderRadius: 4, backgroundColor: PW.line }, k.box({ width: Math.round(fill), height: 8, borderRadius: 4, backgroundColor: PW.gold })),
          groups.map((g) => k.img(svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 30"><path d="M15 3L27 15L15 27L3 15Z" fill="${g.s.reached ? PW.gold : g === nextG ? PW.bg : "#2f2244"}" stroke="${g.s.reached ? PW.gold : g === nextG ? CREAM : PW.line}" stroke-width="3"/></svg>`), 30, 30, { position: "absolute", left: g.mid - 15, top: railY - 11 })),
          groups.map((g) => k.box({ position: "absolute", left: g.mid - 40, top: railY + 21, width: 80, justifyContent: "center", fontSize: 24, fontWeight: 900, color: g.s.reached || g === nextG ? CREAM : "#7d6c9c" }, num(g.s.level))),
        ]
      : null)
  );
}

// 📌 카드 크기 — /퀘스트는 칸에 든 퀘스트 수에 따라 높이가 준다(가장 긴 칸 기준, CARD_SIZE 가 최대).
//    /시즌패스는 다음 보상이 한 줄이면 PASS_H1, 두 줄이면 CARD_SIZE, 시즌 3부터는 PW_H. /인벤토리 · 새 /시즌패스는 카드 테두리를 입으면 SKIN_PAD 만큼 길다. 나머지는 CARD_SIZE 그대로.
//    봇 renderCard · 사이트 미리보기가 그릴 때 이 값을 쓴다
export function cardSizeOf(kind, data) {
  const s = cardBodyOf(kind, data), o = s && SKIN_CARD_KINDS.includes(kind) ? outOf(data) * 2 : 0; // 밖으로 나오는 테두리 — 사방 OUT_M 만큼 큰 그림
  return o ? { width: s.width + o, height: s.height + o } : s;
}
function cardBodyOf(kind, data) {
  const base = CARD_SIZE[kind];
  if (kind === "cmdQuest" && base) return { width: base.width, height: Math.min(base.height, questHeight(data)) };
  if (kind === "cmdPass" && base) return { width: base.width, height: passNew(data) ? passHeight(data) : Math.min(base.height, passHeight(data)) };
  if (kind === "cmdInventory" && base) return { width: base.width, height: bagNew(data) ? BAG_CARD_H + skinPad(data) : base.height };
  if (kind === "cmdRank" && base) return { width: base.width, height: base.height + rankExtra(data) }; // 테두리 낀 줄만큼 길게
  return base;
}

/**
 * 카드 요소 트리 — kind: CARD_KINDS 중 하나, data: CARD_FIELDS 모양, h: (type, props, ...children) => 요소
 * opts.has(codePoint): 글꼴에 있는 글자인지(fontCoverage) — 주면 없는 글자를 빼고 그린다
 * opts.art(key): 도트 아이콘 SVG 문자열("art:<키>" 아이템 아이콘 — 사이트 lib/itemArt.js itemArtSvg, 봇은 그 사본). 없으면 유형 기본 모양
 * opts.scene(key, w, h, { clear, kind }): 카드 배경 그림 자리 { src, x, y, width, height } — lib/cardScenes/art.js sceneLayer(봇은 그 사본). 없으면 배경 바탕색 · 등급 빛만
 * opts.pass(season): /시즌패스 시즌 그림 { sky, skyW, skyH, title, titleW, titleH, coins } — lib/passCardArt.js passCardArt(봇은 그 사본). 없으면 단색 바탕 · 글자 제목
 * data.skin: 카드 테두리 키(CARD_SKINS) · data.scene: 카드 배경 키(CARD_SCENES) — SKIN_CARD_KINDS 에만(배경 위에 테두리)
 */
export function buildCard(kind, data, h, opts = {}) {
  if (!isCardKind(kind)) throw new Error(`알 수 없는 카드: ${kind}`);
  const k = kit(h);
  const d = data && typeof data === "object" ? data : {};
  // 스킨은 SKIN_CARD_KINDS 에만 (RANKER 발표는 기본)
  k.skin = SKIN_CARD_KINDS.includes(kind) ? cardSkinOf(d.skin) : null;
  k.scene = SKIN_CARD_KINDS.includes(kind) ? cardSceneOf(d.scene) : null;
  // 레벨 막대 모양 — data.bar 가 없으면 입은 배경의 짝 막대, 있으면 그 막대("" · "none" 기본 — 위 cardBarStyleOf)
  k.bar = SKIN_CARD_KINDS.includes(kind) ? cardBarStyleOf(d.bar) : "";
  // 📌 유물(2026-11-02 「사건의 지평선」) — /레벨 · 레벨업 · 출석 카드만. data.relic { key, core, frame, border, bg, bar } 이 있으면 카드 배경 · 테두리 · 막대 · 사진 고리를 통째로(스킨 · 배경 · 막대 · 테두리는 끈다)
  k.relic = RELIC_GEO[kind] && d.relic && typeof d.relic === "object" ? normRelic(d.relic) : null;
  k.relicColors = k.relic ? relicColors(k.relic) : null;
  if (k.relic) { k.skin = null; k.scene = null; k.bar = ""; }
  k.relicGif = !!opts.relicGif; // 유물 GIF — 글 · 사진만 그린다(renderRelicGif)
  k.sceneArt = typeof opts.scene === "function" ? opts.scene : null;
  k.passArt = opts.pass;
  k.size = cardBodyOf(kind, d);
  k.out = !!(k.skin && isOutSkin(k.skin.key));
  const text = (s) => cardText(s, opts.has);
  const art = typeof opts.art === "function" ? opts.art : null;
  if (kind === "levelUp") return levelUpCard(k, kind, d, text);
  if (kind === "roleGrant") return roleGrantCard(k, kind, d, text);
  if (kind === "cmdLevel") return profileCard(k, kind, d, text, art);
  if (kind === "cmdRank") return rankBoardCard(k, kind, d, text);
  if (kind === "cmdAttend" || kind === "autoAttend") return attendCard(k, kind, d, text);
  if (kind === "cmdQuest") return questCard(k, kind, d, text);
  if (kind === "cmdInventory") return (bagNew(d) ? bagCard : bagCardS2)(k, kind, d, text, art);
  if (kind === "cmdPass") return (passNew(d) ? passWindowCard : passCard)(k, kind, d, text, art);
  return rankerCard(k, kind, d, text);
}

// ── 샘플 — 관리자 미리보기 · 확인용. tierIndex(0~9) 등급 한가운데 레벨로 만든다. skin · scene · bar 를 주면 그 카드 테두리 · 카드 배경 · 레벨 막대(RANKER 제외) ──
//    누적 XP 는 lib/leveling.js 공식(0.075L³ + 55L² + 145L)을 샘플에만 옮겨 쓴다
const sampleXp = (lv) => (lv <= 0 ? 0 : Math.floor((3 * lv ** 3 + 2200 * lv ** 2 + 5800 * lv) / 40) - 200);
export function sampleCardData(kind, tierIndex = 1, avatar = null, skin = "", scene = "", bar = undefined) {
  if ((skin || scene || bar !== undefined) && SKIN_CARD_KINDS.includes(kind)) return { ...sampleCardData(kind, tierIndex, avatar), ...(skin ? { skin } : {}), ...(scene ? { scene } : {}), ...(bar !== undefined ? { bar } : {}) };
  const ti = Number.isInteger(tierIndex) && tierIndex >= 0 && tierIndex < CARD_TIERS.length ? tierIndex : 1;
  const t = CARD_TIERS[ti];
  const next = CARD_TIERS[ti + 1];
  const level = next ? Math.round((t.min + next.min) / 2) : t.min + 40;
  const base = sampleXp(level);
  const step = sampleXp(level + 1) - base;
  const cur = Math.floor(step * 0.38);
  const me = { avatar, name: "펭귄", level, xp: base + cur, need: step - cur, progress: cur / step };
  if (kind === "levelUp") return { ...me, prevLevel: level - 1, xp: base + Math.floor(step * 0.06), need: step - Math.floor(step * 0.06), progress: 0.06 };
  // 역할 지급 — 그 등급 역할을 그 등급 시작 레벨에 받은 것(관리자 미리보기 등급 칩 · 테스트 발송의 예시 변수 role · level 과 같다)
  if (kind === "roleGrant") return { avatar, name: "펭귄", role: t.name, roleColor: "", level: t.min, tier: t.key };
  if (kind === "cmdLevel") return { ...me, rank: 12, total: 1284 };
  if (kind === "cmdRank") {
    const names = ["북극곰", "물범", "바다표범", "해달", "흰올빼미", "순록", "북극여우", "일각고래", "바다코끼리", "흰곰"];
    const top = names.map((name, i) => {
      const lv = Math.max(1, level + 220 - i * 23);
      return { rank: i + 1, name, avatar: null, level: lv, xp: sampleXp(lv) + 12345, voiceSeconds: (96 - i * 7) * 3600 + ((i * 17) % 60) * 60 };
    });
    return { season: 2, seasonName: "A new world", total: 1284, top, me: { rank: 12, name: "펭귄", avatar, level, xp: base + cur, voiceSeconds: 21 * 3600 + 35 * 60 } };
  }
  if (kind === "cmdAttend" || kind === "autoAttend") return { avatar, name: "펭귄", amount: 10000, streak: 5, bestStreak: 12, attendCount: 42, streakBonus: "연속 5일 보너스 +3,000 XP" };
  if (kind === "cmdQuest") {
    const H = 3600e3;
    const q = (name, metric, current, target, rewardXp, rewardPoint = 0, more = {}) => {
      const done = current >= target;
      return { name, metric, current, target, rewardXp, rewardPoint, done, claimed: false, claimable: done, ...more };
    };
    return {
      name: "펭귄",
      claimable: 2,
      periods: [
        {
          key: "daily",
          left: 5 * H + 42 * 60e3,
          quests: [
            q("출석", "minute", 60, 60, 10000, 0, { claimed: true, claimable: false }),
            q("오늘의 수다", "count", 5, 5, 1500),
            q("음성 1시간", "minute", 35, 60, 3000, 20),
            q("채팅 30회", "count", 12, 30, 2000),
          ],
        },
        {
          key: "weekly",
          left: 3 * 24 * H + 7 * H,
          quests: [q("주간 정수기", "count", 32, 50, 20000), q("출석 5일", "day", 5, 5, 0, 100, { unit: "일" }), q("음성 5시간", "minute", 300, 300, 15000, 0, { claimed: true, claimable: false })],
        },
        { key: "monthly", left: 18 * 24 * H + 3 * H, quests: [q("월간 이글루인", "xp", 423100, 1000000, 100000, 2), q("이글루 스타", "minute", 8423, 12000, 100000, 2)] },
      ],
    };
  }
  if (kind === "cmdInventory") {
    // 📌 rarity — 희귀도 키(""은 일반). 로켓은 등급 없는 칸(시즌 보상처럼 아이템 문서가 없는 것 — 예전 모습)
    const it = (name, type, icon, more = {}) => ({ name, type, icon, count: 1, ...more });
    const items = [
      it("XP 물약", "item", "art:xp-potion", { count: 3, rarity: "uncommon" }),
      it("카드 테두리 · 골드", "cosmetic", "art:card-skin", { worn: true, rarity: "legendary" }),
      it("배지 · 섬", "cosmetic", "art:sky-island", { worn: true, rarity: "epic" }),
      it("불꽃 방패", "item", "art:streak-shield", { count: 2, days: 2, rarity: "rare" }),
      it("음악 티켓", "perk", "art:music-ticket", { days: 27, rarity: "" }),
      it("게이머 헤드셋", "item", "art:gamer-headset", { rarity: "mythic" }),
      it("네잎클로버", "item", "art:lucky-clover", { pending: true, rarity: "rare" }),
      it("카드 테두리 · 오로라", "cosmetic", "art:card-skin", { rarity: "relic" }),
      it("로켓", "item", "art:pass-rocket", { days: 12 }),
      it("이글루 VIP", "role", "svg:crown", { rarity: "epic" }),
      it("출석 물약", "item", "art:attend-potion", { rarity: "" }),
      it("기프트카드", "physical", ""),
      it("개근 도장", "item", "art:attend-stamp"),
    ];
    return { season: 2, avatar, name: "펭귄", total: items.length, items };
  }
  if (kind === "cmdPass") {
    return {
      season: 2,
      seasonName: "A new world",
      tier: 7,
      maxTier: 30,
      progress: 0.42,
      need: 17400,
      claimFree: 1,
      claimPaid: 2,
      premium: true,
      nextTier: 8,
      // 📌 두 줄(무료 줄 · 프리미엄 줄) — 관리자 미리보기 자리가 CARD_SIZE(두 줄 높이) 비율이라 샘플도 두 줄로 채운다
      next: [
        { kind: "xp", amount: 20000, premium: false },
        { kind: "point", amount: 300, premium: false },
        { kind: "item", label: "XP 물약", icon: "art:xp-potion", type: "item", premium: true },
        { kind: "role", label: "개척자", premium: true },
        { kind: "xp", amount: 50000, premium: true },
        { kind: "item", label: "로켓", icon: "art:pass-rocket", type: "item", premium: true },
      ],
      // 📌 시즌 3부터의 카드(passWindowCard) — season 이 PASS_NEW_FROM 이상이면 이쪽을 그린다
      cur: 4200,
      span: 10000,
      dday: 87,
      hero: { kind: "item", label: "개기일식", cat: "카드 배경", icon: "art:scene-ec-eclipse", type: "cosmetic", rarity: "mythic", free: false },
      steps: [
        {
          level: 7,
          reached: true,
          rewards: [
            { kind: "xp", amount: 3000, free: true, claimed: true },
            { kind: "item", label: "보석 사슬", cat: "레벨바", icon: "art:bar-ec-gem", type: "cosmetic", rarity: "epic", free: false },
            { kind: "xp", amount: 30000, free: false },
          ],
        },
        {
          level: 8,
          reached: false,
          rewards: [
            { kind: "point", amount: 2, free: true },
            { kind: "item", label: "고리의 섬광", cat: "프로필 테두리", icon: "art:deco-ec-glint", type: "cosmetic", rarity: "legendary", days: 14, free: false },
            { kind: "xp", amount: 50000, free: false },
          ],
        },
      ],
    };
  }
  return {
    season: 1,
    seasonName: "UP!",
    top: [
      { name: "북극곰", avatar: null, xp: 48210000 },
      { name: "펭귄", avatar, xp: 41870500 },
      { name: "물범", avatar: null, xp: 39002300 },
    ],
  };
}

// ═══ 공용 블록 끝 ═══

// ── 봇 전용 — 렌더러 ──

export const CARD_FILE = "card.png"; // 메시지 첨부 이름 — 임베드 image 는 "attachment://card.png"

const FONT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../assets/fonts");

// 📌 satori 는 fonts 배열 객체를 기준으로 글꼴 해석 결과를 캐시한다 — 같은 배열을 계속 넘긴다
let loaded = null;
function loadFonts() {
  if (loaded) return loaded;
  const fonts = CARD_FONT_FILES.map(({ weight, file }) => ({
    name: CARD_FONT,
    weight,
    style: "normal",
    data: fs.readFileSync(path.join(FONT_DIR, file)),
  }));
  loaded = { fonts, has: fontCoverage(fonts[0].data) };
  return loaded;
}

// satori 가 읽는 요소 모양 { type, props: { ...props, children } }
const h = (type, props, ...children) => ({
  type,
  props: { ...(props || {}), children: children.length === 0 ? undefined : children.length === 1 ? children[0] : children },
});

// 도트 아이콘("art:<키>") — 96px(16 × 6) SVG. 칸 크기(80 · 48)로 줄여 그려도 정수 배율이 아니면 resvg 가 칸 경계를 맞춘다
const art = (key) => itemArtSvg(key, { size: 96 });

// ── 아이템 이미지(관리자가 등록한 imageUrl) → data URI | null ──
//    📌 https 만 · png · jpeg 만(파일 머리로 본다) · 2MB 까지 · timeoutMs 안에 못 받으면 null(카드는 유형 기본 아이콘).
//    같은 아이템 그림을 여러 사람이 부르므로 10분 들고 있는다(최대 40장 · 합 16MB — 넘으면 오래된 것부터 버린다). 실패도 1분 기억해 매번 기다리지 않는다
const IMG_TTL = 10 * 60 * 1000;
const IMG_FAIL_TTL = 60 * 1000;
const IMG_MAX = 40;
const IMG_BYTES = 2 * 1024 * 1024;
const IMG_TOTAL = 16 * 1024 * 1024; // data URI 글자 수 합
const imgCache = new Map(); // url → { at, uri | null, ttl }
let imgTotal = 0;
const dropImg = (key) => {
  const e = imgCache.get(key);
  if (!e) return;
  imgTotal -= e.uri ? e.uri.length : 0;
  imgCache.delete(key);
};
export async function fetchImageDataUri(url, timeoutMs = 1500) {
  const u = String(url || "").trim();
  if (!/^https:\/\/[^\s<>"]+$/i.test(u) || u.length > 1000) return null;
  const hit = imgCache.get(u);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.uri;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let uri = null;
  try {
    const res = await fetch(u, { signal: ctrl.signal, redirect: "follow" });
    const len = Number(res.headers.get("content-length")) || 0;
    if (res.ok && len <= IMG_BYTES) {
      const bytes = new Uint8Array(await res.arrayBuffer());
      const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
      const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
      if (bytes.length >= 8 && bytes.length <= IMG_BYTES && (png || jpg)) uri = `data:image/${png ? "png" : "jpeg"};base64,${Buffer.from(bytes).toString("base64")}`;
    }
  } catch {
    uri = null;
  } finally {
    clearTimeout(timer);
  }
  dropImg(u);
  imgCache.set(u, { at: Date.now(), uri, ttl: uri ? IMG_TTL : IMG_FAIL_TTL });
  imgTotal += uri ? uri.length : 0;
  while (imgCache.size > 1 && (imgCache.size > IMG_MAX || imgTotal > IMG_TOTAL)) dropImg(imgCache.keys().next().value);
  return uri;
}

/**
 * 카드 → PNG Buffer. 실패하거나 timeoutMs 안에 못 끝내면 null — 부르는 쪽은 글(임베드)만 보낸다.
 * data 의 avatar · 아이템 image 는 data URI 여야 한다(fetchAvatarDataUri · fetchImageDataUri 로 먼저 받는다).
 */
export async function renderCard(kind, data, { timeoutMs = 3000 } = {}) {
  if (!isCardKind(kind)) return null;
  // 📌 유물을 입은 /레벨 · 레벨업 · 출석 카드는 움직이는 GIF(2026-11-02 운영자 "봇 카드 gif") — 몇 초 걸려 시간 한도를 넉넉히(명령은 1.5초 넘으면 미뤄 두고 채운다)
  if (RELIC_GEO[kind] && data?.relic && typeof data.relic === "object") return renderRelicGif(kind, data, { timeoutMs: Math.max(timeoutMs, 20000) });
  const ctrl = new AbortController();
  let timer;
  const work = (async () => {
    const { fonts, has } = loadFonts();
    const { width, height } = cardSizeOf(kind, data);
    const svg = await satori(buildCard(kind, data, h, { has, art, scene: sceneLayer, pass: passCardArt }), { width, height, fonts });
    if (ctrl.signal.aborted) return null;
    // 📌 시스템 글꼴을 읽지 않는다 — 글자는 satori 가 이미 도형으로 바꿨고, 윈도우에서는 글꼴 목록을 훑느라 2초가 걸린다
    const img = await renderAsync(svg, { fitTo: { mode: "width", value: width }, font: { loadSystemFonts: false } }, ctrl.signal);
    return Buffer.from(img.asPng());
  })();
  work.catch(() => {}); // 시간 초과로 먼저 끝난 뒤의 실패가 처리되지 않은 거절로 남지 않게
  const late = new Promise((resolve) => {
    timer = setTimeout(() => {
      ctrl.abort();
      resolve(null);
    }, timeoutMs);
  });
  try {
    const png = await Promise.race([work, late]);
    if (!png) console.warn(`[카드] ${kind} — ${timeoutMs}ms 안에 못 그렸습니다. 글만 보냅니다.`);
    return png || null;
  } catch (e) {
    console.error(`[카드] ${kind} 그리기 실패:`, e?.message || e);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// 📌 유물 카드 GIF(2026-11-02 운영자 "봇 카드 gif랬지 않나?") — 글 · 사진은 satori 로 한 번(투명 바탕), 유물 바탕 · 앞 겹만 장마다 resvg 로 그려 겹친다.
//    resvg 화소는 미리 곱한 알파 — 겹치기는 src + dst × (1 − a). 600 폭(디스코드에서 400~520 으로 보인다) · 40장 × 88ms ≈ 3.5초 한 바퀴(사이트 7초 바퀴를 두 배 빠르게).
//    팔레트는 몇 장에서 뽑은 하나(장마다 색이 흔들려 깜빡이지 않게). 렌즈 테 · 지평선 잠식은 카드 밖으로 나온다(2026-12-30) — 사방 relicOutPad 만큼 큰 그림, 바깥은 투명.
//    반환 GIF Buffer(첫 바이트 "GIF" — botMessages 가 파일 이름을 card.gif 로)
const RELIC_GIF_W = 600, RELIC_GIF_N = 40, RELIC_GIF_MS = 88;
async function renderRelicGif(kind, data, { timeoutMs }) {
  const started = Date.now();
  try {
    const { fonts, has } = loadFonts();
    const { width, height } = CARD_SIZE[kind], geo = RELIC_GEO[kind], pad = relicOutPad(data.relic), bare = kind === "cmdAttend" || kind === "autoAttend";
    const svg = await satori(buildCard(kind, data, h, { has, art, scene: sceneLayer, relicGif: true }), { width, height, fonts });
    const scale = RELIC_GIF_W / geo.W, opt = { fitTo: { mode: "width", value: Math.round((geo.W + pad * 2) * scale) }, font: { loadSystemFonts: false } };
    // 글 · 사진도 여백까지 같은 판에(유물 바탕 · 앞 겹과 자리가 맞게)
    const box = `${-pad} ${-pad} ${geo.W + pad * 2} ${geo.H + pad * 2}`, inner = svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
    const contentImg = await renderAsync(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${geo.W + pad * 2}" height="${geo.H + pad * 2}" viewBox="${box}"><g transform="scale(${geo.W / width})">${inner}</g></svg>`, opt);
    const W2 = contentImg.width, H2 = contentImg.height, content = contentImg.pixels;
    const level = Math.max(1, int(data.level)), pct = level >= CARD_MAX_LEVEL ? 1 : clamp01(data.progress);
    const frames = [];
    for (let f = 0; f < RELIC_GIF_N; f++) {
      if (Date.now() - started > timeoutMs) { console.warn(`[카드] ${kind} 유물 GIF — ${timeoutMs}ms 안에 못 그렸습니다. 글만 보냅니다.`); return null; }
      const { under, over } = relicCardSvgs(data.relic, geo, pct, W2, H2, f / RELIC_GIF_N, f, { pad, bare });
      const [u, o] = await Promise.all([renderAsync(under, opt), renderAsync(over, opt)]);
      const out = Buffer.from(u.pixels); // 유물 바탕 — 카드 몸은 불투명, 밖으로 나온 테 바깥은 투명
      const blend = (src) => {
        for (let i = 0; i < out.length; i += 4) {
          const a = src[i + 3];
          if (!a) continue;
          const k = 255 - a;
          out[i] = src[i] + ((out[i] * k + 127) / 255 | 0);
          out[i + 1] = src[i + 1] + ((out[i + 1] * k + 127) / 255 | 0);
          out[i + 2] = src[i + 2] + ((out[i + 2] * k + 127) / 255 | 0);
          out[i + 3] = a + ((out[i + 3] * k + 127) / 255 | 0);
        }
      };
      blend(content);
      blend(o.pixels);
      frames.push(out);
    }
    const { GIFEncoder, quantize, applyPalette } = gifenc;
    // 투명 자리 = 알파 절반 미만(색 하나를 투명에 쓴다), 나머지는 짙은 바탕에 얹은 색 그대로 — 가장자리가 하얗게 뜨지 않게
    const holes = pad ? frames.map((fr) => { const z = new Uint8Array(fr.length / 4); for (let i = 0; i < z.length; i++) { if (fr[i * 4 + 3] < 128) z[i] = 1; fr[i * 4 + 3] = 255; } return z; }) : null;
    const colors = quantize(Buffer.concat([0, 10, 20, 30].map((i) => frames[i])), pad ? 255 : 256), clear = colors.length;
    const palette = pad ? [...colors, [0, 0, 0]] : colors;
    const gif = GIFEncoder();
    frames.forEach((fr, i) => {
      const ix = applyPalette(fr, colors);
      if (holes) holes[i].forEach((z, j) => { if (z) ix[j] = clear; });
      gif.writeFrame(ix, W2, H2, { ...(i ? {} : { palette, repeat: 0 }), delay: RELIC_GIF_MS, ...(pad ? { transparent: true, transparentIndex: clear, dispose: 2 } : {}) });
    });
    gif.finish();
    return Buffer.from(gif.bytes());
  } catch (e) {
    console.error(`[카드] ${kind} 유물 GIF 그리기 실패:`, e?.message || e);
    return null;
  }
}
