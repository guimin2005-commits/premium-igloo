export const dynamic = "force-dynamic";

// 📌 2026-12-05 서포터즈 평가표 등급표 — 관리 › 서포터즈 › 설정 「등급표」.
//    Setting key "supporterGrades"(초안 키 아님 · 실사이트와 같은 값) = [{ grade: "S"~"D", min, xp, point }] 다섯 줄.
//    GET → { grades }(없으면 기본 등급표) · PUT { grades } → 통째로 바꾼다. 이미 저장한 평가의 등급 · 지급액은 다시 저장할 때 새 표를 따른다
import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { denyIfNotAdmin } from "@/lib/apiAuth";
import Setting from "@/models/Setting";
import { getSupporterGrades, SUPPORTER_GRADES_KEY } from "@/lib/supporters";
import { checkGrades } from "@/lib/supporterScore";

export async function GET() {
  try {
    const deny = await denyIfNotAdmin();
    if (deny) return deny;
    await connectToDatabase();
    return NextResponse.json({ success: true, grades: await getSupporterGrades() });
  } catch (e) {
    console.error("서포터즈 등급표 조회 오류:", e);
    return NextResponse.json({ success: false, error: "등급표를 불러오지 못했습니다." }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    const deny = await denyIfNotAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const b = await request.json().catch(() => ({}));
    const { grades, error } = checkGrades(b?.grades);
    if (error) return NextResponse.json({ success: false, error }, { status: 400 });
    await Setting.updateOne({ key: SUPPORTER_GRADES_KEY }, { $set: { value: grades, updatedAt: new Date() } }, { upsert: true });
    return NextResponse.json({ success: true, grades });
  } catch (e) {
    console.error("서포터즈 등급표 저장 오류:", e);
    return NextResponse.json({ success: false, error: "등급표를 저장하지 못했습니다." }, { status: 500 });
  }
}
