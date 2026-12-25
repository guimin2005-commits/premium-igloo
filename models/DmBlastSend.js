import mongoose from "mongoose";

// 📌 단체 발송에서 보낸 한 사람 한 줄 — 봇(bot/src/features/dmBlast.js)이 쓴다. 사이트는 못 받은 사람 보기 · 지우기만(인덱스는 봇이 만든다)
//    error: "dm"(DM 막힘) · "no-member"(서버를 나감). 봇 bot/src/db.js DmBlastSendSchema 와 같은 칸
const DmBlastSendSchema = new mongoose.Schema(
  {
    blastId: { type: String, required: true },
    userId: { type: String, required: true },
    ok: { type: Boolean, default: false },
    error: { type: String, default: "" },
    at: { type: Date, default: Date.now },
  },
  { versionKey: false, autoCreate: false, autoIndex: false }
);

export default mongoose.models.DmBlastSend || mongoose.model("DmBlastSend", DmBlastSendSchema);
