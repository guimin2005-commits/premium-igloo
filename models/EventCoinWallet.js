import mongoose from "mongoose";

// 📌 이벤트 코인 지갑 — (이벤트 키 · 유저) 한 줄. 잔액은 조건부 $inc 로만 바꾼다(lib/eventCoin.js).
//    accrued — 자동 적립(음성 · 채팅 · 출석 · 일반 퀘스트)으로 넣은 합. 다시 센 값 − accrued 만큼만 더 넣는다
//    ⚠ 테스트 사이트도 같은 DB — autoCreate · autoIndex 끄고 쓰기 직전에 createIndexes()
const EventCoinWalletSchema = new mongoose.Schema(
  {
    eventKey: { type: String, required: true },
    userId: { type: String, required: true },
    userName: { type: String, default: "" },
    balance: { type: Number, default: 0 },
    accrued: { type: Number, default: 0 },
    earned: { type: Number, default: 0 }, // 받은 합(적립 · 퀘스트 · 패스 · 관리자)
    spent: { type: Number, default: 0 }, // 쓴 합(상점 · 주머니)
    syncAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false, autoCreate: false, autoIndex: false }
);
EventCoinWalletSchema.index({ eventKey: 1, userId: 1 }, { unique: true });
EventCoinWalletSchema.index({ eventKey: 1, earned: -1 });

export default mongoose.models.EventCoinWallet || mongoose.model("EventCoinWallet", EventCoinWalletSchema);
