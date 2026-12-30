// 📌 2026-12-28 역할 「착용」 — 운영자 "역할 착용 시 그 역할이 착용될 수 있도록" · "하나만, 만들어". 규칙만(순수 함수, DB · 디스코드 없음)
//    ⚠️ 봇 사본 bot/src/roleWear.js 와 글자 그대로 같아야 한다(scripts/test-role-wear.mjs 가 본다)
//    · 역할 유형 아이템(어미 펭귄 등)은 착용한 동안만 디스코드 역할이 붙는다. 한 번에 하나 — 다른 것을 착용하면 앞의 것은 빠진다. 능력도 착용 중에만
//    · 늘 붙어 있는 역할은 뺀다: 등급(레벨 보상) · 서포터즈 · RANKER · 인증 · 부스터 등(exclude) · 디스코드가 관리하는 역할 · 봇이 못 건드리는 높은 역할
//    · 운영 권한이 있는 역할도 뺀다 — 벗어 둔 운영진 역할을 다시 껴 권한을 되찾지 못하게
//    · 벗은 역할은 UserXp.roleWear 에 남는다: off(구매 기록이 있는 역할 — 벗어 둠) · kept(기록 없이 디스코드 역할로만 갖고 있던 것 — 이 줄이 유일한 보유 근거)

// 추방 · 차단 · 관리자 · 채널 관리 · 서버 관리 · 메시지 관리 · 역할 관리 · 타임아웃(app/api/admin/role-migration 과 같은 기준)
export const STAFF_PERMS = [1, 2, 3, 4, 5, 13, 28, 40].reduce((a, b) => a | (BigInt(1) << BigInt(b)), BigInt(0));
export function isStaffPerms(perms) {
  try {
    return (BigInt(perms ?? 0) & STAFF_PERMS) !== BigInt(0);
  } catch {
    return true; // 권한을 못 읽으면 착용 대상에서 뺀다
  }
}

// 착용할 수 있는 역할 id — items: 역할이 걸린 아이템 전부(숨긴 것 · 다른 유형 포함), roleOf(id): 디스코드 역할 { id, managed, permissions, position }, exclude: 늘 붙어 있는 역할, botTop: 봇의 가장 높은 역할 자리
export function wearableRoles({ items, roleOf, exclude, guildId = "", botTop = 0 }) {
  const out = new Set();
  // 숨긴 아이템뿐이거나 역할이 아닌 아이템으로 보이는 역할은 뺀다 — 벗으면 인벤토리에 안 보이거나 다시 착용할 단추가 없다
  const other = new Set((items || []).filter((it) => it?.roleId && it.visible !== false && it.type !== "role").map((it) => String(it.roleId)));
  for (const it of items || []) {
    const id = it?.type === "role" && it.roleId && it.visible !== false && !other.has(String(it.roleId)) ? String(it.roleId) : "";
    const role = id && id !== guildId && !exclude.has(id) ? roleOf(id) : null;
    if (role && !role.managed && role.position < botTop && !isStaffPerms(role.permissions)) out.add(id);
  }
  return out;
}

// 벗어 둔 역할 — 디스코드에 실제로 있으면(직접 다시 받음) 착용 중으로 본다. held 를 모르면(null) 적힌 그대로
export const offNow = (off, held) => new Set([...(off || [])].map(String).filter((id) => !held?.has(id)));

// 착용(on) · 해제 한 번에 할 일 — held: 디스코드에 가진 역할, bought: 살아 있는 구매 기록이 있는 역할, kept: 기록 없이 벗어 둔 역할
//    반환 { add, remove, off, kept }: 붙일 역할 · 뗄 역할 · 떼기 전에 남길 기록. 가진 역할이 아니면 null
export function wearPlan({ on, roleId, held, wearable, bought, kept }) {
  if (!wearable.has(roleId) || !(held.has(roleId) || bought.has(roleId) || kept.has(roleId))) return null;
  const remove = on ? [...held].filter((r) => r !== roleId && wearable.has(r)) : held.has(roleId) ? [roleId] : [];
  return { add: on && !held.has(roleId) ? [roleId] : [], remove, off: remove.filter((r) => bought.has(r)), kept: remove.filter((r) => !bought.has(r)) };
}

// 새로 받은 역할(구매 · 지급)을 바로 붙일까 — 이미 다른 역할을 착용 중이거나, 벗어 둔 역할의 기간 연장이면 인벤토리에만 둔다
export function wearOnGrant({ roleId, renew = false, held, wearable, off }) {
  if (!wearable.has(roleId) || held.has(roleId)) return true;
  if (renew && off.has(roleId)) return false;
  return ![...held].some((r) => wearable.has(r));
}
