// ── AFK 방지 시스템 (음성 채널에 혼자인 사람의 접속 확인 — 운영자가 붙인 이름) ──────────────────
//    📌 2026-12-07 운영자 「잠수의 기준」 표로 대상 · 첫 확인을 바꿨다(아래 10/4 「혼자만 · 마이크 끈 사람 뺌」을 대신한다):
//       마이크 + 헤드셋 끔(인원 무관) → 확인 안 함 — 이미 잠수로 본다(헤드셋 끔은 XP · 음성 시간이 막힘, voiceTime.js)
//       마이크만 끔 · 혼자 → 15분(afkCheckFirstMin) · 마이크 켬 · 혼자 → 15분(같은 칸)
//       마이크만 끔 · 2인 이상 → 30분(afkCheckMutedMin, 듣기만 하는 사람 배려) · 마이크 켬 · 2인 이상 → 확인 안 함
//         (표는 40분 + 「발화 감지 시 초기화」였지만 봇은 들어가 있는 음성 채널 하나의 말소리만 알 수 있어 운영자가 「확인 안 함」으로 정함)
//       다음 확인 20~30분(afkCheckMinMin~afkCheckMaxMin) · 응답 5분은 모든 경우 같다.
//       서버 음소거(관리자가 끈 마이크)는 마이크 끔, 서버 헤드셋 끔은 헤드셋 끔으로 본다.
//       대상인 채로 경우만 바뀌면(혼자 ↔ 2인 이상 마이크 끔) 이어서 세고, 첫 확인 전이면 첫 확인 시각만 그 경우 값으로 다시 잡는다
//       (혼자 · 마이크 끔으로 10분 있다 누가 들어오면 30분까지 20분 남음). 대상이 아니게 되면 멈추고, 다시 대상이 되면 처음부터 센다.
//       제재 중 첫 확인은 그 경우 값과 30분 중 짧은 쪽에서 이동마다 −5분 · 10분 바닥(afkFirstMin)
//    📌 2026-12-27 제재 중이 아니어도 최근 24시간 안에 잠수 채널로 옮겨졌으면 한 번마다 첫 확인 −5분(10분 바닥) · 응답 시간 −1분(2분 바닥) — afkFirstMin · afkReplyMin.
//       옮겨진 시각은 AfkLog 에서 읽어(5분마다) 봇이 다시 켜져도 이어진다. 24시간이 지나면 저절로 빠지고, 관리자가 횟수를 지우면 0 부터
//    📌 2026-10-04 운영자: "음성 채널에서 혼자 있는 인원 대상으로만 장시간 접속하면 확인 버튼 누르게 하자" · "최소 시간 1시간" ·
//       "그 후는 랜덤하게" · "안 누르면 잠수 채널로 이동" · 버튼은 그 음성 채널 채팅(본인만 누를 수 있음).
//    · 대상: (12/7 바뀜 — 위 표) 같은 음성 채널에 봇 말고 아무도 없는 사람. 잠수 채널 · XP 제외 채널은 원래 XP · 음성 시간이 없어 보지 않는다.
//      서포터즈(역할 보유자)는 자동으로 뺀다 — 운영자 "서포터즈들은 자동으로 제외". 역할 ID 는 사이트와 같은 순서(환경변수 → 관리 설정)
//      (12/7 바뀜 — 헤드셋을 끈 사람만 뺀다) 마이크 · 헤드셋을 끈 사람도 뺀다 — 운영자 "어차피 잠수인 거니까 냅두고 · 90% XP 감소라서 의미 없음"(음소거 감소가 이미 걸린다).
//      관리자도 뺀다 — 운영자 "관리자들도 제외". 디스코드 관리자 · 서버 관리 권한이 있거나 사이트 관리자 계정(lib/admins.js ADMIN_USERS 와 같게)
//    · 혼자가 된 뒤 afkCheckFirstMin 분(기본 60)이 되면 그 음성 채널 채팅에 본인 멘션 + [확인] 버튼을 띄운다.
//      제재받은 사람은 afkCheckSanctionMin 분(기본 30) — 운영자 "제재 먹은 인원의 경우는 최소 시간을 30분으로".
//      제재받은 사람 = 음성 XP 정지 중이거나 XP 획득 중단 기록(지금 · 예약 · 기간이 끝났지만 해제하지 않은 것)이 있는 사람(UserXp, 5분마다 읽는다)
//      📌 2026-10-13 운영자 "제재 먹은 인원은 1회 · 2회 · 3회 반복 잠수 채널로 이동되면 잠수 메시지 오는 시간 5분씩 줄여 10분까지" —
//         제재 중에 옮겨진 횟수(UserXp.afkSanctionMoves)만큼 첫 확인을 5분씩 당긴다: 30 → 25 → 20 → 15 → 10분(바닥). 횟수는 저절로 지우지 않는다
//         (관리 › 제재 · 잠수 기록에서 관리자가 지운다). 사이트 lib/afkCheck.js afkSanctionWaitMin 과 같은 식
//      확인을 누르면 메시지를 지우고, 계속 혼자면 다음 확인은 afkCheckMinMin~afkCheckMaxMin 분(기본 20~60) 사이 아무 때나.
//    · afkCheckReplyMin 분(기본 5) 안에 안 누르면 서버 잠수 채널로 옮긴다(잠수 채널은 XP · 음성 시간이 쌓이지 않는다 — voiceTime.js).
//      옮기면 UserXp.afkMoves(+제재 중이면 afkSanctionMoves) · afkMovedAt 을 올리고 AfkLog 에 한 줄 남긴다(관리 › 제재 · 잠수 기록)
//    · 누가 같은 채널에 들어오거나 본인이 음성에서 나가면 확인을 멈추고(떠 있는 버튼은 지운다), 다시 혼자가 되면 처음부터 센다.
//      혼자인 채로 다른 채널로 옮기면 이어서 센다 — 채널을 옮겨 시계를 처음으로 돌리지 못하게.
//    · 다른 사람이 버튼을 누르면 그 사람에게만 "본인만 누를 수 있습니다". 누른 본인에게는 "확인됐습니다"가 본인에게만 보인다.
//    · 봇 메모리에만 둔다 — 재시작하면 지금 혼자인 사람도 처음부터 센다(혼자 시간을 짧게 잡는 쪽으로만 틀린다).
import { Events, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, PermissionFlagsBits } from "discord.js";
import { getSettings } from "../botSettings.js";
import { UserXp, AfkLog } from "../db.js";
import { getChannelPolicy } from "../channelConfigs.js";
import { buildMessage, commonVars } from "../botMessages.js";
import { config } from "../config.js";

