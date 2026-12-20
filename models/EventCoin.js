import mongoose from "mongoose";

// 📌 2026-12-17 이벤트 코인(크리스마스 코인) 설정 — 이벤트 키(세션 키 "holy-night")마다 한 문서. 약속 문서 .claude/mockups/xmas-event/SPEC.md
//    늘 .lean() 으로 읽고 lib/eventCoin.js normalizeCoinConfig 를 거친다(스키마로 되살려 쓰지 않는다 — 이벤트 패스와 같은 규칙).
//    퀘스트 · 상점 · 주머니 목록은 정리 함수가 모양을 맡아 Mixed 로 둔다
const EventCoinSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    enabled: { type: Boolean, default: false },
    title: { type: String, default: "" },
    coinName: { type: String, default: "" },
    startsAt: { type: Date, default: null }, // 적립 · 퀘스트 시작
    endsAt: { type: Date, default: null }, // 적립 · 퀘스트 끝(이 시각은 안 들어감)
    spendUntil: { type: Date, default: null }, // 상점 · 주머니 끝(이 시각은 안 들어감)
    rates: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    quests: { type: [mongoose.Schema.Types.Mixed], default: () => [] },
    shop: { type: [mongoose.Schema.Types.Mixed], default: () => [] },
    pouch: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    nextId: { type: Number, default: 1 },
    updatedAt: { type: Date, default: Date.now },
  },
  { minimize: false }
);

export default mongoose.models.EventCoin || mongoose.model("EventCoin", EventCoinSchema);
