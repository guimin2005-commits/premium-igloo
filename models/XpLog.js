import mongoose from "mongoose";

// 📌 XP 지급 로그 — 봇이 기록, 레벨 대시보드(로그 탭)·월간 랭킹에서 사용
//    100일 후 자동 삭제 (TTL 인덱스, DB 용량 보호 / 월간 집계에 한 달치가 온전히 남도록)
//    📌 2026-10-04 "보관 기간을 시즌 길이(약 92일)보다 길게, 예를 들어 100일로" — 60일 → 100일. 패스 진행도 · 내역이 시즌 전체로 잡히게.
//       이미 있는 TTL 인덱스는 스키마만 바꿔서는 안 바뀐다(옵션이 다른 같은 인덱스) — scripts/rules-review-botstate-xplog-ttl.mjs 로 collMod. bot/src/db.js 와 같은 값
const XpLogSchema = new mongoose.Schema({
  userId: { type: String, index: true },
  displayName: { type: String, default: "" },
  amount: { type: Number, default: 0 },
  reason: { type: String, default: "" },      // "chat" | "voice" | "attend"
  channelId: { type: String, default: "" },
  channelName: { type: String, default: "" },
  // 📌 채널의 카테고리(스레드는 부모 채널의 카테고리) — 퀘스트 채널 조건이 카테고리로도 맞추게(2026-10-03부터, 봇 bot/src/xp.js). bot/src/db.js 와 같은 칸
  pc: { type: String, default: "" },
  // 📌 스레드에서 받은 채팅이면 그 부모 채널(아니면 칸 없음) — 퀘스트 채널 조건 · 채널 수가 부모로 센다(lib/questKinds.js). bot/src/db.js 와 같은 칸
  pt: { type: String },
  // 📌 핫타임으로 더 받은 몫(+ 그 몫의 패스 가속) — 채팅 · 음성 줄에만, 핫타임 밖 · 예전 줄은 칸 없음(봇 bot/src/xp.js). bot/src/db.js 와 같은 칸
  //    2026-10-19 운영자 "핫타임 수치는 이벤트 패스 진행도에 포함 안 되게" — lib/eventPass.js 가 amount + passBoost 에서 뺀다(레벨 · 시즌 패스는 그대로)
  hot: { type: Number },
  // 📌 가속으로 더 받은 패스 경험치(시즌 3 부터 — lib/passXp.js) — 음성 · 출석 줄에만. bot/src/db.js 와 같은 칸
  passXp: { type: Number },
  // 📌 음성 지급 줄에만 — 그 주기의 음성 상황(봇 features/voiceXp.js). 예전 줄 · 채팅 · 출석 줄에는 없다. bot/src/db.js 와 같은 칸
  //    n: 그 채널의 봇 아닌 사람 수(본인 포함) · mute: 마이크 꺼짐(본인 · 서버) · deaf: 헤드셋 꺼짐(본인 · 서버)
  //    live: 화면 공유 · 캠 · idle: 마지막 활동(채팅 · 음성 상태 바뀜 · 명령 · 버튼) 뒤 지난 분 — 봇 재시작 뒤 아직 활동 기록이 없어 모르면 칸 없음(lib/adminActivity "모름")
  ctx: {
    n: Number,
    mute: Boolean,
    deaf: Boolean,
    live: Boolean,
    idle: Number,
  },
  // 📌 음성 지급 줄에만 — 그 주기(초, 봇 bot/src/xp.js). 관리 › 이상 활동이 로그마다 센다(lib/adminActivity.js). bot/src/db.js 와 같은 칸
  sec: { type: Number },
  createdAt: { type: Date, default: Date.now, index: { expires: 60 * 60 * 24 * 100 } },
});

export default mongoose.models.XpLog || mongoose.model("XpLog", XpLogSchema);
