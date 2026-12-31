// 📌 업적(도전과제) — 목록 · 보상 · 진행도 계산 한 벌. 2026-10-11 운영자 "스팀의 도전과제 느낌"(예: 음성 10000분 달성하기 → 업적을 깬다).
//    순수 JS(DB · React 의존 없음) — 서버(app/api/xp/achievements) · 화면 · 검사(scripts/test-achievements.mjs)가 같이 쓴다.
//    · 새로 세는 값은 없다 — 이미 쌓이는 기록만 읽는다(statsFromParts 의 칸마다 출처를 적었다).
//    · 보상 숫자는 아래 ACHIEVEMENTS 표 한 곳뿐. XP 는 퀘스트와 같은 봇 지급 대기열(Payout source "achievement" — 레벨 · 등급 · 역할을 봇이 맞춘다),
//      빙옥은 사이트가 바로(lib/points addPoints · 원장 WalletLog kind "achievement").
//    · 조건을 이미 채운 기존 유저도 바로 깬 것으로 친다(소급). 보상은 "받기"를 눌러야 들어간다.
//    · 깬 기록(models/Achievement)은 실사이트(Vercel)에서만 쓴다 — 기록이 한 번 생기면 나중에 값이 내려가도(랭킹 · 최근 70일 메시지 · 시즌마다 비는 칸) 깬 채로 남는다.
//      퇴장 초기화로 UserXp 문서가 새로 생기면 안 받은 예전 기록은 없는 것으로 친다(recordsSince — 받은 기록은 남아 두 번 받지 않는다).
//    보상 눈금(2026-10 정책 기준): 일일 퀘스트 3,000~5,000 XP · 주간 10,000~20,000 XP(+1 빙옥) · 월간 50,000~100,000 XP(+3~5 빙옥) · 출석 7,000 XP.
//    업적은 평생 한 번이라 첫걸음 2,000~10,000 · 몇 주 10,000~30,000 · 몇 달 40,000~100,000(+1~3) · 끝판 120,000~200,000(+4~10).
//    전부 깨도 XP 약 193만 + 빙옥 70 — 만렙 누적(1억 3천만 XP)의 1.5% 정도
//    📌 2026-12-20 운영자 "업적 기능을 오픈할 건데, 업적 난이도를 좀 더 쉬운 버전 ~ 개빡센 버전으로 좀 더 나누자" → 45개를 74개로(쉬움 15 · 보통 14 · 어려움 14 · 매우 어려움 15 · 극악 11 · 히든 5).
//      난이도는 실제 기록(활동 있는 151명)으로 쟀다 — 쉬움 = 절반 넘게 이미 깸 · 보통 = 몇 주 · 어려움 = 상위 25% 안팎 · 매우 어려움 = 상위 몇 명 · 극악 = 지금 0~1명. 줄 끝 주석이 난이도.
//      보상 눈금: 쉬움 2,000~5,000 · 보통 10,000~20,000 · 어려움 30,000~50,000(+1~2) · 매우 어려움 60,000~150,000(+2~5) · 극악 200,000~400,000(+10~20) · 히든 300,000~500,000(+20~30).
//      전부 깨면 XP 약 740만 + 빙옥 329. 연 날 소급(지금 기록)은 XP 약 1,840만 + 빙옥 404. 아이콘은 업적 전용 ach-*(판 = 난이도, .claude/mockups/achievements/ach24.mjs · plates.mjs)
//      key 는 바꾸지 않았다 — 옛 업적은 같은 key 로 목표 · 보상만 바뀜(msg_100 「첫 인사」 → 「말문이 트인 펭귄」, reacted_100 「인기 펭귄」 → 「모두의 펭귄」,
//      hidden_1 「정상」(현재 랭킹 1위) → 「왕좌의 펭귄」(시즌 1위로 마치기) · rank_1 「정상」도 2027-01-01부터 시즌 1위로 마치기, hidden_3 연속 100일 → 365일 · 100일은 streak_100)
import { VOICE_TIERS } from "./voiceTiers.js";
import { isArtKey } from "./itemArt.js";
import { ACHIEVEMENTS_LIVE } from "./wip.js";

// 📌 업적 켜기 · 끄기 — 2026-10-11 운영자 "업적은 추후에 하자 일단 나중에 빌드할 때 빼고 나중에 추가".
//    false 동안: /level 프로필 카드 아이콘 줄의 「업적」 칸 · 업적 창 · 달성 알림이 그려지지 않고(줄은 업적 전 인벤토리 · 시즌 패스 · 강화 그대로),
//    업적 조회 · 알림 · 받기 요청을 보내지 않으며, app/api/xp/achievements 는 GET · POST 모두 DB 를 건드리기 전에 404 { success:false } (기록 · 지급 없음).
//    코드 · 모델(models/Achievement) · 표는 그대로 둔다 — true 로 바꾸면 전부 돌아온다
//    📌 2026-11-07 운영자 "업적과 펫 시스템을 개발할 차례" → 켬
//    📌 2026-11-28 운영자 "본 사이트 빌드 예정 · 펫, 업적은 안 보이게(추후 추가 예정)" → 테스트 사이트만 켬, 본 사이트(Vercel 빌드)는 꺼짐(lib/wip.js).
//       본 사이트에 열 때는 lib/wip.js ACHIEVEMENTS_LIVE 를 true 로
export const ACHIEVEMENTS_ON = ACHIEVEMENTS_LIVE;

export const ACHIEVEMENT_GROUPS = [
  { g: "level", label: "레벨" },
  { g: "voice", label: "음성" },
  { g: "attend", label: "출석" },
  { g: "chat", label: "채팅" },
  { g: "quest", label: "퀘스트" },
  { g: "enhance", label: "강화" },
  { g: "shop", label: "ARCTIC" },
  { g: "season", label: "시즌" },
  { g: "hidden", label: "히든" },
];

// 진행/목표 뒤 단위 — API 의 unit 은 이 중 하나
export const ACHIEVEMENT_UNITS = ["분", "일", "회", "레벨", ""];

