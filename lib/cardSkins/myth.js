// 📌 신화의 새해(2026-12-25 운영자 합격) — 기본 카드 테두리 넷을 다시 그림: 골드(용 비늘 금테 · 여의주) · 오로라(빛 자락 · 침엽수) · 아이스(깎인 얼음 판 · 고드름) · 크림슨(진홍 옻칠 · 불사조 깃).
//    키(gold · aurora · ice · crimson)는 예전 그대로라 가진 사람 · 착용 기록은 그대로, 그림만 바뀐다. 그림 원본 .claude/mockups/base-deco(_port_myth.mjs 가 myth/*.js 로 옮긴다)
//    사이트는 40장 × 90ms 잔잔한 반복(LiveSkin), 봇 · 움직임 줄이기는 멈춘 그림. 폰 · 글 많은 봇 카드는 장식을 줄인 벌(마지막 인자)
//    ⚠️ lib/cardSkins/myth.js 와 bot/src/cardSkins/myth.js 는 같은 파일이다
import { skin, loop } from "./ec.js";
import { border as goldBorder } from "./myth/gold.js";
import { border as auroraBorder } from "./myth/aurora.js";
import { border as iceBorder } from "./myth/ice.js";
import { border as crimsonBorder } from "./myth/crimson.js";

const myth = (key, label, draw, big = 5) =>
  skin(key, label, (P, small, site, thin, cw, ch) => draw(cw, ch, 0, site ? cw < 120 : small), { cells: { small: 3, big }, live: loop(40, 90, (t, thin, cw, ch) => draw(cw, ch, t)) });

export const gold = myth("gold", "골드", goldBorder);
export const aurora = myth("aurora", "오로라", auroraBorder);
export const ice = myth("ice", "아이스", iceBorder);
export const crimson = myth("crimson", "크림슨", crimsonBorder, 4);
