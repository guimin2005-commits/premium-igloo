export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import Item from "@/models/Item";
import Purchase from "@/models/Purchase";
import UserXp from "@/models/UserXp";
import ShopItem from "@/models/ShopItem";
import mongoose from "mongoose";
import { unitThingSet, MAX_PER_ORDER } from "@/lib/unitSale";
import { goedamTicketInfo } from "@/lib/goedam";
import { revokeFreeRows } from "@/lib/itemRevoke";
import { parseTargetKeys, resolveTargets, unresolvedMessage, MAX_TARGETS } from "@/lib/adminTargets";
import { isDraftMode, catalogFindById } from "@/lib/catalogDraft";
import { withPurchaseCategories } from "@/lib/itemCategoryServer";

// 📌 아이템 수동 지급 — 관리자가 등록된 아이템을 유저에게 바로 준다.
//    상점 구매와 같은 Purchase 행(itemId "grant")을 만들어 인벤토리·봇 지급 큐가 그대로 처리한다.
//    역할이 연결된 아이템은 pending 으로 두어 봇이 30초 안에 역할을 붙이고, 없으면 바로 completed.

const MAX_DAYS = 3650;
// 📌 여러 개 지급 — "all" 대상에 수량을 곱하면 한 번에 너무 많은 건이 생긴다. 대상 수 × 수량 상한 · 한 번에 넣는 묶음 크기
const MAX_ROWS = 20000;
const INSERT_CHUNK = 1000;
// 📌 역할 이전 · 역할 환불 도구의 기록 머리(lib/roleMigrationTerms TOOL_RE) — 지급 사유로 쓰지 못하게 하고, 수정 · 회수에서도 손대지 않는다
//    2026-10-04 '역할 정리'(기간 끝남 역할만 떼기 — CLEANUP_MARK_RE)도 같이 막는다. 사유를 고치면 정리 기록이 '환불 대기'로 읽힌다
const TOOL_NOTE_RE = /^역할 (이전|환불|정리)/;

// 📌 쪽 넘김(더 보기) — 최신순(createdAt · _id 내림차순)으로 limit 건씩. before 는 앞 쪽 응답의 next("<시각 ms>_<_id>") — 그보다 오래된 것부터.
//    limit 기본 300(예전 한 번에 읽던 양) · 최대 3,000(회수 뒤 화면이 '더 보기'로 펼친 깊이만큼 다시 읽을 때). 관리자 주문 목록(app/api/shop/orders)과 같은 방식
//    📌 쪽 끝에 걸친 한 사람분 지급(같은 orderId)은 나머지 건까지 같은 쪽에 붙인다 — next 는 붙이기 전 쪽 끝 기준이라 화면이 _id 로 겹친 건을 뺀다
const PAGE = 300;
const PAGE_MAX = 3000;
const GRANT_FIELDS = { userId: 1, userName: 1, itemRef: 1, itemName: 1, itemType: 1, days: 1, expiresAt: 1, status: 1, createdAt: 1, adminNote: 1, error: 1, orderId: 1, bundleName: 1, bundleRef: 1 };
const parseCursor = (v) => {
  const m = /^(\d{1,15})_([a-f0-9]{24})$/i.exec(String(v || ""));
  return m ? { at: new Date(Number(m[1])), id: new mongoose.Types.ObjectId(m[2]) } : null;
};
const olderThan = (c) => ({ $or: [{ createdAt: { $lt: c.at } }, { createdAt: c.at, _id: { $lt: c.id } }] });

