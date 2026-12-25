// ── 음성채널 만들기 (TempVoice 대신) ──────────────────
//    📌 2026-11-15 운영자 "생성시에는 4 7 2 5 8 이런식으로 방 순서가 섞여버리는 문제" — 설계 docs/superpowers/specs/2026-11-15-voice-rooms-design.md
//    · 관리 › 운영 › 음성채널(BotSetting.voiceRoom*). 켜져 있으면 만들기 채널에 들어온 사람에게 채널을 만들어 옮긴다. 이미 방장인 채널이 있으면 그리로.
//    · 만들기 채널은 여러 개(voiceRoomHubs — 듀오 · 스쿼드처럼 채널마다 기본 이름 · 인원, voiceRooms/logic.js hubsOf). 번호 · 자리는 만들기 채널마다
//    · 이름 = 「🎧┆」 + 그 만들기 채널의 기본 이름 틀 · 번호는 빈 가장 작은 수 · 자리는 그 만들기 채널 바로 아래 번호 순
//    · 사람이 0명(봇 제외)이면 voiceRoomDeleteDelaySec 뒤에 지운다(그 사이 들어오면 그대로) · 방장이 나가면 가장 오래 있던 사람에게 넘긴다
//    · 꺼져 있어도 이미 만든 채널(VoiceRoom 문서)은 비면 지우고 조작판도 먹는다 — 새로 만들기 · 넘겨받기만 안 한다
//    · 켜져 있는 동안 봇이 켜질 때 · 설정이 켜짐으로 바뀔 때 카테고리 안 기본 이름 채널(옛 TempVoice 방)을 넘겨받는다. 다른 이름은 건드리지 않는다
//    · 음성채널 제재(사이트 Sanction — 관리 › 음성채널 「제재」 · 유저 조회 제재) — 30초마다 살아 있는 것을 읽어 둔다(입장마다 DB 를 읽지 않게)
//        vcban 생성 금지(만들기 채널에서 끊고 DM) · vcjoin 입장 금지(봇 채널 · 만들기 채널에서 끊고 DM) ·
//        vcpanel 조작판 금지(버튼을 못 씀). 📌 운영자 "2번은 방 생성 금지일 때 적용" — 생성 금지(vcban)인 사람은 방장도 못 된다(넘김 · 넘기기 대상에서 빠짐)
//    · 자동 생성 금지 — 금칙어 이름을 24시간 안에 voiceRoomWordHits 번 → voiceRoomWordBanDays 일(경고 누적은 사이트 제재 API 가 건다)
//    · 운영진 조치(VoiceRoomAction — 잠금 숨김 풀기 · 이름 되돌리기 · 채널 닫기 · 방장 바꾸기 · 인원 바꾸기)를 5초마다 집어 처리
//    · 일어난 일은 VoiceRoomLog 에(관리 › 음성채널 「기록」 · 「통계」, 30일)
//    · 채널 상태를 바꾸는 일은 한 줄 대기열(serial) — 둘이 동시에 들어와도 번호가 겹치지 않게
//    · 만들기 채널에서는 음성 XP 를 주지 않는다(features/voiceTime.js multOf)
//    📌 검토 반영: 지우기 전 다시 비었는지 보고 채널 먼저 지운 뒤 문서(실패하면 남겨 다음 정리에) · 서버를 못 읽는 동안은 정리 안 함 ·
//       캐시에 없는 채널은 디스코드에 물어 「없음(10003)」일 때만 문서 지움 · 번호는 이름에서 읽은 번호까지 피함 · 조작판은 「메시지 없음(10008)」일 때만 다시 올림
import { Events, ChannelType, PermissionFlagsBits, EmbedBuilder } from "discord.js";
import { getSettings } from "../botSettings.js";
import { VoiceRoom, VoiceRoomLog, VoiceRoomAction, VoiceRoomStatus, Sanction, BotSetting } from "../db.js";
import { config } from "../config.js";
import { dmAndLog } from "../inbox.js";
import { formatUntil } from "../botMessages.js";
import {
  BASE_NAME, pickNumber, roomName, parseRoomNumber, nextOwner, layoutHubs, accessOverwrites, renameWaitMs, RENAME_WINDOW_MS, hubsOf, parseLimit, chatOff, nameForLock, memberDiff, grantUsers, revokeUsers,
} from "../voiceRooms/logic.js";
import { panelPayload, panelLocks, handlePanelInteraction } from "./voiceRoomPanel.js";

const LOOP_MS = 60 * 1000;
const ACTION_MS = 5 * 1000;
const SANCTION_MS = 30 * 1000;
const SETTINGS_MS = 10 * 1000; // 📌 운영자 "바로바로 피드백" — 음성채널 설정만 10초마다(봇 설정 전체는 1분)
const PANEL_DEBOUNCE_MS = 1500;
const BLOCK_DM_GAP_MS = 10 * 60 * 1000; // 제재 DM — 같은 사람 · 같은 종류는 10분에 한 번
const WORD_WINDOW_MS = 24 * 3600 * 1000;
const UNKNOWN_CHANNEL = 10003;
const UNKNOWN_MESSAGE = 10008;
const COLOR = 0xe91e3f;
export const VC_KINDS = ["vcban", "vcpanel", "vcjoin"];

let guildRef = null;
let loaded = false;
let wasOn = false;
const rooms = new Map(); // channelId → 채널 문서(lean 사본, 고칠 때 DB 와 같이)
const panelTimers = new Map();
const emptyTimers = new Map();
const actionsBusy = new Set();
const blockDmAt = new Map();
const wordHits = new Map(); // userId → 금칙어 이름 시도 시각들
let vcSanctions = new Map(); // userId → [{ kind, until }] — 살아 있는 음성채널 제재
let vc = {}; // 10초마다 읽는 음성채널 설정(voiceRoom* 칸 · updatedAt) — 봇 설정 캐시(1분)보다 앞선다
let vcKey = "";
let chain = Promise.resolve();

