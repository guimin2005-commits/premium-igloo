import mongoose from "mongoose";

// 📌 관리자 → 특정 유저 알림(사이트 알림함의 원본)
//  · 사이트 알림함이 본문/기록의 원본이며, 디스코드 DM은 "새 알림 도착" 핑 용도
const NotificationSchema = new mongoose.Schema({
  recipientName: { type: String, required: true, index: true }, // 디스코드 사용자명(수신자) — 표시용
  // 📌 디스코드 ID — 발송 때 반드시 채운다(lib/adminNotice.js). 내 알림은 ID 로 찾고, ID 가 없는 옛 문서만 이름으로 찾는다
  recipientId: { type: String, index: true },
  type: { type: String, default: "안내" },                       // 경고 | 제재 | 안내 | 축하 | 일반
  title: { type: String, required: true },
  content: { type: String, required: true },
  read: { type: Boolean, default: false },
  readAt: { type: Date },
  dmSent: { type: Boolean, default: false },                    // 디스코드 DM 발송 성공 여부
  dmSkip: { type: Boolean, default: false },                    // DM 을 보내지 않기로 한 알림(dmSent false 가 「못 보냄」이 아니다)
  sentBy: { type: String },                                     // 발송한 관리자 닉네임
  // 단체 발송(models/DmBlast _id) — 봇이 한 사람씩 넣은 줄. 관리 › 알림 발송 목록은 이 줄 대신 단체 발송 한 줄로 보인다(bot/src/features/dmBlast.js)
  sendId: { type: String },
  // 📌 유저가 알림함에서 '전체 삭제'한 시각 — 기록은 지우지 않고 유저 화면에서만 뺀다.
  //    경고 · 제재 발송 기록이 유저 손으로 사라지면 안 된다. 관리 › 알림 발송 목록에는 그대로 남는다.
  hiddenAt: { type: Date, default: null },
  // 📌 2026-10-31 알림함 개선 — 봇 DM 도 알림함에 한 줄(bot/src/inbox.js). 종류 칩 · 작은 글자 · 아이콘은 lib/inboxKinds.js
  //    source: "bot"(봇 DM 기록) · "site"(사이트가 넣은 안내 — 괴담회 그룹 승인 등) · ""(운영팀 발송)
  //    kind: 봇 메시지 키(purchaseGranted …) · summary: 목록 한 줄(없으면 content) · link: DM 단추와 같은 단추(사이트 경로)
  //    detail: DM 칸(수량 · 사유 …) — 상세에서 표로 · expireAt: 봇 기록은 90일(지우는 TTL 인덱스는 봇 모델이 만든다 — 테스트 사이트가 같은 DB 를 읽어 여기엔 두지 않는다)
  source: { type: String, default: "" },
  kind: { type: String, default: "" },
  summary: { type: String, default: "" },
  link: { label: { type: String }, url: { type: String } },
  detail: [{ _id: false, name: String, value: String }],
  expireAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.models.Notification || mongoose.model("Notification", NotificationSchema);
