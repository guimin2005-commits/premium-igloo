// 📌 상품 폼 공용 로직 — 상점 인라인 폼(ArcticShopBody)과 관리자 상품 화면(admin/shop)이 함께 쓴다.
//    두 폼이 따로 굴러가면 "등록된 아이템 선택" 같은 규칙이 한쪽에서만 고쳐져 조용히 갈라진다.
//    화면(JSX)은 각자 두되 상태 모양·기간 계산·유형 전환·아이템 적용은 여기 한 곳에서 정한다.

import { isItemType, ITEM_TYPE_OPTIONS } from "@/lib/items";
import { POINT_RATE, xpToPoint, pointToXp } from "@/lib/pointRate";
import { pointSaleFloor } from "@/lib/shopPricing";
import { unitSaleAllowed, clampPerOrder, DEFAULT_PER_ORDER } from "@/lib/unitSale";
import { isBackdropKey } from "@/lib/itemBackdrops";
import { BUNDLE_TYPE, BUNDLE_MAX, BUNDLE_DAYS_MAX, normalizeBundle, partialValues } from "@/lib/bundle";
import { hasConsumable } from "@/lib/itemEffects";

// 📌 세트 구성 한 줄(lib/bundle.js) — 숫자 칸은 비울 수 있어야 해서 문자열로 든다.
//    timed: 기간제 구성(days 일) · 아니면 영구. qty: 개수(역할 없는 영구 · 쌓이는 아이템만 2 이상 — canStackInBundle). value: 몸값 XP(빙옥 전용 세트여도 XP — 서버 저장값 그대로)
//    key 는 화면 줄 키(저장하지 않는다)
export type BundleRow = { key: string; itemId: string; timed: boolean; days: string; qty: string; value: string };
const newRowKey = () => Math.random().toString(36).slice(2, 10);
export const newBundleRow = (itemId: string): BundleRow => ({ key: newRowKey(), itemId, timed: false, days: "", qty: "1", value: "" });
export const isBundleForm = (f: ProductForm | null | undefined) => f?.type === BUNDLE_TYPE;

// 📌 세트 구성에 2개 이상 넣을 수 있는 아이템인가 — 서버(lib/bundle componentProblem)와 같은 조건: 역할 없고 쌓이는 아이템.
//    쌓임은 관리자 아이템 목록 API 의 stackable, 없으면 서버 stackableIdsOf 와 같은 기준(소모형 효과 · 1개 단위로 파는 상품이 가리킴)
type StackItem = { _id?: unknown; type?: string; roleId?: string; stackable?: boolean; effects?: unknown };
type StackShop = { itemId?: unknown; type?: string; unitSale?: boolean };
export const canStackInBundle = (item: StackItem | null | undefined, shops: readonly StackShop[] = []) => {
  if (!item || item.type === "physical" || String(item.roleId || "").trim()) return false;
  if (typeof item.stackable === "boolean") return item.stackable;
  const id = String(item._id || "");
  return hasConsumable(item) || shops.some((s) => s?.type !== BUNDLE_TYPE && !!s?.unitSale && String(s?.itemId || "") === id);
};

