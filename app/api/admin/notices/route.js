export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import { sendAdminNotice } from "@/lib/adminNotice";
import { deleteNotice, listNotices, liveNotices, LIVE, noticeDetail } from "@/lib/adminNotices";
import { resolveTargetsOrMembers } from "@/lib/adminTargets";
import { todayKst } from "@/lib/levelSessions";
import { loadSessions } from "@/lib/levelSessionStore";
import { noticeDmPayload } from "@/lib/noticeDm";
import { CONTENT_MAX, NOTICE_KEY, NOTICE_TYPES, PEOPLE_MAX, TITLE_MAX, cleanLink, screensOf } from "@/lib/noticeKinds";
import { serverMemberCount } from "@/lib/serverMembers";
import BotStatus from "@/models/BotStatus";
import DmBlast from "@/models/DmBlast";

// 📌 관리 › 알림 발송 · 유저 조회 「알림」 — 보내기 · 목록 · 멈추기 · 지우기. 받은 사람이 보는 알림함은 app/api/notifications
//    GET            → { rows, next, live } 보낸 것(최근 순 · q type since until before) · 보내는 중
//    GET ?live=1    → { live } — 보내는 중인 것만(진행 막대)   ·   GET ?form=1 → { members, screens } 보내기 창 — 서버 전체 인원 · 단추로 열 화면(공개 중인 이벤트까지)
//    GET ?id=       → { data } 한 줄의 상세
//    POST { all: true } | { userIds: [...] } + { type, title, content, link: { label, url } }
//         한 명 → 바로 보낸다(알림함 + DM) / 두 명 이상 · 서버 전체 → 단체 발송을 만들고 봇이 한 통씩(bot/src/features/dmBlast.js)
//    PATCH { id, action: "stop" } · DELETE ?id=
const fail = (status, message, more = {}) => NextResponse.json({ success: false, message, error: message, ...more }, { status });
const day = (v) => (v && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : "");

export async function GET(request) {
  try {
    const { deny } = await requireAdmin();
    if (deny) return deny;
    const sp = new URL(request.url).searchParams;
    await connectToDatabase();
    if (sp.get("form")) {
      const [members, sessions] = await Promise.all([serverMemberCount().catch(() => 0), loadSessions().catch(() => [])]);
      return NextResponse.json({ success: true, members, screens: screensOf(sessions, todayKst()) });
    }
    if (sp.get("live")) return NextResponse.json({ success: true, live: await liveNotices() });
    const id = sp.get("id");
    if (id) {
      const data = await noticeDetail(id);
      return data ? NextResponse.json({ success: true, data }) : fail(404, "알림을 찾을 수 없습니다.");
    }
    const type = NOTICE_TYPES.includes(sp.get("type")) ? sp.get("type") : "";
    const before = day(sp.get("before"));
    const [page, live] = await Promise.all([
      listNotices({ q: sp.get("q") || "", type, since: day(sp.get("since")), until: day(sp.get("until")), before }),
      before ? null : liveNotices(),
    ]);
    return NextResponse.json({ success: true, ...page, ...(live ? { live } : {}) });
  } catch (e) {
    console.error("알림 발송 목록 오류:", e);
    return fail(500, "목록을 불러오지 못했습니다.");
  }
}

