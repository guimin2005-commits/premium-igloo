export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireUser, denyIfMaintenance } from "@/lib/apiAuth";
import { getPerks } from "@/lib/itemPerks";
import { normPick, normCloset, RELIC_KEY, RELIC_CLOSET } from "@/lib/relic/meta";
import UserXp from "@/models/UserXp";

// 📌 유물 착용 · 꾸미기 저장 · 해제 · 옷장(2026-11-02 「사건의 지평선」) — 인벤토리 [착용] · 커스텀 창 [적용] · 옷장 칸이 부른다(레벨바 app/api/xp/card-bar 와 같은 모양).
//    POST { pick } — 입기(고른 값 저장 — normPick 이 모르는 값을 기본으로). relicSaved(마지막 설정)에도 같이 적는다
//    POST { wear: true } — 마지막 설정(relicSaved, 없으면 기본)으로 입기
//    POST { off: true } — 벗기. 📌 2026-11-13 relicSaved 는 남긴다(운영자 "다른 카드 장착 후 재착용 시 이전 설정이 초기화되지 않게")
//    POST { closet: { slot: 0~5, pick | null } } — 옷장 칸 저장 · 비우기(입은 것은 그대로)
//    가진 유물만(lib/itemEffects perksOfItems relics — 효과 on:"relic"). 다른 꾸미기 고른 값은 건드리지 않는다(유물이 가린다)
//    반환: { relic(지금 입은 값 · 벗었으면 null), saved(마지막 설정 · 없으면 null), closet(6칸) }
export async function POST(request) {
  try {
    const auth = await requireUser();
    if (auth.deny) return auth.deny;
    const maint = await denyIfMaintenance(auth.session);
    if (maint) return maint;
    if (!auth.userId) return NextResponse.json({ success: false, error: "디스코드 계정을 확인할 수 없습니다." }, { status: 400 });

    const body = await request.json().catch(() => ({}));
    const off = body?.off === true;
    const closetOp = body?.closet && typeof body.closet === "object" ? body.closet : null;
    const slot = closetOp ? Number(closetOp.slot) : -1;
    if (closetOp && !(Number.isInteger(slot) && slot >= 0 && slot < RELIC_CLOSET)) return NextResponse.json({ success: false, error: "옷장 칸이 올바르지 않습니다." }, { status: 400 });

    await connectToDatabase();
    if (!off) {
      const perks = await getPerks(auth.userId);
      if (!(Array.isArray(perks.relics) ? perks.relics : []).includes(RELIC_KEY)) {
        return NextResponse.json({ success: false, error: "가지고 있지 않은 유물입니다." }, { status: 403 });
      }
    }
    const doc = await UserXp.findOne({ userId: auth.userId }, { relicPick: 1, relicSaved: 1, relicCloset: 1 }).lean();
    let set;
    if (closetOp) {
      const closet = normCloset(doc?.relicCloset);
      closet[slot] = closetOp.pick ? normPick(closetOp.pick) : null;
      set = { $set: { relicCloset: closet } };
    } else if (off) {
      // 벗을 때 입던 값을 마지막 설정으로 남긴다 — 11/13 전부터 입고 있던 사람(relicSaved 가 아직 없음)도 다시 입으면 그대로
      set = doc?.relicPick?.key ? { $unset: { relicPick: 1 }, $set: { relicSaved: normPick(doc.relicPick) } } : { $unset: { relicPick: 1 } };
    } else {
      const pick = body?.wear === true ? normPick(doc?.relicSaved) : normPick(body?.pick);
      set = { $set: { relicPick: pick, relicSaved: pick } };
    }
    // XP 문서가 없는 유저(지급으로만 받음)는 쓰기인 여기서 만든다(카드 스킨과 같은 규칙) — 벗기는 만들지 않는다
    const next = await UserXp.findOneAndUpdate({ userId: auth.userId }, set, { upsert: !off, returnDocument: "after", projection: { relicPick: 1, relicSaved: 1, relicCloset: 1 } }).lean().catch(async (e) => {
      if (e?.code !== 11000) throw e;
      return UserXp.findOneAndUpdate({ userId: auth.userId }, set, { returnDocument: "after", projection: { relicPick: 1, relicSaved: 1, relicCloset: 1 } }).lean(); // 경합 — 다른 요청이 먼저 만들었으면 그 문서에
    });
    return NextResponse.json({
      success: true,
      data: {
        relic: next?.relicPick?.key ? normPick(next.relicPick) : null,
        saved: next?.relicSaved?.key ? normPick(next.relicSaved) : null,
        closet: normCloset(next?.relicCloset),
      },
    });
  } catch (error) {
    console.error("유물 저장 실패:", error);
    return NextResponse.json({ success: false, error: "저장하지 못했습니다." }, { status: 500 });
  }
}