// ── [조회] 최근 수동 아이템 지급 — 여러 개 지급은 1개가 한 건이라 넉넉히 읽고, 화면이 orderId 로 한 줄에 묶는다 ──
//    ?before=<next>&limit=<n> — 응답: { data, hasMore, next }
//    📌 data 건마다 categoryLabel · shortName(2026-10-17 lib/itemCategoryServer.js — 지급한 아이템(itemRef)의 분류, 이름은 지급 때 스냅샷에서 옛 머리말만 뗀 것)
export async function GET(request) {
  try {
    const { deny } = await requireAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const sp = new URL(request.url).searchParams;
    const limit = Math.min(PAGE_MAX, Math.max(1, Math.floor(Number(sp.get("limit")) || PAGE)));
    const before = parseCursor(sp.get("before"));
    const base = { itemId: "grant" };
    // 📌 2026-11-15 지급·내역 — 이름 누른 유저만(userId) · 기간(since 포함 ~ until 미포함, ISO)
    const userId = sp.get("userId");
    if (userId && /^\d{5,25}$/.test(userId)) base.userId = userId;
    const since = sp.get("since") ? new Date(sp.get("since")) : null;
    const until = sp.get("until") ? new Date(sp.get("until")) : null;
    if ((since && !isNaN(since)) || (until && !isNaN(until))) {
      base.createdAt = {};
      if (since && !isNaN(since)) base.createdAt.$gte = since;
      if (until && !isNaN(until)) base.createdAt.$lt = until;
    }
    const got = await Purchase.find(before ? { ...base, ...olderThan(before) } : base, GRANT_FIELDS)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .lean();
    const hasMore = got.length > limit;
    const rows = got.slice(0, limit);
    const tail = rows[rows.length - 1];
    if (hasMore && tail?.orderId) {
      const rest = await Purchase.find({ ...base, userId: tail.userId, orderId: tail.orderId, ...olderThan({ at: new Date(tail.createdAt || 0), id: tail._id }) }, GRANT_FIELDS)
        .sort({ createdAt: -1, _id: -1 })
        .lean();
      rows.push(...rest);
    }
    const next = hasMore && tail ? `${new Date(tail.createdAt || 0).getTime()}_${tail._id}` : "";
    return NextResponse.json({ success: true, data: await withPurchaseCategories(rows), hasMore, next });
  } catch (e) {
    console.error("아이템 지급 내역 조회 오류:", e);
    return NextResponse.json({ success: false, data: [], message: "조회 중 오류가 발생했습니다." }, { status: 500 });
  }
}

