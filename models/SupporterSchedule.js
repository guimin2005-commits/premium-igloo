import mongoose from "mongoose";

// 📌 서포터즈 서버 일정(2026-11-10) — 관리 › 운영 › 일정에서 관리자가 적고, 서포터즈 홈 달력이 읽는다(핫타임 · 공개한 이벤트는 저절로 — lib/supporterSchedule.js).
//    날짜는 KST 달력 날짜 "YYYY-MM-DD" 글자 그대로 둔다(글자 비교로 달 겹침을 찾는다). 하루짜리는 start = end.
//    검증 · 공개 모양은 lib/supporterSchedule.js 한 곳
const SupporterScheduleSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },                                  // 1~40자
    kind: { type: String, required: true, enum: ["sup", "ev", "hot", "srv"] }, // 서포터즈 · 이벤트 · 핫타임 · 서버
    start: { type: String, required: true },                                  // "YYYY-MM-DD" (KST)
    end: { type: String, required: true },                                    // "YYYY-MM-DD" (KST) — start 이상
    time: { type: String, default: "" },                                      // "HH:MM" 또는 "" (종일)
    memo: { type: String, default: "" },                                      // 80자까지
    createdBy: { type: String, default: "" },                                 // 적은 관리자 계정 이름
    hidden: Boolean,                                                          // 저절로 뜨는 것(핫타임 · 이벤트)과 겹쳐 감춘 일정
  },
  { timestamps: true }
);

// 달 겹침(start <= 말일 AND end >= 1일) · 예정(end >= 오늘) 조회
SupporterScheduleSchema.index({ start: 1 });
SupporterScheduleSchema.index({ end: 1 });

export default mongoose.models.SupporterSchedule || mongoose.model("SupporterSchedule", SupporterScheduleSchema);
