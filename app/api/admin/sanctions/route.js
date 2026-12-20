export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import UserXp from "@/models/UserXp";
import AfkLog from "@/models/AfkLog";
import BotSetting from "@/models/BotSetting";
import { afkFirstMin, SANCTIONED_QUERY, SANCTION_STEP_MIN, SANCTION_FLOOR_MIN } from "@/lib/afkCheck";
import { xpStopRecord } from "@/lib/xpStop";
import Sanction from "@/models/Sanction";
import { fetchGuildMember } from "@/lib/discordMember";
import { TIMEOUT_MAX_MIN, memberModState, modPreflight, timeoutMember, kickMember, banMember, unbanMember } from "@/lib/discordModeration";
import { sendAdminNotice } from "@/lib/adminNotice";

// 📌 관리 › 제재 · 잠수(app/admin/sanctions) — 2026-10-13 운영자 "제재 먹은 유저나 내보내진 유저 볼 수 있게 기록창"
//    GET          → { rule, sanctioned: [제재 중], moved: [잠수 채널로 옮겨진 적 있는 유저] }
//    GET ?userId= → { rule, user: 그 유저 줄(제재 · 이동 — 기록이 없으면 null), logs: [그 유저 이동 기록 최근 50줄] } — 상세 칸
//      · 제재 중 = 봇 잠수 확인과 같은 조건(lib/afkCheck.js SANCTIONED_QUERY) — 음성 XP 정지 · XP 획득 중단(진행 · 예약 · 기간 끝남 · 해제 안 함)
//        중단 상태 판정은 lib/xpStop.js xpStopRecord(유저 조회와 같은 판정)
//      · 이동 = 봇이 잠수 확인에 응답하지 않은 사람을 서버 잠수 채널로 옮긴 것(UserXp.afkMoves · afkSanctionMoves · afkMovedAt, AfkLog)
//    📌 2026-10-17 「이동 기록」 탭을 상세 칸으로 옮겼다 — 전체 최근 300줄 대신 고른 유저의 기록만 읽는다
//    POST { userId, action: "resetAfk" } → 이동 횟수(전체 · 제재 중)를 0 으로. 기록(AfkLog)은 그대로 둔다.
//      봇은 제재 목록을 5분마다 읽으므로 지운 횟수는 늦어도 5분 뒤부터 첫 확인 시간에 반영된다
//    제재 해제는 유저 조회와 같은 API — 음성 XP 정지 ../users/voice-stop · XP 획득 중단 ../users/xp-stop
//    📌 2026-11-14 디스코드 제재(.claude/notes/admin-sanctions-contract.md 「서버」) — 경고 · 타임아웃 · 추방 · 차단은 Sanction 에 한 줄씩
//      GET 응답에 mod: 살아 있는 타임아웃(until > 지금 · 해제 안 함) · 차단(해제 안 함) / GET ?userId= 에 mod(최근 50) · discord(memberModState)
//      POST { userId, action, reason?, minutes?, name?, notice?: { send, dm, title, content } }
//        warn: 기록 → 알림 · timeout: 사전 확인 → 디스코드 + 다시 읽어 확인 → 기록 → 알림 · kick/ban: 사전 확인 → 알림 → 디스코드 → 기록
//        untimeout/unban: 디스코드 해제(이미 풀려 있으면 성공) → 살아 있는 같은 종류 기록에 liftedAt · liftedBy(알림 없음)
//        notice: 알림만(notice.send 무시, 기록 없음) — 음성 XP 정지 · XP 획득 중단을 건 뒤 화면이 부른다
//        디스코드가 거절하면 기록하지 않는다. 응답 { success, data: { sanction, discord, notice } } / 실패 { success:false, error, code }
const SNOWFLAKE = /^\d{5,25}$/;
const USER_FIELDS = {
  userId: 1, displayName: 1, username: 1,
  voiceXpOff: 1, voiceXpOffAt: 1, voiceXpOffBy: 1,
  xpStopFrom: 1, xpStopUntil: 1, xpStopBy: 1, xpStopReason: 1,
  afkMoves: 1, afkSanctionMoves: 1, afkMovedAt: 1,
};
const LOG_LIMIT = 50;
const iso = (d) => (d ? new Date(d).toISOString() : null);
const num = (v) => Math.max(0, Number(v) || 0);
// SANCTIONED_QUERY 와 같은 조건(문서 하나)
const isSanctioned = (u) => u?.voiceXpOff === true || u?.xpStopUntil != null;

