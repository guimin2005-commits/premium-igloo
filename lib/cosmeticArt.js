// 📌 꾸미기 효과(카드 배경 · 카드 테두리 · 프로필 테두리) → 도트 아이콘 키(lib/itemArt.js) · 아이템 이름 · 아이템 그룹 — 한 곳에서.
//    추천 아이템 목록(lib/itemPresets.js)과 상점 관리 › 아이템 등록(효과를 고르면 비어 있는 이름 · 아이콘 · 그룹을 채운다)이 같이 쓴다.
//    서버 · 화면 양쪽에서 import 하므로 DB · React 의존이 없어야 한다.
//    📌 2026-10-15 「카드 스킨」은 묶음 이름 — 카드 배경(효과 cardScene · 키 scene) · 카드 테두리(효과 cardSkin · 키 skin, 예전 카드 스킨 전부). 안쪽 이름(skin · frame)은 그대로
//    📌 2026-10-31 셋째 칸 레벨 막대(효과 cardBar · 키 bar) — BAR_ART · artOfBar
//    📌 아래 지도(SKIN_ART · FRAME_ART)는 scripts/cosmetic-icons-db.mjs(SKIN · DECO · SCENE) · bot/src/views/inventory.js(DECO_ART — 테두리만)와 같은 값

import { SKIN_OF, SCENE_OF, BAR_OF, FRAME_OF, TIER_FRAME_KEYS, FRAME_ALL, SKIN_RANK_ALL, normalizeEffects, skinsOf, scenesOf, barsOf, framesOf } from "./itemEffects";
import { parseCardIcon } from "./cardIcons";