export type ProductForm = {
  id: string;
  // 등록된 아이템(models/Item) 참조 — "" 이면 직접 설정. 값이 있으면 표기 필드는 잠기고 서버가 다시 복사한다
  itemId: string;
  // 연동한 아이템의 이미지 스냅샷 — 미리보기용. 서버는 이 값을 무시하고 Item 에서 다시 읽는다
  itemImageUrl: string;
  name: string;
  description: string;
  // 상품 고유 이미지 — 연동 여부와 무관하게 편집한다. 비우면 아이템 이미지 → 아이콘 순으로 보인다
  imageUrl: string;
  icon: string;
  color: string;
  // 📌 카드 배경 장면 키(lib/itemBackdrops.js) — "" 이면 기본 바탕. 상품 고유 값이라 아이템을 연동해도 잠그지 않는다
  backdrop: string;
  type: string;
  roleId: string;
  roleName: string;
  detachOnSeason: boolean;
  // 📌 빙옥 전용 결제 — 켜면 가격 칸(price · price7 · price30 · priceInf)은 빙옥 단위다. 저장할 때 ×10,000 해 XP 로 보낸다(toPayload)
  pointOnly: boolean;
  // 📌 빙옥 값(개수) — XP 값과 따로 매긴다. 비우면 1 빙옥 = 10,000 XP 로 섞어 낸다. 빙옥 전용 · 기간제에서는 쓰지 않는다(lib/shopPricing isDual)
  pointPrice: string;
  // 📌 이벤트 테마 키(lib/shopThemes.js — "halloween" · 관리자가 만든 테마) — 그 테마 탭에 모인다. "" = 없음.
  //    저장된 값을 그대로 든다(지운 테마 키여도 — 고르기 칸이 「지운 테마」로 보이고, 저장하면 서버가 "" 로 정리한다)
  theme: string;
  // 📌 세트 카드 그림 모양(세트만) — "" 겹친 카드 · "combo" 구성 합치기(app/arctic/CardArt BundleArt)
  setArt: string;
  price: string;
  discountPct: string;
  // 할인 종료 — datetime-local 값(KST "YYYY-MM-DDTHH:mm"). 비우면 기한 없음
  discountUntil: string;
  // 📌 판매 종료 — 할인 종료와 같은 모양(KST). 지나면 상점에서 빠지고 구매가 막힌다(lib/saleWindow). 비우면 끝 없음
  saleUntil: string;
  // 📌 판매 시작 — 같은 모양(KST). 그 전에는 유저에게 안 보이고 살 수 없다(lib/saleWindow). 비우면 바로
  saleFrom: string;
  stock: string;
  // 편집을 시작할 때의 재고(-1 = 무제한) — 서버가 그 사이 팔린 수량을 되살리지 않게 바꾼 폭만 반영한다
  stockBase: string;
  sortOrder: string;
  active: boolean;
  // 📌 기간 판매 — timed: 7일 · 30일 기간을 판다. withInf: 기간과 나란히 무제한도 판다(timed 일 때만 뜻이 있다).
  //    판매 방식(saleModeOf): 무제한 = 둘 다 꺼짐 · 기간제 = timed · 기간제 + 무제한 = timed + withInf
  timed: boolean;
  withInf: boolean;
  price7: string;
  price30: string;
  // 기간제 + 무제한일 때 무제한 가격. 무제한만 팔 때는 price(정가)가 그 값이다
  priceInf: string;
  // 📌 1개 단위 판매(lib/unitSale.js) — 기간제(timed)와 함께 켤 수 없다. 판매 방식 세 갈래(saleModeOf)로 고른다
  unitSale: boolean;
  // 1회 최대 수량(1~99) — 1개 단위일 때만 저장된다
  maxPerOrder: string;
  // 📌 세트 구성(type "bundle" 일 때만 저장 — 다른 유형으로 옮겨도 줄은 남겨 두고 보내지 않는다)
  bundle: BundleRow[];
};

export const EMPTY_PRODUCT_FORM: ProductForm = {
  id: "",
  itemId: "",
  itemImageUrl: "",
  name: "",
  description: "",
  imageUrl: "",
  icon: "",
  color: "",
  backdrop: "",
  type: "role",
  roleId: "",
  roleName: "",
  detachOnSeason: false,
  pointOnly: false,
  pointPrice: "",
  theme: "",
  setArt: "",
  price: "",
  discountPct: "",
  discountUntil: "",
  saleUntil: "",
  saleFrom: "",
  stock: "",
  stockBase: "",
  sortOrder: "",
  active: true,
  timed: false,
  withInf: false,
  price7: "",
  price30: "",
  priceInf: "",
  unitSale: false,
  maxPerOrder: String(DEFAULT_PER_ORDER),
  bundle: [],
};

// 📌 상품 유형 고르기 — 아이템 유형 다섯 + 세트(lib/bundle.js). 세트는 상품에만 있다(아이템 등록에는 없다)
export const PRODUCT_TYPE_OPTIONS = [...ITEM_TYPE_OPTIONS, { v: BUNDLE_TYPE, l: "세트" }];

// 📌 판매 방식 — 무제한 · 기간제 · 기간제 + 무제한 · 1개 단위(수량 판매). 네 칸 고정(고를 수 없는 칸도 자리를 지킨다)
//    무제한 = 정가 한 값(durations 비움) · 기간제 = 7일 · 30일만 · 기간제 + 무제한 = 7일 · 30일 + 무제한(days 0)
export type SaleMode = "forever" | "timed" | "both" | "unit";
export const SALE_MODES: { v: SaleMode; l: string }[] = [
  { v: "forever", l: "무제한" },
  { v: "timed", l: "기간제" },
  { v: "both", l: "기간제 + 무제한" },
  { v: "unit", l: "1개 단위" },
];
export const saleModeOf = (f: ProductForm | null | undefined): SaleMode =>
  f?.unitSale ? "unit" : f?.timed ? (f.withInf ? "both" : "timed") : "forever";
