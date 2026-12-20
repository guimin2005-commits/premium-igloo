export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireUser, denyIfMaintenance } from "@/lib/apiAuth";
import { getPerks } from "@/lib/itemPerks";
import { CARD_ICON_KINDS, ICON_PACK_OF, CARD_ICON_KIND_OF } from "@/lib/cardIcons";
import UserXp from "@/models/UserXp";

// 📌 카드 단추 아이콘 착용 · 해제(2026-12-17 운영자 C안 — 단추마다 고르기 · 팩 여러 개). 인벤토리 꾸미기 「아이콘」이 부른다(레벨바 app/api/xp/card-bar 와 같은 모양).
//    POST { set: { bag?: 팩 키, star?, bolt?, trophy? } } — 단추 넷의 새 모습 한 벌(빠진 단추 = 기본 선 아이콘, {} = 모두 해제).
//    단추 하나 착용 · 「한 벌 착용」 · 해제 · 모두 해제를 화면이 한 벌로 만들어 보낸다. 가진 아이콘만(lib/itemEffects perksOfItems cardIcons) — 하나라도 없으면 403.
//    저장은 UserXp.cardIconPick 하나. 반환: { cardIcons } — 저장한 값
export async function POST(request) {
  try {
    const auth = await requireUser();
    if (auth.deny) return auth.deny;
    const maint = await denyIfMaintenance(auth.session);
    if (maint) return maint;
    if (!auth.userId) return NextResponse.json({ success: false, error: "디스코드 계정을 확인할 수 없습니다." }, { status: 400 });

    const body = await request.json().catch(() => ({}));
    const raw = body?.set;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return NextResponse.json({ success: false, error: "알 수 없는 요청입니다." }, { status: 400 });
    const next = {};
    for (const [k, v] of Object.entries(raw)) {
      const kind = String(k).toLowerCase(), pack = String(v ?? "").trim().toLowerCase();
      if (!CARD_ICON_KIND_OF[kind]) return NextResponse.json({ success: false, error: "알 수 없는 단추입니다." }, { status: 400 });
      if (!pack) continue;
      if (!ICON_PACK_OF[pack]) return NextResponse.json({ success: false, error: "알 수 없는 아이콘입니다." }, { status: 400 });
      next[kind] = pack;
    }

    await connectToDatabase();
    if (Object.keys(next).length) {
      const perks = await getPerks(auth.userId);
      const owned = new Set(Array.isArray(perks.cardIcons) ? perks.cardIcons : []);
      if (CARD_ICON_KINDS.some(({ v }) => next[v] && !owned.has(`${next[v]}:${v}`))) {
        return NextResponse.json({ success: false, error: "가지고 있지 않은 아이콘입니다." }, { status: 403 });
      }
    }

    // 빈 값이면 칸을 지운다. XP 문서가 없는 유저(지급으로만 받음)는 쓰기인 여기서 만든다(레벨바와 같은 규칙)
    const set = Object.keys(next).length ? { $set: { cardIconPick: next } } : { $unset: { cardIconPick: 1 } };
    await UserXp.updateOne({ userId: auth.userId }, set, { upsert: true }).catch(async (e) => {
      if (e?.code !== 11000) throw e;
      await UserXp.updateOne({ userId: auth.userId }, set); // 경합 — 다른 요청이 먼저 만들었으면 그 문서에
    });
    return NextResponse.json({ success: true, data: { cardIcons: next } });
  } catch (error) {
    console.error("아이콘 저장 실패:", error);
    return NextResponse.json({ success: false, error: "저장하지 못했습니다." }, { status: 500 });
  }
}
