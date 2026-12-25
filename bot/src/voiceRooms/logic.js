// ── 음성 방 계산 (디스코드 · DB 없이) ──────────────────
//    📌 2026-11-15 TempVoice 대신 봇이 만드는 음성 방(features/voiceRooms.js · voiceRoomPanel.js)의 규칙을 한 곳에.
//       시험: node scripts/test-voice-rooms.mjs · 설계 docs/superpowers/specs/2026-11-15-voice-rooms-design.md
//    · 이름은 늘 「🎧┆」 + 본문(운영자 "방제 앞에는 무조건 🎧┆"). 기본 본문 「VOICE #번호」
//      📌 2026-12-05 잠긴 채널은 앞 아이콘이 「🔒┆」(운영자 "채널 잠금 하면 🔒 이 이모지를 음성 채널 아이콘에 넣자" · "헤드셋을 빼고")
//    · 번호 = 쓰는 번호를 뺀 가장 작은 자연수 · 자리 = 만들기 채널 바로 아래 번호 순
//    · 이름 바꾸기는 디스코드 제한(방마다 10분에 2번)을 봇이 먼저 센다 — 넘겨 부르면 discord.js 가 몇 분씩 기다린다

export const PREFIX = "🎧┆";
export const LOCK_PREFIX = "🔒┆"; // 잠긴 채널의 앞 아이콘(헤드셋 대신)
export const prefixOf = (locked) => (locked ? LOCK_PREFIX : PREFIX);
export const NAME_MAX = 100; // 디스코드 채널 이름 한도(접두 포함, 글자 수)
export const RENAME_WINDOW_MS = 10 * 60 * 1000;
export const RENAME_MAX = 2;
export const LIMIT_MAX = 99; // 음성 채널 인원 한도(0 = 제한 없음)
export const VIEW = 1n << 10n; // 채널 보기
export const CONNECT = 1n << 20n; // 음성 연결
export const SEND = 1n << 11n; // 메시지 보내기(음성 채널 채팅)

// 📌 2026-11-15 운영자 "음성 채널 생성 시 음성 채팅은 못 치게" — 관리자 역할(adminRoleIds) 말고는 글쓰기 막기.
//    @everyone 은 SEND 를 막고(줄이 없으면 만든다), 다른 역할 · 사람 줄은 SEND 허용을 걷고 막는다. 조작판 버튼 · 입력창은 글쓰기 권한 없이 눌린다
export function chatOff(list, { everyoneId, adminRoleIds = [] }) {
  const admins = new Set(adminRoleIds.map(String));
  const out = (Array.isArray(list) ? list : []).map((x) => {
    const o = { id: String(x.id), type: x.type, allow: BigInt(x.allow), deny: BigInt(x.deny) };
    if (o.type === 0 && admins.has(o.id)) return o;
    return { ...o, allow: o.allow & ~SEND, deny: o.deny | SEND };
  });
  if (!out.some((x) => x.id === String(everyoneId))) out.push({ id: String(everyoneId), type: 0, allow: 0n, deny: SEND });
  return out;
}

const chars = (s) => [...s].length; // 글자 수(이모지 하나 = 1)

// 쓰는 번호를 뺀 가장 작은 자연수
export function pickNumber(used) {
  const set = new Set((Array.isArray(used) ? used : []).map(Number));
  let n = 1;
  while (set.has(n)) n++;
  return n;
}

// 기본 이름 틀(「🎧┆」 뒤) — 관리 › 음성채널 › 설정. {번호} 가 없으면 기본 틀로
export const BASE_NAME = "VOICE #{번호}";
const baseOf = (base) => (typeof base === "string" && base.includes("{번호}") ? base : BASE_NAME);

// 방 이름 — 본문이 없으면 기본 이름 틀(「VOICE #번호」)
export const roomName = (num, body, base, locked = false) => `${prefixOf(locked)}${body ? body : baseOf(base).replaceAll("{번호}", String(num))}`;

// 앞 아이콘(「🎧┆」 · 「🔒┆」)을 뗀 본문
export function bodyOfName(name) {
  const s = String(name || "");
  for (const p of [PREFIX, LOCK_PREFIX]) if (s.startsWith(p)) return s.slice(p.length);
  return s;
}

