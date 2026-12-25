export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import XpLog from "@/models/XpLog";
import UserXp from "@/models/UserXp";
import BotSetting from "@/models/BotSetting";
import { kstDaysStart } from "@/lib/kst";
import {
  ACTIVITY_PERIODS,
  ACTIVITY_SORTS,
  voiceScanPipeline,
  unpackVoiceScan,
  voiceActivityRows,
  dailyPipeline,
  mergeActivity,
  sortActivity,
} from "@/lib/adminActivity";

// 📌 관리 › 제재 › 잠수(app/admin/sanctions/AfkTab.tsx) — 잠수로 음성 XP 를 쌓는 유저를 가려 보는 읽기 전용 목록
//    GET ?period=today|7d|30d&sort=score|moves|voice|dayMax|streak|alone|muted|deaf|idle|live|chat|xp
//      → { period, since, approx, rows: [전부], total }
//    approx: 기간 안에 ctx 없는 예전 음성 줄이 섞였다(혼자 · 음소거 근사치). 줄의 voiceOff: 음성 XP 정지 중(app/api/admin/users/voice-stop)
//    📌 2026-12-24 「잠수 이동」과 한 표로 — 줄마다 moves(전체) · sanctionMoves(제재 중) · movedAt(마지막). 기간 안에 활동이 없어도 옮겨진 적이 있으면 넣는다.
//       상위 100명으로 자르던 것도 없앴다(화면이 받은 것을 검색 · 정렬한다)
//    셈의 정의는 lib/adminActivity.js. 하루 최대 · 채팅 수는 XpLog $group(DB), 음성 셈(창 계산 다섯 번)은 줄을 읽어 와서 여기서(voiceActivityRows).
//    📌 2026-10-11 DB 판(voicePipeline · $setWindowFields)이 정렬 한도 32MB 를 넘겨 "조회 중 오류" — 공유 등급은 allowDiskUse 를 안 받는다.
//       줄은 createdAt 색인으로 찾고(hint) DB 에서는 정렬하지 않는다 — 묶어서 받아 여기서 시각순으로 세운다
//    📌 기간마다 전체 결과를 60초 동안 들고 있는다 — 정렬만 바꾸면 다시 세지 않는다
const CACHE_MS = 60_000;
const cache = new Map(); // period → { at, data }

// 음성 · 채팅 줄 — createdAt 색인으로 찾아 유저 × 채널 묶음으로 받는다(lib/adminActivity voiceScanPipeline).
//    색인 모양이 다른 DB 면 hint 가 거절된다 — 그때는 hint 없이(그래도 createdAt 색인을 고른다)
async function readVoiceDocs(since) {
  const run = async (hint) => {
    const agg = XpLog.aggregate(voiceScanPipeline(since));
    if (hint) agg.hint({ createdAt: 1 });
    const docs = [];
    for await (const x of agg.cursor({ batchSize: 5000 })) docs.push(x);
    return unpackVoiceScan(docs, since);
  };
  try {
    return await run(true);
  } catch (e) {
    if (!/hint/i.test(String(e?.message || ""))) throw e;
    return run(false);
  }
}

async function compute(period) {
  const since = kstDaysStart(ACTIVITY_PERIODS[period]);
  // 📌 주기는 설정이 아니라 로그마다(sec) 센다 — 주기를 바꿔도 지난 기록이 다시 묶이지 않게(lib/adminActivity.js)
  const s = await BotSetting.findOne({ key: "main" }, { voiceXp: 1 }).lean();
  const baseXp = Math.max(0, Math.floor(Number(s?.voiceXp) || 0));

  const [voiceDocs, dailyRows] = await Promise.all([
    readVoiceDocs(since),
    XpLog.aggregate(dailyPipeline({ since })).allowDiskUse(true),
  ]);
  const voiceRows = voiceActivityRows(voiceDocs, { since, baseXp });
  const ids = [...new Set([...voiceRows, ...dailyRows].map((r) => r._id).filter(Boolean))];
  const users = ids.length ? await UserXp.find({ userId: { $in: ids } }, { userId: 1, displayName: 1, username: 1 }).lean() : [];
  const names = new Map(users.map((u) => [u.userId, u]));

  const rows = mergeActivity(voiceRows, dailyRows, names);
  return {
    period,
    since: since.toISOString(),
    rows,
    approx: rows.some((r) => r.approx),
  };
}

export async function GET(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return auth.deny;

    const { searchParams } = new URL(request.url);
    const p = searchParams.get("period");
    const period = Object.hasOwn(ACTIVITY_PERIODS, p) ? p : "7d";
    const sq = searchParams.get("sort");
    const sort = ACTIVITY_SORTS.includes(sq) ? sq : "score";

    await connectToDatabase();
    let hit = cache.get(period);
    if (!hit || Date.now() - hit.at > CACHE_MS) {
      hit = { at: Date.now(), data: await compute(period) };
      cache.set(period, hit);
    }
    const { rows, ...rest } = hit.data;
    // 📌 정지 칩은 캐시 밖에서 매번 — 유저 조회에서 정지 · 해제한 것이 바로 보이게.
    //    집계로 찾는다(find 조건은 strictQuery 설정에 따라 스키마에 없는 칸이 지워져 전원이 잡힐 수 있다)
    const marks = await UserXp.aggregate([
      { $match: { $or: [{ voiceXpOff: true }, { afkMoves: { $gt: 0 } }] } },
      { $project: { _id: 0, userId: 1, displayName: 1, username: 1, voiceXpOff: 1, afkMoves: 1, afkSanctionMoves: 1, afkMovedAt: 1 } },
    ]);
    const byId = new Map(marks.map((u) => [u.userId, u]));
    const have = new Set(rows.map((r) => r.userId));
    const idle = mergeActivity(marks.filter((u) => u.afkMoves > 0 && !have.has(u.userId)).map((u) => ({ _id: u.userId })), [], byId); // 기간 안 활동 없이 이동 기록만
    const all = [...rows, ...idle].map((r) => {
      const u = byId.get(r.userId);
      return { ...r, voiceOff: u?.voiceXpOff === true, moves: u?.afkMoves || 0, sanctionMoves: u?.afkSanctionMoves || 0, movedAt: u?.afkMovedAt ? new Date(u.afkMovedAt).toISOString() : null };
    });

    return NextResponse.json({
      success: true,
      data: { ...rest, sort, total: all.length, rows: sortActivity(all, sort) },
    });
  } catch (e) {
    console.error("이상 활동 조회 오류:", e);
    return NextResponse.json({ success: false, error: "조회 중 오류가 발생했습니다." }, { status: 500 });
  }
}
