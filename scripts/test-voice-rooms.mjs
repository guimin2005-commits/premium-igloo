// 음성 방 계산 시험 — node scripts/test-voice-rooms.mjs
//   bot/src/voiceRooms/logic.js: 번호 고르기 · 이름 · 번호 읽기 · 이름 정리 · 인원 · 이름 바꾸기 제한 · 방장 넘김 · 자리 · 잠금/숨김 권한
import assert from "node:assert/strict";
import {
  PREFIX, pickNumber, roomName, parseRoomNumber, cleanBody, parseLimit, renameWaitMs, nextOwner, layout, accessOverwrites, VIEW, CONNECT, roomState,
  hubsOf, layoutHubs, chatOff, SEND, LOCK_PREFIX, bodyOfName, nameForLock,
} from "../bot/src/voiceRooms/logic.js";

let n = 0;
const ok = (name, fn) => { fn(); n++; console.log("  ✓", name); };

ok("접두", () => assert.equal(PREFIX, "🎧┆"));

ok("번호 = 빈 가장 작은 수", () => {
  assert.equal(pickNumber([]), 1);
  assert.equal(pickNumber([1, 2, 4]), 3);
  assert.equal(pickNumber([2, 3]), 1);
  assert.equal(pickNumber([3, 1, 2]), 4);
});

ok("이름", () => {
  assert.equal(roomName(3), "🎧┆VOICE #3");
  assert.equal(roomName(3, "롤 듀오"), "🎧┆롤 듀오");
  assert.equal(roomName(3, ""), "🎧┆VOICE #3");
});

ok("번호 읽기는 기본 이름만", () => {
  assert.equal(parseRoomNumber("🎧┆VOICE #12"), 12);
  assert.equal(parseRoomNumber("🎧┆VOICE #0"), null);
  assert.equal(parseRoomNumber("🎧┆롤"), null);
  assert.equal(parseRoomNumber("VOICE #2"), null);
  assert.equal(parseRoomNumber("🎧┆VOICE #2 롤"), null);
});

ok("이름 정리", () => {
  assert.deepEqual(cleanBody("🎧┆🎧┆ 롤  듀오 ", 3), { body: "롤 듀오" });
  assert.deepEqual(cleanBody("  ", 3), { error: "empty" });
  assert.deepEqual(cleanBody("🎧┆", 3), { error: "empty" });
  assert.deepEqual(cleanBody("VOICE #5", 3), { error: "number" });
  assert.deepEqual(cleanBody("VOICE #3", 3), { body: "VOICE #3" });
  assert.deepEqual(cleanBody("voice #3", 3), { body: "voice #3" });
  assert.deepEqual(cleanBody("가".repeat(98), 3), { body: "가".repeat(98) });
  assert.deepEqual(cleanBody("가".repeat(99), 3), { error: "long" });
});

ok("접두 변형 · 남의 번호로 시작", () => {
  assert.deepEqual(cleanBody("🎧️┆ 롤", 3), { body: "롤" });
  assert.deepEqual(cleanBody("🎧 ┆롤", 3), { body: "롤" });
  assert.deepEqual(cleanBody("VOICE #5 방", 3), { error: "number" });
  assert.deepEqual(cleanBody("VOICE ＃5", 3), { error: "number" });
  assert.deepEqual(cleanBody("VOICE #35", 3), { error: "number" });
  assert.deepEqual(cleanBody("VOICE #3 방", 3), { body: "VOICE #3 방" });
});

ok("기본 이름 틀", () => {
  assert.equal(roomName(4, "", "수다방 {번호}"), "🎧┆수다방 4");
  assert.equal(parseRoomNumber("🎧┆수다방 4", "수다방 {번호}"), 4);
  assert.equal(parseRoomNumber("🎧┆VOICE #4", "수다방 {번호}"), null);
  assert.equal(parseRoomNumber("🎧┆수다방 4", "수다방 (번호"), null);
  assert.deepEqual(cleanBody("수다방 7", 3, { base: "수다방 {번호}" }), { error: "number" });
  assert.deepEqual(cleanBody("수다방 3", 3, { base: "수다방 {번호}" }), { body: "수다방 3" });
});

ok("금칙어(대소문자 · 띄어쓰기 무시)", () => {
  assert.deepEqual(cleanBody("바 보 들", 3, { banned: ["바보"] }), { error: "banned" });
  assert.deepEqual(cleanBody("ABC 방", 3, { banned: ["abc"] }), { error: "banned" });
  assert.deepEqual(cleanBody("롤 듀오", 3, { banned: ["바보", " "] }), { body: "롤 듀오" });
});

ok("인원 0~99", () => {
  assert.equal(parseLimit("0"), 0);
  assert.equal(parseLimit(" 99 "), 99);
  assert.equal(parseLimit("100"), null);
  assert.equal(parseLimit("2.5"), null);
  assert.equal(parseLimit("-1"), null);
  assert.equal(parseLimit(""), null);
  assert.equal(parseLimit("다섯"), null);
});

