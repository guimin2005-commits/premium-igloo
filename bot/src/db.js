// ── MongoDB 연결 + 모델 (사이트와 공유되는 컬렉션) ──
import mongoose from "mongoose";

const UserXpSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, index: true },
  username: { type: String, default: "" },
  displayName: { type: String, default: "" },
  xp: { type: Number, default: 0 },
  level: { type: Number, default: 0 },
  lastChatXpAt: { type: Date, default: null },
  lastAttendDate: { type: String, default: "" }, // "2026-07-05" (KST)
  // 스키마에 없으면 strict 모드에서 $inc 가 조용히 버려진다 — 사이트가 이 값을 보여주므로 반드시 필요
  attendCount: { type: Number, default: 0 },
  // 📌 연속 출석 — claimAttendance(attend.js)가 씀. 어제 출석이면 +1, 끊기면 1 부터 (models/UserXp.js 와 같아야 한다)
  attendStreak: { type: Number, default: 0 },     // 지금 연속 일수
  attendBestStreak: { type: Number, default: 0 }, // 최고 연속 일수
  // POINT 관련 — 봇은 출석 때 빙옥(연속 출석 보너스 · 아이템 효과 출석 빙옥, attend.js)만 $inc 한다. upsert 로 문서를 만들 때 default 도 필요하다
  point: { type: Number, default: 0 },
  pointTierPaid: { type: Number, default: 0 },
  // 누적 음성 참여 시간(초) — 시즌 무관 통산 기록 (VOICE_TIME_START 이후부터 적립). 실제 접속 초 — features/voiceTime.js 가 20초마다 더한다
  voiceSeconds: { type: Number, default: 0 },
  // 오늘(KST) 음성 누적 분 — 출석 자동 지급 판정용
  voiceTodayMin: { type: Number, default: 0 },
  voiceTodayDate: { type: String, default: "" },
  // 📌 진행 중인 음성 XP 바퀴 — 봇이 20초마다 적고 다 주면 지운다(features/voiceTime.js). 재시작 뒤 이어 가거나 그 사이 나갔으면 머문 만큼 준다.
  //    { ch, chName, pc, sec, xp, muS, dfS, lvS, nS, idle(분 — null 모름), at, pend? } (models/UserXp.js 와 같은 칸)
  voiceCycle: { type: mongoose.Schema.Types.Mixed, default: undefined },
  // 📌 사탕 바구니(아이템 효과 voiceCandy — 2026-10-14 할로윈 「유령 펭귄의 초대」) — 음성 XP 를 받은 시간(초)을 쌓는 칸. 봇만 쓴다(bot/src/features/voiceXp.js payVoiceCycle).
  //    효과의 N분이 찰 때마다 사탕 하나(100~5,000 XP)를 주고 그만큼 뺀다 — 나머지는 남겨 재시작에도 이어 간다. models/UserXp.js · bot/src/db.js 와 같은 칸
  voiceCandySec: { type: Number, default: 0 },
  // 📌 머물수록 증가(아이템 효과 voiceStay — 2026-10-18 마녀의 모래시계) — 같은 음성 채널에 이어서 머문 초 { ch, sec, at }. 봇만 쓴다(bot/src/features/voiceTime.js).
  //    나가거나 옮기면 지운다. 재시작 때 같은 채널에 그대로 있고 10분 안의 기록이면 이어 간다. models/UserXp.js · bot/src/db.js 와 같은 칸
  voiceStay: { type: mongoose.Schema.Types.Mixed, default: undefined },
  // 📌 마지막 활동 시각 — 음성에 있는 동안의 마지막 채팅 · 음성 상태 바뀜 · 명령 · 버튼. features/activity.js 가 20초마다 적고 음성에서 나가면 비운다.
  //    재시작 뒤 읽어 음성 XP 로그의 무활동(ctx.idle)을 이어 센다 (models/UserXp.js 와 같은 칸)
  lastActiveAt: { type: Date, default: null },
  // 📌 음성 XP 정지 — 사이트 관리자가 세우고 봇은 읽기만 한다(features/voiceXp.js 가 이 사람의 음성 주기를 통째로 건너뛴다).
  //    (models/UserXp.js 와 이름·기본값이 반드시 같아야 한다)
  voiceXpOff: { type: Boolean, default: false },
  voiceXpOffAt: { type: Date, default: null },
  voiceXpOffBy: { type: String, default: "" },
  // 📌 XP 획득 중단 — 사이트 관리자가 세우고(POST /api/admin/users/xp-stop) 봇은 읽기만 한다. xpStopFrom ≤ 지금 < xpStopUntil 이면 중단 중.
  //    판정은 xpStop.js(60초마다 끝나지 않은 중단을 읽는다 — xpStopUntil 색인). (models/UserXp.js 와 이름·기본값이 반드시 같아야 한다)
  xpStopFrom: { type: Date, default: null },
  xpStopUntil: { type: Date, default: null, index: true },
  xpStopBy: { type: String, default: "" },
  xpStopReason: { type: String, default: "" },
  // 📌 잠수 채널 이동(봇 features/afkCheck.js — 잠수 확인에 응답하지 않아 서버 잠수 채널로 옮겨진 것). 2026-10-13 운영자 "제재 먹은 인원은
  //    1회 · 2회 · 3회 반복되면 잠수 메시지 오는 시간을 5분씩 줄여 10분까지" · 횟수는 저절로 지우지 않는다(관리 › 제재 · 잠수 기록에서 관리자가 지운다)
  //    afkMoves: 지금까지 옮겨진 횟수 · afkSanctionMoves: 그중 제재 중에 옮겨진 횟수(첫 확인 시간을 줄이는 데 쓴다) · afkMovedAt: 마지막으로 옮겨진 시각
  afkMoves: { type: Number, default: 0 },
  afkSanctionMoves: { type: Number, default: 0 },
  afkMovedAt: { type: Date, default: null },
  // 📌 아이템 효과 "하루 1번" 기록 — 키 "<itemId>:<effectId>" → 마지막으로 받은 날(KST "YYYY-MM-DD").
  //    하루 첫 채팅 · 하루 음성 N분 효과가 itemEffects.js claimDaily 로 조건부 갱신해 하루 한 번만 지급한다.
  //    (Map 키에 점 · $ 가 들어가면 안 되므로 claimDaily 가 키를 정리해서 쓴다)
  effectDaily: { type: Map, of: String, default: {} },
  // 이번 시즌 도달한 최고 레벨 — xp.js · grantQueue.js 가 레벨 쓰기와 같은 쓰기에서 $max 로 적는다. 사이트 models/UserXp.js 와 같이
  //    📌 2026-10-17 레벨업 아이템 효과는 이 값을 넘은 레벨만 준다(다시 오른 레벨엔 안 줌). 관리자 초기화가 0 으로 비운다 — 시즌 XP 초기화 때도 같이 비울 것
  //    레벨 업 퀘스트 · 레벨업 알림은 이 값을 보지 않는다 — 다시 오른 레벨도 매번 센다(시작 레벨 0 → 1 은 제외). 업적 레벨(lib/achievements)은 max(level, 이 값)
  maxLevel: { type: Number, default: 0 },
  // 📌 평생 활동 횟수(업적 — 2026-11-07) — features/activityTotals.js 가 지난 날짜의 ActivityStat 몫을 옮겨 쌓는다. actRolledDay = 여기까지 옮긴 KST 날짜. 사이트 models/UserXp.js 와 같은 칸
  msgTotal: { type: Number, default: 0 },
  reactedTotal: { type: Number, default: 0 },
  dawnTotal: { type: Number, default: 0 },
  actRolledDay: { type: String, default: undefined },
  // 📌 펫(2026-11-07 사이트 lib/pets.js) — earnedXp: grantXp 가 쌓는 번 XP(늘기만 한다). 나머지는 사이트가 쓴다(착용 app/api/xp/pet). 사이트 models/UserXp.js 와 같은 칸
  earnedXp: { type: Number, default: 0 },
  petPick: { type: String, default: "" },
  petBaseXp: { type: Number, default: 0 },
  petGrown: { type: mongoose.Schema.Types.Mixed, default: undefined },

  // 사이트에서 XP·레벨을 바꿨을 때 레벨 역할을 다시 맞추도록 세우는 표시
  needsRoleSync: { type: Boolean, default: false },

  // 📌 강화 단계 — 사이트(app/api/xp/enhance)가 올리고 봇은 읽기만 한다. 영구 값(시즌 무관).
  //    채팅: 1회 지급 구간 양끝에 단계 × chatEnhanceStep 가산 / 음성: 1회 지급에 단계 × voiceEnhanceStep 가산
  //    (models/UserXp.js 와 이름·기본값이 반드시 같아야 한다)
  chatEnhance: { type: Number, default: 0 },
  voiceEnhance: { type: Number, default: 0 },
  // 강화에 실제로 낸 값 누적 — 사이트의 관리자 테스트 초기화가 환불에 쓴다 (models/UserXp.js 와 같은 모양)
  enhancePaid: {
    xp: { type: Number, default: 0 },
    point: { type: Number, default: 0 },
  },
  // 📌 2026-12-27 아이템 장착 · 강화 — { on: [장착한 아이템 id], off: [뺀 id], slots: 산 칸, lv: { id: 단계 }, fail: { id: 연속 실패 }, paid: { xp, point } }.
  //    규칙은 lib/itemGear.js(봇 bot/src/itemGear.js 와 같은 파일). 사이트(app/api/xp/gear)가 적고 봇은 읽기만 한다. 시즌이 바뀌어도 남는다. 안 만졌으면 칸 없음
  gear: { type: mongoose.Schema.Types.Mixed, default: undefined },
  // 📌 2026-12-28 역할 「착용」 — off: 벗어 둔 역할(구매 기록 있음), kept: 벗어 둔 역할(기록 없이 역할로만 갖고 있던 것 — 이 줄이 유일한 보유 근거),
  //    at: 마지막으로 바꾼 때, lock: 바꾸는 중 잠금. 규칙은 lib/roleWear.js(봇 bot/src/roleWear.js 와 같은 파일). 안 만졌으면 칸 없음
  roleWear: {
    off: { type: [String], default: undefined },
    kept: { type: [String], default: undefined },
    at: { type: Date },
    lock: { type: Date },
  },

  // 📌 시즌 패스 — 봇은 읽지 않지만 사이트와 같은 문서라 스키마를 맞춰 둔다.
  //    빠지면 봇의 upsert 가 문서를 만들 때 사이트가 기대하는 기본값이 없어진다.
  //    (models/UserXp.js 와 이름·기본값이 반드시 같아야 한다)
  passSeason: { type: Number, default: 0 },        // SEASON.number 와 다르면 새 시즌 — 사이트가 진행도를 다시 스냅샷한다
  passBaseXp: { type: Number, default: 0 },        // 시즌 시작 시점의 누적 XP (진행도 = xp - passBaseXp)
  passUnlocked: { type: Boolean, default: false }, // 프리미엄 트랙 해금 여부 (시즌마다 초기화)
  // 📌 패스 경험치 출발점(시즌 3 부터 — lib/passXp.js · bot/src/passXp.js) — 시즌이 시작될 때의 통산 음성 초 · 출석 수. null 이면 아직 안 찍힘(사이트가 조회 때 찍는다)
  //    passFast: 이번 시즌에 패스가 열린 적 있음(20% 더 — 부스트를 멈춰도 쌓은 값이 줄지 않게). models/UserXp.js · bot/src/db.js 와 같은 칸
  passVoiceBase: { type: Number, default: null },
  passAttendBase: { type: Number, default: null },
  passBoostXp: { type: Number, default: 0 }, // 이번 시즌에 가속(아이템 효과 passBoost)으로 더 받은 패스 경험치 — 음성 · 출석 몫(xp.js)
  passFast: { type: Boolean, default: false },
  // 고른 카드 스킨 — "" 안 고름 · "none" 끔 · 스킨 키 (models/UserXp.js 와 같은 칸). 이미지 카드 그릴 때 읽는다(botMessages withSkin)
  cardSkinPick: { type: String, default: "" },
  // 고른 카드 배경 — "" 안 고름 · "none" 끔 · 배경 키 sc_* (models/UserXp.js 와 같은 칸). 카드 스킨과 따로 고르고 함께 입는다 — 이미지 카드 그릴 때 읽는다(botMessages withSkin)
  cardScenePick: { type: String, default: "" },
  // 고른 레벨 막대(2026-10-31) — "" 안 고름(입은 배경의 짝 막대) · "none" 기본 막대 · 막대 키 bar_* (models/UserXp.js 와 같은 칸). 이미지 카드 그릴 때 읽는다(botMessages withSkin)
  cardBarPick: { type: String, default: "" },
  // 고른 아바타 테두리 — "" 안 고름 · "none" 끔 · 테두리 키(등급 키) (models/UserXp.js 와 같은 칸). /인벤토리 '착용' 표시에 읽는다
  avatarFramePick: { type: String, default: "" },
  // 고른 유물(2026-11-02 「사건의 지평선」) — { key, core, frame, border, bg, bar } (models/UserXp.js 와 같은 칸 · 사이트가 쓴다). /레벨 · 레벨업 카드가 읽는다(botMessages withSkin)
  //    default: undefined — upsert 가 빈 값을 만들지 않게
  relicPick: { type: new mongoose.Schema({ key: String, core: String, frame: Number, border: Number, bg: Number, bar: Number, icon: Number }, { _id: false }), default: undefined }, // icon — 카드 단추 아이콘 0 기본 · 1~3(2026-11-03)
  // 시즌 티어 테두리 — 시즌 결산(features/seasonSettle.js settleFrames)이 「시즌 끝 순간 등급」을 적는다(아이언은 ""). 다음 결산이 덮어쓴다 (models/UserXp.js 와 같은 칸)
  //    default: undefined — upsert 가 빈 값을 만들지 않게
  seasonFrame: { type: new mongoose.Schema({ season: Number, frame: String, at: Date }, { _id: false }), default: undefined },
  // 📌 시즌 XP 초기화 — 봇(features/seasonSettle.js resetEnded)이 결산 뒤 모두의 XP 를 0 으로 돌릴 때 { 끝난 시즌, 그때 지운 XP, 시각 }. 사람마다 한 번만 하게 하는 표시이자 되살릴 때 쓰는 값
  seasonReset: { type: new mongoose.Schema({ season: Number, xp: Number, at: Date }, { _id: false }), default: undefined },
  // 지난 시즌 기록 — 시즌 결산(features/seasonSettle.js settleFrames)이 seasonFrame 과 같은 차례에 한 줄씩 붙인다(같은 시즌은 한 번 · 최근 20개).
  //    { season, name, level, tier(등급 키 — 아이언은 "iron"), rank, total, at } (models/UserXp.js 와 같은 칸)
  //    default: undefined — upsert 가 빈 배열을 만들지 않게
  seasonHistory: {
    type: [new mongoose.Schema({ season: Number, name: String, level: Number, tier: String, rank: Number, total: Number, at: Date, seasonXp: Number, seasonRank: Number, maxLevel: Number, passTier: Number, passMax: Number, voiceSec: Number, attendDays: Number, voiceTotal: Number, attendTotal: Number }, { _id: false })],
    default: undefined,
  },
  // 승급 화면을 본 가장 높은 등급 인덱스 (models/UserXp.js 와 같은 칸 — 사이트만 쓴다, 봇은 읽지도 쓰지도 않는다)
  promoSeen: { type: Number, default: undefined },
  // 단 프로필 배지 — 아이템 id 배열, 칸 없음 = 안 고름(배지 없음 — 2026-10-04 자동 착용 없음) · [] = 전부 뗌 (models/UserXp.js 와 같은 칸).
  //    봇은 /인벤토리 '착용' 표시에만 읽는다(views/inventory.js)
  //    📌 default: undefined — 배열 칸 기본값([])이 봇 upsert 로 들어가면 기존 유저가 "전부 뗌"이 된다
  badgePick: { type: [String], default: undefined },
  // 해금 때 낸 값 — 사이트의 관리자 테스트 초기화가 환불에 쓴다 (models/UserXp.js 와 같은 모양)
  passUnlockPaid: {
    method: { type: String, default: "" },
    amount: { type: Number, default: 0 },
  },
  // 수령 기록은 티어의 안정 식별자(tid, "t1"·"t2" …)를 담는다. 인덱스로 담으면 시즌 도중
  // 티어를 중간에 추가할 때 뒤쪽이 밀려 이미 받은 보상을 다시 받을 수 있다 (models/SeasonPass.js 참고).
  passClaimedFree: { type: [String], default: [] }, // 수령한 무료 티어 tid
  passClaimedPaid: { type: [String], default: [] }, // 수령한 프리미엄 티어 tid

  updatedAt: { type: Date, default: Date.now },
});
export const UserXp = mongoose.models.UserXp || mongoose.model("UserXp", UserXpSchema);