const TICK_MS = 30_000;
// 사이트 관리자 디스코드 이름 — lib/admins.js ADMIN_USERS 와 같게 둔다(봇은 사이트 코드를 import 하지 못한다)
const ADMIN_USERS = ["elahw.06"];
const isStaff = (member) =>
  ADMIN_USERS.includes(member?.user?.username) ||
  !!member?.permissions?.has?.(PermissionFlagsBits.Administrator) ||
  !!member?.permissions?.has?.(PermissionFlagsBits.ManageGuild);
const PREFIX = "afkcheck:";

// userId → { kind: "alone" | "muted", since: 대상이 된 시각, dueAt: 다음 확인 시각, firstMs: 첫 확인까지 잡은 시간, confirmed: 한 번이라도 눌렀나,
//            prompt: { nonce, channelId, messageId, expiresAt } | null }
const state = new Map();
// 제재받은 사람 — userId → 제재 중 잠수 채널 이동 횟수. 5분마다 다시 읽는다. 읽기 전 · 실패 때는 예전 목록을 그대로 쓴다
let sanctioned = new Map();
let sanctionedAt = 0;
// 최근 24시간 안에 잠수 채널로 옮겨진 사람 — userId → { times: [옮겨진 시각], moves: 전체 이동 횟수(XP 기록이 없으면 null) }. 제재 목록과 같이 다시 읽는다
let recent = new Map();
const recentOf = (userId, now = Date.now()) => { const r = recent.get(userId); return r ? afkRecentMoves(r.times, r.moves, now) : 0; };
async function refreshRecent() {
  try {
    const logs = await AfkLog.find({ createdAt: { $gt: new Date(Date.now() - REPEAT_HOURS * 3600_000) } }, { userId: 1, createdAt: 1 }).lean();
    const docs = logs.length ? await UserXp.find({ userId: { $in: [...new Set(logs.map((l) => l.userId))] } }, { userId: 1, afkMoves: 1 }).lean() : [];
    const moves = new Map(docs.map((d) => [d.userId, Math.max(0, Number(d.afkMoves) || 0)]));
    const next = new Map();
    for (const l of logs) {
      if (!next.has(l.userId)) next.set(l.userId, { times: [], moves: moves.has(l.userId) ? moves.get(l.userId) : null });
      next.get(l.userId).times.push(new Date(l.createdAt).getTime());
    }
    recent = next;
  } catch (e) {
    console.error("잠수 확인: 최근 이동 기록 읽기 실패:", e?.message || e);
  }
}
async function refreshSanctioned() {
  if (Date.now() - sanctionedAt < 5 * 60_000) return;
  sanctionedAt = Date.now();
  await refreshRecent();
  try {
    const docs = await UserXp.find({ $or: [{ voiceXpOff: true }, { xpStopUntil: { $ne: null } }] }, { userId: 1, afkSanctionMoves: 1 }).lean();
    sanctioned = new Map(docs.map((d) => [d.userId, Math.max(0, Number(d.afkSanctionMoves) || 0)]));
  } catch (e) {
    console.error("잠수 확인: 제재 목록 읽기 실패:", e?.message || e);
  }
}
// 📌 제재 중 첫 확인(분) — 기본(afkCheckSanctionMin, 30)에서 이동 횟수 × 5분을 빼고 10분 아래로는 안 내려간다
//    (관리자가 기본을 10분보다 짧게 잡았으면 그 값이 바닥). 사이트 lib/afkCheck.js afkSanctionWaitMin 과 같은 식
export const SANCTION_STEP_MIN = 5;
export const SANCTION_FLOOR_MIN = 10;
export function afkSanctionWaitMin(baseMin, moves) {
  const base = Math.max(1, Number(baseMin) || 30);
  const floor = Math.min(base, SANCTION_FLOOR_MIN);
  return Math.max(floor, base - Math.max(0, Number(moves) || 0) * SANCTION_STEP_MIN);
}
// 📌 2026-12-07 운영자 「잠수의 기준」 표 — 첫 확인(분)은 경우마다: "alone" 혼자(마이크 켬 · 마이크만 끔) afkCheckFirstMin(15) ·
//    "muted" 다른 사람과 같이 있는데 마이크만 끔 afkCheckMutedMin(30). 제재 중(sanctionMoves 가 숫자)이면 그 값과 afkCheckSanctionMin(30) 중
//    짧은 쪽에서 제재 중 이동 횟수 × 5분을 빼고 10분 바닥(afkSanctionWaitMin) — 제재받은 사람이 일반보다 늦게 확인받지 않게
export function afkFirstMin(s, kind, sanctionMoves, recentMoves = 0) {
  const pos = (v, d) => Math.max(1, Number(v) || d);
  const base = kind === "muted" ? pos(s?.afkCheckMutedMin, 30) : pos(s?.afkCheckFirstMin, 15);
  const repeat = afkSanctionWaitMin(base, recentMoves);
  if (sanctionMoves == null) return repeat;
  return Math.min(repeat, afkSanctionWaitMin(Math.min(base, pos(s?.afkCheckSanctionMin, 30)), sanctionMoves));
}
// 📌 2026-12-27 운영자 「제재 중이 아니어도 짧은 시간 내에 계속 반복성으로 잠수 행위로 옮겨질 경우에도 확인 메시지 시간 간격을 단축」 ·
//    「AFK 방지 시스템 시간도 같이 줄이자」 — 최근 24시간 안에 잠수 채널로 옮겨진 횟수(recentMoves)마다 첫 확인 −5분(10분 바닥, 위 afkFirstMin),
//    메시지에 적히는 응답 시간 −1분(5 → 4 → 3 → 2분 바닥). 24시간이 지난 이동은 저절로 빠진다. 제재 중이면 두 규칙 중 짧은 쪽
export const REPEAT_HOURS = 24;
export const REPLY_STEP_MIN = 1;
export const REPLY_FLOOR_MIN = 2;
export function afkReplyMin(s, recentMoves = 0) {
  const base = Math.max(1, Number(s?.afkCheckReplyMin) || 5);
  return Math.max(Math.min(base, REPLY_FLOOR_MIN), base - Math.max(0, Number(recentMoves) || 0) * REPLY_STEP_MIN);
}
// times 옮겨진 시각(ms) · moves 전체 이동 횟수(UserXp.afkMoves) — 관리자가 「횟수 지우기」를 하면 0 이라 기록(AfkLog)이 남아 있어도 다시 센다. XP 기록이 없으면 null
export function afkRecentMoves(times, moves, now) {
  const n = (times || []).filter((t) => t > now - REPEAT_HOURS * 3600_000).length;
  return moves == null ? n : Math.min(n, Math.max(0, Number(moves) || 0));
}
let guildRef = null;
let started = false;
let running = false;
let again = false;

