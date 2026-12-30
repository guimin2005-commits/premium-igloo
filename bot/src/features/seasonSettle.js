// ── 시즌 결산 (5분 주기 · 부팅 직후 1회) ──────────
//  · 끝난 시즌(지금 > 종료 시각)에 결산 기록(SeasonResult)이 없으면 XP 상위 3인을 굳혀 둔다
//    순위 기준은 사이트 랭킹 누적 탭(app/api/xp/leaderboard period=all)과 같다 — xp 내림차순 · userId 오름차순 (0 XP 는 순위 아님)
//  · RANKER 역할(BotSetting.rankerRoleId)이 있으면 지난 보유자에게서 떼고 3인에게 붙인 뒤 레벨업 채널에 발표
//  · 관리자가 나중에 요청한 지급(roleGrantRequested)도 같은 방식으로 처리한다. 명예의 전당 등재는 관리자가 수기로
//  · 시즌 XP 초기화(resetEnded) — 테두리 · 지난 시즌 기록까지 적은 뒤 모두의 XP 를 0 으로(2026-12-24 운영자 「결산 뒤 자동으로」)
//  · 시즌 티어 테두리(settleFrames) — 결산된 시즌마다 한 번, 모두의 「시즌 끝 순간 등급」을 UserXp.seasonFrame 에 적는다
import mongoose from "mongoose";
import { UserXp, BotSetting, SeasonResult, XpLog, Payout, Purchase, WalletLog, isDuplicateKeyError } from "../db.js";
import { SEASONS, currentSeason, seasonEndMs, seasonStartMs, seasonPassKey, getLevelByXp } from "../leveling.js";
import { config } from "../config.js";
import { buildMessageWithCard, cardAvatar, SITE_URL, tierOf } from "../botMessages.js";
import { rankTotalOf, rankTotalSince, totalBoard } from "../rankBoards.js";
import { getSettings } from "../botSettings.js";
import { SeasonPass, normalizeTiers, seasonStartBaseXp, passXpFor } from "../views/pass.js";
import { usesPassXp } from "../passXp.js";
import { serverHumanCount } from "../serverMembers.js";

const TICK_MS = 5 * 60 * 1000;
const NO_NAME = "이름 없음";

async function fetchMember(guild, userId) {
  return guild.members.cache.get(userId) || (await guild.members.fetch(userId).catch(() => null));
}

async function readSetting() {
  return (
    (await BotSetting.findOne({ key: "main" }, { rankerRoleId: 1, levelupChannelId: 1, levelPublic: 1 }).lean()) || {}
  );
}

// 상위 3인 — 이름이 비어 있으면(큐로만 XP 가 들어온 계정) 디스코드 표시 이름으로 채운다 (랭킹 화면과 같은 방식)
async function topThree(guild) {
  const rows = await UserXp.find({ xp: { $gt: 0 } }, { userId: 1, displayName: 1, username: 1, xp: 1 })
    .sort({ xp: -1, userId: 1 })
    .limit(3)
    .lean();
  const out = [];
  for (const [i, r] of rows.entries()) {
    let name = r.displayName || r.username || "";
    if (!name) {
      const m = await fetchMember(guild, r.userId);
      name = m?.displayName || m?.user?.username || "";
    }
    const xp = Number(r.xp) || 0;
    out.push({ rank: i + 1, userId: r.userId, name: name || NO_NAME, xp, level: getLevelByXp(xp) });
  }
  return out;
}