// 관리자 대시보드(/admin/bot)에서 관리하는 역할 설정
const RoleConfigSchema = new mongoose.Schema({
  roleId: { type: String, required: true, unique: true },
  roleName: { type: String, default: "" },
  rewardLevel: { type: Number, default: null }, // 이 레벨 도달 시 자동 지급
  exclusive: { type: Boolean, default: false },  // 티어 사다리 — 최상위 하나만 유지
  buffXp: { type: Number, default: 0 },         // 채팅/음성 1회당 추가 XP
  attendBuffXp: { type: Number, default: 0 },   // 출석 1회당 추가 XP
  createdAt: { type: Date, default: Date.now },
});
export const RoleConfig = mongoose.models.RoleConfig || mongoose.model("RoleConfig", RoleConfigSchema);

// 📌 아이템 등록 (사이트 models/Item.js — 컬렉션 items) · ARCTIC 상품 (사이트 models/ShopItem.js — 컬렉션 shopitems)
//    봇은 읽기만 한다(lean) — 아이템 효과 보유 판정(itemEffects.js)에 필요한 칸만 옮겨 둔다. 절대 저장하지 말 것.
//    효과 칸의 모양 · 규칙 원본은 사이트 lib/itemEffects.js — 키를 바꾸면 사이트 모델과 같이 고칠 것.
const ItemSchema = new mongoose.Schema({
  name: { type: String, default: "" },
  type: { type: String, default: "item" },       // "role" | "perk" | "item" | "cosmetic"(꾸미기 — 역할 없음) | "physical"(기프트카드 — 효과 없음)
  roleId: { type: String, default: "" },
  visible: { type: Boolean, default: true },     // false 면 (B) 역할 보유 판정에서 "없는 것"으로 본다
  boosterPerk: { type: Boolean, default: false }, // 2026-10-24 서버 부스터 혜택 — 부스팅 중인 동안 가진 것으로 친다(./booster.js · 사이트 models/Item.js 와 같은 칸)
  sortOrder: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  chatBuffXp: { type: Number, default: 0 },      // 채팅 1회당 +N XP
  voiceBuffXp: { type: Number, default: 0 },     // 음성 1회당 +N XP
  attendBuffXp: { type: Number, default: 0 },    // 출석 시 +N XP
  // 조건 효과 — 한 칸: { id, on, mode, amount, minMinutes?, everyN?, days?, hourFrom?, hourTo?, channelIds? }
  effects: { type: [mongoose.Schema.Types.Mixed], default: [] },
});
export const Item = mongoose.models.Item || mongoose.model("Item", ItemSchema);