// 숨겨진 업적이 잠겨 있을 때 보이는 이름
export const HIDDEN_TITLE = "숨겨진 업적";

// 📌 활동 횟수(ActivityStat — 봇 bot/src/features/activityStats.js)에서 읽는 종류 · 새벽 시간대(KST 시, from ≤ h < to)
export const ACT_KINDS = ["msg", "reacted"];
export const DAWN_HOURS = [3, 6];

const fmt = (n) => Math.max(0, Math.floor(Number(n) || 0)).toLocaleString("ko-KR");
const TIER_MIN = Object.fromEntries(VOICE_TIERS.map((t) => [t.key, t.min]));

// 한 줄 — desc 의 {n} 은 목표 값(쉼표)으로 바꾼다. cmp "le" = 값이 1 이상이고 목표 이하(순위)
const A = (key, group, title, desc, icon, stat, goal, unit, xp, point, opt = {}) => ({
  key,
  group,
  title,
  tpl: desc, // 설명 틀 — {n} 이 남아 있는 글(관리 화면이 목표를 바꾸면 이 틀로 설명을 다시 만든다)
  desc: desc.replace("{n}", fmt(goal)),
  icon,
  stat,
  goal,
  unit,
  xp,
  point,
  hidden: !!opt.hidden,
  cmp: opt.cmp === "le" ? "le" : "ge",
});

