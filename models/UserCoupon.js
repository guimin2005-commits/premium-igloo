import mongoose from "mongoose";

// 📌 유저가 보유한 쿠폰 (쿠폰 지갑)
//    source "admin": 운영진이 직접 지급 / "code": 유저가 코드를 등록해 담음
const UserCouponSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  userName: { type: String, default: "" },
  couponId: { type: String, required: true },
  code: { type: String, required: true, uppercase: true },
  status: { type: String, default: "unused", index: true }, // unused | used
  source: { type: String, default: "admin" },               // admin | code
  issuedAt: { type: Date, default: Date.now },
  usedAt: { type: Date },
  // 📌 2026-12-23 관리 › 지급 — 사유 · 지급한 관리자(감사용, 유저 화면에는 내보내지 않는다)
  reason: { type: String },
  by: { type: String },
  // 📌 2026-12-23 관리 › 지급 「받은 사람에게 DM」 — 봇 features/giftDm.js 가 한 통(집은 때 grantDmAt · 못 보낸 까닭 grantDmError). 켠 지급에만 칸이 생긴다(아래 부분 인덱스가 그 줄만 담는다)
  //    grantDmWhat 「홀리 코인 500개」 · grantDmUnit 「홀리 코인」 — 봇은 쿠폰 · 이벤트 설정을 모르므로 보낼 글을 지급할 때 적어 둔다. bot/src/db.js 와 같은 칸
  grantDm: { type: Boolean },
  grantDmAt: { type: Date },
  grantDmError: { type: String },
  grantDmWhat: { type: String },
  grantDmUnit: { type: String },
});

// 같은 쿠폰을 중복으로 담지 못하게 (미사용 상태 기준)
UserCouponSchema.index({ userId: 1, couponId: 1, status: 1 });
// 봇이 20초마다 DM 보낼 줄을 찾는다 — 켠 지급만 담는 부분 인덱스
UserCouponSchema.index({ grantDm: 1, grantDmAt: 1 }, { partialFilterExpression: { grantDm: true } });

export default mongoose.models.UserCoupon || mongoose.model("UserCoupon", UserCouponSchema);
