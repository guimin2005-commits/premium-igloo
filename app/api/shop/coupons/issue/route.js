export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import { getGuildRoster } from "@/lib/guildRoster";
import { fetchGuildMember } from "@/lib/discordMember";
import { parseTargetKeys, resolveTargetsOrMembers, unresolvedMessage, MAX_TARGETS } from "@/lib/adminTargets";
import Coupon from "@/models/Coupon";
import UserCoupon from "@/models/UserCoupon";
import UserXp from "@/models/UserXp";

const fail = (status, message, more = {}) => NextResponse.json({ success: false, message, ...more }, { status });
// 서버 멤버 표시 이름 — 별명 > 전역 이름 > 사용자명 (lib/guildRoster 의 name 과 같은 순서)
const memberName = (m) => String(m?.nick || m?.user?.global_name || m?.user?.username || "");
const num = (v) => (Number(v) || 0).toLocaleString("ko-KR");
// 할인 혜택 한 마디 — 「30% 할인」 · 「50,000 XP 할인」. 보상형은 비운다
const benefitOf = (c) => (!c || c.kind === "reward" ? "" : c.type === "flat" ? `${num(c.value)} XP 할인` : `${num(c.value)}% 할인`);

// ── [조회] 관리자가 지급한 쿠폰 — 관리 › 지급 내역(2026-12-23) ──
//    ?limit · before · userId · since · until → { data: [{ _id, userId, userName, couponId, code, couponName, benefit, reason, status, createdAt }], hasMore }
//    status 는 unused | used — 이름 · 혜택은 지금 쿠폰 값(지운 쿠폰이면 비고 코드만)
export async function GET(request) {
  try {
    const { deny } = await requireAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const sp = new URL(request.url).searchParams;
    const limit = Math.min(300, Math.max(1, parseInt(sp.get("limit") || "50", 10) || 50));
    const filter = { source: "admin" };
    const userId = sp.get("userId");
    if (userId && /^\d{5,25}$/.test(userId)) filter.userId = userId;
    const day = (k) => { const v = sp.get(k); const d = v ? new Date(v) : null; return d && !isNaN(d) ? d : null; };
    const before = day("before"), since = day("since"), until = day("until");
    if (before || since || until) {
      filter.issuedAt = {};
      if (since) filter.issuedAt.$gte = since;
      const lt = [before, until].filter(Boolean).sort((a, b) => a - b)[0];
      if (lt) filter.issuedAt.$lt = lt;
    }
    const got = await UserCoupon.find(filter).sort({ issuedAt: -1 }).limit(limit + 1).lean();
    const rows = got.slice(0, limit);
    // 한 번에 준 건은 시각이 같다 — 쪽 끝이 그 묶음을 자르면 나머지까지 붙인다(다음 쪽은 before 로 그 시각을 건너뛴다)
    if (got.length > limit) {
      const have = new Set(rows.map((r) => String(r._id)));
      const same = await UserCoupon.find({ ...filter, issuedAt: rows[rows.length - 1].issuedAt }).lean();
      rows.push(...same.filter((r) => !have.has(String(r._id))));
    }
    const ids = [...new Set(rows.map((r) => r.couponId))].filter((id) => mongoose.isValidObjectId(id));
    const coupons = new Map((ids.length ? await Coupon.find({ _id: { $in: ids } }, { name: 1, kind: 1, type: 1, value: 1 }).lean() : []).map((c) => [String(c._id), c]));
    return NextResponse.json({
      success: true,
      data: rows.map((r) => {
        const c = coupons.get(r.couponId);
        return {
          _id: String(r._id), userId: r.userId, userName: r.userName || r.userId, couponId: r.couponId, code: r.code,
          couponName: c?.name || "", benefit: benefitOf(c), reason: r.reason || "", status: r.status || "unused", createdAt: r.issuedAt,
        };
      }),
      hasMore: got.length > limit,
    });
  } catch (e) {
    console.error("쿠폰 지급 내역 조회 오류:", e);
    return fail(500, "조회 중 오류가 발생했습니다.", { data: [] });
  }
}