// ═══ 업적 표 — 목표 · 보상 숫자는 여기에만 ═══
//    key 는 한 번 정하면 바꾸지 않는다(깬 기록 · 받은 기록이 key 로 남는다). 순서 = 화면 순서
//          key              group      title               desc                         icon                    stat          goal                 unit    XP       빙옥
export const ACHIEVEMENTS = [
  A("lv_10",          "level",   "첫 발자국",        "레벨 {n} 달성",             "ach-lv-10",          "level",      10,                  "레벨", 3000,    0  ), // 쉬움
  A("lv_50",          "level",   "새내기 펭귄",      "레벨 {n} 달성",             "ach-lv-50",          "level",      50,                  "레벨", 10000,   0  ), // 보통
  A("lv_100",         "level",   "세 자릿수",        "레벨 {n} 달성",             "ach-lv-100",         "level",      100,                 "레벨", 20000,   0  ), // 보통
  A("tier_gold",      "level",   "골드 펭귄",        "골드 등급 도달",            "ach-tier-gold",      "level",      TIER_MIN.gold,       "레벨", 30000,   1  ), // 어려움
  A("lv_300",         "level",   "빙하 개척자",      "레벨 {n} 달성",             "ach-lv-300",         "level",      300,                 "레벨", 50000,   2  ), // 어려움
  A("tier_diamond",   "level",   "다이아몬드 펭귄",  "다이아몬드 등급 도달",      "ach-tier-diamond",   "level",      TIER_MIN.diamond,    "레벨", 80000,   3  ), // 매우 어려움
  A("lv_500",         "level",   "극지 탐험가",      "레벨 {n} 달성",             "ach-lv-500",         "level",      500,                 "레벨", 120000,  4  ), // 매우 어려움
  A("tier_igloo",     "level",   "이글루 그 자체",   "이글루 등급 도달",          "ach-tier-igloo",     "level",      TIER_MIN.igloo,      "레벨", 250000,  10 ), // 극악
  A("lv_1000",        "level",   "만렙",             "레벨 {n} 달성",             "ach-lv-1000",        "level",      1000,                "레벨", 400000,  20 ), // 극악

  A("voice_100",      "voice",   "첫 수다",          "누적 음성 {n}분",           "ach-voice-100",      "voiceMin",   100,                 "분",   3000,    0  ), // 쉬움
  A("voice_1000",     "voice",   "수다쟁이",         "누적 음성 {n}분",           "ach-voice-1000",     "voiceMin",   1000,                "분",   10000,   0  ), // 보통
  A("voice_5000",     "voice",   "단골 목소리",      "누적 음성 {n}분",           "ach-voice-5000",     "voiceMin",   5000,                "분",   30000,   1  ), // 어려움
  A("voice_10000",    "voice",   "목소리의 주인",    "누적 음성 {n}분",           "ach-voice-10000",    "voiceMin",   10000,               "분",   50000,   2  ), // 어려움
  A("voice_30000",    "voice",   "밤샘 토크",        "누적 음성 {n}분",           "ach-voice-30000",    "voiceMin",   30000,               "분",   100000,  3  ), // 매우 어려움
  A("voice_50000",    "voice",   "살아있는 라디오",  "누적 음성 {n}분",           "ach-voice-50000",    "voiceMin",   50000,               "분",   150000,  5  ), // 매우 어려움
  A("voice_100000",   "voice",   "이글루의 목소리",  "누적 음성 {n}분",           "ach-voice-100000",   "voiceMin",   100000,              "분",   400000,  20 ), // 극악

  A("attend_1",       "attend",  "첫 출석",          "누적 출석 {n}일",           "ach-attend-1",       "attend",     1,                   "일",   2000,    0  ), // 쉬움
  A("attend_7",       "attend",  "일주일 출석",      "누적 출석 {n}일",           "ach-attend-7",       "attend",     7,                   "일",   5000,    0  ), // 쉬움
  A("attend_30",      "attend",  "한 달 출석",       "누적 출석 {n}일",           "ach-attend-30",      "attend",     30,                  "일",   15000,   0  ), // 보통
  A("attend_60",      "attend",  "두 달 출석",       "누적 출석 {n}일",           "ach-attend-60",      "attend",     60,                  "일",   30000,   1  ), // 어려움
  A("attend_100",     "attend",  "백일 기념",        "누적 출석 {n}일",           "ach-attend-100",     "attend",     100,                 "일",   50000,   2  ), // 어려움
  A("attend_200",     "attend",  "이백일 기념",      "누적 출석 {n}일",           "ach-attend-200",     "attend",     200,                 "일",   120000,  4  ), // 매우 어려움
  A("attend_365",     "attend",  "일 년 개근",       "누적 출석 {n}일",           "ach-attend-365",     "attend",     365,                 "일",   300000,  15 ), // 극악
  A("streak_3",       "attend",  "작심삼일",         "연속 출석 {n}일",           "ach-streak-3",       "streak",     3,                   "일",   3000,    0  ), // 쉬움
  A("streak_7",       "attend",  "작심삼일 졸업",    "연속 출석 {n}일",           "ach-streak-7",       "streak",     7,                   "일",   10000,   0  ), // 보통
  A("streak_14",      "attend",  "두 주 연속",       "연속 출석 {n}일",           "ach-streak-14",      "streak",     14,                  "일",   15000,   0  ), // 보통
  A("streak_30",      "attend",  "꺼지지 않는 불꽃", "연속 출석 {n}일",           "ach-streak-30",      "streak",     30,                  "일",   40000,   2  ), // 어려움
  A("streak_60",      "attend",  "두 달 연속",       "연속 출석 {n}일",           "ach-streak-60",      "streak",     60,                  "일",   80000,   3  ), // 매우 어려움
  A("streak_100",     "attend",  "백일 연속",        "연속 출석 {n}일",           "ach-streak-100",     "streak",     100,                 "일",   150000,  5  ), // 매우 어려움

  A("msg_10",         "chat",    "첫 인사",          "메시지 {n}회",              "ach-msg-10",         "msg",        10,                  "회",   2000,    0  ), // 쉬움
  A("msg_100",        "chat",    "말문이 트인 펭귄", "메시지 {n}회",              "ach-msg-100",        "msg",        100,                 "회",   5000,    0  ), // 쉬움
  A("msg_300",        "chat",    "채팅방 단골",      "메시지 {n}회",              "ach-msg-300",        "msg",        300,                 "회",   15000,   0  ), // 보통
  A("msg_1000",       "chat",    "말 많은 펭귄",     "메시지 {n}회",              "ach-msg-1000",       "msg",        1000,                "회",   30000,   1  ), // 어려움
  A("msg_3000",       "chat",    "채팅창 터줏대감",  "메시지 {n}회",              "ach-msg-3000",       "msg",        3000,                "회",   80000,   3  ), // 매우 어려움
  A("msg_10000",      "chat",    "채팅창 지박령",    "메시지 {n}회",              "ach-msg-10000",      "msg",        10000,               "회",   300000,  15 ), // 극악
  A("reacted_1",      "chat",    "첫 반응",          "반응 {n}번 받기",           "ach-reacted-1",      "reacted",    1,                   "회",   2000,    0  ), // 쉬움
  A("reacted_10",     "chat",    "눈에 띄는 펭귄",   "반응 {n}번 받기",           "ach-reacted-10",     "reacted",    10,                  "회",   10000,   0  ), // 보통
  A("reacted_30",     "chat",    "인기 펭귄",        "반응 {n}번 받기",           "ach-reacted-30",     "reacted",    30,                  "회",   40000,   2  ), // 어려움
  A("reacted_100",    "chat",    "모두의 펭귄",      "반응 {n}번 받기",           "ach-reacted-100",    "reacted",    100,                 "회",   100000,  4  ), // 매우 어려움
  A("reacted_500",    "chat",    "이글루 스타",      "반응 {n}번 받기",           "ach-reacted-500",    "reacted",    500,                 "회",   300000,  15 ), // 극악

  A("quest_1",        "quest",   "첫 의뢰",          "퀘스트 보상 받기",          "ach-quest-1",        "quests",     1,                   "회",   2000,    0  ), // 쉬움
  A("quest_10",       "quest",   "성실한 해결사",    "퀘스트 보상 {n}번",         "ach-quest-10",       "quests",     10,                  "회",   10000,   0  ), // 보통
  A("quest_50",       "quest",   "믿음직한 해결사",  "퀘스트 보상 {n}번",         "ach-quest-50",       "quests",     50,                  "회",   30000,   1  ), // 어려움
  A("quest_100",      "quest",   "베테랑 해결사",    "퀘스트 보상 {n}번",         "ach-quest-100",      "quests",     100,                 "회",   60000,   2  ), // 매우 어려움
  A("quest_300",      "quest",   "해결사 길드장",    "퀘스트 보상 {n}번",         "ach-quest-300",      "quests",     300,                 "회",   120000,  4  ), // 매우 어려움
  A("quest_500",      "quest",   "전설의 해결사",    "퀘스트 보상 {n}번",         "ach-quest-500",      "quests",     500,                 "회",   300000,  15 ), // 극악

  A("chat_enh_1",     "enhance", "첫 담금질",        "채팅 강화 +{n}",            "ach-chat-enh-1",     "chatEnh",    1,                   "",     3000,    0  ), // 쉬움
  A("chat_enh_3",     "enhance", "다듬은 입담",      "채팅 강화 +{n}",            "ach-chat-enh-3",     "chatEnh",    3,                   "",     10000,   0  ), // 보통
  A("chat_enh_5",     "enhance", "단련된 입담",      "채팅 강화 +{n}",            "ach-chat-enh-5",     "chatEnh",    5,                   "",     30000,   1  ), // 어려움
  A("chat_enh_7",     "enhance", "벼려진 입담",      "채팅 강화 +{n}",            "ach-chat-enh-7",     "chatEnh",    7,                   "",     80000,   3  ), // 매우 어려움
  A("chat_enh_10",    "enhance", "입담 완성",        "채팅 강화 +{n}",            "ach-chat-enh-10",    "chatEnh",    10,                  "",     250000,  10 ), // 극악
  A("voice_enh_1",    "enhance", "첫 울림",          "음성 강화 +{n}",            "ach-voice-enh-1",    "voiceEnh",   1,                   "",     3000,    0  ), // 쉬움
  A("voice_enh_3",    "enhance", "다듬은 목청",      "음성 강화 +{n}",            "ach-voice-enh-3",    "voiceEnh",   3,                   "",     10000,   0  ), // 보통
  A("voice_enh_5",    "enhance", "단련된 목청",      "음성 강화 +{n}",            "ach-voice-enh-5",    "voiceEnh",   5,                   "",     30000,   1  ), // 어려움
  A("voice_enh_7",    "enhance", "벼려진 목청",      "음성 강화 +{n}",            "ach-voice-enh-7",    "voiceEnh",   7,                   "",     80000,   3  ), // 매우 어려움
  A("voice_enh_10",   "enhance", "목청 완성",        "음성 강화 +{n}",            "ach-voice-enh-10",   "voiceEnh",   10,                  "",     250000,  10 ), // 극악

  A("buy_1",          "shop",    "첫 쇼핑",          "ARCTIC 첫 구매",            "ach-buy-1",          "buys",       1,                   "회",   5000,    0  ), // 쉬움
  A("skin_on",        "shop",    "새 옷",            "카드 스킨 착용",            "ach-skin-on",        "skinOn",     1,                   "",     3000,    0  ), // 쉬움
  A("frame_on",       "shop",    "액자 속 펭귄",     "프로필 테두리 착용",        "ach-frame-on",       "frameOn",    1,                   "",     3000,    0  ), // 쉬움
  A("badge_3",        "shop",    "훈장 세 개",       "프로필 배지 {n}개 달기",    "ach-badge-3",        "badges",     3,                   "",     5000,    0  ), // 쉬움
  A("buy_5",          "shop",    "장바구니 펭귄",    "ARCTIC 구매 {n}회",         "ach-buy-5",          "buys",       5,                   "회",   10000,   0  ), // 보통
  A("buy_10",         "shop",    "단골 펭귄",        "ARCTIC 구매 {n}회",         "ach-buy-10",         "buys",       10,                  "회",   30000,   1  ), // 어려움
  A("buy_50",         "shop",    "큰손",             "ARCTIC 구매 {n}회",         "ach-buy-50",         "buys",       50,                  "회",   100000,  4  ), // 매우 어려움
  A("buy_100",        "shop",    "ARCTIC의 전설",    "ARCTIC 구매 {n}회",         "ach-buy-100",        "buys",       100,                 "회",   300000,  15 ), // 극악

  A("pass_premium",   "season",  "프리미엄 승객",    "시즌 패스 업그레이드",      "ach-pass-premium",   "passPremium", 1,                   "",     10000,   0  ), // 보통
  // 📌 2027-01-01 운영자 "시즌 끝 순위로" — 현재 순위(rank)로 열던 네 개를 시즌이 끝난 순위(seasonBest)로. 1/1 0시 XP 초기화 직후 잠깐 1위 · 3위에 오른 사람에게 열렸다.
  //    rank_3 은 hidden_2 와, rank_1 은 hidden_1 과 조건이 같다(함께 열림). 그 전에 깬 기록 · 받은 보상은 그대로
  A("rank_50",        "season",  "이름을 알린 펭귄", "시즌을 {n}위 안으로 마치기", "ach-rank-50",        "seasonBest", 50,                  "",     10000,   0  , { cmp: "le" }), // 보통
  A("rank_10",        "season",  "명예의 10인",      "시즌을 {n}위 안으로 마치기", "ach-rank-10",        "seasonBest", 10,                  "",     50000,   2  , { cmp: "le" }), // 어려움
  A("rank_3",         "season",  "시상대",           "시즌을 {n}위 안으로 마치기", "ach-rank-3",         "seasonBest", 3,                   "",     100000,  4  , { cmp: "le" }), // 매우 어려움
  A("rank_1",         "season",  "정상",             "시즌을 {n}위로 마치기",     "ach-rank-1",         "seasonBest", 1,                   "",     200000,  10 , { cmp: "le" }), // 극악

  // 숨겨진 업적 key 는 조건이 드러나지 않는 번호 — 잠긴 동안에도 응답에 key 는 실린다. 12/20 운영자 "히든 업적은 좀 난이도를 많이 올려도"
  A("hidden_1",       "hidden",  "왕좌의 펭귄",      "시즌을 {n}위로 마치기",     "ach-hidden-1",       "seasonBest", 1,                   "",     500000,  30 , { cmp: "le", hidden: true }), // 히든
  A("hidden_2",       "hidden",  "시즌의 얼굴",      "시즌을 {n}위 안으로 마치기", "ach-hidden-2",       "seasonBest", 3,                   "",     300000,  20 , { cmp: "le", hidden: true }), // 히든
  A("hidden_3",       "hidden",  "영원한 불꽃",      "연속 출석 {n}일",           "ach-hidden-3",       "streak",     365,                 "일",   500000,  30 , { hidden: true }), // 히든
  A("hidden_4",       "hidden",  "새벽 4시의 펭귄",  "새벽 3~6시 메시지 {n}회",   "ach-hidden-4",       "dawn",       1000,                "회",   300000,  20 , { hidden: true }), // 히든
  A("hidden_5",       "hidden",  "빙옥 부자",        "빙옥 {n}개 모으기",         "ach-hidden-5",       "point",      1000,                "",     300000,  0  , { hidden: true }), // 히든
];