// 잠금 상태에 맞춘 이름 — 앞 아이콘만 바꾼다. 이미 맞거나 봇 이름 꼴(두 아이콘 중 하나로 시작)이 아니면 null
export function nameForLock(name, locked) {
  const s = String(name || "");
  if (!s.startsWith(PREFIX) && !s.startsWith(LOCK_PREFIX)) return null;
  const want = prefixOf(locked) + bodyOfName(s);
  return want === s ? null : want;
}

// 기본 이름(「🎧┆」 + 틀)일 때만 번호 — 켤 때 옛 TempVoice 방을 넘겨받는 데 쓴다
export function parseRoomNumber(name, base) {
  const esc = baseOf(base).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace("\\{번호\\}", "([1-9]\\d*)");
  const m = new RegExp(`^(?:${PREFIX}|${LOCK_PREFIX})${esc}$`, "u").exec(String(name || ""));
  return m ? Number(m[1]) : null;
}

// 방장이 적은 이름 → 본문. 앞에 붙여 넣은 「🎧┆」는 걷고(봇이 한 번 붙인다) 공백은 하나로.
//    기본 이름 꼴(「VOICE #숫자」 · 설정한 틀)은 자기 번호일 때만(남의 번호면 같은 번호 두 개로 보인다)
//    o.banned: 금칙어 — 대소문자 · 띄어쓰기를 무시하고 들어 있으면 거절
export function cleanBody(input, num, o = {}) {
  // 앞에 붙은 접두 조각(🎧 · 변형 선택자 · ┆ · 공백)은 모두 걷는다 — 「🎧️┆」 · 「🎧 ┆」를 붙여 넣어도 한 번만 붙게
  let s = String(input ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/^[\s\u{1F3A7}\u{1F512}️┆]+/u, "");
  s = s.replace(/\s+/g, " ").trim();
  if (!s) return { error: "empty" };
  if (chars(PREFIX) + chars(s) > NAME_MAX) return { error: "long" };
  // 「VOICE #n」으로 시작하면(뒤에 글이 붙어도 · 전각 ＃) 자기 번호만
  const m = /^voice\s*[#＃]\s*(\d+)(?!\d)/i.exec(s);
  const n = m ? Number(m[1]) : parseRoomNumber(`${PREFIX}${s}`, o.base);
  if (n != null && n !== Number(num)) return { error: "number" };
  const flat = (w) => String(w || "").toLowerCase().replace(/\s+/g, "");
  const hay = flat(s);
  if ((Array.isArray(o.banned) ? o.banned : []).some((w) => flat(w) && hay.includes(flat(w)))) return { error: "banned" };
  return { body: s };
}

// 인원 입력 → 0~99 정수(0 = 제한 없음), 아니면 null
export function parseLimit(input) {
  const s = String(input ?? "").trim();
  if (!/^\d{1,3}$/.test(s)) return null;
  const n = Number(s);
  return n <= LIMIT_MAX ? n : null;
}

// 이름을 또 바꾸려면 기다려야 하는 ms(0 = 지금 됨). times = 최근 바꾼 시각(ms)
export function renameWaitMs(times, now) {
  const recent = (Array.isArray(times) ? times : []).map(Number).filter((t) => now - t < RENAME_WINDOW_MS).sort((a, b) => a - b);
  if (recent.length < RENAME_MAX) return 0;
  return Math.max(0, recent[recent.length - RENAME_MAX] + RENAME_WINDOW_MS - now);
}

// 다음 방장 — 방에 있는 사람(present, 봇 뺀 것) 중 exclude 를 빼고 가장 먼저 들어온 사람(joined: { userId: ms }). 없으면 null
export function nextOwner(joined, present, exclude) {
  const j = joined && typeof joined === "object" ? joined : {};
  const list = (Array.isArray(present) ? present : []).filter((id) => id && id !== exclude);
  if (!list.length) return null;
  const at = (id) => (Number.isFinite(Number(j[id])) ? Number(j[id]) : Infinity);
  return list.map((id, i) => ({ id, i })).sort((a, b) => at(a.id) - at(b.id) || a.i - b.i)[0].id;
}

// ── 📌 2026-12-24 멤버 추가 — 방장이 고른 사람(room.allowed)은 잠기거나 숨긴 채널에도 들어온다 ──
export const MEMBERS_MAX = 25; // 디스코드 고르기 한 번의 한도
// 지금 명단 → 새로 고른 명단. 방장은 고를 필요가 없어 빼지만, 명단에 있던 사람이 방장이 된 거면 그대로 남긴다
export function memberDiff(prev, picked, ownerId) {
  const before = [...new Set(Array.isArray(prev) ? prev : [])];
  const list = [...new Set(Array.isArray(picked) ? picked : [])].filter((id) => id && id !== ownerId).slice(0, MEMBERS_MAX);
  const added = list.filter((id) => !before.includes(id));
  const removed = before.filter((id) => id !== ownerId && !list.includes(id));
  if (before.includes(ownerId)) list.push(ownerId);
  return { list, added, removed };
}
// 지금 채널 권한 줄에서 그 사람들만 열기 · 되돌리기 — 전부 다시 계산하면 잠글 때 있던 사람(잠깐 나간 사람)의 줄이 사라진다
const isUser = (x, id) => x.type === 1 && String(x.id) === String(id);
export function grantUsers(cur, ids) {
  const open = VIEW | CONNECT;
  const out = [...cur];
  for (const id of ids) {
    const at = out.findIndex((x) => isUser(x, id));
    const was = at < 0 ? { id, type: 1, allow: 0n, deny: 0n } : out[at];
    const line = { ...was, allow: (was.allow | open) & ~SEND, deny: (was.deny & ~open) | SEND };
    if (at < 0) out.push(line); else out[at] = line;
  }
  return out;
}
export function revokeUsers(cur, base, ids) {
  const out = cur.filter((x) => !ids.some((id) => isUser(x, id)));
  for (const id of ids) {
    const b = base.find((x) => isUser(x, id)); // 카테고리에 따로 있던 줄
    if (b) out.push({ ...b, allow: b.allow & ~SEND, deny: b.deny | SEND });
  }
  return out;
}

// 상태 글자 — 숨김이 잠금보다 앞
export const roomState = (r) => (r?.hidden ? "숨김" : r?.locked ? "잠김" : "열림");

// 카테고리 안 음성 채널의 새 자리 — 만들기 채널 위 채널 · 만들기 채널 · 봇 방(번호 순) · 나머지(원래 순서).
//    chs: [{ id, position }](같은 카테고리 음성 채널), nums: { 봇 방 id: 번호 }. 자리는 가장 작은 자리부터 하나씩. 바뀌는 것만 돌려준다
export function layout(chs, hubId, nums) {
  const list = (Array.isArray(chs) ? chs : []).map((c, i) => ({ ...c, i })).sort((a, b) => a.position - b.position || a.i - b.i);
  if (!list.length) return [];
  const hubAt = list.findIndex((c) => c.id === hubId);
  const isRoom = (c) => Object.hasOwn(nums || {}, c.id);
  const above = hubAt < 0 ? [] : list.slice(0, hubAt).filter((c) => !isRoom(c));
  const hub = hubAt < 0 ? [] : [list[hubAt]];
  const rooms = list.filter(isRoom).sort((a, b) => nums[a.id] - nums[b.id]);
  const rest = list.filter((c, k) => !isRoom(c) && (hubAt < 0 || k > hubAt));
  const order = [...above, ...hub, ...rooms, ...rest];
  const start = list[0].position;
  return order.map((c, k) => ({ id: c.id, position: start + k, was: c.position })).filter((c) => c.position !== c.was).map(({ id, position }) => ({ id, position }));
}

// 📌 2026-11-15 만들기 채널 여러 개(운영자 아이디어 6 — 듀오 · 스쿼드처럼 채널마다 기본 이름 · 인원) — 설정 → [{ hubId, baseName, limit }]
//    voiceRoomHubs 가 있으면 그것(숫자 ID 만 · 겹친 채널은 처음 것 · {번호} 없는 이름은 기본 틀 · 인원 0~99), 없으면 옛 한 칸(voiceRoomHubId · BaseName · DefaultLimit)
export function hubsOf(s) {
  const clean = (h) => ({
    hubId: String(h?.hubId || ""),
    baseName: baseOf(typeof h?.baseName === "string" ? h.baseName.trim() : ""),
    limit: Math.min(LIMIT_MAX, Math.max(0, Math.floor(Number(h?.limit) || 0))),
  });
  const list = Array.isArray(s?.voiceRoomHubs) && s.voiceRoomHubs.length
    ? s.voiceRoomHubs
    : s?.voiceRoomHubId ? [{ hubId: s.voiceRoomHubId, baseName: s.voiceRoomBaseName, limit: s.voiceRoomDefaultLimit }] : [];
  const out = [];
  for (const h of list) {
    const c = clean(h);
    if (!/^\d{1,32}$/.test(c.hubId) || out.some((x) => x.hubId === c.hubId)) continue;
    out.push(c);
  }
  return out;
}

// 카테고리 안 음성 채널의 새 자리 — 만들기 채널이 여럿이어도: 봇 방이 아닌 채널은 원래 순서대로, 만들기 채널 바로 아래에 그 채널의 방(번호 순).
//    만들기 채널이 이 카테고리에 없는 방은 맨 끝. rooms: { 방 id: { hub, num } }. 자리는 가장 작은 자리부터 하나씩, 바뀌는 것만
export function layoutHubs(chs, rooms) {
  const list = (Array.isArray(chs) ? chs : []).map((c, i) => ({ ...c, i })).sort((a, b) => a.position - b.position || a.i - b.i);
  if (!list.length) return [];
  const R = rooms || {};
  const isRoom = (c) => Object.hasOwn(R, c.id);
  const byNum = (a, b) => String(R[a.id].hub).localeCompare(String(R[b.id].hub)) || R[a.id].num - R[b.id].num;
  const order = [];
  for (const c of list) {
    if (isRoom(c)) continue;
    order.push(c);
    order.push(...list.filter((x) => isRoom(x) && R[x.id].hub === c.id).sort(byNum));
  }
  const placed = new Set(order.map((c) => c.id));
  order.push(...list.filter((c) => !placed.has(c.id)).sort(byNum));
  const start = list[0].position;
  return order.map((c, k) => ({ id: c.id, position: start + k, was: c.position })).filter((c) => c.position !== c.was).map(({ id, position }) => ({ id, position }));
}

// 잠금 · 숨김 권한 — 카테고리 권한(base)에서 시작해
//    · 잠금: @everyone 과 다른 역할에 연결 막기 · 숨김: 보기와 연결 막기(숨김이 앞)
//    · keepRoleIds(멤버 이동 권한 역할 · 관리자 역할 · 봇 역할)와 keepUserIds(지금 방에 있는 사람)는 보기 · 연결 허용
//    둘 다 꺼져 있으면 base 그대로. base 는 바꾸지 않는다. 덮어쓰기 꼴 { id, type(0 역할 · 1 사람), allow, deny }(BigInt)
export function accessOverwrites(base, o) {
  const src = (Array.isArray(base) ? base : []).map((x) => ({ id: String(x.id), type: x.type, allow: BigInt(x.allow), deny: BigInt(x.deny) }));
  if (!o?.locked && !o?.hidden) return src;
  const block = o.hidden ? VIEW | CONNECT : CONNECT;
  const open = VIEW | CONNECT;
  const keepRoles = new Set((o.keepRoleIds || []).map(String));
  const keepUsers = new Set((o.keepUserIds || []).map(String));
  const out = src.map((x) => {
    if (x.type === 0 && keepRoles.has(x.id)) return { ...x, allow: x.allow | open, deny: x.deny & ~open };
    if (x.type === 1 && keepUsers.has(x.id)) return { ...x, allow: x.allow | open, deny: x.deny & ~open };
    if (x.type === 0) return { ...x, allow: x.allow & ~block, deny: x.deny | block };
    return x;
  });
  if (!out.some((x) => x.id === String(o.everyoneId))) out.push({ id: String(o.everyoneId), type: 0, allow: 0n, deny: block });
  for (const id of keepRoles) if (!out.some((x) => x.id === id)) out.push({ id, type: 0, allow: open, deny: 0n });
  for (const id of keepUsers) if (!out.some((x) => x.id === id)) out.push({ id, type: 1, allow: open, deny: 0n });
  return out;
}