// 한 줄 대기열 — 실패는 로그만 남기고 undefined(다음 일은 한다)
const serial = (label, fn) => {
  const run = chain.then(fn).catch((e) => { console.error(`음성채널 오류 (${label}):`, e?.message || e); return undefined; });
  chain = run;
  return run;
};

const S = () => ({ ...getSettings(), ...vc });
const isOn = () => S().voiceRoomOn === true;
const hubs = () => hubsOf(S());
const hubOf = (id) => hubs().find((h) => h.hubId === id) || null;
// 옛 문서(hubId 없음)는 첫 만들기 채널 것으로 본다
const hubOfRoom = (room) => hubOf(room?.hubId) || (room?.hubId ? null : hubs()[0] || null);
const baseOfRoom = (room) => hubOfRoom(room)?.baseName || BASE_NAME;
const deleteDelayMs = () => Math.min(600, Math.max(0, Math.floor(Number(S().voiceRoomDeleteDelaySec) || 0))) * 1000;
const bannedWords = () => (Array.isArray(S().voiceRoomBannedWords) ? S().voiceRoomBannedWords : []);
const chOf = (id) => guildRef?.channels?.cache?.get(id) || null;

// 그 채널에 있는 사람(봇 빼고) — 멤버 캐시가 아니라 음성 상태로 센다(멤버가 캐시에 없어도 빈 채널로 보지 않게)
const humanIds = (channelId) =>
  [...(guildRef?.voiceStates?.cache?.values?.() || [])].filter((vs) => vs.channelId === channelId && !vs.member?.user?.bot).map((vs) => vs.id);
const nameOf = (id, room) => guildRef?.members?.cache?.get(id)?.displayName || room?.names?.[id] || "";

// ── 음성채널 제재 ──
async function refreshSanctions() {
  const now = new Date();
  const rows = await Sanction.find({ kind: { $in: VC_KINDS }, liftedAt: null, $or: [{ until: null }, { until: { $gt: now } }] }, { userId: 1, kind: 1, until: 1, reason: 1 }).lean();
  const next = new Map();
  for (const r of rows) {
    const list = next.get(r.userId) || [];
    list.push({ kind: r.kind, until: r.until || null, reason: r.reason || "" });
    next.set(r.userId, list);
  }
  vcSanctions = next;
}
// 살아 있는 그 종류 제재(끝 시각은 지금 기준으로 다시 본다) — 없으면 null
export function vcSanctionOf(userId, kind) {
  const now = Date.now();
  return (vcSanctions.get(userId) || []).find((s) => s.kind === kind && (!s.until || new Date(s.until).getTime() > now)) || null;
}

const BLOCK_TEXT = {
  vcban: { title: "음성채널 생성 제한", desc: "지금은 음성채널을 만들 수 없습니다." },
  vcjoin: { title: "음성채널 입장 제한", desc: "지금은 음성채널에 들어갈 수 없습니다." },
};
// 막기 — 연결을 끊고 기록 · DM(10분에 한 번)
async function block(member, kind, s) {
  await member.voice.disconnect(BLOCK_TEXT[kind].title).catch(() => {});
  const until = s.until ? formatUntil(s.until) : "";
  log(null, kind === "vcban" ? "blocked" : "joinBlocked", { channelId: "", by: "auto", userId: member.id, userName: member.displayName, detail: until ? `${until}까지` : "기간 없음" });
  const key = `${member.id}:${kind}`;
  if (Date.now() - (blockDmAt.get(key) || 0) < BLOCK_DM_GAP_MS) return;
  blockDmAt.set(key, Date.now());
  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(BLOCK_TEXT[kind].title)
    .setDescription(BLOCK_TEXT[kind].desc)
    .addFields({ name: "기간", value: until ? `${until}까지` : "기간 없음", inline: true }, { name: "사유", value: String(s.reason || "없음").slice(0, 1000), inline: true })
    .setFooter({ text: "고급 이글루 운영팀" });
  await dmAndLog(member, { embeds: [embed] }, "voiceRoomBlocked", { until, title: BLOCK_TEXT[kind].title });
}

// 금칙어 이름 시도 — 24시간 안에 voiceRoomWordHits 번이면 자동 생성 금지(이미 금지 중이면 그대로)
async function onBannedName(member) {
  const hits = Math.max(0, Math.floor(Number(S().voiceRoomWordHits) || 0));
  const now = Date.now();
  const list = [...(wordHits.get(member.id) || []).filter((t) => now - t < WORD_WINDOW_MS), now];
  wordHits.set(member.id, list);
  log(null, "bannedName", { channelId: "", by: "auto", userId: member.id, userName: member.displayName, detail: `${list.length}번째` });
  if (!hits || list.length < hits || vcSanctionOf(member.id, "vcban")) return;
  const days = Math.min(365, Math.max(1, Math.floor(Number(S().voiceRoomWordBanDays) || 1)));
  const from = new Date(now);
  const until = new Date(now + days * 86400000);
  const reason = `금칙어 이름 ${list.length}회`;
  await Sanction.create({ userId: member.id, name: member.displayName, kind: "vcban", from, until, reason, by: "자동", discord: { ok: true, code: "", message: "", at: null } });
  wordHits.delete(member.id);
  await refreshSanctions().catch(() => {});
  log(null, "autoBan", { channelId: "", by: "auto", userId: member.id, userName: member.displayName, detail: `${reason} → 생성 금지 ${days}일` });
  console.log(`⛔ 음성채널 자동 생성 금지: ${member.displayName} ${days}일 (${reason})`);
}

