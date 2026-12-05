"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useSession } from "next-auth/react";
import { ICON_PATHS } from "../../components/Icons";
import ArcticStoreBar from "../ArcticStoreBar";
import ArcticDock from "../ArcticDock";
import ArcticFooter from "../ArcticFooter";
import { ITEM_TYPE_LABEL } from "@/lib/items";
import { groupOrders, orderSummary } from "@/lib/orderGroups";
import { splitItemName } from "@/lib/itemName";
import { useGuestShopLogin } from "../useGuestShopLogin";
import { BUNDLE_LABEL } from "../ProductCard";
import { OrdersSkeleton } from "../skeletons/Orders";
import EmptyShelf from "../EmptyShelf";

// 처음 한 번 떠오른 뒤에는 class 를 뗀다(transform 이 남지 않게)
const endIn = (e: React.AnimationEvent<HTMLElement>) => { if (e.target === e.currentTarget) e.currentTarget.classList.remove("ux-in"); };

// 📌 세트 구성 건(bundleName — lib/bundle.js)은 한 결제가 같은 orderId + 같은 itemId(세트 상품 id)라 주문 묶음(lib/orderGroups.js)이 이미 한 줄로 모은다.
//    그 줄은 세트 이름을 제목으로, 아래에 구성 아이템 이름(같은 아이템 여러 개는 ×N)을 적는다. 순서는 건 id 순(결제 API 가 구성 순서대로 만든다)
type OrderRow = { _id?: unknown; itemRef?: unknown; itemName?: unknown; shortName?: unknown };
// 📌 2026-10-17 분류 · 짧은 이름 — 구매 내역 API(GET /api/shop/purchase)가 건마다 categoryLabel · shortName(세트 구성 건은 bundleCategoryLabel)을 싣는다.
//    그 칸이 없는 옛 응답만 예전처럼 산 때 이름(itemName)의 머리말 → 유형 이름
const shortOf = (r: OrderRow) => (typeof r.shortName === "string" && r.shortName) || splitItemName(String(r.itemName || "")).short;
const bundleNamesOf = (rows: readonly OrderRow[]) => {
  const out: { key: string; name: string; n: number }[] = [];
  for (const r of [...rows].sort((a, b) => String(a._id).localeCompare(String(b._id)))) {
    const key = String(r.itemRef || r.itemName || "");
    const hit = out.find((x) => x.key === key);
    if (hit) hit.n += 1;
    else out.push({ key, name: shortOf(r) || "아이템", n: 1 });
  }
  return out.map((x) => (x.n > 1 ? `${x.name} ×${x.n}` : x.name)).join(", ");
};

const STATUS_META: Record<string, { label: string; cls: string; desc: string }> = {
  pending: { label: "처리 대기", cls: "bg-[#fdf3e3] text-[#a8763a]", desc: "지급과 발송을 준비하고 있습니다" },
  completed: { label: "완료", cls: "bg-[#e8f3e6] text-[#3f7a35]", desc: "지급이 완료되었습니다" },
  cancelled: { label: "취소", cls: "bg-[#fdeaea] text-[#d01634]", desc: "취소되어 XP가 환불되었습니다" },
  refunded: { label: "환불", cls: "bg-[#fdeaea] text-[#d01634]", desc: "환불되어 XP와 빙옥을 돌려드렸습니다" },
  expired: { label: "기간 만료", cls: "bg-[#f2f2f2] text-[#8a8a8a]", desc: "이용 기간이 끝났습니다" },
};
// 돌려받은 건 — '사용한 XP'에서 빼고 금액에 취소선을 긋는다
const REFUNDED = ["cancelled", "refunded"];

// 유형 라벨 — lib/items.js 가 단일 원천 (아이템 유형 포함)
const TYPE_LABEL: Record<string, string> = ITEM_TYPE_LABEL;

