// ── 자동 지급 큐 (30초 주기) ──────────────────
//  · ARCTIC 역할 상품 구매 → 역할 자동 지급
//  · XP 지급 대기열(코드·초대 보상 등) → XP 자동 지급 (XP 획득 중단 중이면 자동 출처는 막는다 — STOP_BLOCKED)
//  · 역할 기간제 새 구매는 역할을 준 시각부터 기간을 센다 (grantedEnd — 2026-10-04 #127)
//  · 코드 역할 지급 요청 → 역할 자동 지급
//  · 사이트에서 XP가 바뀐 유저 → 레벨 보상 역할 재동기화(지급·회수)
//  · 시즌 전환으로 사이트 보유(siteOnly)가 된 구매 → 디스코드 역할 표기만 떼기
//  · 지급 · 연장 · 만료 · 환불 DM 은 관리자 화면의 봇 메시지 디자인(buildMessage)으로 보낸다
import { Purchase, Payout, CodeGrant, UserXp, BotSetting, Item, RoleConfig } from "../db.js";
import { syncRewardRoles, announceLevelUp, grantLevelUpEffects } from "../xp.js";
import { isLevelOpen } from "../botSettings.js";
import { refreshRoleConfigs } from "../roleConfigs.js";
import { perksOf } from "../itemEffects.js";
import { wearableRoles, wearOnGrant } from "../roleWear.js";
import { getLevelByXp, SEASONS, seasonStartMs } from "../leveling.js";
import { bumpActivity } from "./activityStats.js";
import { noteXpStop, stopUntilOf } from "../xpStop.js";
import { config } from "../config.js";
import { buildMessage, commonVars, formatUntil } from "../botMessages.js";
import { goedamTicketInfo, isTicketPurchase } from "../goedamTicket.js";
import { dmAndLog } from "../inbox.js";

const TICK_MS = 30 * 1000;
const DAY_MS = 86400000;

// 길드 멤버 조회 (캐시에 없으면 fetch)
async function fetchMember(guild, userId) {
  return guild.members.cache.get(userId) || (await guild.members.fetch(userId).catch(() => null));
}

// DM 한 통 — 관리자가 끈 메시지(null)는 보내지 않고, DM 이 막혀 있으면 조용히 넘어간다. 보낸 DM 은 사이트 알림함에도 한 줄(inbox.js — 막혀도 남는다)
function sendDm(member, key, vars) {
  const msg = buildMessage(key, { ...commonVars(member, member.guild), ...vars });
  if (msg) dmAndLog(member, msg, key, vars).catch(() => {});
}

// ── 살아 있는 다른 구매 ─────────────────────────
// 📌 연장은 새 Purchase 문서(renewOf = 이어 붙인 원래 구매 _id)다. 봇이 꺼져 있다 켜지면 원래 구매의 만료와
//    연장분 지급이 한꺼번에 몰리는데, 연장분이 아직 pending(지급 실패 · 25건 한도에 밀림)이면 만료 쪽이 역할을 떼 버린다.
//    그래서 pending 연장분도 역할의 근거로 본다 — 지급되면 어차피 같은 역할이 다시 붙는다.
const OBJECT_ID_RE = /^[0-9a-f]{24}$/i;

// 같은 물건을 가리키는 조건 — 이 구매를 이은 연장분 · 같은 역할 · 같은 아이템(itemRef) · 같은 상품(itemId)
//   itemId 는 ShopItem id 일 때만 — "grant"(운영진 지급) · "season-pass" 는 표시 값이라 서로 다른 물건이다
//   📌 세트 구성 건(사이트 lib/bundle.js — itemId = 세트 상품 id, itemRef = 구성 아이템, bundleName = 세트 이름)은 같은 세트의 다른 구성과
//      itemId 가 같다 — itemRef 가 있으면 같은 itemId 중 세트 구성 건은 빼고(itemRef 가 같은 건은 위 itemRef 조건으로 잡힌다), 낱개 건은 그대로
export function sameThing(p) {
  const or = [{ renewOf: String(p._id) }];
  if (p.roleId) or.push({ roleId: p.roleId });
  if (p.itemRef) or.push({ itemRef: p.itemRef });
  const itemId = String(p.itemId || "");
  if (OBJECT_ID_RE.test(itemId)) or.push(p.itemRef ? { itemId, bundleName: { $in: ["", null] } } : { itemId });
  return or;
}

