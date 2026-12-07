// 📌 2026-12-07 구인 지원서 생년월일(운영자 "'나이만' 이라는 부분이 애매해서 생년월일 선택 방식으로")
//    화면(app/recruit/[id]) · 서버(app/api/recruit) · 지원자 카드(app/recruit?admin=1)가 같이 쓴다. 나이는 한국 날짜 기준 만 나이
export const MIN_AGE = 19;
export const MAX_AGE = 70; // 고르기 목록 끝(올해 - 70년)

const pad = (n) => String(n).padStart(2, "0");

export function kstToday(now = Date.now()) {
  const d = new Date(now + 9 * 3600e3);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}

export const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

// "YYYY-MM-DD" → { y, m, d } | null(없는 날짜도 null)
export function parseBirth(s) {
  const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
  if (!r) return null;
  const y = +r[1], m = +r[2], d = +r[3];
  if (m < 1 || m > 12 || d < 1 || d > daysIn(y, m)) return null;
  return { y, m, d };
}

export const birthKey = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

export function manAge(b, now = Date.now()) {
  const t = kstToday(now);
  return t.y - b.y - (t.m < b.m || (t.m === b.m && t.d < b.d) ? 1 : 0);
}

// 보이는 글 「2001.05.03」
export function birthText(s) {
  const b = parseBirth(s);
  return b ? `${b.y}.${pad(b.m)}.${pad(b.d)}` : "";
}
