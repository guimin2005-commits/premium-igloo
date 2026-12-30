export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireUser, denyIfMaintenance } from "@/lib/apiAuth";
import { denyIfLevelClosed } from "@/lib/levelAccess";
import { fetchGuildMember, forgetGuildMember } from "@/lib/discordMember";
import { catalogFind } from "@/lib/catalogDraft";
import { wearPlan } from "@/lib/roleWear";
import { roleWearOpen, setDiscordRole, wearableRoleIds } from "@/lib/roleWearServer";
import Item from "@/models/Item";
import Purchase from "@/models/Purchase";
import UserXp from "@/models/UserXp";

// 📌 2026-12-28 역할 착용 · 해제 — body { roleId, on }. 디스코드 역할이 바로 붙고 빠진다. 한 번에 하나(다른 것을 착용하면 앞의 것은 빠진다). 규칙은 lib/roleWear.js
//    순서: 뗄 역할의 보유 기록을 먼저 남김 → 새 역할 붙임 → 앞의 역할 뗌 → 붙은 역할의 「벗어 둠」 기록을 지움. 못 붙이면 앞의 것은 그대로 두고 기록도 되돌린다
//    응답 { worn: [지금 착용 중인 역할 id] }
const fail = (error, status) => NextResponse.json({ success: false, error, message: error }, { status });
const LOCK_MS = 30 * 1000;

export async function POST(request) {
  let locked = "";
  try {
    const auth = await requireUser();
    if (auth.deny) return auth.deny;
    const maint = await denyIfMaintenance(auth.session);
    if (maint) return maint;
    const userId = String(auth.userId || "");
    if (!userId) return fail("디스코드 계정을 확인할 수 없습니다.", 400);
    if (!roleWearOpen()) return fail("공개 전입니다.", 403);
    const body = await request.json().catch(() => ({}));
    const roleId = String(body?.roleId || "");
    if (!/^\d{5,25}$/.test(roleId) || typeof body?.on !== "boolean") return fail("잘못된 요청입니다.", 400);

    await connectToDatabase();
    const closed = await denyIfLevelClosed(auth.session);
    if (closed) return closed;

    // 잠금 — 두 탭 · 연타로 서로 엇갈려 둘 다 붙거나 기록이 빠지지 않게(XP 문서가 없는 유저는 여기서 만든다)
    const now = new Date();
    const got = await UserXp.updateOne(
      { userId, $or: [{ "roleWear.lock": null }, { "roleWear.lock": { $lt: now } }] },
      { $set: { "roleWear.lock": new Date(now.getTime() + LOCK_MS) } },
      { upsert: true, setDefaultsOnInsert: true }
    ).then((r) => r.matchedCount + r.upsertedCount > 0, (e) => { if (e?.code !== 11000) throw e; return false; });
    if (!got) return fail("잠시 후 다시 시도해 주세요.", 409);
    locked = userId;

    const [member, doc, items, rows] = await Promise.all([
      fetchGuildMember(userId, { fresh: true }),
      UserXp.findOne({ userId }, { roleWear: 1 }).lean(),
      catalogFind(Item, { roleId: { $gt: "" } }, { select: { type: 1, roleId: 1, visible: 1 } }),
      // 역할을 준 기록 — 지급 대기는 봇이 아직 안 준 것이라 빼고, 시즌 전환으로 표기를 뗀 건(siteOnly)도 뺀다
      Purchase.find(
        { userId, roleId: { $gt: "" }, itemType: { $in: ["role", "perk", "item", "cosmetic"] }, siteOnly: { $ne: true }, $or: [{ status: "completed" }, { status: "refunded", roleDetached: { $ne: true } }] },
        { roleId: 1, status: 1, expiresAt: 1, consumedAt: 1 }
      ).lean(),
    ]);
    if (member.status === "absent") return fail("서버에 들어와 있어야 합니다.", 400);
    const wearable = member.status === "ok" && !member.stale ? await wearableRoleIds(items) : null;
    if (!wearable) return fail("잠시 후 다시 시도해 주세요.", 503);
    const held = new Set((member.member?.roles || []).map(String));
    const alive = (p) => p.status === "completed" && !p.consumedAt && (!p.expiresAt || new Date(p.expiresAt) > now);
    const bought = new Set(rows.filter(alive).map((p) => String(p.roleId)));
    // 기간이 끝났거나 환불됐는데 봇이 아직 못 뗀 역할 — 벗어도 보유로 남기지 않는다(남기면 끝난 역할이 영구가 된다)
    const ending = new Set(rows.map((p) => String(p.roleId)).filter((id) => !bought.has(id)));
    const plan = wearPlan({ on: body.on, roleId, held, wearable, bought, kept: new Set(doc?.roleWear?.kept || []) });
    if (!plan) return fail("착용할 수 없는 역할입니다.", 400);
    plan.kept = plan.kept.filter((id) => !ending.has(id));

    // ① 보유 기록부터 — 구매 기록이 없는 역할은 떼는 순간 이 줄이 유일한 근거다
    const forget = (ids) => (ids.length ? UserXp.updateOne({ userId }, { $pull: { "roleWear.off": { $in: ids }, "roleWear.kept": { $in: ids } } }) : null);
    if (plan.remove.length) await UserXp.updateOne({ userId }, { $addToSet: { "roleWear.off": { $each: plan.off }, "roleWear.kept": { $each: plan.kept } } });
    // ② 붙이기
    for (const id of plan.add) {
      const err = await setDiscordRole(userId, id, true, "역할 착용");
      if (err) {
        await forget(plan.remove);
        return fail(err, 502);
      }
      held.add(id);
    }
    // ③ 떼기 — 못 뗀 것은 아직 착용 중이니 기록을 되돌린다
    let miss = "";
    for (const id of plan.remove) {
      const err = await setDiscordRole(userId, id, false, body.on ? "다른 역할 착용" : "역할 착용 해제");
      if (err) { miss = err; await forget([id]); } else held.delete(id);
    }
    // ④ 붙은 역할은 더는 「벗어 둠」이 아니다
    if (body.on) await forget([roleId]);
    await UserXp.updateOne({ userId }, { $set: { "roleWear.at": new Date() } });
    forgetGuildMember(userId);
    const worn = [...held].filter((id) => wearable.has(id));
    if (miss) return NextResponse.json({ success: false, error: miss, message: miss, worn }, { status: 502 });
    return NextResponse.json({ success: true, worn });
  } catch (e) {
    console.error("역할 착용 오류:", e);
    return fail("처리 중 오류가 발생했습니다.", 500);
  } finally {
    if (locked) await UserXp.updateOne({ userId: locked }, { $unset: { "roleWear.lock": 1 } }).catch(() => {});
  }
}
