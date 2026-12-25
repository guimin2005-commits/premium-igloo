import mongoose from "mongoose";

// 📌 단체 발송 한 번 — 관리 › 알림 발송(app/api/admin/notices)이 두 명 이상에게 보낼 때 만들고, 봇(bot/src/features/dmBlast.js)이 한 통씩 보낸다
//    key: "notice"(운영팀 알림) · "goedamPromo"(2026-11 괴담회 홍보 DM — 지난 기록만) · target: pick 고른 사람 · all 서버 전체 (옛 active · goedam)
//    vars: 알림 { type, title, content, link: { label, url }, dm: 디스코드 메시지 본문(lib/noticeDm.js — 봇은 그대로 보낸다) }
//    recipients: 보낼 디스코드 ID(사이트가 고른 것 — all 은 비워 두고 봇이 서버 멤버로 채운다) · cursor: 봇이 여기까지 집었다(조건부로 옮긴다 — 겹친 봇에도 한 번)
//    status: queued(대기) → sending(보내는 중) → done(끝) · stopped(관리자가 멈춤). sent · failed — 보낸 수 · 못 보낸 수(DM 막힘 · 서버를 나감)
//    ⚠️ 봇 bot/src/db.js DmBlastSchema 와 칸이 같아야 한다. 테스트 사이트도 같은 DB 를 읽어 autoCreate · autoIndex 를 끈다(문서는 관리자가 보내기를 누를 때만 생긴다)
const DmBlastSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    vars: { type: mongoose.Schema.Types.Mixed, default: {} },
    target: { type: String, default: "active" },
    recipients: { type: [String], default: [] },
    total: { type: Number, default: 0 },
    cursor: { type: Number, default: 0 },
    sent: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    status: { type: String, default: "queued" },
    createdBy: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
    stoppedBy: { type: String, default: "" },
  },
  { versionKey: false, autoCreate: false, autoIndex: false }
);

export default mongoose.models.DmBlast || mongoose.model("DmBlast", DmBlastSchema);
