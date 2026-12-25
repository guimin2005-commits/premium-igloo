export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import Notification from "@/models/Notification";

// 📌 내 알림함 — 목록 · 한 건 · 읽음 · 전체 삭제. 보내기 · 보낸 목록 · 지우기는 관리 › 알림 발송(app/api/admin/notices)
//    보낸 관리자 이름(sentBy)은 응답에서 뺀다 — 유저에게 발신은 「고급 이글루 운영팀」만
const HIDE = { sentBy: 0 };

// 📌 본인 알림 조건 — 요청이 보낸 닉네임 · ID 가 아니라 서버 세션으로 정한다.
//    예전엔 쿼리의 user · id 를 그대로 믿어서, 닉네임만 알면 남의 알림을 읽고 읽음 처리할 수 있었다.
//    ID 로 찾고, 이름은 ID 가 비어 있는 옛 알림에만 쓴다 — 이름으로 넓게 찾으면 같은 이름을 예전에 쓰던
//    다른 사람(ID 가 다른)에게 간 경고 · 제재가 내 알림함에 섞였다.
function mineFilter(session: any) {
  const or: any[] = [];
  if (session?.user?.id) or.push({ recipientId: String(session.user.id) });
  if (session?.user?.name) or.push({ recipientName: session.user.name, recipientId: { $in: ["", null] } });
  return or.length ? { $or: or } : null;
}

// ── [조회] 내 알림 목록 ──────────────
export async function GET(request: Request) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    // 내 알림 목록 (닉네임 또는 디스코드 ID로 매칭 — 닉네임 변경에도 안전). 대상은 세션으로만 정한다
    const me: any = await getServerSession(authOptions);
    const mine = mineFilter(me);
    if (!mine) {
      return NextResponse.json({ success: false, error: "로그인이 필요합니다.", data: [] }, { status: 401 });
    }
    // 📌 한 건(?one=<id> — 알림 상세). 전체 삭제로 숨긴 것도 연다(주소로 들어온 경우)
    const one = searchParams.get("one");
    if (one) {
      if (!/^[0-9a-f]{24}$/i.test(one)) return NextResponse.json({ success: true, data: null });
      const doc = await Notification.findOne({ _id: one, ...mine }, HIDE).lean();
      return NextResponse.json({ success: true, data: doc || null });
    }
    // 유저가 전체 삭제로 숨긴 것은 빼고 (hiddenAt 이 없거나 null). 📌 2026-10-31 봇 DM 도 쌓이므로(90일) 최근 200건까지
    const list = await Notification.find({ ...mine, hiddenAt: null }, HIDE).sort({ createdAt: -1 }).limit(200).lean();
    return NextResponse.json({ success: true, data: list });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// ── [읽음] 유저가 알림 확인 처리 — 본인 알림만 (세션 기준) ──────────
export async function PATCH(request: Request) {
  try {
    const session: any = await getServerSession(authOptions);
    const mine = mineFilter(session);
    if (!mine) return NextResponse.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });
    // 📌 읽음 · 숨김(아래 DELETE ?mine=all)은 점검 중에도 막지 않는다 — 내 알림함 정리일 뿐이고,
    //    점검 화면에서도 상단 종은 보여 '전체 삭제'를 누를 수 있다(막으면 화면만 비고 새로고침하면 되살아난다)
    await connectToDatabase();
    const body = await request.json();

    // 전체 읽음
    if (body.markAll) {
      await Notification.updateMany(
        { ...mine, read: false },
        { read: true, readAt: new Date() }
      );
      return NextResponse.json({ success: true });
    }

    // 단건 읽음
    if (body.id) {
      const updated = await Notification.findOneAndUpdate(
        { _id: body.id, ...mine },
        { read: true, readAt: new Date() },
        { new: true, projection: HIDE }
      );
      return NextResponse.json({ success: true, data: updated });
    }

    return NextResponse.json({ success: false, error: "잘못된 요청입니다." }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// ── [삭제] 내 알림 전체 삭제(?mine=all) ─────────
export async function DELETE(request: Request) {
  try {
    const session: any = await getServerSession(authOptions);
    // 📌 내 알림 전체 삭제 — 본인 것만(세션 기준). 문서를 지우지 않고 hiddenAt 으로 숨긴다 —
    //    경고 · 제재 같은 발송 기록은 운영 근거라 유저가 지워도 관리자 쪽에는 남아야 한다.
    if (new URL(request.url).searchParams.get("mine") === "all") {
      const mine = mineFilter(session);
      if (!mine) return NextResponse.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });
      await connectToDatabase();
      const now = new Date();
      // 안 읽은 채로 지운 것은 읽음으로 — 읽은 시각이 이미 있는 것은 건드리지 않는다
      await Notification.updateMany({ ...mine, hiddenAt: null, read: false }, { read: true, readAt: now });
      const r = await Notification.updateMany({ ...mine, hiddenAt: null }, { hiddenAt: now });
      return NextResponse.json({ success: true, deleted: r.modifiedCount || 0 });
    }
    return NextResponse.json({ success: false, error: "잘못된 요청입니다." }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