// 역할을 떼면 안 되는 근거 — 같은 역할을 주는 살아 있는 다른 구매
//   · completed 이고 영구이거나 기간이 남은 같은 역할 구매 (예전 기준 그대로)
//   · pending 연장분 — 같은 역할 · 같은 아이템 · 이 구매를 이은 것
//   📌 시즌 전환으로 표기를 뗀 구매(siteOnly)는 근거가 아니다. 빼먹으면 근거가 하나도 없는데 역할만 영구히 남는다.
//      detach 라우트 · processDetachments 와 반드시 같은 표현($ne: true — 필드가 없는 옛 문서까지 잡는다)을 쓴다.
//   📌 소모된 구매(consumedAt — 다 쓴 보호막 등)도 근거가 아니다 — 사이트 보유 판정(lib/ownedItems.js)과 같게
async function findRoleHolder(p, now = new Date()) {
  const renewOr = [{ renewOf: String(p._id) }, { roleId: p.roleId }];
  if (p.itemRef) renewOr.push({ itemRef: p.itemRef });
  return Purchase.findOne({
    userId: p.userId,
    _id: { $ne: p._id },
    siteOnly: { $ne: true },
    consumedAt: null, // 필드가 없는 옛 문서도 잡힌다
    $or: [
      { roleId: p.roleId, status: "completed", $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
      // renewOf $gt "" — 빈 글 · 필드가 없는 옛 문서는 연장분이 아니다
      { status: "pending", renewOf: { $gt: "" }, $or: renewOr },
    ],
  }).lean();
}

// 이 구매가 끝나도 같은 물건이 이어지는지 — after 보다 늦게 끝나는(또는 영구) completed · pending 구매
//   만료 DM · 만료 임박 DM(expiryReminder.js)을 건너뛰는 기준. 소유가 이어지는지만 보므로 siteOnly 는 가리지 않는다
//   📌 소모된 구매(consumedAt)는 이어지는 게 아니다 — 다 쓴 보호막이 아직 쓸 수 있는 건의 알림을 막지 않게
export async function findContinuation(p, after = new Date()) {
  return Purchase.findOne({
    userId: p.userId,
    _id: { $ne: p._id },
    status: { $in: ["completed", "pending"] },
    consumedAt: null,
    $and: [{ $or: sameThing(p) }, { $or: [{ expiresAt: null }, { expiresAt: { $gt: after } }] }],
  }).lean();
}

// 📌 2026-10-04 #127 "역할 준 시간" — 디스코드 역할이 있는 기간제 새 구매(연장분 아님)는 봇이 역할을 실제로 준 그 순간부터 기간을 센다.
//    결제 · 지급 때 적어 둔 만료(그 시각 + 기간)는 지급 대기 동안의 임시 값이다 — 보유 판정 · 연장 이어 붙이기가 그대로 쓴다.
//    역할을 준 시각 + 기간이 그보다 늦을 때만 바꾼다(줄이지 않는다). 역할 없는 아이템(꾸미기 · 소모품 등)은 결제 때 바로 가진 것이라 그대로,
//    연장분은 앞 건의 만료에 이어 붙는다(앞 건이 밀리면 shiftRenewals 가 같이 민다). 돌려주는 값: 새 만료 ms(바꿀 것 없으면 0)
function grantedEnd(p, at) {
  if (!p.roleId || !(Number(p.days) > 0) || p.renewOf) return 0;
  const end = at.getTime() + Number(p.days) * DAY_MS;
  const old = p.expiresAt ? new Date(p.expiresAt).getTime() : 0;
  return end > old ? end : 0;
}

// 📌 앞 건의 만료가 밀린 만큼 그 뒤에 이어 붙인 연장분(renewOf — 시작이 앞 건의 옛 만료인 것)도 같이 민다. 연장분의 연장분까지 차례로.
//    지급 대기 중에 연장을 산 경우 — 안 밀면 앞 건과 연장분이 겹쳐 그만큼 기간을 잃는다
async function shiftRenewals(baseId, oldEnd, delta, depth = 0) {
  if (!(delta > 0) || depth > 20) return;
  const from = new Date(oldEnd);
  const kids = await Purchase.find(
    { renewOf: String(baseId), status: { $in: ["pending", "completed"] }, startsAt: from, expiresAt: { $ne: null } },
    { expiresAt: 1 }
  ).lean();
  for (const k of kids) {
    const kidEnd = new Date(k.expiresAt).getTime();
    const r = await Purchase.updateOne(
      { _id: k._id, startsAt: from, expiresAt: k.expiresAt },
      { $set: { startsAt: new Date(oldEnd + delta), expiresAt: new Date(kidEnd + delta), reminderSentAt: null } }
    );
    if (r.modifiedCount) await shiftRenewals(k._id, kidEnd, delta, depth + 1);
  }
}

// 📌 지급 실패 표시 — 주문 묶음(bundleFilter)이면 묶음의 대기 건 전부에 적는다. 머리 건에만 적으면 나머지 건이 error "" 로
//    대기열 앞자리(error 오름차순)를 계속 차지해, 틱마다 한 건만 처리하고 25칸을 버려 다른 유저의 지급이 밀린다
async function markError(p, bundleFilter, error) {
  if (bundleFilter) {
    await Purchase.updateMany(bundleFilter, { $set: { error } });
    return;
  }
  p.error = error;
  await p.save();
}

// ── 역할 「착용」(2026-12-28 roleWear.js — 사이트 app/api/xp/role-wear 가 붙이고 뗀다) ──
//    시즌 3부터: 새로 받은 역할은 착용 중인 역할이 없을 때만 바로 붙인다. 이미 다른 역할을 착용 중이면(한 번에 하나) 인벤토리에만 두고 UserXp.roleWear.off 에 적는다
const WEAR_FROM = seasonStartMs(SEASONS.find((s) => s.number === 3));
async function wearableOf(guild) {
  const [items, setting, levels] = await Promise.all([
    Item.find({ roleId: { $gt: "" } }, { type: 1, roleId: 1, visible: 1 }).lean(),
    BotSetting.findOne({ key: "main" }, { supporterRoleId: 1, rankerRoleId: 1 }).lean(),
    RoleConfig.find({ rewardLevel: { $ne: null } }, { roleId: 1 }).lean(),
  ]);
  const env = process.env;
  const exclude = new Set([
    env.DISCORD_AUTH_ROLE_ID, env.DISCORD_UNAUTH_ROLE_ID, env.DISCORD_SCRIM_ROLE_ID, env.DISCORD_BOOSTER_ROLE_ID, env.DISCORD_SUPPORTER_ROLE_ID,
    setting?.supporterRoleId, setting?.rankerRoleId, ...levels.map((c) => c.roleId),
  ].filter(Boolean).map(String));
  const roleOf = (id) => {
    const r = guild.roles.cache.get(id);
    return r ? { id: r.id, managed: r.managed, permissions: r.permissions.bitfield, position: r.position } : null;
  };
  return wearableRoles({ items, roleOf, exclude, guildId: guild.id, botTop: guild.members.me?.roles.highest.position || 0 });
}
// 이 구매의 역할을 지금 붙일까 — 못 정하면(읽기 실패) 예전처럼 붙인다. 안 붙이면 「벗어 둠」으로 적어 둔다
async function wearNow(guild, member, p) {
  if (!p.roleId || p.itemType !== "role" || Date.now() < WEAR_FROM) return true;
  const [wearable, doc] = await Promise.all([wearableOf(guild), UserXp.findOne({ userId: p.userId }, { "roleWear.off": 1 }).lean()]);
  const now = wearOnGrant({ roleId: p.roleId, renew: !!p.renewOf, held: new Set(member.roles.cache.keys()), wearable, off: new Set(doc?.roleWear?.off || []) });
  if (now) await forgetOff(p);
  else await UserXp.updateOne({ userId: p.userId }, { $addToSet: { "roleWear.off": p.roleId } }, { upsert: true, setDefaultsOnInsert: true });
  return now;
}
// 코드로 받은 역할 — 구매 기록이 없어, 붙이지 않을 때는 kept 에 적는다(이 줄이 보유 근거)
async function wearCodeNow(guild, member, g) {
  if (!g.roleId || Date.now() < WEAR_FROM) return true;
  const roleId = String(g.roleId);
  const now = wearOnGrant({ roleId, held: new Set(member.roles.cache.keys()), wearable: await wearableOf(guild), off: new Set() });
  if (!now) await UserXp.updateOne({ userId: g.userId }, { $addToSet: { "roleWear.kept": roleId } }, { upsert: true, setDefaultsOnInsert: true });
  return now;
}
// 역할이 끝나거나(만료 · 환불) 다시 붙으면 「벗어 둠」을 지운다 — 다음에 같은 역할을 받을 때 벗은 채로 시작하지 않게
const forgetOff = (p) => UserXp.updateOne({ userId: p.userId, "roleWear.off": p.roleId }, { $pull: { "roleWear.off": p.roleId } }).catch((e) => console.error("역할 착용 기록 정리 실패:", e.message));

// ── 역할 상품 구매 처리 ──────────────────────
async function processPurchases(guild) {
  // 아이템 유형도 결국 디스코드 역할을 주는 상품이다 — 여기서 빠지면 사도 영영 지급되지 않는다
  // 📌 error 오름차순 — 아직 시도 안 한 건("")이 먼저, 실패한 건은 뒤로 (processDetachments 와 같은 이유)
  //    영구 실패는 error 가 "영구 실패…"(한글)로 시작해 일시 오류(영문)보다도 뒤에 온다
  //    꾸미기(cosmetic)는 역할이 없지만 여기서 completed · 지급 DM 을 거친다 — 빠지면 영영 지급 대기로 남는다
  const rows = await Purchase.find({ status: "pending", itemType: { $in: ["role", "perk", "item", "cosmetic"] } })
    .sort({ error: 1, createdAt: 1 })
    .limit(25);

  // 📌 주문 묶음 — 1개 단위 상품(여러 개 사면 1개가 한 건)은 역할이 없고 한 결제의 건이 같은 orderId 다.
  //    같은 유저 · 주문 · 상품의 대기 건을 한 번에 완료하고 DM 은 한 통("이름 ×N"). 25건 한도에 밀린 같은 묶음의 건도 같이 처리된다.
  //    이번 틱에 이미 처리한 묶음의 다른 건은 건너뛴다 — 안 건너뛰면 "지급 중 취소됨" 분기로 잘못 들어간다.
  //    역할 건(roleId)과 orderId 가 없는 옛 건은 지금처럼 한 건씩
  const handled = new Set();
  for (const p of rows) {
    const bundle = !p.roleId && !!p.orderId;
    const bundleFilter = bundle
      ? { userId: p.userId, orderId: p.orderId, itemId: p.itemId, itemRef: p.itemRef || { $in: ["", null] }, roleId: { $in: ["", null] }, status: "pending" }
      : null;
    if (bundle) {
      // 📌 세트 상품(사이트 lib/bundle.js)은 구성마다 itemId 가 세트 상품 id 로 같다 — itemRef(구성 아이템)까지 키에 넣어 아이템마다 따로 지급 · DM
      const key = `${p.userId}|${p.orderId}|${p.itemId}|${p.itemRef || ""}`;
      if (handled.has(key)) continue;
      handled.add(key);
    }
    try {
      const member = await fetchMember(guild, p.userId);
      if (!member) {
        await markError(p, bundleFilter, "서버에서 유저를 찾을 수 없습니다.");
        continue;
      }
      const hadRole = !!p.roleId && member.roles.cache.has(p.roleId);
      const wear = await wearNow(guild, member, p).catch((e) => { console.error("역할 착용 확인 실패:", e.message); return true; });
      if (p.roleId && wear) await member.roles.add(p.roleId, p.itemId === "grant" ? `운영진 지급: ${p.itemName}` : `ARCTIC 구매: ${p.itemName}`);

      // 📌 pending 일 때만 completed 로 — 역할을 붙이는 사이 관리자가 취소(환불)했으면 덮어쓰지 않는다
      //    📌 역할 기간제 새 구매는 지금(역할을 준 시각)부터 기간을 센다(grantedEnd — #127). 한 건짜리는 바뀐 만료를 돌려받아 DM 에 쓴다
      //       (연장분은 같은 틱에 앞 건이 밀렸을 수 있다 — 읽어 둔 값이 아니라 지금 값으로)
      const grantedAt = new Date();
      const oldEnd = p.expiresAt ? new Date(p.expiresAt).getTime() : 0;
      const newEnd = grantedEnd(p, grantedAt);
      const set = { $set: { status: "completed", processedAt: grantedAt, error: "", ...(newEnd ? { expiresAt: new Date(newEnd) } : {}) } };
      let expiresAt = p.expiresAt;
      let doneCount = 0;
      if (bundle) {
        doneCount = (await Purchase.updateMany(bundleFilter, set)).modifiedCount;
      } else {
        const after = await Purchase.findOneAndUpdate({ _id: p._id, status: "pending" }, set, { new: true, projection: { expiresAt: 1 } }).lean();
        if (after) {
          doneCount = 1;
          expiresAt = after.expiresAt;
        }
      }
      if (!doneCount) {
        // 그 사이 취소됨 — 방금 붙인 역할을 되돌린다 (원래 있던 역할이거나 같은 역할을 주는 다른 살아 있는 구매가 있으면 둔다)
        if (p.roleId && !hadRole) {
          const holder = await findRoleHolder(p);
          if (!holder) await forgetOff(p);
          if (!holder) await member.roles.remove(p.roleId, `지급 중 취소됨: ${p.itemName}`).catch(() => {});
        }
        console.log(`🛒 지급 중 취소된 구매: ${p.userName} ← ${p.itemName}`);
        continue;
      }
      // 지급 대기 중에 이어 붙인 연장분이 있으면 밀린 만큼 같이 민다(실패해도 지급은 끝났다 — 로그만)
      if (newEnd && oldEnd) {
        await shiftRenewals(p._id, oldEnd, newEnd - oldEnd).catch((e) => console.error(`🛒 연장분 기간 맞춤 실패 (${p.userName} / ${p.itemName}):`, e.message));
      }
      // 묶음이면 완료한 개수만큼 "이름 ×N" — 메시지 틀(botMessages)은 그대로, 이름만 바꾼다
      const n = doneCount;
      const itemName = n > 1 ? `${p.itemName} ×${n}` : p.itemName;
      console.log(`🛒 역할 지급 완료: ${p.userName} ← ${itemName}${p.days > 0 ? ` (${p.days}일)` : ""}${p.renewOf ? " · 연장" : ""}`);

      // 본인에게 알린다 — 연장 · 기간제(언제까지) · 영구
      //    📌 2026-10-25 괴담회 추첨권은 기간 0(영구)으로 팔려도 추첨 마감에 끝난다(../goedamTicket.js) — 「영구」 대신 마감까지 남은 날 · 마감 시각(끝은 안 들어가 1분 앞)
      const until = formatUntil(expiresAt);
      const tk = await goedamTicketInfo().catch(() => null);
      const tkEnd = tk?.closesAt && isTicketPurchase(p, tk) ? tk.closesAt.getTime() : 0;
      if (p.renewOf) sendDm(member, "renewed", { item: itemName, days: p.days, until });
      else if (tkEnd > grantedAt.getTime()) sendDm(member, "purchaseGrantedTimed", { item: itemName, days: Math.max(1, Math.ceil((tkEnd - grantedAt.getTime()) / 86400000)), until: formatUntil(tkEnd - 60_000) });
      else if (p.days > 0 && expiresAt) sendDm(member, "purchaseGrantedTimed", { item: itemName, days: p.days, until });
      else sendDm(member, "purchaseGranted", { item: itemName });
    } catch (e) {
      // 50013(봇 역할보다 위) · 10011(삭제된 역할)은 다시 해도 같다 — 표시만 남기고 pending 은 둔다.
      // failed 로 확정하면 주문 관리의 취소(환불)가 pending 만 받아 환불할 길이 없어지고 보유 판정에서도 빠진다.
      const permanent = e?.code === 50013 || e?.code === 10011;
      await markError(p, bundleFilter, permanent ? `영구 실패(${e.code}): ${e.message}` : e.message);
      console.error(`🛒 역할 지급 실패 (${p.userName} / ${p.itemName}):`, e.message);
    }
  }
}

// ── XP 지급 대기열 처리 ──────────────────────
// 시즌 패스 진행도를 올리지 않는 지급 — 기준선(passBaseXp)을 같은 폭으로 함께 올린다(아래)
//    📌 2026-10-17 이벤트 패스 XP 보상(source "event-pass")도 — 사이트 lib/season.js PASS_NEUTRAL_SOURCES · lib/eventPass.js 와 같은 글자(없으면 시즌 패스 진행도에 섞인다)
//    📌 2026-10-23 괴담회 추첨 XP 상품(source "goedam")도 — 이벤트 패스와 같은 대우(사이트 lib/goedam.js grantGoedamPrize · lib/season.js 와 같은 글자)
//    📌 2026-10-25 최초 부스팅 보상(source "booster" — features/boosterBonus.js)도 — 사이트 lib/season.js PASS_NEUTRAL_SOURCES 와 같은 글자. STOP_BLOCKED 에는 넣지 않는다(중단 중에도 준다)
//    📌 2026-10-25 친구 초대 누적 보상 XP(source "invite" — 사이트 lib/invite.js INVITE_SOURCE)도 — 이벤트 패스와 같은 대우(STOP_BLOCKED 에도 넣는다)
//    📌 2026-11-07 업적 보상 XP(source "achievement" — 사이트 app/api/xp/achievements)도 — 사이트 lib/season.js PASS_NEUTRAL_SOURCES 와 같은 글자(STOP_BLOCKED 에도 넣는다)
//    📌 2026-11-07 시즌 3 항해 보상 XP(source "explore" — 사이트 lib/explore.js EXPLORE_SOURCE)도 — 이벤트 패스와 같은 대우(STOP_BLOCKED 에도 넣는다)
const PASS_NEUTRAL = new Set(["pass", "role-refund", "event-pass", "goedam", "booster", "invite", "achievement", "explore"]);
// 📌 보상 역할을 알림 없이 맞추는 지급 — 역할 환불(관리자 역할 이전)은 한 번에 수십 명이 들어온다.
//    지난 시즌 역할 값을 돌려준 것이라 "NEW ROLE" 알림이 채널을 도배하지 않게(processRoleSyncs 와 같은 notify:false). 역할은 그대로 맞춘다
const QUIET_ROLE_SYNC = new Set(["role-refund"]);
// 📌 시즌 패스 가속(아이템 효과 passBoost)을 붙이는 지급 — 2026-10-04 "퀘스트 보상 XP에도 똑같이 가속을 붙임(운영진 지급은 지금처럼 뺌)".
//    채팅 · 음성 grantXp(xp.js)와 같은 식: 지급 XP 의 합% 만큼 기준선(passBaseXp)을 XP 와 같은 쓰기에서 낮춘다(진행도만 더 오르고 레벨 · XP 는 그대로).
//    운영진 지급(manual) · 코드 · 초대 등 다른 대기열 지급에는 붙이지 않는다
const PASS_BOOSTED = new Set(["quest"]);
// 📌 XP 획득 중단(관리자 — xpStop.js) 중이면 넣지 않는 자동 출처 — 2026-10-04 "5일 전체 XP 획득 중단". 퀘스트 · 시즌 패스 · 쿠폰 · 코드 보상.
//    지급하지 않고 failed 로 남긴다(중단이 끝난 뒤에도 들어가지 않는다 — 관리 › 유저 조회 지급 탭에 사유가 보인다).
//    운영진 지급(manual · 서포터즈 등) · 회수(음수)는 그대로 들어간다
const STOP_BLOCKED = new Set(["quest", "pass", "coupon", "code", "event-pass", "goedam", "invite", "achievement", "explore"]); // event-pass — 이벤트 패스 보상(2026-10-17, 자동 출처) · goedam — 괴담회 추첨 XP 상품(2026-10-23, 자동 출처) · invite — 친구 초대 누적 보상(2026-10-25, 자동 출처)
async function processPayouts(guild) {
  // 빙옥(currency "point") 건은 사이트가 즉시 반영한 것 — 어떤 경우에도 XP 로 지급하지 않는다
  const rows = await Payout.find({ status: "pending", currency: { $ne: "point" } }).limit(50);

  for (const p of rows) {
    try {
      // userId가 없는 옛 기록은 닉네임으로 역조회
      let userId = p.userId;
      if (!userId && p.userName) {
        const found = await UserXp.findOne({ username: p.userName }, { userId: 1 }).lean();
        userId = found?.userId || "";
      }
      if (!userId) {
        p.status = "failed";
        p.error = "지급 대상 ID를 찾을 수 없습니다.";
        await p.save();
        continue;
      }

      // 📌 XP 획득 중단 — 자동 출처(STOP_BLOCKED)의 지급만, 지급 직전에 DB 로 본다(메모리 판정보다 늦게 세운 중단까지). 선점 전이라 다른 틱과 겹쳐도 한 번만 바뀐다
      if (p.amount > 0 && STOP_BLOCKED.has(p.source)) {
        const sd = await UserXp.findOne({ userId }, { xpStopFrom: 1, xpStopUntil: 1 }).lean();
        noteXpStop(userId, sd);
        const until = stopUntilOf(sd);
        if (until) {
          await Payout.updateOne({ _id: p._id, status: "pending" }, { $set: { status: "failed", error: `XP 획득 중단 (~ ${formatUntil(until)})` } });
          console.log(`💰 XP 획득 중단으로 지급 안 함: ${p.userName} ${p.amount.toLocaleString()} (${p.reason || p.source})`);
          continue;
        }
      }

      // 📌 패스 가속(PASS_BOOSTED) — 보유는 지급 직전 멤버로 본다(채팅 · 음성과 같은 캐시 판정).
      //    서버에서 멤버를 못 찾으면 구매 건만으로 본다(역할로만 가진 아이템은 빠진다).
      //    선점보다 먼저 본다 — 멤버 조회(캐시에 없으면 디스코드 REST)가 선점과 XP 쓰기 사이에 끼면, 그 사이 종료(SIGTERM · SIGKILL)될 때
      //    processing 에 멈춘 채 XP 가 안 들어간다(processing 은 자동으로 다시 주지 않는다). 가속분은 XP 와 같은 $inc 라 XP 쓰기 뒤로는 못 옮긴다
      let passBoost = 0; // 패스 가속으로 기준선을 낮춘 폭 — 지급 기록에도 남긴다(아래 paid)
      if (p.amount > 0 && PASS_BOOSTED.has(p.source)) {
        const holder = (await fetchMember(guild, userId)) || { id: userId };
        passBoost = Math.floor((p.amount * perksOf(holder).passBoost) / 100);
      }

      // 📌 선점 — pending → processing 에 성공한 틱만 지급한다.
      //    XP 를 넣은 뒤 paid 를 쓰기 전에 꺼지거나 DB 오류가 나도 pending 으로 남지 않아 같은 건을 두 번 주지 않는다.
      //    (processing 에 멈춘 건은 자동으로 다시 주지 않는다 — 관리자가 확인한다)
      const claim = await Payout.updateOne({ _id: p._id, status: "pending" }, { $set: { status: "processing", error: "" } });
      if (!claim.modifiedCount) continue;

      let doc;
      let applied = p.amount;
      try {
        if (p.amount < 0) {
          // 📌 회수는 0 아래로 내리지 않는다 — 사이트는 예약 시점 잔액으로만 자르므로, 그 사이 쓴 만큼은 여기서 다시 자른다
          //    (이미 0 아래인 옛 문서는 그대로 둔다 — 회수가 XP 를 올리면 안 되므로)
          const cur = { $ifNull: ["$xp", 0] };
          const before = await UserXp.findOneAndUpdate(
            { userId },
            [{ $set: { xp: { $max: [{ $min: [0, cur] }, { $add: [cur, p.amount] }] }, updatedAt: new Date() } }],
            { new: false }
          );
          const beforeXp = Number(before?.xp) || 0;
          const afterXp = Math.max(Math.min(0, beforeXp), beforeXp + p.amount);
          applied = afterXp - beforeXp;
          doc = before ? { xp: afterXp, displayName: before.displayName, username: before.username } : null;
        } else {
          doc = await UserXp.findOneAndUpdate(
            { userId },
            // 📌 시즌 패스 보상 XP 는 진행도(xp - passBaseXp)를 채우면 안 된다 —
            //    보상이 다음 티어 게이지를 스스로 밀어 올려 관리자가 정한 need 간격이 무의미해진다.
            //    사이트가 미리 올려 두면 봇이 지급하기 전까지 진행도만 깎여 이미 도달한 티어가 잠기므로,
            //    실제로 xp 가 들어오는 이 순간에 기준선을 같은 폭으로 함께 올린다.
            //    📌 역할 환불(source "role-refund" — 관리자 역할 이전)도 같다 — 지난 시즌 역할 값을 돌려준 것이라 이번 시즌 진행이 아니다.
            //       레벨 · 누적 랭킹에는 들어간다(아래 레벨 재계산). 사이트 seasonStartBaseXp(시즌 기준선)도 두 source 를 같이 뺀다
            //    📌 패스 가속분은 같은 $inc 에서 기준선을 낮춘다 — XP 만 들어가고 가속이 빠지거나, 가속만 두 번 붙는 일이 없다
            PASS_NEUTRAL.has(p.source)
              ? { $inc: { xp: p.amount, passBaseXp: p.amount }, $set: { updatedAt: new Date() } }
              : { $inc: { xp: p.amount, ...(passBoost > 0 ? { passBaseXp: -passBoost } : {}) }, $set: { updatedAt: new Date() } },
            { upsert: true, new: true }
          );
        }
      } catch (e) {
        // XP 가 들어가지 않았다 — 다음 틱에 다시 시도하도록 되돌린다
        await Payout.updateOne({ _id: p._id, status: "processing" }, { $set: { status: "pending", error: e.message } });
        console.error(`💰 XP 지급 실패 (${p.userName}):`, e.message);
        continue;
      }

      // XP 가 들어간 즉시 paid — 아래 부가 작업(레벨 · 역할 · 이름)이 실패해도 다시 지급하지 않는다
      //    📌 passBoost — 이 지급과 함께 기준선을 낮춘 폭(XpLog.passBoost 와 같은 뜻, Payout 스키마 칸 — db.js). 시즌 기준선을 로그로 되짚을 때(seasonStartBaseXp)
      //       amount 와 함께 더해야 가속분이 사라지지 않는다
      await Payout.updateOne(
        { _id: p._id },
        { $set: { status: "paid", paidAt: new Date(), error: "", ...(applied !== p.amount ? { amount: applied } : {}), ...(passBoost > 0 ? { passBoost } : {}) } }
      );
      console.log(
        `💰 XP 지급 완료: ${p.userName} ${applied >= 0 ? "+" : ""}${applied.toLocaleString()} (${p.reason || p.source})${passBoost > 0 ? ` · 패스 가속 +${passBoost.toLocaleString()}` : ""}`
      );
      if (!doc) continue; // 회수 대상 문서가 없었다 — 뺄 것도 맞출 것도 없다

      try {
        const newLevel = getLevelByXp(doc.xp);
        // 지급 직후 xp 그대로일 때만 레벨을 쓴다 — 그 사이 채팅 · 음성 지급이 xp 를 바꿨으면 그쪽이 맞춘다(레벨 역행 방지)
        // 📌 최고 도달 레벨(maxLevel)도 같은 한 번의 쓰기에서 $max 로 올리고 바꾸기 전 값(peak)을 돌려받는다(레벨업 효과는 이 값을 넘은 레벨만 — 아래 · xp.js grantXp 와 같은 규칙).
        //    따로 $max 를 하면 동시 지급의 도착 순서가 엇갈려 가운데 레벨의 효과를 아무도 못 받거나, 그 사이 관리자 초기화(maxLevel 0)를 옛 값으로 되돌릴 수 있다.
        //    xp 가 그 사이 바뀌었으면(wrote 없음) 레벨 · 최고 레벨 둘 다 바꾼 쪽이 적는다
        const wrote = await UserXp.findOneAndUpdate(
          { userId, xp: doc.xp },
          { $set: { level: newLevel }, $max: { maxLevel: newLevel } },
          { new: false, projection: { maxLevel: 1 } }
        ).lean();
        const peak = Math.floor(Number(wrote?.maxLevel) || 0);
        // 📌 레벨이 오른 것으로 치는 기준 — 레벨 업 퀘스트 · 레벨업 알림 · 레벨업 효과가 같이 쓴다(채팅 · 음성 grantXp 와 같은 규칙).
        //    doc.level 은 이번 지급 전 레벨. 레벨 0 → 1(시작 레벨)은 빼고, 퀘스트 · 알림은 오른 레벨마다 매번(XP 를 써서 내려갔다가 다시 올라도),
        //    레벨업 효과만 2026-10-17 부터 처음 오른 레벨(peak 를 넘은 만큼 — 아래).
        //    레벨을 못 썼으면(그 사이 xp 가 바뀜) 바꾼 쪽이 센다. 레벨 비공개 중 · 역할 환불(source "role-refund")은 치지 않는다
        const before = Math.max(1, Math.floor(Number(doc.level) || 0));
        const leveled = !!wrote && p.amount > 0 && isLevelOpen() && !QUIET_ROLE_SYNC.has(p.source) && newLevel > before;
        // 📌 레벨 업 퀘스트(features/activityStats.js "levelup") — 2026-10-04 "XP를 써서 내려갔다가 다시 오른 레벨도 레벨이다 / 시작 레벨은 동일 유지".
        //    예전엔 처음 도달한 레벨(그 전 최고치를 넘은 만큼)만 셌다
        if (leveled) bumpActivity(userId, "levelup", newLevel - before);

        // 지급·회수로 레벨이 달라졌을 수 있으니 보상 역할을 현재 레벨에 맞춘다
        const member = await fetchMember(guild, userId);
        if (member) {
          // 레벨을 못 썼으면(그 사이 xp 가 바뀜) 옛 레벨로 역할을 맞추지 않는다 — 바꾼 쪽이 맞춘다
          if (wrote) {
            await syncRewardRoles(member, newLevel, QUIET_ROLE_SYNC.has(p.source) ? { notify: false } : {}).catch(() => {});
          }
          // 📌 2026-10-04 "지급 대기열로 오른 레벨에도 레벨업 알림 · 레벨업 아이템 효과" — 퀘스트 · 패스 · 관리자 지급으로 올라도 채팅 · 음성과 똑같이.
          //    기준은 위 leveled — 역할 환불(source "role-refund")은 돌려준 값이라 상점 주문 환불처럼 알림 · 효과 둘 다 없다
          //    📌 효과는 처음 오른 레벨(시즌 최고 레벨 peak 를 넘은 만큼)은 그대로, 다시 오른 레벨은 절반(2026-10-18 — xp.js grantLevelUpEffects). 알림은 그대로 오른 레벨마다
          if (leveled) {
            announceLevelUp(member, before, newLevel, doc.xp);
            const first = Math.max(0, newLevel - Math.max(before, peak));
            await grantLevelUpEffects(member, first, newLevel - before - first);
          }
          // 큐로만 XP 가 들어온 계정은 이름이 비어 있어 랭킹에 "이름 없음" 으로 뜬다.
          // grantXp 와 달리 여기서는 이름을 채우지 않았기 때문 — 멤버를 이미 받아왔으니 같이 채운다.
          if (!doc.displayName || !doc.username) {
            await UserXp.updateOne(
              { userId },
              { $set: { displayName: member.displayName, username: member.user.username } }
            ).catch(() => {});
          }
        }
      } catch (e) {
        // 지급은 끝났다 — 사유만 남긴다 (status 는 paid 그대로)
        await Payout.updateOne({ _id: p._id }, { $set: { error: e.message } }).catch(() => {});
        console.error(`💰 XP 지급 후 레벨 · 역할 처리 실패 (${p.userName}):`, e.message);
      }
    } catch (e) {
      p.error = e.message;
      await p.save();
      console.error(`💰 XP 지급 실패 (${p.userName}):`, e.message);
    }
  }
}

// ── 코드 역할 지급 처리 ──────────────────────
async function processCodeGrants(guild) {
  // 실패한 건은 뒤로 — 앞자리 실패 건이 뒤의 새 건을 막지 않게 (processPurchases 와 같은 정렬)
  const rows = await CodeGrant.find({ status: "pending" }).sort({ error: 1, createdAt: 1 }).limit(25);

  for (const g of rows) {
    try {
      const member = await fetchMember(guild, g.userId);
      if (!member) {
        g.error = "서버에서 유저를 찾을 수 없습니다.";
        await g.save();
        continue;
      }
      const wear = await wearCodeNow(guild, member, g).catch((e) => { console.error("역할 착용 확인 실패:", e.message); return true; });
      if (g.roleId && wear) await member.roles.add(g.roleId, `코드 사용: ${g.code}`);

      g.status = "completed";
      g.processedAt = new Date();
      g.error = "";
      await g.save();
      console.log(`🎫 코드 역할 지급 완료: ${g.userName} (${g.code})`);
    } catch (e) {
      // 50013 · 10011 은 다시 해도 같다 — 코드 역할은 관리 화면이 없어 남겨 두면 영영 큐에 머문다. failed 로 확정하고 사유를 남긴다
      const permanent = e?.code === 50013 || e?.code === 10011;
      g.error = permanent ? `영구 실패(${e.code}): ${e.message}` : e.message;
      if (permanent) g.status = "failed";
      await g.save();
      console.error(`🎫 코드 역할 지급 실패 (${g.userName}):`, e.message);
    }
  }
}

// ── 레벨 역할 재동기화 ────────────────────────
//    사이트에서 XP를 깎거나(ARCTIC 구매) 초기화 · 환불하거나 티어 설정을 저장하면(전원) needsRoleSync가 세워진다.
//    봇만 디스코드 역할을 만질 수 있으므로 이곳에서 현재 레벨에 맞춰 지급·회수한다.
async function processRoleSyncs(guild) {
  const rows = await UserXp.find({ needsRoleSync: true }, { userId: 1, level: 1, displayName: 1 }).limit(50).lean();
  if (!rows.length) return;
  // 📌 티어 설정을 저장하면 사이트가 전원에게 표시를 세운다 — 1분 캐시의 옛 설정으로 맞추고 표시를 내리지 않게 먼저 새로 읽는다
  await refreshRoleConfigs();

  for (const r of rows) {
    try {
      const member = await fetchMember(guild, r.userId);
      // 📌 알림 없이 역할만 맞춘다 — 전원 재동기화 · 환불로 되찾은 역할이 "NEW ROLE" 로 채널을 도배하지 않게
      if (member) await syncRewardRoles(member, r.level || 0, { notify: false });
      // 서버에 없는 유저는 다시 들어올 때 레벨업 흐름에서 처리되므로 표시만 내린다
      // 📌 읽은 레벨 그대로일 때만 내린다 — 맞추는 사이 사이트가 레벨을 바꾸고 다시 세웠으면 남겨 다음 틱에 다시 맞춘다
      await UserXp.updateOne({ userId: r.userId, needsRoleSync: true, level: r.level ?? null }, { $set: { needsRoleSync: false } });
    } catch (e) {
      console.error(`🧩 역할 동기화 실패 (${r.displayName || r.userId}):`, e.message);
    }
  }
}

// 📌 만료 DM 의 이용 일수 — days 가 비어 있는(0) 기록은 시작(연장분은 startsAt) ~ 만료로 잰다(올림, 최소 1).
//    "이용 기간(0일)" 이 나가지 않게 — 사이트 역할 이전의 기간 적용은 days 를 채우지만 옛 기록 · 다른 경로를 막아 둔다
function usedDays(p) {
  if (Number(p.days) > 0) return Number(p.days);
  const start = new Date(p.startsAt || p.createdAt || p.processedAt).getTime();
  const end = new Date(p.expiresAt).getTime();
  return Number.isFinite(start) && Number.isFinite(end) && end > start ? Math.max(1, Math.ceil((end - start) / DAY_MS)) : 1;
}

// ── 기간제 역할 회수 ──────────────────────────
//    산 기간이 지난 구매 건을 찾아 역할을 거둬들인다.
//    같은 역할을 다른 경로(다른 상품·코드 등)로 아직 갖고 있으면 남겨 둔다.
async function processExpiries(guild) {
  const rows = await Purchase.find({
    status: "completed",
    itemType: { $in: ["role", "perk", "item", "cosmetic"] }, // 기간제 아이템 · 꾸미기도 기간이 지나면 회수한다
    expiresAt: { $ne: null, $lte: new Date() },
  })
    .sort({ error: 1, expiresAt: 1 }) // 실패한 건은 뒤로 — 앞자리 실패 건이 뒤의 회수를 막지 않게
    .limit(50);

  for (const p of rows) {
    try {
      const now = new Date();
      const member = await fetchMember(guild, p.userId);
      // 같은 역할을 주는, 아직 살아 있는 다른 구매(pending 연장분 포함)가 있으면 회수하지 않는다
      const holder = member && p.roleId ? await findRoleHolder(p, now) : null;
      // 📌 이미 떼어 낸 사이트 보유 기록(siteOnly · roleDetached)은 역할을 다시 떼지 않는다 — 떼는 일은 processDetachments 가 끝냈다.
      //    다시 떼면 그 사이 다른 경로로 다시 받은 같은 역할을 떼고, 옛 역할을 지운 뒤(10011)엔 영구 실패로 빠져 만료 DM 이 사라진다.
      //    만료 처리(expired) · DM 흐름은 그대로
      const detached = p.siteOnly === true && p.roleDetached === true;
      if (member && p.roleId && !holder && !detached) await member.roles.remove(p.roleId, `ARCTIC 기간 만료: ${p.itemName}`);

      // 📌 completed 일 때만 expired 로 — 그 사이 관리자가 환불(refunded)했으면 덮어쓰지 않는다 (역할은 환불 큐가 뗀다)
      const done = await Purchase.updateOne(
        { _id: p._id, status: "completed" },
        { $set: { status: "expired", revokedAt: now, error: "" } }
      );
      if (!done.modifiedCount) continue;
      if (p.roleId && !holder) await forgetOff(p);
      console.log(`⌛ 기간제 역할 회수: ${p.userName} → ${p.itemName} (${usedDays(p)}일)`);

      // 📌 DM 은 expired 로 바꾼 뒤에 한 번만 — 연장분이 이어 가거나 같은 역할 · 아이템이 남아 있으면 끝난 게 아니라 보내지 않는다.
      //    (역할 없는 아이템도 이어지는 구매가 없으면 알린다)
      //    📌 이미 소모한 건(consumedAt — 쓴 보호막 등)은 역할 회수 · expired 전환만 하고 알리지 않는다
      if (member && !holder && !p.consumedAt) {
        try {
          if (!(await findContinuation(p, now))) sendDm(member, "expired", { item: p.itemName, days: usedDays(p) });
        } catch (e) {
          console.error(`⌛ 만료 DM 확인 실패 (${p.userName} / ${p.itemName}):`, e.message);
        }
      }
    } catch (e) {
      // 50013 · 10011 은 다시 해도 같다 — 기간은 이미 끝났으니 expired 로 확정하고 사유를 남긴다 (봇이 못 뗀 역할은 관리자가 뗀다)
      const permanent = e?.code === 50013 || e?.code === 10011;
      if (permanent) {
        await Purchase.updateOne(
          { _id: p._id, status: "completed" },
          { $set: { status: "expired", revokedAt: new Date(), error: `영구 실패(${e.code}): ${e.message}` } }
        );
      } else {
        p.error = e.message;
        await p.save();
      }
      console.error(`⌛ 기간제 역할 회수 실패 (${p.userName} / ${p.itemName}):`, e.message);
    }
  }
}

// ── 시즌 전환 표기 이전 ────────────────────────
//    사이트가 siteOnly를 세운 구매 건의 디스코드 역할만 뗀다.
//    회수가 아니다 — 소유도 인벤토리도 그대로라 DM은 보내지 않는다.
//    (잃은 게 없는데 알림이 가면 뺏긴 줄 안다. 기록은 로그로만 남긴다)
// ── 환불 역할 회수 ────────────────────────────
//    관리자가 완료된 구매를 환불하면 XP·POINT 는 사이트가 바로 돌려주지만
//    디스코드 역할은 봇만 뗄 수 있다. 만료와 같은 alive 검사를 거쳐 회수한다.
async function processRefunds(guild) {
  const rows = await Purchase.find({ status: "refunded", roleDetached: { $ne: true } })
    .sort({ error: 1, revokedAt: 1 }) // 실패한 건은 뒤로 — 앞자리 실패 건이 뒤의 회수를 막지 않게
    .limit(50);

  // 📌 환불 묶음 — 1개 단위 상품을 한 번에 여러 개 환불하면(역할 없음 · 같은 orderId · 같은 상품 · 같은 revokedAt) 한 번에 확정하고
  //    DM 은 한 통("이름 ×N") — 지급(processPurchases)과 같은 묶음. 역할 건 · orderId 없는 옛 건은 한 건씩
  const handled = new Set();
  for (const p of rows) {
    const bundle = !p.roleId && !!p.orderId && !!p.revokedAt;
    if (bundle) {
      const key = `${p.userId}|${p.orderId}|${p.itemId}|${p.itemRef || ""}|${new Date(p.revokedAt).getTime()}`; // 세트 구성은 아이템마다(itemRef)
      if (handled.has(key)) continue;
      handled.add(key);
    }
    try {
      // 📌 꾸미기는 상점 구매에 역할이 없다(roleId "") — 역할을 담은 꾸미기는 사이트 역할 이전 기록(옛 역할 id)뿐이라 그 역할도 뗀다
      const hasRole = p.roleId && ["role", "perk", "item", "cosmetic"].includes(p.itemType);
      // 📌 역할을 뗄 건은 멤버를 직접 조회한다 — 공용 fetchMember 는 일시 장애(시간 초과 · 5xx · 재연결)도 null 로 삼켜,
      //    서버에 있는 사람을 '없음'으로 보고 역할을 떼지 않은 채 확정해 버린다(역할 · 효과가 남고 다시 시도도 없다).
      //    확실한 탈퇴(10007 Unknown Member)만 없음으로 보고, 다른 오류는 바깥 catch 로 넘겨 다음 틱에 다시 시도한다(processDetachments 와 같다)
      let member;
      if (hasRole) {
        member = guild.members.cache.get(p.userId) || null;
        if (!member) {
          try {
            member = await guild.members.fetch(p.userId);
          } catch (e) {
            if (e?.code !== 10007) throw e;
            member = null;
          }
        }
      } else member = await fetchMember(guild, p.userId);
      if (hasRole && member) {
        // 같은 역할을 정당하게 주는 다른 구매(pending 연장분 포함)가 살아 있으면 남긴다 (만료 처리와 같은 기준)
        const holder = await findRoleHolder(p);
        if (!holder) await member.roles.remove(p.roleId, `ARCTIC 환불: ${p.itemName}`);
        if (!holder) await forgetOff(p);
      }
      // 📌 아직 처리 전인 건만 확정 — 봇이 둘 떠 있거나 저장이 겹쳐도 환불 DM 은 한 번만 간다
      const set = { $set: { roleDetached: true, error: "" } };
      const done = bundle
        ? await Purchase.updateMany(
            { userId: p.userId, orderId: p.orderId, itemId: p.itemId, itemRef: p.itemRef || { $in: ["", null] }, revokedAt: p.revokedAt, roleId: { $in: ["", null] }, status: "refunded", roleDetached: { $ne: true } },
            set
          )
        : await Purchase.updateOne({ _id: p._id, status: "refunded", roleDetached: { $ne: true } }, set);
      if (!done.modifiedCount) continue;
      const itemName = done.modifiedCount > 1 ? `${p.itemName} ×${done.modifiedCount}` : p.itemName;
      console.log(`↩️ 환불 역할 회수: ${p.userName} → ${itemName}`);

      // 환불은 역할이 남아도(다른 구매가 같은 역할을 줌) 사실이라 알린다.
      //   📌 오래된 환불 건(7일 넘음)은 뒤늦게 보내지 않고, 낸 것이 없는 건(운영진 지급 · 패스 보상 회수)은
      //      "결제한 XP · 빙옥을 돌려드렸습니다" 가 틀린 말이라 보내지 않는다 (orders 라우트의 환불 금액 판정과 같은 기준)
      const recent = p.revokedAt && Date.now() - new Date(p.revokedAt).getTime() < 7 * 86400e3;
      const paid = !!p.billed || (p.paidXp || 0) > 0 || (p.paidPoint || 0) > 0 || (p.price || 0) > 0;
      if (member && recent && paid) sendDm(member, "refunded", { item: itemName });
    } catch (e) {
      // 50013 · 10011 은 다시 해도 같다 — 큐에서 확정해 빼고 사유를 남긴다 (processDetachments 와 같은 방식)
      const permanent = e?.code === 50013 || e?.code === 10011;
      p.error = permanent ? `영구 실패(${e.code}): ${e.message}` : e.message;
      if (permanent) p.roleDetached = true;
      await p.save();
      console.error(`↩️ 환불 역할 회수 실패 (${p.userName} / ${p.itemName}):`, e.message);
    }
  }
}

async function processDetachments(guild) {
  // 정렬 키 조합으로 head-of-line blocking 을 막는다.
  //  · error 오름차순 — 빈 문자열("")·필드 없음이 먼저라 아직 시도 안 한 건이 앞에 온다.
  //    한 번 실패해 error 가 찬 건은 뒤로 밀려, 실패 50건이 큐 앞을 영원히 막지 않는다.
  //  · siteOnlyAt 오름차순 — 그 안에서는 먼저 전환된 순서로 처리되어 매 틱 순서가 흔들리지 않는다.
  //    (정렬이 없으면 limit(50)이 매번 같은 실패 문서만 다시 집어 올 수 있다)
  const rows = await Purchase.find({ status: "completed", siteOnly: true, roleDetached: false })
    .sort({ error: 1, siteOnlyAt: 1 })
    .limit(50);
  if (rows.length === 0) return;

  // 펭귄 등급처럼 잠가 둔 역할 — 건마다 읽으면 낭비라 틱마다 한 번만 읽는다
  const setting = await BotSetting.findOne({ key: "main" }, { protectedRoleIds: 1 }).lean();
  const protectedIds = new Set(setting?.protectedRoleIds || []);

  for (const p of rows) {
    try {
      // 보호 역할은 어떤 경우에도 떼지 않는다. 표시만 내려 큐에서 빼낸다
      if (!p.roleId || protectedIds.has(p.roleId)) {
        p.roleDetached = true;
        await p.save();
        if (p.roleId) console.log(`🧊 보호 역할이라 그대로 둠: ${p.userName} / ${p.itemName}`);
        continue;
      }

      // 서버에 없으면 뗄 역할도 없다 — 다시 들어와도 역할은 붙지 않으므로 표시만 내린다.
      //
      // 다만 공용 fetchMember 는 .catch(() => null) 이라 진짜 탈퇴와 일시 장애(게이트웨이 재연결·
      // 네트워크 단절·API 5xx)를 구분하지 못한다. 수백 건을 훑는 도중 잠깐 끊기면 멀쩡히 서버에 있는
      // 유저까지 roleDetached 로 확정돼 역할이 그대로 남고 재시도도 안 된다.
      // 그래서 이 지점에서만 직접 잡아, 확실한 탈퇴(10007 Unknown Member)일 때만 확정한다.
      let member = guild.members.cache.get(p.userId);
      if (!member) {
        try {
          member = await guild.members.fetch(p.userId);
        } catch (e) {
          if (e?.code !== 10007) throw e; // 일시 장애는 바깥 catch 로 넘겨 다음 틱에 다시 시도
          member = null;
        }
      }
      if (!member) {
        p.roleDetached = true;
        await p.save();
        continue;
      }

      // 같은 역할을 아직 정당하게 갖고 있어야 하는 구매(전환 대상이 아닌 살아 있는 건)가 있으면 남긴다.
      // siteOnly 는 새로 생긴 필드라 옛 구매 문서에는 키가 없다. { siteOnly: false } 로 쓰면 그 옛 구매를
      // "살아 있지 않다"고 보고 역할을 떼는데, 정작 사이트는 siteOnly 표시가 없어 "디스코드 역할 보유"로
      // 계속 표시한다 — my-items 의 이상상태 감지에 걸려 유저에게 오류처럼 보인다.
      // 그래서 detach 라우트와 정확히 같은 $ne: true 를 쓴다 (없음 + false 를 함께 잡는다).
      const alive = await Purchase.findOne({
        userId: p.userId,
        roleId: p.roleId,
        status: "completed",
        siteOnly: { $ne: true },
        consumedAt: null, // 소모된 구매는 근거가 아니다 (findRoleHolder 와 같게)
        _id: { $ne: p._id },
        $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
      }).lean();

      if (alive) {
        console.log(`🧊 다른 구매가 살아 있어 역할 유지: ${p.userName} / ${p.itemName}`);
      } else {
        await member.roles.remove(p.roleId, "시즌 전환 — 사이트 인벤토리로 이전");
        console.log(`🧊 디스코드 표기 이전 완료: ${p.userName} → ${p.itemName} (소유·인벤토리는 유지)`);
      }

      p.roleDetached = true;
      p.error = "";
      await p.save();
    } catch (e) {
      // 다시 시도해도 결과가 같은 오류는 큐에서 확정해 빼낸다.
      //  · 50013 Missing Permissions — 봇 역할보다 위에 있는 역할은 영원히 remove 가 안 된다
      //  · 10011 Unknown Role — 역할이 이미 삭제됐다. 뗄 대상 자체가 없다
      // 남겨 두면 30초마다 같은 건을 다시 집어 뒤의 멀쩡한 건들이 큐에 도달하지 못한다.
      // 사유는 error 에 남겨 관리자가 나중에 확인할 수 있게 한다
      // (Purchase 스키마에 재시도 횟수 필드가 없어 기존 error 필드로 갈음한다).
      const permanent = e?.code === 50013 || e?.code === 10011;
      p.error = permanent ? `영구 실패(${e.code}): ${e.message}` : e.message;
      if (permanent) p.roleDetached = true;
      await p.save();
      console.error(
        `🧊 디스코드 표기 이전 ${permanent ? "영구" : "일시"} 실패 (${p.userName} / ${p.itemName}):`,
        e.message
      );
    }
  }
}

// 📌 대량 시즌 전환 때는 한 틱이 30초를 넘길 수 있다(멤버 fetch + 역할 편집 레이트리밋).
//    setInterval 은 이전 틱을 기다리지 않으므로 잠그지 않으면 틱이 겹쳐 돌며
//    같은 문서를 중복 처리하고 뒤에 있는 XP 지급 큐를 계속 밀어낸다.
let ticking = false;

async function tick(client) {
  if (ticking) return;
  ticking = true;
  try {
    const guild = client.guilds.cache.get(config.guildId);
    if (!guild) return;
    await processPurchases(guild);
    await processExpiries(guild);
    await processRefunds(guild);
    await processDetachments(guild);
    await processPayouts(guild);
    await processCodeGrants(guild);
    await processRoleSyncs(guild);
  } catch (e) {
    console.error("자동 지급 큐 오류:", e.message);
  } finally {
    ticking = false;
  }
}

export function startGrantQueue(client) {
  tick(client);
  setInterval(() => tick(client), TICK_MS);
  console.log("✅ 자동 지급 큐 시작 (30초 주기 — 상점·XP·코드)");
}
