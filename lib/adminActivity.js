// 📌 관리자 이상 활동(app/api/admin/activity) 집계 — 잠수로 음성 XP 를 쌓는 유저를 가려 보는 읽기 전용 셈.
//    모델 · 별칭(@/) import 없는 순수 파이프라인이다 — 라우트와 읽기 스크립트가 같은 식을 그대로 돌린다.
//
//    재료는 XpLog 뿐이다(100일 TTL · 2026-10-01 19:05 KST 부터). 실제로 있는 칸: userId · displayName · amount · reason · channelId · channelName · createdAt
//    · sec(음성 지급 한 줄의 실제 머문 초 — 봇 bot/src/features/voiceTime.js · xp.js 가 남긴다. 2026-10-04 전에는 그 주기 초)
//    · ctx(음성 줄에만, 봇이 그 주기에 본 음성 상황 — models/XpLog.js): n 채널 인원(본인 포함) · mute · deaf · live(화면 공유 · 캠) · idle(마지막 활동 뒤 분)
//    📌 ctx 가 있는 줄은 정확한 값 — 혼자 = n ≤ 1, 음소거 = mute, 헤드셋 끔 = deaf, 화면·캠 = live, 최장 무활동 = idle 의 최댓값.
//       헤드셋 · 화면·캠 비율은 ctx 줄 시간 기준(예전 줄은 모른다). 무활동은 음성에 들어온 시각 · 마지막 활동부터 잰다.
//       📌 2026-10-04 봇이 재시작돼도 이어 센다(UserXp.lastActiveAt — 봇 features/activity.js). 재시작 뒤 아직 기록이 없어 idle 이 빈 줄은
//          최장 무활동에서 건너뛰고, 그런 줄뿐이면 무활동은 null(화면 "모름")
//    ⚠ ctx 가 없는 예전 줄은 혼자 · 음소거를 있는 칸으로 미루어 센다(근사치 — 화면 칩은 이런 줄이 섞였을 때만)
//      · 혼자   — 같은 채널 같은 주기에 다른 유저의 voice 로그가 없었다. 음소거 막기 · 제외 채널 · 잠수 채널처럼
//                 XP 를 못 받은 사람은 로그가 없어 "없는 사람"으로 센다
//      · 음소거 — 그 주기 지급이 기본 음성 XP(BotSetting.voiceXp)보다 적었다. 가산(등급 · 강화 · 역할 · 채널 · 부스트 · 아이템)은
//                 전부 0 이상이라 음소거 감소(muteMode "reduce")가 아니면 기본값 아래로 내려가지 않는다.
//                 실측(10/1~10/3): 지급액이 1,000 미만 ↔ 2,000 이상으로 갈리고 그 사이는 0건. 막기(block) · 끔(off) 모드에서는 늘 0.
//                 가산이 아주 크거나 음소거 감소 완화(아이템 효과)로 깎임이 작아 기본값을 넘긴 주기는 못 잡는다(적게 센다)
//
//    음성 지급 — 2026-10-04 부터 사람마다 각자 5분(voiceIntervalSec)을 채우면 한 줄(sec 300), 다 못 채우고 나가거나 옮기면 머문 만큼 한 줄(sec 1~300).
//    그 전(10/1~10/4)은 봇이 주기마다 음성 채널 전원을 한 번에 돌았다 — 실측: 한 주기 로그는 최대 26초 안에 몰리고(중앙 6초), 같은 유저의 다음 로그는 280~320초 뒤.
//      · 주기 묶음 — 같은 채널에서 앞 로그와 그 로그 주기의 절반(300초면 150초) 넘게 떨어지면 새 주기. ctx 가 없는 옛 줄의 '혼자' 판정에만 쓴다
//      · 연속     — 다음 로그가 주기 × 1.5(300초면 450초) 안에 오면 이어진 것. 한 주기라도 비면 끊긴다(주기를 바꾼 그 사이는 앞 · 뒤 로그 주기 중 큰 쪽으로 잰다).
//                   📌 2026-10-04 채널을 옮겨도 끊지 않는다 — 옮길 때마다 지급 줄이 생기므로, 옆 채널에 1초 다녀오는 것으로 연속을 끊어 감출 수 없게
//    📌 간격 · 시간은 로그마다 그 로그의 주기(sec)로 센다 — 관리자가 주기를 바꿔도 지난 기록이 새 주기로 다시 묶이지 않는다.
//       sec 칸이 생기기 전 로그는 LEGACY_INTERVAL_SEC 로 친다.