// ── 결산 기록 ──────────────────────────────
//    📌 판정은 "지금 > 종료 시각" — 마지막 시즌이 끝난 뒤에도 currentSeason() 은 끝난 시즌을 돌려주므로 시즌 번호 변화로 보면 못 잡는다
async function settleEnded(guild) {
  const now = Date.now();
  const ended = SEASONS.filter((s) => now > seasonEndMs(s));
  if (!ended.length) return;

  let setting = null;
  for (const s of ended) {
    if (await SeasonResult.exists({ season: s.number })) continue;
    setting = setting || (await readSetting());
    const top = await topThree(guild);
    // 📌 레벨 비공개(levelPublic 이 true 가 아님) 중에는 역할 · 발표를 자동으로 하지 않는다 — 사이트가 순위를 가리는 동안 채널에 나가지 않게.
    //    기록만 두고(rankerRoleId 비움) 관리자가 결산 화면에서 요청하면 그때 준다
    //    상위 기록이 없으면 줄 사람도 없다 — 역할을 정해 두면 봇이 "상위 기록이 없습니다" 실패만 남긴다
    const roleId = setting.levelPublic === true && top.length ? String(setting.rankerRoleId || "").trim() : "";
    try {
      await SeasonResult.create({
        season: s.number,
        name: s.name,
        start: s.start,
        end: s.end,
        settledAt: new Date(),
        top,
        rankerRoleId: roleId,
      });
      console.log(
        `🏆 시즌 ${s.number} 결산: ${top.map((t) => `${t.rank}위 ${t.name}`).join(" · ") || "상위 기록 없음"}${roleId ? "" : " (역할 지급 없음)"}`
      );
    } catch (e) {
      if (isDuplicateKeyError(e)) continue; // 다른 쪽이 먼저 만들었다 (season unique)
      throw e;
    }
  }
}

