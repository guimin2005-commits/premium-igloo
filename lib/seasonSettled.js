import SeasonResult from "@/models/SeasonResult";
import { SEASONS, seasonEndMs } from "@/lib/season";

// 📌 끝났는데 아직 결산하지 않은 시즌 — 없으면 null. 봇(bot/src/features/seasonSettle.js)이 시즌이 끝나고 5분 안에 그 순간의 레벨로 등급 테두리 · 지난 시즌 기록을 적는다.
//    그 전에 전체 XP 를 초기화하면 모두 Lv.1 로 결산되고 되살릴 수 없다 → 전체 초기화(app/api/xp/grant mode reset)가 이걸로 막는다.
//    시즌 1 은 레벨 비공개 기간이라 테두리 · 기록을 적지 않는다(봇 FRAME_FROM_SEASON 과 같은 값)
const FROM_SEASON = 2;
export async function unsettledSeason(now = Date.now()) {
  const ended = SEASONS.filter((s) => s.number >= FROM_SEASON && now > seasonEndMs(s));
  if (!ended.length) return null;
  const done = await SeasonResult.find({ season: { $in: ended.map((s) => s.number) }, framesAt: { $ne: null } }, { season: 1 }).lean();
  const set = new Set(done.map((d) => d.season));
  return ended.find((s) => !set.has(s.number)) || null;
}