export const ACTIVITY_PERIODS = { today: 1, "7d": 7, "30d": 30 }; // KST 날짜 경계, 오늘 포함 N일
export const ACTIVITY_SORTS = ["score", "moves", "voice", "dayMax", "streak", "alone", "muted", "deaf", "idle", "live", "chat", "xp"];
const TICK_GAP_RATIO = 0.5;
const STREAK_GAP_RATIO = 1.5;
// 📌 sec 칸이 없는 옛 음성 로그의 주기 — 그 로그들은 전부 300초 주기였다
//    (실측: voiceIntervalSec 300, 설정을 마지막으로 바꾼 10/1 19:05:35 KST 가 첫 음성 로그 19:05:41 보다 앞선다)
export const LEGACY_INTERVAL_SEC = 300;
const SEC = { $ifNull: ["$sec", LEGACY_INTERVAL_SEC] };
// ctx 가 실린 줄 — 봇은 n 을 늘 싣는다
const HAS_CTX = { $isNumber: "$ctx.n" };
const flag = (cond) => ({ $cond: [cond, 1, 0] });

const gapOver = (at, prev, ms) => ({ $or: [{ $eq: [prev, null] }, { $gt: [{ $subtract: [at, prev] }, ms] }] });
// 📌 기간 첫 음성 줄이 덮는 시간(그 줄 sec 만큼 앞)의 채팅도 보려고 채팅 로그는 이만큼 앞에서부터 읽는다
const CHAT_LOOKBACK_MS = 60 * 60 * 1000;
// 점수에서 뺄 줄 — busy 1 이면 0, 아니면 1
const calm = { $subtract: [1, "$busy"] };

