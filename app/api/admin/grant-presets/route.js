export const dynamic = "force-dynamic";

// 📌 관리 › 지급 지급 칸 「자주 쓰는 지급」(운영자 「이대로 만들어」 ②) — Setting key "grantPresets"(초안 키 아님 · 실사이트와 같은 값)
//    GET → { presets } · PUT { presets } → 통째로 바꿔 저장(칸에서 「＋ 지금 칸 저장」 · 「지우기」가 목록 전체를 보낸다)
//    한 개: { id, name, kind: xp|point|item|set|coupon|coin, dir: give|take, mode: same|each, amount, target, slots: [{ amount, target }], reason, dm,
//            item: { itemId, daysMode, days, qty }, couponId, setId } — 지금 칸에 적힌 그대로(대상까지). 고르면 칸이 그대로 채워진다
//    📌 2026-12-23 쿠폰 · 코인 추가. slots 는 한 줄에 한 사람(예전에 저장한 것은 한 줄에 여러 명일 수 있다 — 화면이 풀어 읽는다)
import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import Setting from "@/models/Setting";

const KEY = "grantPresets";
const MAX = 20;
const MAX_SLOTS = 200; // 한 번에 줄 수 있는 사람 수(lib/adminTargetKeys MAX_TARGETS)와 같게
const KINDS = ["xp", "point", "item", "set", "coupon", "coin"];
const str = (v, n) => String(v ?? "").trim().slice(0, n);
const num = (v, max = 1e12) => Math.min(max, Math.max(0, Math.trunc(Number(v) || 0)));

function clean(p) {
  if (!p || typeof p !== "object") return null;
  const name = str(p.name, 20);
  if (!name) return null;
  const kind = KINDS.includes(p.kind) ? p.kind : "xp";
  const money = kind !== "item" && kind !== "set" && kind !== "coupon";
  const slots = Array.isArray(p.slots) ? p.slots.slice(0, MAX_SLOTS).map((s) => ({ amount: num(s?.amount), target: str(s?.target, 4000) })) : [];
  const it = p.item && typeof p.item === "object" ? p.item : {};
  return {
    id: str(p.id, 40) || `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name,
    kind,
    dir: p.dir === "take" && (kind === "xp" || kind === "point") ? "take" : "give",
    mode: p.mode === "each" && money ? "each" : "same",
    amount: num(p.amount),
    target: str(p.target, 4000),
    slots,
    reason: str(p.reason, 120),
    dm: !!p.dm,
    item: kind === "item"
      ? { itemId: str(it.itemId, 40), daysMode: ["0", "7", "30", "custom"].includes(String(it.daysMode)) ? String(it.daysMode) : "0", days: str(it.days, 5), qty: str(it.qty, 3) || "1" }
      : null,
    couponId: kind === "coupon" ? str(p.couponId, 40) : "",
    setId: kind === "set" ? str(p.setId, 40) : "",
  };
}

export async function GET() {
  try {
    const { deny } = await requireAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const doc = await Setting.findOne({ key: KEY }).lean();
    const presets = Array.isArray(doc?.value) ? doc.value.map(clean).filter(Boolean) : [];
    return NextResponse.json({ success: true, data: { presets } });
  } catch (e) {
    console.error("자주 쓰는 지급 조회 오류:", e);
    return NextResponse.json({ success: false, message: "불러오지 못했습니다." }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    const { deny } = await requireAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const b = await request.json().catch(() => ({}));
    if (!Array.isArray(b?.presets)) return NextResponse.json({ success: false, message: "목록을 보내 주십시오." }, { status: 400 });
    const seen = new Set();
    const presets = b.presets.map(clean).filter((p) => p && !seen.has(p.id) && seen.add(p.id));
    if (presets.length > MAX) return NextResponse.json({ success: false, message: `자주 쓰는 지급은 ${MAX}개까지입니다.` }, { status: 400 });
    await Setting.updateOne({ key: KEY }, { $set: { value: presets, updatedAt: new Date() } }, { upsert: true });
    return NextResponse.json({ success: true, data: { presets } });
  } catch (e) {
    console.error("자주 쓰는 지급 저장 오류:", e);
    return NextResponse.json({ success: false, message: "저장하지 못했습니다." }, { status: 500 });
  }
}
