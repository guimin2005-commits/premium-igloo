// 📌 유물 카드 그리기 일꾼(2026-12-27 운영자 "사건의 지평선 때문에 버벅이는 경우") — 한 장에 수십 ms 걸리는 계산 · 그리기를 화면 밖에서 하고 다 된 그림만 보낸다
//   받는 것: { id, w, h, geo(바뀌었을 때만), ... paintRelic 값 } · { drop: id }  보내는 것: { id, u, v } | { id, err }
import { paintRelic } from "./relicPaint";
import { relicPieceCanvas, relicCardCanvas } from "@/lib/relic/thumb";

const geos = new Map(); // 카드마다 자리 — 같은 것을 계속 써야 lib/relic 이 재 둔 값을 다시 쓴다
let a = null, b = null;
self.onmessage = ({ data: o }) => {
  if (o.drop) { geos.delete(o.drop); return; }
  if (o.thumb) { // 멈춘 그림 한 장(app/components/relicThumbs) → { id, blob }
    const { pick, piece, size } = o.thumb, bad = (e) => self.postMessage({ id: o.id, err: String(e?.message || e) });
    try { (piece ? relicPieceCanvas(pick, piece, size) : relicCardCanvas(pick, size)).convertToBlob({ type: "image/png" }).then((blob) => self.postMessage({ id: o.id, blob }), bad); } catch (e) { bad(e); }
    return;
  }
  try {
    if (o.geo) geos.set(o.id, o.geo);
    if (!a) { a = new OffscreenCanvas(o.w, o.h).getContext("2d"); b = new OffscreenCanvas(o.w, o.h).getContext("2d"); }
    for (const x of [a, b]) if (x.canvas.width !== o.w || x.canvas.height !== o.h) { x.canvas.width = o.w; x.canvas.height = o.h; }
    paintRelic(a, b, { ...o, geo: geos.get(o.id) });
    const u = a.canvas.transferToImageBitmap(), v = b.canvas.transferToImageBitmap();
    self.postMessage({ id: o.id, u, v }, [u, v]);
  } catch (e) {
    self.postMessage({ id: o.id, err: String(e?.message || e) });
  }
};
