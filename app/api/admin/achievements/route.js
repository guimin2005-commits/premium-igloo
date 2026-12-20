export const dynamic = "force-dynamic";

import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import Setting from "@/models/Setting";
import Achievement from "@/models/Achievement";
import { catalogFindOne, forWrite, isDraftMode, hasDraftSetting, publishDraftSetting, discardDraftSetting, PUBLISH_BUSY } from "@/lib/catalogDraft";
import { ACH_DEFS_KEY, ACHIEVEMENT_GROUPS, ACHIEVEMENT_STATS, isBuiltinAchievement, mergeAchievementDefs, normalizeAchievementItem } from "@/lib/achievements";
import { loadAchievementValue, rememberAchievementValue } from "@/lib/achievementDefsServer";

// 📌 업적 관리(2026-11-07) — 코드 표 + 고친 값(Setting "achievementDefs" — lib/achievements 설명).
//    GET → { ok, rows: [{ ...업적, edited, builtin, unlocked, claimed }], groups, stats, draftMode, draft }
//    POST { item }                  새 업적(key 없음 · 서버가 정한다) 또는 수정(key 있음). 코드 표 key 면 그 업적을 덮어쓴다
//    POST { action: "publish" }     초안의 업적 값만 실사이트로(초안 모드에서만) · { action: "discard" } 초안의 업적 값만 버린다
//    POST { action: "order", keys }  순서 저장(2026-11-14 끌어서 바꾸기) — 업적 key 전체 목록(lib/achievements savedAchievementOrder)
//    DELETE ?key=                   새 업적은 지우고, 코드 표 업적은 기본값으로 되돌린다(고친 값을 뺀다). 깬 · 받은 기록은 지우지 않는다
//    DELETE ?key=&mode=remove       📌 2026-12-20 코드 표 업적도 지운다 — value.removed 에 key 를 넣고 고친 값도 뺀다(lib/achievements savedRemovedKeys)
//    실패는 { ok: false, error }
const fail = (status, error) => NextResponse.json({ ok: false, error }, { status });
async function relay(res) {
  let j = {};
  try {
    j = await res.clone().json();
  } catch {}
  return fail(res.status, j?.error || j?.message || "권한이 없습니다.");
}

// 저장된 값 원본 — 초안 모드는 초안을 덧씌운 값. 캐시를 거치지 않는다(바꿀 때 낡은 값에 합치지 않게)
//    ⚠️ 걸러지지 않은 줄 그대로 — 이 판 코드가 못 읽는 줄(더 새 판에서 저장한 줄)도 다음 쓰기에서 지워지지 않게 key 로 찾은 줄만 바꾼다
const savedValue = async () => (await catalogFindOne(Setting, { key: ACH_DEFS_KEY }, { select: { value: 1 } }))?.value || {};
const savedItems = async () => {
  const v = await savedValue();
  return (Array.isArray(v?.items) ? v.items : []).filter((s) => s && typeof s === "object");
};
// 순서(order) · 지운 목록(removed)은 그대로 두고 items 만 바꾼다 — order · removed 를 주면 그것으로
const writeItems = async (items, order, removed) => {
  const cur = order === undefined || removed === undefined ? await savedValue() : null;
  const keep = order !== undefined ? order : Array.isArray(cur?.order) ? cur.order : null;
  const gone = removed !== undefined ? removed : Array.isArray(cur?.removed) ? cur.removed : null;
  const value = { items, ...(keep ? { order: keep } : {}), ...(gone && gone.length ? { removed: gone } : {}) };
  const W = await forWrite(Setting, { key: ACH_DEFS_KEY });
  await W.updateOne({ key: ACH_DEFS_KEY }, { $set: { value, updatedAt: new Date() } }, { upsert: true });
  rememberAchievementValue(value);
};

