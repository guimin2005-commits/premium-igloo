// ── XP 지급 · 레벨업 감지 · 보상 역할 지급 · 로그 기록 ──────
import { UserXp, XpLog, isDuplicateKeyError } from "./db.js";
import { getLevelByXp, getCumulativeXpByLevel, kstToday, currentSeason } from "./leveling.js";
import { usesPassXp, passBoostOf } from "./passXp.js";
import { isXpStopped, notStopped, noteXpStop, stopUntilOf } from "./xpStop.js";
import { getRoleConfigs } from "./roleConfigs.js";
import { heldEffects, levelUpEffectXp, effectTimeOk, claimDaily, kstNow, perksOf } from "./itemEffects.js";
import { getSettings, isLevelOpen } from "./botSettings.js";
import { buildMessageWithCard, cardAvatar, commonVars, tierOf, progressBar } from "./botMessages.js";
import { config } from "./config.js";
import { bumpActivity } from "./features/activityStats.js";

export const EMBED_COLOR = 0xe91e3f;
export const EMBED_FOOTER = "고급 이글루 · SYSTEM : LEVEL";

// 지정 채널에 알림 전송 — 메시지는 buildMessageWithCard 결과 그대로 (채널 미설정 · 미존재 · 꺼진 메시지(null)면 조용히 넘어간다)
function sendNotice(guild, channelId, payload) {
  if (!channelId || !payload) return;
  const channel = guild.channels.cache.get(channelId);
  if (!channel?.isTextBased()) return;

  channel.send(payload).catch((e) => console.error(`알림 전송 실패 (${channelId}):`, e.message));
}

// 배타 역할(티어) 중 지금 레벨에서 유지해야 할 최상위 하나를 고른다.
//    없으면 null — 아직 어떤 티어에도 도달하지 못한 경우다.
function topExclusive(level) {
  let best = null;
  for (const cfg of getRoleConfigs()) {
    if (!cfg.exclusive || cfg.rewardLevel == null) continue;
    if (level >= cfg.rewardLevel && (best === null || cfg.rewardLevel > best.rewardLevel)) best = cfg;
  }
  return best;
}

// 도달한 레벨 이하의 보상 역할 중 미보유분 지급 + 알림
//    배타 역할은 최상위 하나만 지급한다 (하위 티어는 아래 revoke가 거둬간다)
//    📌 notify=false 면 알림 없이 역할만 맞춘다 — 티어 설정 저장 뒤 전원 재동기화(needsRoleSync)가 채널을 도배하지 않게
async function grantRewardRoles(member, level, { notify = true } = {}) {
  const top = topExclusive(level);

  for (const cfg of getRoleConfigs()) {
    // 배타 역할인데 최상위가 아니면 지급하지 않는다
    if (cfg.exclusive && (!top || cfg.roleId !== top.roleId)) continue;
    if (cfg.rewardLevel != null && level >= cfg.rewardLevel && !member.roles.cache.has(cfg.roleId)) {
      try {
        await member.roles.add(cfg.roleId, `레벨 ${cfg.rewardLevel} 도달 보상`);
        console.log(`🎖 ${member.displayName} → ${cfg.roleName || cfg.roleId} 지급 (Lv.${level})`);

        // 📌 2026-10-17 켜고 끄기는 봇 메시지 「보내기」(roleGrant 템플릿 enabled) 하나 — buildMessage 가 꺼진 템플릿이면 보내지 않는다.
        //    옛 레벨 설정 「알림 사용」(BotSetting.roleGrantEnabled)은 더 보지 않는다(관리 화면에서 걷었다 · 저장된 false 는 템플릿이 없을 때 legacy 로 꺼짐에 반영된다)
        if (notify) announceRoleGrant(member, cfg);
      } catch (e) {
        console.error(`역할 지급 실패 (${cfg.roleName || cfg.roleId}):`, e.message);
      }
    }
  }
}

