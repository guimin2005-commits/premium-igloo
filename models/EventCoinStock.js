import mongoose from "mongoose";

// 📌 이벤트 코인 재고 — (이벤트 키 · 대상) 유니크. ref "shop:<sid>" 상점 상품 · "pouch:<pid>" 주머니 상품. given 은 조건부 $inc(한도 미만일 때만)
const EventCoinStockSchema = new mongoose.Schema(
  {
    eventKey: { type: String, required: true },
    ref: { type: String, required: true },
    given: { type: Number, default: 0 },
  },
  { versionKey: false, autoCreate: false, autoIndex: false }
);
EventCoinStockSchema.index({ eventKey: 1, ref: 1 }, { unique: true });

export default mongoose.models.EventCoinStock || mongoose.model("EventCoinStock", EventCoinStockSchema);