const ShopItemSchema = new mongoose.Schema({
  itemId: { type: String, default: "" },         // 아이템 등록(Item) 참조 — "" 이면 직접 설정한 상품
  roleId: { type: String, default: "" },
  type: { type: String, default: "role" },
  // 1개 단위 판매 · 기간제 가격표 — 봇은 읽기만(/인벤토리 ×N 묶음 판정 — itemEffects.js ownedItemList). 사이트 models/ShopItem.js 가 원천
  unitSale: { type: Boolean, default: false },
  durations: { type: [mongoose.Schema.Types.Mixed], default: [] },
});
export const ShopItem =mongoose.models.ShopItem || mongoose.model("ShopItem", ShopItemSchema);

// 레벨 대시보드에서 관리하는 채널/카테고리별 XP 정책
const ChannelConfigSchema = new mongoose.Schema({
  channelId: { type: String, required: true, unique: true },
  channelName: { type: String, default: "" },
  channelType: { type: String, default: "text" }, // "text" | "voice" | "category"
  boostXp: { type: Number, default: 0 },          // 이 채널에서 XP 지급 1회당 추가
  excluded: { type: Boolean, default: false },    // true면 이 채널에서 XP 지급 안 함
  createdAt: { type: Date, default: Date.now },
});
export const ChannelConfig = mongoose.models.ChannelConfig || mongoose.model("ChannelConfig", ChannelConfigSchema);

// 연속 출석 보너스 규칙 한 줄 (models/BotSetting.js 의 AttendStreakRuleSchema 와 같아야 한다)
const AttendStreakRuleSchema = new mongoose.Schema({
  days: { type: Number, default: 1 },       // 연속 일수
  xp: { type: Number, default: 0 },
  point: { type: Number, default: 0 },      // 빙옥
  repeat: { type: Boolean, default: false }, // true 면 days 의 배수마다
}, { _id: false });

// 📌 연속 부스팅 보상 단계 한 줄 (models/BotSetting.js 의 BoosterStepRuleSchema 와 같아야 한다 — 정리는 사이트 app/api/bot-settings · booster.js boosterRewardsOf)
const BoosterStepRuleSchema = new mongoose.Schema({
  months: { type: Number, default: 1 }, // 연속 개월
  xp: { type: Number, default: 0 },
  point: { type: Number, default: 0 },  // 빙옥
}, { _id: false });

// 대시보드에서 관리하는 XP 기본 정책 (단일 문서 key:"main")
const BotSettingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: "main" },
  chatXp: { type: Number, default: 200 }, // (구) 고정 지급량 — 호환용. 채팅 지급은 아래 min/max 랜덤을 쓴다
  // 채팅 1회 지급 = [chatXpMin, chatXpMax] 랜덤 정수, 강화 단계마다 양끝 + chatEnhanceStep
  chatXpMin: { type: Number, default: 50 },
  chatXpMax: { type: Number, default: 500 },
  chatEnhanceStep: { type: Number, default: 50 },
  chatEnhanceMax: { type: Number, default: 10 },           // 사이트 전용(강화 상한) — 스키마 동기화
  chatEnhanceBaseCost: { type: Number, default: 20000 },   // 사이트 전용(1단계 비용)
  chatEnhanceCostGrowthPct: { type: Number, default: 50 }, // 사이트 전용(단계당 비용 상승 %)
  chatCooldownSec: { type: Number, default: 60 },
  voiceXp: { type: Number, default: 3000 },
  voiceIntervalSec: { type: Number, default: 300 },
  // 음성 강화 — 단계당 음성 1회 지급에 voiceEnhanceStep 가산 (나머지 셋은 사이트 전용)
  voiceEnhanceStep: { type: Number, default: 300 },
  voiceEnhanceMax: { type: Number, default: 10 },
  voiceEnhanceBaseCost: { type: Number, default: 50000 },
  voiceEnhanceCostGrowthPct: { type: Number, default: 50 },
  attendXp: { type: Number, default: 7000 },
  // 출석 인정 기준(음성 누적 분) — 자동 출석 지급이 이 값을 읽는다.
  // 스키마에 없으면 strict 모드에서 조용히 버려져 관리자가 바꿔도 60으로 굳는다.
  attendVoiceMin: { type: Number, default: 60 },
  attendPoint: { type: Number, default: 0 },      // 출석 1회 POINT
  attendPassPoint: { type: Number, default: 0 },  // 출석 1회 패스 포인트
  // 📌 연속 출석 보너스 — 기본 꺼짐. days 일 연속 달성 시 xp·point, repeat 면 days 의 배수마다 (attend.js)
  attendStreakEnabled: { type: Boolean, default: false },
  attendStreakRules: { type: [AttendStreakRuleSchema], default: [] },
  // 📌 서버 부스터 보상(2026-10-25 · features/boosterBonus.js) — 최초 부스팅 XP · 빙옥, 연속 부스팅 단계. 비어 있으면 booster.js 기본값(boosterRewardsOf).
  //    사다리는 default undefined — 칸이 없는 옛 문서와 "끔"(빈 배열)을 가른다. models/BotSetting.js 와 같아야 한다
  boosterStartXp: { type: Number, default: 150000 },
  boosterStartPoint: { type: Number, default: 30 },
  boosterLadder: { type: [BoosterStepRuleSchema], default: undefined },
  boosterLadderOn: { type: Boolean, default: false }, // 연속 부스팅 「사용」 — 켜야만 준다(booster.js boosterRewardsOf). models/BotSetting.js 와 같아야 한다
  // 📌 시즌 결산 RANKER 역할 — 비우면 결산 기록만 하고 역할은 주지 않는다
  rankerRoleId: { type: String, default: "" },
  // 📌 기간제 만료 임박 DM — 만료 N시간 전에 한 번 (features/expiryReminder.js)
  expiryReminderEnabled: { type: Boolean, default: true },
  expiryReminderHours: { type: Number, default: 24 },
  // 봇은 안 쓰지만 사이트와 같은 문서라 빠지면 저장 때 날아갈 수 있다
  shopPublic: { type: Boolean, default: false },
  levelPublic: { type: Boolean, default: false }, // SYSTEM : LEVEL 공개 — false 면 봇이 XP 를 주지 않는다 (botSettings.js isLevelOpen)
  // 시즌 전환 때도 절대 떼지 않는 역할 (펭귄 등급 등) — 표기 떼기가 이 목록을 먼저 읽는다
  protectedRoleIds: { type: [String], default: [] },
  muteMode: { type: String, default: "reduce" },  // "off" | "reduce" | "block"
  muteReducePct: { type: Number, default: 90 },
  muteTarget: { type: String, default: "both" },  // "both" | "any"
  resetOnLeave: { type: Boolean, default: false },
  // 사이트 전용 — 주기별 퀘스트 무작위 노출 개수 (봇은 쓰지 않지만 스키마를 맞춰 둔다)
  questPickDaily: { type: Number, default: 0 },
  questPickWeekly: { type: Number, default: 0 },
  questPickMonthly: { type: Number, default: 0 },
  // 사이트 전용 — 주기별 퀘스트 바꾸기 무료 횟수(0 = 무료 없음) · 유료 바꾸기 값(빙옥, 0 = 유료 끔). /퀘스트 카드는 바뀐 목록을 그대로 읽는다
  questRerollDaily: { type: Number, default: 3 },
  questRerollWeekly: { type: Number, default: 3 },
  questRerollMonthly: { type: Number, default: 3 },
  questRerollPriceDaily: { type: Number, default: 1 },
  questRerollPriceWeekly: { type: Number, default: 2 },
  questRerollPriceMonthly: { type: Number, default: 3 },
  levelupChannelId: { type: String, default: "" },
  levelupMessage: { type: String, default: "🎉 {user} 님이 **Lv.{level}** 에 도달했습니다!" },
  roleGrantChannelId: { type: String, default: "" },
  roleGrantMessage: { type: String, default: "🎖 {user} 님에게 **{role}** 역할이 지급되었습니다! (Lv.{level})" },
  roleGrantEnabled: { type: Boolean, default: true },
  // 📌 자동 출석 알림 채널 — 비우면 레벨업 채널 (features/voiceXp.js announceAutoAttend). models/BotSetting.js 와 같아야 한다
  attendChannelId: { type: String, default: "" },
  // 📌 공지 채널 — 사이트 공지를 봇이 보내는 곳(features/noticeAnnounce.js). 비우면 보내지 않고 실패로 남긴다. models/BotSetting.js 와 같아야 한다
  noticeChannelId: { type: String, default: "" },
  // 📌 2026-11-15 음성 방(features/voiceRooms.js) — 켜면 만들기 채널에 들어온 사람에게 방을 만들어 준다. models/BotSetting.js 와 같아야 한다
  voiceRoomOn: { type: Boolean, default: false },
  voiceRoomHubId: { type: String, default: "" },
  voiceRoomBaseName: { type: String, default: "VOICE #{번호}" }, // 기본 이름(「🎧┆」 뒤) — {번호} 필수
  voiceRoomDefaultLimit: { type: Number, default: 0 }, // 새 채널 인원(0 = 제한 없음)
  voiceRoomBannedWords: { type: [String], default: [] }, // 이름에 들어가면 거절
  voiceRoomDeleteDelaySec: { type: Number, default: 0 }, // 빈 채널 지우기까지(0 = 바로)
  voiceRoomHubs: { type: [mongoose.Schema.Types.Mixed], default: [] }, // 만들기 채널 여러 개 [{ hubId, baseName, limit }]
  voiceRoomWordHits: { type: Number, default: 3 }, // 금칙어 이름 N번(24시간) → 자동 생성 금지(0 = 끔)
  voiceRoomWordBanDays: { type: Number, default: 1 },
  voiceRoomWarnHits: { type: Number, default: 3 }, // 경고 N회(30일) → 자동 생성 금지(사이트 제재 API 가 건다, 0 = 끔)
  voiceRoomWarnBanDays: { type: Number, default: 7 },
  // 📌 서포터즈 — 봇은 읽지 않지만 사이트와 같은 문서라 스키마를 맞춰 둔다
  //    (models/BotSetting.js 와 이름·기본값이 반드시 같아야 한다 — 빠지면 upsert 때 기본값이 사라진다)
  supporterRoleId:      { type: String, default: "" },      // 서포터즈 역할 — 관리자가 /admin/bot 역할 탭에서 지정
  supporterBaseXp:      { type: Number, default: 150000 },  // 월 기본 지급 XP (평가 입력의 기본값)
  supporterGoalChat:    { type: Number, default: 0 },       // 월 목표 채팅 횟수 (0 = 목표 없음)
  supporterGoalVoiceMin:{ type: Number, default: 0 },       // 월 목표 음성 분 (0 = 목표 없음)
  // 📌 내역 기준 시각 — 사이트 원장(/api/xp/ledger)이 이 시각 이전 움직임을 보이지 않는다. 봇은 읽지 않지만 같은 문서라 맞춰 둔다
  ledgerSince: { type: Date, default: null },
  updatedAt: { type: Date, default: Date.now },
});
export const BotSetting = mongoose.models.BotSetting || mongoose.model("BotSetting", BotSettingSchema);