// 역할 지급 알림 — 문구 · 디자인은 관리자 봇 메시지 설정(roleGrant). 카드가 켜져 있으면 이미지 카드(레벨업 카드와 한 벌)를 붙인다
//   📌 다음 역할 지급을 기다리게 하지 않는다 — 아바타 받기 · 카드 그리기는 따로 돈다. 못 그리면(실패 · 3초 초과) 글 임베드만
function announceRoleGrant(member, cfg) {
  sendRoleGrant(member, cfg).catch((e) => console.error(`역할 지급 알림 오류 (${member.displayName}):`, e?.message || e));
}

// 📌 역할 색 "#rrggbb" — discord.js 의 hexColor 는 role.colors 가 없으면 던진다. 그때 카드를 통째로 잃지 않게 빈 값(흰색)
function roleHex(role) {
  try {
    return role?.hexColor || "";
  } catch {
    return "";
  }
}

async function sendRoleGrant(member, cfg) {
  const s = getSettings();
  // 역할 지급 전용 채널이 없으면 레벨업 채널을 함께 사용 — 보낼 채널이 없으면 카드도 그리지 않는다
  const channelId = s.roleGrantChannelId || s.levelupChannelId || config.levelupChannelId;
  if (!channelId || !member.guild.channels.cache.get(channelId)?.isTextBased()) return;
  const role = member.guild.roles.cache.get(cfg.roleId);
  const roleName = cfg.roleName || role?.name || "역할";
  // 📌 {level} 은 이 역할의 지급 레벨 — 기본 문구가 "Lv.{level} 달성 보상" 이고
  //    레벨이 한 번에 크게 올라도 역할과 맞는 숫자 · 등급 색이 나오게 (지금 레벨을 넣으면 브론즈에 "Lv.450 달성 보상" 이 된다)
  const vars = { ...commonVars(member), role: roleName, level: cfg.rewardLevel };
  const payload = await buildMessageWithCard("roleGrant", vars, async (m) => ({
    avatar: await cardAvatar(member),
    name: vars.name,
    role: roleName,
    roleColor: roleHex(role), // "#000000" 은 색 없음 — 카드가 흰색으로 그린다
    level: cfg.rewardLevel,
    // 배타 역할(티어)이 등급 시작 레벨에 걸려 있으면 그 등급(색 · 엠블럼). 아니면 카드가 역할 이름으로 등급인지 본다
    tier: cfg.exclusive && m.CARD_TIERS.some((t) => t.min === cfg.rewardLevel) ? m.cardTierIndex(cfg.rewardLevel) : undefined,
  }));
  sendNotice(member.guild, channelId, payload);
}

// 들고 있으면 안 되는 보상 역할을 회수한다
//    ① 레벨이 내려가 지급 기준에 못 미치는 역할 (ARCTIC 구매·관리자 초기화 등)
//    ② 배타 역할(티어) 중 최상위가 아닌 하위 티어 — 승급하면 아래 티어는 떨어져 나간다
export async function revokeRewardRoles(member, level) {
  const top = topExclusive(level);

  for (const cfg of getRoleConfigs()) {
    if (cfg.rewardLevel == null || !member.roles.cache.has(cfg.roleId)) continue;
    const belowThreshold = level < cfg.rewardLevel;
    const staleTier = cfg.exclusive && (!top || cfg.roleId !== top.roleId);
    if (belowThreshold || staleTier) {
      try {
        await member.roles.remove(cfg.roleId, staleTier ? `상위 티어 승급 (Lv.${level})` : `레벨 ${cfg.rewardLevel} 미만으로 하락`);
        console.log(`🧹 ${member.displayName} → ${cfg.roleName || cfg.roleId} 회수 (Lv.${level})`);
      } catch (e) {
        console.error(`역할 회수 실패 (${cfg.roleName || cfg.roleId}):`, e.message);
      }
    }
  }
}

// 보상 역할을 현재 레벨에 맞춘다 — 모자란 건 주고, 넘치는 건 거둔다
//    opts.notify=false: 역할 지급 알림 없이 (전원 재동기화용)
export async function syncRewardRoles(member, level, opts = {}) {
  await grantRewardRoles(member, level, opts);
  await revokeRewardRoles(member, level);
}