const humans = (channel) => channel?.members?.filter((m) => !m.user.bot).size || 0;
const minutes = (v, d) => Math.max(1, Number(v) || d) * 60_000;
const randomGap = (s) => {
  const lo = minutes(s.afkCheckMinMin, 20);
  const hi = Math.max(lo, minutes(s.afkCheckMaxMin, 60));
  return lo + Math.random() * (hi - lo);
};

// 확인 대상인 경우 — 봇 · 관리자 · 서포터즈가 아니고, 잠수 · 제외 채널이 아닌 음성 채널에서
//   "alone" 혼자(마이크 켬 · 마이크만 끔) | "muted" 2인 이상인데 마이크만 끔 | null 대상 아님(헤드셋 끔 · 2인 이상에 마이크 켬)
function kindOf(vs, supporterRoleId) {
  const ch = vs?.channel;
  if (!ch || !vs.member || vs.member.user?.bot) return null;
  if (vs.selfDeaf || vs.serverDeaf) return null; // 헤드셋 끔(디스코드는 마이크도 같이 끈다) — 이미 잠수로 본다, XP · 음성 시간이 막힘
  if (isStaff(vs.member)) return null;
  if (supporterRoleId && vs.member.roles?.cache?.has(supporterRoleId)) return null;
  if (ch.id === vs.guild?.afkChannelId) return null;
  if (getChannelPolicy(ch).excluded) return null;
  if (humans(ch) === 1) return "alone";
  return vs.selfMute || vs.serverMute ? "muted" : null;
}

