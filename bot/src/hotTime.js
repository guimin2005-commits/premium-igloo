// 📌 핫타임 — 사이트 lib/hotTime.js 와 같은 블록(아래 공용 블록은 글자 그대로 같게). 채팅(features/chatXp.js) · 음성(features/voiceXp.js voiceRate)이 쓴다.
//    2026-10-14 운영자 「유령 펭귄의 초대」: 금 · 토 · 일 2배 / 그 밖의 날 1.5배 — 「기본 XP + 강화 + 음성 등급 가산」에만. 역할 버프 · 채널 · 부스트 · 아이템 효과에는 안 붙는다
// ── 공용 블록 시작 (bot/src/hotTime.js 와 같게) ──
//    📌 2026-11-14 핫타임 일정(관리 › 일정) — 설정의 hotTimes 목록에서 「켜짐 · 기간 안 · 시간대 안」인 첫 줄을 고른다.
//       한 줄 = { id, name, on, from, until(그 시각부터 밖), weekdayMult, weekendMult, time: { from: "21:00", to: "24:00" } | null(하루 종일) }.
//       목록이 없는 옛 문서는 hotTime* 칸 하나를 한 줄로 읽는다(목록이 빈 배열이면 핫타임 없음 — 옛 칸으로 돌아가지 않는다)
export const HOT_TIME_MAX_MULT = 5;
// 금(5) · 토(6) · 일(0) — KST 요일
export const HOT_TIME_WEEKEND = [5, 6, 0];
const HOT_KST = 9 * 3600e3;
const HOT_DAY = 864e5;
const hotMs = (d) => {
  if (d == null || d === "") return NaN;
  const t = new Date(d).getTime();
  return Number.isFinite(t) ? t : NaN;
};
const hotMult = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 1 ? Math.min(HOT_TIME_MAX_MULT, n) : 1;
};
// "21:00" → 1260(분), "24:00" → 1440. 틀린 글자는 NaN
const hotMin = (t) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || ""));
  if (!m) return NaN;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return v >= 0 && v <= 1440 && Number(m[2]) < 60 ? v : NaN;
};
// 시간대 → 하루 안 [시작, 끝) 분 구간들. 하루 종일(null)은 [[0, 1440]], 자정을 넘으면(22:00~02:00) 둘로 나눈다
export const hotTimeSpans = (time) => {
  if (!time) return [[0, 1440]];
  const a = hotMin(time.from);
  const b = hotMin(time.to);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return [[0, 1440]];
  return a < b ? [[a, b]] : [[a, 1440], [0, b]];
};
export function hotTimeEntries(s) {
  const raw = Array.isArray(s?.hotTimes)
    ? s.hotTimes
    : s?.hotTimeFrom || s?.hotTimeOn
    ? [{ id: "legacy", name: s?.hotTimeName, on: s?.hotTimeOn === true, from: s?.hotTimeFrom, until: s?.hotTimeUntil, weekdayMult: s?.hotTimeWeekdayMult, weekendMult: s?.hotTimeWeekendMult, time: null }]
    : [];
  return raw.map((e) => ({
    id: String(e?.id || ""),
    name: String(e?.name || ""),
    on: e?.on === true,
    from: hotMs(e?.from),
    until: hotMs(e?.until),
    weekdayMult: hotMult(e?.weekdayMult ?? 1.5),
    weekendMult: hotMult(e?.weekendMult ?? 2),
    time: e?.time && e.time.from && e.time.to ? { from: String(e.time.from), to: String(e.time.to) } : null,
  }));
}
// 지금 핫타임 — { on, mult, weekend, name, from, until, windowFrom, windowUntil, entry }. 걸린 줄이 없으면 on false · mult 1.
//    시간대가 있으면 windowFrom · windowUntil 은 오늘 그 시간대(기간 끝을 넘지 않게) — 레벨 화면 띠의 남은 시간 · 진행 줄
export function hotTimeState(s, now = Date.now()) {
  const kst = now + HOT_KST;
  const minute = Math.floor((((kst % HOT_DAY) + HOT_DAY) % HOT_DAY) / 60000);
  const dayStart = now - (((kst % HOT_DAY) + HOT_DAY) % HOT_DAY);
  const weekend = HOT_TIME_WEEKEND.includes(new Date(kst).getUTCDay());
  for (const e of hotTimeEntries(s)) {
    if (!e.on || !Number.isFinite(e.from) || !Number.isFinite(e.until) || e.from >= e.until || now < e.from || now >= e.until) continue;
    const span = hotTimeSpans(e.time).find(([a, b]) => minute >= a && minute < b);
    if (!span) continue;
    const mult = weekend ? e.weekendMult : e.weekdayMult;
    if (mult <= 1) continue;
    return {
      on: true,
      mult,
      weekend,
      name: e.name,
      from: e.from,
      until: e.until,
      windowFrom: e.time ? Math.max(e.from, dayStart + span[0] * 60000) : null,
      windowUntil: e.time ? Math.min(e.until, dayStart + span[1] * 60000) : null,
      entry: e,
    };
  }
  return { on: false, mult: 1, weekend, name: "", from: null, until: null, windowFrom: null, windowUntil: null, entry: null };
}
export const hotTimeMult = (s, now = Date.now()) => hotTimeState(s, now).mult;
// ── 공용 블록 끝 ──