// 음성 — 유저마다 받은 횟수 · 시간 · 혼자(횟수 · 시간) · 음소거 시간 · 음성 XP · 최장 연속 시간
//        + ctx 줄 횟수 · 시간 · 헤드셋 끔 시간 · 화면·캠 시간 · 최장 무활동(분). 시간은 초
//        + 의심 점수용(sc…) — 같은 값에서 화면·캠 · 채팅한 줄의 시간을 뺀 것(scoreOf)
export function voicePipeline({ since, baseXp }) {
  return [
    {
      $match: {
        $or: [
          { reason: "voice", createdAt: { $gte: since } },
          { reason: "chat", createdAt: { $gte: new Date(since.getTime() - CHAT_LOOKBACK_MS) } },
        ],
      },
    },
    { $project: { _id: 0, u: "$userId", ch: "$channelId", at: "$createdAt", amount: 1, sec: SEC, ctx: 1, chat: { $eq: ["$reason", "chat"] } } },
    // 0) 유저마다 시각순 — 그 줄까지의 마지막 채팅 시각(chatAt). 음성 줄이 덮는 시간(at − sec ~ at) 안이면 채팅한 줄. 채팅 줄은 여기서 버린다
    {
      $setWindowFields: {
        partitionBy: "$u",
        sortBy: { at: 1 },
        output: { chatAt: { $max: { $cond: ["$chat", "$at", null] }, window: { documents: ["unbounded", "current"] } } },
      },
    },
    { $match: { chat: false } },
    // 1) 채널마다 시각순 — 앞 로그와 이 로그 주기의 절반 넘게 떨어지면 새 주기(tick 번호는 누적 합)
    { $setWindowFields: { partitionBy: "$ch", sortBy: { at: 1 }, output: { prevAt: { $shift: { output: "$at", by: -1 } } } } },
    { $set: { nt: { $cond: [gapOver("$at", "$prevAt", { $multiply: ["$sec", 1000 * TICK_GAP_RATIO] }), 1, 0] } } },
    { $setWindowFields: { partitionBy: "$ch", sortBy: { at: 1 }, output: { tick: { $sum: "$nt", window: { documents: ["unbounded", "current"] } } } } },
    // 2) 같은 채널 같은 주기에 로그가 있는 사람들 — 나 하나면 혼자(예전 줄). ctx 줄은 봇이 본 값 그대로
    { $setWindowFields: { partitionBy: { ch: "$ch", t: "$tick" }, output: { mates: { $addToSet: "$u" } } } },
    {
      $set: {
        ex: flag(HAS_CTX),
        alone: flag({ $cond: [HAS_CTX, { $lte: ["$ctx.n", 1] }, { $lte: [{ $size: "$mates" }, 1] }] }),
        muted: flag({ $cond: [HAS_CTX, { $eq: ["$ctx.mute", true] }, { $and: [{ $gt: [baseXp, 0] }, { $lt: ["$amount", baseXp] }] }] }),
        deaf: flag({ $and: [HAS_CTX, { $eq: ["$ctx.deaf", true] }] }),
        live: flag({ $and: [HAS_CTX, { $eq: ["$ctx.live", true] }] }),
        idle: { $cond: [{ $and: [HAS_CTX, { $isNumber: "$ctx.idle" }] }, "$ctx.idle", null] }, // $max 는 null 을 건너뛴다
        // 📌 화면·캠 · 채팅한 줄 — 의심 점수에서 그 줄 시간을 뺀다(채팅 = 마지막 채팅이 그 줄 시간 안. 채팅이 없으면 chatAt null)
        busy: flag({
          $or: [
            { $and: [HAS_CTX, { $eq: ["$ctx.live", true] }] },
            { $and: [{ $gt: ["$chatAt", null] }, { $lte: [{ $subtract: ["$at", "$chatAt"] }, { $multiply: ["$sec", 1000] }] }] },
          ],
        }),
      },
    },
    // 3) 유저마다 시각순 — 주기 × 1.5 넘게 비면 새 연속 구간(run 번호는 누적 합). 채널을 옮긴 것으로는 끊지 않는다
    {
      $setWindowFields: {
        partitionBy: "$u",
        sortBy: { at: 1 },
        output: { pAt: { $shift: { output: "$at", by: -1 } }, pSec: { $shift: { output: "$sec", by: -1 } } },
      },
    },
    {
      $set: {
        nr: {
          $cond: [gapOver("$at", "$pAt", { $multiply: [{ $max: ["$sec", "$pSec"] }, 1000 * STREAK_GAP_RATIO] }), 1, 0],
        },
      },
    },
    { $setWindowFields: { partitionBy: "$u", sortBy: { at: 1 }, output: { run: { $sum: "$nr", window: { documents: ["unbounded", "current"] } } } } },
    {
      $group: {
        _id: { u: "$u", r: "$run" },
        n: { $sum: 1 },
        sec: { $sum: "$sec" },
        alone: { $sum: "$alone" },
        aloneSec: { $sum: { $multiply: ["$alone", "$sec"] } },
        mutedSec: { $sum: { $multiply: ["$muted", "$sec"] } },
        xp: { $sum: "$amount" },
        ex: { $sum: "$ex" },
        exSec: { $sum: { $multiply: ["$ex", "$sec"] } },
        deafSec: { $sum: { $multiply: ["$deaf", "$sec"] } },
        liveSec: { $sum: { $multiply: ["$live", "$sec"] } },
        idle: { $max: "$idle" },
        // 의심 점수용 — 화면·캠 · 채팅한 줄 시간을 뺀 값. 연속은 이 연속 구간에서 그 줄 시간을 뺀 것
        scSec: { $sum: { $multiply: [calm, "$sec"] } },
        scAloneSec: { $sum: { $multiply: ["$alone", calm, "$sec"] } },
        scMutedSec: { $sum: { $multiply: ["$muted", calm, "$sec"] } },
        scDeafSec: { $sum: { $multiply: ["$deaf", calm, "$sec"] } },
        scIdle: { $max: { $cond: [{ $eq: ["$busy", 1] }, null, "$idle"] } },
      },
    },
    {
      $group: {
        _id: "$_id.u",
        n: { $sum: "$n" },
        sec: { $sum: "$sec" },
        alone: { $sum: "$alone" },
        aloneSec: { $sum: "$aloneSec" },
        mutedSec: { $sum: "$mutedSec" },
        xp: { $sum: "$xp" },
        streakSec: { $max: "$sec" },
        ex: { $sum: "$ex" },
        exSec: { $sum: "$exSec" },
        deafSec: { $sum: "$deafSec" },
        liveSec: { $sum: "$liveSec" },
        idle: { $max: "$idle" },
        scStreakSec: { $max: "$scSec" },
        scAloneSec: { $sum: "$scAloneSec" },
        scMutedSec: { $sum: "$scMutedSec" },
        scDeafSec: { $sum: "$scDeafSec" },
        scIdle: { $max: "$scIdle" },
      },
    },
  ];
}