// 1개 단위로 팔 수 있는 폼인가 — 역할 없는 아이템 · 꾸미기만(연결 아이템이면 그 아이템의 유형 · 역할)
export const unitSaleOk = (f: ProductForm | null | undefined) => !!f && unitSaleAllowed(f.type, f.roleId);
// 판매 방식 바꾸기 — 1개 단위를 못 고르는 폼이면 그대로 둔다(부르는 쪽이 알림을 띄운다).
//    무제한 값은 정가(무제한만) ↔ 무제한 칸(기간제 + 무제한)을 오가므로, 옮겨 갈 칸이 비어 있으면 넣어 둔 값을 옮겨 준다
export const setSaleMode = (f: ProductForm, mode: SaleMode): ProductForm => {
  if (mode === "unit" && !unitSaleOk(f)) return f;
  const next: ProductForm = { ...f, timed: mode === "timed" || mode === "both", withInf: mode === "both", unitSale: mode === "unit" };
  if (mode === "both" && !String(f.priceInf ?? "").trim() && !f.timed) next.priceInf = f.price;
  if ((mode === "forever" || mode === "unit") && !String(f.price ?? "").trim() && f.timed && f.withInf) next.price = f.priceInf;
  return next;
};
// 지급할 역할 고르기 — 역할이 생기면 1개 단위는 끈다(역할은 여러 개 가질 수 없다)
export const pickRole = (f: ProductForm, roleId: string): ProductForm => ({ ...f, roleId, unitSale: roleId ? false : f.unitSale });

// 폼 소스 — 직접 설정 | 등록된 아이템
export const SOURCE_OPTIONS = [
  { v: "custom", l: "직접 설정" },
  { v: "item", l: "등록된 아이템" },
];
export const sourceOf = (f: ProductForm | null | undefined) => (f?.itemId ? "item" : "custom");
export const isLinked = (f: ProductForm | null | undefined) => !!f?.itemId;

// 📌 가격 칸 단위 — 빙옥 전용이면 빙옥, 아니면 XP. 저장값(XP) ↔ 입력칸 값을 여기서만 바꾼다
export const formUnit = (f: ProductForm | null | undefined) => (f?.pointOnly ? "빙옥" : "XP");
const PRICE_KEYS = ["price", "price7", "price30", "priceInf"] as const;
// 저장값(XP) → 입력칸 값. 빙옥 전용이면 빙옥(저장값은 10,000 의 배수라 끝전이 없다 — 옛 값은 올림)
const toField = (xp: any, pointOnly: boolean) => {
  if (xp == null || xp === "") return "";
  return String(pointOnly ? xpToPoint(xp) : xp);
};
// 입력칸 값 → 저장할 XP
const toXpValue = (v: string, pointOnly: boolean) => {
  const n = Math.max(0, Math.floor(Number(v) || 0));
  return pointOnly ? pointToXp(n) : n;
};

// 저장된 상품의 기간 옵션 — 값이 있는 것만. 기간(1일 이상) · 무제한(days 0)
type SavedDuration = { days?: number; price?: number };
const savedDurations = (it: { durations?: SavedDuration[] } | null | undefined): SavedDuration[] => (Array.isArray(it?.durations) ? it.durations : []);
const timedDurations = (it: { durations?: SavedDuration[] } | null | undefined) => savedDurations(it).filter((d) => Number(d?.days) > 0 && Number(d?.price) > 0);
const infDuration = (it: { durations?: SavedDuration[] } | null | undefined) => savedDurations(it).find((d) => Number(d?.days) === 0 && Number(d?.price) > 0) || null;

// 저장된 세트 구성 → 폼 줄(lib/bundle.js normalizeBundle 로 모양을 맞춘 뒤)
type SavedComp = { itemId?: unknown; days?: unknown; qty?: unknown; value?: unknown };
const rowsFromBundle = (list: SavedComp[] | null | undefined): BundleRow[] =>
  normalizeBundle(Array.isArray(list) ? list : []).map((c) => ({
    key: newRowKey(),
    itemId: c.itemId,
    timed: c.days > 0,
    days: c.days > 0 ? String(c.days) : "",
    qty: String(c.qty || 1),
    value: c.value > 0 ? String(c.value) : "",
  }));

