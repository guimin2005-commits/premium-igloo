import mongoose from "mongoose";

// 📌 이벤트 코인 자물쇠 줄 — (이벤트 키 · 유저 · 종류 · 대상) 유니크. 두 번 눌러도 두 번째 insert 가 11000 으로 튕긴다.
//    kind "quest" — 이벤트 퀘스트 받기(ref = "qid:기간키" — 매일 퀘스트는 KST 날짜, 기간 퀘스트는 "all")
//    kind "buy"   — 상점 1인 한도 자리(ref = "sid#n", n = 1..한도)
const EventCoinClaimSchema = new mongoose.Schema(
  {
    eventKey: { type: String, required: true },
    userId: { type: String, required: true },
    kind: { type: String, required: true },
    ref: { type: String, required: true },
    label: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false, autoCreate: false, autoIndex: false }
);
EventCoinClaimSchema.index({ eventKey: 1, userId: 1, kind: 1, ref: 1 }, { unique: true });

export default mongoose.models.EventCoinClaim || mongoose.model("EventCoinClaim", EventCoinClaimSchema);