// ── [지급] { itemId, target, days, reason, qty } — 여러 명은 target 대신 targets: [...] (최대 200) ──
//    📌 qty(1~99) — ×N 으로 쌓이는 아이템(1개 단위 상품이 가리키거나 역할 없는 소모형 — lib/unitSale.js unitThingSet)만 여러 개.
//       그런 아이템은 이미 가진 사람도 건너뛰지 않고 사람마다 qty 건을 만든다(한 사람의 건은 같은 orderId). 나머지는 1개 · 1인 1개 그대로
export async function POST(request) {
  try {
    const { deny } = await requireAdmin();
    if (deny) return deny;
    await connectToDatabase();

    const b = await request.json().catch(() => ({}));
    const itemId = String(b?.itemId || "").trim();
    // 📌 지급은 늘 실사이트 아이템으로 — 봇 · 인벤토리가 draft_* 를 모른다(lib/catalogDraft.js). 초안 모드에서 고른 아이템이
    //    초안에만 있으면(새로 만들고 아직 반영 전) 따로 알린다. 나머지(연결 상품 판정 · Purchase 스냅샷)도 실사이트 값 그대로
    const item = itemId ? await Item.findById(itemId).lean().catch(() => null) : null;
    if (!item) {
      if (itemId && isDraftMode() && (await catalogFindById(Item, itemId, { select: { _id: 1 } }))) {
        return NextResponse.json({ success: false, code: "DRAFT", message: "실사이트 반영 전인 아이템은 지급할 수 없습니다." }, { status: 409 });
      }
      return NextResponse.json({ success: false, message: "지급할 아이템을 선택해 주세요." }, { status: 400 });
    }
    if (item.type === "physical") {
      return NextResponse.json({ success: false, message: "기프트카드는 수동 지급할 수 없습니다." }, { status: 400 });
    }
    const days = Math.min(MAX_DAYS, Math.max(0, Math.trunc(Number(b?.days) || 0)));
    const reason = String(b?.reason || "").trim().slice(0, 120);
    // 도구 머리로 시작하면 그 지급이 역할 이전 · 환불 도구의 기록으로 읽힌다(회수 · 사유 수정도 막혀 손댈 수 없게 된다)
    if (TOOL_NOTE_RE.test(reason)) {
      return NextResponse.json({ success: false, message: "'역할 이전' · '역할 환불' · '역할 정리'로 시작하는 사유는 쓸 수 없습니다." }, { status: 400 });
    }
    const qtyIn = Math.max(1, Math.min(MAX_PER_ORDER, Math.trunc(Number(b?.qty) || 1)));
    const linkedShops = await ShopItem.find({ itemId: String(item._id) }, { type: 1, roleId: 1, itemId: 1, unitSale: 1, durations: 1 }).lean();
    // 괴담회 추첨권 아이템도 ×N(관리 아이템 목록 stackable · 인벤토리와 같다 — 2026-10-25 추첨권을 여러 장 수동 지급할 수 있게)
    const ticket = await goedamTicketInfo().catch(() => ({ id: "" }));
    const stackable = (!!ticket.id && ticket.id === String(item._id)) || unitThingSet(linkedShops, [item]).has(`i:${item._id}`);
    if (qtyIn > 1 && !stackable) {
      return NextResponse.json({ success: false, message: "이 아이템은 1개만 지급할 수 있습니다." }, { status: 400 });
    }
    const qty = stackable ? qtyIn : 1;
    // 📌 DM 알림(2026-10-28) — 켜면 한 사람분 주문의 첫 건에 grantDm(봇 features/grantDm.js 가 「운영진 지급」 DM). 역할 아이템은 봇 지급 큐가 이미 DM 을 보내 세우지 않는다
    const dm = b?.dm === true && !item.roleId;
    // 📌 2026-10-29 지급 창에서 고친 DM 제목 · 본문(이번 지급만) — 고치지 않은 칸은 오지 않는다(null → 봇이 틀 그대로). 빈 글도 고친 글로 둔다
    const ownText = (v, max) => (dm && typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim().slice(0, max) : null);
    const dmTitle = ownText(b?.dmTitle, 256);
    const dmBody = ownText(b?.dmBody, 4096);

    // 대상 — "all" 이면 XP 기록이 있는 전원, 아니면 ID·닉네임으로 찾는다 (XP 수동 지급과 같은 규칙)
    //    📌 여러 명 — { targets: [...] }(lib/adminTargets.js). 키가 하나면 { target } 한 명 경로와 똑같이(응답도 같다).
    //       targets 로 온 키는 "all"(전체)로 읽지 않는다 — 이름이 "all" 인 유저로 찾는다
    const listKeys = Array.isArray(b?.targets) ? parseTargetKeys(b.targets) : [];
    if (listKeys.length > MAX_TARGETS) {
      return NextResponse.json({ success: false, message: `한 번에 ${MAX_TARGETS}명까지 지정할 수 있습니다.` }, { status: 400 });
    }
    const fromList = listKeys.length > 0;
    const multi = listKeys.length > 1;
    const target = fromList ? (multi ? "" : listKeys[0]) : b?.target;
    let targets = [];
    if (!fromList && target === "all") {
      targets = await UserXp.find({}, { userId: 1, username: 1, displayName: 1 }).lean();
      if (targets.length === 0) return NextResponse.json({ success: false, message: "지급 대상이 없습니다." }, { status: 404 });
    } else if (multi) {
      // 전부 아니면 없음 — 못 찾은 키 · 겹치는 이름이 하나라도 있으면 아무에게도 주지 않는다. 통과하면 아래는 전체 지급과 같은 길(이미 보유 건너뜀 · 수량)
      const r = await resolveTargets(listKeys, { userId: 1, username: 1, displayName: 1 });
      if (r.missing.length || r.ambiguous.length) {
        return NextResponse.json({
          success: false,
          message: unresolvedMessage(r.missing, r.ambiguous),
          missing: r.missing,
          ambiguous: r.ambiguous,
        }, { status: 409 });
      }
      targets = r.found;
    } else {
      const key = String(target || "").trim();
      if (!key) return NextResponse.json({ success: false, message: "지급 대상을 입력해주세요." }, { status: 400 });
      // 유저 ID 가 맞으면 그 한 명만 — 아니면 사용자명 · 표시 이름으로 찾되, 여러 명이 걸리면 아무에게도 주지 않는다 (동명이인)
      targets = await UserXp.find({ userId: key }, { userId: 1, username: 1, displayName: 1 }).lean();
      if (targets.length === 0) {
        targets = await UserXp.find({ $or: [{ username: key }, { displayName: key }] }, { userId: 1, username: 1, displayName: 1 }).lean();
      }
      if (targets.length > 1) {
        return NextResponse.json({
          success: false,
          message: `같은 이름의 유저가 ${targets.length}명입니다. 유저 ID로 지정해 주세요. (${targets.slice(0, 5).map((r) => `${r.displayName || r.username || "이름 없음"} ${r.userId}`).join(", ")})`,
        }, { status: 409 });
      }
      if (targets.length === 0) return NextResponse.json({ success: false, message: "해당 유저를 찾을 수 없습니다." }, { status: 404 });
    }

    if (targets.length * qty > MAX_ROWS) {
      return NextResponse.json({ success: false, message: `한 번에 ${MAX_ROWS.toLocaleString()}개까지 지급할 수 있습니다. 수량을 줄여 주세요.` }, { status: 400 });
    }

    // 1인 1개 — 같은 아이템을 아직 살아 있는 채로 들고 있으면 건너뛴다 (상점 구매·패스 보상·수동 지급 모두). ×N 아이템은 더 쌓는다
    const now = new Date();
    const alive = stackable ? [] : await Purchase.find(
      {
        userId: { $in: targets.map((t) => t.userId) },
        itemRef: String(item._id),
        status: { $in: ["pending", "completed"] },
        consumedAt: null, // 다 쓴 소모품은 다시 줄 수 있다
        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      },
      { userId: 1 }
    ).lean();
    const has = new Set(alive.map((a) => a.userId));

    const rows = [];
    for (const t of targets) {
      if (has.has(t.userId)) continue;
      // 한 사람분은 한 주문 — 주문 내역 · 원장이 "×N" 한 줄로 묶는다
      const orderId = new mongoose.Types.ObjectId().toString();
      for (let k = 0; k < qty; k++) rows.push({
        orderId,
        createdAt: now,
        userId: t.userId,
        userName: t.displayName || t.username || "",
        itemId: "grant",
        itemRef: String(item._id),
        itemName: item.name,
        itemType: item.type,
        roleId: item.roleId || "",
        price: 0,
        payMethod: "xp",
        paidXp: 0,
        paidPoint: 0,
        days,
        expiresAt: days > 0 ? new Date(now.getTime() + days * 86400000) : null,
        contact: "",
        // 📌 메모는 유저 구매 내역에 "운영진 메모" 로 보인다 — 관리자 이름을 붙이지 않는다
        adminNote: reason || "관리자 지급",
        // 역할이 있으면 봇이 붙인 뒤 completed 로 바꾼다. 없으면 사이트 보유라 바로 완료.
        status: item.roleId ? "pending" : "completed",
        processedAt: item.roleId ? null : now,
        ...(dm && k === 0
          ? { grantDm: true, grantDmAt: null, ...(dmTitle != null ? { grantDmTitle: dmTitle } : {}), ...(dmBody != null ? { grantDmBody: dmBody } : {}) }
          : {}),
      });
    }
    for (let i = 0; i < rows.length; i += INSERT_CHUNK) await Purchase.insertMany(rows.slice(i, i + INSERT_CHUNK));

    const people = rows.length / qty;
    const skipped = targets.length - people;
    if (rows.length === 0) {
      return NextResponse.json({ success: false, message: "이미 모두 보유하고 있습니다." }, { status: 409 });
    }
    return NextResponse.json({
      success: true,
      message: `${people}명에게 ${qty > 1 ? `${qty}개씩 ` : ""}지급했습니다.${skipped > 0 ? ` (이미 보유 ${skipped}명 건너뜀)` : ""}${dm ? " DM 은 봇이 차례로 보냅니다." : ""}`,
      data: { count: people, qty, skipped, dm },
    });
  } catch (e) {
    console.error("아이템 수동 지급 오류:", e);
    return NextResponse.json({ success: false, message: "처리 중 오류가 발생했습니다." }, { status: 500 });
  }
}

