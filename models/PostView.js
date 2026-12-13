import mongoose from "mongoose";

// 📌 2026-12-13 글 조회 기록(운영자 "둘 다 모으는데 나만 볼 수 있게") — 글 하나에 읽은 사람 한 명당 한 줄.
//    vid 는 SiteVisit 과 같은 꼴("u:<디스코드 ID>" · "a:<브라우저 ID>"). hits: 연 횟수(브라우저 세션 하나에 한 번).
//    관리자 계정은 적지 않는다. dev: 본 도메인 밖 기록(통계에서 뺀다). 쓰는 곳 app/api/track, 읽는 곳 app/api/admin/visits
const PostViewSchema = new mongoose.Schema(
  {
    postId: { type: String, required: true },
    vid: { type: String, required: true },
    userId: { type: String, default: "" },
    name: { type: String, default: "" },
    account: { type: String, default: "" },
    first: { type: Date, default: null },
    last: { type: Date, default: null },
    hits: { type: Number, default: 0 },
    dev: { type: Boolean, default: false },
  },
  { versionKey: false }
);
PostViewSchema.index({ postId: 1, vid: 1 }, { unique: true });

export default mongoose.models.PostView || mongoose.model("PostView", PostViewSchema);