// ── 시즌 티어 테두리 ──────────────────────────
//    📌 2026-10-10 운영자: 시즌이 끝나면 티어 테두리를 주고 다음 시즌이 되면 회수 — 아이템을 사람마다 만들지 않고 기록 한 칸으로.
//    결산된 시즌(FRAME_FROM_SEASON 부터 · framesAt 없음)마다 한 번: 모든 UserXp 에 seasonFrame { season, frame: 등급 키(아이언은 ""), at } 를 적는다.
//    사이트 · 봇은 이 칸을 가진 테두리로 친다(lib/itemEffects withSeasonFrame). 다음 시즌 결산이 전원을 덮어쓰므로 회수는 따로 없다
//    등급은 결산하는 순간의 레벨(UserXp.level — 사이트 · /레벨이 보이는 값) 기준. 5분 주기라 끝난 직후 몇 분 안에 찍힌다.
//    📌 XP 는 강화 · 상점에서 쓰이면 기록 없이 줄어 「지금 XP − 끝난 뒤 번 XP」로 되짚을 수 없다(10/10 읽기 시험에서 음수가 나옴) — 그래서 그 순간 값으로 찍는다
//    시즌 1 은 레벨 비공개 기간이라 건너뛴다(운영자 결정 — 시즌 2 끝, 2026-12-31 결산부터)
//    📌 지난 시즌 기록(UserXp.seasonHistory)도 같은 차례에 — { season, name, level, tier(아이언은 "iron"), rank, total, at } 를 한 줄 붙인다.
//       순위는 그 순간 xp 내림차순 · userId 오름차순(사이트 랭킹 · /api/xp/me 와 같은 규칙), total 은 문서 수와 서버 사람 수 중 큰 쪽(2026-10-25 — /api/xp/me 의 total 과 같다).
//       같은 시즌이 이미 있으면 붙이지 않는다(필터 — framesAt 을 적기 전에 멈췄다 다시 돌아도 두 번 안 들어간다) · 최근 20개만
//    📌 2026-11-02 사이트 「기록」 지난 시즌 창이 시즌 탭 「내 시즌 기록」과 같은 네 칸을 보이게(운영자 "내 시즌 기록도 기록에서 전시즌 확인 가능하게") —
//       seasonXp · seasonRank: 누적 XP · 누적 순위(사이트 랭킹 누적 탭 · /랭크 누적과 같은 totalBoard, 끝난 시즌 시작부터) — 0 이하는 순위 없음(0)
//       maxLevel: max(그 순간 레벨, UserXp.maxLevel) · passTier / passMax: 시즌 패스 단계(views/pass.js passView 와 같은 진행도 = xp − 기준선, 패스가 꺼져 있으면 0 / 0).
//       기준선은 그 시즌에 찍힌 passBaseXp, 없으면(패스 창을 안 연 사람 · 새 시즌으로 이미 다시 찍힌 사람) 끝난 시즌 시작부터 다시 센다(seasonStartBaseXp).
//       모두 「결산하는 순간」 값 — 봇이 시즌이 끝나고 한참 뒤에 돌면 그 사이 번 XP 도 들어간다(레벨 · 등급과 같다)
const FRAME_FROM_SEASON = 2;
const RANK_M = { UserXp, XpLog, Payout, Purchase, WalletLog, ObjectId: mongoose.Types.ObjectId };
const HISTORY_KEEP = 20;
// 📌 2026-12-26 그 시즌의 음성 시간 · 출석 일수(지난 시즌 창) — 누적 칸(voiceSeconds · attendCount)은 시즌이 바뀌어도 이어지므로
//    지난 결산 때 적어 둔 누적(voiceTotal · attendTotal)을 뺀다. 앞선 기록이 없으면(시즌 2 · 그 뒤 들어온 사람) 누적 전부가 이 시즌 몫.
//    after: 시즌이 끝난 뒤 결산까지 쌓인 몫(0시 음성 자동 출석 · 결산이 늦은 경우)
const nn = (v) => Math.max(0, Math.floor(Number(v) || 0));
export function seasonActivity(doc, season, after = {}) {
  const prev = (doc.seasonHistory || []).filter((h) => h.season < season.number && h.voiceTotal != null).at(-1);
  const voiceTotal = Math.max(0, nn(doc.voiceSeconds) - nn(after.sec));
  const attendTotal = Math.max(0, nn(doc.attendCount) - nn(after.days));
  const days = Math.round((seasonEndMs(season) - seasonStartMs(season)) / 86400000);
  // 누적이 지난 결산보다 작으면 그 사이 0 부터 다시 쌓인 것 — 지금 값이 곧 이 시즌 몫
  const since = (now, before) => (now >= before ? now - before : now);
  return {
    voiceSec: since(voiceTotal, nn(prev?.voiceTotal)),
    attendDays: Math.min(days, since(attendTotal, nn(prev?.attendTotal))),
    voiceTotal,
    attendTotal,
  };
}
// 시즌이 끝난 뒤 쌓인 음성 초 · 출석 일수 — userId → { sec, days }
export async function activityAfter(season) {
  const rows = await XpLog.aggregate([
    { $match: { createdAt: { $gt: new Date(seasonEndMs(season)) }, reason: { $in: ["voice", "attend"] } } },
    { $group: { _id: "$userId", sec: { $sum: { $cond: [{ $eq: ["$reason", "voice"] }, { $ifNull: ["$sec", 0] }, 0] } }, days: { $sum: { $cond: [{ $eq: ["$reason", "attend"] }, 1, 0] } } } },
  ]);
  return new Map(rows.map((r) => [r._id, r]));
}
async function settleFrames(guild) {
  const rows = await SeasonResult.find({ framesAt: null, season: { $gte: FRAME_FROM_SEASON } }).sort({ season: 1 }).lean();
  if (!rows.length) return;
  // 서버 사람 수 — 결산 때만 멤버를 다 받아 정확히 센다(못 받으면 캐시 · 서버 인원)
  await guild?.members.fetch().catch(() => null);
  const humans = serverHumanCount(guild);
  for (const r of rows) {
    const s = SEASONS.find((x) => x.number === r.season);
    if (!s) continue;
    const docs = await UserXp.find({}, { userId: 1, level: 1, xp: 1, maxLevel: 1, passSeason: 1, passBaseXp: 1, voiceSeconds: 1, attendCount: 1, passVoiceBase: 1, passAttendBase: 1, passBoostXp: 1, passUnlocked: 1, passFast: 1, seasonHistory: 1 }).sort({ xp: -1, userId: 1 }).lean();
    const at = new Date();
    const total = rankTotalOf(docs.length, humans);
    // 누적 XP · 누적 순위 — 못 읽으면 0(순위 없음)으로 두고 나머지는 그대로 적는다
    const board = await totalBoard(RANK_M, rankTotalSince(seasonStartMs(s), getSettings().ledgerSince)).catch((e) => {
      console.error(`시즌 ${r.season} 누적 집계 실패:`, e?.message || e);
      return [];
    });
    const seasonOf = new Map(board.map((b, i) => [b.userId, { xp: Math.max(0, Math.floor(Number(b.xp) || 0)), rank: i + 1 }]));
    // 📌 2026-11-07 끝난 그 시즌의 패스 문서(시즌 2 까지 "main", 시즌 3 부터 "season-3" … — 지금 시즌 문서가 아니라)
    const passCfg = await SeasonPass.findOne({ key: seasonPassKey(s) }).lean().catch(() => null);
    const passTiers = passCfg?.enabled ? normalizeTiers(passCfg.tiers, passCfg.nextTid) : [];
    const after = await activityAfter(s).catch(() => new Map());
    let count = 0;
    const ops = [];
    for (const [i, d] of docs.entries()) {
      const xp = Number(d.xp) || 0;
      const level = Number(d.level) || getLevelByXp(xp);
      const key = tierOf(level).key;
      const frame = key === "iron" ? "" : key;
      if (frame) count++;
      ops.push({ updateOne: { filter: { _id: d._id }, update: { $set: { seasonFrame: { season: r.season, frame, at } } } } });
      let passTier = 0;
      if (passTiers.length) {
        let progress = 0;
        // 📌 시즌 3 부터 패스 경험치. 정산 전에 새 시즌으로 넘어간 문서는 로그(100일)로만 되짚어 실제보다 적을 수 있다
        if (usesPassXp(s)) progress = await passXpFor(d.userId, d, s, (Number(d.passSeason) || 0) === r.season && (!!d.passUnlocked || !!d.passFast)).catch(() => 0);
        else {
          const base = (Number(d.passSeason) || 0) === r.season ? Number(d.passBaseXp) || 0 : await seasonStartBaseXp(d.userId, xp, s, d._id).catch(() => xp);
          progress = Math.max(0, xp - base);
        }
        passTier = passTiers.filter((t) => progress >= t.need).length; // need 오름차순 — 넘은 칸 수 = 마지막으로 넘은 단계
      }
      const sv = seasonOf.get(d.userId);
      const entry = {
        season: r.season, name: r.name || s.name, level, tier: key, rank: i + 1, total, at,
        seasonXp: sv?.xp || 0, seasonRank: sv?.rank || 0, maxLevel: Math.max(level, Number(d.maxLevel) || 0), passTier, passMax: passTiers.length,
        ...seasonActivity(d, s, after.get(d.userId)),
      };
      ops.push({
        updateOne: {
          filter: { _id: d._id, "seasonHistory.season": { $ne: r.season } },
          update: { $push: { seasonHistory: { $each: [entry], $slice: -HISTORY_KEEP } } },
        },
      });
    }
    for (let i = 0; i < ops.length; i += 1000) await UserXp.bulkWrite(ops.slice(i, i + 1000), { ordered: false });
    const done = await SeasonResult.updateOne({ _id: r._id, framesAt: null }, { $set: { framesAt: at, frameCount: count } });
    if (done.modifiedCount) console.log(`🏆 시즌 ${r.season} 티어 테두리: ${count}명 (전체 ${docs.length})`);
  }
}