// 저장된 상품 → 폼. 기존 기간·시즌 설정을 입력칸으로 되돌린다 (안 채우면 수정 저장할 때마다 조용히 꺼진다)
//    빙옥 전용이면 가격 칸은 빙옥으로 되돌린다
export const formFromShopItem = (it: any): ProductForm => ({
  id: it._id,
  itemId: it.itemId || "",
  itemImageUrl: it.itemImageUrl || "",
  name: it.name || "",
  description: it.description || "",
  imageUrl: it.imageUrl || "",
  icon: it.icon || "",
  color: it.color || "",
  // 목록에서 빠진 옛 키는 비운다 — 고를 수 없는 장면이 선택된 채로 남지 않게
  backdrop: isBackdropKey(it.backdrop) ? String(it.backdrop) : "",
  // 세트(lib/bundle.js)는 아이템 유형이 아니라 따로 본다 — 예전엔 "role" 로 읽혀 수정 저장하면 세트가 역할 상품이 됐다
  type: isItemType(it.type) || it.type === BUNDLE_TYPE ? it.type : "role",
  roleId: it.roleId || "",
  roleName: it.roleName || "",
  detachOnSeason: !!it.detachOnSeason,
  pointOnly: !!it.pointOnly,
  pointPrice: Number(it.pointPrice) > 0 ? String(it.pointPrice) : "",
  theme: typeof it.theme === "string" ? it.theme : "",
  setArt: it.setArt === "combo" ? "combo" : "",
  price: toField(it.price, !!it.pointOnly),
  discountPct: it.discountPct ? String(it.discountPct) : "",
  discountUntil: toKstInput(it.discountUntil),
  saleUntil: toKstInput(it.saleUntil),
  saleFrom: toKstInput(it.saleFrom),
  stock: it.stock < 0 || it.stock == null ? "" : String(it.stock),
  stockBase: String(it.stock ?? -1),
  sortOrder: String(it.sortOrder || 0),
  active: it.active !== false,
  // 기간(7일 · 30일)이 하나라도 있어야 기간제 — 무제한(days 0) 하나만 있는 옛 값은 무제한 판매로 읽는다(정가가 그 값)
  timed: !it.unitSale && timedDurations(it).length > 0,
  withInf: !it.unitSale && timedDurations(it).length > 0 && infDuration(it) != null,
  price7: toField(it.durations?.find((d: any) => d.days === 7)?.price, !!it.pointOnly),
  price30: toField(it.durations?.find((d: any) => d.days === 30)?.price, !!it.pointOnly),
  priceInf: toField(infDuration(it)?.price, !!it.pointOnly),
  unitSale: !!it.unitSale,
  maxPerOrder: String(it.unitSale ? clampPerOrder(it.maxPerOrder || DEFAULT_PER_ORDER) : DEFAULT_PER_ORDER),
  bundle: it.type === BUNDLE_TYPE ? rowsFromBundle(it.bundle) : [],
});

// 📌 빙옥 전용 켜기 · 끄기 — 입력해 둔 값은 같은 값어치로 바꿔 둔다(XP → 빙옥은 올림, 빙옥 → XP 는 ×10,000)
export const setPointOnly = (f: ProductForm, on: boolean): ProductForm => {
  if (!!f.pointOnly === on) return f;
  const next: ProductForm = { ...f, pointOnly: on };
  for (const k of PRICE_KEYS) {
    const v = String(f[k] ?? "").trim();
    if (!v || !(Number(v) > 0)) continue;
    next[k] = on ? String(xpToPoint(Number(v))) : String(pointToXp(Math.floor(Number(v))));
  }
  return next;
};