// 카드 테두리 키 → 그 테두리 전용 아이콘
const SKIN_ART = {
  gold: "skin-gold", aurora: "skin-aurora", ice: "skin-ice", crimson: "skin-crimson",
  newworld: "skin-newworld", chart: "skin-chart", airship: "skin-airship",
  hw_pumpkin: "skin-pumpkin-patch", hw_ghost: "skin-ghost-party", hw_witch: "skin-witch-night",
  hw_candy: "skin-candy-shop", hw_grave: "skin-moon-grave", hw_blackcat: "skin-black-cat",
  // 할로윈 「유령 펭귄의 초대」 이벤트(2026-10)
  ev_ghost: "skin-ghost-invite",
  // 친구 초대 「네잎클로버 덩굴」(2026-10-25)
  ev_clover: "skin-clover",
  // 서버 부스터 「흩날리는 깃털과 엔젤 링」(2026-10-25)
  bs_feather: "skin-booster-feather",
  // 시즌 3 일식(2026-11-07)
  ec_ring: "skin-ec-ring", ec_multi: "skin-ec-multi", ec_rogue: "skin-ec-rogue", ec_crystal: "skin-ec-crystal", ec_voyage: "skin-ec-voyage", ec_cloud: "skin-ec-cloud",
  // 크리스마스 「홀리 나이트」(2026-12-20)
  xm_bells: "skin-xm-bells", xm_sleigh: "skin-xm-sleigh",
  // 랭커 전용 「사자 문고리」(2026-12-30)
  lion_gold: "skin-lion-gold", lion_silver: "skin-lion-silver", lion_bronze: "skin-lion-bronze",
};
// 카드 배경 키 → 그 배경 전용 아이콘
const SCENE_ART = {
  sc_ghost: "scene-ghost-night",
  sc_clover: "scene-clover-hill", // 친구 초대 「바람의 클로버 언덕」(2026-10-25)
  sc_eclipse: "scene-ec-eclipse", sc_ecdawn: "scene-ec-dawn", sc_ecrogue: "scene-ec-rogue", sc_eccave: "scene-ec-cave", sc_ecwhale: "scene-ec-whale", sc_echome: "scene-ec-home", // 시즌 3 일식(2026-11-07)
  sc_holynight: "scene-xm-holynight", // 크리스마스 「홀리 나이트」(2026-12-20)
  sc_gold: "scene-gold", sc_aurora: "scene-aurora", sc_ice: "scene-ice", sc_crimson: "scene-crimson", // 상점 테마 「신화의 새해」(2026-12-25)
};
// 레벨 막대 키 → 그 막대 전용 아이콘(2026-10-31)
const BAR_ART = { bar_ghost: "bar-ghost-trail", bar_clover: "bar-clover-vine", bar_ecgem: "bar-ec-gem", bar_ecorbit: "bar-ec-orbit", bar_ecband: "bar-ec-band", bar_ecvein: "bar-ec-vein", bar_ecmeteor: "bar-ec-meteor", bar_ecwake: "bar-ec-wake", bar_gold: "bar-gold", bar_aurora: "bar-aurora", bar_ice: "bar-ice", bar_crimson: "bar-crimson" };
// 꾸미기 프로필 테두리(할로윈 · A New World) → 그 테두리 전용 아이콘
const FRAME_ART = {
  hwf_pumpkin: "deco-pumpkin-mouth", hwf_crystal: "deco-crystal-ball", hwf_ghost: "deco-ghost-sheet", hwf_candy: "deco-wrapped-candy",
  hwf_mummy: "deco-mummy", hwf_window: "deco-haunted-window", hwf_blackcat: "deco-black-cat", hwf_patch: "deco-pumpkin-patch", hwf_party: "deco-ghost-party", hwf_witch: "deco-witch-night", hwf_shop: "deco-candy-shop", hwf_grave: "deco-moon-grave", nwf_world: "deco-new-world", nwf_chart: "deco-sea-chart", nwf_airship: "deco-airship",
  evf_ghost: "deco-ghost-tail",
  evf_clover: "deco-clover",
  bsf_aura: "deco-booster-aura", // 서버 부스터 「부스트 오라 & 깃털 궤도」(2026-10-25)
  evf_rec: "deco-rec", // 괴담회 관람 「녹화 중」(2026-10-31)
  xmf_bells: "deco-xm-bells", xmf_sleigh: "deco-xm-sleigh", xmf_hat: "deco-xm-hat", // 크리스마스(2026-12-20)
  ecf_glint: "deco-ec-glint", ecf_moons: "deco-ec-moons", ecf_ring: "deco-ec-ring", ecf_crystal: "deco-ec-crystal", ecf_voyage: "deco-ec-voyage", ecf_meteor: "deco-ec-meteor", ecf_sunrise: "deco-ec-sunrise", // 시즌 3 일식(2026-11-07)
  myf_gold: "deco-gold", myf_aurora: "deco-aurora", myf_ice: "deco-ice", myf_crimson: "deco-crimson", // 상점 테마 「신화의 새해」(2026-12-25)
  lionf_gold: "deco-lion-gold", lionf_silver: "deco-lion-silver", lionf_bronze: "deco-lion-bronze", // 랭커 전용(2026-12-30)
};
const SEASON2_SKINS = ["newworld", "chart", "airship"];
// 이벤트 꾸미기(ev_* 카드 테두리 · evf_* 프로필 테두리 · sc_* 카드 배경) → 새로 등록할 때 채울 그룹. 모르는 키는 그룹 없음
//    📌 친구 초대 「네잎클로버 덩굴」(2026-10-25)은 할로윈이 아니라 「친구 초대」(상점 관리 꾸미기 고르기 묶음과 같은 이름)
//    📌 서버 부스터 한 벌(bs_feather · bsf_aura — 2026-10-25)은 「서버 부스터」 아이템과 같은 그룹 「부스터」
const EVENT_GROUP = { lion_gold: "RANKER", lionf_gold: "RANKER", lion_silver: "RANKER", lionf_silver: "RANKER", lion_bronze: "RANKER", lionf_bronze: "RANKER", sc_gold: "신화의 새해", myf_gold: "신화의 새해", bar_gold: "신화의 새해", sc_aurora: "신화의 새해", myf_aurora: "신화의 새해", bar_aurora: "신화의 새해", sc_ice: "신화의 새해", myf_ice: "신화의 새해", bar_ice: "신화의 새해", sc_crimson: "신화의 새해", myf_crimson: "신화의 새해", bar_crimson: "신화의 새해", ev_ghost: "할로윈", evf_ghost: "할로윈", sc_ghost: "할로윈", ev_clover: "친구 초대", evf_clover: "친구 초대", sc_clover: "친구 초대", bs_feather: "부스터", bsf_aura: "부스터", evf_rec: "할로윈", bar_ghost: "할로윈", bar_clover: "친구 초대", ec_ring: "시즌 3", ec_multi: "시즌 3", ec_rogue: "시즌 3", ec_crystal: "시즌 3", ecf_glint: "시즌 3", ecf_moons: "시즌 3", sc_eclipse: "시즌 3", sc_ecdawn: "시즌 3", bar_ecgem: "시즌 3", bar_ecorbit: "시즌 3", ecf_ring: "시즌 3", ecf_crystal: "시즌 3", sc_ecrogue: "시즌 3", sc_eccave: "시즌 3", bar_ecband: "시즌 3", bar_ecvein: "시즌 3", bar_ecmeteor: "시즌 3", ecf_meteor: "시즌 3", ec_cloud: "시즌 3", sc_ecwhale: "시즌 3", sc_echome: "시즌 3", bar_ecwake: "시즌 3", ecf_sunrise: "시즌 3", xmf_bells: "크리스마스", xmf_sleigh: "크리스마스", xmf_hat: "크리스마스", sc_holynight: "크리스마스", xm_bells: "크리스마스", xm_sleigh: "크리스마스" };