const fmtDate = (v: string | Date) => {
  const d = new Date(v);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

// 📌 구매 내역 페이지 — 상태별 필터와 진행 안내
export default function OrdersPage() {
  const { status } = useSession();

  const [orders, setOrders] = useState<any[]>([]);
  const [myXp, setMyXp] = useState<number | null>(null);
  const [filter, setFilter] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  // 📌 2026-11-14 내역을 못 받았으면 「아직 구매한 상품이 없습니다」 대신 「불러오지 못했습니다」 + 다시 시도. 로그인 전(401)은 예전처럼 빈 내역(위에 로그인 창)
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const retry = () => { setLoadFailed(false); setIsLoading(true); setReloadKey((k) => k + 1); };
  // 📌 2026-10-04 로그인 전 — 예전 '로그인이 필요합니다' 면 대신 빈 내역 위에 로그인 창(장바구니 · 찜 · 결제와 같게), 닫으면 상점 메인으로
  useGuestShopLogin();

  useEffect(() => {
    if (status === "loading") return;
    Promise.all([
      fetch("/api/shop/purchase", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
      fetch("/api/xp/me", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
    ]).then(([ord, me]) => {
      const ok = !!ord?.success && Array.isArray(ord?.data);
      setOrders(ok ? ord.data : []);
      setLoadFailed(!ok && status === "authenticated");
      if (me?.success) setMyXp(me.data.xp);
    }).finally(() => setIsLoading(false));
  }, [status, reloadKey]);

  // 📌 주문 묶음 — 한 결제의 같은 상품(1개 단위 여러 개)은 한 줄 "수량 N"(lib/orderGroups.js). 상태로 거른 뒤 묶는다
  const shown = useMemo(
    () => groupOrders(filter ? orders.filter((o) => o.status === filter) : orders),
    [orders, filter]
  );
  const groups = useMemo(() => groupOrders(orders), [orders]);
  // 실제로 낸 값 — 빙옥을 섞어 낸 건은 XP 몫만 XP 합계에 (옛 건은 결제 기록이 없어 price)
  const paidXpOf = (o: any) => (o.billed || o.paidXp > 0 || o.paidPoint > 0 ? o.paidXp || 0 : o.price || 0);
  const totalSpent = orders.filter((o) => !REFUNDED.includes(o.status)).reduce((n, o) => n + paidXpOf(o), 0);
  // 📌 빙옥으로 적을 건 — 빙옥 전용 상품(o.pointOnly — 늘 빙옥, 0 이어도)이거나 XP 없이 빙옥만 낸 건
  const inPoint = (o: any) => !!o.pointOnly || (!(paidXpOf(o) > 0) && o.paidPoint > 0);
  const pendingCount = groupOrders(orders.filter((o) => o.status === "pending")).length;

  // 📌 켜진 칩은 먹색 — 상점의 다른 칩(카테고리 패널 · 필터 시트)과 같은 색(예전엔 여기만 빨강)
  const chip = (active: boolean) =>
    `px-3.5 py-1.5 rounded-full text-[12px] font-bold border transition-colors ${
      active ? "bg-[#131313] text-white border-[#131313]" : "bg-white text-[#5a5a5a] border-[#ededed] hover:border-[#a3a3a3]"
    }`;

  // 📌 2026-11-01 로딩 뼈대 — 경로 줄 · 푸터 · 하단바는 다 불러온 화면과 같은 자리에 진짜로, 본문만 뼈대(./skeletons/Orders.tsx)
  if (status === "loading" || isLoading) {
    return (
      <div className="w-full flex-1 bg-white text-[#131313] min-h-screen">
        <ArcticStoreBar crumbs={[{ label: "구매 내역" }]} width="max-w-5xl" />
        <OrdersSkeleton />
        <ArcticFooter />
        <ArcticDock />
      </div>
    );
  }

  return (
    <div className="w-full flex-1 bg-white text-[#131313] min-h-screen">
      <ArcticStoreBar crumbs={[{ label: "구매 내역" }]} width="max-w-5xl" />
      {/* 📌 뼈대 → 내용은 처음 한 번 4px 떠오르며(ux-in) */}
      <section className="ux-in max-w-5xl mx-auto px-6 pt-10 pb-24" onAnimationEnd={endIn}>

        <h1 className="text-3xl md:text-4xl font-black tracking-tighter mb-8">구매 내역</h1>

        {/* 요약 */}
        {orders.length > 0 && (
          <div className="grid grid-cols-3 bg-white rounded-2xl border border-[#ededed] divide-x divide-[#ededed] mb-6 overflow-hidden">
            {[
              { n: groups.length.toLocaleString(), l: "전체 주문" },
              { n: pendingCount.toLocaleString(), l: "처리 대기", accent: pendingCount > 0 },
              { n: totalSpent.toLocaleString(), l: "사용한 XP" },
            ].map((s, i) => (
              <div key={i} className="px-4 py-5 text-center">
                <div className={`text-xl md:text-2xl font-black tracking-tight tabular-nums ${s.accent ? "text-[#e91e3f]" : "text-[#131313]"}`}>{s.n}</div>
                <div className="text-[10px] font-bold tracking-[0.15em] text-[#8a8a8a] mt-1 uppercase">{s.l}</div>
              </div>
            ))}
          </div>
        )}

        {/* 필터 */}
        {orders.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-6">
            {[{ v: "", l: "전체" }, { v: "pending", l: "처리 대기" }, { v: "completed", l: "완료" }, { v: "cancelled", l: "취소" }, { v: "refunded", l: "환불" }, { v: "expired", l: "기간 만료" }].map((f) => (
              <button key={f.v} onClick={() => setFilter(f.v)} className={chip(filter === f.v)}>{f.l}</button>
            ))}
          </div>
        )}

        {/* 📌 2026-11-14 빈 화면은 찜 · 장바구니와 같은 한 벌(../EmptyShelf — 설명문 없이 한 줄 + 「상품 둘러보기」).
               상태 칩으로 거른 결과가 비면 같은 모양에서 단추만 뺀다(다른 칩을 누르면 된다) */}
        {loadFailed ? (
          <div role="alert" className="py-24 flex flex-col items-center text-center break-keep">
            <p className="text-[15px] font-black text-[#131313]">불러오지 못했습니다</p>
            <button type="button" onClick={retry}
              className="mt-5 h-10 px-5 inline-flex items-center rounded-full border border-[#e0e0e0] bg-white hover:border-[#131313] text-[13px] font-bold text-[#131313] transition-colors">
              다시 시도
            </button>
          </div>
        ) : orders.length === 0 ? (
          <EmptyShelf icon="cart" title="아직 구매한 상품이 없습니다" />
        ) : shown.length === 0 ? (
          <div className="py-24 flex flex-col items-center text-center break-keep">
            <span aria-hidden className="w-14 h-14 rounded-full bg-[#f2f2f2] flex items-center justify-center text-[#a3a3a3]">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS.cart} /></svg>
            </span>
            <p className="mt-5 text-[15px] font-black text-[#131313]">해당 상태의 주문이 없습니다</p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-[#ededed] overflow-hidden divide-y divide-[#ededed]">
            {shown.map((o) => {
              const meta = STATUS_META[o.status] || STATUS_META.pending;
              const sum = orderSummary(o);
              const bundle = !!o.bundleName;
              return (
                <div key={o._id} className="p-5">
                  <div className="flex items-start justify-between gap-4 mb-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${meta.cls}`}>{meta.label}</span>
                        <span className="text-[10px] font-bold text-[#8a8a8a]">{bundle ? o.bundleCategoryLabel || BUNDLE_LABEL : o.categoryLabel || splitItemName(o.itemName).kind || TYPE_LABEL[o.itemType] || "상품"}</span>
                      </div>
                      <h3 className="text-sm font-bold text-[#131313] truncate">{bundle ? o.bundleName : shortOf(o)}</h3>
                      {/* 세트 — 구성 아이템 이름들 */}
                      {bundle && <p className="text-[12px] font-bold text-[#5a5a5a] mt-0.5 break-keep">{bundleNamesOf(o.rows || [])}</p>}
                      {/* 여러 개 산 줄 — 수량과 쓴 · 돌려받은 개수. 한 개짜리 소모권은 썼으면 "사용함" (세트는 위에 구성이 있어 수량을 적지 않는다)
                          📌 2026-11-14 조각끼리 「 · 」로 잇지 않고 칸 사이 여백으로 나눈다(orderSummary 가 이어 준 조각도 나눠서) */}
                      <p className="text-[11px] text-[#a3a3a3] mt-0.5 tabular-nums flex flex-wrap gap-x-2.5">
                        {[
                          fmtDate(o.createdAt),
                          ...(o.qty > 1 && !bundle ? [`수량 ${o.qty}`] : []),
                          ...(sum ? String(sum).split(" · ") : []),
                          ...(o.qty === 1 && o.consumedAt ? ["사용함"] : []),
                        ].map((t, i) => <span key={i}>{t}</span>)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className={`text-base font-black tabular-nums ${REFUNDED.includes(o.status) ? "text-[#a3a3a3] line-through" : "text-[#131313]"}`}>
                        -{inPoint(o) ? `${(o.paidPoint || 0).toLocaleString()}` : `${paidXpOf(o).toLocaleString()}`}
                      </div>
                      <div className="text-[10px] font-bold text-[#8a8a8a]">
                        {inPoint(o) ? "빙옥" : "XP"}
                        {!inPoint(o) && paidXpOf(o) > 0 && o.paidPoint > 0 && ` + ${o.paidPoint.toLocaleString()} 빙옥`}
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] text-[#8a8a8a]">{meta.desc}</p>

                  {o.contact && (
                    <div className="mt-3 text-[11px] text-[#5a5a5a] bg-[#f2f2f2] rounded-lg px-3 py-2 whitespace-pre-wrap break-words">
                      <span className="font-bold text-[#8a8a8a] mr-2">수령 정보</span>{o.contact}
                    </div>
                  )}
                  {o.adminNote && (
                    <div className="mt-2 text-[11px] text-[#3f7a35] bg-[#e8f3e6] rounded-lg px-3 py-2">
                      <span className="font-bold mr-2">운영진 메모</span>{o.adminNote}
                    </div>
                  )}
                  {o.error && (
                    <div className="mt-2 text-[11px] text-[#d01634] bg-[#fdeaea] rounded-lg px-3 py-2">
                      <span className="font-bold mr-2">지급 실패</span>{o.error} — 운영진에게 문의해주세요.
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
      <ArcticFooter />
      <ArcticDock />
    </div>
  );
}
