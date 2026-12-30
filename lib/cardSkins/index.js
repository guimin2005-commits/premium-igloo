// 📌 시즌 2 「A New World」 카드 스킨(2026-10) — SVG 문자열을 만드는 순수 함수 묶음.
//    deco(w, h, S, site, ctx) → { defs, under, over } — S: 크기 배율(사이트 프로필 카드 1 · 봇 카드 2.2), site: 사이트면 true(아바타 자리를 피한다)
//    사이트 app/components/SkinFrame.js 와 카드 그리기(lib/botCards.js · bot/src/botCards.js 의 SKIN_DECO)가 같이 쓴다.
//    ⚠️ 봇은 따로 배포라 bot/src/cardSkins/ 에 같은 파일 사본이 있다 — 여기를 고치면 거기도 똑같이.
//    등급 색과 헷갈리지 않게 카드를 칠하거나 번지게 하지 않는다 — 도트 칸 · 가는 선만(기존 스킨과 같은 기준)
//    ctx.onScene — 카드 배경(lib/cardScenes)을 낀 카드: 카드 전체를 덮는 바탕 결(무늬 rect · 경위선)은 빼고 테 · 모서리 · 장식 그림만 그린다(배경 위에 테두리)
import * as newworld from "./newworld.js";
import * as chart from "./chart.js";
import * as airship from "./airship.js";
// 📌 등급 카드 스킨 「랭크 깃발」 9종(키 rank_<등급>) — 시즌 티어 보상(UserXp.seasonFrame 등급) · 관리자 등록 아이템. 그림은 rank.js
import { RANK_SKINS, RANK_SKIN_KEYS } from "./rank.js";
// 📌 할로윈 시즌 카드 스킨 6종(2026-10 — 10/10 운영자 "카드 테두리는 진짜 다 예쁜데" 합격본) — 호박 밭 · 유령 파티 · 마녀의 밤 · 사탕 가게 · 달빛 묘지 · 검은 고양이
import * as hw_pumpkin from "./hw_pumpkin.js";
import * as hw_ghost from "./hw_ghost.js";
import * as hw_witch from "./hw_witch.js";
import * as hw_candy from "./hw_candy.js";
import * as hw_grave from "./hw_grave.js";
import * as hw_blackcat from "./hw_blackcat.js";
// 📌 할로윈 「유령 펭귄의 초대」 이벤트 카드 테두리(2026-10) — 카드 배경 「유령 펭귄의 밤」(lib/cardScenes sc_ghost)과 한 벌. 그림은 ev_ghost.js(+ 시안에서 뽑은 칸 ev_ghost.art.js)
import * as ev_ghost from "./ev_ghost.js";
// 📌 친구 초대 전용 카드 테두리 「네잎클로버 덩굴」(2026-10-25) — 프로필 테두리 evf_clover 와 한 벌. 그림은 ev_clover.js
import * as ev_clover from "./ev_clover.js";
// 📌 서버 부스터 전용 카드 테두리 「흩날리는 깃털과 엔젤 링」(2026-10-25) — 프로필 테두리 bsf_aura 와 한 벌. 그림은 bs_feather.js
import * as bs_feather from "./bs_feather.js";
// 📌 시즌 3 일식 카드 테두리 넷(2026-11-07) — 다이아몬드 링 · 다중 노출 · 떠도는 행성 · 각성 결정. 그림은 ec_art.js, 사이트 움직임은 ec_ring.live(app/components/LiveSkin)
import { ec_voyage } from "./voyage.js"; // 📌 항해 전용 「열두 항구」 — 2026-12-31 다시 그림(voyage/art.js)
import { ec_ring, ec_multi, ec_rogue, ec_crystal, ec_cloud } from "./ec.js"; // ec_cloud — 여명의 운해 세트 「꽃구름」(2026-12-25)
// 📌 2026-12-17 크리스마스 카드 테두리 둘 — 황금 종소리 · 한밤의 썰매(11/2 합격 시안). 그림은 xm_art.js(시안 코드를 옮긴 것)
import { xm_bells, xm_sleigh } from "./xm.js";
// 바닥 띠 그림이 레벨 페이지 카드 '1회 획득' 줄을 덮지 않게 — 카드가 아래에 더 비워 줄 높이(hwFloor.js floorRoom)
export { floorRoom } from "./hwFloor.js";
// 📌 신화의 새해(2026-12-25) — 골드 · 오로라 · 아이스 · 크림슨 카드 테두리를 다시 그림(키 그대로 · 그림만 바뀜). 그림은 myth/*.js
import { gold, aurora, ice, crimson } from "./myth.js";
// 📌 랭커 전용 「사자 문고리」 셋(2026-12-30) — 그림은 lion/art.js
import { lion_gold, lion_silver, lion_bronze } from "./lion.js";

export { RANK_SKIN_KEYS };

export const STRING_SKINS = { gold, aurora, ice, crimson, newworld, chart, airship, ...RANK_SKINS, hw_pumpkin, hw_ghost, hw_witch, hw_candy, hw_grave, hw_blackcat, ev_ghost, ev_clover, bs_feather, ec_ring, ec_multi, ec_rogue, ec_crystal, ec_voyage, ec_cloud, xm_bells, xm_sleigh, lion_gold, lion_silver, lion_bronze };
