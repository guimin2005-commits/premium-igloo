// 📌 패스 경험치 — 시즌 3 부터 시즌 패스는 XP 와 따로 쌓이는 패스 경험치로 오른다(2026-12-24 운영자 "시즌3 부터 패스는 패스만의 경험치로 운용할 거야").
//    한 단계 = 10,000(12/20 운영자 · 단계 문서의 need). 음성은 하루 제한이 없다("굳이 2시간 제한을 걸 필요는 없어"). 패스를 열면 20% 더("열었을 때는 좀 더 빠르게").
//    새로 쌓는 칸을 두지 않고, 지워지지 않는 누적(통산 음성 초 · 출석 수 · 퀘스트 수령 기록)에서 시즌 출발점을 빼서 센다
//    — XpLog 는 100일 뒤 지워져 6개월 시즌을 다시 더할 수 없다(출발점을 되짚을 때만 쓴다).
//    아이템 효과 「시즌 패스 진행」(passBoost)은 시즌 2 와 같이 갖고 있는 동안 번 것에만 붙는다 — 기간제 아이템이라 나중에 한꺼번에 곱하면 끝난 순간 줄어든다.
//       음성 · 출석 몫은 봇이 지급할 때 XpLog.passXp 에 적고 UserXp.passBoostXp 에 쌓는다. 퀘스트 몫은 받을 때 QuestClaim.passPct(%)에 적는다
//    ⚠️ lib/passXp.js 와 bot/src/passXp.js 는 글자 그대로 같아야 한다(다른 파일을 가져오지 않는다)
export const PASS_XP_FROM = 3; // 이 시즌부터. 그 전 시즌은 시즌 XP(xp - passBaseXp)
export const PASS_XP = { attend: 1600, voice: 300, voiceMin: 30, daily: 1200, weekly: 5000, monthly: 12000, premiumPct: 20 };
export const usesPassXp = (season) => (Number(season?.number ?? season) || 0) >= PASS_XP_FROM;

const int = (v) => Math.max(0, Math.floor(Number(v) || 0));
const pos = (v) => Math.max(0, Number(v) || 0);

// 한 번의 음성(초) · 출석 지급에 붙는 가속 몫 — 짧은 음성도 새지 않게 30분으로 자르지 않고 소수 둘째 자리까지
export const passBoostOf = ({ voiceSec = 0, attend = 0 } = {}, pct = 0) =>
  Math.round((pos(voiceSec) / (PASS_XP.voiceMin * 60)) * PASS_XP.voice * pos(pct) + pos(attend) * PASS_XP.attend * pos(pct)) / 100;

// 시즌 출발점(통산 음성 초 · 출석 수)을 되짚는 집계 — 한 사람(글자) 또는 { $in: [...] }(byUser) → { v: 초, a: 출석 수, b: 가속 몫 }
export const passXpLogPipeline = (userId, since, byUser = false) => [
  { $match: { userId, createdAt: { $gte: since }, reason: { $in: ["voice", "attend"] } } },
  {
    $group: {
      _id: byUser ? "$userId" : null,
      v: { $sum: { $cond: [{ $eq: ["$reason", "voice"] }, { $ifNull: ["$sec", 0] }, 0] } },
      a: { $sum: { $cond: [{ $eq: ["$reason", "attend"] }, 1, 0] } },
      b: { $sum: { $ifNull: ["$passXp", 0] } },
    },
  },
];

// 퀘스트 수령 수 — QuestClaim.date 모양으로 주기를 가른다(daily "2026-08-31" · weekly "2026-W0831" · monthly "2026-08") → [{ _id: { u, p }, n, pct }] · pct = 받을 때 붙어 있던 가속 %의 합
export const passXpQuestPipeline = (match) => [
  { $match: match },
  {
    $group: {
      _id: {
        u: "$userId",
        p: { $cond: [{ $eq: [{ $strLenCP: "$date" }, 7] }, "monthly", { $cond: [{ $eq: [{ $substrCP: ["$date", 5, 1] }, "W"] }, "weekly", "daily"] }] },
      },
      n: { $sum: 1 },
      pct: { $sum: { $ifNull: ["$passPct", 0] } },
    },
  },
];
export const questCountsOf = (rows) => {
  const q = { daily: 0, weekly: 0, monthly: 0 };
  let boost = 0;
  for (const r of rows || []) {
    const p = r?._id?.p;
    if (!(p in q)) continue;
    q[p] += int(r.n);
    boost += (PASS_XP[p] * pos(r.pct)) / 100;
  }
  return { ...q, boost };
};

// 음성 몫 — 30분마다 끊지 않고 시간만큼(5분 50). 획득 피드 한 줄 한 줄의 합과 진행도가 맞게(2026-12-28)
const voiceXpOf = (sec) => (pos(sec) * PASS_XP.voice) / (PASS_XP.voiceMin * 60);

// 📌 한 번에 얼마 — 화면 · 디스코드에 적는 「+N 패스 XP」. passXpOf 와 같은 식이라 줄을 다 더하면 진행도가 된다
//    kind: voice(sec 초) · attend · daily · weekly · monthly. premium 패스를 열었나 · pct 가속 % · boost 이미 정해진 가속 몫(XpLog.passXp)
const ONE = { attend: PASS_XP.attend, daily: PASS_XP.daily, weekly: PASS_XP.weekly, monthly: PASS_XP.monthly };
export const passGainOf = (kind, { sec = 0, premium = false, pct = 0, boost = 0 } = {}) => {
  const base = kind === "voice" ? voiceXpOf(sec) : ONE[kind] || 0;
  return Math.floor((base * (100 + (premium ? PASS_XP.premiumPct : 0) + pos(pct))) / 100 + pos(boost) + 1e-6);
};
// 퀘스트 수령 기록의 주기 — QuestClaim.date 모양(위 passXpQuestPipeline 과 같은 가름)
export const questPeriodOf = (date) => (String(date || "").length === 7 ? "monthly" : String(date || "")[5] === "W" ? "weekly" : "daily");

// 패스 경험치 — voiceSec · attend 는 이번 시즌 몫, boost 는 그 가속 몫(UserXp.passBoostXp), quests 는 questCountsOf, premium 은 패스를 열었나
export const passXpOf = ({ voiceSec = 0, attend = 0, boost = 0, quests = {} } = {}, premium = false) => {
  const base =
    Math.floor(voiceXpOf(voiceSec) + 1e-6) +
    int(attend) * PASS_XP.attend +
    int(quests.daily) * PASS_XP.daily +
    int(quests.weekly) * PASS_XP.weekly +
    int(quests.monthly) * PASS_XP.monthly;
  return (premium ? Math.floor((base * (100 + PASS_XP.premiumPct)) / 100) : base) + Math.floor(pos(boost) + pos(quests.boost));
};
