export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import { couponDiscount, couponError, couponClaimFilter, couponReleaseUpdate } from "@/lib/shopPricing";
import Coupon from "@/models/Coupon";
import UserCoupon from "@/models/UserCoupon";
import CodeGrant from "@/models/CodeGrant";
import Payout from "@/models/Payout";
import { denyIfMaintenance } from "@/lib/apiAuth";
import { denyIfXpStopped } from "@/lib/xpStop";
import { grantRewardAs } from "@/lib/rewardGrant";

// 디스코드에서 역할 보유 여부 확인 (보상형 쿠폰의 사용 조건)
async function hasRole(userId, roleId) {
  try {
    const res = await fetch(
      `https://discord.com/api/v10/guilds/${process.env.DISCORD_GUILD_ID}/members/${userId}`,
      { headers: { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}` } }
    );
    if (!res.ok) return false;
    const member = await res.json();
    return Array.isArray(member.roles) && member.roles.includes(roleId);
  } catch {
    return false;
  }
}

// ── [조회] 내 쿠폰 지갑 ──
//    total 쿼리를 주면 주문 금액 기준으로 할인액·사용 가능 여부를 함께 계산해준다
export async function GET(request) {
  try {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) return NextResponse.json({ success: false, data: [] }, { status: 401 });

    await connectToDatabase();
    const total = Math.max(0, Math.floor(Number(new URL(request.url).searchParams.get("total")) || 0));

    const wallet = await UserCoupon.find({ userId, status: "unused" }).sort({ issuedAt: -1 }).lean();
    if (wallet.length === 0) return NextResponse.json({ success: true, data: [] });

    // 지갑에는 할인형만 남는다 (보상형은 입력 즉시 소비됨)
    const coupons = await Coupon.find({ _id: { $in: wallet.map((w) => w.couponId) }, kind: { $ne: "reward" } }).lean();
    const byId = new Map(coupons.map((c) => [String(c._id), c]));

    const data = wallet
      .map((w) => {
        const c = byId.get(w.couponId);
        if (!c) return null;
        const reason = couponError(c, total, userId);
        return {
          id: String(w._id),
          code: c.code,
          // 이름이 없으면 코드 대신 일반 명칭 (코드는 화면에 노출하지 않는다)
          name: c.name || (c.type === "percent" ? `${c.value}% 할인 쿠폰` : `${c.value.toLocaleString()} XP 할인 쿠폰`),
          type: c.type,
          value: c.value,
          maxDiscount: c.maxDiscount,
          payScope: c.payScope || "both",
          minTotal: c.minTotal,
          expiresAt: c.expiresAt,
          source: w.source,
          usable: !reason,
          reason,
          discount: reason ? 0 : couponDiscount(c, total),
        };
      })
      .filter(Boolean);

    return NextResponse.json({ success: true, data });
  } catch (e) {
    return NextResponse.json({ success: false, data: [] }, { status: 500 });
  }
}

// ── [등록] 코드를 입력해 내 지갑에 담기 ──
export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ success: false, message: "로그인이 필요합니다." }, { status: 401 });
    }
    // 📌 점검 중에는 쿠폰 등록(보상형은 즉시 지급)을 서버에서 막는다 (관리자는 통과)
    const maintenance = await denyIfMaintenance(session);
    if (maintenance) return maintenance;

    await connectToDatabase();
    const { code } = await request.json();
    const normalized = (code || "").trim().toUpperCase();
    if (!normalized) {
      return NextResponse.json({ success: false, message: "쿠폰 코드를 입력해주세요." }, { status: 400 });
    }

    const coupon = await Coupon.findOne({ code: normalized }).lean();
    // 금액 조건(minTotal)은 사용할 때 따지므로 등록 시점에는 total=0으로 제외하고 검사
    if (!coupon || !coupon.active || coupon.ownedOnly) {
      return NextResponse.json({ success: false, message: "유효하지 않은 쿠폰입니다." }, { status: 404 });
    }
    if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) {
      return NextResponse.json({ success: false, message: "만료된 쿠폰입니다." }, { status: 410 });
    }
    if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) {
      return NextResponse.json({ success: false, message: "사용 한도가 초과된 쿠폰입니다." }, { status: 409 });
    }
    if (coupon.perUserLimit > 0) {
      const mine = (coupon.usedBy || []).filter((u) => u === userId).length;
      if (mine >= coupon.perUserLimit) {
        return NextResponse.json({ success: false, message: "이미 사용한 쿠폰입니다." }, { status: 409 });
      }
    }

    // ── 보상형: 역할·XP를 바로 지급하고 사용 처리 (지갑에 남기지 않는다) ──
    if (coupon.kind === "reward") {
      if (coupon.requiredRoleId) {
        const allowed = await hasRole(userId, coupon.requiredRoleId);
        if (!allowed) {
          const label = coupon.requiredRoleName ? `[${coupon.requiredRoleName}] ` : "";
          return NextResponse.json({ success: false, message: `${label}역할 보유자만 사용할 수 있습니다.` }, { status: 403 });
        }
      }

      // 📌 XP 를 주는 보상 쿠폰은 XP 획득 중단 중이면 사용권을 잡기 전에 막는다 — 사용권만 쓰이고 XP 는 봇에서 막히는 일이 없게
      if (coupon.rewardXp > 0) {
        const stopped = await denyIfXpStopped(userId);
        if (stopped) return stopped;
      }

      // 📌 사용권부터 잡는다 — 위 한도 검사는 읽은 값이라, 동시에 여러 번 보내면 모두 통과해 보상이 여러 번 지급된다.
      //    한도 검사와 사용 기록을 조건부 갱신 한 번으로 묶고, 잡은 요청만 지급을 예약한다
      const took = await Coupon.updateOne(couponClaimFilter(coupon, userId), { $inc: { usedCount: 1 }, $push: { usedBy: userId } });
      if (!took.modifiedCount) {
        return NextResponse.json({ success: false, message: "이미 사용했거나 한도가 찬 쿠폰입니다." }, { status: 409 });
      }

      // 지급 예약에 실패하면 사용권을 되돌려 다시 입력할 수 있게 한다 (삼키면 사용 처리만 남고 보상은 사라진다)
      try {
        // 📌 2026-12-05 아이템 보상 — 실패하기 쉬운 아이템부터(실사이트에 없음 · 결제 자물쇠) 주고 나서 역할 · XP 를 예약한다.
        //    아이템이 실패하면 아무것도 주지 않은 채 사용권만 되돌린다(역할 · XP 를 먼저 주면 다시 입력할 때 두 번 받는다)
        if (coupon.rewardItemId) {
          await grantRewardAs(
            { source: "code", itemId: "grant", note: `쿠폰 사용: ${coupon.code}` },
            userId,
            { kind: "item", itemId: coupon.rewardItemId, days: coupon.rewardItemDays || 0 },
            `쿠폰 ${coupon.code}`,
            session.user.name || ""
          );
        }
        if (coupon.rewardRoleId) {
          await CodeGrant.create({
            userId, userName: session.user.name || "",
            roleId: coupon.rewardRoleId, code: coupon.code,
          });
        }
        if (coupon.rewardXp > 0) {
          await Payout.create({
            userName: session.user.name || "", userId,
            amount: coupon.rewardXp,
            reason: `쿠폰 사용: ${coupon.code}`,
            source: "code",
          });
        }
      } catch (e) {
        await Coupon.updateOne({ _id: coupon._id }, couponReleaseUpdate(userId), { updatePipeline: true }).catch(() => {});
        throw e;
      }

      return NextResponse.json({
        success: true,
        message: coupon.reward || "보상이 지급됩니다. 잠시 후 반영돼요.",
      });
    }

    // ── 할인형: 지갑에 담아 결제 때 사용 ──
    const dup = await UserCoupon.findOne({ userId, couponId: String(coupon._id), status: "unused" }).lean();
    if (dup) {
      return NextResponse.json({ success: false, message: "이미 보유 중인 쿠폰입니다." }, { status: 409 });
    }

    await UserCoupon.create({
      userId,
      userName: session.user.name || "",
      couponId: String(coupon._id),
      code: coupon.code,
      source: "code",
    });

    return NextResponse.json({ success: true, message: `"${coupon.name || "할인 쿠폰"}"을 받았습니다.` });
  } catch (e) {
    return NextResponse.json({ success: false, message: "쿠폰 등록 중 오류가 발생했습니다." }, { status: 500 });
  }
}