// 카드 테두리 → 아이콘 키. rank_<등급> 은 등급 테두리 아이콘, rank_all · 모르는 키는 반짝 카드(card-skin)
export function artOfSkin(skinKey) {
  const k = String(skinKey || "");
  if (SKIN_ART[k]) return SKIN_ART[k];
  if (k.startsWith("rank_") && TIER_FRAME_KEYS.includes(k.slice(5))) return `tier-skin-${k.slice(5)}`;
  return "card-skin";
}

// 카드 배경 → 아이콘 키. 모르는 키는 반짝 카드(card-skin)
export function artOfScene(sceneKey) {
  return SCENE_ART[String(sceneKey || "")] || "card-skin";
}

// 레벨 막대 → 아이콘 키. 모르는 키는 반짝 카드(card-skin)
export function artOfBar(barKey) {
  return BAR_ART[String(barKey || "")] || "card-skin";
}

// 프로필 테두리 → 아이콘 키. 등급 키는 등급 테두리 아이콘, all · 모르는 키는 avatar-frame
export function artOfFrame(frameKey) {
  const k = String(frameKey || "");
  if (TIER_FRAME_KEYS.includes(k)) return `tier-frame-${k}`;
  if (FRAME_ART[k]) return FRAME_ART[k];
  return "avatar-frame";
}

// 테두리 그림(public/avatar-borders/<키>.svg) — all(등급 전체)은 그림 파일이 없다
export const frameImageOf = (frameKey) => (FRAME_OF[frameKey] ? `/avatar-borders/${frameKey}.svg` : "");

// 📌 옛 테두리 그림 → 도트 아이콘(2026-10-11 운영자 "등급 아바타 테두리 아이콘 적용 안 되는 것 좀 고쳐라").
//    예전 추천 아이템이 이미지 칸에 테두리 그림(/avatar-borders/<키>.svg)을 넣어 등록했고, 이미지가 아이콘보다 먼저 그려져 새 도트 아이콘이 안 보였다.
//    DB 는 그대로 둔다(바꾸면 새 아이콘을 모르는 실사이트 · 봇에 상자로 뜬다) — 그릴 때 그 그림을 테두리 아이콘 키로 바꾼다. 아니면 ""
const LEGACY_FRAME_IMG = /^\/avatar-borders\/([a-z0-9_]+)\.svg$/i;
export function legacyFrameArtOf(imageUrl) {
  const m = LEGACY_FRAME_IMG.exec(String(imageUrl || "").trim());
  return m ? artOfFrame(m[1].toLowerCase()) : "";
}