function log(room, kind, o = {}) {
  VoiceRoomLog.create({
    channelId: room?.channelId || o.channelId || "", num: room?.num || 0, name: o.name ?? room?.name ?? "",
    kind, by: o.by || "auto", userId: o.userId || "", userName: o.userName || "", detail: o.detail || "",
  }).catch((e) => console.error("음성채널 기록 오류:", e?.message || e));
}

async function save(room, fields) {
  Object.assign(room, fields);
  await VoiceRoom.updateOne({ channelId: room.channelId }, { $set: fields }).catch((e) => console.error("음성채널 저장 오류:", e?.message || e));
}

// 📌 2026-12-05 잠긴 채널은 앞 아이콘 「🔒┆」(운영자 "헤드셋을 빼고") — 이름 바꾸기와 같은 디스코드 제한(10분에 2번)을 쓴다.
//    자리가 없으면 그대로 두고 1분 정리(reconcile) 때 다시 맞춘다. 바꿨으면 true
async function syncLockName(room, ch) {
  const want = nameForLock(ch?.name, !!room.locked);
  if (!want) return false;
  const now = Date.now();
  const before = (room.renames || []).map((d) => new Date(d).getTime()).filter((t) => now - t < RENAME_WINDOW_MS);
  if (renameWaitMs(before, now) > 0) return false;
  await save(room, { renames: [...before, now].map((t) => new Date(t)) });
  try {
    await ch.setName(want);
  } catch (e) {
    console.error(`음성채널 잠금 아이콘 바꾸기 실패 (${ch.id}):`, e?.message || e);
    await save(room, { renames: before.map((t) => new Date(t)) });
    return false;
  }
  await save(room, { name: want });
  return true;
}

// 📌 조작판 버튼 잠금(지금 방장 권한 · 조작판 금지) — 그린 값을 적어 두고, 1분 정리 때 달라졌으면(아이템 구매 · 만료 · 제재) 다시 그린다
const panelOpts = (room) => ({ panelBlocked: !!vcSanctionOf(room.ownerId, "vcpanel") });
const lastLocks = new Map();
const renderPanel = (room, ch) => { lastLocks.set(room.channelId, panelLocks(room, ch, panelOpts(room))); return panelPayload(room, ch, panelOpts(room)); };

// 조작판 고치기 — 짧은 사이 여러 번이면 한 번만(입장 · 퇴장). 버튼 · 운영진 조치는 now 로 바로. 메시지가 없을 때(10008)만 새로 올린다
function refreshPanel(channelId, now = false) {
  clearTimeout(panelTimers.get(channelId));
  panelTimers.set(channelId, setTimeout(() => {
    panelTimers.delete(channelId);
    const room = rooms.get(channelId);
    const ch = chOf(channelId);
    if (!room || !ch) return;
    (async () => {
      if (!room.panelMessageId) return postPanel(room, ch);
      const msg = await ch.messages.fetch(room.panelMessageId).catch((e) => (e?.code === UNKNOWN_MESSAGE ? null : undefined));
      if (msg) await msg.edit(renderPanel(room, ch));
      else if (msg === null) await postPanel(room, ch);
    })().catch((e) => console.error(`음성채널 조작판 고치기 오류 (${channelId}):`, e?.message || e));
  }, now ? 0 : PANEL_DEBOUNCE_MS));
}

async function postPanel(room, ch) {
  const msg = await ch.send(renderPanel(room, ch));
  await save(room, { panelMessageId: msg.id });
}

// 카테고리 권한 → 덮어쓰기 꼴
const baseOverwrites = (ch) =>
  [...(ch?.parent?.permissionOverwrites?.cache?.values?.() || [])].map((o) => ({ id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield }));

// 📌 2026-11-15 운영자 "음성 채널 생성 시 음성 채팅은 못 치게" — 채널 채팅은 관리자 역할만(chatOff). 만들 때 · 잠금 숨김을 다시 걸 때 · 넘겨받을 때 늘 붙인다
const adminRoleIds = () => [...guildRef.roles.cache.values()].filter((r) => r.id !== guildRef.id && r.permissions.has(PermissionFlagsBits.Administrator)).map((r) => r.id);
const noChat = (list) => chatOff(list, { everyoneId: guildRef.id, adminRoleIds: adminRoleIds() });

// 📌 2026-12-05 운영자 "어미 펭귄은 왜 채널 보기가 가능?" — 예전엔 「멤버 이동」 권한 역할을 모두 통과시켜 어미 펭귄도 숨긴 채널이 보였다.
//    이제 잠금 · 숨김을 지나가는 역할은 관리자 권한 역할 + 대장 펭귄 · 관리 펭귄만.
//    📌 2026-12-13 운영자 "서버 부스터, 서포터즈는 왜 방 가려도 볼 수 있어?" → "둘 다 막기" — 서포터즈 · 서버 부스터는 숨김 · 잠금 통과에서 뺌
//    (서포터즈가 조작판 네 권한을 아이템 없이 쓰는 건 voiceRoomPanel.js STAFF_ROLE_IDS 로 따로, 그대로)
const KEEP_ROLE_IDS = ["1066677214977986590", "1067502985057407056"];

