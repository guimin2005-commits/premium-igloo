// 📌 2026-12-05 서포터즈 평가표(운영자 "실제로 만들어봐" — 문서 「서포터즈 평가표」 https://claude.ai/artifact/Wsc1SpDwdnzmHGdafAMAKj)
//    기본 100점 = 활동량 60(채팅 30 + 음성 30, 자동) + 기여 20(유저 응대 10 · 행사 참여 10) + 태도 20(공지 확인 10 자동 · 매너 10)
//    📌 같은 날 운영자 "신고는 가산점으로 — 기본 점수에 있으면 누군가를 꼭 신고해야 하잖아" · "+-도 해서 좀 더 넓은 폭으로"
//       → 신고와 피드백은 기본 점수에서 빼 가감점으로(처리 완료 건당 +2, 최대 +10) · 빈 10점은 활동량에(운영자 고름) ·
//         운영자 가감 −20~+20(사유 칸) · 제재 감점(경고 −10 · 타임아웃 −20). 총점 = 기본 + 가감, 0~100
//    점수 → 등급(S~D) → 그 등급의 XP · 빙옥. 등급표는 관리 › 서포터즈 › 설정(Setting key "supporterGrades")에서 고친다.
//    관리 화면(고치는 동안 미리 계산)과 저장 라우트(서버가 다시 계산해 굳힘)가 같은 함수를 쓴다 — 모델 · DB 없이 숫자만 받는다.

export const ACT_MAX = 30; // 채팅 · 음성 각각
export const ACT_PER_GOAL = 24; // 목표 100% = 24점, 125% 이상 = 30점
export const MANNER_MAX = 10;
export const PENALTY = { warn: 10, timeout: 20 };
export const REPORT_PER = 2; // 신고와 피드백 처리 완료 건당 가산
export const REPORT_MAX = 10;
export const ADJUST_MAX = 20; // 운영자 가감 −20 ~ +20
export const ADJUST_NOTE_MAX = 200;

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

// 운영자가 고르는 값 — 빠지거나 이상하면 기본값(보통 · 없음 · 매너 만점 · 한 달 내내 · 가감 0)
export function normInputs(raw, monthDays) {
  const r = raw && typeof raw === "object" ? raw : {};
  const care = CARE_LEVELS.some((c) => c.v === r.care) ? r.care : "normal";
  const events = clamp(int(r.events, 0), 0, 2);
  const manner = r.manner === "" || r.manner == null ? MANNER_MAX : clamp(int(r.manner, MANNER_MAX), 0, MANNER_MAX);
  const activeDays = r.activeDays === "" || r.activeDays == null ? monthDays : clamp(int(r.activeDays, monthDays), 1, monthDays);
  const adjust = r.adjust === "" || r.adjust == null ? 0 : clamp(int(r.adjust, 0), -ADJUST_MAX, ADJUST_MAX);
  const adjustNote = typeof r.adjustNote === "string" ? r.adjustNote.trim().slice(0, ADJUST_NOTE_MAX) : "";
  return { care, events, manner, activeDays, adjust, adjustNote };
}

// 활동 일수만큼 줄인 목표(휴가 · 중간 합류) — 올림
export const scaledGoal = (goal, activeDays, monthDays) =>
  goal > 0 ? Math.ceil((goal * clamp(activeDays, 1, monthDays)) / monthDays) : 0;

// 채팅 · 음성 한 칸 — 목표가 없으면 만점(재지 않는 항목)
export const activityPts = (value, goal) => (goal > 0 ? Math.min(ACT_MAX, Math.floor((Math.max(0, value) * ACT_PER_GOAL) / goal)) : ACT_MAX);
export const reportPts = (n) => Math.min(REPORT_MAX, Math.max(0, n) * REPORT_PER);
export const noticePts = (acked, total) => {
  if (!(total > 0)) return 10; // 그 달 공지가 없으면 만점
  const r = acked / total;
  return r >= 1 ? 10 : r >= 0.8 ? 7 : r >= 0.5 ? 4 : 0;
};

// 점수 한 벌.
//    act { chatCount, voiceMin } · goals { chat, voiceMin } · auto { reportsDone, noticeAcked, noticeTotal, warns, timeouts, removed } · inputs(normInputs 꼴)
//    → { goal: { chat, voiceMin }(줄인 목표), items: { chat, voice, care, event, notice, manner }(기본), base(기본 합 0~100),
//        report(+0~10) · adjust(−20~+20) · penalty(제재, 양수로 빼는 값), total(0~100), removed }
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
    care: CARE_LEVELS.find((c) => c.v === inp.care).pts,
    event: EVENT_LEVELS.find((e) => e.v === inp.events).pts,
    notice: noticePts(int(a.noticeAcked), int(a.noticeTotal)),
    manner: inp.manner,
  };
  const base = Object.values(items).reduce((s, v) => s + v, 0);
  const report = reportPts(int(a.reportsDone));
  const adjust = inp.adjust;
  const penalty = int(a.warns) * PENALTY.warn + int(a.timeouts) * PENALTY.timeout;
  return { goal, items, base, report, adjust, penalty, total: clamp(base + report + adjust - penalty, 0, 100), removed: !!a.removed };
}

// 📌 2026-12-05 서포터즈 본인 화면(/supporters 평가 탭 영수증)에 내려 줄 점수 내역 — 저장 스냅샷(SupporterEval.scores)에서만 만든다.
//    운영자 "점수도 보여 줘". 운영자 가감 사유도 보인다. 스냅샷 없는 줄(평가표 전)은 null
//    (12/5 첫 판 스냅샷은 신고가 items.report 에 있고 base · report · adjust 가 없다 → 가산으로 읽는다)
const BASE_KEYS = ["chat", "voice", "care", "event", "notice", "manner"];
export function sheetOf(e) {
  const s = e?.scores;
  if (!s || typeof s !== "object" || !s.items) return null;
  const it = s.items;
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return {
    activeDays: s.inputs?.activeDays ?? null,
    monthDays: daysInMonth(e.month),
    chat: { value: n(e.chatCount), goal: n(s.goal?.chat), pts: n(it.chat) },
    voice: { value: n(e.voiceMin), goal: n(s.goal?.voiceMin), pts: n(it.voice) },
    care: { level: String(s.inputs?.care || "normal"), pts: n(it.care) },
    event: { n: n(s.inputs?.events), pts: n(it.event) },
    notice: { acked: n(s.auto?.noticeAcked), total: n(s.auto?.noticeTotal), pts: n(it.notice) },
    manner: { pts: n(it.manner) },
    base: typeof s.base === "number" ? s.base : BASE_KEYS.reduce((t, k) => t + n(it[k]), 0),
    report: { n: n(s.auto?.reportsDone), pts: typeof s.report === "number" ? s.report : n(it.report) },
    adjust: { pts: n(s.adjust), note: String(s.inputs?.adjustNote || "") },
    sanction: { warns: n(s.auto?.warns), timeouts: n(s.auto?.timeouts), removed: !!s.removed, pts: n(s.penalty) },
    total: typeof s.total === "number" ? s.total : null,
  };
}

// 점수 → 등급 줄. 추방 · 차단된 달은 평가 없이 해제라 D
export function gradeOf(total, grades, removed = false) {
  const list = Array.isArray(grades) && grades.length ? grades : DEFAULT_GRADES;
  if (removed) return list[list.length - 1];
  return list.find((g) => total >= g.min) || list[list.length - 1];
}
