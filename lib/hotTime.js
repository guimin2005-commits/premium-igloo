// 📌 핫타임 — 기간 안에는 채팅 · 음성의 「기본 XP + 강화(+ 음성 등급 가산)」에 배수를 곱한다(봇 bot/src/hotTime.js 와 같은 블록 — 아래 공용 블록은 글자 그대로 같게).
//    2026-10-14 운영자 「유령 펭귄의 초대」(할로윈 핫타임, 10/16 ~ 10/31): 금 · 토 · 일 2배 / 그 밖의 날 1.5배.
//    역할 버프 · 채널 부스트 · 기간제 부스트 · 아이템 효과에는 붙지 않는다(아이템 % 효과도 배수를 곱하기 전 기본 XP 에 붙는다).
//    날짜 · 요일은 KST. 설정은 BotSetting.hotTime*(관리 › 레벨 설정 「핫타임」) — 기간은 [hotTimeFrom, hotTimeUntil)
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

// 📌 사이트만(봇에 없음) — 레벨 화면 핫타임 진행도 창(app/level/HotTime.js · /api/xp/hot-time). 2026-10-25 운영자 "클릭하면 핫타임 이벤트 진행도가 보이게"
//    📌 2026-11-14 일정 — 설정 문서 대신 핫타임 한 줄(hotTimeEntries 의 줄 · hotTimeState().entry)을 받는다. 기간에 걸친 날(KST)마다 그날 배수, 92일까지만
const KST_MS = 9 * 3600e3;
const DAY_MS = 864e5;
export const hotTimeMults = (e) => ({ weekday: hotMult(e?.weekdayMult), weekend: hotMult(e?.weekendMult) });
export function hotTimeDays(e) {
  const from = hotMs(e?.from);
  const until = hotMs(e?.until);
  if (!Number.isFinite(from) || !Number.isFinite(until) || from >= until) return [];
  const m = hotTimeMults(e);
  const first = Math.floor((from + KST_MS) / DAY_MS);
  const last = Math.floor((until - 1 + KST_MS) / DAY_MS); // 끝 시각은 기간 밖 — 자정에 끝나면 그 전날까지
  const out = [];
  for (let n = first; n <= last && out.length < 92; n++) {
    const t = new Date(n * DAY_MS); // KST 날짜를 UTC 칸으로 읽는다
    const wd = t.getUTCDay();
    out.push({ ymd: t.toISOString().slice(0, 10), m: t.getUTCMonth() + 1, d: t.getUTCDate(), wd, mult: HOT_TIME_WEEKEND.includes(wd) ? m.weekend : m.weekday });
  }
  return out;
}

// 📌 2026-12-05 핫타임 예고 — 운영자 "기간이 예정되어 있거나 진행 중인 기간에는 그냥 배너 띄우도록" — 레벨 화면 띠 · 진행도 창(사이트만, 봇은 배수만 쓴다)
//    live: 지금 시간대 안(hotTimeState) · wait: 기간 안인데 시간대 밖 · soon: 기간 전 · none: 켜진 줄 중 끝나지 않은 게 없음.
//    wait · soon 은 다음 시간대 시작(next)과 그 시간대 배수(mult — 배수 1 인 날은 건너뜀). 고르는 순서: live → wait → 가장 가까운 soon
function hotNextWindow(e, now) {
  const m = hotTimeMults(e);
  const spans = hotTimeSpans(e.time).slice().sort((a, b) => a[0] - b[0]);
  const last = Math.floor((e.until - 1 + KST_MS) / DAY_MS);
  for (let day = Math.floor((Math.max(now, e.from) + KST_MS) / DAY_MS); day <= last; day++) {
    const mult = HOT_TIME_WEEKEND.includes(new Date(day * DAY_MS).getUTCDay()) ? m.weekend : m.weekday;
    if (mult <= 1) continue;
    const dayStart = day * DAY_MS - KST_MS;
    for (const [a, b] of spans) {
      const ws = Math.max(e.from, dayStart + a * 60000), we = Math.min(e.until, dayStart + b * 60000);
      if (we > ws && ws > now) return { at: ws, mult };
    }
  }
  return null;
}
export function hotTimeOutlook(s, now = Date.now()) {
  const live = hotTimeState(s, now);
  if (live.on) return { state: "live", entry: live.entry, name: live.name, mult: live.mult, weekend: live.weekend, from: live.from, until: live.until, windowFrom: live.windowFrom, windowUntil: live.windowUntil, next: null };
  let best = null;
  for (const e of hotTimeEntries(s)) {
    if (!e.on || !Number.isFinite(e.from) || !Number.isFinite(e.until) || e.from >= e.until || now >= e.until) continue;
    const n = hotNextWindow(e, now);
    if (!n) continue;
    const state = now >= e.from ? "wait" : "soon";
    const better = !best || (state === "wait" && best.state === "soon") || (state === best.state && n.at < best.next);
    if (better) best = { state, entry: e, name: e.name, mult: n.mult, weekend: false, from: e.from, until: e.until, windowFrom: null, windowUntil: null, next: n.at };
  }
  return best || { state: "none", entry: null, name: "", mult: 1, weekend: false, from: null, until: null, windowFrom: null, windowUntil: null, next: null };
}

// 📌 2026-11-14 겹침 — 두 줄의 기간이 겹치고 시간대도 겹치면 true(기간이 없는 줄은 안 겹친다). 관리 화면 · 저장 API 가 같이 쓴다
export function hotTimeOverlap(a, b) {
  const af = hotMs(a?.from), au = hotMs(a?.until), bf = hotMs(b?.from), bu = hotMs(b?.until);
  if (![af, au, bf, bu].every(Number.isFinite) || af >= bu || bf >= au) return false;
  const sa = hotTimeSpans(a?.time || null), sb = hotTimeSpans(b?.time || null);
  return sa.some(([x1, x2]) => sb.some(([y1, y2]) => x1 < y2 && y1 < x2));
}
// KST 날짜 글자 ↔ 기간 시각 — 시작일 0시, 끝나는 날 다음 날 0시(그 시각부터 밖)
export const hotDayStart = (day) => (/^\d{4}-\d{2}-\d{2}$/.test(String(day || "")) ? new Date(`${day}T00:00:00+09:00`).toISOString() : null);
export const hotDayEnd = (day) => { const s = hotDayStart(day); return s ? new Date(new Date(s).getTime() + DAY_MS).toISOString() : null; };
export const hotDayOf = (t, end = false) => { const n = hotMs(t); return Number.isFinite(n) ? new Date(n - (end ? 1 : 0) + KST_MS).toISOString().slice(0, 10) : ""; };
