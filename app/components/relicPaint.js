// 📌 유물 카드 한 장을 두 판(아래 · 위)에 그린다 — 화면 밖 일꾼(relic.worker)과 화면(일꾼을 못 쓰는 브라우저)이 같이 쓴다. 그림은 lib/relic 그대로
//   o: { geo, pick, pct, t(0~1), lvP(레벨업 진행 0~1 · 없으면 null), lvFrom, linkT, cardW(카드 폭 — 밖으로 나온 테두리 여백 계산) }
import { relicLayers, levelUpState, setGeo } from "@/lib/relic";
import { drawFrag } from "@/lib/relic/draw";
import { outBorderOf, OUT } from "@/lib/relic/out";

export function paintRelic(a, b, { geo, pick, pct, t, lvP, lvFrom, linkT, cardW }) {
  setGeo(geo);
  const w = a.canvas.width, f = Math.floor(t * 64), lv = lvP == null ? null : levelUpState(pick.core, lvP, { pct0: lvFrom, pct1: pct });
  const L = relicLayers(pick.core, t, f, { ...pick, pct, lv, linkT, outBorder: outBorderOf(pick.border) });
  if (L.body) {
    const pad = (OUT * geo.W) / (cardW || geo.W), sc = w / (geo.W + pad * 2); // pad — 그림 px 로(카드 폭을 칸 정수배로 맞춘 만큼)
    drawFrag(a, L.floor, L.cells, sc, { pad });
    drawFrag(a, L.under, L.cells, sc, { pad, keep: true, clip: L.body });
    drawFrag(b, L.over, L.cells, sc, { pad, clip: L.body });
    drawFrag(b, L.edge, L.cells, sc, { pad, keep: true });
  } else {
    const sc = w / geo.W;
    drawFrag(a, L.under, L.cells, sc);
    drawFrag(b, L.over, L.cells, sc);
  }
}
