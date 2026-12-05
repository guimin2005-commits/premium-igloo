import mongoose from "mongoose";

// 📌 2026-11-15 음성채널 운영진 조치 — 관리 › 음성채널에서 누르면 한 줄, 봇이 5초마다 집어 처리(bot/src/features/voiceRooms.js). 7일 뒤 자동 삭제.
//    action: open(잠금 숨김 풀기) · resetName(이름 되돌리기) · close(채널 닫기) · owner(방장 바꾸기) · limit(인원 바꾸기). bot/src/db.js VoiceRoomAction 과 같은 칸
const VoiceRoomActionSchema = new mongoose.Schema({
  channelId: { type: String, default: "" },
  action: { type: String, default: "" },
  value: { type: String, default: "" }, // owner = 새 방장 ID · limit = 인원(0~99)
  by: { type: String, default: "" },
  doneAt: { type: Date, default: null },
  ok: { type: Boolean, default: false },
  message: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now, index: { expires: 60 * 60 * 24 * 7 } },
});

export default mongoose.models.VoiceRoomAction || mongoose.model("VoiceRoomAction", VoiceRoomActionSchema);
