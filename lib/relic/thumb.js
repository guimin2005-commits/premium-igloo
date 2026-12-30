// 📌 유물 멈춘 그림(data URL) — 인벤토리 칸 · 꾸미기 창 고르기 칸. 화면에서만 부른다(캔버스)
//   relicCardThumb: 미리보기 카드 한 장(글자 없음, 사진 자리 「닉」 대신 빈 원) · relicPieceThumb: 그 조각만 잘라(시안 relicui.mjs 와 같은 자리)
import { relicLayers, setGeo, normPick, PREVIEW_GEO } from "./index.js";
import { drawFrag } from "./draw.js";
import { outBorderOf, OUT } from "./out.js";

const cache = new Map();
// 화면이면 캔버스, 일꾼(app/components/relic.worker)이면 화면 밖 캔버스
const newCanvas = () => (typeof document === "undefined" ? new OffscreenCanvas(1, 1) : document.createElement("canvas"));
const keyOf = (...a) => JSON.stringify(a);
//   📌 2026-12-27 카드 밖으로 나오는 테두리(렌즈 테 · 지평선 잠식) — 사방 18px 넓은 판에 그린다(cv.pad). 카드 그림은 그만큼 살짝 작아지고 둘레는 투명
function render(pick, only, scale) {
  setGeo(PREVIEW_GEO);
  const p = normPick(pick), ob = !only || only === "border" ? outBorderOf(p.border) : null, pad = ob ? OUT : 0;
  const L = relicLayers(p.core, 0.3, 19, { ...p, pct: 0.49, only, link: false, outBorder: ob });
  const cv = newCanvas();
  cv.width = Math.round((360 + pad * 2) * scale);
  cv.height = Math.round((556 + pad * 2) * scale);
  cv.pad = pad;
  const ctx = cv.getContext("2d");
  if (ob) {
    const top = newCanvas();
    top.width = cv.width; top.height = cv.height;
    const b = top.getContext("2d");
    drawFrag(ctx, L.floor, L.cells, scale, { pad });
    if (L.under) drawFrag(ctx, L.under, L.cells, scale, { pad, keep: true, clip: L.body });
    if (L.body) drawFrag(b, L.over, L.cells, scale, { pad, clip: L.body });
    drawFrag(b, L.edge || L.over, L.cells, scale, { pad, keep: true });
    ctx.drawImage(top, 0, 0);
    return cv;
  }
  if (L.under) drawFrag(ctx, L.under, L.cells, scale);
  if (L.over) {
    const ov = newCanvas();
    ov.width = cv.width; ov.height = cv.height;
    drawFrag(ov.getContext("2d"), L.over, L.cells, scale);
    ctx.drawImage(ov, 0, 0);
  }
  return cv;
}
const CROP = { frame: [0, 0, 152, 152], border: [190, 0, 170, 170], bg: [0, 0, 250, 250], bar: [118, 287, 104, 104] };
export function relicPieceCanvas(pick, piece, out = 160) {
  const cv = render(pick, piece, 2), [x, y, w, h] = CROP[piece];
  const o = newCanvas();
  o.width = out; o.height = out;
  const ctx = o.getContext("2d");
  if (piece === "border") { ctx.fillStyle = "#121216"; ctx.fillRect(0, 0, out, out); }
  if (piece === "frame") { ctx.fillStyle = "rgba(255,255,255,0.08)"; ctx.beginPath(); ctx.arc(((76 - x) / w) * out, ((76 - y) / h) * out, (34 / w) * out, 0, Math.PI * 2); ctx.fill(); }
  ctx.imageSmoothingEnabled = piece === "bg";
  const sx = cv.pad ? x + cv.pad + 16 : x, sy = cv.pad ? y + 2 : y; // 밖으로 나온 테두리 — 오른쪽 위 모서리를 둘레까지 보이게
  ctx.drawImage(cv, sx * 2, sy * 2, w * 2, h * 2, 0, 0, out, out);
  return o;
}
export function relicCardCanvas(pick, width = 120) {
  const cv = render(pick, null, 1);
  const o = newCanvas();
  o.width = width * 2; o.height = Math.round((556 * width * 2) / 360);
  const ctx = o.getContext("2d");
  ctx.drawImage(cv, 0, 0, o.width, o.height);
  return o;
}
// 화면에서 바로 그리기 — 일꾼을 못 쓰는 브라우저만(app/components/relicThumbs)
const urlOf = (k, make) => { if (!cache.has(k)) cache.set(k, make().toDataURL("image/png")); return cache.get(k); };
export const relicPieceThumb = (pick, piece, out = 160) => urlOf(keyOf("p", normPick(pick), piece, out), () => relicPieceCanvas(pick, piece, out));
export const relicCardThumb = (pick, width = 120) => urlOf(keyOf("c", normPick(pick), width), () => relicCardCanvas(pick, width));
