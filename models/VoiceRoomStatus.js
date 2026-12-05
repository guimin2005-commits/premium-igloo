import mongoose from "mongoose";

// 📌 2026-11-15 음성채널 봇 상태 — 봇이 10초마다 한 줄(_id "main", bot/src/features/voiceRooms.js writeStatus). 사이트는 읽기만.
//    관리 › 음성채널 머리 칩(봇 연결됨 · 응답 없음)과 설정 저장 뒤 「봇에 반영됨」 확인(settingsAt ≥ 저장한 설정의 updatedAt)에 쓴다. bot/src/db.js 와 같은 칸
const VoiceRoomStatusSchema = new mongoose.Schema({
  _id: { type: String },
  beatAt: { type: Date, default: null },
  settingsAt: { type: Date, default: null },
  on: { type: Boolean, default: false },
  hubs: { type: [mongoose.Schema.Types.Mixed], default: [] },
  rooms: { type: Number, default: 0 },
}, { minimize: false });

export default mongoose.models.VoiceRoomStatus || mongoose.model("VoiceRoomStatus", VoiceRoomStatusSchema);
