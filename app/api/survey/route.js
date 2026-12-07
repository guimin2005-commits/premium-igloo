export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import Post from "@/models/Post";
import SurveyResponse from "@/models/SurveyResponse";
import { authOptions } from "@/lib/authOptions";
// 📌 응답 전체 조회 · 숨김 대회 제출 우회는 「유저 화면으로 보기」를 따른다(켜면 일반 유저와 같다). 응답 삭제는 requireAdmin 그대로
import { isAdminViewer } from "@/lib/adminViewServer";
import { requireAdmin, denyIfMaintenance } from "@/lib/apiAuth";

// [조회] ?postId=... — 본인 제출 여부 / 관리자는 전체 응답
export async function GET(request) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const postId = searchParams.get("postId");
    if (!postId) return NextResponse.json({ success: false, message: "postId가 필요합니다." }, { status: 400 });

    const session = await getServerSession(authOptions);
    const isAdmin = await isAdminViewer(session);

    if (searchParams.get("all") === "1") {
      // 통계/응답 전체 조회는 관리자 전용
      if (!isAdmin) return NextResponse.json({ success: false, message: "관리자만 조회할 수 있습니다." }, { status: 403 });
      const [list, post] = await Promise.all([
        SurveyResponse.find({ postId }).sort({ createdAt: -1 }),
        Post.findById(postId).select("title tournamentGame tournamentDate survey"),
      ]);
      return NextResponse.json({ success: true, data: list, count: list.length, post });
    }

    // 일반 유저: 본인 제출 여부만
    const userId = session?.user?.id;
    const mine = userId ? await SurveyResponse.findOne({ postId, userId }) : null;
    const count = await SurveyResponse.countDocuments({ postId });
    return NextResponse.json({ success: true, mine, count });
  } catch (e) {
    return NextResponse.json({ success: false, message: e.message }, { status: 500 });
  }
}

// [제출] 설문 응답 저장
export async function POST(request) {
  try {
    await connectToDatabase();
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ success: false, message: "로그인이 필요합니다." }, { status: 401 });
    const maint = await denyIfMaintenance(session);
    if (maint) return maint;

    const { postId, answers, privacyAgreed } = await request.json();
    if (!postId) return NextResponse.json({ success: false, message: "postId가 필요합니다." }, { status: 400 });

    // 배너 그림(data:)은 쓰지 않으므로 빼고 읽는다 — 무거운 배너 하나에 몇 초씩 걸렸다(2026-12-07 lib/postBanner.js)
    const post = await Post.findById(postId).select("-bannerUrl");
    // 가린 글·공개 시각 전 예약 글은 상세처럼 설문도 닫혀 있다 — 관리자로 볼 때만 통과
    const unpublished = !!post && (post.hidden || (!!post.publishAt && new Date(post.publishAt) > new Date()));
    if (!post || !post.survey?.enabled || (unpublished && !(await isAdminViewer(session)))) {
      return NextResponse.json({ success: false, message: "설문이 열려 있지 않습니다." }, { status: 400 });
    }
    if (post.survey.closed) {
      return NextResponse.json({ success: false, message: "설문 접수가 마감되었습니다." }, { status: 403 });
    }

    const userId = session.user.id || "";
    if (userId) {
      const dup = await SurveyResponse.findOne({ postId, userId });
      if (dup) return NextResponse.json({ success: false, message: "이미 제출한 설문입니다." }, { status: 409 });
    }

    // 필수 항목 검증 (서버에서도 확인) — 설명(note) 블록은 응답 대상이 아님
    const askable = post.survey.questions.filter((q) => q.type !== "note");
    const byId = new Map((answers || []).map((a) => [a.qid, a]));
    for (const q of askable) {
      if (!q.required) continue;
      const v = byId.get(q.qid)?.value;
      const empty = v === undefined || v === null || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && v.length === 0);
      if (empty) return NextResponse.json({ success: false, message: `필수 항목을 입력해주세요: ${q.label}` }, { status: 400 });
    }

    // 📌 개인정보 수집·이용 동의 — 켜져 있으면 동의 없이는 접수하지 않는다 (서버에서도 확인)
    const privacy = post.survey.privacy;
    const needConsent = !!privacy?.enabled;
    if (needConsent && privacyAgreed !== true) {
      return NextResponse.json({ success: false, message: "개인정보 수집 및 이용에 동의해야 참가 신청할 수 있습니다." }, { status: 400 });
    }

    const saved = await SurveyResponse.create({
      postId,
      userId,
      userName: session.user.name || "",
      avatar: session.user.image || "",
      answers: askable.map((q) => ({
        qid: q.qid,
        label: q.label,
        type: q.type,
        value: byId.get(q.qid)?.value ?? (q.type === "multi" ? [] : ""),
      })),
      privacyConsent: needConsent
        ? {
            agreed: true,
            at: new Date(),
            // 나중에 안내문이 수정돼도 "이 사람이 동의한 내용"은 그대로 남는다
            snapshot: [privacy.title, privacy.body, privacy.confirmLabel].filter(Boolean).join("\n\n"),
          }
        : { agreed: false, at: null, snapshot: "" },
    });

    return NextResponse.json({ success: true, data: saved });
  } catch (e) {
    if (e?.code === 11000) return NextResponse.json({ success: false, message: "이미 제출한 설문입니다." }, { status: 409 });
    return NextResponse.json({ success: false, message: e.message }, { status: 500 });
  }
}

// [삭제] 관리자 — 응답 삭제
export async function DELETE(request) {
  try {
    const { deny } = await requireAdmin();
    if (deny) return NextResponse.json({ success: false, message: "관리자만 삭제할 수 있습니다." }, { status: 403 });
    await connectToDatabase();
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return NextResponse.json({ success: false }, { status: 400 });
    await SurveyResponse.findByIdAndDelete(id);
    return NextResponse.json({ success: true });
  } catch (e) {
    return NextResponse.json({ success: false, message: e.message }, { status: 500 });
  }
}
