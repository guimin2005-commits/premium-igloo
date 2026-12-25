import mongoose from "mongoose";

// 📌 이벤트 코인 내역 — 한 줄 = 코인이 들고 난 한 번. delta(+ 받음 / − 씀) · kind accrue | quest | pass | shop | pouch | admin | refund
const EventCoinLogSchema = new mongoose.Schema(
  {
    eventKey: { type: String, required: true },
    userId: { type: String, required: true },
    delta: { type: Number, required: true },
    kind: { type: String, default: "" },
    ref: { type: String, default: "" },
    label: { type: String, default: "" },
    at: { type: Date, default: Date.now },
    // 📌 2026-12-23 관리 › 지급 — 받은 사람 이름(그때 별명) · 지급한 관리자(감사용). kind "admin" 줄에만
    userName: { type: String },
    by: { type: String },
    // 📌 2026-12-23 관리 › 지급 「받은 사람에게 DM」 — 봇 features/giftDm.js 가 한 통(집은 때 grantDmAt · 못 보낸 까닭 grantDmError). 켠 지급에만 칸이 생긴다(아래 부분 인덱스가 그 줄만 담는다)
    //    grantDmWhat 「홀리 코인 500개」 · grantDmUnit 「홀리 코인」 — 봇은 쿠폰 · 이벤트 설정을 모르므로 보낼 글을 지급할 때 적어 둔다. bot/src/db.js 와 같은 칸
    grantDm: { type: Boolean },
    grantDmAt: { type: Date },
    grantDmError: { type: String },
    grantDmWhat: { type: String },
    grantDmUnit: { type: String },
  },
  { versionKey: false, autoCreate: false, autoIndex: false }
);
EventCoinLogSchema.index({ eventKey: 1, userId: 1, at: -1 });
EventCoinLogSchema.index({ eventKey: 1, kind: 1, at: -1 });
EventCoinLogSchema.index({ grantDm: 1, grantDmAt: 1 }, { partialFilterExpression: { grantDm: true } });

export default mongoose.models.EventCoinLog || mongoose.model("EventCoinLog", EventCoinLogSchema);
