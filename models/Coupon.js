import mongoose from "mongoose";

// 📌 쿠폰 — 코드 하나로 '보상 지급'과 '결제 할인'을 모두 다룬다
//
//    kind "reward"   : 보상형 — 입력 즉시 역할·XP를 지급 (기존 '코드' 기능)
//    kind "discount" : 할인형 — 지갑에 담아 ARCTIC 결제 시 사용
//
//    할인형 세부 유형(type)
//      "percent": 비율 할인 (maxDiscount로 상한 지정 가능)
//      "flat"   : 정액 XP 할인
const CouponSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  name: { type: String, default: "" },              // 표시용 이름
  kind: { type: String, default: "discount" },      // "discount" | "reward"

  // ── 보상형 (kind=reward) ──
  reward: { type: String, default: "" },            // 사용 시 안내 문구
  rewardRoleId: { type: String, default: "" },      // 지급할 역할
  rewardRoleName: { type: String, default: "" },
  rewardXp: { type: Number, default: 0 },           // 지급할 XP
  // 📌 2026-12-05 운영자 "쿠폰 기능에서 아이템 지급도" — 실사이트 Item 하나 · 기간(일, 0 = 영구). 관리자 수동 지급과 같은 Purchase(itemId "grant", 사유 「쿠폰 사용: 코드」)
  rewardItemId: { type: String, default: "" },
  rewardItemName: { type: String, default: "" },
  rewardItemDays: { type: Number, default: 0 },
  requiredRoleId: { type: String, default: "" },    // 이 역할 보유자만 사용 가능
  requiredRoleName: { type: String, default: "" },

  // ── 할인형 (kind=discount) ──
  type: { type: String, default: "percent" },       // "percent" | "flat"
  value: { type: Number, default: 0 },              // percent면 %, flat이면 XP
  maxDiscount: { type: Number, default: 0 },        // percent 상한 (0 = 무제한)
  // 📌 할인 범위 — "both"(XP · 빙옥, 주문 전체) · "xp"(XP 전용 — XP 로 내는 금액만) · "point"(빙옥 전용 — 빙옥으로 내는 금액만).
  //    실제 할인액은 결제 수단을 나눈 뒤 lib/shopPay.js planPayment 가 잰다(lib/shopPricing couponScope)
  payScope: { type: String, default: "both" },
  minTotal: { type: Number, default: 0 },           // 최소 주문 금액
  maxUses: { type: Number, default: 0 },            // 전체 사용 한도 (0 = 무제한)
  usedCount: { type: Number, default: 0 },
  perUserLimit: { type: Number, default: 1 },       // 1인당 사용 횟수 (0 = 무제한)
  usedBy: { type: [String], default: [] },          // 사용한 userId 목록 (중복 포함)
  // 📌 2026-12-30 받은 사람만 쓰는 쿠폰(시즌 패스 할인권 — lib/passShopCoupon). 코드를 입력해 담거나 쓸 수 없고, 쿠폰함의 한 장마다 결제 1번
  ownedOnly: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
  expiresAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
});

// 쿠폰 할인액 계산 (주문 총액 기준)
CouponSchema.statics.calcDiscount = function (coupon, total) {
  if (!coupon) return 0;
  if (coupon.type === "flat") return Math.min(total, Math.max(0, coupon.value));
  const raw = Math.floor((total * Math.max(0, coupon.value)) / 100);
  const capped = coupon.maxDiscount > 0 ? Math.min(raw, coupon.maxDiscount) : raw;
  return Math.min(total, capped);
};

export default mongoose.models.Coupon || mongoose.model("Coupon", CouponSchema);
