import mongoose from "mongoose";

// 📌 서포터즈 제재 기록(2026-11-10) — 관리 › 서포터즈 › 제재에서 관리자가 직접 적는다(디스코드 조치를 대신하지 않는 기록장).
//    서포터즈 「제재」 탭 · 홈 「제재」가 visible 인 것만 읽는다. 문구(label) · 진행 여부(status)는 저장하지 않고 읽을 때 계산한다(lib/supporterSanctions.js)
const SupporterSanctionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },                                          // 표시 이름 1~32자
    targetId: { type: String, default: "" },                                         // "" 또는 디스코드 유저 ID
    action: { type: String, required: true, enum: ["warn", "timeout", "kick", "ban"] }, // 경고 · 타임아웃 · 추방 · 차단
    from: { type: Date, required: true },
    until: { type: Date, default: null },                                            // 타임아웃은 필수, 차단은 선택, 경고 · 추방은 null
    reason: { type: String, required: true },                                        // 1~80자
    visible: { type: Boolean, default: true },                                       // false 면 서포터즈 화면에 안 보인다
    // 저장할 때 받아 둔 디스코드 프로필 사진 — 목록을 읽을 때마다 디스코드에 묻지 않게(없으면 기본 사진)
    avatar: { type: String, default: "" },
    createdBy: { type: String, default: "" },                                        // 적은 관리자 계정 이름
  },
  { timestamps: true }
);

SupporterSanctionSchema.index({ from: -1 });

export default mongoose.models.SupporterSanction || mongoose.model("SupporterSanction", SupporterSanctionSchema);