// 📌 voicePipeline 과 똑같이 세는 JS 판(2026-10-11 「이상 활동」 "조회 중 오류" — Sort exceeded memory limit of 33554432 bytes).
//    DB 판은 기간 안 음성 · 채팅 줄 전부를 $setWindowFields 로 다섯 번 정렬한다 → 줄이 쌓이자 정렬 한도(32MB)를 넘었고,
//    무료 · 공유 등급 Atlas 는 allowDiskUse 를 받지 않아 디스크로 넘길 수도 없다.
//    그래서 DB 에서는 createdAt 색인 순서대로 줄만 읽고(정렬 없음 — app/api/admin/activity VOICE_FIND), 창 계산 · 묶음은 여기서 한다.
//    docs: createdAt 오름차순 { userId, channelId, createdAt, amount, sec, ctx, reason }. 기간 앞 CHAT_LOOKBACK_MS 의 채팅 줄을 같이 넘긴다(그 앞 음성 줄은 넘겨도 버린다).
//    돌려주는 줄 = voicePipeline 결과와 같은 모양({ _id: userId, n, sec, … scIdle }) — mergeActivity 그대로. 같은 시각 줄의 차례만 DB 판과 다를 수 있다(DB 판도 정해져 있지 않다)
//    📌 바꾸면 voicePipeline 도 같이 — scripts/test-admin-activity-db.mjs 가 두 판을 시험용 DB 에서 맞춰 본다
export const voiceFindFilter = (since) => ({ reason: { $in: ["voice", "chat"] }, createdAt: { $gte: new Date(since.getTime() - CHAT_LOOKBACK_MS) } });
export const VOICE_FIND_FIELDS = { _id: 0, userId: 1, channelId: 1, createdAt: 1, amount: 1, sec: 1, ctx: 1, reason: 1 };
// 📌 라우트가 읽는 모양 — $match 는 createdAt 색인(hint)만 타고 정렬 단계가 없다(한도 없음). 차례는 unpackVoiceScan 이 시각순으로 세운다.
//    2026-12-24 DB 가 초당 100KB 안팎으로만 내줘 7일치(1만 4천 줄 · 1.6MB)에 15초가 걸렸다 → 유저 × 채널로 묶어 줄 하나를 짧은 글로 잇는다(약 1/5)
//    { _id: { u, c, k }, r: "시각,XP,주기,인원,표시,무활동|…" } — 시각은 기간 시작에서 잰 ms, 주기 "" = 300초 · "-" = 없음(예전 줄), 표시 = 마이크 끔 1 + 헤드셋 끔 2 + 화면 · 캠 4. 채팅(k 1)은 시각만
const CHAT_ROW = { $eq: ["$reason", "chat"] };
const text = (v) => ({ $ifNull: [{ $toString: v }, ""] });
const bitOf = (v, n) => ({ $cond: [{ $eq: [v, true] }, n, 0] });
export const voiceScanPipeline = (since) => [
  { $match: voiceFindFilter(since) },
  {
    $group: {
      _id: { u: "$userId", c: { $cond: [CHAT_ROW, "$$REMOVE", "$channelId"] }, k: { $cond: [CHAT_ROW, 1, 0] } },
      r: {
        $push: {
          $concat: [
            { $toString: { $subtract: [{ $toLong: "$createdAt" }, { $toLong: since }] } },
            {
              $cond: [CHAT_ROW, "", {
                $concat: [
                  ",", text("$amount"),
                  ",", { $switch: { branches: [{ case: { $eq: ["$sec", 300] }, then: "" }], default: { $ifNull: [{ $toString: "$sec" }, "-"] } } },
                  ",", text("$ctx.n"),
                  ",", { $let: { vars: { f: { $add: [bitOf("$ctx.mute", 1), bitOf("$ctx.deaf", 2), bitOf("$ctx.live", 4)] } }, in: { $cond: [{ $eq: ["$$f", 0] }, "", { $toString: "$$f" }] } } },
                  ",", text("$ctx.idle"),
                ],
              }],
            },
          ],
        },
      },
    },
  },
  { $project: { r: { $reduce: { input: "$r", initialValue: "", in: { $concat: ["$$value", { $cond: [{ $eq: ["$$value", ""] }, "", "|"] }, "$$this"] } } } } },
];
// 묶음 → voiceActivityRows 입력 모양(시각순)
export function unpackVoiceScan(groups, since) {
  const base = since.getTime();
  const num = (v) => (v ? Number(v) : undefined);
  const out = [];
  for (const { _id: g, r } of groups) {
    for (const one of r.split("|")) {
      const [t, a, s, n, f, i] = one.split(",");
      const createdAt = base + Number(t);
      if (g.k === 1) { out.push({ reason: "chat", userId: g.u, createdAt }); continue; }
      const bits = Number(f) || 0;
      out.push({
        reason: "voice", userId: g.u, channelId: g.c, createdAt, amount: num(a), sec: s === "" ? 300 : s === "-" ? undefined : Number(s),
        ctx: n ? { n: Number(n), mute: !!(bits & 1), deaf: !!(bits & 2), live: !!(bits & 4), idle: num(i) } : undefined,
      });
    }
  }
  return out.sort((a, b) => a.createdAt - b.createdAt);
}
const isNum = (v) => typeof v === "number" && !Number.isNaN(v);
const maxOf = (a, b) => (b == null ? a : a == null ? b : Math.max(a, b)); // $max — null 은 건너뛴다
export function voiceActivityRows(docs, { since, baseXp }) {
  const sinceMs = since.getTime();
  // 0) 유저마다 그 줄까지의 마지막 채팅 시각 — 음성 줄만 남긴다
  const lastChat = new Map();
  const rows = [];
  for (const d of docs) {
    const at = new Date(d.createdAt).getTime();
    const u = d.userId ?? null;
    if (d.reason === "chat") { lastChat.set(u, maxOf(lastChat.get(u) ?? null, at)); continue; }
    if (d.reason !== "voice" || at < sinceMs) continue;
    const ctx = d.ctx && typeof d.ctx === "object" ? d.ctx : null;
    rows.push({ u, ch: d.channelId ?? null, at, amount: d.amount, sec: d.sec ?? LEGACY_INTERVAL_SEC, ctx, chatAt: lastChat.get(u) ?? null });
  }
  rows.sort((a, b) => a.at - b.at); // 이미 시각순이면 그대로(안정 정렬)
  // 1) 채널마다 시각순 — 앞 줄과 이 줄 주기의 절반 넘게 떨어지면 새 주기
  const chPrev = new Map(), chTick = new Map();
  for (const r of rows) {
    const k = r.ch;
    const prev = chPrev.has(k) ? chPrev.get(k) : null;
    const nt = prev == null || r.at - prev > r.sec * 1000 * TICK_GAP_RATIO ? 1 : 0;
    const t = (chTick.get(k) || 0) + nt;
    chTick.set(k, t);
    chPrev.set(k, r.at);
    r.tick = t;
  }
  // 2) 같은 채널 같은 주기의 사람들
  const mates = new Map();
  const mk = (r) => `${r.ch === null ? "\u0000" : "s" + r.ch}\u0001${r.tick}`;
  for (const r of rows) { const k = mk(r); if (!mates.has(k)) mates.set(k, new Set()); mates.get(k).add(r.u); }
  for (const r of rows) {
    const c = r.ctx;
    const has = !!c && isNum(c.n);
    r.ex = has ? 1 : 0;
    r.alone = (has ? c.n <= 1 : mates.get(mk(r)).size <= 1) ? 1 : 0;
    r.muted = (has ? c.mute === true : baseXp > 0 && (r.amount == null || r.amount < baseXp)) ? 1 : 0;
    r.deaf = has && c.deaf === true ? 1 : 0;
    r.live = has && c.live === true ? 1 : 0;
    r.idle = has && isNum(c.idle) ? c.idle : null;
    r.busy = (has && c.live === true) || (r.chatAt != null && r.at - r.chatAt <= r.sec * 1000) ? 1 : 0;
  }
  // 3) 유저마다 시각순 — 주기 × 1.5 넘게 비면 새 연속 구간. 구간마다 묶고 다시 유저마다
  const users = new Map();
  const uPrev = new Map();
  for (const r of rows) {
    const p = uPrev.get(r.u);
    const nr = !p || r.at - p.at > Math.max(r.sec, p.sec) * 1000 * STREAK_GAP_RATIO;
    uPrev.set(r.u, r);
    let g = users.get(r.u);
    if (!g) { g = { cur: null, runs: [] }; users.set(r.u, g); }
    if (nr || !g.cur) {
      g.cur = { n: 0, sec: 0, alone: 0, aloneSec: 0, mutedSec: 0, xp: 0, ex: 0, exSec: 0, deafSec: 0, liveSec: 0, idle: null, scSec: 0, scAloneSec: 0, scMutedSec: 0, scDeafSec: 0, scIdle: null };
      g.runs.push(g.cur);
    }
    const s = g.cur, calmN = 1 - r.busy;
    s.n += 1;
    s.sec += r.sec;
    s.alone += r.alone;
    s.aloneSec += r.alone * r.sec;
    s.mutedSec += r.muted * r.sec;
    s.xp += isNum(r.amount) ? r.amount : 0;
    s.ex += r.ex;
    s.exSec += r.ex * r.sec;
    s.deafSec += r.deaf * r.sec;
    s.liveSec += r.live * r.sec;
    s.idle = maxOf(s.idle, r.idle);
    s.scSec += calmN * r.sec;
    s.scAloneSec += r.alone * calmN * r.sec;
    s.scMutedSec += r.muted * calmN * r.sec;
    s.scDeafSec += r.deaf * calmN * r.sec;
    s.scIdle = maxOf(s.scIdle, r.busy === 1 ? null : r.idle);
  }
  const out = [];
  for (const [u, g] of users) {
    const o = { _id: u, n: 0, sec: 0, alone: 0, aloneSec: 0, mutedSec: 0, xp: 0, streakSec: null, ex: 0, exSec: 0, deafSec: 0, liveSec: 0, idle: null, scStreakSec: null, scAloneSec: 0, scMutedSec: 0, scDeafSec: 0, scIdle: null };
    for (const s of g.runs) {
      o.n += s.n; o.sec += s.sec; o.alone += s.alone; o.aloneSec += s.aloneSec; o.mutedSec += s.mutedSec; o.xp += s.xp;
      o.streakSec = maxOf(o.streakSec, s.sec);
      o.ex += s.ex; o.exSec += s.exSec; o.deafSec += s.deafSec; o.liveSec += s.liveSec;
      o.idle = maxOf(o.idle, s.idle);
      o.scStreakSec = maxOf(o.scStreakSec, s.scSec);
      o.scAloneSec += s.scAloneSec; o.scMutedSec += s.scMutedSec; o.scDeafSec += s.scDeafSec;
      o.scIdle = maxOf(o.scIdle, s.scIdle);
    }
    out.push(o);
  }
  return out;
}

