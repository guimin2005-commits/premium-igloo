import mongoose from "mongoose";

// 📌 봇 XP 기본 정책 — 레벨 대시보드(기본 정책 탭)에서 설정, 봇이 1분 주기 자동 반영
//    단일 문서(key: "main")로 관리. bot/src/db.js 와 동일해야 함

// 연속 출석 보너스 규칙 한 줄 — 정리(days 1~365 · 최대 10줄)는 app/api/bot-settings 가 한다
const AttendStreakRuleSchema = new mongoose.Schema({
  days: { type: Number, default: 1 },       // 연속 일수
  xp: { type: Number, default: 0 },
  point: { type: Number, default: 0 },      // 빙옥
  repeat: { type: Boolean, default: false }, // true 면 days 의 배수마다
}, { _id: false });

// 📌 연속 부스팅 보상 단계 한 줄 — 정리(개월 1~120 · 최대 12줄)는 app/api/bot-settings · lib/booster.js boosterRewardsOf. bot/src/db.js 와 같아야 한다
const BoosterStepRuleSchema = new mongoose.Schema({
  months: { type: Number, default: 1 }, // 연속 개월
  xp: { type: Number, default: 0 },
  point: { type: Number, default: 0 },  // 빙옥
}, { _id: false });

const BotSettingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: "main" },

  chatXp: { type: Number, default: 200 },          // (구) 채팅 1회 고정 지급량 — 호환용으로 남겨 두고 지급은 min/max 를 쓴다
  // 📌 채팅 1회 지급은 [chatXpMin, chatXpMax] 사이의 랜덤 정수. 강화 단계(UserXp.chatEnhance)마다
  //    양끝에 chatEnhanceStep 씩 더해진다 (lib/enhance.js · bot/src/features/chatXp.js)
  chatXpMin: { type: Number, default: 50 },
  chatXpMax: { type: Number, default: 500 },
  chatEnhanceStep: { type: Number, default: 50 },          // 단계당 최소·최대에 더해지는 XP
  chatEnhanceMax: { type: Number, default: 10 },           // 최대 단계
  chatEnhanceBaseCost: { type: Number, default: 20000 },   // 1단계 비용
  chatEnhanceCostGrowthPct: { type: Number, default: 50 }, // 단계마다 비용 상승 %
  chatCooldownSec: { type: Number, default: 60 },  // 채팅 쿨타임 (초)
  voiceXp: { type: Number, default: 3000 },        // 음성 1회 지급량
  voiceIntervalSec: { type: Number, default: 300 },// 음성 지급 주기 (초)
  // 📌 음성 강화 — 단계(UserXp.voiceEnhance)당 음성 1회 지급에 voiceEnhanceStep 씩 영구 가산
  voiceEnhanceStep: { type: Number, default: 300 },
  voiceEnhanceMax: { type: Number, default: 10 },
  voiceEnhanceBaseCost: { type: Number, default: 50000 },
  voiceEnhanceCostGrowthPct: { type: Number, default: 50 },
  attendXp: { type: Number, default: 7000 },
  attendPoint: { type: Number, default: 0 },      // 출석 1회 POINT
  attendPassPoint: { type: Number, default: 0 },  // 출석 1회 패스 포인트
  attendVoiceMin: { type: Number, default: 60 },
  // 📌 2026-10-04 AFK 방지 시스템 — 음성 채널에 혼자인 사람에게 [확인] 버튼(그 음성 채널 채팅, 본인만 누름). 첫 확인은 혼자 afkCheckFirstMin 분,
  //    그 뒤는 afkCheckMinMin~afkCheckMaxMin 분 사이 무작위. afkCheckReplyMin 분 안에 안 누르면 서버 잠수 채널로 옮긴다(bot/src/features/afkCheck.js)
  afkCheckOn: { type: Boolean, default: true },
  //    📌 2026-12-07 운영자 「잠수의 기준」 — 혼자(마이크 켬 · 마이크만 끔) 15분 · 2인 이상에 마이크만 끔 30분(afkCheckMutedMin) · 헤드셋 끔과 2인 이상 마이크 켬은 확인 안 함 · 다음 확인 20~30분
  afkCheckFirstMin: { type: Number, default: 15 }, // 혼자 — 2026-10-04 "최소 시간 1시간" → 12/7 15분
  afkCheckMutedMin: { type: Number, default: 30 }, // 2인 이상 · 마이크만 끔
  afkCheckSanctionMin: { type: Number, default: 30 }, // 제재받은 사람(음성 XP 정지 · XP 획득 중단 기록)의 첫 확인 — "제재 먹은 인원은 최소 시간 30분"
  afkCheckMinMin: { type: Number, default: 20 },
  afkCheckMaxMin: { type: Number, default: 30 },
  afkCheckReplyMin: { type: Number, default: 5 },
  // 📌 2026-11-15 음성 방(봇 bot/src/features/voiceRooms.js) — TempVoice 대신 봇이 방을 만든다. 끄면 새 방만 안 만들고, 이미 만든 방은 비면 지운다.
  //    voiceRoomHubId: 들어오면 방이 생기는 음성 채널(만들기 채널). 방은 그 채널의 카테고리에 「🎧┆VOICE #번호」로 생긴다
  voiceRoomOn: { type: Boolean, default: false },
  voiceRoomHubId: { type: String, default: "" },
  //    관리 › 음성채널 › 설정 — 기본 이름(「🎧┆」 뒤, {번호} 필수) · 새 채널 인원(0 = 제한 없음) · 이름 금칙어 · 빈 채널 지우기까지 초(0 = 바로)
  voiceRoomBaseName: { type: String, default: "VOICE #{번호}" },
  voiceRoomDefaultLimit: { type: Number, default: 0 },
  voiceRoomBannedWords: { type: [String], default: [] },
  voiceRoomDeleteDelaySec: { type: Number, default: 0 },
  //    📌 만들기 채널 여러 개 — [{ hubId, baseName, limit }](비면 위 한 칸 설정을 쓴다 — 봇 voiceRooms/logic.js hubsOf)
  voiceRoomHubs: { type: [mongoose.Schema.Types.Mixed], default: [] },
  //    자동 생성 금지 — 금칙어 이름 N번(24시간 안) → D일 · 경고 N회(30일 안) → D일. N 0 = 끔
  voiceRoomWordHits: { type: Number, default: 3 },
  voiceRoomWordBanDays: { type: Number, default: 1 },
  voiceRoomWarnHits: { type: Number, default: 3 },
  voiceRoomWarnBanDays: { type: Number, default: 7 },
  // 📌 2026-10-14 핫타임(lib/hotTime.js · 봇 hotTime.js) — 기간 [hotTimeFrom, hotTimeUntil) 안에는 채팅 · 음성 「기본 XP + 강화 + 음성 등급 가산」 × 배수.
  //    금 · 토 · 일(KST)은 hotTimeWeekendMult, 그 밖의 날은 hotTimeWeekdayMult. 역할 버프 · 채널 · 기간제 부스트 · 아이템 효과에는 안 붙는다
  hotTimeOn: { type: Boolean, default: false },
  hotTimeName: { type: String, default: "" },
  hotTimeFrom: { type: Date, default: null },
  hotTimeUntil: { type: Date, default: null },
  hotTimeWeekdayMult: { type: Number, default: 1.5 },
  hotTimeWeekendMult: { type: Number, default: 2 },
  // 📌 2026-11-14 핫타임 일정(관리 › 일정 · app/api/admin/hot-times) — 여러 개를 미리 등록. 한 줄 = { id, name, on, from, until, weekdayMult, weekendMult, time: { from, to } | null }.
  //    목록이 있으면(빈 배열 포함) 위 hotTime* 칸은 읽지 않는다(lib/hotTime.js hotTimeEntries — 봇도 같은 블록). 봇은 lean 으로 읽어 스키마 없이도 받는다
  hotTimes: { type: [mongoose.Schema.Types.Mixed], default: undefined },   // 일일 출석 인정 기준 — 음성 접속 누적 분       // 출석 1회 지급량
  // 📌 연속 출석 보너스 — 기본 꺼짐. days 일 연속 달성 시 xp·point 지급, repeat 면 days 의 배수마다 (bot/src/attend.js)
  attendStreakEnabled: { type: Boolean, default: false },
  attendStreakRules: { type: [AttendStreakRuleSchema], default: [] },
  // 📌 서버 부스터 보상(2026-10-25 — 관리 › 레벨 설정 「서버 부스터 보상」, 봇 features/boosterBonus.js 가 지급). 비어 있으면 lib/booster.js 기본값.
  //    사다리는 default undefined — 칸이 없는 옛 문서(기본 사다리)와 "끔"(빈 배열)을 가른다
  boosterStartXp: { type: Number, default: 150000 },
  boosterStartPoint: { type: Number, default: 30 },
  boosterLadder: { type: [BoosterStepRuleSchema], default: undefined },
  // 📌 연속 부스팅 「사용」 — 켜야만 봇이 주고 부스터 화면에 보인다(lib/booster.js boosterRewardsOf). 기본 꺼짐 — 수치를 고친 뒤 켠다
  boosterLadderOn: { type: Boolean, default: false },

  muteMode: { type: String, default: "reduce" },   // "off"(제한 없음) | "reduce"(감소) | "block"(차단)
  muteReducePct: { type: Number, default: 90 },    // reduce일 때 감소율 %
  muteTarget: { type: String, default: "both" },   // "both"(마이크+헤드셋 모두 뮤트 시) | "any"(하나라도 뮤트 시)

  resetOnLeave: { type: Boolean, default: false }, // 서버 퇴장 시 XP 초기화

  // 📌 주기별 노출 개수 — 등록된 퀘스트 중 매 주기마다 이 개수만큼 무작위로 뽑아 보여준다.
  //    0이면 뽑지 않고 전부 보여준다. 뽑기는 주기 키(날짜/주/월)로 고정되므로
  //    같은 주기 안에서는 모든 유저가 같은 세트를 보고, 새로고침해도 바뀌지 않는다.
  questPickDaily: { type: Number, default: 0 },
  questPickWeekly: { type: Number, default: 0 },
  questPickMonthly: { type: Number, default: 0 },
  // 📌 주기별 퀘스트 바꾸기(리롤) 무료 횟수 — 유저마다 그 주기에 아직 달성하지 않은 퀘스트를 이만큼 무료로 다른 퀘스트로 바꿀 수 있다(0 = 무료 없음 · 최대 5).
  //    규칙은 lib/questKinds.js "바꾸기" (2026-10-11)
  questRerollDaily: { type: Number, default: 3 },
  questRerollWeekly: { type: Number, default: 3 },
  questRerollMonthly: { type: Number, default: 3 },
  // 📌 유료 바꾸기 값(빙옥) — 무료를 다 쓴 뒤 회차마다 이 값을 내고 바꾼다(횟수 제한 없음 · 0 = 유료 끔 · 0~100). 2026-10-11
  questRerollPriceDaily: { type: Number, default: 1 },
  questRerollPriceWeekly: { type: Number, default: 2 },
  questRerollPriceMonthly: { type: Number, default: 3 },

  // ARCTIC 공개 여부 — false면 관리자만 접근 가능 (준비 중 상태)
  shopPublic: { type: Boolean, default: false },
  // 📌 ARCTIC 결제 캐시백 규칙 — 상점 관리 › 설정(app/api/bot-settings PATCH). 2026-10-04 "관리자가 정하게 해".
  //    shopCashbackCap: 캐시백 효과(아이템 shopCashback) 합의 상한 %(0~100) · cashbackOnPoint: 빙옥으로 낸 몫에도 캐시백(빙옥을 XP 로 쳐서)
  //    결제 API 가 lean 으로 읽어 lib/itemEffects cashbackRuleOf 로 푼다(값이 없는 옛 문서는 30% · 꺼짐). 봇은 읽지 않는다
  shopCashbackCap: { type: Number, default: 30 },
  cashbackOnPoint: { type: Boolean, default: false },
  // SYSTEM : LEVEL 공개 여부 — 리뉴얼 후 10월 공개 예정. false 면 관리자만 /level 을 보고
  // 일반 유저에게는 예고 화면·메뉴 숨김. ARCTIC 은 /level 안에 있으므로 이것이 꺼지면 함께 닫힌다.
  levelPublic: { type: Boolean, default: false },

  // 📌 시즌 전환 때도 절대 떼지 않는 역할 (펭귄 등급 등)
  //    상점 상품이 아니어도 같은 역할 ID를 파는 상품이 생길 수 있고,
  //    등급 역할이 잘못 떨어지면 채널 접근이 통째로 막힌다 — 안전장치로 따로 잠가 둔다.
  protectedRoleIds: { type: [String], default: [] },

  levelupChannelId: { type: String, default: "" }, // 레벨업 알림 채널 (비우면 알림 끔)
  levelupMessage: { type: String, default: "🎉 {user} 님이 **Lv.{level}** 에 도달했습니다!" },

  // 레벨 보상 역할 지급 알림 (채널 비우면 레벨업 채널 사용, 그마저 없으면 알림 끔)
  roleGrantChannelId: { type: String, default: "" },
  roleGrantMessage: { type: String, default: "🎖 {user} 님에게 **{role}** 역할이 지급되었습니다! (Lv.{level})" },
  roleGrantEnabled: { type: Boolean, default: true },

  // 📌 자동 출석 알림 채널 — 음성 누적 자동 출석 때 봇 메시지 autoAttend 를 보낸다. 비우면 레벨업 채널, 그마저 없으면 보내지 않는다.
  //    켜기 · 끄기 · 문구는 봇 메시지(autoAttend). bot/src/db.js 와 같아야 한다
  attendChannelId: { type: String, default: "" },

  // 📌 공지 채널 — 사이트 공지를 봇이 보내는 곳(bot/src/features/noticeAnnounce.js). 비우면 보내지 않고 실패로 남긴다.
  //    문구 · 디자인은 봇 메시지(noticePost). bot/src/db.js 와 같아야 한다
  noticeChannelId: { type: String, default: "" },

  // 📌 시즌 결산 — RANKER 역할(상위 3인). 비우면 결산 기록(SeasonResult)만 하고 역할은 주지 않는다
  rankerRoleId: { type: String, default: "" },

  // 📌 기간제 만료 임박 DM — 만료 N시간 전에 한 번 (bot/src/features/expiryReminder.js)
  expiryReminderEnabled: { type: Boolean, default: true },
  expiryReminderHours: { type: Number, default: 24 }, // 1~168

  // 📌 서포터즈 — 역할 보유자만 /supporters 입장. 봇은 읽지 않지만 같은 문서라 스키마를 맞춰 둔다
  //    (bot/src/db.js 와 이름·기본값이 반드시 같아야 한다 — 빠지면 봇 upsert 때 기본값이 사라진다)
  supporterRoleId:      { type: String, default: "" },      // 서포터즈 역할 — 관리자가 /admin/bot 역할 탭에서 지정
  supporterBaseXp:      { type: Number, default: 150000 },  // 월 기본 지급 XP (평가 입력의 기본값)
  supporterGoalChat:    { type: Number, default: 0 },       // 월 목표 채팅 횟수 (0 = 목표 없음)
  supporterGoalVoiceMin:{ type: Number, default: 0 },       // 월 목표 음성 분 (0 = 목표 없음)

  // 📌 내역 기준 시각 — 값이 있으면 XP · 빙옥 내역(/api/xp/ledger)은 이 시각 이전 움직임을 모든 출처에서 빼고, 이번 달 합계도 이 시각부터 센다.
  //    기록은 지우지 않는다(되돌리려면 null). 설정 저장(app/api/bot-settings POST)은 이 칸을 건드리지 않는다. bot/src/db.js 와 같아야 한다
  ledgerSince: { type: Date, default: null },

  updatedAt: { type: Date, default: Date.now },
});

export default mongoose.models.BotSetting || mongoose.model("BotSetting", BotSettingSchema);
