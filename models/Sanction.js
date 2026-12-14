import mongoose from "mongoose";

// 📌 2026-11-14 디스코드 제재 기록 — 관리 › 유저 조회 제재 창에서 건 경고 · 타임아웃 · 추방 · 차단 한 건마다 한 줄(app/api/admin/sanctions POST).
//    추방 · 차단 때 봇이 UserXp 를 지우므로 기록을 따로 둔다. 실제로 걸린 것만 남긴다(디스코드가 거절한 조치는 기록하지 않음).
//    「제재 · 잠수」 › 「제재 중」은 살아 있는 타임아웃(until > 지금 · 해제 안 함) · 차단(해제 안 함)을 읽는다. 봇은 이 모델을 쓰지 않는다
const SanctionSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, default: "" },                                              // 걸 때의 표시 이름(서버 별명 등)
    // 경고 · 타임아웃 · 추방 · 차단 · 📌 2026-11-15 음성채널 생성 금지(vcban — 디스코드 조치 없음, 봇 features/voiceRooms.js 가 만들기 채널에서 막는다)
    //    음성채널 제재 셋 — vcban 생성 금지(방장도 못 됨) · vcpanel 조작판 금지 · vcjoin 입장 금지(봇이 만든 채널 · 만들기 채널)
    kind: { type: String, required: true, enum: ["warn", "timeout", "kick", "ban", "vcban", "vcpanel", "vcjoin"] },
    from: { type: Date, required: true },
    until: { type: Date, default: null },                                             // 타임아웃(디스코드가 돌려준 끝 시각) · 음성채널 생성 금지(null = 기간 없음)
    reason: { type: String, default: "" },                                            // 1~1000자(2026-12-14 200 → 1000) — 디스코드 감사 로그에는 512 바이트까지 잘라 보낸다
    by: { type: String, default: "" },                                                // 건 관리자 계정 이름
    discord: {
      ok: { type: Boolean, default: false },
      code: { type: String, default: "" },
      message: { type: String, default: "" },
      at: { type: Date, default: null },                                              // 디스코드에 반영한 시각(경고는 null)
    },
    notice: {
      sent: { type: Boolean, default: false },
      dm: { type: Boolean, default: false },                                          // DM 까지 보내기로 했는가
      inboxId: { type: String, default: "" },
      dmSent: { type: Boolean, default: false },
      title: { type: String, default: "" },
    },
    liftedAt: { type: Date, default: null },                                          // 관리 화면에서 해제한 시각(타임아웃 · 차단)
    liftedBy: { type: String, default: "" },
  },
  { timestamps: true }
);

export default mongoose.models.Sanction || mongoose.model("Sanction", SanctionSchema);
