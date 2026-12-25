// 📌 관리 › 내역 › 구매의 주문 계산(2026-12-24 상점 관리에서 옮김) — 묶기 · 이름 · 분류 · 낸 값. 화면은 BuyTab.tsx
import { groupOrders, orderSummary } from "@/lib/orderGroups";
import { shortNameOf } from "@/lib/itemCategory";
import { priceText } from "@/lib/shopPricing";

export type Order = {
  _id: string; status: string; createdAt: string; itemId?: string; itemRef?: string; itemType?: string; itemName?: string; shortName?: string;
  orderId?: string; bundleName?: string; bundleOrderId?: string; bundleCategoryLabel?: string; categoryLabel?: string; spend?: string;
  userId?: string; userName?: string; nick?: string; contact?: string; adminNote?: string; error?: string; consumedAt?: string | null;
  price?: number; pointOnly?: boolean; billed?: boolean; paidXp?: number; paidPoint?: number; paidCoin?: number; cashbackXp?: number;
};
export type OrderLine = Order & { ids: string[]; rows: Order[]; qty: number; paidQty: number; counts: Record<string, number> };

export const STATUS_LABEL: Record<string, string> = { pending: "대기", completed: "완료", cancelled: "취소", refunded: "환불", expired: "만료" };
export const STATUS_TONE: Record<string, "warn" | "ok" | "bad" | "neutral"> = { pending: "warn", completed: "ok", cancelled: "neutral", refunded: "bad", expired: "neutral" };
export const GONE = ["cancelled", "refunded"];

// 주문 묶기 — 세트 구성 건(bundleName — lib/bundle.js)은 구성 아이템마다 한 줄.
//    한 결제의 구성 건은 orderId · 상품(세트) id 가 모두 같아 groupOrders 가 세트 전체를 한 줄로 묶어 버린다 —
//    묶는 열쇠에만 구성 아이템(itemRef)을 붙이고 묶은 뒤 orderId 를 되돌린다. 같은 구성 여러 개(qty)는 한 줄 "×N". 세트가 아닌 건은 그대로
export const groupLines = (rows: Order[]): OrderLine[] =>
  (groupOrders(rows.map((r) => (r?.bundleName && r.orderId ? { ...r, orderId: `${r.orderId}#${r.itemRef || ""}`, bundleOrderId: r.orderId } : r))) as OrderLine[])
    .map((g) => (g.bundleOrderId ? { ...g, orderId: g.bundleOrderId } : g));
export const nameOf = (o: Order) => o.shortName || shortNameOf(o.itemName || "") || "이름 없는 상품";
export const lineName = (o: OrderLine) => `${nameOf(o)}${o.qty > 1 ? ` ×${o.qty}` : ""}`;
export const kindOf = (o: Order) => (o.bundleName ? o.bundleCategoryLabel || "세트" : o.categoryLabel || "상품");
export const buyerOf = (o: Order) => o.nick || o.userName || o.userId || "";
// 묶음의 다른 상태 — 「사용 1, 환불 1」
export const partsOf = (o: OrderLine) => orderSummary(o).replace(/ · /g, ", ");

// 분류 글자 색 — 코인 금빛 · 강화 주황 · 패스 보라 · 손이 가는 기프트카드 빨강 · 나머지 상품 파랑
const TINT: Record<string, string> = {
  "이벤트 코인": "text-[#9a6a00]", "이벤트 상점": "text-[#9a6a00]", 강화: "text-[#b45309]", "시즌 패스": "text-[#7a3ea8]",
  "퀘스트 바꾸기": "text-[#5a5a5a]", "연료 탱크": "text-[#5a5a5a]", 기프트카드: "text-[#d01634]",
};
export const tintOf = (kind: string) => TINT[kind] || "text-[#3157c8]";

// 낸 값 — 실제로 낸 XP · 빙옥 · 코인. 낸 값이 남지 않은 옛 건만 정가 × 개수로 적는다
export const paidOf = (o: Order) => [
  { v: Number(o.paidXp) || 0, u: "XP", c: "" },
  { v: Number(o.paidPoint) || 0, u: "빙옥", c: "text-[#2d7f75]" },
  { v: Number(o.paidCoin) || 0, u: "코인", c: "text-[#9a6a00]" },
].filter((p) => p.v > 0);
export const paidText = (o: OrderLine): string => {
  const p = paidOf(o);
  if (p.length) return p.map((x) => `${x.v.toLocaleString()} ${x.u}`).join(" + ");
  return o.billed ? (o.pointOnly ? "0 빙옥" : "0 XP") : priceText(o, (o.price || 0) * (o.paidQty || o.qty || 1));
};
// 합계 — 취소 · 환불은 뺀다
export const sumOf = (lines: Order[]) => {
  const n = { XP: 0, 빙옥: 0, 코인: 0 } as Record<string, number>;
  for (const o of lines) if (!GONE.includes(o.status)) for (const p of paidOf(o)) n[p.u] += p.v;
  return Object.entries(n).filter(([, v]) => v > 0).map(([u, v]) => `${v.toLocaleString()} ${u}`).join(", ");
};

// 돌려줄 수 있는 건 — 대기는 취소, 완료는 환불(기프트카드 제외). 이미 쓴 건은 빼고, 최근 것부터
export const refundPool = (o: OrderLine) => {
  const want = o.status === "pending" ? "pending" : "completed";
  return (o.rows || [])
    .filter((r) => r.status === want && !r.consumedAt && (want === "pending" || r.itemType !== "physical"))
    .sort((a, b) => String(b._id).localeCompare(String(a._id)));
};