// 레벨업 알림 — 채널은 대시보드 설정, 문구 · 디자인은 관리자 봇 메시지 설정(levelUp). 카드가 켜져 있으면 이미지 카드를 붙인다
//   📌 지급(grantXp)은 기다리지 않는다 — 아바타 받기 · 카드 그리기로 지급이 늦어지지 않게
export function announceLevelUp(member, prevLevel, newLevel, totalXp) {
  sendLevelUp(member, prevLevel, newLevel, totalXp).catch((e) =>
    console.error(`레벨업 알림 오류 (${member.displayName}):`, e?.message || e)
  );
}

async function sendLevelUp(member, prevLevel, newLevel, totalXp) {
  const s = getSettings();
  const channelId = s.levelupChannelId || config.levelupChannelId;
  // 보낼 채널이 없으면 카드도 그리지 않는다
  if (!channelId || !member.guild.channels.cache.get(channelId)?.isTextBased()) return;
  const cur = getCumulativeXpByLevel(newLevel);
  const next = getCumulativeXpByLevel(newLevel + 1);
  const span = next - cur;
  const need = Math.max(0, next - totalXp);
  const progress = span > 0 ? (totalXp - cur) / span : 1;
  const vars = {
    ...commonVars(member),
    level: newLevel,
    prevLevel,
    xp: totalXp,
    nextXp: need,
    tier: tierOf(newLevel).name,
    progressBar: progressBar(progress),
  };
  const payload = await buildMessageWithCard("levelUp", vars, async () => ({
    avatar: await cardAvatar(member),
    name: vars.name,
    level: newLevel,
    prevLevel,
    xp: totalXp,
    need,
    progress,
  }));

  sendNotice(member.guild, channelId, payload);
}

