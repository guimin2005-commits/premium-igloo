// 음성채널 「멤버 추가」 시험 — node scripts/test-voice-room-members.mjs
//   logic.js 명단 비교 · 권한 줄 넣고 빼기, voiceRoomPanel.js 버튼 잠금 · 고르기(가짜 상호작용 — 디스코드 · DB 없이)
import assert from "node:assert/strict";
import { memberDiff, grantUsers, revokeUsers, accessOverwrites, VIEW, CONNECT, SEND } from "../bot/src/voiceRooms/logic.js";
// 봇 설정 파일이 환경변수를 요구한다 — 가짜 값(연결하지 않는다). 먼저 넣어야 해서 동적 import
for (const k of ["DISCORD_BOT_TOKEN", "DISCORD_GUILD_ID", "MONGODB_URI"]) process.env[k] = "test";
const { panelLocks, panelPayload, handlePanelInteraction } = await import("../bot/src/features/voiceRoomPanel.js");

let n = 0;
const ok = async (name, fn) => { await fn(); n++; console.log("  ✓", name); };
const line = (list, id) => list.find((x) => x.id === id);

await ok("명단 비교 — 추가 · 뺌, 방장은 건드리지 않는다", () => {
  assert.deepEqual(memberDiff(["a", "b"], ["b", "c"], "me"), { list: ["b", "c"], added: ["c"], removed: ["a"] });
  assert.deepEqual(memberDiff([], ["me", "a", "a"], "me"), { list: ["a"], added: ["a"], removed: [] });
  // 명단에 있던 사람이 방장이 됐다 — 메뉴에 안 보여도 명단에서 빠지지 않는다
  assert.deepEqual(memberDiff(["me", "a"], ["a"], "me"), { list: ["a", "me"], added: [], removed: [] });
  assert.deepEqual(memberDiff(undefined, [], "me"), { list: [], added: [], removed: [] });
});

await ok("권한 줄 넣기 — 보기 · 들어오기는 열고 채팅은 막는다, 다른 사람 줄은 그대로", () => {
  const cur = accessOverwrites([], { locked: true, everyoneId: "all", keepRoleIds: [], keepUserIds: ["left"] });
  const out = grantUsers(cur, ["a"]);
  assert.deepEqual(line(out, "a"), { id: "a", type: 1, allow: VIEW | CONNECT, deny: SEND });
  assert.deepEqual(line(out, "left"), line(cur, "left"));
  assert.deepEqual(line(out, "all"), line(cur, "all"));
  // 막는 줄이 있던 사람
  const b = line(grantUsers([{ id: "b", type: 1, allow: SEND, deny: CONNECT }], ["b"]), "b");
  assert.equal(b.deny & CONNECT, 0n);
  assert.equal(b.allow & SEND, 0n);
});

await ok("권한 줄 빼기 — 그 사람만, 카테고리에 있던 줄은 원래대로", () => {
  const cur = grantUsers([{ id: "a", type: 0, allow: 0n, deny: 0n }], ["a", "b", "c"]);
  const out = revokeUsers(cur, [{ id: "b", type: 1, allow: SEND, deny: CONNECT }], ["a", "b"]);
  assert.ok(out.some((x) => x.id === "a" && x.type === 0)); // 같은 번호의 역할 줄은 남는다
  assert.ok(!out.some((x) => x.id === "a" && x.type === 1));
  assert.deepEqual(out.find((x) => x.id === "b"), { id: "b", type: 1, allow: 0n, deny: CONNECT | SEND });
  assert.ok(out.some((x) => x.id === "c" && x.type === 1));
});

