import mongoose from "mongoose";

// 📌 시즌 3 항해 — 한 사람의 진행(회차마다 한 문서). 계산 · 잠금은 lib/explore.js.
//    run — 회차 글자(설정 cfg.run). 항해를 켜기 전 관리자 연습은 run "test"(보상을 주지 않는다 — 켠 뒤 진행과 섞이지 않게)
//    fuelDay · fuelDayEarned — 연료를 어느 날(KST)까지 얼마나 넣었나. 그날 더 벌면 차이만 넣는다(출석 · 음성 · 퀘스트 기록을 다시 세서 계산)
//    pending — 도착해서 아직 고르지 않은 사건(사건 정의 그대로 복사 — 관리자가 고치거나 지워도 이 사람 사건은 그대로). 고르기 전에는 움직이지 못한다
//    landing — 첫 도착 뒤 고르지 않은 탐사 지점(11/7 운영자 ① 「착륙 지점 고르기」). { node, bonusAt(0~2 — 화면에 보내지 않는다), bonus:{kind,amount}|null, rewards:첫 도착 보상 }.
//      고르기 전에는 움직이지도 사건을 고르지도 못한다. 첫 도착 보상은 고를 때 준다
//    evWeek · evDone — 그 주(월요일 날짜) 이미 사건을 만난 곳. 행성마다 주 1번
//    pointWeek · pointWeekN — 그 주 사건으로 받은 빙옥 수(사람당 주 상한 — 설정 pointWeekly)
//    📌 테스트 사이트(localhost)도 같은 DB 를 읽는다 — autoCreate · autoIndex 를 꺼 두고 처음 쓰기 직전에 만든다(lib/explore.js ensureIndexes · 괴담회와 같다)
const ExploreStateSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  run: { type: String, required: true },
  at: { type: String, default: "base" },
  visited: { type: [String], default: ["base"] },
  fuel: { type: Number, default: 0 },
  fuelDay: { type: String, default: "" },
  fuelDayEarned: { type: Number, default: 0 },
  // 📌 11/15 시간 충전 시계 — 최대 칸보다 적을 때 센 시작 시각(이때부터 regenMin 분마다 1칸). 가득 · 넘침이면 null(멈춤), 쓰는 순간 다시 센다(lib/explore.js regenOf)
  fuelTickAt: { type: Date, default: null },
  // 서버 부스터 매일 연료를 받은 날(KST) · 마지막으로 본 부스터 여부(화면 도움말 줄)
  boostDay: { type: String, default: "" },
  booster: { type: Boolean, default: false },
  // 📌 11/15 연료 탱크 업그레이드로 늘어난 칸(시즌 패스 · 빙옥 · 항해 진행 보상). 최대 칸 = 설정 tank + tankBonus(tankMax 까지)
  tankBonus: { type: Number, default: 0 },
  // 📌 11/15 고른 기체 silver | shadow("" = 아직 안 고름 — 프롤로그 뒤 「기체 고르기」) · 바꾼 때(lib/explore.js exploreCraft)
  craft: { type: String, default: "" },
  craftAt: { type: Date, default: null },
  // 📌 11/15 사건의 지평선 보스 「문지기」(직접 조작 360도 전투 · 5단계, lib/explore.js exploreBoss*)
  //    bossCleared 깬 단계(0~5 — 다음 도전은 그다음 단계부터) · bossRun 지금 도전 { id, from, at, corona } · bossTries { d, n } 그날 도전 수
  //    bossWonAt 처음 이긴 때 · bossOrder 회차에서 몇 번째로 이겼나 · bossTruePaid 진 엔딩 보상을 받았나
  //    corona 코로나 조각(검은 태양 개기일식 시간 탐사로 모음 — 전투 중 「코로나 폭발」)
  bossCleared: { type: Number, default: 0 },
  bossRun: { type: mongoose.Schema.Types.Mixed, default: null },
  bossTries: { type: mongoose.Schema.Types.Mixed, default: null },
  bossWonAt: { type: Date, default: null },
  bossOrder: { type: Number, default: 0 },
  bossTruePaid: { type: Boolean, default: false },
  corona: { type: Number, default: 0 },
  pending: { type: mongoose.Schema.Types.Mixed, default: null },
  landing: { type: mongoose.Schema.Types.Mixed, default: null },
  // 항행 중(11/7 실제 도착 시간) — { from, to, mode: base | hyper | warp(연습 이동), cost, startAt, endAt }. endAt 이 지난 뒤 처음 읽을 때 도착 처리(lib/explore.js settleTravel). 항행 중 초고속 전환(12/30)이면 mode 가 hyper 로 · startAt · endAt 이 당겨진다
  travel: { type: mongoose.Schema.Types.Mixed, default: null },
  // 행성마다 마지막으로 탐사한 날(KST) { node: "YYYY-MM-DD" } — 11/7 운영자 "탐사는 행성마다 하루 1번". 첫 도착 탐사도 그날 탐사로 친다
  scanDay: { type: mongoose.Schema.Types.Mixed, default: {} },
  // 행성마다 그날 탐사 수 { node: { d: "YYYY-MM-DD", n } } — 11/8 운영자 "하루에 한 번 탐사는 좀 적을 거 같긴한데" → 하루 여러 번(두 번째부터 연료). 설정 rescan.dailyMax · extraFuel · extraPct
  scanUse: { type: mongoose.Schema.Types.Mixed, default: {} },
  // 📌 기록 탭(11/8 운영자 "기록창도 좀 수정해봐.. 뭐가 너무 없자너" → 시안 "넣어") — 이날부터 센다(지난 일은 없음)
  //    stats { moves, fuelUsed, travelMs, scans, bonusHits, events, xp, point } · scanN { node: 탐사 횟수 } · firstAt { node: 첫 도착 시각 }
  //    log — 최근 30건 { t, k: depart | arrive | first | scan | event, node, from, to, mode, ms, hit, again, text, rewards:[글] }
  // 프롤로그 「끊기지 않은 신호」를 본 때(11/8) — 없으면 항해에 처음 들어올 때 한 번 띄운다(출항 · 건너뛰기에서 적음)
  prologueAt: { type: Date, default: null },
  // 📌 12/30 시즌 3 시작 영상(app/level/OpeningFilm)을 본 때 — 없으면 LEVEL 에 들어올 때 한 번 튼다(끝 화면 · 건너뛰기에서 적음 — lib/explore.js exploreSeenOpening)
  openingAt: { type: Date, default: null },
  // 📌 11/15 첫 안내(코치마크 "이대로 넣어")를 끝냈거나 건너뛴 때 — { stage: PC LEVEL 화면, win: 창(폰) } 화면마다 따로(안내 칸이 다르다)
  guideAt: { type: mongoose.Schema.Types.Mixed, default: {} },
  // 실제로 출발해 지나간 길 "가|나"(이름 차례 정렬) — 지도에 그리는 「다녀온 길」(11/8 운영자 "이거 왜 루트가 다 보이냐": 두 곳 다 가 봤다고 안 지난 길까지 그리던 것 고침)
  routes: { type: [String], default: [] },
  stats: { type: mongoose.Schema.Types.Mixed, default: {} },
  scanN: { type: mongoose.Schema.Types.Mixed, default: {} },
  firstAt: { type: mongoose.Schema.Types.Mixed, default: {} },
  log: { type: [mongoose.Schema.Types.Mixed], default: [] },
  // 📌 행성별 콘텐츠(11/8 lib/explorePlanets.js) — frags 찾은 선발대 기록 조각(행성 키) · fragTry { node: 못 찾은 시도 수(네 번째엔 반드시) } ·
  //    fragsDone 열두 개 다 모은 보상을 받았나 · masteryDone 숙련 5단계 보상을 받은 행성 키(+ "*all" 모두 5단계)
  frags: { type: [String], default: [] },
  fragTry: { type: mongoose.Schema.Types.Mixed, default: {} },
  fragsDone: { type: Boolean, default: false },
  masteryDone: { type: [String], default: [] },
  // 연습 도구 「보너스 자리 보기」 — 연습(run test) 문서에만 쓴다
  showBonus: { type: Boolean, default: false },
  evWeek: { type: String, default: "" },
  evDone: { type: [String], default: [] },
  pointWeek: { type: String, default: "" },
  pointWeekN: { type: Number, default: 0 },
  recordsDone: { type: [Number], default: [] },
  moves: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
}, { autoCreate: false, autoIndex: false });

ExploreStateSchema.index({ userId: 1, run: 1 }, { unique: true });

export default mongoose.models.ExploreState || mongoose.model("ExploreState", ExploreStateSchema);