async function view() {
  const [value, draft, recs] = await Promise.all([
    loadAchievementValue({ force: true }),
    hasDraftSetting(ACH_DEFS_KEY),
    // 실사이트에 남은 깬 기록 수 — 업적마다 깬 사람 · 받은 사람
    Achievement.aggregate([
      { $match: { unlockedAt: { $ne: null } } },
      { $group: { _id: "$key", unlocked: { $sum: 1 }, claimed: { $sum: { $cond: [{ $ifNull: ["$claimedAt", false] }, 1, 0] } } } },
    ]),
  ]);
  const counts = new Map(recs.map((r) => [r._id, r]));
  const rows = mergeAchievementDefs(value).map((d) => ({
    key: d.key,
    group: d.group,
    title: d.title,
    tpl: d.tpl,
    desc: d.desc,
    icon: d.icon,
    stat: d.stat,
    goal: d.goal,
    unit: d.unit,
    xp: d.xp,
    point: d.point,
    hidden: d.hidden,
    off: !!d.off,
    edited: !!d.edited,
    builtin: isBuiltinAchievement(d.key),
    unlocked: counts.get(d.key)?.unlocked || 0,
    claimed: counts.get(d.key)?.claimed || 0,
  }));
  return { ok: true, rows, groups: ACHIEVEMENT_GROUPS, stats: ACHIEVEMENT_STATS, draftMode: isDraftMode(), draft };
}

export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return relay(auth.deny);
    await connectToDatabase();
    return NextResponse.json(await view());
  } catch (e) {
    console.error("업적 관리 조회 오류:", e);
    return fail(500, "조회 중 오류가 발생했습니다.");
  }
}

export async function POST(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return relay(auth.deny);
    await connectToDatabase();
    const body = await request.json().catch(() => ({}));

    if (body?.action === "publish" || body?.action === "discard") {
      if (!isDraftMode()) return fail(404, "초안 모드가 아닙니다.");
      const r = body.action === "publish" ? await publishDraftSetting(ACH_DEFS_KEY) : await discardDraftSetting(ACH_DEFS_KEY);
      return NextResponse.json({ ...(await view()), result: r });
    }

    if (body?.action === "order") {
      const known = new Set(mergeAchievementDefs(await savedValue()).map((d) => d.key));
      const seen = new Set();
      const keys = (Array.isArray(body.keys) ? body.keys : []).map((k) => String(k || "")).filter((k) => known.has(k) && !seen.has(k) && seen.add(k));
      if (!keys.length) return fail(400, "순서가 없습니다.");
      await writeItems(await savedItems(), keys);
      return NextResponse.json(await view());
    }

    const raw = body?.item;
    if (!raw || typeof raw !== "object") return fail(400, "저장할 업적이 없습니다.");
    const items = await savedItems();
    let key = String(raw.key || "").trim();
    if (key) {
      // 수정 — 코드 표에 있거나 이미 저장된 업적만
      if (!isBuiltinAchievement(key) && !items.some((s) => s.key === key)) return fail(404, "없는 업적입니다.");
    } else {
      // 새 업적 — key 는 한 번 정하면 바꾸지 않는다(깬 · 받은 기록이 key 로 남는다). 숨겨진 업적도 조건이 드러나지 않게 무작위
      do {
        key = `a_${crypto.randomBytes(4).toString("hex")}`;
      } while (isBuiltinAchievement(key) || items.some((s) => s.key === key));
    }
    const r = normalizeAchievementItem({ ...raw, key });
    if (r.error) return fail(400, r.error);
    const at = items.findIndex((s) => s.key === key);
    if (at >= 0) items[at] = r.value;
    else items.push(r.value);
    await writeItems(items);
    return NextResponse.json({ ...(await view()), key });
  } catch (e) {
    if (e?.code === PUBLISH_BUSY) return fail(409, "다른 반영이 진행 중입니다.");
    console.error("업적 관리 저장 오류:", e);
    return fail(500, "저장 중 오류가 발생했습니다.");
  }
}

export async function DELETE(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return relay(auth.deny);
    await connectToDatabase();
    const url = new URL(request.url);
    const key = String(url.searchParams.get("key") || "");
    const items = await savedItems();
    if (url.searchParams.get("mode") === "remove" && isBuiltinAchievement(key)) {
      const cur = await savedValue();
      const gone = new Set((Array.isArray(cur?.removed) ? cur.removed : []).map(String));
      if (gone.has(key)) return fail(404, "이미 삭제한 업적입니다.");
      gone.add(key);
      await writeItems(items.filter((s) => s.key !== key), undefined, [...gone]);
      return NextResponse.json(await view());
    }
    const next = items.filter((s) => s.key !== key);
    if (next.length === items.length) return fail(404, isBuiltinAchievement(key) ? "이미 기본값입니다." : "없는 업적입니다.");
    await writeItems(next);
    return NextResponse.json(await view());
  } catch (e) {
    console.error("업적 관리 삭제 오류:", e);
    return fail(500, "삭제 중 오류가 발생했습니다.");
  }
}