// XP 지급 + 레벨 재계산. 레벨업 시 알림·보상 역할까지 처리
// meta: { reason, channelId, channelName, logSec?, ctx? } — 로그 기록용 (logSec · ctx 는 음성 지급만 — XpLog.sec · XpLog.ctx)
//   📌 누적 음성 시간(voiceSeconds)은 여기서 올리지 않는다 — features/voiceTime.js 가 실제 접속 초로 센다(2026-10-03)
//   📌 봇이 스스로 만드는 XP(채팅 · 음성 · 출석 · 아이템 효과 · 레벨업 효과)는 전부 이 함수로 들어온다 — 레벨 비공개면 여기서 막는다.
//      (지급 대기열 Payout 은 grantQueue.js 가 따로 넣으므로 막히지 않는다)
//   📌 XP 획득 중단(xpStop.js) 중인 사람에게도 주지 않는다(null). 지급 대기열의 자동 출처는 grantQueue.js 가 따로 막는다
export async function grantXp(member, amount, meta = {}) {
  if (!amount) return null;

  // 📌 비공개면 문서도 만들지 않는다 — 2026-10-04 "다 막아"로 비공개 중엔 오늘 누적 분도 쌓지 않아(features/voiceXp.js) 음성용으로 만들어 둘 까닭이 없다.
  //    (음성 시간 voiceSeconds 는 voiceTime.js 가 문서를 만들며 따로 쌓는다)
  if (!isLevelOpen()) return null;
  // 📌 XP 획득 중단(관리자 — xpStop.js) — 2026-10-04 "5일 전체 XP 획득 중단". 채팅 · 음성 · 출석 · 아이템 효과(레벨업 효과 포함)가 전부 여기로 들어온다.
  //    메모리로 먼저 거르고, 아래 쓰기 조건(notStopped)이 60초 안에 세운 중단까지 막는다. 회수(음수)는 막지 않는다
  if (amount > 0 && isXpStopped(member.id)) return null;

  // 📌 시즌 패스 가속(아이템 효과 passBoost, 상한 50%) — 이 지급 XP 의 합% 만큼 기준선(passBaseXp)을 같은 쓰기에서 낮춘다.
  //    진행도(xp - passBaseXp)만 더 오르고 레벨 · XP 는 그대로다. 회수(음수)에는 붙이지 않는다.
  //    지급 대기열의 퀘스트 보상(source "quest")은 features/grantQueue.js 가 같은 식으로 붙인다(2026-10-04 — 운영진 지급은 빼고)
  const passBoost = amount > 0 ? Math.floor((amount * perksOf(member).passBoost) / 100) : 0;
  // 📌 핫타임 추가분(meta.hot — 채팅 · 음성 지급만 · 2026-10-19 운영자 "핫타임 수치는 이벤트 패스 진행도에 포함 안 되게") — XpLog.hot 으로 남긴다.
  //    이벤트 패스 진행도(사이트 lib/eventPass.js)는 amount + passBoost 에서 이 값을 뺀다 — 그래서 그 몫에 붙은 패스 가속(비율만큼)도 같이 넣는다. 레벨 · XP · 시즌 패스는 그대로
  const hotXp = amount > 0 && Number(meta.hot) > 0 ? Math.min(amount, Math.round(Number(meta.hot))) : 0;
  const hotLog = hotXp > 0 ? hotXp + (passBoost > 0 ? Math.floor((passBoost * hotXp) / amount) : 0) : 0;
  const inc = { xp: amount };
  if (passBoost > 0) inc.passBaseXp = -passBoost;
  // 📌 시즌 3 부터 패스는 XP 가 아니라 패스 경험치로 오른다(passXp.js) — 음성 · 출석 지급이면 같은 가속 %만큼 패스 경험치도 더 쌓는다.
  //    로그에도 남긴다(시즌 첫날 출발점을 찍기 전 몫은 로그로 되짚는다). 퀘스트 몫은 사이트가 받을 때 적는다(QuestClaim.passPct)
  const passXp =
    amount > 0 && (meta.reason === "voice" || meta.reason === "attend") && usesPassXp(currentSeason())
      ? passBoostOf({ voiceSec: meta.reason === "voice" ? meta.logSec : 0, attend: meta.reason === "attend" ? 1 : 0 }, perksOf(member).passBoost)
      : 0;
  if (passXp > 0) inc.passBoostXp = passXp;
  // 📌 펫 키우기(2026-11-07 사이트 lib/pets.js) — 번 XP 누적(늘기만 한다). 회수(음수)는 빼지 않는다. 지급 대기열(grantQueue)은 세지 않는다
  if (amount > 0) inc.earnedXp = amount;
  const update = {
    $inc: inc,
    $set: { username: member.user.username, displayName: member.displayName, updatedAt: new Date() },
  };
  let doc;
  try {
    const now = new Date();
    doc = await UserXp.findOneAndUpdate({ userId: member.id, ...(amount > 0 ? notStopped(now) : {}) }, update, { upsert: true, new: true });
  } catch (e) {
    if (!isDuplicateKeyError(e)) throw e;
    // 📌 문서는 있는데 "중단 중 아님" 조건에 안 맞았다(upsert 가 새 문서를 만들려다 E11000) — 중단 중이면 주지 않는다.
    //    아니면 같은 새 사람에게 두 지급이 동시에 문서를 만든 경합이라 조건 없이 한 번 더 쓴다
    const cur = await UserXp.findOne({ userId: member.id }, { xpStopFrom: 1, xpStopUntil: 1 }).lean();
    noteXpStop(member.id, cur);
    if (stopUntilOf(cur)) return null;
    doc = await UserXp.findOneAndUpdate({ userId: member.id }, update, { upsert: true, new: true });
  }
  if (!doc) return null;
  noteXpStop(member.id, doc); // 지급 결과로 메모리도 맞춘다(관리자가 방금 세운 예약 등)

  // 지급 로그 (실패해도 지급 자체는 유지)
  XpLog.create({
    userId: member.id,
    displayName: member.displayName,
    amount,
    reason: meta.reason || "",
    channelId: meta.channelId || "",
    channelName: meta.channelName || "",
    // 📌 채널의 카테고리 — 퀘스트 채널 조건(카테고리로 고른 것)이 맞추게. 채팅 · 음성 지급만 넘긴다
    ...(meta.pc ? { pc: meta.pc } : {}),
    // 📌 스레드에서 받은 채팅이면 부모 채널 — 퀘스트가 채널을 부모 기준으로 맞춘다
    ...(meta.pt ? { pt: meta.pt } : {}),
    ...(passBoost > 0 ? { passBoost } : {}),
    ...(passXp > 0 ? { passXp } : {}),
    ...(hotLog > 0 ? { hot: hotLog } : {}),
    // 📌 음성 상황 — 음성 지급(features/voiceXp.js)만 넘긴다. 다른 지급 줄에는 칸 자체가 없다
    ...(meta.ctx ? { ctx: meta.ctx } : {}),
    // 📌 음성 지급의 그 주기(초) — 관리 › 이상 활동이 로그마다 이 값으로 간격 · 시간을 센다(lib/adminActivity.js)
    ...(meta.logSec > 0 ? { sec: meta.logSec } : {}),
  }).catch(() => {});

  const newLevel = getLevelByXp(doc.xp);
  if (newLevel !== doc.level) {
    doc.level = newLevel;
    // 바꾸기 직전 레벨을 돌려받는다 — 두 지급이 동시에 같은 레벨업을 봐도 알림 · 역할 · 레벨 업 퀘스트 · 레벨업 효과는 실제로 오른 쪽 하나만 처리하게.
    // 📌 xp 가 방금 $inc 결과 그대로일 때만 쓴다 — 그 사이 다른 지급(채팅 · 음성 · 큐)이 xp 를 바꿨으면
    //    뒤에 온 쪽이 더 큰 xp 로 레벨을 맞추므로 여기서 작은 레벨로 덮어쓰지 않는다(레벨 역행 방지).
    // 📌 최고 도달 레벨(maxLevel)도 같은 한 번의 쓰기에서 $max 로 올리고 바꾸기 전 값(peak)을 함께 돌려받는다 — 효과 지급으로 오른 레벨 포함.
    //    레벨업 효과는 peak 를 넘은 레벨만 준다(아래 · 2026-10-17). 레벨 쓰기와 따로 $max 를 하면 동시 지급의 도착 순서가 엇갈려
    //    가운데 레벨의 효과를 아무도 못 받거나, 그 사이 관리자 초기화(maxLevel 0)를 옛 최고 레벨로 되돌릴 수 있다 — xp 조건이 걸린 이 쓰기에 묶는다
    const prev = await UserXp.findOneAndUpdate(
      { userId: member.id, xp: doc.xp },
      { $set: { level: newLevel }, $max: { maxLevel: newLevel } },
      { new: false, projection: { level: 1, maxLevel: 1 } }
    ).lean();
    if (!prev) return doc;
    const before = Math.floor(Number(prev.level) || 0);
    const peak = Math.floor(Number(prev.maxLevel) || 0);

    if (newLevel > before) {
      // 지급하면서 하위 티어(배타 역할)도 함께 거둔다
      syncRewardRoles(member, newLevel).catch(() => {});
      // 레벨 0(아직 계산 전인 새 문서) → 1 은 시작 레벨이라 알리지 않는다 (역할 지급은 그대로)
      if (newLevel > Math.max(1, before)) announceLevelUp(member, Math.max(1, before), newLevel, doc.xp);
      // 📌 레벨 업 퀘스트(features/activityStats.js "levelup") — 2026-10-04 "XP를 써서 내려갔다가 다시 오른 레벨도 레벨이다 / 시작 레벨은 동일 유지".
      //    오른 레벨마다 매번 센다(레벨업 알림과 같은 기준 — 레벨업 효과만 2026-10-17 부터 처음 오른 레벨). 레벨 0(아직 계산 전인 새 문서) → 1 은 시작 레벨이라 제외
      if (newLevel > Math.max(1, before)) bumpActivity(member.id, "levelup", newLevel - Math.max(1, before));
      // 📌 아이템 효과 "레벨이 오를 때마다" — 처음 오른 레벨(시즌 최고 레벨 maxLevel 을 넘은 만큼)은 효과 값 그대로,
      //    상점 · 강화에 XP 를 써서 내려갔다가 다시 오른 레벨은 효과마다 정한 「다시 오른 레벨」 몫(비우면 절반 — 2026-10-18 운영자 "최초 레벨업 시는 3000이고 내려갔다가 다시 올라간 건 1500" · 관리 화면 칸).
      //    레벨업 알림 · 레벨 업 퀘스트는 그대로 매번. 관리자 초기화(app/api/xp/grant mode reset)는 maxLevel 도 0 으로 비워 다시 처음부터.
      //    효과 지급으로 오른 레벨에는 다시 붙이지 않는다(재귀 방지). 레벨 0(아직 계산 전인 새 문서) → 1 은 레벨업으로 치지 않는다
      if (meta.reason !== "effect-levelup") {
        const first = Math.max(0, newLevel - Math.max(1, before, peak));
        await grantLevelUpEffects(member, first, newLevel - Math.max(1, before) - first);
      }
    } else if (newLevel < before) {
      // 회수(음수 지급)로 레벨이 내려가면 그만큼 보상 역할도 거둔다
      revokeRewardRoles(member, newLevel).catch(() => {});
    }
  }
  return doc;
}