// 기간제 XP 부스트 (대상 역할 비면 전체)
const XpBoostSchema = new mongoose.Schema({
  name: { type: String, default: "" },
  targetRoleId: { type: String, default: "" },
  targetRoleName: { type: String, default: "" },
  targetChannelId: { type: String, default: "" },
  targetChannelName: { type: String, default: "" },
  targetChannelType: { type: String, default: "" },
  boostXp: { type: Number, default: 0 },
  startAt: { type: Date, required: true },
  endAt: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now },
});
export const XpBoost = mongoose.models.XpBoost || mongoose.model("XpBoost", XpBoostSchema);

// XP 지급 로그 (100일 TTL — 월간 랭킹 집계에도 사용)
//    📌 2026-10-04 "보관 기간을 시즌 길이(약 92일)보다 길게, 예를 들어 100일로" — 60일 → 100일. 패스 진행도 · 내역이 시즌 전체로 잡히게.
//       이미 있는 TTL 인덱스는 스키마만 바꿔서는 안 바뀐다(옵션이 다른 같은 인덱스) — scripts/rules-review-botstate-xplog-ttl.mjs 로 collMod. models/XpLog.js 와 같은 값
const XpLogSchema = new mongoose.Schema({
  userId: { type: String, index: true },
  displayName: { type: String, default: "" },
  amount: { type: Number, default: 0 },
  reason: { type: String, default: "" },   // "chat" | "voice" | "attend" | "effect"(아이템 효과 따로 지급) | "effect-levelup"
  channelId: { type: String, default: "" },
  channelName: { type: String, default: "" },
  // 📌 채널의 카테고리(스레드는 부모 채널의 카테고리) — 퀘스트 채널 조건이 카테고리로도 맞추게(2026-10-03, xp.js). models/XpLog.js 와 같은 칸
  pc: { type: String, default: "" },
  // 📌 스레드에서 받은 채팅이면 그 부모 채널(아니면 칸 없음) — 퀘스트 채널 조건 · 채널 수가 부모로 센다. models/XpLog.js 와 같은 칸
  pt: { type: String },
  // 📌 시즌 패스 가속(아이템 효과 passBoost) — 이 지급과 함께 passBaseXp 를 낮춘 폭(진행도에만 더해진 XP). 없으면 0.
  //    시즌 기준선을 로그로 되짚을 때(seasonStartBaseXp) amount 와 함께 빼야 가속분이 사라지지 않는다
  passBoost: { type: Number, default: 0 },
  // 📌 가속으로 더 받은 패스 경험치(시즌 3 부터 — passXp.js) — 음성 · 출석 줄에만. 시즌 출발점을 되짚을 때 다시 더한다. models/XpLog.js 와 같은 칸
  passXp: { type: Number },
  // 📌 핫타임으로 더 받은 몫(+ 그 몫의 패스 가속) — 채팅 · 음성 줄에만, 핫타임 밖 · 예전 줄은 칸 없음(xp.js grantXp meta.hot).
  //    2026-10-19 운영자 "핫타임 수치는 이벤트 패스 진행도에 포함 안 되게" — 사이트 lib/eventPass.js 가 amount + passBoost 에서 뺀다. models/XpLog.js 와 같은 칸
  hot: { type: Number },
  // 📌 음성 지급 줄에만 — 그 주기의 음성 상황(features/voiceXp.js voiceCtx). 다른 줄 · 예전 줄에는 없다. models/XpLog.js 와 같은 칸
  //    n: 그 채널의 봇 아닌 사람 수(본인 포함) · mute: 마이크 꺼짐(본인 · 서버) · deaf: 헤드셋 꺼짐(본인 · 서버)
  //    live: 화면 공유 · 캠 · idle: 마지막 활동(features/activity.js) 뒤 지난 분 — 재시작 뒤 아직 활동 기록이 없어 모르면 칸 없음(관리 › 이상 활동 "모름")
  ctx: {
    n: Number,
    mute: Boolean,
    deaf: Boolean,
    live: Boolean,
    idle: Number,
  },
  // 📌 음성 지급 줄에만 — 그 주기(초). 관리 › 이상 활동이 로그마다 이 값으로 간격 · 시간을 센다(lib/adminActivity.js). models/XpLog.js 와 같은 칸
  sec: { type: Number },
  createdAt: { type: Date, default: Date.now, index: { expires: 60 * 60 * 24 * 100 } },
});
export const XpLog = mongoose.models.XpLog || mongoose.model("XpLog", XpLogSchema);

// ARCTIC 구매 — 역할 상품은 봇이 pending 건을 보고 자동 지급
const PurchaseSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  userName: { type: String, default: "" },
  itemId: { type: String, required: true },
  itemRef: { type: String, default: "" }, // 아이템 등록(사이트 models/Item) id 스냅샷 — 봇은 아이템 효과 보유 판정(itemEffects.js)에 읽기만 한다
  passCell: { type: String, default: "" }, // 시즌 패스 보상 칸 이름 — 퀘스트가 칸 수로 센다(models/Purchase.js 와 같은 칸)
  itemName: { type: String, default: "" },
  itemType: { type: String, default: "role" },
  roleId: { type: String, default: "" },
  price: { type: Number, default: 0 },
  payMethod: { type: String, default: "xp" },
  paidXp: { type: Number, default: 0 },
  paidPoint: { type: Number, default: 0 },
  billed: { type: Boolean, default: false }, // 지갑에서 실제로 빠졌는지 (models/Purchase.js 와 같은 뜻)
  // 기간제 역할 — days가 0이면 영구. 지나면 이 봇이 회수하고 status를 expired로 바꾼다
  //    📌 역할이 있는 새 구매는 역할을 준 시각 + 기간으로 지급 때 다시 적는다(features/grantQueue.js grantedEnd — 2026-10-04 #127)
  days: { type: Number, default: 0 },
  expiresAt: { type: Date, default: null, index: true },
  revokedAt: { type: Date, default: null },
  // 📌 만료 임박 DM 을 보낸 시각 — 조건부로 세워 한 번만 보낸다. 연장은 새 구매 문서라 연장분은 자기 값으로 따로 알린다
  reminderSentAt: { type: Date, default: null },
  // 📌 연장 구매 — 이어 붙인 원래 구매 _id("" 이면 새 구매) · 연장분이 시작되는 시각(표시용) (models/Purchase.js 와 같아야 한다)
  renewOf: { type: String, default: "" },
  startsAt: { type: Date, default: null },
  // 📌 소모형 아이템(연속 출석 보호막 · 1회 소모권)을 쓴 시각 — 세워지면 보유에서 빠진다(itemEffects.js · 사이트 lib/ownedItems.js).
  //    itemEffects.js consumeOne(attend.js 보호막) · 사이트 관리자 1개 사용이 consumedAt 이 비어 있을 때만 세운다(조건부 — 두 번 쓰지 않게).
  //    consumedBy: 누가 썼는지("bot:<효과 키>" · "admin:<이름>"). models/Purchase.js 와 같아야 한다
  consumedAt: { type: Date, default: null },
  consumedBy: { type: String, default: "" },
  // 📌 주문 묶음 — 한 결제(장바구니 · 수동 지급 한 사람분)의 건들이 같은 값. 1개 단위 상품은 1개가 한 건이라
  //    지급 큐(features/grantQueue.js)가 이 값 + 상품으로 한 번에 완료하고 DM 을 한 통만 보낸다. "" 이면 옛 건. models/Purchase.js 와 같아야 한다
  orderId: { type: String, default: "" },
  // 세트 상품(사이트 lib/bundle.js) 구성 건 — 세트 이름 스냅샷 · 첫 건 표시. 봇은 지급 · 환불 묶음(grantQueue)에 읽기만 한다
  bundleName: { type: String, default: "" },
  bundleHead: { type: Boolean, default: false },
  // 📌 주문 쿠폰 — 장바구니 결제에 쓴 쿠폰 id(건마다 같은 값, "" 이면 안 씀 · 옛 주문) · 주문 전체를 취소 · 환불해 그 쿠폰을 돌려준 시각(한 번만).
  //    사이트가 쓴다(app/api/shop/checkout · lib/orderRefund). 봇은 읽지 않지만 스키마에 없으면 같은 모델로 저장할 때 버려지므로 models/Purchase.js 와 맞춰 둔다
  couponId: { type: String, default: "" },
  couponBackAt: { type: Date, default: null },
  // 📌 사이트 보유 — 소유는 그대로 두고 디스코드 역할 표기만 뗀 상태.
  //    시즌이 바뀌면 디스코드가 역할로 지저분해지므로 표기를 사이트로 옮긴다.
  //    만료(expired)와는 다르다 — 물건은 계속 갖고 있고 인벤토리에도 그대로 뜬다.
  siteOnly: { type: Boolean, default: false },
  siteOnlyAt: { type: Date, default: null },
  // 봇이 디스코드 역할을 실제로 뗐는지 (사이트가 표시를 바꾼 시점과 다를 수 있다)
  roleDetached: { type: Boolean, default: false },
  status: { type: String, default: "pending", index: true },
  contact: { type: String, default: "" },
  adminNote: { type: String, default: "" },
  error: { type: String, default: "" },
  // 📌 운영진 지급 DM 알림 — 사이트 models/Purchase.js 와 같은 칸(features/grantDm.js)
  grantDm: { type: Boolean, default: false },
  grantDmAt: { type: Date, default: null },
  grantDmError: { type: String, default: "" },
  grantDmTitle: { type: String, default: null },
  grantDmBody: { type: String, default: null },
  // 📌 2026-12-25 선물 연출 표시 — 사이트 LEVEL 이 쓴다(models/Purchase.js 와 같아야 한다)
  gift: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
  processedAt: { type: Date },
});
export const Purchase = mongoose.models.Purchase || mongoose.model("Purchase", PurchaseSchema);

