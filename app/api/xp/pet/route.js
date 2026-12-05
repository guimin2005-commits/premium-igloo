export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireUser, denyIfMaintenance } from "@/lib/apiAuth";
import { getPerks } from "@/lib/itemPerks";
import { PET_NONE, PET_OF, petInfoOf, petWearSet } from "@/lib/pets";
import { PETS_ON } from "@/lib/wip";
import UserXp from "@/models/UserXp";

// 📌 펫 착용 · 해제(2026-11-07) — 인벤토리 「펫」 탭이 부른다(레벨바 app/api/xp/card-bar 와 같은 모양).
//    POST { pet }  pet: 펫 키(착용) · "none"(해제). 가진 펫만 낀다.
//    바꿔 끼우면 지금까지 자란 값을 펫마다 남기고, 새 펫은 지금부터 센다(lib/pets.js petWearSet).
//    반환: { pet } — 낀 펫 { key, art, stage, stageLabel, growth, next, pct } · 해제면 null
export async function POST(request) {
  // 📌 PETS_ON(lib/wip — 본 사이트는 아직 꺼 둠) 이 false 면 세션 · DB 보다 먼저 404(아무것도 읽거나 적지 않는다)
  if (!PETS_ON) return NextResponse.json({ success: false, error: "지금은 쓸 수 없습니다." }, { status: 404 });
  try {
    const auth = await requireUser();
    if (auth.deny) return auth.deny;
    const maint = await denyIfMaintenance(auth.session);
    if (maint) return maint;
    if (!auth.userId) return NextResponse.json({ success: false, error: "디스코드 계정을 확인할 수 없습니다." }, { status: 400 });

    const body = await request.json().catch(() => ({}));
    const pet = String(body?.pet ?? "").trim().toLowerCase();
    if (pet !== PET_NONE && !PET_OF[pet]) {
      return NextResponse.json({ success: false, error: "알 수 없는 펫입니다." }, { status: 400 });
    }

    await connectToDatabase();
    const perks = await getPerks(auth.userId);
    const pets = Array.isArray(perks.pets) ? perks.pets : [];
    if (pet !== PET_NONE && !pets.includes(pet)) {
      return NextResponse.json({ success: false, error: "가지고 있지 않은 펫입니다." }, { status: 403 });
    }

    const fields = { earnedXp: 1, petPick: 1, petBaseXp: 1, petGrown: 1 };
    const doc = await UserXp.findOne({ userId: auth.userId }, fields).lean();
    const next = pet === PET_NONE ? "" : pet;
    // 이미 그 상태면 쓰지 않는다(두 번 눌러도 값이 그대로)
    if ((doc?.petPick || "") === next) {
      return NextResponse.json({ success: true, data: { pet: next ? petInfoOf(doc, next) : null } });
    }

    const set = petWearSet(doc, next);
    // XP 문서가 없는 유저(지급으로만 받음)는 쓰기인 여기서 만든다(레벨바와 같은 규칙)
    await UserXp.updateOne({ userId: auth.userId }, { $set: set }, { upsert: true }).catch(async (e) => {
      if (e?.code !== 11000) throw e;
      await UserXp.updateOne({ userId: auth.userId }, { $set: set }); // 경합 — 다른 요청이 먼저 만들었으면 그 문서에
    });
    const after = { ...doc, petPick: next, petBaseXp: set.petBaseXp, petGrown: { ...(doc?.petGrown || {}) } };
    if (doc?.petPick && doc.petPick !== PET_NONE) after.petGrown[doc.petPick] = set[`petGrown.${doc.petPick}`];
    return NextResponse.json({ success: true, data: { pet: next ? petInfoOf(after, next) : null } });
  } catch (error) {
    console.error("펫 저장 실패:", error);
    return NextResponse.json({ success: false, error: "저장하지 못했습니다." }, { status: 500 });
  }
}