async function deletePrompt(p) {
  if (!p || !guildRef) return;
  const ch = guildRef.channels.cache.get(p.channelId);
  if (!ch?.messages) return;
  await ch.messages.delete(p.messageId).catch(() => {});
}

async function sendPrompt(userId, vs, s, reply) {
  const ch = vs.channel;
  const me = vs.guild.members.me;
  if (!ch?.isTextBased?.() || !me) return null;
  const perms = ch.permissionsFor(me);
  if (!perms?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) return null;
  const nonce = Math.random().toString(36).slice(2, 10);
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`${PREFIX}${userId}:${nonce}`).setLabel("확인").setStyle(ButtonStyle.Primary)
  );
  // 📌 2026-10-04 "태그 제외하고 내용은 임베드로" — 관리 › 봇 메시지 디자인의 afkCheck(글 = 멘션, 임베드 = 내용). 꺼 두면 확인을 보내지 않는다(옮기지도 않는다)
  const payload = buildMessage("afkCheck", { ...commonVars(vs.member, vs.guild), minutes: reply, channel: ch.name || "" });
  if (!payload) return null;
  const msg = await ch
    .send({ ...payload, components: [row], allowedMentions: { users: [userId] } })
    .catch((e) => {
      console.error(`잠수 확인 보내기 실패 (${userId}):`, e?.message || e);
      return null;
    });
  if (!msg) return null;
  return { nonce, channelId: ch.id, messageId: msg.id, expiresAt: Date.now() + reply * 60_000 };
}