// 하루 최대(음성 시간, 초) · 채팅 수(XP 를 받은 채팅 — 쿨타임에 걸린 메시지는 로그가 없다) · 로그에 남은 이름
export function dailyPipeline({ since }) {
  return [
    { $match: { reason: { $in: ["voice", "chat"] }, createdAt: { $gte: since } } },
    {
      $group: {
        _id: { u: "$userId", d: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "+09:00" } } },
        v: { $sum: { $cond: [{ $eq: ["$reason", "voice"] }, SEC, 0] } },
        c: { $sum: { $cond: [{ $eq: ["$reason", "chat"] }, 1, 0] } },
        name: { $max: "$displayName" },
      },
    },
    { $group: { _id: "$_id.u", dayMax: { $max: "$v" }, chat: { $sum: "$c" }, name: { $max: "$name" } } },
  ];
}

// 📌 의심 점수 = 최장 연속 + 혼자 시간 + 음소거 시간 + 헤드셋 끔 시간 + 최장 무활동 (모두 시간 단위, 소수 첫째 자리)
//    오래 붙어 있을수록 · 혼자일수록 · 마이크 · 헤드셋을 끈 채일수록 · 아무것도 안 한 채 오래일수록 오른다.
//    함께 잠수하는 무리(혼자 0)는 최장 연속 · 음소거 · 헤드셋 · 무활동이 잡는다. 헤드셋 · 무활동은 ctx 줄에서만 센다
//    📌 2026-10-04 "화면 공유·캠·채팅을 한 시간은 점수에서 빼거나" — 화면 공유 · 캠(ctx.live)을 켠 줄 · 그 줄 시간 안에 채팅한 줄(채팅 지급 로그)의
//       시간은 다섯 값 모두에서 뺀다(최장 연속은 그 연속 구간에서 뺀 시간, 무활동은 그 줄을 건너뛴 최댓값 — voicePipeline 의 sc…).
//       표의 다른 칸(연속 · 혼자 · 음소거 · 헤드셋 · 무활동 · 화면·캠)은 그대로 전체 시간으로 보여 주고 정렬한다
export const scoreOf = (r) => Math.round((r.scStreakSec + r.scAloneSec + r.scMutedSec + r.scDeafSec + r.scIdleSec) / 360) / 10;