ok("이름 바꾸기 10분에 2번", () => {
  assert.equal(renameWaitMs([], 0), 0);
  assert.equal(renameWaitMs([0], 5000), 0);
  assert.equal(renameWaitMs([0, 1000], 5000), 595000);
  assert.equal(renameWaitMs([0, 1000], 600001), 0);
});

ok("방장 넘김 = 가장 오래 있던 사람", () => {
  assert.equal(nextOwner({ a: 5, b: 1, c: 3 }, ["a", "c"]), "c");
  assert.equal(nextOwner({ a: 5 }, ["a", "x"], "a"), "x");
  assert.equal(nextOwner({ a: 5, x: 9 }, ["x", "a"], "a"), "x");
  assert.equal(nextOwner({}, []), null);
  assert.equal(nextOwner({ a: 1 }, ["a"], "a"), null);
});

ok("자리 = 만들기 채널 아래 번호 순, 나머지는 그 아래", () => {
  const chs = [
    { id: "hub", position: 0 }, { id: "r3", position: 1 }, { id: "old", position: 2 }, { id: "r1", position: 3 }, { id: "r2", position: 4 },
  ];
  const out = layout(chs, "hub", { r1: 1, r2: 2, r3: 3 });
  assert.deepEqual(out, [
    { id: "r1", position: 1 }, { id: "r2", position: 2 }, { id: "r3", position: 3 }, { id: "old", position: 4 },
  ]);
  // 이미 맞으면 바꿀 것 없음
  assert.deepEqual(layout([{ id: "hub", position: 2 }, { id: "a", position: 3 }, { id: "b", position: 4 }], "hub", { a: 1, b: 2 }), []);
  // 만들기 채널 위에 있는 채널은 그대로 위
  assert.deepEqual(layout([{ id: "top", position: 0 }, { id: "hub", position: 1 }, { id: "b", position: 2 }, { id: "a", position: 3 }], "hub", { a: 1, b: 2 }), [
    { id: "a", position: 2 }, { id: "b", position: 3 },
  ]);
});

ok("만들기 채널 목록 — 옛 한 칸 설정도 읽는다 · 이상한 줄은 버린다", () => {
  assert.deepEqual(hubsOf({ voiceRoomHubId: "10", voiceRoomBaseName: "VOICE #{번호}", voiceRoomDefaultLimit: 0 }), [{ hubId: "10", baseName: "VOICE #{번호}", limit: 0 }]);
  assert.deepEqual(hubsOf({ voiceRoomHubId: "" }), []);
  assert.deepEqual(hubsOf({ voiceRoomHubId: "10", voiceRoomHubs: [{ hubId: "20", baseName: "듀오 #{번호}", limit: 2 }, { hubId: "x" }, { hubId: "20", baseName: "겹침 {번호}" }, { hubId: "30", baseName: "번호없음", limit: 120 }] }),
    [{ hubId: "20", baseName: "듀오 #{번호}", limit: 2 }, { hubId: "30", baseName: "VOICE #{번호}", limit: 99 }]);
});

ok("자리 — 만들기 채널마다 그 아래 번호 순", () => {
  const chs = [
    { id: "hA", position: 0 }, { id: "b2", position: 1 }, { id: "hB", position: 2 }, { id: "a1", position: 3 }, { id: "fixed", position: 4 }, { id: "b1", position: 5 },
  ];
  const rooms = { a1: { hub: "hA", num: 1 }, b1: { hub: "hB", num: 1 }, b2: { hub: "hB", num: 2 } };
  // 순서: hA · a1 · hB · b1 · b2 · fixed
  assert.deepEqual(layoutHubs(chs, rooms), [
    { id: "a1", position: 1 }, { id: "hB", position: 2 }, { id: "b1", position: 3 }, { id: "b2", position: 4 }, { id: "fixed", position: 5 },
  ].filter((m) => chs.find((c) => c.id === m.id).position !== m.position));
  // 만들기 채널이 이 카테고리에 없는 방은 맨 끝(번호 순)
  assert.deepEqual(layoutHubs([{ id: "x2", position: 0 }, { id: "x1", position: 1 }], { x1: { hub: "gone", num: 1 }, x2: { hub: "gone", num: 2 } }), [
    { id: "x1", position: 0 }, { id: "x2", position: 1 },
  ]);
});

ok("상태 = 숨김 > 잠김 > 열림", () => {
  assert.equal(roomState({ locked: true, hidden: true }), "숨김");
  assert.equal(roomState({ locked: true, hidden: false }), "잠김");
  assert.equal(roomState({}), "열림");
});

