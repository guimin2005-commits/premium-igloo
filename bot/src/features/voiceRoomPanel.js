// ── 음성 방 조작판 (방 채팅의 메시지 하나 + 버튼 · 입력창) ──────────────────
//    📌 2026-11-15 운영자 승인안(docs/superpowers/specs/2026-11-15-voice-rooms-design.md):
//       버튼은 [이름][인원][잠금][숨김] + [방장 위임]. 방장만 누른다. 이름 · 인원 · 잠금 · 숨김은 방장이 가진 아이템 「권한」 효과
//       (voiceRoomName · voiceRoomLimit · voiceRoomLock · voiceRoomHide — itemEffects.js perksOf().access)가 있어야 열린다.
//       방장 위임은 무료. 초대 · 내보내기 · 차단은 서포터즈 · 부스터 권한이라 없다.
//    방 상태 · 저장 · 권한 적용은 features/voiceRooms.js 가 ctx 로 넘긴다(서로 import 하지 않게)
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder,
} from "discord.js";
import { perksOf } from "../itemEffects.js";
import { SITE_URL } from "../botMessages.js";
import { PREFIX, NAME_MAX, RENAME_WINDOW_MS, roomName, cleanBody, parseLimit, renameWaitMs, roomState, bodyOfName } from "../voiceRooms/logic.js";

const ID = "vr:";
const COLOR = 0xe91e3f;
// 버튼 → 필요한 권한 효과 · 안내에 쓰는 이름
const NEED = {
  name: { key: "voiceRoomName", label: "이름" },
  limit: { key: "voiceRoomLimit", label: "인원" },
  lock: { key: "voiceRoomLock", label: "잠금" },
  hide: { key: "voiceRoomHide", label: "숨김" },
};
const NAME_ERR = { empty: "이름을 적어 주세요", long: "이름이 너무 길어요", number: "다른 채널 번호는 쓸 수 없어요", banned: "쓸 수 없는 말이 들어 있어요" };

export const bodyOf = (name) => bodyOfName(name); // 앞 아이콘(🎧┆ · 잠기면 🔒┆)을 뗀 본문
const humans = (ch) => [...(ch?.members?.values?.() || [])].filter((m) => !m.user?.bot);

// 📌 2026-12-05 운영자 "이모지 전부 없애기" · "권한이 없을 경우 잠금 처리로 보이기" — 버튼은 글자만.
//    조작판은 모두가 같은 메시지를 보므로 「지금 방장」이 가진 권한(perksOf().access)으로 버튼을 잠근다(disabled — 회색 · 못 누름).
//    방장이 없거나 조작판 금지(o.panelBlocked)면 네 버튼 모두 잠금. 방장 위임은 늘 열림(방장이 아니면 누를 때 안내)
const ACTS = ["name", "limit", "lock", "hide"];
// 📌 2026-12-05 운영자 "대장 펭귄 가지거나 관리 펭귄 가진 역할은 모두 걍 모든 권한 사용 가능하게" — 이 역할이 있으면 아이템 없이 네 권한 모두
const STAFF_ROLE_IDS = ["1066677214977986590", "1067502985057407056", "1417951357314273282"]; // 대장 펭귄 · 관리 펭귄 · 서포터즈(12/05 운영자 "서포터즈도 넣어")
const ALL_ACCESS = ACTS.map((a) => NEED[a].key);
const isStaff = (m) => !!m?.roles?.cache && STAFF_ROLE_IDS.some((id) => m.roles.cache.has(id));
const accessOf = (m) => (!m ? [] : isStaff(m) ? ALL_ACCESS : perksOf(m).access);
// 📌 2026-12-05 운영자 "방장 넘기기(→ 12/05 「방장 위임」으로 이름 바꿈) 맨 뒤에 권한 구매하기 버튼 만들어서 상점 연결" · "음성채널이 아니라 권한 상품으로" — ARCTIC 「권한」 탭(?type=perk)
const SHOP_URL = `${SITE_URL}/arctic?type=perk`;
export function panelLocks(room, ch, o = {}) {
  const owner = room.ownerId ? ch?.guild?.members?.cache?.get(room.ownerId) : null;
  const access = accessOf(owner);
  return ACTS.filter((a) => o.panelBlocked || !access.includes(NEED[a].key)).join(",");
}