// ── 시즌 XP 초기화 ───────────────────────────
//    📌 2026-12-24 운영자 「결산 뒤 자동으로」 — 새 시즌이 시작되고 지난 시즌 결산(테두리 · 기록)이 적힌 뒤 한 번, 모두의 XP 를 0 · Lv.1 로.
//       사이트 관리자 전체 초기화(app/api/xp/grant mode reset)와 같은 칸을 쓴다. 빙옥 · 강화 · 패스 권 · 아이템은 건드리지 않는다
//    ⚠️ 시즌 1 결산 기록에도 resetAt 이 없다 — RESET_FROM_SEASON 을 내리면 봇이 켜지는 순간 지금 시즌 XP 가 지워진다.
//    ⚠️ 새 시즌이 시작되고 하루가 지났으면 하지 않는다(봇이 오래 꺼져 있었던 경우 — 그 사이 번 XP 까지 지워진다). 그때는 관리자가 직접
//    사람마다 한 번 — UserXp.seasonReset.season 이 표시. 그 시즌에 지운 XP 도 같이 남긴다(되살릴 때 쓴다). 도중에 멈춰도 다시 돌면 남은 사람만 한다
//    새 시즌에 처음 생긴 문서는 새 시즌 XP 뿐이라 빼 둔다(_id 의 시각)
const RESET_FROM_SEASON = 2;
const RESET_WINDOW_MS = 24 * 60 * 60 * 1000;
let resetLateWarned = 0;
async function resetEnded() {
  const cur = currentSeason();
  const now = Date.now();
  const startMs = seasonStartMs(cur);
  if (now < startMs || now > seasonEndMs(cur)) return; // 다음 시즌이 아직 없다
  const prev = SEASONS.filter((s) => s.number < cur.number).at(-1);
  if (!prev || prev.number < RESET_FROM_SEASON) return;
  const r = await SeasonResult.findOne({ season: prev.number, framesAt: { $ne: null }, resetAt: null }).lean();
  if (!r) return;
  if (now - startMs > RESET_WINDOW_MS) {
    if (resetLateWarned !== prev.number) console.error(`🏆 시즌 ${prev.number} XP 초기화를 건너뜁니다 — 새 시즌이 시작되고 하루가 지났습니다. 관리자가 직접 해야 합니다.`);
    resetLateWarned = prev.number;
    return;
  }

  const at = new Date();
  const lit = (v) => ({ $literal: v });
  await UserXp.updateMany(
    { _id: { $lt: mongoose.Types.ObjectId.createFromTime(Math.floor(startMs / 1000)) }, "seasonReset.season": { $ne: prev.number } },
    [
      {
        $set: {
          seasonReset: { season: lit(prev.number), xp: { $ifNull: ["$xp", 0] }, at: lit(at) },
          xp: lit(0),
          level: lit(1),
          maxLevel: lit(0),
          // 새 시즌으로 이미 넘어간 문서만 — 지난 시즌 문서는 사이트가 넘길 때 다시 찍는다
          passBaseXp: { $cond: [{ $eq: ["$passSeason", cur.number] }, 0, "$passBaseXp"] },
          needsRoleSync: lit(true),
          updatedAt: lit(at),
        },
      },
    ]
  );

  // 초기화 기록 — 랭킹(rankBoards)이 이 시각부터 세고, 유저 내역에는 보이지 않는다(kind "reset")
  const reason = `시즌 ${prev.number} 초기화`;
  const done = await UserXp.find({ "seasonReset.season": prev.number, "seasonReset.xp": { $gt: 0 } }, { userId: 1, displayName: 1, username: 1, seasonReset: 1 }).lean();
  if (done.length) {
    await Payout.bulkWrite(
      done.map((d) => ({
        updateOne: {
          filter: { userId: d.userId, kind: "reset", by: "bot", reason },
          update: {
            $setOnInsert: {
              userName: d.displayName || d.username || d.userId,
              amount: -d.seasonReset.xp,
              source: "manual",
              currency: "xp",
              status: "paid",
              createdAt: d.seasonReset.at,
              paidAt: d.seasonReset.at,
            },
          },
          upsert: true,
        },
      })),
      { ordered: false }
    );
  }
  const fin = await SeasonResult.updateOne({ _id: r._id, resetAt: null }, { $set: { resetAt: at, resetCount: done.length } });
  if (fin.modifiedCount) console.log(`🏆 시즌 ${prev.number} XP 초기화: ${done.length}명`);
}