// 레벨업 효과 — (효과 합 × 오른 레벨 수) 를 따로 지급. 오류는 로그만 남긴다(원래 지급은 이미 끝났다)
//    📌 XP 획득 중단 중이면 주지 않는다 — 운영진 지급(지급 대기열)으로 레벨이 올라도 효과는 없다(grantXp 입구도 막는다)
// gained: 처음 오른 레벨 수(효과 값 그대로) · again: 내려갔다가 다시 오른 레벨 수(효과마다 정한 「다시 오른 레벨」 몫 · 비우면 절반 — 2026-10-18 itemEffects levelUpEffectXp)
export async function grantLevelUpEffects(member, gained, again = 0) {
  const first = Math.max(0, Math.floor(Number(gained) || 0));
  const re = Math.max(0, Math.floor(Number(again) || 0));
  if (!(first + re > 0) || isXpStopped(member.id)) return;
  try {
    const per = levelUpEffectXp(member);
    const total = per.first * first + per.again * re;
    if (total > 0) await grantXp(member, total, { reason: "effect-levelup" });
  } catch (e) {
    console.error(`아이템 효과 지급 오류 (levelUp / ${member.displayName}):`, e.message);
  }
}

// 📌 "하루 1번" 아이템 효과 지급 — 하루 첫 채팅(firstChat) · 하루 음성 N분(voiceDaily)
//    요일 · 시간대 조건과 test(e) 를 통과한 효과마다 claimDaily 자물쇠("<itemId>:<effectId>")를 세우고, 통과한 것만 따로 지급한다.
//    meta: XpLog 에 남길 채널 정보. 오류는 효과별로 삼킨다 — 기존 지급을 막지 않게.
export async function grantOnceEffects(member, on, { test = () => true, meta = {} } = {}) {
  // 📌 레벨 비공개면 "하루 1번" 자물쇠도 세우지 않는다 — 세우고 grantXp 에서 막히면 공개된 그날 효과를 못 받는다
  //    XP 획득 중단(xpStop.js) 중인 사람도 같다 — 중단이 끝난 그날 효과를 받을 수 있게
  if (!isLevelOpen() || isXpStopped(member.id)) return;
  let effects = [];
  try {
    effects = heldEffects(member, on);
  } catch (e) {
    console.error(`아이템 효과 조회 오류 (${on}):`, e.message);
    return;
  }
  if (!effects.length) return;

  const kst = kstNow();
  const today = kstToday();
  for (const e of effects) {
    try {
      if (!effectTimeOk(e, kst) || !test(e)) continue;
      if (!(await claimDaily(member.id, `${e.itemId}:${e.id}`, today))) continue;
      await grantXp(member, e.amount, { ...meta, reason: "effect" });
      console.log(`✨ 아이템 효과(${on}): ${member.displayName} +${e.amount.toLocaleString()}`);
    } catch (err) {
      console.error(`아이템 효과 지급 오류 (${on} / ${member.displayName}):`, err.message);
    }
  }
}
