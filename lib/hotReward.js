// 📌 핫타임 참여 보상 — 세기 · 받기(서버). 규칙 · 숫자는 lib/hotRewardRules.js
import XpLog from "@/models/XpLog";
import HotRewardClaim from "@/models/HotRewardClaim";
import { hotTimeEntries } from "@/lib/hotTime";
import { hotRewardOf, hotClaimUntil, hotMinText } from "@/lib/hotRewardRules";
import { addPoints } from "@/lib/points";
import { grantExploreFuel } from "@/lib/explore";

export const HOT_POINT_KIND = "hot-time-point";
const kstYmd = (t) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);

// 끝났지만 아직 받을 수 있는 일정 — 없으면 null
export function hotClaimEntry(setting, now = Date.now()) {
  return hotTimeEntries(setting).find((e) => e.on && hotRewardOf(e) && now >= e.until && now < hotClaimUntil(e)) || null;
}

// 날마다 참여한 분 · 받은 단계 — { claimUntil, steps, days: { ymd: { min, got: [분] } } }
export async function hotRewardState(userId, entry, now = Date.now()) {
  const rule = hotRewardOf(entry);
  if (!rule) return null;
  const days = {};
  const at = (d) => (days[d] ||= { min: 0, got: [] });
  if (now >= entry.from) {
    const [logs, claims] = await Promise.all([
      XpLog.aggregate([
        { $match: { userId, reason: "voice", createdAt: { $gte: new Date(entry.from), $lt: new Date(entry.until) } } },
        { $group: { _id: { $dateToString: { date: "$createdAt", format: "%Y-%m-%d", timezone: "+09:00" } }, sec: { $sum: { $ifNull: ["$sec", 0] } } } },
      ]),
      HotRewardClaim.find({ userId, hotId: entry.id }, { ymd: 1, min: 1 }).lean(),
    ]);
    for (const l of logs) at(l._id).min = Math.floor(l.sec / 60);
    for (const c of claims) at(c.ymd).got.push(c.min);
  }
  return { claimUntil: hotClaimUntil(entry), steps: rule.steps, days };
}
export const hotPending = (s) => (s ? Object.values(s.days).reduce((n, d) => n + s.steps.filter((x) => d.min >= x.min && !d.got.includes(x.min)).length, 0) : 0);

let indexed = null;
const ensureIndex = () => (indexed ||= HotRewardClaim.createIndexes().catch((e) => { indexed = null; throw e; }));

// 한 칸 받기 — 기록을 먼저 넣고(자물쇠) 지급한다. 지급이 안 되면 기록을 지워 다시 받을 수 있게
export async function claimHotReward({ userId, setting, hotId, ymd, min, now = Date.now() }) {
  const entry = hotTimeEntries(setting).find((e) => e.id === hotId);
  const step = hotRewardOf(entry)?.steps.find((x) => x.min === min);
  if (!step || !entry.on || now < entry.from) return { ok: false, status: 400, error: "받을 수 없는 보상입니다." };
  if (now >= hotClaimUntil(entry)) return { ok: false, status: 409, error: "받을 수 있는 기간이 끝났습니다." };
  const state = await hotRewardState(userId, entry, now);
  const day = state.days[ymd];
  if (!day || day.min < min) return { ok: false, status: 409, error: "아직 참여 시간이 모자랍니다." };
  await ensureIndex();
  let row;
  try {
    row = await HotRewardClaim.create({ userId, hotId, ymd, min, kind: step.kind, amount: step.amount });
  } catch (e) {
    if (e?.code === 11000) return { ok: false, status: 409, error: "이미 받은 보상입니다." };
    throw e;
  }
  try {
    if (step.kind === "point") {
      const [, m, d] = ymd.split("-").map(Number);
      const doc = await addPoints(userId, step.amount, { kind: HOT_POINT_KIND, label: `핫타임 ${m}월 ${d}일 ${hotMinText(min)}`, refId: String(row._id) });
      if (!doc) throw new Error("빙옥 지급 실패");
    } else {
      const g = await grantExploreFuel(userId, step.amount);
      if (!(g.add > 0)) {
        await HotRewardClaim.deleteOne({ _id: row._id });
        return { ok: false, status: 409, error: "연료가 가득 찼습니다. 쓰고 나서 받아 주세요." };
      }
    }
  } catch (e) {
    await HotRewardClaim.deleteOne({ _id: row._id }).catch(() => {});
    throw e;
  }
  day.got.push(min);
  return { ok: true, reward: { kind: step.kind, amount: step.amount }, state };
}

// /api/xp/me 용 — 오늘 받을 칸 수만 가볍게(오늘 음성 분은 부르는 쪽이 이미 안다)
export async function hotTodayPending(userId, entry, todayMin, now = Date.now()) {
  const rule = hotRewardOf(entry);
  const done = rule ? rule.steps.filter((x) => todayMin >= x.min) : [];
  if (!done.length) return 0;
  const got = await HotRewardClaim.countDocuments({ userId, hotId: entry.id, ymd: kstYmd(now), min: { $in: done.map((x) => x.min) } });
  return Math.max(0, done.length - got);
}