// ── RANKER 역할 지급 · 발표 ─────────────────────
//    대상: 아직 지급 전이고 지난 시도가 실패하지 않은 결과 중 — 결산 때 역할이 정해졌거나(rankerRoleId) 관리자가 요청한 것.
//    실패하면 error 에 사유를 남기고 멈춘다. 관리자가 다시 요청하면(error 를 비움) 다시 한다
async function processGrants(guild) {
  const rows = await SeasonResult.find({
    roleGrantedAt: null,
    error: { $in: ["", null] },
    $or: [{ roleGrantRequested: true }, { rankerRoleId: { $gt: "" } }],
  })
    .sort({ season: 1 }) // 옛 시즌부터 — 둘이 밀려 있으면 최근 시즌 3인이 마지막 보유자가 된다
    .lean();
  if (!rows.length) return;
  const setting = await readSetting();
  for (const r of rows) await grantRanker(guild, r, setting);
}

async function grantRanker(guild, r, setting) {
  const fail = async (message) => {
    await SeasonResult.updateOne({ _id: r._id, roleGrantedAt: null }, { $set: { error: String(message).slice(0, 500) } }).catch(
      () => {}
    );
    console.error(`🏆 시즌 ${r.season} RANKER 지급 실패:`, message);
  };

  try {
    const roleId = String(r.rankerRoleId || setting.rankerRoleId || "").trim();
    if (!roleId) return fail("RANKER 역할이 설정되지 않았습니다.");
    const top = (Array.isArray(r.top) ? r.top : []).filter((t) => t?.userId).sort((a, b) => a.rank - b.rank);
    if (!top.length) return fail("상위 기록이 없습니다.");
    // 옛 시즌을 늦게 요청해도 더 최근 시즌 3인의 역할을 빼앗지 않는다
    if (await SeasonResult.exists({ season: { $gt: r.season }, roleGrantedAt: { $ne: null } })) {
      return fail("더 최근 시즌의 RANKER 역할이 이미 지급되어 있습니다.");
    }

    const role = guild.roles.cache.get(roleId) || (await guild.roles.fetch(roleId).catch(() => null));
    if (!role) return fail("RANKER 역할을 서버에서 찾을 수 없습니다.");
    if (!role.editable) return fail("봇 역할보다 위에 있는 역할이라 지급할 수 없습니다.");

    // 지금 보유자 전원을 알아야 뗄 수 있다 — 캐시에 없는 멤버까지 한 번 받아 온다
    await guild.members.fetch();
    const topIds = new Set(top.map((t) => t.userId));
    for (const m of [...role.members.values()]) {
      if (!topIds.has(m.id)) await m.roles.remove(role, `시즌 ${r.season} RANKER 교체`);
    }

    const present = new Map();
    const missing = [];
    for (const t of top) {
      const m = await fetchMember(guild, t.userId);
      if (!m) {
        missing.push(t.name || t.userId);
        continue;
      }
      if (!m.roles.cache.has(role.id)) await m.roles.add(role, `시즌 ${r.season} RANKER`);
      present.set(t.userId, m);
    }

    // 📌 지급 전일 때만 확정 — 봇이 둘 떠 있어도 발표는 한 번
    const note = missing.length ? `서버에 없어 역할을 주지 못했습니다: ${missing.join(", ")}` : "";
    const done = await SeasonResult.updateOne(
      { _id: r._id, roleGrantedAt: null },
      { $set: { roleGrantedAt: new Date(), rankerRoleId: role.id, error: note.slice(0, 500) } }
    );
    if (!done.modifiedCount) return;
    console.log(`🏆 시즌 ${r.season} RANKER 지급: ${[...present.values()].map((m) => m.displayName).join(" · ") || "없음"}`);

    await announce(guild, r, role, top, present, setting);
  } catch (e) {
    await fail(e?.code === 50013 ? "역할을 바꿀 권한이 없습니다." : e?.message || String(e));
  }
}

