import mongoose from "mongoose";

// 📌 유저 XP·레벨 — 봇이 적립(채팅/음성/출석), 사이트는 조회·연동에 사용
//    bot/src/db.js 의 UserXpSchema와 동일해야 함
const UserXpSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, index: true }, // 디스코드 유저 ID
  username: { type: String, default: "" },
  displayName: { type: String, default: "" },
  xp: { type: Number, default: 0 },
  level: { type: Number, default: 0 },
  lastChatXpAt: { type: Date, default: null },
  lastAttendDate: { type: String, default: "" }, // "2026-07-05" (KST)
  attendCount: { type: Number, default: 0 },
  // 📌 연속 출석 — 봇 claimAttendance(bot/src/attend.js)가 씀. 어제 출석이면 +1, 끊기면 1 부터
  attendStreak: { type: Number, default: 0 },     // 지금 연속 일수
  attendBestStreak: { type: Number, default: 0 }, // 최고 연속 일수
  // 📌 POINT — 상점에서 XP 와 1:1 로 쓰는 소비 재화.
  //    레벨·등급에 영향을 주지 않으므로 봇 큐를 타지 않고 사이트가 직접 쓴다.
  point: { type: Number, default: 0 },
  // 승급 보상을 이미 지급한 최고 등급 인덱스 — 같은 등급에 두 번 주지 않기 위한 표시
  pointTierPaid: { type: Number, default: 0 },
  // 누적 음성 참여 시간(초) — 시즌이 바뀌어도 초기화하지 않는 통산 기록.
  // 봇이 실제 접속 초를 20초마다 더한다(bot/src/features/voiceTime.js, 2026-10-03 — 그 전엔 음성 XP 주기마다 300초씩. lib/season.js VOICE_TIME_START 이후부터).
  voiceSeconds: { type: Number, default: 0 },
  // 📌 평생 활동 횟수(업적 — 2026-11-07) — ActivityStat 은 70일 뒤 지워지므로 봇이 지난 날짜 몫을 여기로 옮겨 쌓는다(bot/src/features/activityTotals.js).
  //    actRolledDay: 여기까지 옮긴 KST 날짜("YYYY-MM-DD") — 사이트는 이 칸 + 이 날짜 뒤의 ActivityStat 합으로 센다(lib/achievements statsFromParts). 봇만 쓴다. bot/src/db.js 와 같은 칸
  msgTotal: { type: Number, default: 0 },
  reactedTotal: { type: Number, default: 0 },
  dawnTotal: { type: Number, default: 0 },
  actRolledDay: { type: String, default: undefined },
  // 📌 펫(2026-11-07 lib/pets.js) — earnedXp: 봇 grantXp 가 쌓는 번 XP(늘기만 한다 — xp 는 쓰면 내려간다) · petPick: 낀 펫 키("" 없음) · petBaseXp: 낀 순간의 earnedXp ·
  //    petGrown: 펫마다 지난번까지 자란 값 { 키: 값 }. 착용은 app/api/xp/pet. bot/src/db.js 와 같은 칸
  earnedXp: { type: Number, default: 0 },
  petPick: { type: String, default: "" },
  petBaseXp: { type: Number, default: 0 },
  petGrown: { type: mongoose.Schema.Types.Mixed, default: undefined },
  // 오늘(KST) 음성 누적 분 — 출석 자동 지급 판정용. 날짜가 바뀌면 봇이 리셋한다.
  voiceTodayMin: { type: Number, default: 0 },
  voiceTodayDate: { type: String, default: "" },
  // 📌 진행 중인 음성 XP 바퀴 — 봇만 쓴다(bot/src/features/voiceTime.js). 사람마다 5분을 채우면 1회분, 못 채우고 나가면 머문 만큼 주고 지운다
  voiceCycle: { type: mongoose.Schema.Types.Mixed, default: undefined },
  // 📌 사탕 바구니(아이템 효과 voiceCandy — 2026-10-14 할로윈 「유령 펭귄의 초대」) — 음성 XP 를 받은 시간(초)을 쌓는 칸. 봇만 쓴다(bot/src/features/voiceXp.js payVoiceCycle).
  //    효과의 N분이 찰 때마다 사탕 하나(100~5,000 XP)를 주고 그만큼 뺀다 — 나머지는 남겨 재시작에도 이어 간다. models/UserXp.js · bot/src/db.js 와 같은 칸
  voiceCandySec: { type: Number, default: 0 },
  // 📌 머물수록 증가(아이템 효과 voiceStay — 2026-10-18 마녀의 모래시계) — 같은 음성 채널에 이어서 머문 초 { ch, sec, at }. 봇만 쓴다(bot/src/features/voiceTime.js).
  //    나가거나 옮기면 지운다. 재시작 때 같은 채널에 그대로 있고 10분 안의 기록이면 이어 간다. models/UserXp.js · bot/src/db.js 와 같은 칸
  voiceStay: { type: mongoose.Schema.Types.Mixed, default: undefined },
  // 📌 마지막 활동 시각 — 봇만 쓴다(bot/src/features/activity.js). 음성에 있는 동안의 마지막 채팅 · 음성 상태 바뀜 · 명령 · 버튼을 20초마다 적고 음성에서 나가면 비운다.
  //    봇이 재시작돼도 음성 XP 로그의 무활동(ctx.idle)을 이어 센다. bot/src/db.js 와 같은 칸
  lastActiveAt: { type: Date, default: null },
  // 📌 음성 XP 정지 — 관리자가 세운다(POST /api/admin/users/voice-stop). 켜져 있으면 봇이 이 사람의 음성 주기를 통째로 건너뛴다
  //    (음성 XP · voiceSeconds · 오늘 누적 분 · 자동 출석 · 하루 음성 효과). bot/src/db.js 와 같은 칸
  voiceXpOff: { type: Boolean, default: false },
  voiceXpOffAt: { type: Date, default: null },
  voiceXpOffBy: { type: String, default: "" }, // 세운 관리자 이름
  // 📌 XP 획득 중단 — 관리자가 세운다(POST /api/admin/users/xp-stop). 2026-10-04 운영자 "회수 + 타임아웃 3일 + 그 뒤 5일 전체 XP 획득 중단".
  //    xpStopFrom ≤ 지금 < xpStopUntil 이면 중단 중(끝나면 저절로 풀린다 · 시작 전이면 예약). 판정 · 문구는 lib/xpStop.js, 봇은 bot/src/xpStop.js.
  //    중단 중에는 봇이 채팅 · 음성(음성 시간 포함) · 출석 · 아이템 효과 · 지급 대기열의 자동 출처 XP 를 주지 않고 활동 횟수도 세지 않는다.
  //    사이트는 보상 받기를 막고(lib/xpStop.js denyIfXpStopped) 캐시백을 주지 않는다. 운영진 지급은 그대로. bot/src/db.js 와 같은 칸
  //    색인(xpStopUntil) — 봇이 60초마다 끝나지 않은 중단만 읽는다
  xpStopFrom: { type: Date, default: null },
  xpStopUntil: { type: Date, default: null, index: true },
  xpStopBy: { type: String, default: "" },     // 세운 관리자 이름
  xpStopReason: { type: String, default: "" }, // 사유(관리 화면에만)
  // 📌 잠수 채널 이동(봇 features/afkCheck.js — 잠수 확인에 응답하지 않아 서버 잠수 채널로 옮겨진 것). 2026-10-13 운영자 "제재 먹은 인원은
  //    1회 · 2회 · 3회 반복되면 잠수 메시지 오는 시간을 5분씩 줄여 10분까지" · 횟수는 저절로 지우지 않는다(관리 › 제재 · 잠수 기록에서 관리자가 지운다)
  //    afkMoves: 지금까지 옮겨진 횟수 · afkSanctionMoves: 그중 제재 중에 옮겨진 횟수(첫 확인 시간을 줄이는 데 쓴다) · afkMovedAt: 마지막으로 옮겨진 시각
  afkMoves: { type: Number, default: 0 },
  afkSanctionMoves: { type: Number, default: 0 },
  afkMovedAt: { type: Date, default: null },
  // 📌 아이템 효과(봇이 씀) — 효과별 "하루 1번" 기록("<roleId>:<effectId>" → 날짜) · 이번 시즌 최고 도달 레벨(봇이 레벨 쓰기와 같이 $max 로 적는다.
  //    2026-10-17 레벨업 아이템 효과는 이 값을 넘은 레벨만 준다 · 관리자 초기화가 0 으로 비운다 — 시즌 XP 초기화 때도 같이 비울 것.
  //    레벨 업 퀘스트 · 알림은 이 값을 보지 않고 다시 오른 레벨도 매번 센다. 업적 레벨은 max(level, 이 값))
  effectDaily: { type: Map, of: String, default: {} },
  maxLevel: { type: Number, default: 0 },
  // 📌 시즌 패스 — 새 재화를 만들지 않고 "이번 시즌에 번 XP"(xp - passBaseXp)를 진행도로 쓴다.
  //    XpLog 는 TTL(100일)로 지워지므로 지난 기록에 기대지 않고, 시즌 시작 시점의 누적 XP를 찍어두고 뺀다.
  passSeason: { type: Number, default: 0 },        // SEASON.number 와 다르면 새 시즌 — 조회 시점에 다시 스냅샷한다
  passBaseXp: { type: Number, default: 0 },        // 시즌 시작 시점의 누적 XP
  passUnlocked: { type: Boolean, default: false }, // 프리미엄 트랙 해금 여부 (시즌마다 초기화)
  // 📌 패스 경험치 출발점(시즌 3 부터 — lib/passXp.js · bot/src/passXp.js) — 시즌이 시작될 때의 통산 음성 초 · 출석 수. null 이면 아직 안 찍힘(사이트가 조회 때 찍는다)
  //    passFast: 이번 시즌에 패스가 열린 적 있음(20% 더 — 부스트를 멈춰도 쌓은 값이 줄지 않게). models/UserXp.js · bot/src/db.js 와 같은 칸
  passVoiceBase: { type: Number, default: null },
  passAttendBase: { type: Number, default: null },
  passBoostXp: { type: Number, default: 0 }, // 이번 시즌에 가속(아이템 효과 passBoost)으로 더 받은 패스 경험치 — 음성 · 출석 몫, 봇 xp.js 가 쌓는다
  passFast: { type: Boolean, default: false },
  // 📌 고른 카드 스킨 — "" 안 고름(기본 카드 — 2026-10-04 자동 착용 없음) · "none" 끔(기본 카드) · 스킨 키. 인벤토리에서 착용 · 해제 (app/api/xp/card-skin)
  //    봇(bot/src/db.js)도 같은 칸 — 이미지 카드를 그릴 때 읽는다
  cardSkinPick: { type: String, default: "" },
  // 📌 고른 카드 배경(2026-10-15) — 카드 스킨과 같은 규칙("" 안 고름 · "none" 끔 · 배경 키 sc_*). 카드 테두리(cardSkinPick)와 따로 고르고 함께 입는다.
  //    인벤토리에서 착용 · 해제 (app/api/xp/card-scene). 봇(bot/src/db.js)도 같은 칸 — 이미지 카드를 그릴 때 읽는다
  cardScenePick: { type: String, default: "" },
  // 📌 고른 레벨 막대(2026-10-31) — "" 한 번도 안 고름(입은 배경의 짝 막대 — 분리 전 모습 그대로) · "none" 기본 막대 · 막대 키 bar_*(lib/itemEffects.js pickCardBar).
  //    인벤토리에서 착용 · 해제 (app/api/xp/card-bar). 봇(bot/src/db.js)도 같은 칸 — 이미지 카드를 그릴 때 읽는다
  cardBarPick: { type: String, default: "" },
  // 📌 고른 카드 단추 아이콘(2026-12-17 운영자 C안 — lib/cardIcons) — 단추마다 팩 키({ bag: "xmas1", … } · 없는 칸 = 기본 선 아이콘). 인벤토리 꾸미기 「아이콘」(app/api/xp/card-icon).
  //    사이트만 읽는다(봇 카드엔 단추가 없다). default: undefined — 다른 쓰기가 빈 값을 만들지 않게
  cardIconPick: { type: new mongoose.Schema({ bag: String, star: String, bolt: String, trophy: String }, { _id: false }), default: undefined },
  // 📌 고른 아바타 테두리 — 카드 스킨과 같은 규칙("" 안 고름 · "none" 끔 · 테두리 키 = 등급 키). 인벤토리에서 착용 · 해제 (app/api/xp/avatar-frame)
  //    봇(bot/src/db.js)도 같은 칸
  avatarFramePick: { type: String, default: "" },
  // 📌 고른 유물(2026-11-02 「사건의 지평선」) — 없으면 안 입음. { key: 유물 키, core: 코어 색, frame · border · bg · bar: 조각 번호 1~3 }(lib/relic/meta normPick).
  //    입으면 카드 배경 · 테두리 · 레벨바 · 프로필 테두리를 통째로 그린다(다른 꾸미기 고른 값은 그대로 두고 가린다). 인벤토리 [착용] · 꾸미기 창(app/api/xp/relic)
  //    default: undefined — 다른 쓰기가 빈 값을 만들지 않게
  relicPick: { type: new mongoose.Schema({ key: String, core: String, frame: Number, border: Number, bg: Number, bar: Number, icon: Number, icons: { bag: Number, star: Number, bolt: Number, trophy: Number } }, { _id: false }), default: undefined }, // icons — 카드 단추 아이콘 1~6, 단추마다 따로(2026-12-30) · icon 은 예전 값(인벤토리 단추와 같게 적는다)
  // 📌 유물 마지막 설정(2026-11-13 운영자 "다른 카드 장착 후 재착용 시 이전 설정이 초기화되지 않게") — 저장할 때마다 relicPick 과 같이 적고, 벗어도 남긴다. 다시 입으면 이 값
  relicSaved: { type: new mongoose.Schema({ key: String, core: String, frame: Number, border: Number, bg: Number, bar: Number, icon: Number, icons: { bag: Number, star: Number, bolt: Number, trophy: Number } }, { _id: false }), default: undefined },
  // 📌 유물 옷장(2026-11-13) — 고른 묶음 6칸(lib/relic/meta normCloset · 빈 칸 null). 커스텀 창 「옷장」 탭(app/api/xp/relic)
  relicCloset: { type: [mongoose.Schema.Types.Mixed], default: undefined },
  // 📌 시즌 티어 테두리 — 시즌이 끝나면 봇(seasonSettle settleFrames)이 「시즌 끝 순간 등급」을 적는다(아이언은 ""). 다음 결산이 덮어쓴다 = 회수.
  //    가진 테두리로 친다(lib/itemEffects withSeasonFrame). 봇(bot/src/db.js)도 같은 칸 · default: undefined — 봇 upsert 가 빈 값을 만들지 않게
  seasonFrame: { type: new mongoose.Schema({ season: Number, frame: String, at: Date }, { _id: false }), default: undefined },
  // 📌 시즌 XP 초기화 — 봇(features/seasonSettle.js resetEnded)이 결산 뒤 모두의 XP 를 0 으로 돌릴 때 { 끝난 시즌, 그때 지운 XP, 시각 }. 사람마다 한 번만 하게 하는 표시이자 되살릴 때 쓰는 값
  seasonReset: { type: new mongoose.Schema({ season: Number, xp: Number, at: Date }, { _id: false }), default: undefined },
  // 📌 지난 시즌 기록 — 시즌 결산(봇 seasonSettle settleFrames)이 seasonFrame 과 같은 차례에 한 줄씩 붙인다(같은 시즌은 한 번 · 최근 20개).
  //    { season, name, level(그 순간 레벨), tier(등급 키 — 아이언은 "iron"), rank(xp 내림차순 · userId 오름차순, 1부터), total(전체 문서 수), at }.
  //    📌 2026-11-02 시즌 탭 「내 시즌 기록」과 같은 값도 — seasonXp(누적 XP) · seasonRank(누적 순위, 0 = 순위 없음) · maxLevel(그 시즌 최고 레벨) · passTier / passMax(시즌 패스 단계, passMax 0 = 패스 꺼짐).
  //       이 칸들이 생기기 전 줄에는 없다(0 → 화면 「—」).
  //    📌 2026-12-26 그 시즌의 음성(voiceSec 초) · 출석(attendDays 일). voiceTotal · attendTotal 은 시즌이 끝난 순간의 누적 값 — 다음 결산이 이만큼을 뺀다.
  //    레벨 페이지 「기록」 지난 시즌이 읽는다(app/api/xp/me). 봇(bot/src/db.js)도 같은 칸 · default: undefined — 봇 upsert 가 빈 배열을 만들지 않게
  seasonHistory: {
    type: [new mongoose.Schema({ season: Number, name: String, level: Number, tier: String, rank: Number, total: Number, at: Date, seasonXp: Number, seasonRank: Number, maxLevel: Number, passTier: Number, passMax: Number, voiceSec: Number, attendDays: Number, voiceTotal: Number, attendTotal: Number }, { _id: false })],
    default: undefined,
  },
  // 📌 승급 화면을 마지막으로 본 등급(lib/voiceTiers 인덱스) — LEVEL 에 들어왔을 때 지금 등급이 이보다 높으면 승급 화면을 한 번 띄운다(app/level/PromoOverlay). 등급이 내려가면 같이 내려 적어 다시 올라갈 때 또 뜬다.
  //    칸이 없으면 아직 안 봄 → 그때의 등급을 조용히 적는다(기능을 넣기 전부터 그 등급이던 사람에게는 띄우지 않는다). 쓰기는 app/api/xp/promo-seen 만
  promoSeen: { type: Number, default: undefined },
  // 📌 단 프로필 배지 — 아이템 id 배열(최대 3, 앞에서부터 1 · 2 · 3번 자리 = 이름 옆 순서). 칸이 없으면 안 고름(배지 없음 — 2026-10-04 자동 착용 없음), [] 는 전부 뗌.
  //    인벤토리 배지 창에서 달기 · 떼기 · 자리 정하기 (app/api/xp/badge — 규칙은 lib/itemEffects pickBadges).
  //    default: undefined — 배열 칸은 기본값이 [] 라 그대로 두면 기존 유저가 "전부 뗌"이 된다. 봇(bot/src/db.js)도 같은 칸(/인벤토리 '착용' 표시에만 읽는다)
  badgePick: { type: [String], default: undefined },
  // 해금 때 낸 값 — 관리자 테스트 초기화(app/api/xp/reset)가 이만큼 돌려준다. 시즌이 바뀌면 함께 비운다
  passUnlockPaid: {
    method: { type: String, default: "" }, // "xp" | "point"
    amount: { type: Number, default: 0 },
  },
  // 수령 기록은 티어의 안정 식별자(tid, "t1"·"t2" …)를 담는다. 인덱스로 담으면 시즌 도중
  // 티어를 중간에 추가할 때 뒤쪽이 밀려 이미 받은 보상을 다시 받을 수 있다 (models/SeasonPass.js 참고).
  passClaimedFree: { type: [String], default: [] }, // 수령한 무료 티어 tid
  passClaimedPaid: { type: [String], default: [] }, // 수령한 프리미엄 티어 tid
  // 사이트에서 XP·레벨을 바꿨을 때 봇이 레벨 역할을 다시 맞추도록 세우는 표시
  needsRoleSync: { type: Boolean, default: false },
  // 📌 강화 단계 — 채팅 XP 구간·음성 XP 가산을 올린 횟수. **영구** 값이라 시즌 롤오버
  //    (lib/seasonPass getPassState)·관리자 초기화(app/api/xp/grant reset)의 $set 목록에 넣지 않는다.
  //    비용·효과 공식은 lib/enhance.js, 소비는 app/api/xp/enhance, 지급 반영은 봇 chatXp/voiceXp.
  chatEnhance: { type: Number, default: 0 },
  voiceEnhance: { type: Number, default: 0 },
  // 강화에 실제로 낸 값 누적 — 관리자 테스트 초기화(app/api/xp/reset)가 단계를 0 으로 되돌릴 때 이만큼 돌려준다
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
  updatedAt: { type: Date, default: Date.now },
});

export default mongoose.models.UserXp || mongoose.model("UserXp", UserXpSchema);
