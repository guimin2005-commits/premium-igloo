// ── 평생 활동 횟수 (업적 — 2026-11-07) ──
//    📌 ActivityStat 은 70일 뒤 지워진다. 그대로 합치면 "메시지 1만 회"를 70일 안에 쳐야 해서, 지난 날짜 몫을 UserXp 칸으로 옮겨 쌓는다.
//       메시지(msgTotal) · 반응 받기(reactedTotal) · 새벽 3~6시 메시지(dawnTotal). 사이트는 칸 + actRolledDay 뒤 날짜의 ActivityStat 합으로 센다(lib/achievements statsFromParts).
//    📌 SETTLE_DAYS 지난 날짜만 옮긴다 — 지운 메시지 빼기(activityStats.js, 48시간)가 끝난 뒤의 값이다. 처음 돌 때 남아 있는 기록 전부가 들어가므로 따로 넣어 줄 값이 없다.
//    📌 사람마다 actRolledDay 가 그대로일 때만 쓴다 — 더하기와 날짜 적기가 한 번의 쓰기라, 실패하거나 다시 돌아도 같은 몫을 두 번 더하지 않는다.
//       퇴장 초기화는 UserXp · ActivityStat 을 같이 지운다 — 새 문서는 칸이 비어 처음부터 다시 쌓인다.
import { ActivityStat, UserXp } from "../db.js";

const KST = 9 * 60 * 60 * 1000;
const SETTLE_DAYS = 3;
const ROLL_MS = 6 * 60 * 60 * 1000;
const DAWN_HOURS = [3, 6]; // 사이트 lib/achievements.js DAWN_HOURS 와 같은 값

const isMsg = { $eq: ["$k", "msg"] };
const kstDay = (ms) => new Date(ms + KST).toISOString().slice(0, 10);

// 옮길 날짜 끝 — 오늘부터 SETTLE_DAYS 전(KST)
export const rollCutOf = (now = Date.now()) => kstDay(now - SETTLE_DAYS * 86400000);

// 한 사람의 쓰기 한 줄 — from: 지금 actRolledDay(없으면 "") · row: 옮길 합(없으면 날짜만 적는다)
export function rollOp(userId, from, row, cut) {
  const inc = {};
  if (row?.msg > 0) inc.msgTotal = row.msg;
  if (row?.reacted > 0) inc.reactedTotal = row.reacted;
  if (row?.dawn > 0) inc.dawnTotal = row.dawn;
  return {
    updateOne: {
      filter: { userId, actRolledDay: from ? from : { $in: [null, ""] } },
      update: { ...(Object.keys(inc).length ? { $inc: inc } : {}), $set: { actRolledDay: cut } },
    },
  };
}

export async function rollupActivityTotals(now = Date.now()) {
  const cut = rollCutOf(now);
  const users = await UserXp.find({ actRolledDay: { $not: { $gte: cut } } }, { _id: 0, userId: 1, actRolledDay: 1 }).lean();
  // 옮긴 날짜가 같은 사람끼리 한 번에 — 보통은 모두 같다
  const groups = new Map();
  for (const u of users) {
    const from = u.actRolledDay || "";
    if (!groups.has(from)) groups.set(from, []);
    groups.get(from).push(u.userId);
  }
  let moved = 0;
  for (const [from, ids] of groups) {
    const rows = await ActivityStat.aggregate([
      { $match: { u: { $in: ids }, k: { $in: ["msg", "reacted"] }, d: { $gt: from, $lte: cut } } },
      {
        $group: {
          _id: "$u",
          msg: { $sum: { $cond: [isMsg, "$n", 0] } },
          reacted: { $sum: { $cond: [{ $eq: ["$k", "reacted"] }, "$n", 0] } },
          dawn: { $sum: { $cond: [{ $and: [isMsg, { $gte: ["$h", DAWN_HOURS[0]] }, { $lt: ["$h", DAWN_HOURS[1]] }] }, "$n", 0] } },
        },
      },
    ]);
    const byId = new Map(rows.map((r) => [r._id, r]));
    const res = await UserXp.bulkWrite(ids.map((id) => rollOp(id, from, byId.get(id), cut)), { ordered: false });
    moved += res.modifiedCount || 0;
  }
  return { cut, moved };
}

let timer = null;
const run = () => rollupActivityTotals().catch((e) => console.error("평생 활동 횟수 옮기기 오류:", e?.message || e));

// 켤 때 한 번 + 6시간마다(이미 옮긴 날짜면 아무것도 쓰지 않는다)
export function startActivityTotals() {
  if (timer) return;
  timer = setInterval(run, ROLL_MS);
  run();
}