async function announce(guild, r, role, top, present, setting) {
  const channelId = setting.levelupChannelId || config.levelupChannelId;
  if (!channelId) {
    console.log(`🏆 시즌 ${r.season} RANKER 발표 건너뜀 — 레벨업 채널이 없습니다`);
    return;
  }
  const who = (t) => (t ? (present.has(t.userId) ? `<@${t.userId}>` : `**${t.name || NO_NAME}**`) : "");
  const [a, b, c] = top;
  // 카드가 켜져 있으면 포디움 카드를 붙인다 — 사진은 서버에 있는 사람만(없으면 이름 첫 글자 원형)
  const payload = await buildMessageWithCard(
    "rankerAnnounce",
    {
      server: guild.name,
      site: SITE_URL,
      season: r.season,
      seasonName: r.name,
      first: who(a),
      second: who(b),
      third: who(c),
      firstXp: a?.xp,
      secondXp: b?.xp,
      thirdXp: c?.xp,
      role: role.name,
    },
    async () => ({
      season: r.season,
      seasonName: r.name,
      top: await Promise.all(
        top.slice(0, 3).map(async (t) => {
          const m = present.get(t.userId);
          return { name: t.name || m?.displayName || NO_NAME, avatar: m ? await cardAvatar(m) : null, xp: t.xp };
        })
      ),
    })
  );
  if (!payload) return; // 관리자가 끈 메시지

  // 선점 후 보낸다 — 보내기에 실패하면 되돌리고 사유를 남긴다
  const claim = await SeasonResult.updateOne({ _id: r._id, announcedAt: null }, { $set: { announcedAt: new Date() } });
  if (!claim.modifiedCount) return;
  try {
    const channel = guild.channels.cache.get(channelId) || (await guild.channels.fetch(channelId).catch(() => null));
    if (!channel?.isTextBased?.()) throw new Error("레벨업 채널을 찾을 수 없습니다.");
    await channel.send(payload);
    console.log(`🏆 시즌 ${r.season} RANKER 발표 완료`);
  } catch (e) {
    const message = `발표 실패: ${e?.message || e}`.slice(0, 500);
    await SeasonResult.updateOne({ _id: r._id }, { $set: { announcedAt: null, error: message } }).catch(() => {});
    console.error(`🏆 시즌 ${r.season} RANKER ${message}`);
  }
}

