// 📌 2026-11-14 운영팀 알림(서버 전용) — 관리 › 유저 조회 제재 창의 알림 발송(app/api/admin/sanctions)이 쓴다.
//    관리 › 알림 발송(app/api/notifications POST)과 같은 모양: 사이트 알림함 한 건(본문 원본) + 디스코드 DM 「새 알림」 안내.
//    다른 점(운영자 지시 — .claude/mockups/supporters/sanction-musun.cjs): 발신자 칸(sentBy)을 비워 「고급 이글루 운영팀」으로만 보이고,
//    DM 단추 주소는 요청 도메인이 아니라 본 사이트(SITE_URL)로 고정 — 테스트 사이트에서 보내도 단추가 localhost 로 가지 않는다
import { connectToDatabase } from "@/lib/mongodb";
import { SITE_URL } from "@/lib/botMessages";
import Notification from "@/models/Notification";

// 디스코드 DM 한 통 — body 는 메시지 본문(embeds · components). 던지지 않고 보냈는지만 돌려준다
async function postDM(userId, body) {
  try {
    const token = process.env.DISCORD_BOT_TOKEN;
    if (!token || !userId) return false;
    const dmRes = await fetch("https://discord.com/api/v10/users/@me/channels", {
      method: "POST",
      headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ recipient_id: userId }),
      signal: AbortSignal.timeout(8000),
    });
    if (!dmRes.ok) return false;
    const dm = await dmRes.json();

    const msgRes = await fetch(`https://discord.com/api/v10/channels/${dm.id}/messages`, {
      method: "POST",
      headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    return msgRes.ok;
  } catch {
    return false;
  }
}

// 디스코드 DM — app/api/notifications/route.ts sendDiscordDM 과 같은 임베드 · 단추
function sendDM(userId, type, title) {
  const link = `${SITE_URL}/profile?tab=notice`;
  return postDM(userId, {
    embeds: [
      {
        title: "📬 고급 이글루 · 새 알림이 도착했어요",
        description: `**[${type}] ${title}**\n\n자세한 내용은 아래 버튼(또는 사이트 프로필 → 알림함)에서 확인해 주세요.`,
        color: 15286591, // #e91e3f
        url: link,
        footer: { text: "고급 이글루 운영팀" },
        timestamp: new Date().toISOString(),
      },
    ],
    components: [{ type: 1, components: [{ type: 2, style: 5, label: "사이트에서 확인하기", url: link }] }],
  });
}

// 반환 { inboxId: 알림 문서 id | null, dmSent }. 던지지 않는다 — 알림이 실패해도 제재 처리는 이어 간다
//    inbox: 알림함에 남김 · dm: 디스코드 DM 안내까지(DM 을 먼저 보내 dmSent 를 알림 문서에 함께 적는다)
export async function sendAdminNotice({ userId, name, type = "제재", title, content, detail = [], inbox = true, dm = true }) {
  const t = String(title || "").trim();
  const dmSent = dm ? await sendDM(String(userId || ""), type, t) : false;
  let inboxId = null;
  if (inbox) {
    try {
      await connectToDatabase();
      const doc = await Notification.create({
        recipientName: String(name || userId || ""),
        recipientId: String(userId || ""),
        type,
        title: t,
        content: String(content || "").trim(),
        dmSent,
        sentBy: "",
        source: "",
        kind: "",
        detail: Array.isArray(detail) ? detail : [],
        expireAt: null,
      });
      inboxId = String(doc._id);
    } catch (e) {
      console.error("운영팀 알림 저장 오류:", e);
    }
  }
  return { inboxId, dmSent };
}

// 📌 2026-12-05 서포터즈 평가 지급 알림(운영자 "갠디 알람 보내고") — 관리 › 서포터즈 › 평가에서 지급하면 본인에게 DM 한 통 + 알림함 한 줄.
//    DM 은 평가 결과(등급 · 점수 · 보상)를 칸으로 바로 보이고, 단추는 서포터즈 「평가」 탭(영수증). 단추 주소는 본 사이트(SITE_URL)로 고정.
//    알림함은 칩 「지급」 · 작은 글자 「서포터즈 평가」(lib/inboxKinds.js supporterEval) · 같은 단추. 화면 글이라 가운데 점 없이
//    반환 { dmSent }. 던지지 않는다 — 알림이 실패해도 지급은 끝난 일이다
const EVAL_PATH = "/supporters?tab=evals";
export async function sendSupporterEvalNotice({ userId, name, month, grade, total, xp, point }) {
  const id = String(userId || "");
  const m = Number(String(month || "").split("-")[1]) || 0;
  const title = `${m}월 서포터즈 평가`;
  const g = String(grade || "").trim() || "—";
  const score = Number.isFinite(total) ? `${total} / 100` : "";
  const x = Math.max(0, Math.floor(Number(xp) || 0));
  const p = Math.max(0, Math.floor(Number(point) || 0));
  const reward = [x > 0 ? `+${x.toLocaleString("ko-KR")} XP` : "", p > 0 ? `+${p.toLocaleString("ko-KR")} 빙옥` : ""].filter(Boolean);
  const link = `${SITE_URL}${EVAL_PATH}`;

  const dmSent = await postDM(id, {
    embeds: [
      {
        title: `📋 ${title}`,
        description: "평가가 나왔어요. 점수 내역은 아래 단추에서 확인해 주세요.",
        color: 0x3f83b8, // 서포터즈 파랑(app/supporters BLUE)
        url: link,
        fields: [
          { name: "등급", value: `**${g}**`, inline: true },
          ...(score ? [{ name: "점수", value: score, inline: true }] : []),
          { name: "보상", value: reward.length ? reward.join("\n") : "없음", inline: true },
        ],
        footer: { text: "고급 이글루 운영팀" },
        timestamp: new Date().toISOString(),
      },
    ],
    components: [{ type: 1, components: [{ type: 2, style: 5, label: "평가 보기", url: link }] }],
  });

  try {
    await connectToDatabase();
    await Notification.create({
      recipientName: String(name || id),
      recipientId: id,
      type: "안내",
      title,
      summary: [`${g}등급`, score ? `${total}점` : "", ...reward].filter(Boolean).join(", "),
      content: `${m}월 서포터즈 평가가 나왔습니다. 점수 내역은 서포터즈 평가 탭에서 확인할 수 있습니다.`,
      dmSent,
      sentBy: "",
      source: "site",
      kind: "supporterEval",
      link: { label: "평가 보기", url: EVAL_PATH },
      detail: [
        { name: "등급", value: g },
        ...(score ? [{ name: "점수", value: score }] : []),
        { name: "보상", value: reward.length ? reward.join(", ") : "없음" },
      ],
      expireAt: null,
    });
  } catch (e) {
    console.error("서포터즈 평가 알림 저장 오류:", e);
  }
  return { dmSent };
}