// 📌 꾸미기 아이템의 그릴 아이콘 — 옛 테두리 그림이거나 아이콘이 공용(비었음 · 반짝 카드 · 승급 배지 · 프로필 배지 · 테두리 공용)이면 그 배경 · 테두리 전용 아이콘으로.
//    운영자가 따로 고른 아이콘 · 직접 올린 이미지는 그대로. it: { icon, imageUrl, sceneKey?, skinKey?, skinKeys?, frameKey?, frameKeys? } → { icon, imageUrl }
//    한 아이템에 카드 배경과 카드 테두리가 함께 있으면 배경 아이콘(카드 전체 그림이 그 아이템의 얼굴)
const GENERIC_ICONS = new Set(["", "art:card-skin", "art:promo-badge", "art:profile-badge", "art:avatar-frame"]);
// 아이콘이 비었거나 공용(추천 아이템 기본값)인지 — 아니면 운영자가 고른 아이콘. ItemIcon 도 옛 테두리 그림을 이 기준으로 가른다
export const isGenericCosmeticIcon = (icon) => GENERIC_ICONS.has(String(icon || "").trim());
export function cosmeticIconOf(it) {
  const icon = String(it?.icon || ""), imageUrl = String(it?.imageUrl || "");
  const legacy = legacyFrameArtOf(imageUrl);
  if (imageUrl && !legacy) return { icon, imageUrl };
  // 📌 운영자가 고른 아이콘은 그대로 — 옛 테두리 그림이 같이 있으면 그림만 뗀다(그림이 고른 아이콘을 가리던 것이 처음 문제였다)
  if (!isGenericCosmeticIcon(icon)) return { icon, imageUrl: "" };
  const art = it?.sceneKey ? artOfScene(it.sceneKey)
    : it?.skinKey ? artOfSkin(it.skinKey)
    : it?.barKey ? artOfBar(it.barKey)
    : it?.frameKey ? artOfFrame(it.frameKey)
    : it?.frameKeys?.length > 1 ? artOfFrame(FRAME_ALL)
    : it?.skinKeys?.length > 1 ? artOfSkin(SKIN_RANK_ALL)
    : legacy;
  return art ? { icon: `art:${art}`, imageUrl: "" } : { icon, imageUrl };
}

// 📌 상품 그림도 같은 고르기로(2026-10-11) — 공용 반짝 카드 아이콘 · 옛 테두리 그림으로 등록된 꾸미기 상품(「아바타 테두리 · 전체」가 이글루로 보이던 것 등)이 제 도트 아이콘으로 보이게.
//    등록 아이템(models/Item) → 꾸미기 효과 키 { scene?, skin?, frame? } — 효과에 적힌 값 그대로(rank_all · all 도). 카드 배경 · 카드 테두리 · 프로필 테두리가 없으면 null.
//    상점 목록 API(app/api/shop/items)가 상품 · 세트 구성마다 cosmeticKeys 로 싣는다
export function cosmeticKeysOf(item) {
  if (!item || item.type === "physical") return null;
  const fx = normalizeEffects(item.effects);
  const scene = fx.find((e) => e.on === "cardScene" && e.scene)?.scene || "";
  const skin = fx.find((e) => e.on === "cardSkin" && e.skin)?.skin || "";
  const frame = fx.find((e) => e.on === "avatarFrame" && e.frame)?.frame || "";
  const bar = fx.find((e) => e.on === "cardBar" && e.bar)?.bar || "";
  const out = {};
  if (scenesOf(scene).length) out.scene = scene;
  if (skinsOf(skin).length) out.skin = skin;
  if (framesOf(frame).length) out.frame = frame;
  if (barsOf(bar).length) out.bar = bar;
  // 📌 2026-12-25 icon — 카드 단추 아이콘 한 벌이면 그 팩 키(운영자 "아이콘들은 뭐가 있는지 보여야 하는데"). 상품 그림이 네 개를 다 보인다(CardArt IconPackArt). 낱개("팩:단추")는 그림 하나라 뺀다
  const pack = parseCardIcon(fx.find((e) => e.on === "cardIcon" && e.icon)?.icon);
  if (pack && !pack.kind) out.icon = pack.pack;
  return out.scene || out.skin || out.frame || out.bar || out.icon ? out : null;
}
// 상품 · 세트 구성({ icon, imageUrl, itemImageUrl?, cosmeticKeys }) → 그릴 { icon, imageUrl } — 인벤토리(lib/inventory.js)와 같은 키 모양으로 cosmeticIconOf. 키가 없으면 null(상품 값 그대로)
export function productIconOf(it) {
  const k = it?.cosmeticKeys;
  if (!k || typeof k !== "object") return null;
  const scenes = scenesOf(k.scene), skins = skinsOf(k.skin), frames = framesOf(k.frame), bars = barsOf(k.bar);
  if (!scenes.length && !skins.length && !frames.length && !bars.length) return null;
  return cosmeticIconOf({
    icon: it.icon, imageUrl: it.imageUrl || it.itemImageUrl,
    ...(scenes.length ? { sceneKey: scenes[0] } : {}),
    ...(skins.length > 1 ? { skinKeys: skins } : skins.length ? { skinKey: skins[0] } : {}),
    ...(frames.length > 1 ? { frameKeys: frames } : frames.length ? { frameKey: frames[0] } : {}),
    ...(bars.length ? { barKey: bars[0] } : {}),
  });
}