// 📌 가격 칸 아래 계산 한 줄(관리자 화면) — 입력할 때마다 바로 계산한다. 사용자가 직접 요청한 안내(빙옥 계산 방식)
//    일반: "빙옥으로 내면 N 빙옥 · 1 빙옥 = 10,000 XP" · 빙옥 전용: "N 빙옥 = N×10,000 XP 상당"
export const priceCalc = (f: ProductForm | null | undefined, raw: string | number) => {
  const n = Math.max(0, Math.floor(Number(raw) || 0));
  if (!n) return "";
  if (!f?.pointOnly && Number(f?.pointPrice) > 0) return ""; // 빙옥 값을 따로 적었다
  return f?.pointOnly
    ? `${n.toLocaleString()} 빙옥 = ${pointToXp(n).toLocaleString()} XP 상당`
    : `빙옥으로 내면 ${xpToPoint(n).toLocaleString()} 빙옥 · 1 빙옥 = ${POINT_RATE.toLocaleString()} XP`;
};
// 기간별 가격 칸이 좁을 때의 한 줄 요약 — "빙옥으로 내면 7일 30 · 30일 100 빙옥" / "7일 30,000 · 30일 100,000 XP 상당"
export const durationsCalc = (f: ProductForm | null | undefined) => {
  if (!f) return "";
  const list = ([["price7", "7일"], ["price30", "30일"], ...(f.withInf ? [["priceInf", "무제한"]] : [])] as const)
    .map(([k, l]) => ({ l, n: Math.max(0, Math.floor(Number(f[k as "price7" | "price30" | "priceInf"]) || 0)) }))
    .filter((x) => x.n > 0);
  if (!list.length) return "";
  return f.pointOnly
    ? `${list.map((x) => `${x.l} ${pointToXp(x.n).toLocaleString()}`).join(" · ")} XP 상당`
    : `빙옥으로 내면 ${list.map((x) => `${x.l} ${xpToPoint(x.n).toLocaleString()}`).join(" · ")} 빙옥`;
};
// 할인 뒤 판매가 — 입력칸 단위 그대로. 상점 · 결제와 같은 계산(lib/shopPricing applyDiscount):
//    빙옥 전용은 XP 로 할인한 뒤 빙옥 단위로 내린다(2026-10-04 — 할인이 빙옥 값에 반영되게) — 정가가 1 빙옥 이상이면 최소 1 빙옥(pointSaleFloor).
//    할인이 없으면 정가 그대로
export const formSalePrice = (f: ProductForm | null | undefined, raw: string | number, pct: number) => {
  const xp = toXpValue(String(raw ?? ""), !!f?.pointOnly);
  if (!(pct > 0)) return f?.pointOnly ? xpToPoint(xp) : xp;
  const sale = Math.max(0, Math.floor((xp * (100 - pct)) / 100));
  return f?.pointOnly ? pointSaleFloor(xp, sale) / POINT_RATE : sale;
};

// 📌 기간제 — 값을 매긴 기간만 판매 목록에 올린다. 기간제 + 무제한이면 무제한(days 0)을 나란히 붙인다
//    값은 입력칸 단위 그대로다(빙옥 전용이면 빙옥) — 서버로 보낼 때 toPayload 가 XP 로 바꾼다
const intOf = (v: string) => Math.max(0, Math.floor(Number(v) || 0));
export const buildDurations = (f: ProductForm | null | undefined) => {
  // 세트는 기간제 가격표를 쓰지 않는다(구성마다 기간 — lib/bundle.js)
  if (!f?.timed || f.unitSale || f.type === "physical" || f.type === BUNDLE_TYPE) return [];
  return [
    { days: 7, price: intOf(f.price7) },
    { days: 30, price: intOf(f.price30) },
    ...(f.withInf ? [{ days: 0, price: intOf(f.priceInf) }] : []),
  ].filter((d) => d.price > 0);
};

// 📌 저장 전 확인 — 판매 방식마다 꼭 필요한 값. 두 폼(관리자 상품 관리 · 상점 인라인)이 같은 문구로 막는다. 문제가 없으면 ""
export const saleModeError = (f: ProductForm | null | undefined) => {
  if (!f) return "";
  // 세트는 정가 한 값(판매 방식을 고르지 않는다)
  const mode = f.type === "physical" || f.type === BUNDLE_TYPE ? "forever" : saleModeOf(f);
  if (mode === "forever" || mode === "unit") return intOf(f.price) > 0 ? "" : "가격을 입력해 주세요.";
  if (!(intOf(f.price7) > 0 || intOf(f.price30) > 0)) return "기간 가격(7일 · 30일)을 하나 이상 입력해 주세요.";
  if (mode === "both" && !(intOf(f.priceInf) > 0)) return "무제한 가격을 입력해 주세요.";
  return "";
};

