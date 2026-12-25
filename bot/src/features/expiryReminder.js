// ── 기간제 만료 임박 DM (10분 주기) ──────────────
//  · completed 기간제(역할 · 퍽 · 아이템 · 꾸미기) 중 N시간 안에 끝나는 건에 한 번만 DM (reminderSentAt 조건부 선점)
//  · 같은 역할 · 아이템이 더 늦게까지 이어지면(연장분 · 다른 구매) 보내지 않는다
//  · 소모된 건(consumedAt)은 대상도, 이어지는 구매도 아니다
//  · 설정: 켜고 끄기는 봇 메시지 「보내기」(expiryReminder 템플릿 enabled) 하나 · 시점은 BotSetting.expiryReminderHours(기본 24)
//    📌 2026-10-17 옛 레벨 설정 「알림 사용」(BotSetting.expiryReminderEnabled)은 더 보지 않는다 — 관리 화면에서 걷었다(스위치가 둘이라 한쪽만 켜면 안 나갔다)
import { Purchase, BotSetting, ShopItem } from "../db.js";
import { config } from "../config.js";
import { buildMessageFrom, commonVars, formatUntil, loadTemplate, sampleVars, SITE_URL } from "../botMessages.js";
import { findContinuation } from "./grantQueue.js";
import { dmAndLog } from "../inbox.js";

const TICK_MS = 10 * 60 * 1000;
const BATCH = 50; // 한 틱에 보내는 DM 수
// 📌 읽는 건 넉넉히 — 연장분이 있어 건너뛰는 건은 reminderSentAt 을 세우지 않아 매 틱 다시 잡힌다.
//    읽기도 50건이면 건너뛸 건 50개가 앞자리를 차지해 뒤의 건이 알림을 못 받는다
const SCAN = 500;
const OBJECT_ID_RE = /^[0-9a-f]{24}$/i;

// 📌 옛 BotSetting 문서에는 새 필드가 없다(lean 이라 스키마 기본값도 안 붙는다) — undefined 는 24시간
//    켜짐은 봇 메시지 템플릿(DB 에서 바로 읽는다 — 방금 끈 것도 이번 틱부터). 꺼져 있으면 틱째 쉰다 —
//    선점(reminderSentAt)을 쓰지 않으므로 다시 켜면 아직 구간 안인 건이 나간다(꺼진 채 선점만 하면 그 건들은 영영 안 간다)
//    📌 DM 도 이 템플릿(tpl)으로 만든다 — 봇 메시지 1분 캐시(buildMessage)는 방금 켠 직후엔 아직 꺼진 값이라 선점만 하고 빈 DM 이 됐다
async function readSetting() {
  const [s, tpl] = await Promise.all([
    BotSetting.findOne({ key: "main" }, { expiryReminderHours: 1 }).lean(),
    loadTemplate("expiryReminder").catch(() => null),
  ]);
  const h = Number(s?.expiryReminderHours);
  return {
    enabled: !!tpl?.enabled,
    hours: Number.isFinite(h) && h > 0 ? Math.min(168, Math.max(1, h)) : 24,
    tpl,
  };
}

// 📌 연장할 수 있는 상품 — 기간제 판매 옵션(일수 > 0 · 가격 > 0)이 있어야 한다. 무기한만 파는 상품(예: 출석 XP Boost+)은 연장이 없다.
//    사이트 인벤토리의 연장 링크(app/api/shop/my-items canRenew = lib/shopPricing durationOptions 에 일수 > 0)와 같은 기준
const canRenew = (s) => Array.isArray(s?.durations) && s.durations.some((d) => d && Number(d.days) > 0 && Number(d.price) > 0);

// 연장하기 주소 — 상점 상품 상세. 산 상품이 판매 중인 기간제면 그것, 아니면 같은 아이템(itemRef)을 파는 판매 중 기간제 상품(정렬 순 첫 번째).
//   없으면 "" — 메시지 틀이 [연장하기]() 줄과 제목 링크를 뺀다(botMessages fill · safeUrl). 연장할 수 없는데 '연장하기' 가 가지 않게
//   📌 판매 중(active)만 — 내린 상품의 상세는 유저에게 "상품을 찾을 수 없습니다" 로 뜬다 (api/shop/items/[id] 와 같은 기준).
//      운영진 지급 · 패스 보상은 상품 id 가 없어 itemRef 로만 찾는다.
//      active · sortOrder 는 봇 ShopItem 스키마(db.js)에 없는 칸이지만 조건 · 읽기 칸으로는 그대로 간다(strictQuery 꺼짐 · lean)
//   📌 판매 종료(saleUntil — 사이트 lib/saleWindow)가 지난 상품 · 판매 시작(saleFrom) 전 상품도 뺀다 — 상세가 「판매 종료」로 잠겨 연장할 수 없다
async function renewUrlOf(p) {
  const own = OBJECT_ID_RE.test(String(p.itemId || "")) ? String(p.itemId) : "";
  const ref = OBJECT_ID_RE.test(String(p.itemRef || "")) ? String(p.itemRef) : "";
  const or = [];
  if (own) or.push({ _id: own });
  if (ref) or.push({ itemId: ref });
  if (!or.length) return "";
  const rows = await ShopItem.find({ $or: or, active: true }, { _id: 1, itemId: 1, durations: 1, sortOrder: 1, saleFrom: 1, saleUntil: 1 }).lean().catch(() => []);
  const now = Date.now();
  const ok = rows.filter((r) => canRenew(r) && !(r.saleUntil && new Date(r.saleUntil).getTime() <= now) && !(r.saleFrom && new Date(r.saleFrom).getTime() > now));
  const pick =
    ok.find((r) => String(r._id) === own) ||
    ok.filter((r) => ref && String(r.itemId || "") === ref).sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0))[0];
  return pick ? `${SITE_URL}/arctic/item/${pick._id}` : "";
}

