// 📌 운영팀 알림의 디스코드 DM 모양 한 곳 — 보내는 쪽(lib/adminNotice.js · 단체 발송 app/api/admin/notices)과 화면 미리보기(app/admin/notify/previews.tsx)가 같이 쓴다.
//    안내 · 축하 · 일반 → 제목 · 본문 · 단추까지 DM 한 통에 / 경고 · 제재 → 「새 알림」 안내만(내용은 사이트 알림함에서)
//    주소는 요청 도메인이 아니라 본 사이트(SITE_URL)로 고정 — 테스트 사이트에서 보내도 단추가 localhost 로 가지 않는다
import { SITE_URL } from "@/lib/botMessages";
import { cutSummary, toDiscordText } from "@/lib/noticeDiscord";
import { isWarnType } from "@/lib/noticeKinds";

const INBOX_URL = `${SITE_URL}/profile?tab=notice`;
const COLOR = 15286591; // #e91e3f

// 강조(==글==)와 굵게(**글**)를 겹쳐 쓰면 별표가 네 개가 된다 — 겹친 쪽을 벗긴 뒤 바꾼다
const flatBold = (s) =>
  String(s || "")
    .replace(/==(.*?)==/g, (_m, x) => `==${x.replace(/\*\*/g, "")}==`)
    .replace(/\*\*(==[^*\n]*==)\*\*/g, "$1");
export const noticeText = (content) => cutSummary(toDiscordText(flatBold(content), { sep: ", " }).text, 3900);

// { ping, title, body, button: { label, url } }
export function noticeDmParts({ type, title, content, link }) {
  if (isWarnType(type)) {
    return {
      ping: true,
      title: "📬 고급 이글루 · 새 알림이 도착했어요",
      body: `**[${type}] ${title}**\n\n자세한 내용은 아래 버튼(또는 사이트 프로필 → 알림함)에서 확인해 주세요.`,
      button: { label: "사이트에서 확인하기", url: INBOX_URL },
    };
  }
  const own = link?.label && link?.url;
  return {
    ping: false,
    title: String(title || ""),
    body: noticeText(content),
    button: own ? { label: link.label, url: `${SITE_URL}${link.url}` } : { label: "사이트에서 확인하기", url: INBOX_URL },
  };
}

// 디스코드 메시지 본문(embeds · components)
export function noticeDmPayload(notice) {
  const p = noticeDmParts(notice);
  return {
    embeds: [{ title: p.title, description: p.body, color: COLOR, url: p.button.url, footer: { text: "고급 이글루 운영팀" }, timestamp: new Date().toISOString() }],
    components: [{ type: 1, components: [{ type: 2, style: 5, label: p.button.label, url: p.button.url }] }],
  };
}
