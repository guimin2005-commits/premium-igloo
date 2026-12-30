// 📌 카드 배경(2026-10-15 — 「카드 스킨」 = 카드 배경 + 카드 테두리). 카드 바탕 장면 전체를 바꾼다 — 카드 테두리(lib/cardSkins)는 그 위에 얹는다.
//    meta: { key, label, src(사이트 그림 — public/), w · h(그림 원래 크기 px), bg(그림 밖 바탕색), foot?(그림 맨 아래 줄 색 — 사이트 카드가 그림보다 길 때 아래를 잇는 색),
//            glow(등급 빛 세기 배율), bar(레벨 막대 모양 — "ghostTrail" | "cloverVine" | ""), clear?(봇 가로 카드 — 구석 글이 있는 카드에서 위에서 건너뛸 칸),
//            anim?(움직이는 배경 — 사이트만: { base, clouds, live, cloudSec } · app/components/SceneBack. 움직임 줄이기 · 봇은 src 멈춘 그림) }
//    그림 원본: scripts/gen-halloween-banner.mjs BANNER=ghostcard(.claude/mockups/ghost-event/cos/card-bg.png → public/card-scenes/sc_ghost.png)
//    ⚠️ 이 폴더는 lib/cardScenes/ 와 bot/src/cardScenes/ 에 같은 파일이 있다(봇은 따로 배포) — 한쪽을 고치면 다른 쪽도 글자 하나까지 똑같이.
//    이 파일 · <키>.js 는 화면도 import 한다 — 그림 데이터는 넣지 않는다. 봇 · 서버 이미지 카드 그림은 art.js(<키>.data.js — scripts/gen-card-scenes.mjs 가 만든다)
import * as sc_ghost from "./sc_ghost.js";
import * as sc_clover from "./sc_clover.js";
import * as sc_eclipse from "./sc_eclipse.js";
import * as sc_ecdawn from "./sc_ecdawn.js";
import * as sc_ecrogue from "./sc_ecrogue.js";
import * as sc_eccave from "./sc_eccave.js";
import * as sc_echome from "./sc_echome.js"; // 항해 진 엔딩 「귀환」(2026-12-30)
import * as sc_ecwhale from "./sc_ecwhale.js"; // 시즌 상점 「여명의 운해 세트」(2026-12-25)
// 📌 상점 테마 「신화의 새해」(2026-12-25)
import * as sc_gold from "./sc_gold.js";
import * as sc_aurora from "./sc_aurora.js";
import * as sc_ice from "./sc_ice.js";
import * as sc_crimson from "./sc_crimson.js";
import * as sc_holynight from "./sc_holynight.js"; // 📌 크리스마스 신화 「홀리 나이트」(2026-12-17)

export const STRING_SCENES = { sc_ghost, sc_clover, sc_eclipse, sc_ecdawn, sc_ecrogue, sc_eccave, sc_ecwhale, sc_echome, sc_holynight, sc_gold, sc_aurora, sc_ice, sc_crimson };
export const sceneMetaOf = (key) => (Object.prototype.hasOwnProperty.call(STRING_SCENES, key) ? STRING_SCENES[key].meta : null);
