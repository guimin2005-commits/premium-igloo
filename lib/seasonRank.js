import UserXp from "@/models/UserXp";
import Payout from "@/models/Payout";
import { currentSeason, seasonByNumber } from "@/lib/season";

// 📌 끝난 시즌의 랭킹(2026-12-26 운영자 "랭킹에서 이전 시즌들 랭킹 볼 수 있으면 좋긴 할 듯" → 2027-01-01 "지난 시즌 랭킹 볼 수 있던 기능 어디감?")
//    봇이 시즌이 끝난 순간 적어 둔 값만 읽는다(bot features/seasonSettle — UserXp.seasonHistory · 초기화 기록 Payout). 다시 계산하지 않아 나중에도 그대로다.
//      all    현재 — 종료 순간의 XP 순위(rank). XP 는 「시즌 N 초기화」 기록에 남은 값
//      total  누적(seasonXp · seasonRank)   voice 음성 시간(voiceSec)   attend 출석(attendDays)
//    이번 달 · 연속 출석은 끝난 시즌에 없다. 시즌 1 은 레벨을 공개하기 전이라 기록이 없다
export const PAST_FROM_SEASON = 2;
export const PAST_PERIODS = ["all", "total", "voice", "attend"];
/** 볼 수 있는 끝난 시즌인지 — 아니면 0 */
export const pastSeasonOf = (v) => {
  const n = Math.floor(Number(v) || 0);
  return n >= PAST_FROM_SEASON && n < currentSeason().number && seasonByNumber(n) ? n : 0;
};

const TTL = 5 * 60 * 1000; // 값은 안 바뀐다 — 이름(서버 별명)만 새로
const cache = new Map(); // season → { at, people }
async function peopleOf(season) {
  const hit = cache.get(season);
  if (hit && Date.now() - hit.at < TTL) return hit.people;
  const [docs, resets] = await Promise.all([
    UserXp.find({ "seasonHistory.season": season }, { userId: 1, displayName: 1, username: 1, seasonHistory: { $elemMatch: { season } } }).lean(),
    Payout.find({ kind: "reset", by: "bot", reason: `시즌 ${season} 초기화` }, { userId: 1, amount: 1 }).lean(),
  ]);
  const xpOf = new Map(resets.map((r) => [r.userId, Math.abs(Number(r.amount) || 0)]));
  const people = docs
    .map((d) => ({ userId: d.userId, name: d.displayName || d.username || "", h: d.seasonHistory?.[0], xp: xpOf.get(d.userId) || 0 }))
    .filter((p) => p.h);
  if (people.length) cache.set(season, { at: Date.now(), people });
  return people;
}

const byValue = (get) => (a, b) => get(b) - get(a) || (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0);
/** 그 시즌 순위표 — { rows: [{ rank, userId, name, level, xp | voiceSeconds | days }], members } */
export async function pastBoard(season, period) {
  const people = await peopleOf(season);
  const members = people.reduce((m, p) => Math.max(m, Number(p.h.total) || 0), 0);
  const base = (p) => ({ userId: p.userId, name: p.name, level: Number(p.h.level) || 0 });
  const n = (v) => Math.max(0, Number(v) || 0);
  let rows;
  if (period === "total") rows = people.filter((p) => n(p.h.seasonRank) > 0).sort((a, b) => a.h.seasonRank - b.h.seasonRank).map((p) => ({ ...base(p), rank: p.h.seasonRank, xp: n(p.h.seasonXp) }));
  else if (period === "voice") rows = people.filter((p) => n(p.h.voiceSec) > 0).sort(byValue((p) => n(p.h.voiceSec))).map((p, i) => ({ ...base(p), rank: i + 1, voiceSeconds: n(p.h.voiceSec) }));
  else if (period === "attend") rows = people.filter((p) => n(p.h.attendDays) > 0).sort(byValue((p) => n(p.h.attendDays))).map((p, i) => ({ ...base(p), rank: i + 1, days: n(p.h.attendDays) }));
  else rows = people.filter((p) => n(p.h.rank) > 0).sort((a, b) => a.h.rank - b.h.rank).map((p) => ({ ...base(p), rank: p.h.rank, xp: p.xp }));
  return { rows, members };
}