// 조작판 메시지 — 정보 칸(방장 · 인원 · 상태) + 버튼 두 줄. 잠금 · 숨김이 켜져 있으면 그 버튼을 파랗게(글자는 그대로)
export function panelPayload(room, ch, o = {}) {
  const locked = new Set(panelLocks(room, ch, o).split(",").filter(Boolean));
  const n = humans(ch).length;
  const limit = Number(ch?.userLimit) || 0;
  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(bodyOf(ch?.name) || `VOICE #${room.num}`)
    .addFields(
      { name: "방장", value: room.ownerId ? `<@${room.ownerId}>` : "없음", inline: true },
      { name: "인원", value: `${n} / ${limit ? limit : "제한 없음"}`, inline: true },
      { name: "상태", value: roomState(room), inline: true },
    );
  const btn = (id, label, on = false) =>
    new ButtonBuilder().setCustomId(`${ID}${id}`).setLabel(label).setStyle(on ? ButtonStyle.Primary : ButtonStyle.Secondary).setDisabled(locked.has(id));
  return {
    embeds: [embed],
    components: [
      new ActionRowBuilder().addComponents(btn("name", "이름"), btn("limit", "인원"), btn("lock", "잠금", room.locked), btn("hide", "숨김", room.hidden)),
      new ActionRowBuilder().addComponents(btn("owner", "방장 위임"), new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("권한 구매하기").setURL(SHOP_URL)),
    ],
    allowedMentions: { parse: [] },
  };
}

const say = (i, content, extra = {}) => {
  const body = { content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] }, ...extra };
  return i.deferred || i.replied ? i.followUp(body) : i.reply(body);
};
const shopRow = () =>
  new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("권한 구매하기").setURL(SHOP_URL));

/**
 * 조작판 버튼 · 입력창 · 고르기 처리. vr: 로 시작하지 않으면 false.
 * @param ctx { getRoom(channelId), save(room, fields), refresh(channelId), applyAccess(room, ch), serial(label, fn), log(room, kind, o),
 *              naming(room) → { base, banned }, sanctionOf(userId, kind) → 살아 있는 음성채널 제재 | null, onBannedName(member) }
 *    📌 2026-11-15 조작판 금지(vcpanel)면 버튼을 못 쓴다 · 생성 금지(vcban)인 사람에게는 넘길 수 없다(운영자 "2번은 방 생성 금지일 때 적용") · 금칙어 이름은 시도를 센다(자동 생성 금지)
 *    잠금 · 숨김 · 이름 · 인원 · 방장 바꾸기는 serial(채널 상태 한 줄 대기열) 안에서 — 빨리 두 번 눌러도 한 번씩 차례로
 */