// 응답 없음 — 서버 잠수 채널로 옮긴다. 잠수 채널이 없거나 옮길 권한이 없으면 로그만 남긴다.
//    옮겼으면 횟수(UserXp) · 기록(AfkLog)을 남긴다 — 기록이 실패해도 옮긴 건 그대로(로그만)
async function moveToAfk(userId, st) {
  const guild = guildRef;
  const afkId = guild?.afkChannelId;
  const vs = guild?.voiceStates.cache.get(userId);
  if (!vs?.channelId || !afkId) {
    if (!afkId) console.error("잠수 확인: 서버 잠수 채널이 지정돼 있지 않아 옮기지 못했습니다");
    return;
  }
  const from = { id: vs.channelId, name: vs.channel?.name || "" };
  const name = vs.member?.displayName || vs.member?.user?.username || "";
  const moved = await vs.setChannel(afkId, "잠수 확인 응답 없음").then(
    () => { console.log(`🛌 잠수 확인 응답 없음 → 잠수 채널로 이동: ${name || userId}`); return true; },
    (e) => { console.error(`잠수 채널 이동 실패 (${userId}):`, e?.message || e); return false; }
  );
  if (!moved) return;
  const wasSanctioned = sanctioned.has(userId);
  try {
    const doc = await UserXp.findOneAndUpdate(
      { userId },
      { $inc: { afkMoves: 1, ...(wasSanctioned ? { afkSanctionMoves: 1 } : {}) }, $set: { afkMovedAt: new Date() } },
      { new: true, projection: { afkMoves: 1, afkSanctionMoves: 1 } }
    ).lean();
    const moves = Number(doc?.afkMoves) || 0;
    const sMoves = Number(doc?.afkSanctionMoves) || 0;
    if (wasSanctioned) sanctioned.set(userId, sMoves);
    recent.set(userId, { times: [...(recent.get(userId)?.times || []), Date.now()], moves: doc ? moves : null });
    const s = getSettings();
    await AfkLog.create({
      userId, displayName: name, channelId: from.id, channelName: from.name,
      sanctioned: wasSanctioned, waitMin: Math.round((st?.firstMs || 0) / 60_000), moves, sanctionMoves: sMoves,
      nextWaitMin: afkFirstMin(s, "alone", wasSanctioned ? sMoves : null, recentOf(userId)), // 다음 첫 확인(혼자 기준)
    });
  } catch (e) {
    console.error(`잠수 채널 이동 기록 실패 (${userId}):`, e?.message || e);
  }
}

// 겹쳐 부르면(음성 변경 · 30초 주기) 한 번만 돌고, 도는 동안 들어온 요청은 끝난 뒤 한 번 더 — 같은 사람에게 버튼이 두 번 가지 않게
async function tick() {
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    do {
      again = false;
      await runTick();
    } while (again);
  } finally {
    running = false;
  }
}

