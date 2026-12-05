export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import ExploreEvent from "@/models/ExploreEvent";
import { normalizeEvent, checkEvent, clearEventCache, exploreAdminState } from "@/lib/explore";

// 📌 항해 사건 추가 · 고치기 · 지우기(관리자) — 사건은 운영자가 정한다(2026-11-07). 이미 만난 사람의 사건은 복사본이라 고치거나 지워도 그대로다.
//    POST { event } 추가 · PUT { id, event } 고치기(온 칸 전체) · PATCH { id, enabled } 켜고 끄기 · DELETE ?id= 지우기 → 전부 GET /api/admin/explore 와 같은 본문
const fail = (status, error) => NextResponse.json({ ok: false, error }, { status });
async function relay(res) {
  let j = {};
  try {
    j = await res.clone().json();
  } catch {}
  return fail(res.status, j?.error || j?.message || "권한이 없습니다.");
}
const done = async (auth) => {
  clearEventCache();
  return NextResponse.json({ ok: true, ...(await exploreAdminState(auth.userId)) });
};

export async function POST(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return relay(auth.deny);
    await connectToDatabase();
    const b = await request.json().catch(() => ({}));
    const e = normalizeEvent(b?.event);
    const bad = checkEvent(e);
    if (bad) return fail(400, bad);
    await ExploreEvent.create(e);
    return done(auth);
  } catch (err) {
    console.error("항해 사건 추가 오류:", err);
    return fail(500, "저장 중 오류가 발생했습니다.");
  }
}

export async function PUT(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return relay(auth.deny);
    await connectToDatabase();
    const b = await request.json().catch(() => ({}));
    if (!mongoose.isValidObjectId(String(b?.id || ""))) return fail(400, "사건을 찾을 수 없습니다.");
    const e = normalizeEvent(b?.event);
    const bad = checkEvent(e);
    if (bad) return fail(400, bad);
    const r = await ExploreEvent.updateOne({ _id: b.id }, { $set: { ...e, updatedAt: new Date() } });
    if (!r.matchedCount) return fail(404, "사건을 찾을 수 없습니다.");
    return done(auth);
  } catch (err) {
    console.error("항해 사건 저장 오류:", err);
    return fail(500, "저장 중 오류가 발생했습니다.");
  }
}

export async function PATCH(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return relay(auth.deny);
    await connectToDatabase();
    const b = await request.json().catch(() => ({}));
    if (!mongoose.isValidObjectId(String(b?.id || ""))) return fail(400, "사건을 찾을 수 없습니다.");
    await ExploreEvent.updateOne({ _id: b.id }, { $set: { enabled: !!b.enabled, updatedAt: new Date() } });
    return done(auth);
  } catch (err) {
    console.error("항해 사건 켜기 오류:", err);
    return fail(500, "저장 중 오류가 발생했습니다.");
  }
}

export async function DELETE(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return relay(auth.deny);
    await connectToDatabase();
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!mongoose.isValidObjectId(id)) return fail(400, "사건을 찾을 수 없습니다.");
    await ExploreEvent.deleteOne({ _id: id });
    return done(auth);
  } catch (err) {
    console.error("항해 사건 삭제 오류:", err);
    return fail(500, "삭제 중 오류가 발생했습니다.");
  }
}