// 📌 효과 한 줄(on · scene · skin · frame) → 새 아이템에 채울 값 { icon, name, group } (꾸미기가 아니거나 모르는 키면 null).
//    이름은 추천 아이템과 같은 꼴("카드 배경 · <이름>" · "카드 테두리 · <이름>" · "프로필 테두리 · <이름>"), 그룹은 시즌 2 · 등급 카드 테두리 · 등급 프로필 테두리 · 할로윈(기본 테두리는 그룹 없음)
//    📌 2026-10-15 이름 꼴을 「카드 스킨 · 」→「카드 테두리 · 」, 「아바타 테두리 · 」→「프로필 테두리 · 」로 바꿨다. 실DB 의 옛 이름은 운영자가 나중에 바꾼다 —
//       그때까지 이름 머리말 읽기(lib/itemName.js)는 옛 이름도 같은 분류로, 추천 아이템 등록(presetNamesOf)은 옛 이름도 등록된 것으로 본다
export function cosmeticAutoOf(effect) {
  const on = effect?.on;
  if (on === "cardScene") {
    const k = String(effect?.scene || "");
    const s = SCENE_OF[k];
    if (!s) return null;
    return { icon: `art:${artOfScene(k)}`, name: `카드 배경 · ${s.l}`, group: EVENT_GROUP[k] || "" };
  }
  if (on === "cardBar") {
    const k = String(effect?.bar || "");
    const b = BAR_OF[k];
    if (!b) return null;
    return { icon: `art:${artOfBar(k)}`, name: `레벨바 · ${b.l}`, group: EVENT_GROUP[k] || "" };
  }
  if (on === "cardSkin") {
    const k = String(effect?.skin || "");
    const s = SKIN_OF[k];
    if (!s) return null;
    const group = k.startsWith("rank_") || k === SKIN_RANK_ALL ? "등급 카드 테두리" : k.startsWith("hw_") ? "할로윈" : SEASON2_SKINS.includes(k) ? "시즌 2" : EVENT_GROUP[k] || "";
    return { icon: `art:${artOfSkin(k)}`, name: `카드 테두리 · ${s.l}`, group };
  }
  if (on === "avatarFrame") {
    const k = String(effect?.frame || "");
    if (k === FRAME_ALL) return { icon: `art:${artOfFrame(k)}`, name: "프로필 테두리 · 전체", group: "등급 프로필 테두리" };
    const f = FRAME_OF[k];
    if (!f) return null;
    const group = TIER_FRAME_KEYS.includes(k) ? "등급 프로필 테두리" : k.startsWith("hwf_") ? "할로윈" : k.startsWith("nwf_") ? "시즌 2" : EVENT_GROUP[k] || "";
    return { icon: `art:${artOfFrame(k)}`, name: `프로필 테두리 · ${f.l}`, group };
  }
  return null;
}