async function runTick() {
  const guild = guildRef;
  if (!guild) return;
  const s = getSettings();
  const supporterRoleId = process.env.DISCORD_SUPPORTER_ROLE_ID || s.supporterRoleId || "";
  await refreshSanctioned();
  const now = Date.now();
  if (s.afkCheckOn === false) {
    for (const st of state.values()) await deletePrompt(st.prompt);
    state.clear();
    return;
  }
  const seen = new Set();
  for (const [userId, vs] of guild.voiceStates.cache) {
    const kind = kindOf(vs, supporterRoleId);
    if (!kind) continue;
    seen.add(userId);
    const moves = sanctioned.has(userId) ? sanctioned.get(userId) : null;
    const again24 = recentOf(userId, now); // 최근 24시간 안에 옮겨진 횟수
    let st = state.get(userId);
    if (!st) {
      const first = afkFirstMin(s, kind, moves, again24) * 60_000;
      state.set(userId, (st = { kind, since: now, dueAt: now + first, firstMs: first, confirmed: false, prompt: null }));
    } else if (st.kind !== kind) {
      // 대상인 채로 경우만 바뀜(혼자 ↔ 2인 이상 마이크 끔) — 이어서 세고, 첫 확인 전이면 첫 확인 시각만 그 경우 값으로
      st.kind = kind;
      if (!st.confirmed && !st.prompt) {
        st.firstMs = afkFirstMin(s, kind, moves, again24) * 60_000;
        st.dueAt = st.since + st.firstMs;
      }
    }
    if (st.prompt) {
      if (now >= st.prompt.expiresAt) {
        const p = st.prompt;
        state.delete(userId);
        await deletePrompt(p);
        await moveToAfk(userId, st);
      }
      continue;
    }
    if (now >= st.dueAt) {
      const p = await sendPrompt(userId, vs, s, afkReplyMin(s, again24));
      // 보낼 수 없는 채널(권한 없음 등)이면 옮기지 않는다 — 버튼을 못 본 사람을 내보내지 않게. 다음 주기에 다시
      if (p) st.prompt = p;
      else st.dueAt = now + randomGap(s);
    }
  }
  // 대상이 아니게 됐거나(누가 들어왔는데 마이크 켬 · 헤드셋 끔 등) 음성에서 나간 사람 — 멈추고 떠 있는 버튼은 지운다
  for (const [userId, st] of [...state]) {
    if (seen.has(userId)) continue;
    state.delete(userId);
    await deletePrompt(st.prompt);
  }
}

async function onButton(interaction) {
  if (!interaction.isButton?.() || !interaction.customId.startsWith(PREFIX)) return;
  const [target, nonce] = interaction.customId.slice(PREFIX.length).split(":");
  if (interaction.user.id !== target) {
    await interaction.reply({ content: "본인만 누를 수 있습니다.", flags: MessageFlags.Ephemeral }).catch(() => {});
    return;
  }
  const st = state.get(target);
  const live = st?.prompt && st.prompt.nonce === nonce && Date.now() < st.prompt.expiresAt;
  if (live) {
    st.prompt = null;
    st.confirmed = true;
    st.dueAt = Date.now() + randomGap(getSettings());
  }
  await interaction.reply({ content: live ? "확인됐습니다." : "이미 지난 확인입니다.", flags: MessageFlags.Ephemeral }).catch(() => {});
  await interaction.message?.delete().catch(() => {});
}

// ClientReady 뒤에 켠다
export function startAfkCheck(client) {
  if (started) return;
  started = true;
  guildRef = client.guilds.cache.get(config.guildId) || null;
  client.on(Events.InteractionCreate, (i) => {
    if (i.guildId && i.guildId !== config.guildId) return;
    onButton(i).catch((e) => console.error("잠수 확인 버튼 오류:", e?.message || e));
  });
  // 누가 들어오거나 나가거나 마이크 · 헤드셋을 켜고 끄면 바로 다시 본다 — 대상이 아니게 된 사람의 버튼을 빨리 지우게
  client.on(Events.VoiceStateUpdate, (o, n) => {
    if ((n.guild || o.guild)?.id !== config.guildId) return;
    if (!guildRef) guildRef = n.guild || o.guild;
    if (o.channelId !== n.channelId || o.selfMute !== n.selfMute || o.selfDeaf !== n.selfDeaf || o.serverMute !== n.serverMute || o.serverDeaf !== n.serverDeaf) tick().catch(() => {});
  });
  setInterval(() => tick().catch((e) => console.error("잠수 확인 오류:", e?.message || e)), TICK_MS);
  console.log("✅ AFK 방지 시스템 시작 — 혼자(마이크 켬 · 끔) · 2인 이상 마이크 끔, 헤드셋 끈 사람 제외");
}