// 잠금 · 숨김 적용 — 위 역할 · 관리자 역할 · 지금 채널 사람 · 방장 · 방장이 추가한 사람(allowed)은 그대로 들어온다(채팅은 늘 막힘)
async function applyAccess(room, ch) {
  const keepRoleIds = [...guildRef.roles.cache.values()]
    .filter((r) => r.id !== guildRef.id && (r.permissions.has(PermissionFlagsBits.Administrator) || KEEP_ROLE_IDS.includes(r.id)))
    .map((r) => r.id);
  const keepUserIds = [...new Set([...humanIds(ch.id), room.ownerId, ...(room.allowed || [])].filter(Boolean))];
  const list = noChat(accessOverwrites(baseOverwrites(ch), { locked: room.locked, hidden: room.hidden, everyoneId: guildRef.id, keepRoleIds, keepUserIds }));
  await ch.permissionOverwrites.set(list.map((o) => ({ id: o.id, type: o.type, allow: o.allow, deny: o.deny })));
}

// 📌 2026-12-24 멤버 추가(조작판) — picked: [{ id, name }]. 잠김 · 숨김이면 바뀐 사람의 권한 줄만 고치고(먼저), 열려 있으면 명단만 적어 두어 잠글 때 쓴다.
//    뺀 사람이 채널 안에 있으면 그대로 있고, 나가면 다시 못 들어온다
async function setMembers(room, ch, picked, by) {
  const diff = memberDiff(room.allowed, picked.map((m) => m.id), room.ownerId);
  if (!diff.added.length && !diff.removed.length) return diff;
  if (room.locked || room.hidden) {
    const cur = [...ch.permissionOverwrites.cache.values()].map((o) => ({ id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield }));
    const list = grantUsers(revokeUsers(cur, baseOverwrites(ch), diff.removed), diff.added);
    await ch.permissionOverwrites.set(list.map((o) => ({ id: o.id, type: o.type, allow: o.allow, deny: o.deny })));
  }
  await save(room, { allowed: diff.list });
  const label = (id) => picked.find((m) => m.id === id)?.name || nameOf(id, room) || id;
  const who = { by: "owner", userId: by?.id || "", userName: by?.displayName || "" };
  if (diff.added.length) log(room, "memberAdd", { ...who, detail: diff.added.map(label).join(", ") });
  if (diff.removed.length) log(room, "memberRemove", { ...who, detail: diff.removed.map(label).join(", ") });
  return diff;
}

const voiceIn = (parentId) => [...guildRef.channels.cache.values()].filter((c) => c.parentId === parentId && c.type === ChannelType.GuildVoice);
const isHubId = (id) => hubs().some((h) => h.hubId === id);
// 이 만들기 채널의 기본 이름에서 읽은 번호 — 첫 만들기 채널은 옛 TempVoice 이름(「VOICE #n」)도
const numOfName = (name, hub, first) => parseRoomNumber(name, hub.baseName) ?? (first ? parseRoomNumber(name, BASE_NAME) : null);

// 쓰는 번호(그 만들기 채널) = 그 채널 방 번호 + 카테고리 안 그 이름 꼴 채널 번호(아직 넘겨받지 않은 옛 방 · TempVoice 가 막 만든 방과 겹치지 않게)
function usedNumbers(hub, parentId) {
  const first = hubs()[0]?.hubId === hub.hubId;
  const used = [...rooms.values()].filter((r) => hubOfRoom(r)?.hubId === hub.hubId).map((r) => r.num);
  if (parentId) for (const c of voiceIn(parentId)) { if (rooms.has(c.id)) continue; const n = numOfName(c.name, hub, first); if (n != null) used.push(n); }
  return used;
}

// 카테고리 안 자리 다시 세우기(만들기 채널마다 그 아래 번호 순)
async function arrange(parentId) {
  if (!guildRef || !parentId) return;
  const chs = voiceIn(parentId);
  const info = {};
  for (const c of chs) { const r = rooms.get(c.id); if (r) info[c.id] = { hub: hubOfRoom(r)?.hubId || r.hubId || "", num: r.num }; }
  const moves = layoutHubs(chs.map((c) => ({ id: c.id, position: c.rawPosition })), info);
  if (moves.length) await guildRef.channels.setPositions(moves.map((m) => ({ channel: m.id, position: m.position })));
}

const CLOSE_TEXT = { empty: "빈 채널", admin: "운영진이 닫음", gone: "채널이 지워짐" };

// 채널 닫기 — reason empty 는 지우기 직전에 다시 비었는지 본다. 채널을 먼저 지우고 문서를 지운다(지우기가 실패하면 문서를 남겨 다음 정리에). 닫았으면 true
async function removeRoom(channelId, { deleteChannel, reason, by = "auto", userId = "", userName = "" }) {
  const room = rooms.get(channelId);
  clearTimeout(emptyTimers.get(channelId));
  emptyTimers.delete(channelId);
  if (deleteChannel) {
    const ch = chOf(channelId);
    if (ch) {
      if (reason === "empty" && humanIds(channelId).length) return false;
      try {
        await ch.delete(`음성채널 — ${CLOSE_TEXT[reason] || "닫음"}`);
      } catch (e) {
        if (e?.code !== UNKNOWN_CHANNEL) { console.error(`음성채널 지우기 오류 (${channelId}):`, e?.message || e); return false; }
      }
    }
  }
  rooms.delete(channelId);
  clearTimeout(panelTimers.get(channelId));
  panelTimers.delete(channelId);
  await VoiceRoom.deleteOne({ channelId }).catch(() => {});
  if (room) log(room, "close", { by, userId, userName, detail: CLOSE_TEXT[reason] || "" });
  return true;
}