// 📌 2026-12-20 난이도(1 쉬움 · 2 보통 · 3 어려움 · 4 매우 어려움 · 5 극악 · 6 히든) — 아이콘 판과 같은 값. 업적 창 상세 칸의 난이도 알약 · 진열장 순서에 쓴다.
//    관리 화면에서 새로 만든 업적은 없음(0 — 알약을 그리지 않는다)
export const ACH_DIFF_LABEL = ["", "쉬움", "보통", "어려움", "매우 어려움", "극악", "히든"];
const ACH_DIFF = { lv_10: 1, lv_50: 2, lv_100: 2, tier_gold: 3, lv_300: 3, tier_diamond: 4, lv_500: 4, tier_igloo: 5, lv_1000: 5, voice_100: 1, voice_1000: 2, voice_5000: 3, voice_10000: 3, voice_30000: 4, voice_50000: 4, voice_100000: 5, attend_1: 1, attend_7: 1, attend_30: 2, attend_60: 3, attend_100: 3, attend_200: 4, attend_365: 5, streak_3: 1, streak_7: 2, streak_14: 2, streak_30: 3, streak_60: 4, streak_100: 4, msg_10: 1, msg_100: 1, msg_300: 2, msg_1000: 3, msg_3000: 4, msg_10000: 5, reacted_1: 1, reacted_10: 2, reacted_30: 3, reacted_100: 4, reacted_500: 5, quest_1: 1, quest_10: 2, quest_50: 3, quest_100: 4, quest_300: 4, quest_500: 5, chat_enh_1: 1, chat_enh_3: 2, chat_enh_5: 3, chat_enh_7: 4, chat_enh_10: 5, voice_enh_1: 1, voice_enh_3: 2, voice_enh_5: 3, voice_enh_7: 4, voice_enh_10: 5, buy_1: 1, skin_on: 1, frame_on: 1, badge_3: 1, buy_5: 2, buy_10: 3, buy_50: 4, buy_100: 5, pass_premium: 2, rank_50: 2, rank_10: 3, rank_3: 4, rank_1: 5, hidden_1: 6, hidden_2: 6, hidden_3: 6, hidden_4: 6, hidden_5: 6 };
export const diffOf = (key) => ACH_DIFF[String(key || "")] || 0;