// XP 지급 대기열 — 코드·초대 보상 등이 쌓이면 봇이 자동 지급
const PayoutSchema = new mongoose.Schema({
  userName: { type: String, required: true },
  userId: { type: String, default: "" },
  amount: { type: Number, required: true },
  reason: { type: String, default: "" },
  source: { type: String, default: "etc" },   // referral | code | manual | shop | etc
  status: { type: String, default: "pending" }, // pending | processing(봇이 선점해 지급 중) | paid | failed
  // "xp" | "point" — 빙옥(point) 건은 사이트가 즉시 반영하고 paid 로 남기므로 봇은 집지 않는다 (models/Payout.js 와 동일)
  currency: { type: String, default: "xp" },
  // 📌 "reset" = 초기화 기록 — paid 로만 남고 봇 대기열은 집지 않는다(status paid). 관리자 초기화(사이트 app/api/xp/grant, source "manual" · 금액 −XP)와
  //    퇴장 초기화(봇 features/leaveReset.js, source "etc" · 금액 0 · by "bot")가 남긴다 — 이번 달 랭킹이 그 시각까지를 0 으로 친다.
  //    by: 처리한 관리자 이름(감사용, 퇴장 초기화는 "bot"). models/Payout.js 와 맞춰 둔다
  kind: { type: String, default: "" },
  by: { type: String, default: "" },
  // 📌 시즌 패스 가속(아이템 효과 passBoost) — 이 지급과 함께 passBaseXp 를 낮춘 폭(진행도에만 더해진 XP). 없으면 0.
  //    지급 대기열의 퀘스트 보상(source "quest")만 붙는다(features/grantQueue.js — 2026-10-04, 운영진 지급은 빼고). XpLog.passBoost 와 같은 뜻.
  //    시즌 기준선을 로그로 되짚을 때(views/pass.js · 사이트 lib/season.js seasonStartBaseXp) amount 와 함께 더해야 가속분이 사라지지 않는다. models/Payout.js 와 같은 칸
  passBoost: { type: Number, default: 0 },
  error: { type: String, default: "" },
  // 📌 2026-11-15 관리 지급 칸 「받은 사람에게 DM」(XP · 빙옥) — features/payoutDm.js 가 paid 가 된 뒤 한 통. models/Payout.js 와 같아야 한다
  grantDm: { type: Boolean, default: false },
  grantDmAt: { type: Date, default: null },
  grantDmError: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
  paidAt: { type: Date },
});
export const Payout =mongoose.models.Payout || mongoose.model("Payout", PayoutSchema);

// 📌 2026-12-23 관리 › 지급 「받은 사람에게 DM」 — 쿠폰 지갑(사이트 models/UserCoupon.js) · 이벤트 코인 내역(models/EventCoinLog.js)에서 DM 에 쓰는 칸만.
//    봇은 grantDm 을 켠 줄을 집어 보내고 grantDmAt · grantDmError 만 적는다(features/giftDm.js). 인덱스는 사이트 모델이 만든다
const giftDmFields = {
  userId: { type: String },
  userName: { type: String },
  grantDm: { type: Boolean },
  grantDmAt: { type: Date },
  grantDmError: { type: String },
  grantDmWhat: { type: String },
  grantDmUnit: { type: String },
};
export const UserCoupon = mongoose.models.UserCoupon || mongoose.model("UserCoupon", new mongoose.Schema({ ...giftDmFields, reason: { type: String }, issuedAt: { type: Date } }, { autoIndex: false, autoCreate: false }));
export const EventCoinLog = mongoose.models.EventCoinLog || mongoose.model("EventCoinLog", new mongoose.Schema({ ...giftDmFields, label: { type: String }, at: { type: Date } }, { versionKey: false, autoIndex: false, autoCreate: false }));

// 코드 사용 시 지급할 역할 — 봇이 처리 (코드 자체는 사이트에서 검증)
const CodeGrantSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  userName: { type: String, default: "" },
  roleId: { type: String, default: "" },
  code: { type: String, default: "" },
  status: { type: String, default: "pending", index: true },
  error: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
  processedAt: { type: Date },
});
export const CodeGrant = mongoose.models.CodeGrant || mongoose.model("CodeGrant", CodeGrantSchema);

// 📌 XP·빙옥 입출금 원장(보충분) — XpLog·Payout·Purchase 에 남지 않는 움직임만 (연속 출석 보너스 등).
//    기록은 wallet.js 의 logWallet 으로만. 사이트 models/WalletLog.js 와 같아야 한다
const WalletLogSchema = new mongoose.Schema({
  userId: { type: String, required: true },   // (userId, createdAt) 인덱스의 앞머리로 조회된다
  currency: { type: String, default: "xp" },   // "xp" | "point"(빙옥)
  amount: { type: Number, default: 0 },        // + 들어옴 / - 나감
  // enhance | pass-unlock | pass-point | tier-point | attend-point | streak | quest-point | quest-reroll | admin | etc
  kind: { type: String, default: "etc" },
  label: { type: String, default: "" },
  refId: { type: String, default: "" },
  meta: { type: mongoose.Schema.Types.Mixed },
  createdAt: { type: Date, default: Date.now, index: true },
});
WalletLogSchema.index({ userId: 1, createdAt: -1 });
export const WalletLog = mongoose.models.WalletLog || mongoose.model("WalletLog", WalletLogSchema);

// 📌 새 멤버 첫 답장 기록 — 아이템 효과 welcomeReply 를 새 멤버(newcomerId)당 답장한 사람(userId)별로 한 번만 주려고 남긴다.
//    unique(newcomerId, userId) 가 잠금이다 — 먼저 넣은 쪽만 지급(features/chatXp.js). 사이트 models/WelcomeReply.js 와 같아야 한다
const WelcomeReplySchema = new mongoose.Schema({
  newcomerId: { type: String, required: true },
  userId: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});
WelcomeReplySchema.index({ newcomerId: 1, userId: 1 }, { unique: true });
export const WelcomeReply = mongoose.models.WelcomeReply || mongoose.model("WelcomeReply", WelcomeReplySchema);

// 📌 활동 횟수 묶음 — features/activityStats.js 가 20초마다 $inc 로 쓴다. 사이트 models/ActivityStat.js 는 읽기만(퀘스트 진행도, lib/questKinds.js).
//    한 줄 = (유저 u · KST 날짜 d · KST 시 h · 종류 k · 채널 ch) 의 횟수 n. pc = 카테고리. exp 가 지나면 지운다(70일).
//    ⚠️ 인덱스는 봇 쪽에서만 만든다(사이트 모델은 autoIndex 꺼짐)
const ActivityStatSchema = new mongoose.Schema(
  {
    u: { type: String, required: true },
    d: { type: String, required: true },
    h: { type: Number, default: 0 },
    k: { type: String, required: true },
    ch: { type: String, default: "" },
    pc: { type: String, default: "" },
    n: { type: Number, default: 0 },
    exp: { type: Date },
  },
  { versionKey: false }
);
ActivityStatSchema.index({ u: 1, d: 1, h: 1, k: 1, ch: 1 }, { unique: true });
ActivityStatSchema.index({ exp: 1 }, { expireAfterSeconds: 0 });
export const ActivityStat = mongoose.models.ActivityStat || mongoose.model("ActivityStat", ActivityStatSchema);

// 📌 유저별 · 주기별 노출 퀘스트(그 주기에 처음 연 순간 뽑아 고정) — 사이트 models/QuestPick.js 와 같은 칸 · 같은 인덱스.
//    /퀘스트(views/quests.js → questKinds.js computeQuestState)도 처음 열면 $setOnInsert 로 넣는다
const QuestPickSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    u: { type: String, required: true },
    per: { type: String, required: true },
    ids: { type: [String], default: [] },
    // 바꾸기(리롤 — 사이트에서만 한다): rr = 이 주기에 바꾼 횟수 · out = 바꿔 버린 퀘스트 id
    rr: { type: Number, default: 0 },
    out: { type: [String], default: [] },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);
QuestPickSchema.index({ key: 1 }, { unique: true });
QuestPickSchema.index({ u: 1, per: 1, createdAt: -1 });
QuestPickSchema.index({ createdAt: 1 }, { expireAfterSeconds: 120 * 24 * 60 * 60 });
export const QuestPick = mongoose.models.QuestPick || mongoose.model("QuestPick", QuestPickSchema);

// 📌 봇 생존 신호 (단일 문서 key:"main") — 관리자 대시보드가 lastSeen 으로 켜짐/꺼짐을 본다. 사이트 models/BotStatus.js 와 같아야 한다
const BotStatusSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: "main" },
  lastSeen: { type: Date, default: null },
  startedAt: { type: Date, default: null },
  version: { type: String, default: "" },
  lastError: { type: String, default: "" },
  lastErrorAt: { type: Date, default: null },
  can: { type: [String], default: [] }, // 이 봇이 할 줄 아는 일 — 사이트가 옛 봇에 맡기지 않게("notice": 단체 알림)
});
export const BotStatus = mongoose.models.BotStatus || mongoose.model("BotStatus", BotStatusSchema);

