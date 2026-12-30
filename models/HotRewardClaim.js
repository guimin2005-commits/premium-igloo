import mongoose from "mongoose";

// 📌 핫타임 참여 보상 받은 기록 — 한 사람 · 일정 · 날짜(KST) · 단계(분) 한 줄. 유니크가 두 번 받기를 막는다(lib/hotReward.js)
const HotRewardClaimSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    hotId: { type: String, required: true },
    ymd: { type: String, required: true },
    min: { type: Number, required: true },
    kind: { type: String, default: "" },
    amount: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false, autoCreate: false, autoIndex: false }
);
HotRewardClaimSchema.index({ userId: 1, hotId: 1, ymd: 1, min: 1 }, { unique: true });

export default mongoose.models.HotRewardClaim || mongoose.model("HotRewardClaim", HotRewardClaimSchema);