// 📌 2026-12-07 첫 확인은 경우마다(혼자 · 2인 이상 마이크 끔, lib/afkCheck afkFirstMin) — 제재 중 시작 값도 경우마다 다르다(그 경우 값과 30분 중 짧은 쪽)
async function ruleOf() {
  const s = await BotSetting.findOne({ key: "main" }, { afkCheckSanctionMin: 1, afkCheckFirstMin: 1, afkCheckMutedMin: 1, afkCheckOn: 1 }).lean();
  const cfg = { afkCheckSanctionMin: s?.afkCheckSanctionMin, afkCheckFirstMin: s?.afkCheckFirstMin, afkCheckMutedMin: s?.afkCheckMutedMin };
  const baseMin = Math.max(1, Number(s?.afkCheckSanctionMin) || 30);
  return {
    on: s?.afkCheckOn !== false, baseMin, stepMin: SANCTION_STEP_MIN, floorMin: Math.min(baseMin, SANCTION_FLOOR_MIN),
    aloneMin: afkFirstMin(cfg, "alone", 0), mutedMin: afkFirstMin(cfg, "muted", 0), // 제재 중 이동 0회일 때 첫 확인
    cfg,
  };
}

const publicRule = ({ cfg, ...r }) => r; // 화면에는 계산 결과만

const userRow = (u) => ({
  userId: u.userId,
  displayName: String(u.displayName || u.username || u.userId),
  username: String(u.username || ""),
  afkMoves: num(u.afkMoves),
  afkSanctionMoves: num(u.afkSanctionMoves),
  afkMovedAt: iso(u.afkMovedAt),
  sanctioned: isSanctioned(u),
});
const sanctionRow = (u, cfg, now) => {
  const stop = xpStopRecord(u, now);
  return {
    ...userRow(u),
    voiceOff: u.voiceXpOff === true ? { at: iso(u.voiceXpOffAt), by: String(u.voiceXpOffBy || "") } : null,
    xpStop: stop ? { from: iso(stop.from), until: iso(stop.until), by: stop.by, reason: stop.reason, status: stop.status } : null,
    nextWaitMin: afkFirstMin(cfg, "alone", num(u.afkSanctionMoves)), // 혼자
    nextWaitMutedMin: afkFirstMin(cfg, "muted", num(u.afkSanctionMoves)), // 2인 이상 · 마이크 끔
  };
};

// ── 📌 2026-11-14 디스코드 제재(Sanction) ──
const MOD_LIMIT = 50;
// 📌 2026-11-15 음성채널 제재 넷(디스코드 조치 없음 — 봇 bot/src/features/voiceRooms.js 가 막는다, 관리 › 음성채널과 같은 기록) — 걸기 vc* · 풀기 unvc*
//    vcban 생성 금지(방장도 못 됨) · vcpanel 조작판 금지 · vcjoin 입장 금지. 기간 days(0 = 기간 없음), 다시 걸면 새 기간으로 바뀐다
const VC_KINDS = ["vcban", "vcpanel", "vcjoin"];
const VC_LABEL = { vcban: "음성채널 생성 금지", vcpanel: "음성채널 조작판 금지", vcjoin: "음성채널 입장 금지" };
const isVc = (k) => VC_KINDS.includes(k);
const MOD_ACTIONS = new Set(["warn", "timeout", "untimeout", "kick", "ban", "unban", ...VC_KINDS, ...VC_KINDS.map((k) => `un${k}`), "notice"]);
const NEEDS_REASON = new Set(["warn", "timeout", "kick", "ban", ...VC_KINDS]); // 사유 필수 · 알림 칸이 있는 「걸기」
const vcLive = (userId, kind, now) => ({ userId, kind, liftedAt: null, $or: [{ until: null }, { until: { $gt: now } }] });
const VCBAN_MAX_DAYS = 3650;
const REASON_MAX = 1000; // 2026-12-14 운영자 "위반 사유 200자는 좀 적은데" — 200 → 1000(감사 로그는 auditReason 이 512 바이트로 자른다)
const NOTICE_TITLE_MAX = 100;
const NOTICE_CONTENT_MAX = 2000;
const LIFT_REASON = "관리자 해제";
const DONE = {
  warn: "경고를 기록했습니다.", timeout: "타임아웃을 적용했습니다.", kick: "추방했습니다.", ban: "차단했습니다.", untimeout: "타임아웃을 해제했습니다.", unban: "차단을 해제했습니다.", notice: "알림을 보냈습니다.",
  ...Object.fromEntries(VC_KINDS.flatMap((k) => [[k, `${VC_LABEL[k]}를 걸었습니다.`], [`un${k}`, `${VC_LABEL[k]}를 해제했습니다.`]])),
};
// 살아 있는 제재 — 타임아웃(끝 전) · 차단 · 음성채널 제재(끝 없음이거나 끝 전)
const activeModQuery = (now) => ({ liftedAt: null, $or: [{ kind: "timeout", until: { $gt: new Date(now) } }, { kind: "ban" }, { kind: { $in: VC_KINDS }, until: null }, { kind: { $in: VC_KINDS }, until: { $gt: new Date(now) } }] });
const modActive = (s, now) => !s.liftedAt && (s.kind === "ban" || ((s.kind === "timeout" || isVc(s.kind)) && !!s.until && new Date(s.until).getTime() > now) || (isVc(s.kind) && !s.until));
const modRow = (s, now) => ({
  id: String(s._id),
  userId: s.userId,
  name: String(s.name || s.userId),
  kind: s.kind,
  from: iso(s.from),
  until: iso(s.until),
  reason: String(s.reason || ""),
  by: String(s.by || ""),
  createdAt: iso(s.createdAt),
  liftedAt: iso(s.liftedAt),
  active: modActive(s, now),
  notice: { sent: !!s.notice?.sent, dmSent: !!s.notice?.dmSent },
});

