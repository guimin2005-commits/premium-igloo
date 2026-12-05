import mongoose from "mongoose";

// 📌 SYSTEM : LEVEL 세션(방) — 규칙은 lib/levelSessions.js. 새로 만든 방, 그리고 고친 기본 방만 문서가 생긴다(기본 방은 문서 없이도 보인다).
//    parts: [{ type, ref?, label?, note? }] — 늘 .lean() + normalizeParts 로 읽는다(그래서 Array). hidden: 지운 기본 방
//    📌 2026-11-07 published: 이벤트 세션 공개(없으면 기본 방 값 — 2026 할로윈 · 친구 초대는 공개). season: 시즌 세션의 시즌 번호(기간은 시즌 표가 정한다)
const LevelSessionSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  kind: { type: String, default: "event", enum: ["season", "event"] },
  title: { type: String, default: "" },
  start: { type: String, default: "" }, // KST "YYYY-MM-DD" · "" = 미정
  end: { type: String, default: "" },
  parts: { type: Array, default: [] },
  hidden: { type: Boolean, default: false },
  published: { type: Boolean },
  season: { type: Number },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

export default mongoose.models.LevelSession || mongoose.model("LevelSession", LevelSessionSchema);