// 📌 세트 구성 → 저장할 bundle 배열(서버 계약 lib/bundle.js normalizeBundle 과 같은 모양). 세트가 아니면 []
//    기간제 구성은 1개(쌓기는 영구만), 몸값은 XP 그대로
export const bundlePayload = (f: ProductForm | null | undefined) =>
  f?.type === BUNDLE_TYPE
    ? normalizeBundle((f.bundle || []).map((r) => ({
        itemId: r.itemId,
        days: r.timed ? intOf(r.days) : 0,
        qty: r.timed ? 1 : Math.max(1, intOf(r.qty)),
        value: intOf(r.value),
      })))
    : [];
// 몸값을 일부 구성에만 적으면 저장을 막는다 — 상품 저장 API(app/api/shop/items)와 같은 문구
export const BUNDLE_VALUE_ERROR = "몸값은 모든 구성에 적거나 모두 비워 주세요.";
// 세트 저장 전 확인 — 2 ~ 12줄, 기간제 줄은 기간(일), 몸값은 모두 적거나 모두 비움(서버와 같은 partialValues). 문제가 없으면 ""
export const bundleError = (f: ProductForm | null | undefined) => {
  if (f?.type !== BUNDLE_TYPE) return "";
  const rows = f.bundle || [];
  if (rows.length < 2) return "세트에는 아이템을 2개 이상 넣어 주세요.";
  if (rows.length > BUNDLE_MAX) return `세트에는 아이템을 ${BUNDLE_MAX}개까지 넣을 수 있습니다.`;
  const bad = rows.findIndex((r) => r.timed && !(intOf(r.days) >= 1 && intOf(r.days) <= BUNDLE_DAYS_MAX));
  if (bad >= 0) return `구성 ${bad + 1}번째 줄의 기간(1 ~ ${BUNDLE_DAYS_MAX.toLocaleString()}일)을 입력해 주세요.`;
  if (partialValues(bundlePayload(f))) return BUNDLE_VALUE_ERROR;
  return "";
};
// 구성 몸값 합(정가 합, XP)
export const bundleValueSum = (f: ProductForm | null | undefined) =>
  f?.type === BUNDLE_TYPE ? (f.bundle || []).reduce((s, r) => s + intOf(r.value), 0) : 0;
// 몸값을 일부만 적었으면 빈 줄 수 — 저장이 막힌다(bundleError · BUNDLE_VALUE_ERROR). 모두 적었거나 모두 비웠으면 0
export const bundleBlankValues = (f: ProductForm | null | undefined) => {
  const rows = f?.type === BUNDLE_TYPE ? f.bundle || [] : [];
  const blank = rows.filter((r) => !(intOf(r.value) > 0)).length;
  return blank && blank < rows.length ? blank : 0;
};

// 📌 저장할 정가(price) — 무제한 · 1개 단위는 입력한 정가. 기간제는 따로 입력하지 않는다:
//    상점 카드가 크게 거는 값(무제한, 없으면 가장 긴 기간 — lib/shopPricing cardPick)을 표시 · 정렬 기준가로 넣는다
export const basePriceOf = (f: ProductForm) => {
  const list = buildDurations(f);
  if (!list.length) return f.price;
  const inf = list.find((d) => d.days === 0);
  const longest = list.filter((d) => d.days > 0).sort((a, b) => b.days - a.days)[0];
  return String((inf || longest)?.price ?? f.price);
};

// 유형을 바꾸면 그 유형에 없는 설정을 함께 끈다 — 감춰진 채로 저장되면 안 된다.
//   기프트카드는 기간 개념이 없고, 권한은 역할이 곧 디스코드 기능이라 시즌에 떼면 기능이 사라진다.
//   📌 새로 만드는 상품은 기프트카드로 바꾸면 빙옥 전용을 켜 두고(끌 수 있다), 기프트카드에서 다른 유형으로 옮기면 끈다.
//      그 밖의 유형끼리 옮길 때와 저장된 상품은 손대지 않는다(직접 켠 값을 지우지 않게)
const autoPointOnly = (f: ProductForm, v: string): ProductForm =>
  f.id || f.type === v ? f : v === "physical" ? setPointOnly(f, true) : f.type === "physical" ? setPointOnly(f, false) : f;