// 📌 시즌 결산 — 시즌당 한 문서(season unique)라 두 번 결산되지 않는다. 사이트 models/SeasonResult.js 와 같아야 한다
const SeasonTopSchema = new mongoose.Schema({
  rank: { type: Number, default: 0 },
  userId: { type: String, default: "" },
  name: { type: String, default: "" },
  xp: { type: Number, default: 0 },
  level: { type: Number, default: 0 },
}, { _id: false });
const SeasonResultSchema = new mongoose.Schema({
  season: { type: Number, required: true, unique: true },
  name: { type: String, default: "" },
  start: { type: String, default: "" }, // "YYYY-MM-DD" (KST)
  end: { type: String, default: "" },
  settledAt: { type: Date, default: Date.now },
  top: { type: [SeasonTopSchema], default: [] },
  rankerRoleId: { type: String, default: "" },
  roleGrantRequested: { type: Boolean, default: false },
  roleGrantedAt: { type: Date, default: null },
  announcedAt: { type: Date, default: null },
  framesAt: { type: Date, default: null }, // 시즌 티어 테두리를 적은 시각 (models/SeasonResult.js 와 같은 칸)
  frameCount: { type: Number, default: 0 }, // 받은 사람 수(아이언 제외)
  resetAt: { type: Date, default: null }, // 시즌 XP 초기화를 마친 시각 · 지운 사람 수 (models/SeasonResult.js 와 같은 칸)
  resetCount: { type: Number, default: 0 },
  error: { type: String, default: "" },
});
export const SeasonResult = mongoose.models.SeasonResult || mongoose.model("SeasonResult", SeasonResultSchema);

/* ── 대회 룸 (사이트와 공유) ──────────────────
   ⚠️ 컬렉션 이름은 사이트의 models/Scrim.js 와 반드시 같아야 한다.
   봇은 캘린더를 읽어 미제출자를 찾고, 쌓인 DM 대기열을 보낸다.
   스키마는 필요한 필드만 느슨하게 잡는다 (strict:false) — 사이트가 필드를 늘려도 안 깨지게. */
const loose = { strict: false, versionKey: false };

export const ScrimSeason = mongoose.models.ScrimSeason || mongoose.model("ScrimSeason", new mongoose.Schema({
  // 봇은 시즌 문구를 직접 읽지 않는다 — 보낼 문구는 사이트가 ScrimNudge 에 굳혀서 넣는다
  title: String, startAt: Date, days: Number, dueAt: Date, active: Boolean,
}, loose));

export const ScrimTeam = mongoose.models.ScrimTeam || mongoose.model("ScrimTeam", new mongoose.Schema({
  seasonId: { type: String, index: true },
  name: String,
  members: [{ discordId: String, name: String, pos: String, leader: Boolean }],
}, loose));

export const ScrimAvailability = mongoose.models.ScrimAvailability || mongoose.model("ScrimAvailability", new mongoose.Schema({
  seasonId: { type: String, index: true }, teamId: String, userId: String, slots: [String],
}, loose));

export const ScrimNudge = mongoose.models.ScrimNudge || mongoose.model("ScrimNudge", new mongoose.Schema({
  seasonId: { type: String, index: true },
  teamId: String, teamName: String,
  userId: { type: String, index: true }, userName: String,
  kind: String, type: String, title: String, message: String, footer: String, cta: String, url: String, dueAt: Date,
  fixtureId: String, oppName: String, matchKind: String, at: Date,
  sendAt: Date,
  status: { type: String, index: true }, error: String, byName: String,
  createdAt: { type: Date, default: Date.now, index: true },
  sentAt: Date,
}, loose));

// 📌 예약 변경 — 정한 시각이 되면 봇이 설정 · 아이템 값을 바꾼다(features/scheduledChanges.js). 한 건 = 한 문서에 $set 하나
//    target "setting" → BotSetting(key main), "item" → Item(_id = itemId). 적용하면 appliedAt 을 찍어 다시 하지 않는다
export const ScheduledChange = mongoose.models.ScheduledChange || mongoose.model("ScheduledChange", new mongoose.Schema({
  at: { type: Date, index: true },
  target: String, // "setting" | "item"
  itemId: String,
  set: mongoose.Schema.Types.Mixed,
  label: String,
  appliedAt: { type: Date, default: null, index: true },
  before: mongoose.Schema.Types.Mixed, // 바꾸기 직전 값(되돌릴 때 쓰려고)
  error: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
}, loose));

// 📌 디스코드 공지 대기열 — 사이트 공지 글 하나에 한 문서(features/noticeAnnounce.js). 사이트가 넣고 봇이 보낸다.
//    models/NoticeAnnounce.js 와 이름 · 모양 · 기본값이 같아야 한다
const NoticeAnnounceSchema = new mongoose.Schema({
  postId: { type: String, required: true, unique: true },
  on: { type: Boolean, default: true },
  vars: { type: mongoose.Schema.Types.Mixed, default: {} },      // { title, summary, url, tag, banner, author }
  template: { type: mongoose.Schema.Types.Mixed, default: null }, // 글마다 고친 디자인 — null 이면 봇 메시지 › 공지(noticePost)
  mention: { type: String, default: "none" },                    // none | everyone | here
  button: {
    on: { type: Boolean, default: true },
    label: { type: String, default: "" },                        // 비우면 "사이트에서 보기"
  },
  sendAt: { type: Date, default: Date.now, index: true },        // 예약 글은 공개 시각
  action: { type: String, default: "send" },                     // send | edit | delete
  status: { type: String, default: "pending", index: true },     // pending → sending → sent | failed · off · expired
  channelId: { type: String, default: "" },
  messageId: { type: String, default: "" },
  error: { type: String, default: "" },
  claimedAt: { type: Date, default: null },
  resync: { type: String, default: "" },                         // sending 중에 사이트가 다시 저장 · 삭제함 — edit | delete
  tries: { type: Number, default: 0 },                           // 지우기를 다시 한 횟수
  sentAt: { type: Date, default: null },
  doneAt: { type: Date, default: null },
  updatedAt: { type: Date, default: Date.now },
  updatedBy: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
});
export const NoticeAnnounce = mongoose.models.NoticeAnnounce || mongoose.model("NoticeAnnounce", NoticeAnnounceSchema);

// 📌 잠수 채널 이동 기록 — 봇이 옮길 때마다 한 줄(features/afkCheck.js). 사이트 관리 › 제재 · 잠수 기록이 읽는다. models/AfkLog.js 와 같은 칸 · 같은 보관(1년)
const AfkLogSchema = new mongoose.Schema({
  userId: { type: String, index: true },
  displayName: { type: String, default: "" },
  channelId: { type: String, default: "" },   // 옮기기 전 음성 채널
  channelName: { type: String, default: "" },
  sanctioned: { type: Boolean, default: false }, // 그때 제재 중이었나(음성 XP 정지 · XP 획득 중단 기록)
  waitMin: { type: Number, default: 0 },          // 이번에 확인 메시지가 오기까지 혼자 있던 시간 기준(분)
  moves: { type: Number, default: 0 },            // 옮긴 뒤 누적 횟수
  sanctionMoves: { type: Number, default: 0 },    // 옮긴 뒤 제재 중 누적 횟수
  nextWaitMin: { type: Number, default: 0 },      // 다음 첫 확인까지(분) — 제재 중이면 줄어든 값, 아니면 일반 값
  createdAt: { type: Date, default: Date.now, index: { expires: 60 * 60 * 24 * 365 } },
});
export const AfkLog = mongoose.models.AfkLog || mongoose.model("AfkLog", AfkLogSchema);

