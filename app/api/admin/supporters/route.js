export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { denyIfNotAdmin } from "@/lib/apiAuth";
import {
  isMonthKey,
  monthKeyKST,
  getActivity,
  getActivityMany,
  getSupporterSettings,
  getSupporterGrades,
  getEvalAuto,
  fetchRoleHolders,
  defaultAvatar,
} from "@/lib/supporters";
import { daysInMonth, normInputs, scoreOf, gradeOf } from "@/lib/supporterScore";
import SupporterEval from "@/models/SupporterEval";

const pickEval = (e) =>
  e
    ? {
        grade: e.grade || "",
        xp: e.xp || 0,
        point: e.point || 0,
        note: e.note || "",
        status: e.status === "paid" ? "paid" : "draft",
        paidAt: e.paidAt || null,
        scores: e.scores && typeof e.scores === "object" ? e.scores : null,
      }
    : null;

// ── [조회] 월별 서포터즈 표 — 역할 보유자 전원 + 그 달 활동 + 기존 평가 ──
//    ?month=YYYY-MM (없으면 이번 달), ?refresh=1 이면 멤버 캐시를 무시한다
export async function GET(request) {
  try {
    const deny = await denyIfNotAdmin();
    if (deny) return deny;
    await connectToDatabase();

    const sp = new URL(request.url).searchParams;
    const month = sp.get("month") || monthKeyKST();
    if (!isMonthKey(month)) {
      return NextResponse.json({ success: false, error: "월 형식이 올바르지 않습니다." }, { status: 400 });
    }
    const [settings, grades] = await Promise.all([getSupporterSettings(), getSupporterGrades()]);
    // 📌 2026-12-05 평가표 — 등급표 · 그 달 날 수도 함께(화면이 고치는 동안 점수를 미리 계산한다)
    const base = { success: true, month, goals: settings.goals, baseXp: settings.baseXp, roleId: settings.roleId, grades, monthDays: daysInMonth(month) };

    if (!settings.roleId) {
      return NextResponse.json({ ...base, rows: [], message: "서포터즈 역할이 지정되지 않았습니다" });
    }

    const holders = await fetchRoleHolders(settings.roleId, sp.get("refresh") === "1");
    const ids = holders.map((h) => h.userId);

    // 그 달 평가는 역할을 이미 잃은 사람 것도 함께 본다 — 지급 기록이 표에서 사라지면 안 된다
    const [activity, evals] = await Promise.all([
      getActivityMany(ids, month),
      SupporterEval.find({ month }).lean(),
    ]);
    const evalBy = new Map(evals.map((e) => [e.userId, e]));
    const known = new Set(ids);
    const auto = await getEvalAuto([...ids, ...evals.map((e) => e.userId).filter((id) => !known.has(id))], month);

    const rows = holders.map((h) => {
      const a = activity.get(h.userId) || { chatCount: 0, voiceMin: 0 };
      return { ...h, chatCount: a.chatCount, voiceMin: a.voiceMin, auto: auto.get(h.userId), eval: pickEval(evalBy.get(h.userId)) };
    });
    for (const e of evals) {
      if (known.has(e.userId)) continue;
      rows.push({
        userId: e.userId,
        name: e.userName || e.userId,
        avatar: defaultAvatar(e.userId),
        chatCount: e.chatCount || 0,
        voiceMin: e.voiceMin || 0,
        auto: auto.get(e.userId),
        eval: pickEval(e),
        left: true, // 현재 역할 보유자가 아님 — 평가 기록만 남은 사람
      });
    }
    rows.sort((x, y) => (x.name || "").localeCompare(y.name || "", "ko"));

    return NextResponse.json({ ...base, rows });
  } catch (e) {
    console.error("서포터즈 표 조회 오류:", e);
    return NextResponse.json({ success: false, error: e?.message || "조회 중 오류가 발생했습니다." }, { status: 500 });
  }
}