const BY_KEY = new Map(ACHIEVEMENTS.map((a) => [a.key, a]));
// defs: 지금 쓰는 목록(서버 — lib/achievementDefsServer). 안 주면 코드 표
export const achievementOf = (key, defs) => (defs ? defs.find((d) => d.key === String(key || "")) : BY_KEY.get(String(key || ""))) || null;

// ═══ 관리 화면(app/admin/achievements) — 2026-11-07 운영자 "내가 추가할 수 있게 페이지 만들어" ═══
//    코드 표는 그대로 기본값이고, 고치거나 추가한 업적만 설정(Setting "achievementDefs" = { items: [...] })에 저장해 위에 덧씌운다 — 저장한 게 없으면 코드 표와 똑같다.
//    · items 의 key 가 코드 표에 있으면 그 업적을 고친 것, 없으면 새 업적(화면에서는 코드 표 뒤에).
//    · 저장 칸: key · group · title · desc(틀 — {n} 자리에 목표) · icon · stat · goal · xp · point · off. 단위 · 비교 방식 · 숨김은 조건과 분류에서 나온다(group "hidden" = 숨겨진 업적).
//    · 조건은 아래 ACHIEVEMENT_STATS 의 이미 쌓이는 기록만 고른다. 새 종류의 기록을 세려면 코드를 고쳐야 한다.
//    · off 면 유저 화면에 안 보이고 받을 수 없다. 깬 기록 · 받은 기록은 그대로 남는다.
//    · 📌 2026-12-20 운영자 "삭제버튼도 좀 만들어주고" — 코드 표 업적도 지운다: value.removed(코드 표 key 목록)에 넣으면 관리 · 유저 화면 모두에서 빠진다(고친 값도 같이 뺀다).
//      깬 · 받은 기록은 지우지 않는다. 새 업적은 예전처럼 items 에서 뺀다
//    · 테스트 사이트(초안 모드)의 저장은 초안이다 — 「실사이트 반영」 전에는 본 사이트에 안 뜬다(lib/catalogDraft DRAFT_SETTING_KEYS).
export const ACH_DEFS_KEY = "achievementDefs";
export const ACH_TITLE_MAX = 40;
export const ACH_DESC_MAX = 60;
export const ACH_XP_MAX = 1000000;
export const ACH_POINT_MAX = 1000;
const GOAL_MAX = 1000000000;
//    tpl: 새 업적의 설명 기본 글 · once: 목표가 늘 1(했다 · 안 했다) · cmp "le": 값이 1 이상이고 목표 이하(순위) · max: statsFromParts 가 자르는 값
export const ACHIEVEMENT_STATS = [
  { stat: "level", label: "최고 도달 레벨", unit: "레벨", tpl: "레벨 {n} 달성", max: 1000 },
  { stat: "voiceMin", label: "누적 음성 시간(분)", unit: "분", tpl: "누적 음성 {n}분" },
  { stat: "attend", label: "누적 출석", unit: "일", tpl: "누적 출석 {n}일" },
  { stat: "streak", label: "최고 연속 출석", unit: "일", tpl: "연속 출석 {n}일" },
  { stat: "msg", label: "메시지 수", unit: "회", tpl: "메시지 {n}회" },
  { stat: "reacted", label: "받은 반응 수", unit: "회", tpl: "반응 {n}번 받기" },
  { stat: "dawn", label: "새벽 3~6시 메시지 수", unit: "회", tpl: "새벽 3~6시 메시지 {n}회" },
  { stat: "quests", label: "받은 퀘스트 보상 수", unit: "회", tpl: "퀘스트 보상 {n}번" },
  { stat: "chatEnh", label: "채팅 강화 단계", unit: "", tpl: "채팅 강화 +{n}" },
  { stat: "voiceEnh", label: "음성 강화 단계", unit: "", tpl: "음성 강화 +{n}" },
  { stat: "buys", label: "ARCTIC 구매 수", unit: "회", tpl: "ARCTIC 구매 {n}회" },
  { stat: "skinOn", label: "카드 스킨 착용", unit: "", tpl: "카드 스킨 착용", once: true },
  { stat: "frameOn", label: "프로필 테두리 착용", unit: "", tpl: "프로필 테두리 착용", once: true },
  { stat: "badges", label: "프로필 배지 수", unit: "", tpl: "프로필 배지 {n}개 달기", max: 3 },
  { stat: "passPremium", label: "시즌 패스 업그레이드", unit: "", tpl: "시즌 패스 업그레이드", once: true },
  { stat: "seasons", label: "시즌 기록 수", unit: "", tpl: "시즌 {n}번 완주" },
  { stat: "seasonBest", label: "시즌 최고 순위", unit: "", tpl: "시즌을 {n}위 안으로 마치기", cmp: "le" },
  { stat: "rank", label: "현재 랭킹 순위", unit: "", tpl: "랭킹 {n}위 안", cmp: "le" },
  { stat: "point", label: "보유 빙옥", unit: "", tpl: "빙옥 {n}개 모으기" },
];
const STAT_OF = new Map(ACHIEVEMENT_STATS.map((s) => [s.stat, s]));
const GROUP_KEYS = new Set(ACHIEVEMENT_GROUPS.map((g) => g.g));
export const isBuiltinAchievement = (key) => BY_KEY.has(String(key || ""));