const base = [
  { id: "everyone", type: 0, allow: 0n, deny: SEND },
  { id: "baby", type: 0, allow: VIEW, deny: SEND },
  { id: "bot", type: 0, allow: VIEW, deny: 0n },
];
const opt = { everyoneId: "everyone", keepRoleIds: ["bot", "staff"], keepUserIds: ["u1"] };
const by = (list) => Object.fromEntries(list.map((o) => [o.id, o]));

ok("열림 = 카테고리 권한 그대로", () => {
  assert.deepEqual(accessOverwrites(base, { ...opt, locked: false, hidden: false }), base);
});

ok("잠금 = 들어오기만 막고 지금 사람 · 이동 권한 역할은 들어옴", () => {
  const o = by(accessOverwrites(base, { ...opt, locked: true, hidden: false }));
  assert.equal(o.everyone.deny, SEND | CONNECT);
  assert.equal(o.everyone.allow, 0n);
  assert.equal(o.baby.allow, VIEW);
  assert.equal(o.baby.deny, SEND | CONNECT);
  assert.equal(o.bot.allow, VIEW | CONNECT);
  assert.equal(o.bot.deny, 0n);
  assert.deepEqual(o.staff, { id: "staff", type: 0, allow: VIEW | CONNECT, deny: 0n });
  assert.deepEqual(o.u1, { id: "u1", type: 1, allow: VIEW | CONNECT, deny: 0n });
});

ok("숨김 = 보기도 막음", () => {
  const o = by(accessOverwrites(base, { ...opt, locked: false, hidden: true }));
  assert.equal(o.everyone.deny, SEND | CONNECT | VIEW);
  assert.equal(o.baby.allow, 0n);
  assert.equal(o.baby.deny, SEND | CONNECT | VIEW);
  assert.equal(o.u1.allow, VIEW | CONNECT);
  // 숨김이 잠금보다 앞 — 둘 다 켜도 같다
  assert.deepEqual(accessOverwrites(base, { ...opt, locked: true, hidden: true }), accessOverwrites(base, { ...opt, locked: false, hidden: true }));
});

ok("채팅 막기 — 관리자 역할 말고는 글쓰기 못 함", () => {
  const list = [
    { id: "everyone", type: 0, allow: SEND, deny: 0n },
    { id: "baby", type: 0, allow: VIEW | SEND, deny: 0n },
    { id: "admin", type: 0, allow: SEND, deny: 0n },
    { id: "u1", type: 1, allow: VIEW | CONNECT | SEND, deny: 0n },
  ];
  const o = by(chatOff(list, { everyoneId: "everyone", adminRoleIds: ["admin"] }));
  assert.equal(SEND, 1n << 11n);
  assert.equal(o.everyone.allow, 0n);
  assert.equal(o.everyone.deny, SEND);
  assert.equal(o.baby.allow, VIEW);
  assert.equal(o.baby.deny, SEND);
  assert.equal(o.admin.allow, SEND);
  assert.equal(o.u1.allow, VIEW | CONNECT);
  assert.equal(o.u1.deny, SEND);
  // @everyone 줄이 없으면 만든다
  assert.deepEqual(chatOff([], { everyoneId: "e", adminRoleIds: [] }), [{ id: "e", type: 0, allow: 0n, deny: SEND }]);
});

ok("들어온 값은 바꾸지 않는다", () => {
  const copy = base.map((o) => ({ ...o }));
  accessOverwrites(base, { ...opt, locked: true, hidden: true });
  assert.deepEqual(base, copy);
});

// 📌 2026-12-05 잠긴 채널 앞 아이콘 🔒┆(헤드셋 대신)
ok("잠긴 채널 이름 = 🔒┆", () => {
  assert.equal(LOCK_PREFIX, "🔒┆");
  assert.equal(roomName(3, "", undefined, true), "🔒┆VOICE #3");
  assert.equal(roomName(3, "롤 듀오", undefined, true), "🔒┆롤 듀오");
  assert.equal(roomName(3, "롤 듀오", undefined, false), "🎧┆롤 듀오");
});

ok("잠금 아이콘 바꾸기 — 앞 아이콘만", () => {
  assert.equal(nameForLock("🎧┆롤 듀오", true), "🔒┆롤 듀오");
  assert.equal(nameForLock("🔒┆롤 듀오", false), "🎧┆롤 듀오");
  assert.equal(nameForLock("🔒┆롤 듀오", true), null);
  assert.equal(nameForLock("🎧┆VOICE #2", false), null);
  assert.equal(nameForLock("일반 채널", true), null);
});

ok("잠긴 이름도 번호 · 본문 읽기", () => {
  assert.equal(parseRoomNumber("🔒┆VOICE #7"), 7);
  assert.equal(bodyOfName("🔒┆롤 듀오"), "롤 듀오");
  assert.equal(bodyOfName("🎧┆롤 듀오"), "롤 듀오");
  assert.deepEqual(cleanBody("🔒┆롤 듀오", 3), { body: "롤 듀오" });
});

console.log(`음성 방 계산 ${n}개 통과`);
