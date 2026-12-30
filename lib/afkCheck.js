// 📌 잠수 확인(봇 bot/src/features/afkCheck.js) — 제재 중 첫 확인 시간 계산을 사이트에서도 같은 식으로(관리 › 제재 기록 「다음 첫 확인」).
//    2026-10-13 운영자 "제재 먹은 인원은 1회 · 2회 · 3회 반복 잠수 채널로 이동되면 잠수 메시지 오는 시간을 5분씩 줄여 10분까지" —
//    기본(BotSetting.afkCheckSanctionMin, 30분)에서 제재 중 이동 횟수(UserXp.afkSanctionMoves) × 5분을 빼고 10분 아래로는 안 내려간다
//    (관리자가 기본을 10분보다 짧게 잡았으면 그 값이 바닥). 횟수는 저절로 지우지 않는다 — 관리 화면에서 관리자가 지운다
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

// 제재받은 사람 — 봇과 같은 조건: 음성 XP 정지 중이거나 XP 획득 중단 기록이 있는 사람(지금 · 예약 · 기간이 끝났지만 해제하지 않은 것)
export const SANCTIONED_QUERY = { $or: [{ voiceXpOff: true }, { xpStopUntil: { $ne: null } }] };
