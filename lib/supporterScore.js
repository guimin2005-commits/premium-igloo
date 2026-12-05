// 📌 2026-12-05 서포터즈 평가표(운영자 "실제로 만들어봐" — 문서 「서포터즈 평가표」 https://claude.ai/artifact/Wsc1SpDwdnzmHGdafAMAKj)
//    100점 만점 = 활동량 50(채팅 25 + 음성 25, 자동) + 기여 30(신고와 피드백 10 자동 · 유저 응대 10 · 행사 참여 10) + 태도 20(공지 확인 10 자동 · 매너 10) − 제재 감점(자동)
//    점수 → 등급(S~D) → 그 등급의 XP · 빙옥. 등급표는 관리 › 서포터즈 › 설정(Setting key "supporterGrades")에서 고친다.
//    관리 화면(고치는 동안 미리 계산)과 저장 라우트(서버가 다시 계산해 굳힘)가 같은 함수를 쓴다 — 모델 · DB 없이 숫자만 받는다.

export const ACT_MAX = 25; // 채팅 · 음성 각각
export const ACT_PER_GOAL = 20; // 목표 100% = 20점, 125% 이상 = 25점
export const MANNER_MAX = 10;
export const PENALTY = { warn: 10, timeout: 20 };

// 유저 응대 — 운영자 판단 세 칸
export const CARE_LEVELS = [
  { v: "good", l: "우수", pts: 10 },
  { v: "normal", l: "보통", pts: 5 },
  { v: "none", l: "없음", pts: 0 },
];
// 행사 참여 — 서버 일정에 올린 행사에 몇 번 나왔는지(운영자가 고른다)
export const EVENT_LEVELS = [
  { v: 2, l: "2회 이상", pts: 10 },
  { v: 1, l: "1회", pts: 5 },
  { v: 0, l: "없음", pts: 0 },
];

export const GRADE_KEYS = ["S", "A", "B", "C", "D"];
// 기본 등급표 — B 의 XP 는 2026-12 기준 월 기본 XP(100,000)와 같다
export const DEFAULT_GRADES = [
  { grade: "S", min: 90, xp: 150000, point: 30 },
  { grade: "A", min: 75, xp: 120000, point: 20 },
  { grade: "B", min: 60, xp: 100000, point: 10 },
  { grade: "C", min: 40, xp: 50000, point: 0 },
  { grade: "D", min: 0, xp: 0, point: 0 },
];
export const GRADE_NUM_MAX = 1_000_000_000_000;

const int = (v, def = 0) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : def;
};
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// 등급표 검사 — 다섯 줄(S~D 차례) · 최소 점수는 위로 갈수록 크게(D 는 0 고정) · XP · 빙옥은 0 이상 정수.
//    맞으면 { grades }, 틀리면 { error }(어느 줄인지 글로)
export function checkGrades(raw) {
  if (!Array.isArray(raw) || raw.length !== GRADE_KEYS.length) return { error: "등급표는 S부터 D까지 다섯 줄입니다." };
  const byKey = new Map(raw.map((r) => [String(r?.grade || ""), r]));
  const grades = [];
  for (const g of GRADE_KEYS) {
    const r = byKey.get(g);
    if (!r) return { error: `${g} 등급 줄이 없습니다.` };
    const min = g === "D" ? 0 : Number(r.min);
    const xp = Number(r.xp);
    const point = Number(r.point);
    if (!Number.isInteger(min) || min < 0 || min > 100) return { error: `${g} 등급 최소 점수는 0~100 사이 정수로 적어 주세요.` };
    if (!Number.isInteger(xp) || xp < 0 || xp > GRADE_NUM_MAX) return { error: `${g} 등급 XP는 0 이상 정수로 적어 주세요.` };
    if (!Number.isInteger(point) || point < 0 || point > GRADE_NUM_MAX) return { error: `${g} 등급 빙옥은 0 이상 정수로 적어 주세요.` };
    grades.push({ grade: g, min, xp, point });
  }
  for (let i = 1; i < grades.length; i++) {
    if (grades[i].min >= grades[i - 1].min) {
      return { error: `${grades[i - 1].grade} 등급 최소 점수가 ${grades[i].grade} 등급보다 커야 합니다.` };
    }
  }
  return { grades };
}

