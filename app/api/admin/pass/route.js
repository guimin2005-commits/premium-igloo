export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { denyIfNotAdmin } from "@/lib/apiAuth";
import { normalizeTiers, rewardsOf, passPriceOf, DEFAULT_UNLOCK_PRICE, MAX_REWARD_DAYS } from "@/lib/seasonPass";
import SeasonPass from "@/models/SeasonPass";
import Item from "@/models/Item";
import { SESSION_KEY_RE } from "@/lib/levelSessions";
import { currentSeason, seasonByNumber, seasonPassKey } from "@/lib/season";

// 📌 2026-11-07 세션(방) — ?key=<문서 키> 면 그 세션의 패스 문서(시즌 3 등). 안 주면 "main"(시즌 1 · 2) 그대로.
//    유저 화면 · 봇은 지금 시즌 문서(lib/season.js seasonPassKey)를 읽는다 — 시즌 3 문서는 시즌 표의 시즌 3 시작일에 저절로 열린다.
//    다른 문서는 읽기만으로 만들지 않는다(저장할 때 생긴다). 「사용」은 어느 문서든 받는다(켜 두면 그 시즌이 시작될 때 열린다)
const MAIN = "main";
const passKeyOf = (request) => {
  const k = new URL(request.url).searchParams.get("key");
  if (!k || k === MAIN) return MAIN;
  return SESSION_KEY_RE.test(k) ? k : null;
};
// 이 문서가 맡은 시즌 — { number, start, end }(날짜는 시즌 표, 없으면 "") · live: 지금 유저 화면이 읽는 문서인가
const seasonOfKey = (key) => {
  const cur = currentSeason();
  const m = /^season-(\d+)$/.exec(key);
  const n = key === MAIN ? Math.min(cur.number, 2) : m ? Number(m[1]) : 0;
  const s = n ? seasonByNumber(n) : null;
  return { number: n, start: s?.start || "", end: s?.end || "", live: key === seasonPassKey(cur) };
};
const BAD_KEY = () => NextResponse.json({ success: false, message: "패스 키가 올바르지 않습니다." }, { status: 400 });
// 지금 문서 — main 은 예전처럼 없으면 만든다, 다른 문서는 읽기만
const curDoc = (key) =>
  key === MAIN
    ? SeasonPass.findOneAndUpdate({ key: MAIN }, { $setOnInsert: { key: MAIN } }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean()
    : SeasonPass.findOne({ key }).lean();

// 📌 아이템 보상은 실사이트 Item 기준(상품 초안 lib/catalogDraft.js — 시즌 패스는 초안 밖이라 저장이 바로 실사이트에 뜬다).
//    새로 넣은 보상의 아이템이 실사이트에 없으면(초안에만 있는 새 아이템 등) 저장하지 않는다 — 반영 전 아이템을 받으면
//    수령(grantReward)이 "보상을 찾을 수 없습니다"로 실패한다. itemName 은 서버가 실사이트 이름으로 채운다(초안 이름이 새지 않게).
//    이미 저장된 티어에 있던 아이템은 그대로 둔다(이름도 찾을 때만 바꾼다)
const NOT_LIVE_ITEM = "실사이트 반영 전인 아이템은 보상으로 저장할 수 없습니다.";
const itemRewardsOf = (tiers) =>
  (Array.isArray(tiers) ? tiers : []).flatMap((t) => [...rewardsOf(t?.free), ...rewardsOf(t?.paid)]).filter((r) => r.kind === "item");

// 저장한 문서를 화면이 그대로 다시 그릴 수 있는 모양으로 (계약: { enabled, unlockPrice, tiers })
// 각 티어에는 tid 가 실려 나간다 — 화면은 편집·정렬·삭제 뒤에도 이 값을 그대로 되돌려 보내야 한다
// 티어의 free · paid 는 보상 목록(최대 4개)이다. 옛 문서(칸마다 객체 하나)도 normalizeTiers 가 목록으로 읽어 준다.
// unlockPrice 는 XP 단위 그대로 주고받는다 — 화면이 빙옥으로 받아 ×10,000 해서 보낸다(lib/pointRate.js)
const toConfig = (doc) => ({
  enabled: !!doc?.enabled,
  unlockPrice: doc?.unlockPrice == null ? DEFAULT_UNLOCK_PRICE : doc.unlockPrice,
  sale: ((p) => (p.saleUntil ? { price: p.price, until: p.saleUntil } : null))(passPriceOf(doc)), // 이벤트 할인(보여 주기만)
  tiers: normalizeTiers(doc?.tiers, doc?.nextTid).tiers,
  updatedAt: doc?.updatedAt ?? null,
});

// ── [조회] 시즌 패스 설정 — 관리자 전용 ──
export async function GET(request) {
  try {
    const deny = await denyIfNotAdmin();
    if (deny) return deny;
    const key = passKeyOf(request);
    if (!key) return BAD_KEY();
    await connectToDatabase();
    // main 은 없으면 스키마 기본값으로 만들어 준다 (BotSetting 과 같은 방식)
    const doc = await curDoc(key);
    return NextResponse.json({ success: true, config: toConfig(doc), season: seasonOfKey(key) });
  } catch (e) {
    console.error("시즌 패스 설정 조회 오류:", e);
    return NextResponse.json({ success: false, message: "조회 중 오류가 발생했습니다." }, { status: 500 });
  }
}

// ── [저장] 시즌 패스 설정 — 관리자 전용 ──
//    티어 정렬·level 재부여·음수 방어는 전부 서버가 한다. 화면이 보낸 순서는 믿지 않는다.
export async function PUT(request) {
  try {
    const deny = await denyIfNotAdmin();
    if (deny) return deny;
    const key = passKeyOf(request);
    if (!key) return BAD_KEY();
    await connectToDatabase();
    const b = await request.json().catch(() => ({}));

    // 지금 저장된 문서를 먼저 확보한다 — tid 를 이어서 발급하려면 nextTid 가 필요하다
    const cur = await curDoc(key);

    // 📌 온 필드만 덮어쓴다 — body 를 통째로 치환하면 tiers 가 빠졌을 때 등록된 티어가 전멸하고,
    //    enabled 가 빠졌을 때 패스가 통째로 꺼진다. 백업이 없어 되돌릴 방법이 없다.
    const $set = { updatedAt: new Date() };
    if (Array.isArray(b?.tiers)) {
      // 칸마다 빈 보상은 빼고 최대 4개까지만 남는다 (normalizeTiers → rewardsOf)
      // 📌 아이템 기간(days) — 0 = 무기한, 아이템이 아닌 보상은 늘 0. 소수 · 음수는 normalizeTiers 가 0 이상 정수로 고치고,
      //    상한(MAX_REWARD_DAYS)을 넘는 값은 조용히 깎지 않고 돌려보낸다(화면도 저장 전에 먼저 막는다)
      if (b.tiers.some((t) => [t?.free, t?.paid].flat().some((r) => r?.kind === "item" && Number(r?.days) > MAX_REWARD_DAYS))) {
        return NextResponse.json({ success: false, message: `아이템 기간은 ${MAX_REWARD_DAYS.toLocaleString()}일 이하로 입력해 주세요.` }, { status: 400 });
      }
      const n = normalizeTiers(b.tiers, cur?.nextTid);
      // 아이템 보상 — 실사이트 Item 으로 확인하고 이름을 실사이트 값으로(위 NOT_LIVE_ITEM 설명)
      const rewards = n.tiers.flatMap((t) => [...t.free, ...t.paid]).filter((r) => r.kind === "item");
      if (rewards.length) {
        const ids = [...new Set(rewards.map((r) => r.itemId))];
        const valid = ids.filter((v) => mongoose.isValidObjectId(v));
        const live = valid.length ? await Item.find({ _id: { $in: valid } }, { name: 1 }).lean() : [];
        const nameOf = new Map(live.map((i) => [String(i._id), i.name]));
        const had = new Set(itemRewardsOf(cur?.tiers).map((r) => r.itemId));
        if (ids.some((id) => !nameOf.has(id) && !had.has(id))) {
          return NextResponse.json({ success: false, message: NOT_LIVE_ITEM }, { status: 400 });
        }
        for (const r of rewards) if (nameOf.has(r.itemId)) r.itemName = String(nameOf.get(r.itemId) || "").trim();
      }
      $set.tiers = n.tiers;
      // 발급된 번호를 함께 저장해야 다음 저장 때 같은 tid 를 다시 내주지 않는다
      $set.nextTid = n.nextTid;
    }
    if (b?.enabled !== undefined) $set.enabled = !!b.enabled;
    if (b?.unlockPrice !== undefined) $set.unlockPrice = Math.max(0, Math.floor(Number(b.unlockPrice) || 0));

    // 다른 문서는 첫 저장에 생긴다
    const doc = await SeasonPass.findOneAndUpdate({ key }, { $set }, { new: true, upsert: key !== MAIN, setDefaultsOnInsert: true }).lean();

    return NextResponse.json({ success: true, config: toConfig(doc), season: seasonOfKey(key) });
  } catch (e) {
    console.error("시즌 패스 설정 저장 오류:", e);
    return NextResponse.json({ success: false, message: "저장 중 오류가 발생했습니다." }, { status: 500 });
  }
}
