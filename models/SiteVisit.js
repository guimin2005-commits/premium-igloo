import mongoose from "mongoose";

// 📌 2026-12-13 사이트 방문 기록(운영자 "둘 다 모으는데 나만 볼 수 있게") — 하루에 방문자 한 명당 한 줄.
//    vid: 로그인했으면 "u:<디스코드 ID>", 아니면 "a:<브라우저 무작위 ID>"(localStorage — 개인정보 아님).
//    hits: 그날 연 횟수(브라우저 세션 하나에 한 번 — app/components/SiteTracker.tsx). 관리자 계정은 적지 않는다.
//    dev: 본 도메인(premiumigloo.com) 밖(localhost · 미리보기)에서 온 기록 — 통계에서 뺀다. 쓰는 곳 app/api/track, 읽는 곳 app/api/admin/visits
const SiteVisitSchema = new mongoose.Schema(
  {
    day: { type: String, required: true }, // KST "YYYY-MM-DD"
    vid: { type: String, required: true },
    userId: { type: String, default: "" },
    name: { type: String, default: "" }, // 서버 별명(nickOf)
    account: { type: String, default: "" }, // 디스코드 계정 이름
    first: { type: Date, default: null },
    last: { type: Date, default: null },
    hits: { type: Number, default: 0 },
    dev: { type: Boolean, default: false },
  },
  { versionKey: false }
);
SiteVisitSchema.index({ day: 1, vid: 1 }, { unique: true });

export default mongoose.models.SiteVisit || mongoose.model("SiteVisit", SiteVisitSchema);