export const pickType = (f: ProductForm, v: string): ProductForm => {
  // 📌 세트(lib/bundle.js) — 아이템 연결 · 역할 · 기간제 가격표 · 1개 단위 · 시즌 떼기를 쓰지 않는다. 기간제 + 무제한이던 값은 정가 칸으로 옮긴다
  if (v === BUNDLE_TYPE) {
    const base = autoPointOnly(f, v);
    return {
      ...base,
      type: v,
      itemId: "",
      itemImageUrl: "",
      roleId: "",
      roleName: "",
      timed: false,
      withInf: false,
      unitSale: false,
      detachOnSeason: false,
      price: !String(base.price ?? "").trim() && base.timed && base.withInf ? base.priceInf : base.price,
    };
  }
  const base = autoPointOnly(f, v);
  const roleId = v === "physical" || v === "cosmetic" ? "" : f.roleId;
  return {
    ...base,
    type: v,
    roleId,
    timed: v === "physical" ? false : f.timed,
    withInf: v === "physical" ? false : f.withInf,
    detachOnSeason: v === "physical" || v === "perk" || v === "cosmetic" ? false : f.detachOnSeason,
    // 1개 단위는 역할 없는 아이템 · 꾸미기만 — 다른 유형으로 옮기면 끈다
    unitSale: f.unitSale && unitSaleAllowed(v, roleId),
  };
};

// 등록된 아이템을 고르면 표기 필드를 채우고 잠근다. 가격·기간·할인·재고·판매·정렬은 그대로 둔다.
//   상품 이미지(imageUrl)는 상품 고유 값이라 덮지 않는다 — 아이템 이미지는 itemImageUrl 로만 따라온다.
export const applyItem = (f: ProductForm, item: any): ProductForm => {
  const type = isItemType(item?.type) ? item.type : "item";
  // 유형이 바뀌면 새 상품의 빙옥 전용 기본값도 pickType 과 같이 따라간다
  const base = autoPointOnly(f, type);
  return {
    ...base,
    itemId: String(item?._id || ""),
    itemImageUrl: item?.imageUrl || "",
    name: item?.name || "",
    description: item?.description || "",
    icon: item?.icon || "",
    color: item?.color || "",
    type,
    roleId: item?.roleId || "",
    roleName: item?.roleName || "",
    detachOnSeason: type === "role" ? !!item?.detachOnSeason : false,
    timed: type === "physical" ? false : f.timed,
    withInf: type === "physical" ? false : f.withInf,
    // 역할이 연결된 아이템 · 1개 단위가 안 되는 유형이면 끈다
    unitSale: f.unitSale && unitSaleAllowed(type, item?.roleId || ""),
  };
};

// 📌 직접 설정 → 등록된 아이템 → 직접 설정(2026-10-11 운영자 "직접 설정 가면 상품명 · 설명 자동으로 적히는 거 수정 · 미리 안 골라지게"):
//    「등록된 아이템」을 눌러도 아이템을 저절로 고르지 않는다(화면이 고르기 칸만 연다). 아이템을 고르기 직전의 직접 설정 값을 customSnapOf 로 잡아 두고,
//    직접 설정으로 돌아가면 그 값(표기 · 판매 방식 · 빙옥 전용)으로 되돌린다. 잡아 둔 값이 없으면(처음부터 연결된 상품을 연 것) 아이템 값을 남겨 그 자리에서 고쳐 쓴다
const SNAP_KEYS = ["name", "description", "icon", "color", "type", "roleId", "roleName", "detachOnSeason", "timed", "withInf", "unitSale"] as const;
// 📌 가격 칸(정가 · 7일 · 30일 · 무제한)도 잡아 둔다(2026-10-11) — 기프트카드 아이템을 고르면 빙옥 전용이 켜지며(autoPointOnly) 가격이 빙옥으로 올림되고,
//    돌아올 때 ×10,000 으로 되돌리면 친 값이 바뀌었다(12,345 XP → 2 빙옥 → 20,000 XP). 이제 친 값 그대로 되돌린다
export type CustomSnap = Pick<ProductForm, (typeof SNAP_KEYS)[number] | (typeof PRICE_KEYS)[number] | "pointOnly">;
export const customSnapOf = (f: ProductForm): CustomSnap => ({
  ...(Object.fromEntries([...SNAP_KEYS, ...PRICE_KEYS].map((k) => [k, f[k]])) as Omit<CustomSnap, "pointOnly">),
  pointOnly: f.pointOnly,
});
// 가격 칸 값을 XP 로(빈 칸 = null)
const worthXp = (v: unknown, pointOnly: boolean) => {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const n = Math.max(0, Math.floor(Number(s) || 0));
  return pointOnly ? pointToXp(n) : n;
};
// 지금 가격 칸이 잡아 둔 값 그대로이거나 빙옥 전용 자동 전환(올림 · ×10,000 — 몇 번을 오가도 같은 값)으로 바뀐 것뿐인가 — 연결 중에 고쳐 친 값이면 아니다
const autoPriceOf = (now: unknown, nowPoint: boolean, was: unknown, wasPoint: boolean) => {
  const a = worthXp(now, nowPoint);
  const b = worthXp(was, wasPoint);
  if (a == null || b == null) return a == null && b == null;
  return a === b || a === pointToXp(xpToPoint(b));
};
// 직접 설정으로 되돌린다 — snap 이 있으면 그 값으로, 없으면 값은 남긴다(아이템 이미지 스냅샷만 비운다).
//    가격 칸: 연결 중에 고쳐 치지 않았으면 잡아 둔 값 그대로, 고쳐 쳤으면 그 값을 잡아 둔 단위로(빙옥 전용이 달라졌으면 setPointOnly 와 같은 셈)
export const unlinkItem = (f: ProductForm, snap?: CustomSnap | null): ProductForm => {
  const base: ProductForm = { ...f, itemId: "", itemImageUrl: "" };
  if (!snap) return base;
  const { pointOnly, ...rest } = snap;
  const keep = Object.fromEntries(Object.entries(rest).filter(([k]) => !(PRICE_KEYS as readonly string[]).includes(k)));
  const restored: ProductForm = setPointOnly({ ...base, ...keep }, !!pointOnly);
  for (const k of PRICE_KEYS) {
    if (snap[k] !== undefined && autoPriceOf(f[k], !!f.pointOnly, snap[k], !!pointOnly)) restored[k] = snap[k];
  }
  return restored;
};