// 빈 채널 — 지우기 대기(0 이면 바로). 그 사이 누가 들어오면 onJoin 이 대기를 지운다
async function onEmpty(channelId) {
  const wait = deleteDelayMs();
  if (!wait) { await removeRoom(channelId, { deleteChannel: true, reason: "empty" }); return; }
  if (emptyTimers.has(channelId)) return;
  emptyTimers.set(channelId, setTimeout(() => {
    emptyTimers.delete(channelId);
    serial("빈 채널 지우기", async () => { if (rooms.has(channelId) && !humanIds(channelId).length) await removeRoom(channelId, { deleteChannel: true, reason: "empty" }); });
  }, wait));
}

// 방장이 될 수 있는 사람 — 생성 금지(vcban) 빼고. 아무도 없으면 ""
const noOwner = (id) => !!vcSanctionOf(id, "vcban");
const eligible = (ids) => ids.filter((id) => !noOwner(id));
const pickOwner = (joined, here, exclude) => nextOwner(joined, eligible(here), exclude) || "";

// 만들기 채널에 들어온 사람 → 채널 만들기(금지 중이면 막기 · 이미 방장인 채널이 있으면 그리로)
async function createRoomFor(member, hub) {
  const hubCh = chOf(hub.hubId);
  if (!hubCh || hubCh.type !== ChannelType.GuildVoice || member.voice?.channelId !== hubCh.id) return;
  const sj = vcSanctionOf(member.id, "vcjoin");
  if (sj) { await block(member, "vcjoin", sj); return; }
  const sb = vcSanctionOf(member.id, "vcban");
  if (sb) { await block(member, "vcban", sb); return; }
  for (const r of rooms.values()) {
    const own = r.ownerId === member.id ? chOf(r.channelId) : null;
    if (own) { await member.voice.setChannel(own).catch(() => {}); return; }
  }
  const num = pickNumber(usedNumbers(hub, hubCh.parentId));
  const ch = await guildRef.channels.create({
    name: roomName(num, "", hub.baseName),
    type: ChannelType.GuildVoice,
    parent: hubCh.parentId || null,
    permissionOverwrites: noChat(baseOverwrites(hubCh)).map((o) => ({ id: o.id, type: o.type, allow: o.allow, deny: o.deny })),
    bitrate: guildRef.maximumBitrate,
    userLimit: hub.limit,
    reason: `음성채널 — ${member.displayName}`,
  });
  const ownerId = member.id; // 생성 금지인 사람은 위에서 막혀 여기까지 오지 않는다
  const room = {
    channelId: ch.id, guildId: guildRef.id, hubId: hub.hubId, num, ownerId, panelMessageId: "", locked: false, hidden: false, allowed: [], renames: [],
    joined: { [member.id]: Date.now() }, name: ch.name, ownerName: ownerId ? member.displayName : "", names: { [member.id]: member.displayName }, limit: hub.limit, createdAt: new Date(),
  };
  rooms.set(ch.id, room);
  await VoiceRoom.create(room);
  log(room, "create", { by: "owner", userId: member.id, userName: member.displayName });
  console.log(`🎧 음성채널: ${member.displayName} → ${ch.name}`);
  const moved = await member.voice.setChannel(ch).then(() => true, () => false);
  if (!moved && !humanIds(ch.id).length) { await removeRoom(ch.id, { deleteChannel: true, reason: "empty" }); return; }
  await arrange(hubCh.parentId).catch((e) => console.error("음성채널 자리 오류:", e?.message || e));
  await postPanel(room, ch).catch((e) => console.error("음성채널 조작판 오류:", e?.message || e));
}

async function onLeave(channelId, userId) {
  const room = rooms.get(channelId);
  if (!room) return;
  if (!chOf(channelId)) {
    if ((await confirmGone(channelId)) === null) await removeRoom(channelId, { deleteChannel: false, reason: "gone" });
    return;
  }
  const here = humanIds(channelId);
  const back = here.includes(userId); // 처리 전에 다시 들어왔다
  const joined = { ...(room.joined || {}) };
  const names = { ...(room.names || {}) };
  if (!back) { delete joined[userId]; delete names[userId]; }
  if (!here.length) { await save(room, { joined, names }); await onEmpty(channelId); return; }
  const fields = { joined, names };
  if (!here.includes(room.ownerId) || !room.ownerId) {
    const to = pickOwner(joined, here, room.ownerId);
    if (to !== room.ownerId) {
      const toName = nameOf(to, room);
      log(room, "owner", { by: "auto", userId: to, userName: toName, detail: `${room.ownerName || "-"} → ${toName || "-"}` });
      Object.assign(fields, { ownerId: to, ownerName: toName });
    }
  }
  await save(room, fields);
  refreshPanel(channelId);
}

async function onJoin(channelId, member) {
  const room = rooms.get(channelId);
  if (!room) return;
  // 입장 금지 — 봇 채널에 들어오면 끊는다
  const sj = vcSanctionOf(member.id, "vcjoin");
  if (sj) { await block(member, "vcjoin", sj); return; }
  clearTimeout(emptyTimers.get(channelId));
  emptyTimers.delete(channelId);
  const fields = {};
  if (!room.joined?.[member.id]) fields.joined = { ...(room.joined || {}), [member.id]: Date.now() };
  if (room.names?.[member.id] !== member.displayName) fields.names = { ...(room.names || {}), [member.id]: member.displayName };
  // 방장이 없는 채널(생성 금지인 사람만 남았던 채널)이면 들어온 사람이 될 수 있으면 방장
  if (!room.ownerId && !noOwner(member.id)) {
    Object.assign(fields, { ownerId: member.id, ownerName: member.displayName });
    log(room, "owner", { by: "auto", userId: member.id, userName: member.displayName, detail: `- → ${member.displayName}` });
  }
  if (Object.keys(fields).length) await save(room, fields);
  refreshPanel(channelId);
}