export async function GET(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return auth.deny;
    const userId = String(new URL(request?.url || "http://localhost/").searchParams.get("userId") || "").trim(); // 요청 없이 부르는 시험(scripts/test-sanctions-db.mjs)도 목록으로
    if (userId && !SNOWFLAKE.test(userId)) {
      return NextResponse.json({ success: false, error: "잘못된 요청입니다." }, { status: 400 });
    }
    await connectToDatabase();
    const now = Date.now();

    // 상세 칸 — 한 유저
    if (userId) {
      const [rule, u, logs, mods, discord] = await Promise.all([
        ruleOf(),
        UserXp.findOne({ userId }, USER_FIELDS).lean(),
        AfkLog.find({ userId }).sort({ createdAt: -1 }).limit(LOG_LIMIT).lean(),
        Sanction.find({ userId }).sort({ createdAt: -1 }).limit(MOD_LIMIT).lean(), // 📌 2026-11-14 디스코드 제재 기록
        memberModState(userId),
      ]);
      return NextResponse.json({
        success: true,
        data: {
          rule: publicRule(rule),
          user: u ? sanctionRow(u, rule.cfg, now) : null,
          logs: logs.map((l) => ({
            id: String(l._id),
            channelName: String(l.channelName || ""),
            sanctioned: !!l.sanctioned,
            waitMin: num(l.waitMin),
            moves: num(l.moves),
            sanctionMoves: num(l.sanctionMoves),
            at: iso(l.createdAt),
          })),
          mod: mods.map((s) => modRow(s, now)),
          discord,
        },
      });
    }

    const [rule, sanctionedDocs, movedDocs, modDocs] = await Promise.all([
      ruleOf(),
      UserXp.find(SANCTIONED_QUERY, USER_FIELDS).lean(),
      UserXp.find({ afkMoves: { $gt: 0 } }, USER_FIELDS).sort({ afkMovedAt: -1 }).limit(300).lean(),
      Sanction.find(activeModQuery(now)).sort({ createdAt: -1 }).lean(), // 📌 2026-11-14 살아 있는 타임아웃 · 차단
    ]);
    const sanctioned = sanctionedDocs
      .map((u) => sanctionRow(u, rule.cfg, now))
      .sort((a, b) => b.afkSanctionMoves - a.afkSanctionMoves || String(b.afkMovedAt || "").localeCompare(String(a.afkMovedAt || "")) || a.displayName.localeCompare(b.displayName, "ko"));
    return NextResponse.json({
      success: true,
      data: { rule: publicRule(rule), sanctioned, moved: movedDocs.map(userRow), mod: modDocs.map((s) => modRow(s, now)) },
    });
  } catch (e) {
    console.error("제재 · 잠수 기록 조회 오류:", e);
    return NextResponse.json({ success: false, error: "조회 중 오류가 발생했습니다." }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return auth.deny;
    const b = await request.json().catch(() => ({}));
    const userId = String(b?.userId || "").trim();
    // 📌 2026-11-14 디스코드 제재 · 알림 — 아래 modAction
    if (MOD_ACTIONS.has(b?.action)) {
      return SNOWFLAKE.test(userId) ? await modAction(b, userId, String(auth.name || "admin")) : badRequest("잘못된 요청입니다.");
    }
    if (!SNOWFLAKE.test(userId) || b?.action !== "resetAfk") {
      return NextResponse.json({ success: false, message: "잘못된 요청입니다." }, { status: 400 });
    }
    await connectToDatabase();
    // 📌 strict:false — 스키마가 캐시된 서버(재시작 전)에서도 새 칸이 조용히 버려지지 않게
    const r = await UserXp.updateOne({ userId }, { $set: { afkMoves: 0, afkSanctionMoves: 0 } }, { strict: false });
    if (!r.matchedCount) return NextResponse.json({ success: false, message: "유저를 찾을 수 없습니다." }, { status: 404 });
    return NextResponse.json({ success: true, message: "잠수 채널 이동 횟수를 지웠습니다." });
  } catch (e) {
    console.error("잠수 이동 횟수 지우기 오류:", e);
    return NextResponse.json({ success: false, message: "처리 중 오류가 발생했습니다." }, { status: 500 });
  }
}