async function fetchMember(guild, userId) {
  return guild.members.cache.get(userId) || (await guild.members.fetch(userId).catch(() => null));
}

async function tick(client) {
  const guild = client.guilds.cache.get(config.guildId);
  if (!guild) return;
  const { enabled, hours, tpl } = await readSetting();
  if (!enabled) return;
  // 📌 켜 두었어도 보낼 내용이 없는 디자인이면 틱째 쉰다 — 아니면 줄마다 만들다 말고 선점도 안 해 매 틱 500건을 다시 훑었다
  if (!buildMessageFrom("expiryReminder", tpl, sampleVars("expiryReminder"), { fallback: true })) {
    console.warn("⏰ 만료 임박 DM: 보낼 내용이 없는 디자인 — 건너뜀");
    return;
  }

  const now = new Date();
  const windowMs = hours * 3600e3;
  const rows = await Purchase.find({
    status: "completed",
    itemType: { $in: ["role", "perk", "item", "cosmetic"] },
    expiresAt: { $gt: now, $lte: new Date(now.getTime() + windowMs) },
    reminderSentAt: null, // 필드가 없는 옛 문서도 잡힌다
    consumedAt: null, // 📌 이미 소모한 건(쓴 보호막 등)은 끝날 것도 연장할 것도 없다
    // 📌 쓰기 시작한 때가 이미 알림 구간 안인 짧은 건(24시간 알림에 1일권 등)은 빼낸다 — 지급 DM 직후 "곧 끝납니다" 가 가지 않게
    $expr: {
      $lt: [
        { $ifNull: ["$startsAt", { $ifNull: ["$processedAt", "$createdAt"] }] },
        { $subtract: ["$expiresAt", windowMs] },
      ],
    },
  })
    .sort({ expiresAt: 1 })
    .limit(SCAN)
    .lean();

  let sent = 0;
  for (const p of rows) {
    if (sent >= BATCH) break; // 나머지는 다음 틱에
    try {
      // 같은 역할 · 아이템이 이 구매보다 늦게까지 이어지면(연장분 등) 끝나는 게 아니다
      if (await findContinuation(p, p.expiresAt)) continue;

      // 서버를 나간 유저는 보낼 곳이 없다 — 아래 선점만 남겨 다시 집지 않는다
      const member = await fetchMember(guild, p.userId);
      const hoursLeft = Math.max(1, Math.round((new Date(p.expiresAt).getTime() - Date.now()) / 3600e3));
      // 📌 DM 은 선점 전에 만든다 — 만들 게 없으면(글을 다 비운 디자인 등) 선점하지 않는다(선점만 남으면 그 건은 영영 안 간다)
      let msg = null;
      let vars = null;
      if (member) {
        vars = { item: p.itemName, until: formatUntil(p.expiresAt), hoursLeft, renewUrl: await renewUrlOf(p) };
        msg = buildMessageFrom("expiryReminder", tpl, { ...commonVars(member, guild), ...vars }, { fallback: true });
        if (!msg) continue;
      }

      // 📌 조건부 선점 — 봇이 둘 떠 있거나 틱이 겹쳐도 한 번만.
      //    연장은 새 구매 문서(renewOf)라 이 건의 만료는 그대로다 — 연장분은 자기 reminderSentAt 으로 따로 알린다
      const claim = await Purchase.updateOne(
        { _id: p._id, status: "completed", reminderSentAt: null, consumedAt: null }, // 읽은 뒤 소모됐으면 보내지 않는다
        { $set: { reminderSentAt: new Date() } }
      );
      if (!claim.modifiedCount) continue;
      sent += 1;
      if (!member) continue;

      await dmAndLog(member, msg, "expiryReminder", vars); // DM 이 막혀 있으면 조용히 넘어간다(알림함엔 남는다 — inbox.js)
      console.log(`⏰ 만료 임박 DM: ${p.userName} / ${p.itemName} (약 ${hoursLeft}시간)`);
    } catch (e) {
      console.error(`⏰ 만료 임박 DM 실패 (${p.userName} / ${p.itemName}):`, e.message);
    }
  }
}

let ticking = false;
let started = false;

async function run(client) {
  if (ticking) return;
  ticking = true;
  try {
    await tick(client);
  } catch (e) {
    console.error("만료 임박 DM 오류:", e.message);
  } finally {
    ticking = false;
  }
}

export function startExpiryReminder(client) {
  if (started) return;
  started = true;
  run(client);
  setInterval(() => run(client), TICK_MS);
  console.log("✅ 만료 임박 DM 시작 (10분 주기)");
}
