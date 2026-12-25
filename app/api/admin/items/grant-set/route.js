export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import Purchase from "@/models/Purchase";
import UserXp from "@/models/UserXp";
import ShopItem from "@/models/ShopItem";
import BotMessage from "@/models/BotMessage";
import { BUNDLE_TYPE, bundleUnits, normalizeBundle } from "@/lib/bundle";
import { bundleGrantPlan, withBundleItems } from "@/lib/bundleServer";
import { mergeTemplate, renderTemplate } from "@/lib/botMessages";
import { isDraftMode, catalogFindById } from "@/lib/catalogDraft";
import { parseTargetKeys, resolveTargets, unresolvedMessage, MAX_TARGETS } from "@/lib/adminTargets";
import { timingOf } from "@/app/api/shop/_lib/renewal";

// 📌 세트 한 번에 지급(2026-12-25 운영자 "세트 상품을 한 번에 지급할 수 있는 기능") — 상점 세트(lib/bundle.js)의 구성 아이템을 한 사람분 주문 하나로 준다.
//    · 건 모양은 아이템 수동 지급(app/api/admin/items/grant)과 같다(itemId "grant") + bundleName · bundleRef(세트 이름 · 상품 id). 내역 · 사유 · 회수도 그 API 가 다룬다
//    · 가진 구성은 세트 구매와 같은 판정(componentStates) — 영구로 가진 것은 빼고, 기간제 구성은 이어 붙이고, 영구 구성을 기간제로만 가졌으면 영구로 준다
//    · 값 · 재고 · 판매 수는 건드리지 않는다(판 것이 아니다). 숨긴 세트도 줄 수 있다. 초안에만 있는 세트는 못 준다
//    GET  → { data: [{ _id, name, active, units, items: [구성 표기] }] }
//    POST { setId, targets: [...] | target: "all", reason, dm, dmTitle, dmBody } — 못 찾은 사람이 하나라도 있으면 아무에게도 주지 않는다(409)
const MAX_ROWS = 20000;
const INSERT_CHUNK = 1000;
const TOOL_NOTE_RE = /^역할 (이전|환불|정리)/; // 역할 이전 도구 기록으로 읽히는 사유(app/api/admin/items/grant 와 같다)
const DM_KEY = "itemGrantNotice";
const fail = (message, status = 400, extra = {}) => NextResponse.json({ success: false, message, ...extra }, { status });

export async function GET() {
  try {
    const { deny } = await requireAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const sets = await ShopItem.find({ type: BUNDLE_TYPE }, { name: 1, type: 1, active: 1, bundle: 1, sortOrder: 1, createdAt: 1 }).sort({ active: -1, sortOrder: 1, createdAt: -1 }).lean();
    const list = await withBundleItems(sets);
    return NextResponse.json({
      success: true,
      data: list
        .map((s) => ({
          _id: String(s._id), name: s.name || "", active: s.active !== false,
          units: normalizeBundle(s.bundle).reduce((n, c) => n + c.qty, 0),
          items: (s.bundleItems || []).map(({ itemId, days, qty, name, shortName, icon, imageUrl, color, type, categoryLabel }) => ({ itemId, days, qty, name: shortName || name, icon, imageUrl, color, type, categoryLabel })),
        }))
        .filter((s) => s.items.length && s.items.every((c) => c.name)), // 구성 아이템이 지워진 세트는 줄 수 없다
    });
  } catch (e) {
    console.error("지급할 세트 조회 오류:", e);
    return fail("조회 중 오류가 발생했습니다.", 500);
  }
}