// ── 📌 2026-11-14 디스코드 제재 · 알림 — POST action warn · timeout · untimeout · kick · ban · unban · notice
const modFail = (status, code, msg, data) =>
  NextResponse.json({ success: false, error: msg, message: msg, code, ...(data ? { data } : {}) }, { status });
const badRequest = (msg) => modFail(400, "BAD_REQUEST", msg);

// 기록 이름 — UserXp displayName || username → 서버 별명 · 디스코드 이름 → 요청의 name.
//    handle 은 알림 수신자 칸(recipientName — 관리 › 알림 발송과 같이 디스코드 사용자명)
async function whoOf(userId, member, fallback) {
  const u = await UserXp.findOne({ userId }, { displayName: 1, username: 1 }).lean();
  let m = member || null;
  if (!m && !(u?.displayName || u?.username)) {
    const r = await fetchGuildMember(userId);
    if (r.status === "ok") m = r.member;
  }
  const name = String(u?.displayName || u?.username || m?.nick || m?.user?.global_name || m?.user?.username || fallback || userId).trim();
  return { name, handle: String(u?.username || m?.user?.username || name) };
}

const noticeField = (n, dm, title) => ({
  sent: !!(n && (n.inboxId || n.dmSent)),
  dm: !!n && dm,
  inboxId: n?.inboxId || "",
  dmSent: !!n?.dmSent,
  title: n ? title : "",
});

// 📌 2026-11-15 경고 누적 → 자동 음성채널 생성 금지(관리 › 음성채널 › 설정 voiceRoomWarnHits · voiceRoomWarnBanDays, 0 = 끔).
//    30일 안 경고가 N회 이상이고 살아 있는 생성 금지가 없을 때만 건다(by 「자동」). 실패해도 경고는 그대로
async function autoVcbanAfterWarn(userId, name, now) {
  try {
    const s = await BotSetting.findOne({ key: "main" }, { voiceRoomWarnHits: 1, voiceRoomWarnBanDays: 1 }).lean();
    const hits = Math.max(0, Math.floor(Number(s?.voiceRoomWarnHits ?? 3) || 0));
    if (!hits) return;
    const count = await Sanction.countDocuments({ userId, kind: "warn", from: { $gte: new Date(now.getTime() - 30 * 86400000) } });
    if (count < hits || (await Sanction.exists(vcLive(userId, "vcban", now)))) return;
    const days = Math.min(365, Math.max(1, Math.floor(Number(s?.voiceRoomWarnBanDays ?? 7) || 7)));
    await Sanction.create({ userId, name, kind: "vcban", from: now, until: new Date(now.getTime() + days * 86400000), reason: `경고 ${count}회`, by: "자동", discord: { ok: true, code: "", message: "", at: null } });
    console.log(`⛔ 경고 누적 자동 음성채널 생성 금지: ${userId} ${days}일 (경고 ${count}회)`);
  } catch (e) {
    console.error("경고 누적 자동 생성 금지 실패:", e?.message || e);
  }
}