// 캐시에 없는 채널 — 디스코드에 물어 없으면 null, 묻지 못하면 undefined(그대로 둔다)
async function confirmGone(channelId) {
  return guildRef.channels.fetch(channelId).then((c) => c || null, (e) => (e?.code === UNKNOWN_CHANNEL ? null : undefined));
}

// 문서와 디스코드 맞추기 — 없는 채널 문서 지우기 · 빈 채널 지우기 · 방장 · 들어온 사람 · 이름 · 인원 맞추기 · 조작판 없으면 올리기
//    서버를 못 읽는 동안(장애)은 아무것도 하지 않는다
async function reconcile() {
  if (!guildRef?.available) return;
  for (const room of [...rooms.values()]) {
    const ch = chOf(room.channelId);
    if (!ch) {
      if ((await confirmGone(room.channelId)) === null) await removeRoom(room.channelId, { deleteChannel: false, reason: "gone" });
      continue;
    }
    const here = humanIds(ch.id);
    if (!here.length) { await onEmpty(ch.id); continue; }
    if (await syncLockName(room, ch)) refreshPanel(ch.id, true); // 잠금과 앞 아이콘이 어긋나 있으면(이름 제한으로 미뤘던 것 · 운영진 풀기)
    const now = Date.now();
    const joined = Object.fromEntries(here.map((id) => [id, Number(room.joined?.[id]) || now]));
    const names = Object.fromEntries(here.map((id) => [id, nameOf(id, room)]));
    const fields = {};
    if (Object.keys(joined).sort().join() !== Object.keys(room.joined || {}).sort().join()) Object.assign(fields, { joined, names });
    if (ch.name !== room.name) fields.name = ch.name;
    if ((Number(ch.userLimit) || 0) !== (Number(room.limit) || 0)) fields.limit = Number(ch.userLimit) || 0;
    // 방장이 없거나 나갔거나 생성 금지가 걸렸으면 다시 고른다
    if (!room.ownerId || !here.includes(room.ownerId) || noOwner(room.ownerId)) {
      const to = pickOwner(joined, here, noOwner(room.ownerId) ? room.ownerId : undefined);
      if (to !== room.ownerId) {
        Object.assign(fields, { ownerId: to, ownerName: nameOf(to, room) });
        log(room, "owner", { by: "auto", userId: to, userName: fields.ownerName, detail: `${room.ownerName || "-"} → ${fields.ownerName || "-"}` });
      }
    }
    if (Object.keys(fields).length) { await save(room, fields); refreshPanel(ch.id, true); }
    else if (room.panelMessageId && panelLocks(room, ch, panelOpts(room)) !== lastLocks.get(ch.id)) refreshPanel(ch.id, true); // 권한 바뀜(봇 재시작 뒤 첫 정리도 한 번 — 옛 조작판을 새 모양으로)
    if (!room.panelMessageId) await postPanel(room, ch).catch(() => {});
  }
}

// 켜져 있을 때 — 옛 기본 이름 채널 넘겨받기(빈 것은 지움) · 자리 세우기
async function adopt() {
  if (!isOn() || !guildRef?.available) return;
  const list = hubs();
  for (const [i, hub] of list.entries()) {
    const hubCh = chOf(hub.hubId);
    if (!hubCh || hubCh.type !== ChannelType.GuildVoice) continue;
    for (const c of voiceIn(hubCh.parentId)) {
      if (isHubId(c.id) || rooms.has(c.id)) continue;
      const num = numOfName(c.name, hub, i === 0);
      if (num == null) continue;
      const here = humanIds(c.id);
      if (!here.length) { await c.delete("음성채널 — 넘겨받은 빈 채널").catch(() => {}); continue; }
      if ([...rooms.values()].some((r) => hubOfRoom(r)?.hubId === hub.hubId && r.num === num)) continue; // 같은 번호가 이미 있으면 그대로(비면 다음 정리에 지운다)
      const now = Date.now();
      const joined = Object.fromEntries(here.map((id) => [id, now]));
      const ownerId = pickOwner(joined, here);
      const room = {
        channelId: c.id, guildId: guildRef.id, hubId: hub.hubId, num, ownerId, panelMessageId: "", locked: false, hidden: false, allowed: [], renames: [], joined,
        name: c.name, ownerName: nameOf(ownerId), names: Object.fromEntries(here.map((id) => [id, nameOf(id)])), limit: Number(c.userLimit) || 0, createdAt: new Date(),
      };
      try { await VoiceRoom.create(room); } catch (e) { console.error(`음성채널 넘겨받기 오류 (${c.id}):`, e?.message || e); continue; }
      rooms.set(c.id, room);
      await applyAccess(room, c).catch((e) => console.error(`음성채널 넘겨받기 권한 오류 (${c.id}):`, e?.message || e)); // 카테고리 권한 + 채팅 막기(TempVoice 방장 권한은 걷힌다)
      log(room, "create", { by: "auto", userId: ownerId, userName: room.ownerName, detail: "넘겨받음" });
      await postPanel(room, c).catch(() => {});
      console.log(`🎧 음성채널 넘겨받음: ${c.name}`);
    }
    await arrange(hubCh.parentId).catch((e) => console.error("음성채널 자리 오류:", e?.message || e));
  }
}

