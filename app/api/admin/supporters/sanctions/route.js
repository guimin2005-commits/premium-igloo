export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import { adminSanction, listSanctions, mergeSanction, resolveAvatar, validateSanction } from "@/lib/supporterSanctions";
import SupporterSanction from "@/models/SupporterSanction";

const bad = (error, status = 400) => NextResponse.json({ success: false, error }, { status });

// ── [조회] 제재 기록 전부(숨긴 것 포함) — 시작 시각 최신순 ──
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return auth.deny;
    await connectToDatabase();

    const now = new Date();
    const rows = await listSanctions({ limit: 0 });
    return NextResponse.json({ success: true, items: rows.map((d) => adminSanction(d, now)) });
  } catch (e) {
    console.error("서포터즈 제재 기록 관리 조회 오류:", e);
    return bad("조회 중 오류가 발생했습니다.", 500);
  }
}

// ── [추가] body { name, targetId, action, from, until, reason, visible } — 시각은 ISO(+09:00) ──
export async function POST(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return auth.deny;

    const b = await request.json().catch(() => null);
    if (!b || typeof b !== "object") return bad("입력을 확인해 주세요.");
    const v = validateSanction(b);
    if (!v.ok) return bad(v.error);
    await connectToDatabase();

    const avatar = (await resolveAvatar(v.value.targetId)) ?? "";
    const doc = await SupporterSanction.create({ ...v.value, avatar, createdBy: auth.name || "" });
    return NextResponse.json({ success: true, item: adminSanction(doc.toObject()) });
  } catch (e) {
    console.error("서포터즈 제재 기록 추가 오류:", e);
    return bad("저장 중 오류가 발생했습니다.", 500);
  }
}

// ── [수정] body { id, ...고칠 칸 } — 보낸 칸만 기존 값 위에 덮어 다시 검증한다. 사진은 저장할 때마다 다시 받는다 ──
export async function PATCH(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return auth.deny;

    const b = await request.json().catch(() => null);
    if (!b || typeof b !== "object") return bad("입력을 확인해 주세요.");
    const id = typeof b.id === "string" ? b.id : "";
    if (!mongoose.isValidObjectId(id)) return bad("대상을 확인해 주세요.");
    await connectToDatabase();

    const cur = await SupporterSanction.findById(id).lean();
    if (!cur) return bad("해당 기록을 찾을 수 없습니다.", 404);
    const v = mergeSanction(cur, b);
    if (!v.ok) return bad(v.error);

    // 디스코드 확인이 실패하면(null) 같은 사람일 때만 예전 사진을 둔다
    const got = await resolveAvatar(v.value.targetId);
    const avatar = got ?? (v.value.targetId === (cur.targetId || "") ? cur.avatar || "" : "");

    const doc = await SupporterSanction.findByIdAndUpdate(id, { $set: { ...v.value, avatar } }, { returnDocument: "after" }).lean();
    if (!doc) return bad("해당 기록을 찾을 수 없습니다.", 404);
    return NextResponse.json({ success: true, item: adminSanction(doc) });
  } catch (e) {
    console.error("서포터즈 제재 기록 수정 오류:", e);
    return bad("저장 중 오류가 발생했습니다.", 500);
  }
}

// ── [삭제] ?id= ──
export async function DELETE(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return auth.deny;

    const id = new URL(request.url).searchParams.get("id") || "";
    if (!mongoose.isValidObjectId(id)) return bad("대상을 확인해 주세요.");
    await connectToDatabase();

    const doc = await SupporterSanction.findByIdAndDelete(id).lean();
    if (!doc) return bad("해당 기록을 찾을 수 없습니다.", 404);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("서포터즈 제재 기록 관리 삭제 오류:", e);
    return bad("삭제 중 오류가 발생했습니다.", 500);
  }
}