// 최장 무활동(분 → 초) — 모르면(값이 없음) null
const idleSecOf = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.round(Number(v) * 60)));

// 두 집계 + 이름을 유저 한 줄로. names: Map(userId → { displayName, username })
export function mergeActivity(voiceRows, dailyRows, names) {
  const byId = new Map();
  const row = (id) => {
    if (!byId.has(id)) {
      byId.set(id, {
        userId: id, voiceN: 0, voiceSec: 0, aloneN: 0, aloneSec: 0, mutedSec: 0, streakSec: 0, dayMaxSec: 0, chatN: 0, voiceXp: 0, logName: "",
        exactN: 0, exactSec: 0, deafSec: 0, liveSec: 0, idleSec: null,
        scStreakSec: 0, scAloneSec: 0, scMutedSec: 0, scDeafSec: 0, scIdleSec: 0,
      });
    }
    return byId.get(id);
  };
  for (const v of voiceRows) {
    if (!v._id) continue;
    Object.assign(row(v._id), {
      voiceN: v.n || 0,
      voiceSec: v.sec || 0,
      aloneN: v.alone || 0,
      aloneSec: v.aloneSec || 0,
      mutedSec: v.mutedSec || 0,
      streakSec: v.streakSec || 0,
      voiceXp: v.xp || 0,
      exactN: v.ex || 0,
      exactSec: v.exSec || 0,
      deafSec: v.deafSec || 0,
      liveSec: v.liveSec || 0,
      idleSec: idleSecOf(v.idle),
      scStreakSec: v.scStreakSec || 0,
      scAloneSec: v.scAloneSec || 0,
      scMutedSec: v.scMutedSec || 0,
      scDeafSec: v.scDeafSec || 0,
      scIdleSec: idleSecOf(v.scIdle) || 0,
    });
  }
  for (const d of dailyRows) {
    if (!d._id) continue;
    Object.assign(row(d._id), { dayMaxSec: d.dayMax || 0, chatN: d.chat || 0, logName: d.name || "" });
  }
  return [...byId.values()].map((r) => {
    const n = names.get(r.userId) || {};
    return {
      userId: r.userId,
      displayName: n.displayName || r.logName || n.username || r.userId,
      username: n.username || "",
      voiceN: r.voiceN,
      voiceSec: r.voiceSec,
      dayMaxSec: r.dayMaxSec,
      streakSec: r.streakSec,
      aloneN: r.aloneN,
      aloneSec: r.aloneSec,
      aloneRate: r.voiceSec ? Math.round((r.aloneSec / r.voiceSec) * 1000) / 10 : 0, // % (시간 기준)
      mutedSec: r.mutedSec,
      mutedRate: r.voiceSec ? Math.round((r.mutedSec / r.voiceSec) * 1000) / 10 : 0, // % (시간 기준)
      // ctx 줄 — exactN 0 이면 헤드셋 · 무활동 · 화면·캠은 모른다(화면은 "—"). approx: 예전 줄이 섞여 혼자 · 음소거에 근사가 들었다
      exactN: r.exactN,
      approx: r.voiceN > r.exactN,
      deafSec: r.deafSec,
      deafRate: r.exactSec ? Math.round((r.deafSec / r.exactSec) * 1000) / 10 : 0, // % (ctx 줄 시간 기준)
      liveRate: r.exactSec ? Math.round((r.liveSec / r.exactSec) * 1000) / 10 : 0, // % (ctx 줄 시간 기준)
      idleSec: r.idleSec, // 최장 무활동 — null 이면 모름(재시작 뒤 아직 활동 기록이 없던 줄뿐)
      chatN: r.chatN,
      voiceXp: r.voiceXp,
      score: scoreOf(r),
    };
  });
}

// 정렬 — 고른 값이 큰 순, 같으면 의심 점수 · 음성 시간 순
const SORT_KEY = {
  score: "score", moves: "moves", voice: "voiceSec", dayMax: "dayMaxSec", streak: "streakSec", alone: "aloneRate", muted: "mutedRate",
  deaf: "deafRate", idle: "idleSec", live: "liveRate", chat: "chatN", xp: "voiceXp",
};
export function sortActivity(rows, sort) {
  const k = SORT_KEY[sort] || "score";
  return rows.slice().sort((a, b) => b[k] - a[k] || b.score - a.score || b.voiceSec - a.voiceSec || String(a.userId).localeCompare(String(b.userId)));
}