// ── 조작판 ──
const STAFF = "1066677214977986590";
const person = (id, staff = false, bot = false) => ({ id, displayName: `이름${id}`, user: { id, bot }, roles: { cache: new Map(staff ? [[STAFF, {}]] : []) } });
const setup = ({ staff = true, room = {} } = {}) => {
  const me = person("1", staff);
  const guild = { members: { cache: new Map([["1", me]]) }, channels: { cache: new Map() } };
  const ch = { id: "ch", name: "🎧┆VOICE #1", userLimit: 0, guild, members: new Map([["1", me]]) };
  guild.channels.cache.set("ch", ch);
  const r = { channelId: "ch", num: 1, ownerId: "1", locked: false, hidden: false, allowed: [], ...room };
  const calls = [];
  const ctx = { getRoom: (id) => (id === "ch" ? r : null), sanctionOf: () => null, serial: async (_, fn) => fn(), refresh: () => {},
    setMembers: async (_r, _c, picked, by) => { calls.push({ picked, by }); return { list: picked.map((m) => m.id), added: picked, removed: [] }; } };
  const said = [];
  const act = (customId, userId, extra = {}) => ({ customId, channelId: "ch", guild, user: { id: userId }, member: userId === "1" ? me : person(userId),
    isButton: () => false, isModalSubmit: () => false, isStringSelectMenu: () => false, isUserSelectMenu: () => false,
    reply: async (b) => said.push(b), followUp: async (b) => said.push(b), deferUpdate: async function () { this.deferred = true; }, editReply: async (b) => said.push(b), update: async (b) => said.push(b), ...extra });
  return { ch, r, ctx, calls, said, act };
};
const button = (p, id) => p.components.flatMap((x) => x.toJSON().components).find((x) => x.custom_id === id);

await ok("버튼 — 잠금 · 숨김 권한이 하나도 없으면 잠겨 보인다", () => {
  const a = setup(), b = setup({ staff: false });
  assert.equal(button(panelPayload(a.r, a.ch), "vr:add").label, "멤버 추가");
  assert.equal(button(panelPayload(a.r, a.ch), "vr:add").disabled, false);
  assert.equal(button(panelPayload(b.r, b.ch), "vr:add").disabled, true);
  assert.ok(panelLocks(b.r, b.ch).split(",").includes("add"));
  assert.equal(button(panelPayload(a.r, a.ch, { panelBlocked: true }), "vr:add").disabled, true);
});

await ok("버튼을 누르면 지금 명단이 골라진 채로 뜬다", async () => {
  const s = setup({ room: { allowed: ["7", "1"] } });
  await handlePanelInteraction(s.act("vr:add", "1", { isButton: () => true }), s.ctx);
  const menu = s.said[0].components[0].toJSON().components[0];
  assert.equal(menu.type, 5);
  assert.equal(menu.min_values, 0);
  assert.equal(menu.max_values, 25);
  assert.deepEqual(menu.default_values.map((x) => x.id), ["7"]);
});

await ok("고르면 봇을 빼고 넘긴다", async () => {
  const s = setup();
  await handlePanelInteraction(s.act("vr:s:add:ch", "1", { isUserSelectMenu: () => true, members: new Map([["7", person("7")], ["8", person("8", false, true)]]), users: new Map([["7", { id: "7", bot: false }], ["8", { id: "8", bot: true }]]) }), s.ctx);
  assert.deepEqual(s.calls[0].picked.map((x) => x.id), ["7"]);
  assert.match(s.said[0].content, /1명/);
});

await ok("방장이 아니거나 권한이 없으면 명단을 못 바꾼다", async () => {
  const a = setup(), b = setup({ staff: false });
  const pick = { isUserSelectMenu: () => true, members: new Map([["7", person("7")]]), users: new Map([["7", { id: "7", bot: false }]]) };
  await handlePanelInteraction(a.act("vr:s:add:ch", "9", pick), a.ctx);
  await handlePanelInteraction(b.act("vr:s:add:ch", "1", pick), b.ctx);
  assert.equal(a.calls.length + b.calls.length, 0);
  assert.match(a.said[0].content, /방장만/);
  assert.match(b.said[0].content, /권한이 없어요/);
});

console.log(`음성채널 멤버 추가 ${n}개 통과`);
process.exit(0);