// 아이콘 — "art:키" · "키" 둘 다 받아 키만 남긴다
const artOnly = (icon) => {
  const s = String(icon || "").trim();
  return s.startsWith("art:") ? s.slice(4) : s;
};
const wholeInRange = (v, min, max) => v !== "" && v !== null && v !== undefined && typeof v !== "boolean" && Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max;

// 저장할 한 건 검사 — 괜찮으면 { value }, 아니면 { error }. key 는 호출하는 쪽이 정한다(코드 표 key 또는 새로 만든 값)
export function normalizeAchievementItem(raw, { checkIcon = true } = {}) {
  const key = String(raw?.key || "").trim();
  if (!key) return { error: "업적 키가 없습니다." };
  const title = String(raw?.title ?? "").trim();
  if (!title) return { error: "이름을 입력해 주십시오." };
  if (title.length > ACH_TITLE_MAX) return { error: `이름은 ${ACH_TITLE_MAX}자 이하로 입력해 주십시오.` };
  const desc = String(raw?.desc ?? "").trim();
  if (!desc) return { error: "설명을 입력해 주십시오." };
  if (desc.length > ACH_DESC_MAX) return { error: `설명은 ${ACH_DESC_MAX}자 이하로 입력해 주십시오.` };
  const group = String(raw?.group || "");
  if (!GROUP_KEYS.has(group)) return { error: "분류를 골라 주십시오." };
  const stat = STAT_OF.get(String(raw?.stat || ""));
  if (!stat) return { error: "조건을 골라 주십시오." };
  const goal = stat.once ? 1 : raw?.goal;
  const goalMax = stat.max || GOAL_MAX;
  if (!wholeInRange(goal, 1, goalMax)) return { error: `목표는 1~${goalMax.toLocaleString("ko-KR")} 사이 정수로 입력해 주십시오.` };
  const icon = artOnly(raw?.icon);
  if (checkIcon && !isArtKey(icon)) return { error: "아이콘을 일러스트에서 골라 주십시오." };
  if (!wholeInRange(raw?.xp ?? 0, 0, ACH_XP_MAX)) return { error: `XP 는 0~${ACH_XP_MAX.toLocaleString("ko-KR")} 사이 정수로 입력해 주십시오.` };
  if (!wholeInRange(raw?.point ?? 0, 0, ACH_POINT_MAX)) return { error: `빙옥은 0~${ACH_POINT_MAX.toLocaleString("ko-KR")} 사이 정수로 입력해 주십시오.` };
  return { value: { key, group, title, desc, icon, stat: stat.stat, goal: Number(goal), xp: Number(raw?.xp ?? 0), point: Number(raw?.point ?? 0), off: !!raw?.off } };
}

// 저장된 묶음 → 깨끗한 items. 못 쓰는 줄(지운 조건 · 겹친 key)은 건너뛴다 — 저장 값 하나 때문에 유저 화면이 깨지지 않게
//    ⚠️ 아이콘은 여기서 검사하지 않는다 — 테스트 사이트에 먼저 들어간 그림을 쓴 줄을 본 사이트가 버리면 꺼 둔 업적이 살아나고 보상이 코드 표 값으로 돌아간다.
//       모르는 그림은 화면이 대신 그린다(AchievementsModal artOf)
export function savedAchievementItems(value) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(value?.items) ? value.items : []) {
    const r = normalizeAchievementItem(raw, { checkIcon: false });
    if (!r.value || seen.has(r.value.key)) continue;
    seen.add(r.value.key);
    out.push(r.value);
  }
  return out;
}

const defFromSaved = (s) => {
  const st = STAT_OF.get(s.stat);
  return {
    key: s.key,
    group: s.group,
    title: s.title,
    tpl: s.desc,
    desc: s.desc.replace("{n}", fmt(s.goal)),
    icon: s.icon,
    stat: s.stat,
    goal: s.goal,
    unit: st.unit,
    xp: s.xp,
    point: s.point,
    hidden: s.group === "hidden",
    cmp: st.cmp === "le" ? "le" : "ge",
    off: !!s.off,
  };
};

// 📌 2026-11-14 순서 — 관리 화면에서 끌어서 바꾼 차례(value.order = 업적 key 목록). 목록에 없는 업적(그 뒤에 새로 만든 것)은 원래 차례대로 뒤에
export function savedAchievementOrder(value) {
  const seen = new Set();
  return (Array.isArray(value?.order) ? value.order : []).map((k) => String(k || "")).filter((k) => k && !seen.has(k) && seen.add(k));
}
// 지운 코드 표 업적 key — 코드 표에 있는 key 만(모르는 값은 버린다)
export function savedRemovedKeys(value) {
  return new Set((Array.isArray(value?.removed) ? value.removed : []).map((k) => String(k || "")).filter((k) => BY_KEY.has(k)));
}
// 코드 표 + 저장 값 = 관리 화면 목록(꺼진 것 포함 · 지운 것 빼고). 코드 표 차례 그대로, 새 업적은 뒤에 — 저장한 순서가 있으면 그 차례
export function mergeAchievementDefs(value) {
  const saved = savedAchievementItems(value);
  const byKey = new Map(saved.map((s) => [s.key, s]));
  const removed = savedRemovedKeys(value);
  const base = ACHIEVEMENTS.filter((a) => !removed.has(a.key)).map((a) => (byKey.has(a.key) ? { ...defFromSaved(byKey.get(a.key)), edited: true } : { ...a, off: false, edited: false }));
  const added = saved.filter((s) => !BY_KEY.has(s.key)).map((s) => ({ ...defFromSaved(s), edited: true }));
  const list = [...base, ...added];
  const order = savedAchievementOrder(value);
  if (!order.length) return list;
  const pos = new Map(order.map((k, i) => [k, i]));
  return list
    .map((d, i) => ({ d, i, p: pos.has(d.key) ? pos.get(d.key) : order.length + i }))
    .sort((a, b) => a.p - b.p || a.i - b.i)
    .map((x) => x.d);
}
// 유저 화면 · 받기에 쓰는 목록 — 꺼진 것 빼고
export const activeAchievementDefs = (value) => mergeAchievementDefs(value).filter((d) => !d.off);