// 숫자 입력은 0 이상 정수로
//    📌 2026-10-04 "상한을 없앱니다(숫자가 깨지지 않는 한도만)" — 1,000만을 넘게 적으면 말없이 1,000만으로 잘라 저장하던 것을 없앴다.
//       남은 끝은 소수 · 지수 표기로 숫자가 깨지지 않게 막는 한도(1조 — 퀘스트 숫자 칸과 같은 값)뿐
const EVAL_NUM_MAX = 1_000_000_000_000;
const num = (v, def, max = EVAL_NUM_MAX) => {
  // 빈 칸·null 은 "입력 안 함" — 0 이 아니라 기본값으로 (Number("") 은 0 이라 그냥 두면 0 XP 가 저장·지급된다)
  if (v === "" || v == null) return def;
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(0, Math.floor(n)));
};
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// ── [저장] 평가 초안 upsert — 이미 지급된 달은 잠근다(409) ──
//    body { userId, userName, month, care, events, manner, activeDays, adjust, adjustNote, xp, point, note }
//    📌 2026-12-05 평가표 — 등급은 화면이 보낸 값을 믿지 않고 서버가 점수로 다시 정한다(lib/supporterScore.js).
//       xp · point 가 null(빈 칸)이면 그 등급의 값, 숫자면 관리자가 바꾼 값(xpManual · pointManual 로 남긴다)
export async function PUT(request) {
  try {
    const deny = await denyIfNotAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const b = await request.json().catch(() => ({}));

    const userId = str(b.userId, 32);
    const month = str(b.month, 7);
    if (!userId || !isMonthKey(month)) {
      return NextResponse.json({ success: false, error: "대상과 월을 확인해 주세요." }, { status: 400 });
    }

    // 활동 스냅샷 — XpLog 는 60일 뒤 사라지므로 평가 시점 값을 함께 굳힌다
    const [settings, grades, activity, autoMap] = await Promise.all([
      getSupporterSettings(),
      getSupporterGrades(),
      getActivity(userId, month),
      getEvalAuto([userId], month),
    ]);
    const monthDays = daysInMonth(month);
    const auto = autoMap.get(userId);
    const inputs = normInputs(b, monthDays);
    const sc = scoreOf({ act: activity, goals: settings.goals, auto, inputs, monthDays });
    const g = gradeOf(sc.total, grades, sc.removed);
    const xpManual = b.xp !== "" && b.xp != null;
    const pointManual = b.point !== "" && b.point != null;
    const now = new Date();

    let doc;
    try {
      // paid 문서는 필터에 걸리지 않아 upsert 가 새 문서를 만들려다 유니크 인덱스에 막힌다 → 11000 → 409.
      // 조회 후 저장 사이에 지급이 끼어들어도 같은 길로 막힌다.
      doc = await SupporterEval.findOneAndUpdate(
        { userId, month, status: { $ne: "paid" } },
        {
          $set: {
            userName: str(b.userName, 100),
            grade: g.grade,
            xp: num(b.xp, g.xp),
            point: num(b.point, g.point),
            note: str(b.note, 1000),
            scores: {
              inputs, auto, goal: sc.goal, items: sc.items, base: sc.base, report: sc.report, adjust: sc.adjust,
              penalty: sc.penalty, total: sc.total, removed: sc.removed, xpManual, pointManual,
            },
            chatCount: activity.chatCount,
            voiceMin: activity.voiceMin,
            status: "draft",
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true, new: true }
      ).lean();
    } catch (e) {
      if (e?.code === 11000) {
        return NextResponse.json({ success: false, error: "이미 지급된 달은 수정할 수 없습니다." }, { status: 409 });
      }
      throw e;
    }

    return NextResponse.json({
      success: true,
      eval: { ...pickEval(doc), userId, month, chatCount: doc.chatCount, voiceMin: doc.voiceMin },
    });
  } catch (e) {
    console.error("서포터즈 평가 저장 오류:", e);
    return NextResponse.json({ success: false, error: "저장 중 오류가 발생했습니다." }, { status: 500 });
  }
}
