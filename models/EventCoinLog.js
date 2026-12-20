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
  },
  { versionKey: false, autoCreate: false, autoIndex: false }
);
EventCoinLogSchema.index({ eventKey: 1, userId: 1, at: -1 });
EventCoinLogSchema.index({ eventKey: 1, kind: 1, at: -1 });

export default mongoose.models.EventCoinLog || mongoose.model("EventCoinLog", EventCoinLogSchema);