// 만들기 채널에 앉아 있는 사람 다시 처리(만들기가 실패했거나 봇이 꺼져 있던 사이 들어온 사람)
async function sweepHubs() {
  if (!isOn() || !guildRef?.available) return;
  for (const hub of hubs()) {
    for (const vs of [...guildRef.voiceStates.cache.values()]) {
      if (vs.channelId !== hub.hubId || !vs.member || vs.member.user?.bot) continue;
      await createRoomFor(vs.member, hub).catch((e) => console.error("음성채널 만들기 오류:", e?.message || e));
    }
  }
}

// ── 운영진 조치(VoiceRoomAction) ──
async function runAction(a) {
  const room = rooms.get(a.channelId);
  const ch = room ? chOf(a.channelId) : null;
  let ok = false;
  let message = "";
  if (!room || !ch) message = "이미 닫힌 채널입니다.";
  else if (a.action === "open") {
    if (!room.locked && !room.hidden) { ok = true; message = "잠금과 숨김이 없습니다."; }
    else {
      const was = { locked: room.locked, hidden: room.hidden };
      await applyAccess({ ...room, locked: false, hidden: false }, ch);
      await save(room, { locked: false, hidden: false });
      if (was.locked) log(room, "unlock", { by: "admin", userName: a.by });
      if (was.hidden) log(room, "unhide", { by: "admin", userName: a.by });
      if (was.locked) await syncLockName(room, ch);
      refreshPanel(ch.id, true);
      ok = true; message = "잠금과 숨김을 풀었습니다.";
    }
  } else if (a.action === "resetName") {
    const target = roomName(room.num, "", baseOfRoom(room), !!room.locked);
    if (ch.name === target) { ok = true; message = "이미 기본 이름입니다."; }
    else {
      const now = Date.now();
      const times = (room.renames || []).map((d) => new Date(d).getTime());
      const wait = renameWaitMs(times, now);
      if (wait > 0) message = `디스코드 제한으로 ${Math.ceil(wait / 60000)}분 뒤에 바꿀 수 있습니다.`;
      else {
        const old = ch.name;
        await save(room, { renames: [...times.filter((t) => now - t < RENAME_WINDOW_MS), now].map((t) => new Date(t)) });
        await ch.setName(target);
        await save(room, { name: target });
        log(room, "rename", { by: "admin", userName: a.by, detail: `${old} → ${target}`, name: target });
        refreshPanel(ch.id, true);
        ok = true; message = "이름을 되돌렸습니다.";
      }
    }
  } else if (a.action === "owner") {
    const to = String(a.value || "");
    if (!humanIds(ch.id).includes(to)) message = "채널에 있는 사람만 방장이 될 수 있습니다.";
    else if (noOwner(to)) message = "생성 금지 중인 사람은 방장이 될 수 없습니다.";
    else if (to === room.ownerId) { ok = true; message = "이미 방장입니다."; }
    else {
      const toName = nameOf(to, room);
      log(room, "owner", { by: "admin", userName: a.by, detail: `${room.ownerName || "-"} → ${toName || "-"}` });
      await save(room, { ownerId: to, ownerName: toName });
      refreshPanel(ch.id, true);
      ok = true; message = "방장을 바꿨습니다.";
    }
  } else if (a.action === "limit") {
    const n = parseLimit(a.value);
    if (n == null) message = "인원은 0~99로 입력해 주세요.";
    else {
      await ch.setUserLimit(n);
      await save(room, { limit: n });
      log(room, "limit", { by: "admin", userName: a.by, detail: n ? `${n}명` : "제한 없음" });
      refreshPanel(ch.id, true);
      ok = true; message = n ? `인원을 ${n}명으로 바꿨습니다.` : "인원 제한을 풀었습니다.";
    }
  } else if (a.action === "close") {
    ok = await removeRoom(a.channelId, { deleteChannel: true, reason: "admin", by: "admin", userName: a.by });
    message = ok ? "채널을 닫았습니다." : "채널을 닫지 못했습니다.";
  } else message = "알 수 없는 조치입니다.";
  await VoiceRoomAction.updateOne({ _id: a._id }, { $set: { doneAt: new Date(), ok, message } }).catch(() => {});
}

async function pollActions() {
  if (!loaded || !guildRef?.available) return;
  const list = await VoiceRoomAction.find({ doneAt: null }).sort({ createdAt: 1 }).limit(10).lean().catch(() => []);
  for (const a of list) {
    const key = String(a._id);
    if (actionsBusy.has(key)) continue;
    actionsBusy.add(key);
    serial("운영진 조치", async () => {
      try { await runAction(a); } catch (e) {
        await VoiceRoomAction.updateOne({ _id: a._id }, { $set: { doneAt: new Date(), ok: false, message: "처리하지 못했습니다." } }).catch(() => {});
        throw e;
      } finally { actionsBusy.delete(key); }
    });
  }
}

// ── 📌 설정 바로 읽기 · 상태 신호(관리 › 음성채널 「봇 연결됨 · 반영됨」) ──
const VC_FIELDS = { voiceRoomOn: 1, voiceRoomHubId: 1, voiceRoomHubs: 1, voiceRoomBaseName: 1, voiceRoomDefaultLimit: 1, voiceRoomBannedWords: 1,
  voiceRoomDeleteDelaySec: 1, voiceRoomWordHits: 1, voiceRoomWordBanDays: 1, voiceRoomWarnHits: 1, voiceRoomWarnBanDays: 1, updatedAt: 1 };
