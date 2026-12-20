import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import { isAdminViewer } from "@/lib/adminViewServer";
import { denyIfLevelClosed } from "@/lib/levelAccess";
import { denyIfMaintenance } from "@/lib/apiAuth";
import { denyIfXpStopped } from "@/lib/xpStop";
import { resolveCoinConfig } from "@/lib/eventCoin";

// 📌 이벤트 코인 쓰기 입구 공용 — 이벤트 패스 받기(app/api/event-pass/claim)와 같은 입구: 점검 · LEVEL 비공개 · XP 획득 중단이면 받지 않는다
export const fail = (status, error, code) => NextResponse.json({ ok: false, error, ...(code ? { code } : {}) }, { status });
async function relay(res) {
  let j = {};
  try {
    j = await res.clone().json();
  } catch {}
  return fail(res.status, j?.error || j?.message || "지금은 할 수 없습니다.", j?.code);
}
// → { deny } | { session, userId, userName, isAdmin, cfg }
export async function coinGate() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return { deny: fail(401, "로그인이 필요합니다.") };
  const maint = await denyIfMaintenance(session);
  if (maint) return { deny: await relay(maint) };
  await connectToDatabase();
  const closed = await denyIfLevelClosed(session);
  if (closed) return { deny: await relay(closed) };
  const userId = session.user.id;
  const stopped = await denyIfXpStopped(userId);
  if (stopped) return { deny: await relay(stopped) };
  const isAdmin = await isAdminViewer(session);
  const { cfg } = await resolveCoinConfig({ isAdmin });
  if (!cfg) return { deny: fail(409, "진행 중인 이벤트가 없습니다.") };
  return { session, userId, userName: session.user.name || "", isAdmin, cfg };
}