export async function handlePanelInteraction(i, ctx) {
  const cid = String(i.customId || "");
  if (!cid.startsWith(ID)) return false;
  const parts = cid.slice(ID.length).split(":"); // 버튼: [동작] · 입력창: ["m", 동작, 채널] · 고르기: ["s", "owner", 채널]
  const chId = parts.length >= 3 ? parts[2] : i.channelId;
  const room = ctx.getRoom(chId);
  const ch = i.guild?.channels?.cache?.get(chId);
  try {
    if (!room || !ch) return await say(i, "닫힌 채널이에요"), true;
    if (i.user.id !== room.ownerId) return await say(i, "방장만 쓸 수 있어요"), true;
    if (ctx.sanctionOf(i.user.id, "vcpanel")) return await say(i, "조작판 사용이 제한되어 있어요"), true;
    const act = parts.length >= 3 ? parts[1] : parts[0];
    const need = NEED[act];
    if (need && !accessOf(i.member).includes(need.key)) {
      return await say(i, `「${need.label}」 권한이 없어요`, { components: [shopRow()] }), true;
    }

    // ── 버튼 ──
    if (i.isButton()) {
      if (act === "name") {
        const wait = renameWaitMs((room.renames || []).map((d) => new Date(d).getTime()), Date.now());
        if (wait > 0) return await say(i, `이름은 ${Math.ceil(wait / 60000)}분 뒤에 다시 바꿀 수 있어요`), true;
        const input = new TextInputBuilder().setCustomId("v").setLabel("방 이름").setStyle(TextInputStyle.Short)
          .setRequired(true).setMaxLength(NAME_MAX - [...PREFIX].length).setValue(bodyOf(ch.name).slice(0, NAME_MAX - [...PREFIX].length));
        await i.showModal(new ModalBuilder().setCustomId(`${ID}m:name:${chId}`).setTitle("이름").addComponents(new ActionRowBuilder().addComponents(input)));
        return true;
      }
      if (act === "limit") {
        const input = new TextInputBuilder().setCustomId("v").setLabel("인원 (0 = 제한 없음)").setStyle(TextInputStyle.Short)
          .setRequired(true).setMaxLength(2).setValue(String(Number(ch.userLimit) || 0));
        await i.showModal(new ModalBuilder().setCustomId(`${ID}m:limit:${chId}`).setTitle("인원").addComponents(new ActionRowBuilder().addComponents(input)));
        return true;
      }
      if (act === "lock" || act === "hide") {
        await i.deferReply({ flags: MessageFlags.Ephemeral });
        const field = act === "lock" ? "locked" : "hidden";
        const msg = await ctx.serial("조작판 잠금 숨김", async () => {
          const next = !room[field];
          await ctx.applyAccess({ ...room, [field]: next }, ch);
          await ctx.save(room, { [field]: next });
          if (act === "lock") await ctx.syncLockName(room, ch); // 앞 아이콘 🎧┆ ↔ 🔒┆ — 이름 제한에 걸리면 다음 정리 때
          ctx.log(room, act === "lock" ? (next ? "lock" : "unlock") : next ? "hide" : "unhide", { by: "owner", userId: i.user.id, userName: i.member?.displayName || "" });
          ctx.refresh(chId, true);
          return act === "lock" ? (next ? "채널을 잠갔어요" : "잠금을 풀었어요") : next ? "채널을 숨겼어요" : "숨김을 풀었어요";
        });
        await i.editReply({ content: msg || "처리 중 오류가 났어요" });
        return true;
      }
      if (act === "owner") {
        // 📌 2026-12-05 운영자 "서버 전체 채널 인원이 아닌, 해당 음성채널에 있는 인원으로" — 디스코드 유저 고르기(서버 전체) 대신 이 채널 사람 목록(최대 25)
        const cand = humans(ch).filter((m) => m.id !== i.user.id && !ctx.sanctionOf(m.id, "vcban")).slice(0, 25);
        if (!cand.length) return await say(i, "위임할 사람이 없어요"), true;
        const pick = new StringSelectMenuBuilder().setCustomId(`${ID}s:owner:${chId}`).setPlaceholder("새 방장").setMinValues(1).setMaxValues(1)
          .addOptions(cand.map((m) => ({ label: String(m.displayName || m.user?.username || m.id).slice(0, 100), value: m.id })));
        await say(i, "새 방장을 고르세요", { components: [new ActionRowBuilder().addComponents(pick)] });
        return true;
      }
      return true;
    }

    // ── 입력창 ──
    if (i.isModalSubmit()) {
      const v = i.fields.getTextInputValue("v");
      if (act === "name") {
        const wait = renameWaitMs((room.renames || []).map((d) => new Date(d).getTime()), Date.now());
        if (wait > 0) return await say(i, `이름은 ${Math.ceil(wait / 60000)}분 뒤에 다시 바꿀 수 있어요`), true;
        const naming = ctx.naming(room);
        const r = cleanBody(v, room.num, naming);
        if (r.error === "banned" && i.member) ctx.onBannedName(i.member);
        if (r.error) return await say(i, NAME_ERR[r.error]), true;
        await i.deferReply({ flags: MessageFlags.Ephemeral });
        // 📌 바꾼 시각을 먼저 적어 둔다 — 빨리 두 번 보내도 세 번째가 디스코드 대기(최대 10분)에 걸리지 않게. 실패하면 되돌린다
        const msg = await ctx.serial("조작판 이름", async () => {
          const now = Date.now();
          const before = (room.renames || []).map((d) => new Date(d).getTime()).filter((t) => now - t < RENAME_WINDOW_MS);
          const wait2 = renameWaitMs(before, now);
          if (wait2 > 0) return `이름은 ${Math.ceil(wait2 / 60000)}분 뒤에 다시 바꿀 수 있어요`;
          const old = ch.name;
          const name = roomName(room.num, r.body, naming.base, !!room.locked);
          await ctx.save(room, { renames: [...before, now].map((t) => new Date(t)) });
          try {
            await ch.setName(name);
          } catch (e) {
            console.error(`음성채널 이름 바꾸기 실패 (${ch.id}):`, e?.message || e);
            await ctx.save(room, { renames: before.map((t) => new Date(t)) });
            return "이름을 바꾸지 못했어요";
          }
          await ctx.save(room, { name });
          ctx.log(room, "rename", { by: "owner", userId: i.user.id, userName: i.member?.displayName || "", detail: `${old} → ${name}`, name });
          ctx.refresh(chId, true);
          return "이름을 바꿨어요";
        });
        await i.editReply({ content: msg || "처리 중 오류가 났어요" });
        return true;
      }
      if (act === "limit") {
        const n = parseLimit(v);
        if (n == null) return await say(i, "0부터 99까지 숫자로 적어 주세요"), true;
        await i.deferReply({ flags: MessageFlags.Ephemeral });
        const msg = await ctx.serial("조작판 인원", async () => {
          await ch.setUserLimit(n);
          await ctx.save(room, { limit: n });
          ctx.log(room, "limit", { by: "owner", userId: i.user.id, userName: i.member?.displayName || "", detail: n ? `${n}명` : "제한 없음" });
          ctx.refresh(chId, true);
          return n ? `인원을 ${n}명으로 정했어요` : "인원 제한을 풀었어요";
        });
        await i.editReply({ content: msg || "처리 중 오류가 났어요" });
        return true;
      }
      return true;
    }

    // ── 방장 고르기 ──
    if (i.isStringSelectMenu() && act === "owner") {
      const to = i.values?.[0];
      const here = humans(ch).map((m) => m.id);
      if (!to || to === i.user.id || !here.includes(to)) return await say(i, "채널에 있는 사람만 고를 수 있어요"), true;
      if (ctx.sanctionOf(to, "vcban")) return await say(i, "그 사람은 방장이 될 수 없어요"), true;
      const toName = ch.members.get(to)?.displayName || "";
      await ctx.serial("조작판 방장", async () => {
        await ctx.save(room, { ownerId: to, ownerName: toName });
        ctx.log(room, "owner", { by: "owner", userId: i.user.id, userName: i.member?.displayName || "", detail: `${i.member?.displayName || "-"} → ${toName || "-"}` });
        ctx.refresh(chId, true);
      });
      await i.update({ content: "방장을 위임했어요", components: [] });
      return true;
    }
    return true;
  } catch (e) {
    console.error(`음성 방 조작판 오류 (${cid}):`, e?.message || e);
    if (i.deferred && !i.replied) await i.editReply({ content: "처리 중 오류가 났어요" }).catch(() => {});
    else if (!i.replied) await say(i, "처리 중 오류가 났어요").catch(() => {});
    return true;
  }
}