// 📌 방구석 심야 괴담회(2026-10-23) — 스테이지 채널 상영 회차마다 머문 시간을 재고, 완청(회차 시간의 ratio 이상)이면 「할로윈 추첨권」을 준다(features/goedamWatch.js).
//    약속 문서 .claude/mockups/goedam/SPEC.md 의 칸 그대로 — 사이트 models/Goedam.js · models/GoedamWatch.js 와 이름 · 칸 · 기본값이 같아야 한다(같은 모델 이름 · 기본 컬렉션)
//    ⚠️ 두 모델 다 autoCreate · autoIndex 를 끈다 — 설정은 사이트가 처음 저장할 때 만들고, GoedamWatch 는 첫 쓰기 직전에 createIndexes() 를 한 번(features/goedamWatch.js ensureWatchIndexes)
//    설정 문서 하나(key "goedam-2026") — 봇은 읽기만 한다(늘 .lean() + features/goedamWatch.js normalizeGoedam). 절대 저장하지 말 것
const GoedamScreeningSchema = new mongoose.Schema({
  sid: { type: String, default: "" },        // 회차의 안정 식별자("s1" …) — GoedamWatch.sid · 추첨권 orderId 가 담는다(지우고 다시 쓰지 않는다)
  title: { type: String, default: "" },
  startsAt: { type: Date, default: null },
  endsAt: { type: Date, default: null },
  tickets: { type: Number, default: 1 },     // 완청 1회에 주는 추첨권 장 수(1~10)
  ratio: { type: Number, default: 0.8 },     // 완청 기준 — 회차 시간 중 머문 시간 비율(0.1~1)
}, { _id: false });
const GoedamPrizeSchema = new mongoose.Schema({
  pid: { type: String, default: "" },
  name: { type: String, default: "" },
  kind: { type: String, default: "none", enum: ["xp", "point", "item", "role", "code", "none"] },
  amount: { type: Number, default: 0 },      // xp · point
  itemId: { type: String, default: "" },
  itemName: { type: String, default: "" },
  count: { type: Number, default: 1 },       // item 개수(1~99) — 사이트 models/Goedam.js 와 같은 칸(봇은 상품을 쓰지 않는다)
  roleId: { type: String, default: "" },
  roleName: { type: String, default: "" },
  qty: { type: Number, default: null },      // null = 무제한(code 는 코드 수가 곧 수량)
  weight: { type: Number, default: 1 },      // 비중(1~1000000)
  rarity: { type: String, default: "" },     // rarity.js 키(표시용)
}, { _id: false });
// 📌 2026-10-24 운영자 "디코 일정 시간한 것도 지급할 거고 상점에도 판매할 거라서 회차라는 개념이 좀 애매한데" — 받는 길이 상영 · 음성 · 상점 셋이 됐다.
//    음성 활동 = 하루(KST 자정 기준) 음성 minutes 분을 채우면 추첨권 tickets 장(하루 한 번 — features/goedamWatch.js 5분 주기). 기본 꺼짐(관리자가 채널을 정한 뒤 켠다).
//    사이트 models/Goedam.js voice 와 같은 칸 · 같은 기본값, 범위는 lib/goedamRules.js ↔ features/goedamWatch.js normalizeGoedam 이 같게 자른다(분 10~1440 · 장 수 1~10)
//    📌 채널 조건은 아직 없다(음성 XP 기록 전부) — 추후 셀 채널을 정하면 여기 channels(채널 · 카테고리 id 목록)를 더한다
const GoedamVoiceSchema = new mongoose.Schema({
  enabled: { type: Boolean, default: false },
  minutes: { type: Number, default: 60 },    // 하루 음성 기준(분, 10~1440)
  tickets: { type: Number, default: 1 },     // 채운 날 주는 추첨권 장 수(1~10)
  startsAt: { type: Date, default: () => new Date("2026-10-30T00:00:00+09:00") }, // 기간 [시작, 끝) — 이 안의 음성만 센다
  endsAt: { type: Date, default: () => new Date("2026-11-06T00:00:00+09:00") },
}, { _id: false });
const GoedamSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  enabled: { type: Boolean, default: false },          // 켜기 전엔 운영진 미리보기만 — 봇은 켜져 있을 때만 기록 · 지급
  title: { type: String, default: "방구석 심야 괴담회" },
  channelId: { type: String, default: "" },            // 스테이지 채널 ID — "" 이면 기록하지 않는다
  ticketItemId: { type: String, default: "" },         // 「할로윈 추첨권」 아이템(Item) id — "" 이면 지급을 미룬다
  ticketItemName: { type: String, default: "" },       // 표시 스냅샷 — 추첨권 Purchase.itemName
  drawOpensAt: { type: Date, default: () => new Date("2026-10-26T00:00:00+09:00") },
  drawClosesAt: { type: Date, default: () => new Date("2026-11-06T00:00:00+09:00") }, // 끝은 들어가지 않는다
  screenings: { type: [GoedamScreeningSchema], default: [] },
  prizes: { type: [GoedamPrizeSchema], default: [] },
  voice: { type: GoedamVoiceSchema, default: () => ({}) }, // 음성 활동 지급(위 GoedamVoiceSchema)
  nextSid: { type: Number, default: 1 },
  nextPid: { type: Number, default: 1 },
  updatedAt: { type: Date, default: Date.now },
}, { autoCreate: false, autoIndex: false });
export const Goedam = mongoose.models.Goedam || mongoose.model("Goedam", GoedamSchema);

// 📌 괴담회 회차별 머문 시간 — 한 줄 = (이벤트 키 · 회차 sid · 유저). 봇이 20초마다 seconds 를 $inc(upsert)하고,
//    회차가 끝나면 완청인 줄의 grantedAt 을 { grantedAt: null } 조건부로 세운 뒤 추첨권을 넣는다(features/goedamWatch.js).
//    📌 2026-10-24 음성 활동 줄도 같은 모델 — sid "voice:<YYYY-MM-DD>"(KST 날짜), seconds = 그날 음성 초 합(기준을 넘은 사람만 줄이 생긴다 · $max 로 갱신)
//    사이트 관리 화면은 명단을 읽고, 손 지급(POST /api/admin/goedam/grant)은 manual 을 세운다. unique(eventKey, sid, userId)
const GoedamWatchSchema = new mongoose.Schema({
  eventKey: { type: String, required: true },
  sid: { type: String, required: true },
  userId: { type: String, required: true },
  userName: { type: String, default: "" },   // 디스코드 username(Purchase.userName 과 같은 값)
  seconds: { type: Number, default: 0 },     // 회차 창 [startsAt, endsAt] 안에서 머문 초 합
  grantedAt: { type: Date, default: null },  // 추첨권을 준 시각 — null 이면 아직
  granted: { type: Number, default: 0 },     // 준 장 수
  manual: { type: Boolean, default: false }, // 관리자 손 지급
  updatedAt: { type: Date, default: Date.now },
}, { versionKey: false, autoCreate: false, autoIndex: false });
GoedamWatchSchema.index({ eventKey: 1, sid: 1, userId: 1 }, { unique: true });
export const GoedamWatch = mongoose.models.GoedamWatch || mongoose.model("GoedamWatch", GoedamWatchSchema);

// 📌 괴담회 추첨 기록 — 사이트 models/GoedamDraw.js 와 같은 모델 이름 · 컬렉션(goedamdraws). 쓰기는 사이트가 하고 봇은 문화상품권 안내 DM 표시만 한다
//    (2026-10-28 운영자 "문화상품권 뽑은 인원들에게 안내사항 갠디 · 추후 뽑는 인원들도" — features/goedamWatch.js noticeGifts).
//    noticeAt — 안내 DM 을 보낸(보내려 한) 시각 · null 이면 아직. noticeError — 못 보낸 까닭("no-member" · "dm" · "off"). 사이트 모델에도 같은 칸
//    ⚠️ autoCreate · autoIndex 를 끈다(컬렉션 · 인덱스는 사이트 몫)
const GoedamDrawSchema = new mongoose.Schema({
  eventKey: { type: String, required: true },
  userId: { type: String, required: true },
  userName: { type: String, default: "" },
  pid: { type: String, default: "" },
  prizeName: { type: String, default: "" },
  kind: { type: String, default: "none" },
  granted: { type: Boolean, default: false },
  noticeAt: { type: Date, default: null },
  noticeError: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
}, { versionKey: false, autoCreate: false, autoIndex: false, strict: false });
export const GoedamDraw = mongoose.models.GoedamDraw || mongoose.model("GoedamDraw", GoedamDrawSchema);

// 📌 게임 그룹 지원 — 사이트 models/GoedamGroup.js · GoedamGiftCode.js 와 같은 모델 이름 · 컬렉션(goedamgroups · goedamgiftcodes). 쓰기는 사이트가 하고
//    봇은 승인 DM 표시만 한다(2026-10-30 운영자 "그룹 문상 주는 것도 봇 메시지 · 승인도 가" — features/goedamWatch.js noticeGroups).
//    GoedamGiftCode 한 줄 = 번호 한 장(승인된 그룹이면 멤버마다 한 장). noticeAt — 승인 DM 을 보낸(보내려 한) 시각 · null 이면 아직. noticeError — 못 보낸 까닭("no-member" · "dm")
//    ⚠️ autoCreate · autoIndex 를 끈다(컬렉션 · 인덱스는 사이트 몫). 봇은 번호(code)를 읽지 않는다
const GoedamGroupSchema = new mongoose.Schema({
  name: { type: String, default: "" },
  status: { type: String, default: "open" },
}, { versionKey: false, autoCreate: false, autoIndex: false, strict: false });
export const GoedamGroup = mongoose.models.GoedamGroup || mongoose.model("GoedamGroup", GoedamGroupSchema);
const GoedamGiftCodeSchema = new mongoose.Schema({
  groupId: { type: String, default: null },
  userId: { type: String, default: null },
  assignedAt: { type: Date, default: null },
  noticeAt: { type: Date, default: null },
  noticeError: { type: String, default: "" },
}, { versionKey: false, autoCreate: false, autoIndex: false, strict: false });
export const GoedamGiftCode = mongoose.models.GoedamGiftCode || mongoose.model("GoedamGiftCode", GoedamGiftCodeSchema);

// 📌 사이트 알림함 — 사이트 models/Notification.js 와 같은 모델 이름 · 컬렉션(notifications). 봇은 DM 을 보낼 때마다 한 줄 넣는다(inbox.js — 2026-10-31
//    운영자 "알림함 개선 · 디스코드 봇 메시지랑 연계"). 봇 줄은 source "bot" · expireAt 90일 뒤 — 아래 TTL 인덱스가 지운다.
//    ⚠️ 컬렉션은 사이트 몫(autoCreate 끔). 인덱스는 TTL 하나만 봇이 만든다 — 테스트 사이트가 같은 DB 를 읽어 사이트 모델엔 두지 않았다.
//       운영팀 알림(사이트 발송)은 expireAt 이 없어 지워지지 않는다
const NotificationSchema = new mongoose.Schema({
  recipientName: { type: String, default: "" },
  recipientId: { type: String, default: "" },
  type: { type: String, default: "안내" },
  title: { type: String, default: "" },
  content: { type: String, default: "" },
  summary: { type: String, default: "" },
  source: { type: String, default: "bot" },
  kind: { type: String, default: "" },
  link: { label: { type: String }, url: { type: String } },
  detail: [{ _id: false, name: String, value: String }],
  read: { type: Boolean, default: false },
  dmSent: { type: Boolean, default: false },
  dmSkip: { type: Boolean },
  sentBy: { type: String, default: "" },
  sendId: { type: String }, // 단체 발송(DmBlast _id) — features/dmBlast.js
  hiddenAt: { type: Date, default: null },
  expireAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
}, { versionKey: false, autoCreate: false });
NotificationSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
export const Notification = mongoose.models.Notification || mongoose.model("Notification", NotificationSchema);