// ── [지급] 관리자가 유저 지갑에 쿠폰을 넣어준다 ──
//    { couponId, targets: [...] | target: "all", reason?, dm? }
//    📌 2026-12-23 관리 › 지급 한 칸으로 — 여러 명(최대 200) · 사유 · DM(봇 features/giftDm.js). 못 찾은 사람 · 겹치는 이름이 하나라도 있으면 아무에게도 주지 않는다(409)
//    📌 2026-10-04 "XP 기록이 있어야 한다는 건 수정이 좀 필요" — XP 기록(UserXp)이 없는 서버 멤버(아직 채팅 · 음성을 안 한 신규 멤버)도 받는다.
//       전체 = XP 기록이 있는 사람 + 지금 서버 멤버 전원(봇 제외 — lib/guildRoster, 역할 이전과 같은 멤버 명단).
//       명단을 못 받으면 지급하지 않는다(일부에게만 들어가지 않게 — 다시 시도).
//       지정 = XP 기록에서 ID · 사용자명 · 표시 이름으로 찾고, 없으면 서버 멤버에서 ID · 서버 표시 이름으로 찾는다(lib/adminTargets resolveTargetsOrMembers)
export async function POST(request) {
  try {
    const { deny, session } = await requireAdmin();
    if (deny) return deny;

    await connectToDatabase();
    const b = await request.json().catch(() => ({}));
    const coupon = mongoose.isValidObjectId(b?.couponId) ? await Coupon.findById(b.couponId).lean() : null;
    if (!coupon) return fail(404, "쿠폰을 찾을 수 없습니다.");

    // 대상 유저 결정
    const proj = { userId: 1, displayName: 1, username: 1 };
    let targets = [];
    if (!Array.isArray(b?.targets) && b?.target === "all") {
      let roster;
      try {
        roster = await getGuildRoster({ fresh: true });
      } catch (e) {
        console.error("쿠폰 전체 지급 — 멤버 명단 조회 실패:", e?.message || e);
        return fail(502, "디스코드 멤버 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
      }
      const byId = new Map((await UserXp.find({}, proj).lean()).map((r) => [r.userId, r]));
      for (const m of roster.members) {
        if (m.bot || !m.id || byId.has(m.id)) continue;
        byId.set(m.id, { userId: m.id, displayName: m.name, username: "" });
      }
      targets = [...byId.values()];
    } else {
      const keys = parseTargetKeys(b?.targets ?? b?.target);
      if (!keys.length) return fail(400, "지급 대상을 입력해주세요.");
      if (keys.length > MAX_TARGETS) return fail(400, `한 번에 ${MAX_TARGETS}명까지 지정할 수 있습니다.`);
      const r = await resolveTargetsOrMembers(keys, proj);
      // 명단은 몇 분 묵었을 수 있다 — 방금 들어온 멤버를 ID 로 적었으면 한 명씩 바로 본다
      const missing = [];
      for (const key of r.missing) {
        const one = /^\d{15,25}$/.test(key) && r.missing.length <= 5 ? await fetchGuildMember(key).catch(() => null) : null;
        if (one?.status === "ok" && !one.member?.user?.bot) r.found.push({ userId: key, displayName: memberName(one.member), username: String(one.member?.user?.username || "") });
        else missing.push(key);
      }
      if (missing.length || r.ambiguous.length) return fail(409, unresolvedMessage(missing, r.ambiguous), { missing, ambiguous: r.ambiguous });
      targets = r.found;
    }

    // 이미 미사용으로 보유 중인 유저는 건너뛴다
    const already = await UserCoupon.find(
      { couponId: String(coupon._id), status: "unused", userId: { $in: targets.map((t) => t.userId) } },
      { userId: 1 }
    ).lean();
    const skip = new Set(already.map((a) => a.userId));

    const issuedAt = new Date();
    const reason = String(b?.reason || "").trim().slice(0, 100);
    const what = coupon.name || benefitOf(coupon) || coupon.code;
    const rows = targets
      .filter((t) => !skip.has(t.userId))
      .map((t) => ({
        userId: t.userId,
        userName: t.displayName || t.username || "",
        couponId: String(coupon._id),
        code: coupon.code,
        source: "admin",
        issuedAt,
        by: session?.user?.name || "admin",
        ...(reason ? { reason } : {}),
        ...(b?.dm === true ? { grantDm: true, grantDmAt: null, grantDmWhat: /쿠폰/.test(what) ? what : `${what} 쿠폰`, grantDmUnit: "쿠폰" } : {}),
      }));
    if (!rows.length) return fail(409, "이미 모두 보유하고 있습니다.", { data: { count: 0, skipped: skip.size } });
    await UserCoupon.insertMany(rows);

    return NextResponse.json({
      success: true,
      message: `${num(rows.length)}명에게 지급했습니다.${skip.size > 0 ? ` (이미 보유 ${num(skip.size)}명 제외)` : ""}`,
      data: { count: rows.length, skipped: skip.size },
    });
  } catch (e) {
    console.error("쿠폰 지급 오류:", e);
    return fail(500, "지급 중 오류가 발생했습니다.");
  }
}
