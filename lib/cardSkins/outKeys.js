// 📌 카드 밖으로 나오는 테두리 키 — 카드 상자는 이것만 읽는다(그림 코드를 같이 싣지 않게)
//    앞 넷은 새로 그린 그림(./out.js), 나머지와 랭크는 원래 그림 파일이 밖까지 그린다(ctx.out — rank · ec · ev_ghost · bs_feather · xm · hw · ev_clover · 시즌 2)
//    꽃구름(ec_cloud)은 카드 밖에서 테두리 없이 풀려 사라진다(./cloud_out.js — 2026-12-27 운영자 "연하게 사라지게"). 여기서 키를 빼면 카드 안에만 있는 원래 그림으로 돌아간다
const OUT_KEYS = [
  "gold", "aurora", "ice", "crimson", "ec_voyage", "ev_ghost", "bs_feather", "ev_clover", "xm_bells", "xm_sleigh",
  "ec_ring", "ec_multi", "ec_rogue", "ec_crystal", "ec_cloud", "hw_pumpkin", "hw_ghost", "hw_witch", "hw_candy", "hw_grave", "hw_blackcat", "airship", "newworld", "chart",
];
export const isOutSkin = (key) => OUT_KEYS.includes(key) || (String(key || "").startsWith("rank_") && key !== "rank_all");
