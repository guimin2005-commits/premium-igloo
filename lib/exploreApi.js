import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import { isAdminViewer } from "@/lib/adminViewServer";
import { denyIfLevelClosed } from "@/lib/levelAccess";
import { denyIfMaintenance } from "@/lib/apiAuth";
import { denyIfXpStopped } from "@/lib/xpStop";
import { EXPLORE_ON } from "@/lib/wip";

// 📌 항해 쓰기 API 공용 입구 — 이벤트 패스 · 친구 초대 받기와 같다: 로그인 → 점검 → LEVEL 비공개 → XP 획득 중단 차례로 막는다.
//    지급 기록 이름은 계정 이름(session.user.name — 다른 보상 Payout.userName 과 같다)
export const serverNickName = (session) => session?.user?.name || "";
const fail = (status, error, extra = {}) => NextResponse.json({ ok: false, error, ...extra }, { status });
async function relay(res) {
  let j = {};
  try {
    j = await res.clone().json();
  } catch {}
  return fail(res.status, j?.error || j?.message || "지금은 할 수 없습니다.", j?.code ? { code: j.code } : {});
}
//    📌 12/30 xpStop: false — 시즌 3 시작 영상을 봤다고 적을 때만(app/api/explore/opening). 보상이 없는 기록이라 XP 획득 중단인 사람도 적는다(안 그러면 들어올 때마다 영상이 다시 뜬다)
export async function exploreGate({ xpStop = true } = {}) {
  // 📌 EXPLORE_ON(lib/wip — 본 사이트는 아직 꺼 둠) 이 false 면 세션 · DB 보다 먼저 404(관리자 시험판도 없음)
  if (!EXPLORE_ON) return { deny: fail(404, "지금은 항해를 할 수 없습니다.") };
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return { deny: fail(401, "로그인이 필요합니다.") };
  const maint = await denyIfMaintenance(session);
  if (maint) return { deny: await relay(maint) };
  await connectToDatabase();
  const closed = await denyIfLevelClosed(session);
  if (closed) return { deny: await relay(closed) };
  const isAdmin = await isAdminViewer(session);
  const userId = session.user.id;
  const stopped = xpStop ? await denyIfXpStopped(userId) : null;
  if (stopped) return { deny: await relay(stopped) };
  return { userId, userName: serverNickName(session), isAdmin };
}
export const exploreFail = fail;