// ── [사유 수정 · 회수] { ids, adminNote } 사유만 바꾼다 / { ids, revoke: true } 회수 ──
//    📌 운영진 지급 건(itemId "grant")만 — 상점 구매는 낸 값이 걸려 관리자 주문 처리(app/api/shop/orders)에서 한다.
//    📌 역할 이전 · 역할 환불 · 역할 정리 기록은 손대지 않는다 — 그 도구가 adminNote 머리("역할 이전" · "역할 환불" · "역할 정리")로 자기 기록을 찾고,
//       회수 상태도 "그 도구로 환불함"으로 읽는다(lib/roleMigrationTerms MARK_RE · REFUND_MARK_RE). 그 기록은 관리 › 역할 이전에서 다룬다.
//    회수: 봇이 아직 안 붙인 대기 건은 취소, 보유 중인 건은 refunded(revokedAt · roleDetached false) — 봇 processRefunds 가
//       다른 근거가 없을 때 역할을 떼고, 낸 값이 없어 환불 DM 은 보내지 않는다. 인벤토리 · 효과는 바로 빠진다(my-items · ownedItems 가 refunded 를 뺀다)
//       📌 lib/itemRevoke.js revokeFreeRows — 이미 쓴 건(consumedAt)은 건너뛰고, 봇이 역할을 뗀 사이트 보유 건은 roleDetached 를 그대로 둔다
const MAX_IDS = 1200; // 세트 하나가 가장 많을 때(구성 12 × 99개)까지 — 넘치면 일부만 회수된다
export async function PATCH(request) {
  try {
    const { deny } = await requireAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const { ids, adminNote, revoke } = await request.json();
    const list = [...new Set((Array.isArray(ids) ? ids : []).map((v) => String(v || "")))]
      .filter((v) => mongoose.isValidObjectId(v))
      .slice(0, MAX_IDS);
    if (!list.length) return NextResponse.json({ success: false, message: "잘못된 요청입니다." }, { status: 400 });
    const base = { _id: { $in: list }, itemId: "grant", adminNote: { $not: TOOL_NOTE_RE } };

    if (revoke) {
      const { done } = await revokeFreeRows({ ids: list, extra: { itemId: "grant", adminNote: { $not: TOOL_NOTE_RE } } });
      if (!done) return NextResponse.json({ success: false, message: "회수할 수 있는 지급이 없습니다." }, { status: 409 });
      return NextResponse.json({ success: true, done, message: `${done}건을 회수했습니다.` });
    }

    const note = String(adminNote ?? "").trim().slice(0, 100);
    if (!note) return NextResponse.json({ success: false, message: "사유를 입력해주세요." }, { status: 400 });
    // 도구 머리로 시작하면 그 기록이 역할 이전 · 환불 도구의 기록으로 읽힌다
    if (TOOL_NOTE_RE.test(note)) return NextResponse.json({ success: false, message: "'역할 이전' · '역할 환불' · '역할 정리'로 시작하는 사유는 쓸 수 없습니다." }, { status: 400 });
    const r = await Purchase.updateMany(base, { $set: { adminNote: note } });
    if (!r.matchedCount) return NextResponse.json({ success: false, message: "바꿀 수 있는 지급이 없습니다." }, { status: 409 });
    return NextResponse.json({ success: true, done: r.modifiedCount || 0, message: "사유를 고쳤습니다." });
  } catch (e) {
    console.error("아이템 지급 수정 오류:", e);
    return NextResponse.json({ success: false, message: "처리 중 오류가 발생했습니다." }, { status: 500 });
  }
}