// 읽을 때 — 저장값이 깨졌으면 기본 등급표
export const normGrades = (raw) => checkGrades(raw).grades || DEFAULT_GRADES.map((g) => ({ ...g }));

// 그 달 날 수(KST 달력)
export const daysInMonth = (monthKey) => {
  const [y, m] = String(monthKey || "").split("-").map(Number);
  return y && m ? new Date(Date.UTC(y, m, 0)).getUTCDate() : 30;
};

// 운영자가 고르는 값 — 빠지거나 이상하면 기본값(보통 · 없음 · 매너 만점 · 한 달 내내)
export function normInputs(raw, monthDays) {
  const r = raw && typeof raw === "object" ? raw : {};
  const care = CARE_LEVELS.some((c) => c.v === r.care) ? r.care : "normal";
  const events = clamp(int(r.events, 0), 0, 2);
  const manner = r.manner === "" || r.manner == null ? MANNER_MAX : clamp(int(r.manner, MANNER_MAX), 0, MANNER_MAX);
  const activeDays = r.activeDays === "" || r.activeDays == null ? monthDays : clamp(int(r.activeDays, monthDays), 1, monthDays);
  return { care, events, manner, activeDays };
}

// 활동 일수만큼 줄인 목표(휴가 · 중간 합류) — 올림
export const scaledGoal = (goal, activeDays, monthDays) =>
  goal > 0 ? Math.ceil((goal * clamp(activeDays, 1, monthDays)) / monthDays) : 0;

// 채팅 · 음성 한 칸 — 목표가 없으면 만점(재지 않는 항목)
export const activityPts = (value, goal) => (goal > 0 ? Math.min(ACT_MAX, Math.floor((Math.max(0, value) * ACT_PER_GOAL) / goal)) : ACT_MAX);
export const reportPts = (n) => (n >= 3 ? 10 : n >= 1 ? 5 : 0);
export const noticePts = (acked, total) => {
  if (!(total > 0)) return 10; // 그 달 공지가 없으면 만점
  const r = acked / total;
  return r >= 1 ? 10 : r >= 0.8 ? 7 : r >= 0.5 ? 4 : 0;
};

// 점수 한 벌.
//    act { chatCount, voiceMin } · goals { chat, voiceMin } · auto { reportsDone, noticeAcked, noticeTotal, warns, timeouts, removed } · inputs(normInputs 꼴)
//    → { goal: { chat, voiceMin }(줄인 목표), items: { chat, voice, report, care, event, notice, manner }, penalty, total, removed }
export function scoreOf({ act, goals, auto, inputs, monthDays }) {
  const days = monthDays || 30;
  const inp = normInputs(inputs, days);
  const a = auto || {};
  const goal = {
    chat: scaledGoal(int(goals?.chat), inp.activeDays, days),
    voiceMin: scaledGoal(int(goals?.voiceMin), inp.activeDays, days),
  };
  const items = {
    chat: activityPts(int(act?.chatCount), goal.chat),
    voice: activityPts(int(act?.voiceMin), goal.voiceMin),
    report: reportPts(int(a.reportsDone)),
    care: CARE_LEVELS.find((c) => c.v === inp.care).pts,
    event: EVENT_LEVELS.find((e) => e.v === inp.events).pts,
    notice: noticePts(int(a.noticeAcked), int(a.noticeTotal)),
    manner: inp.manner,
  };
  const penalty = int(a.warns) * PENALTY.warn + int(a.timeouts) * PENALTY.timeout;
  const sum = Object.values(items).reduce((s, v) => s + v, 0);
  return { goal, items, penalty, total: clamp(sum - penalty, 0, 100), removed: !!a.removed };
}

// 점수 → 등급 줄. 추방 · 차단된 달은 평가 없이 해제라 D
export function gradeOf(total, grades, removed = false) {
  const list = Array.isArray(grades) && grades.length ? grades : DEFAULT_GRADES;
  if (removed) return list[list.length - 1];
  return list.find((g) => total >= g.min) || list[list.length - 1];
}
