// 📌 서포터즈 서버 일정(2026-11-10) — 검증 · 공개 모양 · 달 / 예정 조회를 한 곳에 둔다.
//    유저 화면(/api/supporters/schedule)과 관리(/api/admin/supporters/schedule)가 같은 계산을 쓴다. 시험: scripts/test-supporter-schedule-db.mjs
//    ⚠️ 서버 전용(모델을 import 한다) — 화면 컴포넌트에서 import 하지 말 것
import SupporterSchedule from "@/models/SupporterSchedule";
import { isMonthKey, monthKeyKST, shiftMonthKey } from "@/lib/supporters";
import { kstDateKey } from "@/lib/kst";

// 종류 — 이 순서 그대로 (화면 칩 · 관리 선택 순서)
export const SCHEDULE_KINDS = [
  { key: "sup", label: "서포터즈", color: "#3f83b8" },
  { key: "ev", label: "이벤트", color: "#e91e3f" },
  { key: "hot", label: "핫타임", color: "#e8890c" },
  { key: "srv", label: "서버", color: "#131313" },
];
export const SCHEDULE_KIND_KEYS = SCHEDULE_KINDS.map((k) => k.key);

export const TITLE_MAX = 40;
export const MEMO_MAX = 80;
export const SPAN_MAX_DAYS = 62;   // 시작일 ~ 끝날 (두 날 포함) 최대 일수
export const MONTH_RANGE = 24;     // 유저 화면이 볼 수 있는 달 — 이번 달 앞뒤 24개월
export const UPCOMING_MAX = 12;

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY_MS = 86400000;

// 실제로 있는 날인지 — "2026-02-30" 같은 글자는 거른다
export const isDayKey = (s) => {
  const m = typeof s === "string" ? s.match(DAY_RE) : null;
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
};
const dayIndex = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};
// 두 날 포함 일수 — 같은 날이면 1
export const spanDays = (start, end) => dayIndex(end) - dayIndex(start) + 1;

export const isTime = (s) => s === "" || (typeof s === "string" && TIME_RE.test(s));

// 오늘(KST) "YYYY-MM-DD"
export const todayKST = (now = new Date()) => kstDateKey(now);

// 달의 첫날 · 말일 "YYYY-MM-DD"
export const monthBounds = (month) => {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { first: `${month}-01`, last: `${month}-${String(last).padStart(2, "0")}` };
};

// 유저 화면이 받는 달 — 형식이 맞고 이번 달 앞뒤 24개월 안. 아니면 null
export const monthInRange = (month, now = new Date()) => {
  if (!isMonthKey(month)) return null;
  const cur = monthKeyKST(now);
  return month >= shiftMonthKey(cur, -MONTH_RANGE) && month <= shiftMonthKey(cur, MONTH_RANGE) ? month : null;
};

// 글자 수는 보이는 글자(코드 포인트)로 센다
const len = (s) => Array.from(s).length;
const text = (v) => (typeof v === "string" ? v.trim() : v == null ? "" : null);

// ── 검증 — 통과하면 { ok:true, value }, 아니면 { ok:false, error } ──
//    end 를 비워 보내면 하루짜리(start 와 같은 날)로 본다
export function validateSchedule(input = {}) {
  const fail = (error) => ({ ok: false, error });
  const title = text(input.title);
  if (!title || len(title) > TITLE_MAX) return fail(`제목은 1~${TITLE_MAX}자로 적어 주세요.`);
  if (!SCHEDULE_KIND_KEYS.includes(input.kind)) return fail("종류를 확인해 주세요.");
  const start = text(input.start);
  if (!isDayKey(start)) return fail("시작일을 확인해 주세요.");
  const endRaw = text(input.end);
  const end = endRaw === "" ? start : endRaw;
  if (!isDayKey(end)) return fail("종료일을 확인해 주세요.");
  if (end < start) return fail("종료일이 시작일보다 빠릅니다.");
  if (spanDays(start, end) > SPAN_MAX_DAYS) return fail(`기간은 ${SPAN_MAX_DAYS}일까지입니다.`);
  const time = text(input.time);
  if (time === null || !isTime(time)) return fail("시각을 확인해 주세요.");
  const memo = text(input.memo);
  if (memo === null || len(memo) > MEMO_MAX) return fail(`메모는 ${MEMO_MAX}자까지입니다.`);
  return { ok: true, value: { title, kind: input.kind, start, end, time, memo } };
}

// 수정 — 보낸 칸만 기존 값 위에 덮어 다시 검증한다(칸을 빼고 보내도 그 칸은 그대로)
export function mergeSchedule(existing, input = {}) {
  const out = {};
  for (const k of ["title", "kind", "start", "end", "time", "memo"]) out[k] = input[k] !== undefined ? input[k] : existing?.[k];
  return validateSchedule(out);
}

export const publicSchedule = (d) => ({
  id: String(d._id),
  title: d.title || "",
  kind: d.kind,
  start: d.start,
  end: d.end,
  time: d.time || "",
  memo: d.memo || "",
});
export const adminSchedule = (d) => ({ ...publicSchedule(d), createdBy: d.createdBy || "", updatedAt: d.updatedAt || null });

// 시작일 → 시각("" 종일이 먼저) → 적은 순
const ORDER = { start: 1, time: 1, _id: 1 };

// 그 달에 걸친 일정 — 앞달에서 시작해 이 달로 넘어온 것 · 다음 달로 넘어가는 것도 함께
export async function listMonthSchedules(month) {
  const { first, last } = monthBounds(month);
  return SupporterSchedule.find({ start: { $lte: last }, end: { $gte: first } }).sort(ORDER).lean();
}

// 예정 — 아직 안 끝난 일정(진행 중 포함) 가까운 순, 최대 12개
export async function listUpcomingSchedules(today, limit = UPCOMING_MAX) {
  return SupporterSchedule.find({ end: { $gte: today } }).sort(ORDER).limit(limit).lean();
}

// 유저 화면 한 벌 — { month, today, items, upcoming }
export async function scheduleView(month, now = new Date()) {
  const today = todayKST(now);
  const [items, upcoming] = await Promise.all([listMonthSchedules(month), listUpcomingSchedules(today)]);
  return { month, today, items: items.map(publicSchedule), upcoming: upcoming.map(publicSchedule) };
}