async function modAction(b, userId, by) {
  const action = b.action;
  try {
    // 1) 값 검사 — 디스코드 · DB 에 손대기 전에
    const reason = String(b?.reason ?? "").trim();
    if (NEEDS_REASON.has(action) && (!reason || reason.length > REASON_MAX)) return badRequest(`사유는 1~${REASON_MAX}자로 입력해 주세요.`);
    const minutes = Number(b?.minutes);
    if (action === "timeout" && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= TIMEOUT_MAX_MIN)) {
      return badRequest("타임아웃 기간을 확인해 주세요.");
    }
    const days = Number(b?.days);
    if (isVc(action) && !(Number.isInteger(days) && days >= 0 && days <= VCBAN_MAX_DAYS)) return badRequest("기간을 확인해 주세요.");
    // 알림 — 「걸기」는 notice.send 일 때만, action notice 는 send 와 상관없이 보낸다. 해제(untimeout · unban)엔 알림이 없다
    const n = b?.notice && typeof b.notice === "object" ? b.notice : {};
    const wantNotice = action === "notice" || (NEEDS_REASON.has(action) && n.send === true);
    const title = String(n.title ?? "").trim();
    const content = String(n.content ?? "").trim();
    const dm = n.dm !== false; // false = 알림함만
    if (wantNotice && (!title || title.length > NOTICE_TITLE_MAX)) return badRequest(`알림 제목은 1~${NOTICE_TITLE_MAX}자로 입력해 주세요.`);
    if (wantNotice && (!content || content.length > NOTICE_CONTENT_MAX)) return badRequest(`알림 본문은 1~${NOTICE_CONTENT_MAX}자로 입력해 주세요.`);
    const fallbackName = String(b?.name || "").trim().slice(0, 64);
    const notify = (who) => sendAdminNotice({ userId, name: who.handle, type: action === "warn" ? "경고" : "제재", title, content, dm });

    await connectToDatabase();
    const now = new Date();

    // 2) 알림만 — 음성 XP 정지 · XP 획득 중단을 건 뒤 화면이 따로 부른다(Sanction 기록 없음)
    if (action === "notice") {
      const notice = await notify(await whoOf(userId, null, fallbackName));
      if (!notice.inboxId && !notice.dmSent) return modFail(502, "NOTICE", "알림을 보내지 못했습니다.");
      return NextResponse.json({ success: true, message: DONE.notice, data: { sanction: null, discord: null, notice } });
    }

    // 3) 해제 — 디스코드에서 풀고(이미 풀려 있으면 성공) 살아 있는 같은 종류 기록을 해제로.
    //    디스코드엔 한 사람에 타임아웃 · 차단이 하나씩뿐이라 살아 있는 줄을 모두 닫는다(응답 sanction 은 가장 최근 것)
    if (action === "untimeout" || action === "unban") {
      const kind = action === "untimeout" ? "timeout" : "ban";
      const why = (reason || LIFT_REASON).slice(0, REASON_MAX);
      const r = kind === "timeout" ? await timeoutMember(userId, null, why) : await unbanMember(userId, why);
      const already = !r.ok && r.code === "NOT_BANNED";
      if (!r.ok && !already) return modFail(r.status || 502, r.code || "DISCORD", r.message);
      const filter = kind === "timeout" ? { userId, kind, liftedAt: null, until: { $gt: now } } : { userId, kind, liftedAt: null };
      const latest = await Sanction.findOne(filter).sort({ createdAt: -1 }).lean();
      if (latest) await Sanction.updateMany(filter, { $set: { liftedAt: now, liftedBy: by } });
      console.log(`⛔ 디스코드 제재 ${action}: ${userId} · ${by}`);
      return NextResponse.json({
        success: true,
        message: DONE[action],
        data: {
          sanction: latest ? modRow({ ...latest, liftedAt: now, liftedBy: by }, now.getTime()) : null,
          discord: already ? { ok: true, code: r.code, message: r.message } : { ok: true },
          notice: null,
        },
      });
    }

    // 3-1) 📌 음성채널 생성 금지 해제 — 디스코드 조치 없음, 살아 있는 줄을 모두 닫는다
    if (action.startsWith("unvc")) {
      const kind = action.slice(2);
      const filter = vcLive(userId, kind, now);
      const latest = await Sanction.findOne(filter).sort({ createdAt: -1 }).lean();
      if (!latest) return badRequest("이미 끝났거나 해제된 제재입니다.");
      await Sanction.updateMany(filter, { $set: { liftedAt: now, liftedBy: by } });
      console.log(`⛔ ${VC_LABEL[kind]} 해제: ${userId} · ${by}`);
      return NextResponse.json({ success: true, message: DONE[action], data: { sanction: modRow({ ...latest, liftedAt: now, liftedBy: by }, now.getTime()), discord: null, notice: null } });
    }

    // 4) 걸기 — 타임아웃 · 추방 · 차단은 사전 확인(서버에 있음 · 소유자 아님 · 봇 권한 · 봇 역할이 더 높음). 경고 · 음성채널 생성 금지는 디스코드 조치 없음
    let member = null;
    if (action !== "warn" && !isVc(action)) {
      const pre = await modPreflight(userId, action);
      if (!pre.ok) return modFail(pre.status || 502, pre.code || "DISCORD", pre.message);
      member = pre.member || null;
    }
    // 추방 · 차단 뒤엔 봇이 UserXp 를 지우므로 이름은 조치 전에 읽는다
    const who = await whoOf(userId, member, fallbackName);
    const base = { userId, name: who.name, kind: action, from: now, reason, by };
    let doc;
    let notice = null;

    if (action === "warn") {
      // 경고 — 디스코드 조치 없음. 기록 → 알림
      doc = await Sanction.create({ ...base, until: null, discord: { ok: true, code: "", message: "", at: null } });
      if (wantNotice) notice = await notify(who);
      await autoVcbanAfterWarn(userId, who.name, now);
    } else if (isVc(action)) {
      // 음성채널 제재 — 살아 있던 같은 종류는 이 시각에 해제로(새 기간으로 바꾼다) → 기록 → 알림
      await Sanction.updateMany(vcLive(userId, action, now), { $set: { liftedAt: now, liftedBy: by } });
      doc = await Sanction.create({ ...base, until: days ? new Date(now.getTime() + days * 86400000) : null, discord: { ok: true, code: "", message: "", at: null } });
      if (wantNotice) notice = await notify(who);
    } else if (action === "timeout") {
      // 타임아웃 — 디스코드(다시 읽어 확인) → 기록 → 알림. 실패하면 기록 · 알림 없음
      const r = await timeoutMember(userId, new Date(now.getTime() + minutes * 60000), reason);
      if (!r.ok) return modFail(r.status || 502, r.code || "DISCORD", r.message);
      // 새 타임아웃이 앞선 것을 덮는다(디스코드엔 하나뿐) — 아직 살아 있던 기록은 이 시각에 해제로
      await Sanction.updateMany({ userId, kind: "timeout", liftedAt: null, until: { $gt: now } }, { $set: { liftedAt: now, liftedBy: by } });
      doc = await Sanction.create({ ...base, until: new Date(r.until), discord: { ok: true, code: "", message: "", at: new Date() } });
      if (wantNotice) notice = await notify(who);
    } else {
      // 추방 · 차단 — 서버를 나가면 DM 이 닿지 않으므로 알림 먼저 → 디스코드 → 기록(실패하면 기록 없음)
      if (wantNotice) notice = await notify(who);
      const r = action === "kick" ? await kickMember(userId, reason) : await banMember(userId, reason);
      if (!r.ok) {
        return modFail(r.status || 502, r.code || "DISCORD", r.message, notice ? { sanction: null, discord: { ok: false, code: r.code, message: r.message }, notice } : undefined);
      }
      // 차단은 서버에 있는 사람에게만 건다 — 살아 있던 옛 차단 기록(디스코드에서 직접 푼 것)은 이 시각에 해제로(같은 사람 차단 줄이 겹치지 않게)
      if (action === "ban") await Sanction.updateMany({ userId, kind: "ban", liftedAt: null }, { $set: { liftedAt: now, liftedBy: by } });
      doc = await Sanction.create({ ...base, until: null, discord: { ok: true, code: "", message: "", at: new Date() }, notice: noticeField(notice, dm, title) });
    }
    if (notice && (action === "warn" || action === "timeout" || isVc(action))) {
      await Sanction.updateOne({ _id: doc._id }, { $set: { notice: noticeField(notice, dm, title) } });
    }

    const row = doc.toObject();
    if (notice) row.notice = noticeField(notice, dm, title);
    console.log(`⛔ 디스코드 제재 ${action}: ${userId} · ${by}${row.until ? ` ~ ${iso(row.until)}` : ""}`);
    return NextResponse.json({
      success: true,
      message: DONE[action],
      data: { sanction: modRow(row, Date.now()), discord: { ok: true }, notice },
    });
  } catch (e) {
    console.error("디스코드 제재 처리 오류:", e);
    return modFail(500, "ERROR", "처리 중 오류가 발생했습니다.");
  }
}