const int = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const picked = (v) => typeof v === "string" && v !== "" && v !== "none";

// 📌 한 사람의 업적 재료 — 서버가 읽은 기록을 그대로 넘긴다(조회 · 받기 검증 · 희귀도 집계가 같은 식).
//    user    : UserXp 문서(없으면 전부 0)
//    act     : user.actRolledDay 뒤 날짜의 ActivityStat 합 { msg(메시지 — 쿨타임 무관), reacted(반응 받기), dawn(새벽 메시지) }
//              📌 2026-11-07 평생 횟수 = UserXp 칸(msgTotal · reactedTotal · dawnTotal — 봇 features/activityTotals.js 가 지난 날짜 몫을 옮겨 쌓는다) + 이 합.
//                 ActivityStat 은 70일 뒤 지워져, 합만으로는 "메시지 1만 회"를 70일 안에 쳐야 했다(그때 최고 621회). 봇이 아직 안 옮긴 사람은 칸이 비어 있어 합만으로 센다
//    quests  : QuestClaim 건수(받은 퀘스트 보상 — 출석은 봇 자동 지급이라 기록이 없다)
//    buys    : ARCTIC 구매 줄 수(주문 묶음 + 상품 = 1건, 결제된 상태만 — lib/questKinds.js shop 과 같은 기준)
//              퀘스트 · 구매는 지금 UserXp 문서가 생긴 뒤 것만 센다(퇴장 초기화 뒤 다시 들어온 사람의 예전 몫 제외 — 서버가 거른다)
//    rank    : 지금 순위(xp 내림차순 · 동점 userId 오름차순, 1부터 — app/api/xp/me 와 같은 규칙). XP 가 0 이면 순위 없음(0)
export function statsFromParts({ user, act, quests, buys, rank } = {}) {
  const u = user || {};
  // 시즌 번호가 없는 줄은 기록이 아니다(app/api/xp/me seasonHistoryOf 와 같다)
  const hist = (Array.isArray(u.seasonHistory) ? u.seasonHistory : []).filter((h) => int(h?.season) > 0);
  const ranks = hist.map((h) => int(h?.rank)).filter(Boolean);
  return {
    // 최고 도달 레벨(봇이 $max 로 적는다) — XP 를 써서 내려가도 도달한 레벨 · 등급은 그대로
    level: Math.max(int(u.level), int(u.maxLevel)),
    // 누적 음성 시간(초 — 시즌이 바뀌어도 남는 통산, 2026-10-01부터)
    voiceMin: Math.floor(int(u.voiceSeconds) / 60),
    attend: int(u.attendCount),
    // 최고 연속 출석(지금 연속과 기록 중 큰 쪽)
    streak: Math.max(int(u.attendStreak), int(u.attendBestStreak)),
    msg: int(u.msgTotal) + int(act?.msg),
    reacted: int(u.reactedTotal) + int(act?.reacted),
    dawn: int(u.dawnTotal) + int(act?.dawn),
    quests: int(quests),
    chatEnh: int(u.chatEnhance),
    voiceEnh: int(u.voiceEnhance),
    buys: int(buys),
    // 착용 — "" 안 고름 · "none" 끔은 착용이 아니다. 「카드 스킨」은 묶음 이름(2026-10-15) — 카드 테두리(cardSkinPick) · 카드 배경(cardScenePick) 어느 쪽이든
    skinOn: picked(u.cardSkinPick) || picked(u.cardScenePick) ? 1 : 0,
    frameOn: picked(u.avatarFramePick) ? 1 : 0,
    badges: Math.min(3, Array.isArray(u.badgePick) ? u.badgePick.filter(Boolean).length : 0),
    // 프리미엄 패스 해금(시즌마다 비는 칸 — 깬 기록은 남는다). 📌 2027-01-01 서버 부스터는 사지 않아도 열린다 —
    //    그때는 passUnlocked 가 비고 passFast(이번 시즌에 패스가 열린 적 있음 — lib/seasonPass getPassState)만 찬다
    passPremium: u.passUnlocked || u.passFast ? 1 : 0,
    // 지난 시즌 기록(봇 시즌 결산이 붙인다) — 시즌 수 · 가장 좋았던 순위(없으면 0)
    seasons: new Set(hist.map((h) => int(h.season))).size,
    seasonBest: ranks.length ? Math.min(...ranks) : 0,
    rank: int(u.xp) > 0 ? int(rank) : 0,
    point: int(u.point),
  };
}

export const statValue = (def, stats) => int(stats?.[def?.stat]);

// 조건을 지금 채웠나 — "le"(순위)는 순위가 있고 목표 이하, 나머지는 목표 이상
export function isUnlocked(def, stats) {
  if (!def) return false;
  const v = statValue(def, stats);
  return def.cmp === "le" ? v > 0 && v <= def.goal : v >= def.goal;
}

// 진행 막대 — 목표가 2 이상인 "이상" 조건만(순위 · 한 번이면 되는 것은 막대 없음). 진행은 목표에서 자른다
export function progressOf(def, stats) {
  if (!def || def.cmp === "le" || !(def.goal > 1)) return { goal: null, progress: null };
  return { goal: def.goal, progress: Math.min(statValue(def, stats), def.goal) };
}

