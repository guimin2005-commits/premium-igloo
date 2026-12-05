import { parseBracketSections } from "../components/BracketView";

/* 📌 끝난 대회의 순위 — 대진표 결승에서 1 · 2위, 패자조 마지막 경기 진 팀이 3위(결승에 올라간 팀과 이어질 때만).
   관리자가 적은 우승(tournamentWinner)이 대진표와 다르면 그 이름만 쓴다(2 · 3위는 대진표 기준이라 섞지 않는다). */
export type Podium = { first: string; second: string; third: string };

const lastMatch = (sec: { rounds: { matches: { a: string; b: string; winner: string }[] }[] }) => {
  const rs = sec.rounds.filter((r) => r.matches.length);
  const r = rs[rs.length - 1];
  return r ? r.matches[r.matches.length - 1] : null;
};
const loserOf = (m: { a: string; b: string; winner: string } | null) => (!m?.winner ? "" : m.winner === m.a ? m.b : m.winner === m.b ? m.a : "");

export const podiumOf = (post: any): Podium | null => {
  const secs = parseBracketSections(post?.tournamentBracket || "");
  const fin = secs.find((s) => s.key === "F") || secs[secs.length - 1];
  const m = fin ? lastMatch(fin) : null;
  const first = m?.winner || "";
  const second = loserOf(m);
  const L = secs.find((s) => s.key === "L");
  const lm = L && L !== fin ? lastMatch(L) : null;
  const third = lm && lm.winner && lm.winner === second ? loserOf(lm) : "";
  const manual = String(post?.tournamentWinner || "").trim();
  if (manual && manual !== first) return { first: manual, second: "", third: "" };
  return first ? { first, second, third } : null;
};

// 「2026.07.18 ~ 2026.07.26」 → 「2026.07.18 – 07.26」(같은 해면 뒤 연도를 뺀다 · 세 칸 카드에서 안 잘리게)
export const shortPeriod = (s: string) => {
  const m = String(s || "").trim().match(/^(\d{4})[.-](\d{2})[.-](\d{2})\s*~\s*(?:(\d{4})[.-])?(\d{2})[.-](\d{2})$/);
  if (!m) return s;
  return `${m[1]}.${m[2]}.${m[3]} – ${m[4] && m[4] !== m[1] ? `${m[4]}.` : ""}${m[5]}.${m[6]}`;
};
