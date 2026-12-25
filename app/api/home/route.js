export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { connectToDatabase } from "@/lib/mongodb";
import UserXp from "@/models/UserXp";
import BotSetting from "@/models/BotSetting";
import ShopItem from "@/models/ShopItem";
import { catalogFind } from "@/lib/catalogDraft";
import { inSaleWindow, releasedMs } from "@/lib/saleWindow";
import { isAdminName } from "@/lib/admins";
import { isAdminViewer } from "@/lib/adminViewServer";

// 📌 2026-12-14 홈 바로가기 두 줄의 정보 한 줄(운영자 「다 넣어」 — 홈 다듬기 시안 3번) — 가벼운 값만.
//    arcticNew = 판매 중인 상품 중 14일 안에 올라온 수(0 이면 화면이 숨긴다). 상점이 닫혀 있으면 null. 모두 같은 값이라 인스턴스마다 60초 기억
//    me = 로그인했으면 { level, rank } — 순위는 LEVEL 과 같은 규칙(나보다 위 + 1, 동점은 userId 오름차순 — app/api/xp/me). LEVEL 비공개면 null
//    무거운 내 정보(/api/xp/me)를 홈에서 부르지 않으려고 따로 둔다
//    📌 2026-12-14 top = 홈 「랭킹」 구역(운영자 「A안으로」 — 시안 .claude/mockups/home-renewal/tidy-sheet.png) 현재 XP TOP 10 { rank, name, level }.
//       LEVEL 랭킹 「현재」(api/xp/leaderboard period=all)와 같은 줄 세우기(XP 내림차순 · 동점은 userId 오름차순) · 같은 이름(서버 별명 → 아이디).
//       사진 · 배지는 안 준다(디스코드 호출 없이). LEVEL 비공개면 빈 목록

const TTL = 60 * 1000;
const NEW_DAYS = 14;
let cache = { at: 0, data: null };

const TOP = 10;
async function loadPublic() {
  const setting = await BotSetting.findOne({ key: "main" }, { levelPublic: 1, shopPublic: 1 }).lean();
  const topDocs = await UserXp.find({}, { userId: 1, displayName: 1, username: 1, level: 1 }).sort({ xp: -1, userId: 1 }).limit(TOP).lean();
  const top = topDocs.map((u, i) => ({ rank: i + 1, name: u.displayName || u.username || "이름 없음", level: u.level || 0 }));
  const levelOpen = !!setting?.levelPublic;
  const shopOpen = levelOpen && !!setting?.shopPublic;
  let arcticNew = null;
  if (shopOpen) {
    const since = Date.now() - NEW_DAYS * 86400000;
    const list = await catalogFind(ShopItem, { active: true }, { select: { _id: 1, active: 1, createdAt: 1, saleFrom: 1, saleUntil: 1 } });
    arcticNew = list.filter((s) => inSaleWindow(s) && releasedMs(s) >= since).length;
  }
  return { levelOpen, arcticNew, top };
}

export async function GET() {
  try {
    await connectToDatabase();
    if (!cache.data || Date.now() - cache.at > TTL) cache = { at: Date.now(), data: await loadPublic() };
    const pub = cache.data;
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id ? String(session.user.id) : "";
    let me = null;
    const levelShown = pub.levelOpen || (isAdminName(session?.user?.name) && (await isAdminViewer(session)));
    if (userId && levelShown) {
      const doc = await UserXp.findOne({ userId }, { xp: 1, level: 1 }).lean();
      if (doc) {
        const xp = doc.xp || 0;
        const above = await UserXp.countDocuments({ $or: [{ xp: { $gt: xp } }, { xp, userId: { $lt: userId } }] });
        me = { level: doc.level || 0, rank: above + 1 };
      }
    }
    return NextResponse.json({ success: true, arcticNew: pub.arcticNew, me, top: levelShown ? pub.top : [] }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("홈 정보 조회 오류:", e);
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
