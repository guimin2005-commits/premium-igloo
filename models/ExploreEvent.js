import mongoose from "mongoose";

// 📌 시즌 3 항해 사건 — 운영자가 관리 › 항해에서 직접 추가 · 편집한다(2026-11-07 "사건이나 그런 거 어떻게 할지는 내가 정할게").
//    nodes — 나오는 곳(행성 키). 비우면 모든 곳 · weight — 그곳에서 나올 비중 · enabled — 끄면 새로 나오지 않는다(이미 만난 사람의 사건은 그대로)
//    choices[] — 고르기. outcomes[] — 고른 뒤 결과(weight 비중으로 하나). xpMin ~ xpMax 사이 무작위 XP · point 빙옥 · fuel 연료 · itemId 아이템(days 0 = 무기한)
//    정리 · 상한은 lib/explore.js normalizeEvent
const OutcomeSchema = new mongoose.Schema(
  {
    weight: { type: Number, default: 1 },
    text: { type: String, default: "" },
    xpMin: { type: Number, default: 0 },
    xpMax: { type: Number, default: 0 },
    point: { type: Number, default: 0 },
    fuel: { type: Number, default: 0 },
    itemId: { type: String, default: "" },
    itemName: { type: String, default: "" },
    days: { type: Number, default: 0 },
  },
  { _id: false }
);
const ChoiceSchema = new mongoose.Schema(
  {
    label: { type: String, default: "" },
    sub: { type: String, default: "" },
    outcomes: { type: [OutcomeSchema], default: [] },
  },
  { _id: false }
);
const ExploreEventSchema = new mongoose.Schema({
  title: { type: String, default: "" },
  text: { type: String, default: "" },
  nodes: { type: [String], default: [] },
  weight: { type: Number, default: 1 },
  enabled: { type: Boolean, default: true },
  choices: { type: [ChoiceSchema], default: [] },
  // 만난 수(11/8부터 셈 — 관리 › 항해 「현황」 · 「사건」). 연습은 세지 않는다
  met: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
}, { autoCreate: false, autoIndex: false }); // 테스트 사이트도 같은 DB 라 읽기만으로 컬렉션을 만들지 않는다

export default mongoose.models.ExploreEvent || mongoose.model("ExploreEvent", ExploreEventSchema);