export async function POST(request) {
  try {
    const { deny } = await requireAdmin();
    if (deny) return deny;
    await connectToDatabase();

    const b = await request.json().catch(() => ({}));
    const setId = String(b?.setId || "").trim();
    const set = mongoose.isValidObjectId(setId) ? await ShopItem.findOne({ _id: setId, type: BUNDLE_TYPE }).lean() : null;
    if (!set) {
      if (mongoose.isValidObjectId(setId) && isDraftMode() && (await catalogFindById(ShopItem, setId, { select: { _id: 1 } }))) return fail("실사이트 반영 전인 세트는 지급할 수 없습니다.", 409, { code: "DRAFT" });
      return fail("지급할 세트를 선택해 주세요.");
    }
    const reason = String(b?.reason || "").trim().slice(0, 120);
    if (TOOL_NOTE_RE.test(reason)) return fail("'역할 이전', '역할 환불', '역할 정리'로 시작하는 사유는 쓸 수 없습니다.");

    // ── 받는 사람 ──
    const proj = { userId: 1, username: 1, displayName: 1 };
    const keys = Array.isArray(b?.targets) ? parseTargetKeys(b.targets) : [];
    if (keys.length > MAX_TARGETS) return fail(`한 번에 ${MAX_TARGETS}명까지 지정할 수 있습니다.`);
    let targets;
    if (keys.length) {
      const r = await resolveTargets(keys, proj);
      if (r.missing.length || r.ambiguous.length) return fail(unresolvedMessage(r.missing, r.ambiguous), 409, { missing: r.missing, ambiguous: r.ambiguous });
      targets = r.found;
    } else if (b?.target === "all") targets = await UserXp.find({}, proj).lean();
    else return fail("지급 대상을 입력해 주세요.");
    if (!targets.length) return fail("지급 대상이 없습니다.", 404);

    // ── 사람마다 줄 것 ──
    const plan = await bundleGrantPlan(set, targets.map((t) => t.userId));
    if (!plan.ok) return fail(plan.why === "empty" ? "세트 구성이 비어 있습니다." : "세트에 지워진 아이템이 있어 지급할 수 없습니다.", 409);
    const all = plan.comps.reduce((n, c) => n + c.qty, 0);
    const gives = targets.map((t) => ({ t, units: bundleUnits(plan.comps, plan.statesOf(t.userId)) })).filter((g) => g.units.length);
    if (!gives.length) return fail("이미 모두 보유하고 있습니다.", 409);
    if (gives.reduce((n, g) => n + g.units.length, 0) > MAX_ROWS) return fail(`한 번에 ${MAX_ROWS.toLocaleString()}개까지 지급할 수 있습니다. 나눠서 지급해 주세요.`);

    // 📌 DM — 봇 「운영진 지급」(features/grantDm.js)은 첫 건의 아이템 이름을 쓰므로, 세트 이름을 채운 글을 여기서 만들어 싣는다(봇을 새로 올리지 않아도 된다).
    //    수량 칸은 봇이 그 주문의 건 수로 적는다. 역할 아이템은 봇 지급 큐가 따로 DM 을 보내 표시를 달지 않는다
    const note = reason || "관리자 지급";
    const dm = b?.dm === true;
    const own = (v, max) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim().slice(0, max) : null);
    const dmTitle = own(b?.dmTitle, 256), dmBody = own(b?.dmBody, 4096);
    const tpl = dm ? mergeTemplate(DM_KEY, (await BotMessage.findOne({ key: DM_KEY }).lean()) || null) : null;
    const dmOf = (n) => {
      const e = renderTemplate(tpl, { item: set.name, qty: `${n.toLocaleString("ko-KR")}개`, reason: note }).embed;
      return { grantDm: true, grantDmAt: null, grantDmTitle: dmTitle ?? e?.title ?? "", grantDmBody: dmBody ?? e?.description ?? "" };
    };

    const now = new Date();
    const rows = gives.flatMap(({ t, units }) => {
      const orderId = new mongoose.Types.ObjectId().toString();
      const head = units.findIndex((u) => !plan.byId.get(u.comp.itemId).roleId); // DM 표시를 달 건
      return units.map((u, k) => {
        const it = plan.byId.get(u.comp.itemId);
        const timing = timingOf(u.state.state === "renew" ? { renew: u.state.base } : {}, u.comp.days, now.getTime());
        return {
          orderId, createdAt: now, userId: t.userId, userName: t.displayName || t.username || "",
          itemId: "grant", itemRef: u.comp.itemId, itemName: it.name, itemType: it.type, roleId: it.roleId || "",
          bundleName: set.name, bundleRef: String(set._id), bundleHead: k === 0,
          price: 0, payMethod: "xp", paidXp: 0, paidPoint: 0,
          days: u.comp.days, expiresAt: timing.expiresAt, renewOf: timing.renewOf, startsAt: timing.startsAt,
          contact: "", adminNote: note,
          status: it.roleId ? "pending" : "completed", processedAt: it.roleId ? null : now,
          ...(dm && k === head ? dmOf(units.filter((x) => !plan.byId.get(x.comp.itemId).roleId).length) : {}),
        };
      });
    });
    for (let i = 0; i < rows.length; i += INSERT_CHUNK) await Purchase.insertMany(rows.slice(i, i + INSERT_CHUNK));

    const skipped = targets.length - gives.length;
    const some = gives.some((g) => g.units.length < all);
    return NextResponse.json({
      success: true,
      message: `${gives.length}명에게 지급했습니다.${some ? " 이미 가진 아이템은 뺐습니다." : ""}${skipped ? ` 모두 가진 ${skipped}명은 건너뛰었습니다.` : ""}${dm ? " DM은 봇이 차례로 보냅니다." : ""}`,
      data: { count: gives.length, rows: rows.length, skipped, dm },
    });
  } catch (e) {
    console.error("세트 지급 오류:", e);
    return fail("처리 중 오류가 발생했습니다.", 500);
  }
}
