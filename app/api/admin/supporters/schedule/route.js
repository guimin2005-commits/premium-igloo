export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import { isMonthKey, monthKeyKST } from "@/lib/supporters";
import { adminSchedule, listMonthSchedules, mergeSchedule, validateSchedule } from "@/lib/supporterSchedule";
import SupporterSchedule from "@/models/SupporterSchedule";

const bad = (error, status = 400) => NextResponse.json({ success: false, error }, { status });

// ── [조회] 그 달에 걸친 일정 — ?month=YYYY-MM (없으면 이번 달) ──
export async function GET(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return auth.deny;

    const month = new URL(request.url).searchParams.get("month") || monthKeyKST();
    if (!isMonthKey(month)) return bad("월 형식이 올바르지 않습니다.");
    await connectToDatabase();

    const rows = await listMonthSchedules(month);
    return NextResponse.json({ success: true, month, items: rows.map(adminSchedule) });
  } catch (e) {
    console.error("서포터즈 일정 관리 조회 오류:", e);
    return bad("조회 중 오류가 발생했습니다.", 500);
  }
}

// ── [추가] body { title, kind, start, end, time, memo } ──
export async function POST(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return auth.deny;

    const b = await request.json().catch(() => null);
    if (!b || typeof b !== "object") return bad("입력을 확인해 주세요.");
    const v = validateSchedule(b);
    if (!v.ok) return bad(v.error);
    await connectToDatabase();

    const doc = await SupporterSchedule.create({ ...v.value, createdBy: auth.name || "" });
    return NextResponse.json({ success: true, item: adminSchedule(doc.toObject()) });
  } catch (e) {
    console.error("서포터즈 일정 추가 오류:", e);
    return bad("저장 중 오류가 발생했습니다.", 500);
  }
}

// ── [수정] body { id, ...고칠 칸 } — 보낸 칸만 기존 값 위에 덮어 다시 검증한다 ──
export async function PATCH(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return auth.deny;

    const b = await request.json().catch(() => null);
    if (!b || typeof b !== "object") return bad("입력을 확인해 주세요.");
    const id = typeof b.id === "string" ? b.id : "";
    if (!mongoose.isValidObjectId(id)) return bad("대상을 확인해 주세요.");
    await connectToDatabase();

    const cur = await SupporterSchedule.findById(id).lean();
    if (!cur) return bad("해당 일정을 찾을 수 없습니다.", 404);
    const v = mergeSchedule(cur, b);
    if (!v.ok) return bad(v.error);

    const doc = await SupporterSchedule.findByIdAndUpdate(id, { $set: v.value }, { returnDocument: "after" }).lean();
    if (!doc) return bad("해당 일정을 찾을 수 없습니다.", 404);
    return NextResponse.json({ success: true, item: adminSchedule(doc) });
  } catch (e) {
    console.error("서포터즈 일정 수정 오류:", e);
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

    const doc = await SupporterSchedule.findByIdAndDelete(id).lean();
    if (!doc) return bad("해당 일정을 찾을 수 없습니다.", 404);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("서포터즈 일정 삭제 오류:", e);
    return bad("삭제 중 오류가 발생했습니다.", 500);
  }
}