export async function POST(request) {
  try {
    const { deny, name: admin } = await requireAdmin();
    if (deny) return deny;
    const b = await request.json().catch(() => ({}));
    const type = NOTICE_TYPES.includes(b?.type) ? b.type : "안내";
    const title = String(b?.title ?? "").replace(/\s+/g, " ").trim();
    const content = String(b?.content ?? "").replace(/\r\n?/g, "\n").trim();
    if (!title || !content) return fail(400, "제목과 내용을 입력해 주세요.");
    if (title.length > TITLE_MAX) return fail(400, `제목은 ${TITLE_MAX}자까지입니다.`);
    if (content.length > CONTENT_MAX) return fail(400, `내용은 ${CONTENT_MAX.toLocaleString()}자까지입니다.`);
    if ((b?.link?.label || b?.link?.url) && !cleanLink(b.link)) return fail(400, "단추 글자와 열 화면을 확인해 주세요.");
    const link = cleanLink(b?.link);
    const all = b?.all === true;
    const ids = all ? [] : [...new Set((Array.isArray(b?.userIds) ? b.userIds : []).map((v) => String(v || "").trim()).filter((v) => /^\d{17,20}$/.test(v)))];
    if (!all && !ids.length) return fail(400, "받는 사람을 정해 주세요.");
    if (ids.length > PEOPLE_MAX) return fail(400, `한 번에 ${PEOPLE_MAX.toLocaleString()}명까지 보낼 수 있습니다.`);
    await connectToDatabase();

    if (ids.length === 1) {
      const { found } = await resolveTargetsOrMembers(ids);
      if (!found.length) return fail(404, "서버에 없는 유저입니다.");
      const who = found[0];
      const { inboxId, dmSent } = await sendAdminNotice({ userId: who.userId, name: who.username || who.displayName, type, title, content, link, sentBy: admin });
      if (!inboxId) return fail(500, dmSent ? "DM은 보냈지만 알림함에 남기지 못했습니다." : "알림을 보내지 못했습니다.");
      return NextResponse.json({ success: true, one: true, dmSent, id: `n:${inboxId}` });
    }

    // 📌 단체 알림을 보낼 줄 모르는 옛 봇이 돌고 있으면 만들지 않는다 — 만들면 아무도 집지 않아 「보내는 중」에 멈춰 있다
    const bot = await BotStatus.findOne({ key: "main" }, { can: 1 }).lean();
    if (!bot?.can?.includes("notice")) return fail(409, "지금 봇은 단체 알림을 보내지 못합니다. 봇이 새 버전으로 켜진 뒤 보내 주세요.", { bot: false });
    if (await DmBlast.exists({ key: NOTICE_KEY, status: { $in: LIVE }, "vars.title": title, "vars.content": content })) return fail(409, "같은 알림을 보내는 중입니다.");
    const doc = await DmBlast.create({
      key: NOTICE_KEY,
      vars: { type, title, content, ...(link ? { link } : {}), dm: noticeDmPayload({ type, title, content, link }) },
      target: all ? "all" : "pick",
      recipients: ids,
      total: all ? await serverMemberCount().catch(() => 0) : ids.length,
      status: "queued",
      createdBy: admin,
    });
    return NextResponse.json({ success: true, one: false, n: doc.total, id: `b:${doc._id}` });
  } catch (e) {
    console.error("알림 보내기 오류:", e);
    return fail(500, "처리 중 오류가 발생했습니다.");
  }
}

export async function PATCH(request) {
  try {
    const { deny, name: admin } = await requireAdmin();
    if (deny) return deny;
    const b = await request.json().catch(() => ({}));
    const id = /^b:([0-9a-f]{24})$/i.exec(String(b?.id || ""))?.[1];
    if (b?.action !== "stop" || !id) return fail(400, "잘못된 요청입니다.");
    await connectToDatabase();
    const r = await DmBlast.updateOne({ _id: id, status: { $in: LIVE } }, { $set: { status: "stopped", stoppedBy: admin, finishedAt: new Date() } });
    return r.modifiedCount ? NextResponse.json({ success: true }) : fail(409, "이미 끝났거나 멈춘 알림입니다.");
  } catch (e) {
    console.error("알림 멈추기 오류:", e);
    return fail(500, "처리 중 오류가 발생했습니다.");
  }
}

export async function DELETE(request) {
  try {
    const { deny } = await requireAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const n = await deleteNotice(new URL(request.url).searchParams.get("id"));
    if (n === -1) return fail(404, "알림을 찾을 수 없습니다.");
    if (n === -2) return fail(409, "보내는 중입니다. 멈춘 뒤에 지워 주세요.");
    return NextResponse.json({ success: true, deleted: n });
  } catch (e) {
    console.error("알림 지우기 오류:", e);
    return fail(500, "처리 중 오류가 발생했습니다.");
  }
}