let ticking = false;
let started = false;

async function run(client) {
  if (ticking) return;
  ticking = true;
  try {
    const guild = client.guilds.cache.get(config.guildId);
    if (!guild) return;
    await settleEnded(guild);
    // 테두리 기록은 따로 — 실패해도(다음 주기에 framesAt 없는 시즌을 다시 한다) RANKER 지급 · 발표를 막지 않게
    await settleFrames(guild).catch((e) => console.error("시즌 티어 테두리 오류:", e.message));
    await resetEnded().catch((e) => console.error("시즌 XP 초기화 오류:", e.message));
    await processGrants(guild);
  } catch (e) {
    console.error("시즌 결산 오류:", e.message);
  } finally {
    ticking = false;
  }
}

export function startSeasonSettle(client) {
  if (started) return;
  started = true;
  // 시즌이 끝나는 순간에도 한 번 — 5분 주기만 두면 자정 뒤 몇 분 동안 번 XP 가 초기화에 같이 지워진다
  const tick = () => {
    run(client);
    const left = seasonEndMs(currentSeason()) + 1000 - Date.now();
    if (left > 0 && left <= TICK_MS) setTimeout(() => run(client), left);
  };
  tick();
  setInterval(tick, TICK_MS);
  console.log("✅ 시즌 결산 시작 (5분 주기)");
}