// 희귀도 % — 소수 한 자리(0~100)
export function rarityPct(n, total) {
  const t = int(total);
  if (!t) return 0;
  return Math.min(100, Math.round((int(n) / t) * 1000) / 10);
}

// 📌 희귀도 재료 — 전체 유저(rows: [{ userId, stats }])마다 지금 조건을 채웠거나 깬 기록이 있으면 1명.
//    persisted: Map(key → Set(userId)) — 실사이트가 남긴 깬 기록(값이 내려간 뒤에도 가진 것으로 센다). 유저 목록에 없는 기록(나간 사람)은 세지 않는다
export function rarityCounts(rows, persisted, defs = ACHIEVEMENTS) {
  const list = Array.isArray(rows) ? rows : [];
  const counts = Object.fromEntries(defs.map((a) => [a.key, 0]));
  for (const r of list) {
    for (const a of defs) {
      if (isUnlocked(a, r?.stats) || persisted?.get?.(a.key)?.has?.(r?.userId)) counts[a.key] += 1;
    }
  }
  return { total: list.length, counts };
}

const iso = (d) => {
  if (!d) return null;
  const t = new Date(d);
  return Number.isNaN(t.getTime()) ? null : t.toISOString();
};
const msOf = (d) => {
  const t = d ? new Date(d).getTime() : NaN;
  return Number.isFinite(t) ? t : NaN;
};

// 📌 지금 계정에 남은 깬 기록 — 퇴장 초기화(봇 leaveReset — UserXp 문서를 지우고 다시 들어오면 새 문서)를 넘지 않게.
//    sinceMs: 지금 UserXp 문서가 생긴 시각(_id 시각 — lib/season.js passSince 와 같은 기준). 문서가 없으면 Infinity(남는 기록 없음).
//    · 받은 기록은 늘 남긴다 — 같은 보상을 다시 받지 않게(다시 깨면 "받음"으로 보인다)
//    · 안 받은 기록은 문서가 생긴 뒤 깬 것만 — 나가기 전에 깨고 안 받은 보상은 사라진다(다시 채우면 새로 깬다)
export function recordsSince(records, sinceMs) {
  const since = Number(sinceMs);
  return (Array.isArray(records) ? records : []).filter((r) => {
    if (!r?.key) return false;
    if (r.claimedAt) return true;
    const t = msOf(r.unlockedAt);
    return Number.isFinite(t) && Number.isFinite(since) && t >= since;
  });
}

// 📌 화면에 주는 모양(API 계약 — app/api/xp/achievements GET 의 data).
//    records: 이 사람의 깬 기록(recordsSince 를 거친 것) [{ key, unlockedAt, seenAt, claimedAt, rewardXp, rewardPoint }] · rarity: rarityCounts 결과 · live: 실사이트(기록을 쓰는 곳)
//    · 깬 것 = 기록이 있거나 지금 조건을 채움(소급). 깬 뒤에는 막대를 가득 채워 보인다(기록이 남은 뒤 값이 내려가도)
//    · 숨겨진 업적은 깨기 전까지 이름 "숨겨진 업적" · 설명 · 아이콘 · 목표 · 진행 · 보상을 비운다(희귀도만 보인다)
//    · 희귀도 집계가 없으면(첫 집계 실패) rarity null — 화면은 "—"(0% · 100% 로 보이지 않게)
//    · 받은 보상은 그때 준 값(rewardXp · rewardPoint) — 표를 나중에 바꿔도 받은 기록은 그대로 보인다
//    · claimable 은 테스트 사이트에서도 같은 판정 — 누르면 서버가 LOCAL 로 거절한다(claimLocked)
//    · newly: 실사이트만 — 깬 기록 중 아직 안 본 것(seenAt 없음 · 이미 받은 것은 빼고). 테스트 사이트는 [] (화면이 localStorage 로 센다)
export function buildAchievementView({ stats, records, rarity, live, defs = ACHIEVEMENTS } = {}) {
  const recs = new Map((Array.isArray(records) ? records : []).filter((r) => r?.key).map((r) => [r.key, r]));
  const total = int(rarity?.total);
  const items = defs.map((def) => {
    const rec = recs.get(def.key);
    const unlocked = !!rec?.unlockedAt || isUnlocked(def, stats);
    const claimed = !!rec?.claimedAt;
    const masked = def.hidden && !unlocked;
    const bar = masked ? { goal: null, progress: null } : progressOf(def, stats);
    if (unlocked && bar.goal != null) bar.progress = bar.goal;
    // 희귀도 — 집계가 늦어 내가 깬 것이 0명으로 잡혀 있으면 나를 1명으로 센다
    const n = Math.max(int(rarity?.counts?.[def.key]), unlocked ? 1 : 0);
    const reward = masked
      ? { xp: 0, point: 0 }
      : claimed
        ? { xp: int(rec.rewardXp), point: int(rec.rewardPoint) }
        : { xp: int(def.xp), point: int(def.point) };
    return {
      key: def.key,
      group: def.group,
      title: masked ? HIDDEN_TITLE : def.title,
      desc: masked ? "" : def.desc,
      icon: masked ? "" : def.icon,
      hidden: masked,
      diff: masked ? 0 : diffOf(def.key),
      goal: bar.goal,
      progress: bar.progress,
      unit: masked ? "" : def.unit,
      unlocked,
      unlockedAt: iso(rec?.unlockedAt),
      rarity: total > 0 ? rarityPct(n, Math.max(total, n)) : null,
      reward,
      claimed,
      claimable: unlocked && !claimed && (int(def.xp) > 0 || int(def.point) > 0),
    };
  });
  return {
    total: items.length,
    unlocked: items.filter((i) => i.unlocked).length,
    groups: ACHIEVEMENT_GROUPS.map(({ g, label }) => ({ g, label })),
    items,
    newly: live ? defs.filter((d) => { const r = recs.get(d.key); return !!r?.unlockedAt && !r.seenAt && !r.claimedAt; }).map((d) => d.key) : [],
    claimLocked: !live,
  };
}