// 📌 단체 발송(관리 › 알림 발송) — 사이트 models/DmBlast.js 와 같은 칸 · 같은 컬렉션(dmblasts). 봇은 features/dmBlast.js 가 한 통씩 보낸다.
//    DmBlastSend — 보낸 한 줄(blastId + userId 유니크 — 겹친 봇 · 재시작에도 한 사람 한 통). 인덱스는 봇이 첫 보내기 전에 만든다(ensureBlastIndexes)
//    ⚠️ autoCreate · autoIndex 를 끈다(문서는 관리자가 보내기를 누를 때만 생긴다)
const DmBlastSchema = new mongoose.Schema({
  key: { type: String, default: "" },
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
}, { versionKey: false, autoCreate: false, autoIndex: false });
export const DmBlast = mongoose.models.DmBlast || mongoose.model("DmBlast", DmBlastSchema);
const DmBlastSendSchema = new mongoose.Schema({
  blastId: { type: String, required: true },
  userId: { type: String, required: true },
  ok: { type: Boolean, default: false },
  error: { type: String, default: "" },
  at: { type: Date, default: Date.now },
}, { versionKey: false, autoCreate: false, autoIndex: false });
DmBlastSendSchema.index({ blastId: 1, userId: 1 }, { unique: true });
export const DmBlastSend = mongoose.models.DmBlastSend || mongoose.model("DmBlastSend", DmBlastSendSchema);

// 📌 최초 부스팅 보상 — 한 사람 한 줄(userId 유니크 · 2026-10-25, features/boosterBonus.js). 퇴장 초기화(leaveReset.js)가 지우지 않는다 — 다시 들어와 부스트해도 한 번뿐
//    status: "granted"(보상 줌) · "baseline"(기능이 켜지기 전부터 부스팅 중이던 사람 — 안 줌) · "start"(userId "#start" 한 줄 — 기능이 처음 켜진 시각 at)
//    ⚠️ autoCreate · autoIndex 를 끈다(사이트 · 테스트 사이트가 같은 DB) — 첫 쓰기 직전에 createIndexes() 를 한 번
const BoosterBonusSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  userName: { type: String, default: "" },
  status: { type: String, default: "granted" },
  premiumSince: { type: Date, default: null }, // 그때 본 부스트 시작일
  xp: { type: Number, default: 0 },            // 준 값(granted)
  point: { type: Number, default: 0 },
  payoutId: { type: String, default: "" },     // XP 지급 대기열 Payout _id
  error: { type: String, default: "" },        // 지급이 반만 된 경우(빙옥 실패 · 큐가 이미 XP 를 집어 감) — 관리자가 손으로 맞춘다
  at: { type: Date, default: Date.now },
}, { versionKey: false, autoCreate: false, autoIndex: false });
BoosterBonusSchema.index({ userId: 1 }, { unique: true });
export const BoosterBonus = mongoose.models.BoosterBonus || mongoose.model("BoosterBonus", BoosterBonusSchema);

// 📌 연속 부스팅 보상 — 한 사람 한 단계 한 줄(userId · months 유니크 · 2026-10-25, features/boosterBonus.js). 단계마다 사람당 한 번 — 퇴장 초기화도 지우지 않는다.
//    사이트 models/BoosterStep.js(읽기만 — 혜택 화면 「받음」)와 같아야 한다. autoCreate · autoIndex 끔 — 첫 쓰기 직전에 createIndexes()
const BoosterStepSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  months: { type: Number, required: true },   // 단계(연속 개월)
  userName: { type: String, default: "" },
  premiumSince: { type: Date, default: null }, // 그때 본 부스트 시작일
  xp: { type: Number, default: 0 },
  point: { type: Number, default: 0 },
  payoutId: { type: String, default: "" },
  error: { type: String, default: "" },        // 지급이 반만 된 경우 — BoosterBonus 와 같다
  at: { type: Date, default: Date.now },
}, { versionKey: false, autoCreate: false, autoIndex: false });
BoosterStepSchema.index({ userId: 1, months: 1 }, { unique: true });
export const BoosterStep = mongoose.models.BoosterStep || mongoose.model("BoosterStep", BoosterStepSchema);

// 📌 2026-10-25 Atlas 연결 한도(500)에 닿아 본 사이트가 DB 를 못 잡음 — 봇도 기본 100개 대신 작게(20초마다 bulkWrite 정도라 충분)
// 📌 2026-11-15 음성 방 — 봇이 만든 방 하나(features/voiceRooms.js). 봇만 쓴다
//    num: 방 번호(자리 순서 · 기본 이름) · ownerId: 방장 · panelMessageId: 방 채팅의 조작판 메시지 · locked/hidden: 잠금 · 숨김
//    renames: 이름 바꾼 시각(최근 것만 — 디스코드 10분 2번 제한) · joined: { userId: 들어온 ms }(방장 넘김 — 가장 오래 있던 사람)
const VoiceRoomSchema = new mongoose.Schema({
  channelId: { type: String, required: true, unique: true },
  guildId: { type: String, default: "" },
  num: { type: Number, required: true },
  ownerId: { type: String, default: "" },
  panelMessageId: { type: String, default: "" },
  locked: { type: Boolean, default: false },
  hidden: { type: Boolean, default: false },
  allowed: { type: [String], default: [] }, // 방장이 추가한 사람 — 잠김 · 숨김이어도 들어온다
  renames: { type: [Date], default: [] },
  joined: { type: mongoose.Schema.Types.Mixed, default: {} },
  // 관리 › 음성채널 목록용 — 채널 이름 · 방장 이름 · 들어온 사람 이름({ userId: 서버 별명 })
  name: { type: String, default: "" },
  ownerName: { type: String, default: "" },
  names: { type: mongoose.Schema.Types.Mixed, default: {} },
  limit: { type: Number, default: 0 }, // 인원 제한(0 = 없음)
  hubId: { type: String, default: "" }, // 만든 만들기 채널(여러 개 — 기본 이름 · 자리 · 번호를 채널마다)
  createdAt: { type: Date, default: Date.now },
}, { minimize: false });
export const VoiceRoom = mongoose.models.VoiceRoom || mongoose.model("VoiceRoom", VoiceRoomSchema);

// 📌 2026-11-15 음성채널 기록 — 만듦 · 닫힘 · 이름 · 인원 · 잠금 · 숨김 · 방장(관리 › 음성채널 「기록」). 30일 뒤 자동 삭제. models/VoiceRoomLog.js 와 같은 칸
//    kind: create · close · rename · limit · lock · unlock · hide · unhide · owner · memberAdd · memberRemove / by: owner(방장) · auto(봇이 저절로) · admin(운영진)
const VoiceRoomLogSchema = new mongoose.Schema({
  channelId: { type: String, index: true },
  num: { type: Number, default: 0 },
  name: { type: String, default: "" },
  kind: { type: String, default: "" },
  by: { type: String, default: "auto" },
  userId: { type: String, default: "" },
  userName: { type: String, default: "" },
  detail: { type: String, default: "" },
  at: { type: Date, default: Date.now, index: { expires: 60 * 60 * 24 * 30 } },
});
export const VoiceRoomLog = mongoose.models.VoiceRoomLog || mongoose.model("VoiceRoomLog", VoiceRoomLogSchema);

// 📌 2026-11-15 운영진 조치 대기열 — 관리 › 음성채널에서 누른 「잠금 숨김 풀기 · 이름 되돌리기 · 채널 닫기」를 봇이 5초마다 집어 처리. 7일 뒤 자동 삭제.
//    action: open · resetName · close / doneAt 이 있으면 끝(ok · message). models/VoiceRoomAction.js 와 같은 칸
const VoiceRoomActionSchema = new mongoose.Schema({
  channelId: { type: String, default: "" },
  action: { type: String, default: "" },
  value: { type: String, default: "" }, // owner = 새 방장 ID · limit = 인원
  by: { type: String, default: "" },
  doneAt: { type: Date, default: null },
  ok: { type: Boolean, default: false },
  message: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now, index: { expires: 60 * 60 * 24 * 7 } },
});
export const VoiceRoomAction = mongoose.models.VoiceRoomAction || mongoose.model("VoiceRoomAction", VoiceRoomActionSchema);

// 📌 2026-11-15 음성채널 봇 상태 — 봇이 10초마다 한 줄(_id "main"). 관리 › 음성채널이 「봇 연결됨 · 설정 반영됨」을 보여 준다. models/VoiceRoomStatus.js 와 같은 칸
//    beatAt: 마지막 신호 · settingsAt: 봇이 읽어 적용한 설정의 updatedAt · hubs: [{ hubId, name, found }] · rooms: 지금 채널 수
const VoiceRoomStatusSchema = new mongoose.Schema({
  _id: { type: String },
  beatAt: { type: Date, default: null },
  settingsAt: { type: Date, default: null },
  on: { type: Boolean, default: false },
  hubs: { type: [mongoose.Schema.Types.Mixed], default: [] },
  rooms: { type: Number, default: 0 },
}, { minimize: false });
export const VoiceRoomStatus = mongoose.models.VoiceRoomStatus || mongoose.model("VoiceRoomStatus", VoiceRoomStatusSchema);

// 📌 2026-11-15 디스코드 제재 기록(사이트 models/Sanction.js) — 봇은 읽기만: 「음성채널 생성 금지」(kind "vcban", until null = 기간 없음, liftedAt = 해제)
//    사이트가 쓰는 문서라 칸을 막지 않는다(strict false — 사이트 칸이 늘어도 봇이 지우지 않게, 봇은 쓰지 않는다)
const SanctionSchema = new mongoose.Schema({
  userId: { type: String, index: true },
  kind: { type: String, default: "" },
  from: { type: Date, default: null },
  until: { type: Date, default: null },
  reason: { type: String, default: "" },
  liftedAt: { type: Date, default: null },
}, { strict: false, timestamps: true });
export const Sanction = mongoose.models.Sanction || mongoose.model("Sanction", SanctionSchema);

export const connectDb = (uri) => mongoose.connect(uri, { maxPoolSize: 10, minPoolSize: 0, maxIdleTimeMS: 60_000 });
export const disconnectDb = () => mongoose.disconnect();

// MongoDB 중복 키 오류 (원자적 쿨타임/출석 체크에서 "이미 처리됨" 신호로 사용)
export const isDuplicateKeyError = (e) => e?.code === 11000;