// 서버로 보낼 본문 — 등록된 아이템이면 서버가 표기를 다시 복사하므로 여기 값은 참고용이다 (imageUrl 은 항상 이 값이 저장된다)
//    📌 가격은 늘 XP 로 보낸다 — 빙옥 전용이면 입력칸(빙옥) × 10,000. 서버도 10,000 의 배수로 한 번 더 맞춘다
export const toPayload = (f: ProductForm, roleName: string) => ({
  ...f,
  pointOnly: !!f.pointOnly,
  pointPrice: f.pointOnly || f.timed ? 0 : Math.max(0, Math.floor(Number(f.pointPrice) || 0)),
  backdrop: isBackdropKey(f.backdrop) ? f.backdrop : "",
  // 1개 단위 — 못 고르는 폼(역할 · 유형)이면 끈다. 기간제 가격표는 buildDurations 가 비운다(timed 가 꺼져 있다)
  unitSale: !!f.unitSale && unitSaleOk(f),
  maxPerOrder: f.unitSale ? clampPerOrder(f.maxPerOrder) : 0,
  // 기간제는 정가 칸이 없다 — 카드 기준가(무제한, 없으면 가장 긴 기간)를 넣는다(basePriceOf)
  price: String(toXpValue(basePriceOf(f), !!f.pointOnly) || ""),
  roleName: roleName || f.roleName || "",
  durations: buildDurations(f).map((d) => ({ ...d, price: toXpValue(String(d.price), !!f.pointOnly) })),
  // 입력칸 값은 KST 벽시계 — 서버가 헷갈리지 않게 시간대를 붙여 보낸다
  //    "23:59까지" 가 그 1분이 끝날 때까지 되도록 59초로 보낸다
  discountUntil: f.discountUntil ? `${f.discountUntil}:59+09:00` : "",
  saleUntil: f.saleUntil ? `${f.saleUntil}:59+09:00` : "",
  // 시작은 그 1분이 시작될 때부터(00초)
  saleFrom: f.saleFrom ? `${f.saleFrom}:00+09:00` : "",
  // 📌 세트 구성 — 세트일 때만 배열, 아니면 [](서버는 세트가 아니면 이 값을 보지 않는다)
  bundle: bundlePayload(f),
});

// 저장된 시각(ISO) → datetime-local 입력값(KST)
export function toKstInput(v: any): string {
  if (!v) return "";
  const t = new Date(v).getTime();
  if (!Number.isFinite(t)) return "";
  return new Date(t + 9 * 60 * 60 * 1000).toISOString().slice(0, 16);
}
