import mongoose from "mongoose";

// 📌 2026-11-15 음성채널 — 봇이 만든 채널 하나(bot/src/features/voiceRooms.js 가 쓴다). 사이트는 관리 › 음성채널에서 읽기만.
//    bot/src/db.js VoiceRoom 과 같은 칸
const VoiceRoomSchema = new mongoose.Schema({
  channelId: { type: String, required: true, unique: true },
  guildId: { type: String, default: "" },
  num: { type: Number, required: true },
  ownerId: { type: String, default: "" },
  panelMessageId: { type: String, default: "" },
  locked: { type: Boolean, default: false },
  hidden: { type: Boolean, default: false },
  allowed: { type: [String], default: [] }, // 방장이 추가한 사람 — 잠김 · 숨김이어도 들어온다
  renames: { type: [Date], default: [] },
  joined: { type: mongoose.Schema.Types.Mixed, default: {} },
  name: { type: String, default: "" },
  ownerName: { type: String, default: "" },
  names: { type: mongoose.Schema.Types.Mixed, default: {} },
  limit: { type: Number, default: 0 }, // 인원 제한(0 = 없음)
  hubId: { type: String, default: "" }, // 만든 만들기 채널
  createdAt: { type: Date, default: Date.now },
}, { minimize: false });

export default mongoose.models.VoiceRoom || mongoose.model("VoiceRoom", VoiceRoomSchema);