async function refreshVcSettings() {
  const doc = await BotSetting.findOne({ key: "main" }, VC_FIELDS).lean();
  if (!doc) return;
  const { _id, ...rest } = doc;
  vc = rest;
  const key = JSON.stringify({ on: vc.voiceRoomOn === true, hubs: hubs() });
  if (key === vcKey) return;
  const first = !vcKey;
  vcKey = key;
  if (first) return;
  // 켜짐 · 만들기 채널이 바뀌었다 — 바로 넘겨받기 · 앉아 있는 사람 처리 · 자리
  console.log(`⚙️ 음성채널 설정 바뀜 — ${isOn() ? "켜짐" : "꺼짐"} · 만들기 채널 ${hubs().length}개`);
  wasOn = isOn();
  serial("설정 바뀜", async () => { await adopt(); await sweepHubs(); });
}
async function writeStatus() {
  if (!guildRef) return;
  const list = hubs().map((h) => { const c = chOf(h.hubId); return { hubId: h.hubId, name: c?.name || "", found: !!c && c.type === ChannelType.GuildVoice }; });
  await VoiceRoomStatus.updateOne(
    { _id: "main" },
    { $set: { beatAt: new Date(), settingsAt: vc.updatedAt || null, on: isOn(), hubs: list, rooms: rooms.size } },
    { upsert: true },
  );
}
const tick10 = () => refreshVcSettings().catch((e) => console.error("음성채널 설정 읽기 오류:", e?.message || e)).then(() => writeStatus()).catch(() => {});

async function loadRooms() {
  const docs = await VoiceRoom.find({}).lean();
  rooms.clear();
  for (const d of docs) rooms.set(d.channelId, { ...d, joined: d.joined || {}, names: d.names || {}, allowed: d.allowed || [], renames: d.renames || [] });
  loaded = true;
}

export async function startVoiceRooms(client) {
  guildRef = client.guilds.cache.get(config.guildId) || null;
  if (!guildRef) { console.error("음성채널: 서버를 찾지 못해 끕니다"); return; }
  await Promise.all([
    loadRooms().catch((e) => console.error("음성채널 문서 읽기 오류 — 1분 뒤 다시:", e?.message || e)),
    refreshSanctions().catch((e) => console.error("음성채널 제재 읽기 오류:", e?.message || e)),
    refreshVcSettings().catch((e) => console.error("음성채널 설정 읽기 오류:", e?.message || e)),
  ]);

  // 📌 채널 이름 · 인원이 바뀌면(조작판 · 디스코드에서 직접) 그 자리에서 문서 · 조작판을 맞춘다 — 관리 화면 목록이 1분 정리를 기다리지 않게
  client.on(Events.ChannelUpdate, (o, n) => {
    const room = rooms.get(n?.id);
    if (!room) return;
    const fields = {};
    if (n.name !== room.name) fields.name = n.name;
    if ((Number(n.userLimit) || 0) !== (Number(room.limit) || 0)) fields.limit = Number(n.userLimit) || 0;
    if (!Object.keys(fields).length) return;
    save(room, fields).then(() => refreshPanel(n.id, true)).catch(() => {});
  });

  client.on(Events.VoiceStateUpdate, (o, n) => {
    if (!loaded || o.channelId === n.channelId) return;
    const member = n.member || o.member;
    if (!member || member.user?.bot) return;
    const from = o.channelId, to = n.channelId;
    const toHub = to ? hubOf(to) : null;
    if (!(from && rooms.has(from)) && !(to && (rooms.has(to) || toHub))) return;
    serial("입장 퇴장", async () => {
      if (from) await onLeave(from, member.id);
      if (toHub && isOn()) await createRoomFor(member, toHub);
      else if (to) await onJoin(to, member);
    });
  });
  client.on(Events.InteractionCreate, (i) => {
    if (!(i.isButton?.() || i.isModalSubmit?.() || i.isStringSelectMenu?.() || i.isUserSelectMenu?.())) return;
    if (!String(i.customId || "").startsWith("vr:")) return;
    handlePanelInteraction(i, {
      getRoom: (id) => rooms.get(id), save, refresh: refreshPanel, applyAccess, serial, log, syncLockName, setMembers,
      naming: (room) => ({ base: baseOfRoom(room), banned: bannedWords() }),
      sanctionOf: vcSanctionOf,
      onBannedName: (member) => serial("금칙어 시도", () => onBannedName(member)),
    }).catch(() => {});
  });

  wasOn = isOn();
  serial("시작 정리", async () => {
    if (!loaded) return;
    await reconcile();
    // 📌 잠기거나 숨긴 채널은 켜질 때 한 번 지금 규칙으로 권한을 다시 맞춘다(통과 역할 목록이 바뀌어도 남지 않게)
    for (const room of [...rooms.values()]) {
      const ch = chOf(room.channelId);
      if (ch && (room.locked || room.hidden)) await applyAccess(room, ch).catch((e) => console.error(`음성채널 권한 다시 맞추기 오류 (${ch.id}):`, e?.message || e));
    }
    await adopt();
    await sweepHubs();
  });
  setInterval(() => {
    const on = isOn();
    const turnedOn = on && !wasOn;
    wasOn = on;
    serial("주기 정리", async () => {
      if (!loaded) await loadRooms();
      await reconcile();
      if (turnedOn) await adopt();
      await sweepHubs();
    });
  }, LOOP_MS);
  setInterval(() => { pollActions().catch(() => {}); }, ACTION_MS);
  setInterval(() => { refreshSanctions().catch((e) => console.error("음성채널 제재 읽기 오류:", e?.message || e)); }, SANCTION_MS);
  setInterval(tick10, SETTINGS_MS);
  tick10();
  console.log(`✅ 음성채널 — ${isOn() ? "켜짐" : "꺼짐"} · 만들기 채널 ${hubs().length}개 · 저장된 채널 ${rooms.size}개`);
}
