import mongoose from "mongoose";

// 📌 제재 기록 — 건 것 하나마다 한 줄(관리 › 제재 · 유저 조회의 제재 창, app/api/admin/sanctions). 봇은 음성채널 제재(vc*)만 읽는다(bot/src/db.js)
//    추방 · 차단 때 봇이 UserXp 를 지우므로 기록을 따로 둔다. 디스코드가 거절한 조치는 남기지 않는다.
//    📌 2026-12-24 종류를 한 곳으로 — XP 획득 중단(xpstop) · 음성 XP 정지(voice)도 여기 남는다. 지금 걸려 있는지는 UserXp 가 원본(lib/sanctions.js stateOf).
//       서포터즈가 보던 따로 적는 기록(SupporterSanction)은 없앴다 — visible 을 켠 줄만 서포터즈 「제재」에 보인다
const SanctionSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, default: "" },                                              // 걸 때의 표시 이름(서버 별명 등)
    // 종류 · 이름은 lib/sanctionKinds.js. 음성채널 제재 셋(vcban 생성 · vcpanel 조작판 · vcjoin 입장)은 디스코드 조치 없이 봇이 막는다(bot features/voiceRooms.js)
    kind: { type: String, required: true, enum: ["warn", "timeout", "kick", "ban", "xpstop", "voice", "vcban", "vcpanel", "vcjoin"] },
    from: { type: Date, required: true },
    until: { type: Date, default: null },                                             // 타임아웃 · XP 획득 중단 · 음성채널 제재(null = 기간 없음)
    reason: { type: String, default: "" },                                            // 1~1000자 — 디스코드 감사 로그에는 512 바이트까지 잘라 보낸다
    by: { type: String, default: "" },                                                // 건 관리자 계정 이름
    record: { type: Boolean, default: false },                                        // 기록만 — 디스코드에서 직접 건 것을 적은 줄(사이트는 디스코드에 손대지 않았다)
    visible: { type: Boolean, default: false },                                       // 서포터즈 「제재」에 보이기
    avatar: { type: String, default: "" },                                            // 서포터즈 목록의 사진 — 보이기를 켤 때 한 번 받아 둔다(목록마다 디스코드에 묻지 않게)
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
    liftedAt: { type: Date, default: null },                                          // 관리 화면에서 해제한 시각
    liftedBy: { type: String, default: "" },
  },
  { timestamps: true }
);

export default mongoose.models.Sanction || mongoose.model("Sanction", SanctionSchema);
