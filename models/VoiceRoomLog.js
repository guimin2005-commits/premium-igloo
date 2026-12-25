import mongoose from "mongoose";

// 📌 2026-11-15 음성채널 기록 — 봇이 쓴다(bot/src/features/voiceRooms.js). 관리 › 음성채널 「기록」이 읽는다. 30일 뒤 자동 삭제.
//    kind: create · close · rename · limit · lock · unlock · hide · unhide · owner · memberAdd · memberRemove / by: owner · auto · admin. bot/src/db.js VoiceRoomLog 와 같은 칸
const VoiceRoomLogSchema = new mongoose.Schema({
  channelId: { type: String, index: true },
  num: { type: Number, default: 0 },
  name: { type: String, default: "" },
  kind: { type: String, default: "" },
  by: { type: String, default: "auto" },
  userId: { type: String, default: "" },
  userName: { type: String, default: "" },
  detail: { type: String, default: "" },
  at: { type: Date, default: Date.now, index: { expires: 60 * 60 * 24 * 30 } },
});

export default mongoose.models.VoiceRoomLog || mongoose.model("VoiceRoomLog", VoiceRoomLogSchema);
