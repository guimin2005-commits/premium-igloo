// ── 봇 메시지 템플릿 — 관리자 화면에서 고친 디자인 · 문구로 레벨업 · DM · 명령어 응답을 만든다 ──
//  ⚠️ 아래 "공용 블록" 은 사이트 lib/botMessages.js 와 글자 하나까지 같아야 한다 (봇은 별도 배포라 import 불가).
//     한쪽을 고치면 반드시 다른 쪽도 고칠 것.
//  · 60초마다 BotMessage 를 다시 읽는다 — 문서가 없는 키는 기본 디자인
//  · buildMessage(key, vars) → { content?, embeds?, allowedMentions } | null (꺼져 있거나 보낼 게 없으면 null)
//  · buildMessageWithCard(key, vars, cardData) → 위 모양 + files(card.png) — 카드 키(CARD_KEYS) · 카드 켜짐일 때 (bot/src/botCards.js)
//  · loadTemplate(key) · buildMessageFrom(key, template, vars) — DB 에서 바로 읽은 디자인 · 글마다 고친 디자인으로 (사이트 공지 features/noticeAnnounce.js)
//  · 관리자 테스트 발송(BotMessageTest)을 10초마다 관리자 DM 으로 보낸다
import mongoose from "mongoose";
import { EmbedBuilder } from "discord.js";
import { getSettings } from "./botSettings.js";
import { perksOf, pickBadgeIds, pickCardSkin, pickCardScene, pickCardBar, pickAvatarFrame, withSeasonFrame, withSeasonSkin } from "./itemEffects.js";
import { Item, UserXp } from "./db.js";
import { config } from "./config.js";

// ⚠️ 사이트 lib/voiceTiers.js 의 VOICE_TIERS(이름 · 시작 레벨 · 색)를 옮긴 사본 — 한쪽만 고치지 말 것
const TIERS = [
  { key: "iron",        name: "아이언",       en: "IRON",        min: 1,   c: "#8a8a8a" },
  { key: "bronze",      name: "브론즈",       en: "BRONZE",      min: 90,  c: "#a06a3c" },
  { key: "silver",      name: "실버",         en: "SILVER",      min: 160, c: "#8d99a6" },
  { key: "gold",        name: "골드",         en: "GOLD",        min: 240, c: "#c39220" },
  { key: "platinum",    name: "플래티넘",     en: "PLATINUM",    min: 330, c: "#3f9e93" },
  { key: "diamond",     name: "다이아몬드",   en: "DIAMOND",     min: 430, c: "#5a6ad8" },
  { key: "master",      name: "마스터",       en: "MASTER",      min: 540, c: "#8557b0" },
  { key: "grandmaster", name: "그랜드마스터", en: "GRANDMASTER", min: 650, c: "#d8352a" },
  { key: "challenger",  name: "챌린저",       en: "CHALLENGER",  min: 760, c: "#2f9cf0" },
  { key: "igloo",       name: "이글루",       en: "IGLOO",       min: 880, c: "#e0609e" },
];

// 레벨 → 등급 { key, name, en, color }
export function tierOf(level) {
  const lv = toLevel(level);
  let t = TIERS[0];
  for (const x of TIERS) if (lv >= x.min) t = x;
  return { key: t.key, name: t.name, en: t.en, color: t.c };
}

// ═══ 공용 블록 시작 — lib/botMessages.js 와 bot/src/botMessages.js 의 이 구간은 글자 하나까지 같아야 한다 ═══

export const SITE_URL = "https://www.premiumigloo.com";
export const BRAND_COLOR = "#e91e3f";
const FOOTER_LEVEL = "고급 이글루 · SYSTEM : LEVEL";
const FOOTER_ARCTIC = "고급 이글루 · ARCTIC";
const LOGO = "{site}/logo.png";

// 📌 디스코드 한도 — 템플릿 원문도, 치환한 결과도 이 길이로 자른다
export const LIMITS = {
  content: 2000,
  title: 256,
  description: 4096,
  fields: 25,
  fieldName: 256,
  fieldValue: 1024,
  footerText: 2048,
  authorName: 256,
  url: 1000,
  total: 6000, // 임베드 하나의 글자 합(제목 · 설명 · 필드 · 푸터 · 작성자)
};

export const MESSAGE_GROUPS = [
  { key: "channel", label: "채널 알림" },
  { key: "dm", label: "DM" },
  { key: "command", label: "명령어 응답" },
];

// 색 고르기 칸의 추천 값 — "tier" 는 레벨 등급 색(변수 level 이 있을 때)
export const COLOR_PRESETS = [
  { value: "tier", label: "등급 색" },
  { value: "#e91e3f", label: "강조" },
  { value: "#c39220", label: "골드" },
  { value: "#3f9e93", label: "민트" },
  { value: "#3f7fc4", label: "블루" },
  { value: "#8557b0", label: "퍼플" },
  { value: "#8a8a8a", label: "회색" },
  { value: "#131313", label: "잉크" },
];

// 진행 막대 — "▰▰▰▱▱▱▱▱▱▱ 30%". 100% 는 가득 찼을 때만 (99.6% 를 100% 로 올리지 않는다)
export function progressBar(ratio, width = 10, { percent = true } = {}) {
  const n = Number(ratio);
  const r = Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
  const w = Math.min(30, Math.max(1, Math.floor(Number(width)) || 10));
  const filled = r >= 1 ? w : Math.floor(r * w);
  const bar = "▰".repeat(filled) + "▱".repeat(w - filled);
  return percent ? `${bar} ${Math.floor(r * 100)}%` : bar;
}

// 날짜 → "2026.10.27 21:00" (KST)
export function formatUntil(d) {
  const t = d == null || d === "" ? NaN : new Date(d).getTime();
  if (!Number.isFinite(t)) return "";
  const k = new Date(t + 9 * 3600e3).toISOString();
  return `${k.slice(0, 4)}.${k.slice(5, 7)}.${k.slice(8, 10)} ${k.slice(11, 16)}`;
}

// "1,234" · 1234 · "Lv.128" → 숫자 (등급 색 판정용)
//   📌 숫자 아닌 글자를 전부 지우면 "Lv.128" 이 ".128"(=0.128) 이 되어 아이언으로 떨어진다 — 쉼표만 지우고 첫 숫자를 읽는다
function toLevel(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const m = String(v ?? "").replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : 0;
}

export const tierColorOf = (level) => tierOf(level).color;

// 모든 키에 들어가는 변수
export const COMMON_VARS = [
  { name: "user", label: "멘션", sample: "@펭귄" },
  { name: "name", label: "표시 이름", sample: "펭귄" },
  { name: "username", label: "사용자명", sample: "penguin" },
  { name: "avatar", label: "아바타 주소", sample: "https://cdn.discordapp.com/embed/avatars/0.png" },
  { name: "server", label: "서버 이름", sample: "고급 이글루" },
  { name: "site", label: "사이트 주소", sample: SITE_URL },
];

// 필드 한 줄 — { name, value, inline }
const f = (name, value, inline = true) => ({ name, value, inline });

// 임베드 기본 모양 — 키마다 필요한 칸만 덮어쓴다
const embed = (o) => ({
  on: true,
  color: BRAND_COLOR,
  authorName: "",
  authorIcon: "",
  title: "",
  url: "",
  description: "",
  thumbnail: "",
  image: "",
  footerText: FOOTER_LEVEL,
  footerIcon: LOGO,
  timestamp: false,
  fields: [],
  ...o,
});

const BAR_SAMPLE = progressBar(0.135);

// 📌 메시지 목록 — 키 · 변수 이름은 계약서(3절) 고정. 다른 곳은 이 키와 변수로만 부른다.
//    defaults 는 관리자가 아직 저장하지 않았을 때 쓰는 기본 디자인.
//    카드 키(CARD_KEYS)는 기본으로 이미지 카드를 붙인다(card) — 임베드는 카드와 겹치지 않게 색 막대 · 한 줄 · 푸터만.
//    plainEmbed 는 카드를 끈 예전 모양 — 편집 화면에서 기본 모양 그대로 카드를 끄면 이것으로 바꿔 준다.
export const MESSAGE_DEFS = {
  // ── 채널 알림 ──
  levelUp: {
    group: "channel",
    label: "레벨업",
    desc: "레벨이 오르면 레벨업 채널에 보냅니다.",
    legacyKey: "levelupMessage",
    vars: [
      { name: "level", label: "새 레벨", sample: 128 },
      { name: "prevLevel", label: "이전 레벨", sample: 127 },
      { name: "xp", label: "현재 XP", sample: 1079200 },
      { name: "nextXp", label: "다음 레벨까지 남은 XP", sample: 15561 },
      { name: "tier", label: "등급", sample: "브론즈" },
      { name: "progressBar", label: "진행 막대", sample: BAR_SAMPLE },
    ],
    defaults: {
      enabled: true,
      card: true,
      content: "",
      embed: embed({
        color: "tier",
        description: "{user} 님이 **Lv.{level}** 에 올랐습니다.",
        timestamp: true,
      }),
    },
    plainEmbed: embed({
      color: "tier",
      title: "LEVEL UP",
      description: "{user} 님이 **Lv.{level}** 에 올랐습니다.\n`{progressBar}`  다음 레벨까지 {nextXp} XP",
      thumbnail: "{avatar}",
      timestamp: true,
      fields: [
        f("레벨", "Lv.{prevLevel} → **Lv.{level}**"),
        f("등급", "{tier}"),
        f("현재 XP", "{xp}"),
      ],
    }),
  },
  roleGrant: {
    group: "channel",
    label: "역할 지급",
    desc: "레벨 보상 역할을 받으면 보냅니다.",
    legacyKey: "roleGrantMessage",
    legacyEnabledKey: "roleGrantEnabled",
    vars: [
      { name: "role", label: "역할 이름", sample: "브론즈" },
      { name: "level", label: "레벨", sample: 90 },
    ],
    defaults: {
      enabled: true,
      card: true,
      content: "",
      embed: embed({
        color: "tier",
        description: "{user} 님에게 **{role}** 역할이 지급되었습니다.",
        timestamp: true,
      }),
    },
    plainEmbed: embed({
      color: "tier",
      title: "NEW ROLE",
      description: "{user} 님에게 **{role}** 역할이 지급되었습니다.\n> Lv.{level} 달성 보상",
      thumbnail: "{avatar}",
      timestamp: true,
    }),
  },
  // 📌 음성 자동 출석 — /출석체크(cmdAttend)와 같은 변수 · 같은 카드. 채널은 레벨 설정의 출석 알림 채널(비우면 레벨업 채널)
  autoAttend: {
    group: "channel",
    label: "자동 출석",
    desc: "음성 자동 출석이 되면 출석 알림 채널에 보냅니다.",
    vars: [
      { name: "amount", label: "받은 XP", sample: 10000 },
      { name: "attendCount", label: "누적 출석", sample: 42 },
      { name: "streak", label: "연속 출석", sample: 5 },
      { name: "bestStreak", label: "최고 연속", sample: 12 },
      { name: "streakBonus", label: "연속 보너스 한 줄", sample: "연속 5일 보너스 +3,000 XP" },
    ],
    defaults: {
      enabled: true,
      card: true,
      content: "",
      embed: embed({
        description: "{user} 님 출석 완료 · **+{amount} XP**",
        timestamp: true,
      }),
    },
    plainEmbed: embed({
      authorName: "{name}",
      authorIcon: "{avatar}",
      title: "출석 완료",
      description: "> {streakBonus}",
      timestamp: true,
      fields: [f("받은 XP", "+{amount}"), f("연속 출석", "{streak}일"), f("누적 출석", "{attendCount}일")],
    }),
  },
  rankerAnnounce: {
    group: "channel",
    label: "시즌 RANKER 발표",
    desc: "시즌 결산 때 상위 3인을 알립니다.",
    vars: [
      { name: "season", label: "시즌 번호", sample: 1 },
      { name: "seasonName", label: "시즌 이름", sample: "UP!" },
      { name: "first", label: "1위 멘션", sample: "@북극곰" },
      { name: "second", label: "2위 멘션", sample: "@펭귄" },
      { name: "third", label: "3위 멘션", sample: "@물범" },
      { name: "firstXp", label: "1위 XP", sample: 48210000 },
      { name: "secondXp", label: "2위 XP", sample: 41870500 },
      { name: "thirdXp", label: "3위 XP", sample: 39002300 },
      { name: "role", label: "지급 역할", sample: "RANKER" },
    ],
    defaults: {
      enabled: true,
      card: true,
      content: "{first} {second} {third}",
      embed: embed({
        description: "시즌 {season} 상위 3인입니다. 축하합니다.",
        timestamp: true,
      }),
    },
    plainEmbed: embed({
      authorName: "SEASON {season} · {seasonName}",
      title: "RANKER",
      description: "시즌 {season} 상위 3인입니다. 축하합니다.",
      timestamp: true,
      fields: [
        f("🥇 1위", "{first}\n`{firstXp} XP`"),
        f("🥈 2위", "{second}\n`{secondXp} XP`"),
        f("🥉 3위", "{third}\n`{thirdXp} XP`"),
        f("지급 역할", "{role}", false),
      ],
    }),
  },

  // 📌 사이트 공지 — 글쓰기에서 공지를 올리면 봇이 공지 채널(레벨 설정 noticeChannelId)에 보낸다(bot/src/features/noticeAnnounce.js).
  //    변수는 사이트가 글에서 만든다(lib/noticeDiscord.js). {mention} 은 글마다 고르는 멘션(없음 · @everyone · @here) — 울리는 건 그 선택만
  noticePost: {
    group: "channel",
    label: "공지",
    desc: "사이트 공지를 공지 채널에 보냅니다.",
    vars: [
      { name: "title", label: "제목", sample: "SYSTEM : LEVEL 시즌 2 안내" },
      { name: "summary", label: "본문 요약", sample: "시즌 2 **A New World** 가 시작됩니다.\n• 새 시즌 패스 · 카드 테두리 3종\n• 출석 XP 조정" },
      { name: "url", label: "글 주소", sample: `${SITE_URL}/notice` },
      { name: "tag", label: "태그", sample: "업데이트" },
      { name: "banner", label: "배너 주소", sample: `${SITE_URL}/banners/season2-store-pc.png` },
      { name: "author", label: "작성자", sample: "운영진" },
      { name: "mention", label: "멘션", sample: "@everyone" },
    ],
    defaults: {
      enabled: true,
      content: "{mention}",
      embed: embed({
        authorName: "NOTICE · {tag}",
        title: "{title}",
        url: "{url}",
        description: "{summary}",
        image: "{banner}",
        footerText: "고급 이글루 공식 사이트",
        timestamp: true,
      }),
    },
  },

  // ── DM ──
  purchaseGranted: {
    group: "dm",
    label: "구매 지급 · 영구",
    desc: "영구 상품을 지급하면 DM 으로 보냅니다.",
    vars: [{ name: "item", label: "상품 이름", sample: "아이스 네임 컬러" }],
    defaults: {
      enabled: true,
      content: "",
      embed: embed({
        authorName: "ARCTIC",
        title: "지급 완료",
        url: "{site}/arctic/inventory",
        description: "**{item}** 지급이 완료되었습니다.",
        footerText: FOOTER_ARCTIC,
        timestamp: true,
        fields: [f("이용 기간", "영구")],
      }),
    },
  },
  purchaseGrantedTimed: {
    group: "dm",
    label: "구매 지급 · 기간제",
    desc: "기간제 상품을 지급하면 DM 으로 보냅니다.",
    vars: [
      { name: "item", label: "상품 이름", sample: "아이스 네임 컬러" },
      { name: "days", label: "이용 일수", sample: 30 },
      { name: "until", label: "만료 시각", sample: "2026.10.27 21:00" },
    ],
    defaults: {
      enabled: true,
      content: "",
      embed: embed({
        authorName: "ARCTIC",
        title: "지급 완료",
        url: "{site}/arctic/inventory",
        description: "**{item}** 지급이 완료되었습니다.\n기간이 끝나면 자동으로 회수됩니다.",
        footerText: FOOTER_ARCTIC,
        timestamp: true,
        fields: [f("이용 기간", "{days}일"), f("만료", "{until}")],
      }),
    },
  },
  // 📌 2026-10-26 운영자 "60분 채워서 할로윈 추첨권 받으면 갠디 알람 · 이미지로 어떻게 하는지 · 바로 뽑기 화면 링크" — 봇 features/goedamWatch.js 음성 지급.
  //    아래 「뽑기 하러 가기」 단추는 봇이 붙인다(이 틀은 임베드만 — 단추 주소 {site}/level?event=goedam)
  goedamVoiceTicket: {
    group: "dm",
    label: "괴담회 음성 추첨권",
    desc: "괴담회 음성 채널 참여로 추첨권을 받으면 DM 으로 보냅니다.",
    vars: [
      { name: "item", label: "추첨권 이름", sample: "[할로윈] 추첨권" },
      { name: "count", label: "장 수", sample: 1 },
      { name: "minutes", label: "채운 분", sample: 60 },
    ],
    defaults: {
      enabled: true,
      content: "",
      embed: embed({
        authorName: "방구석 심야 괴담회",
        title: "추첨권 지급",
        url: "{site}/level?event=goedam",
        description: "음성 채널 **{minutes}분**을 채워 **{item} {count}장**을 받았습니다.",
        image: "{site}/notices/goedam-draw-guide.png",
        footerText: FOOTER_LEVEL,
        timestamp: true,
      }),
    },
  },
  // 📌 2026-10-28 운영자 "문화상품권 뽑은 인원들에게 해당 안내사항 갠디 · 추후 뽑는 인원들도 마찬가지로" — 봇 features/goedamWatch.js noticeGifts.
  //    본문은 운영자가 준 글 그대로. 핀번호는 싣지 않는다(당첨 화면 · 내 당첨에서 본다)
  goedamGiftNotice: {
    group: "dm",
    label: "괴담회 문화상품권 안내",
    desc: "괴담회 뽑기에서 문화상품권에 당첨되면 DM 으로 보냅니다.",
    vars: [{ name: "prize", label: "상품 이름", sample: "문화상품권" }],
    defaults: {
      enabled: true,
      content: "",
      embed: embed({
        authorName: "방구석 심야 괴담회",
        title: "문화상품권 사용 안내",
        description:
          "**[사용 방법]**\n컬쳐랜드 사이트 또는 앱에서 핀번호를 입력해 사용하실 수 있습니다.\n바코드가 인식되지 않을 경우 핀번호를 직접 입력해 주세요.\n\n" +
          "**[주의사항]**\n1. 핀번호와 바코드 링크가 타인에게 노출되지 않도록 주의해 주세요. 노출·유출 시 교환 및 환불이 불가합니다.\n" +
          "2. 핀번호를 사용(충전)하신 이후에는 교환 및 환불이 불가합니다.\n" +
          "3. 수령 후 사용 전에 상품권 정보를 확인해 주시고, 문제가 있을 경우 사용 전에 바로 연락해 주세요.\n" +
          "4. 메시지 캡처본이나 링크를 다른 곳에 공유하지 마시고, 사용 후에는 메시지를 삭제하시길 권장합니다.\n" +
          "5. 유효기간 및 사용처는 컬쳐랜드 이용약관을 따릅니다.",
        footerText: FOOTER_LEVEL,
        timestamp: true,
      }),
    },
  },
  // 📌 2026-10-30 운영자 "괴담회 그룹 문상 주는 것도 봇 메시지 · 승인도 가" — 봇 features/goedamWatch.js noticeGroups.
  //    게임 그룹 지원을 승인하면 멤버마다 한 통. 봇이 아래에 「괴담회 문화상품권 안내」 임베드(켜져 있으면)와 「번호 확인하러 가기」 단추를 붙인다.
  //    핀번호는 싣지 않는다(이벤트 › 게임 그룹 지원에서 본다)
  goedamGroupApprove: {
    group: "dm",
    label: "게임 그룹 지원 승인",
    desc: "게임 그룹 지원을 승인하면 멤버마다 DM 으로 보냅니다.",
    vars: [{ name: "group", label: "그룹 이름", sample: "심야 괴담 파티" }],
    defaults: {
      enabled: true,
      content: "",
      embed: embed({
        authorName: "방구석 심야 괴담회",
        title: "게임 그룹 지원 승인",
        url: "{site}/level?event=group",
        description: "「{group}」 지원이 승인되었습니다.\n이벤트 › 게임 그룹 지원에서 문화상품권 번호를 확인하세요.",
        footerText: FOOTER_LEVEL,
        timestamp: true,
      }),
    },
  },
  // 📌 2026-10-28 운영자 "모든 유저한테 추첨권 30장 · 그에 맞는 봇 메시지 · 전체 지급은 있는데 봇 메시지가 안 가니까" — 봇 features/grantDm.js.
  //    관리 아이템 지급 창 「DM 알림」을 켠 지급만(한 사람분 주문에 한 통). qty — 「30장」 · 「3개」(1개면 「1개」), reason — 지급 사유(비면 「관리자 지급」).
  //    괴담회 추첨권이면 봇이 아래에 뽑는 법 그림 임베드와 「뽑기 하러 가기」 단추를 붙인다(이 틀은 첫 임베드만)
  itemGrantNotice: {
    group: "dm",
    label: "운영진 지급",
    desc: "관리자가 아이템 지급 창에서 DM 알림을 켜고 지급하면 DM 으로 보냅니다.",
    vars: [
      { name: "item", label: "아이템 이름", sample: "[할로윈] 추첨권" },
      { name: "qty", label: "수량", sample: "30장" },
      { name: "reason", label: "지급 사유", sample: "할로윈 이벤트 지급" },
    ],
    defaults: {
      enabled: true,
      content: "",
      embed: embed({
        authorName: "고급 이글루",
        title: "아이템 지급",
        url: "{site}/level",
        description: "**{item}** 지급이 완료되었습니다.",
        footerText: FOOTER_LEVEL,
        timestamp: true,
        fields: [f("수량", "{qty}"), f("사유", "{reason}")],
      }),
    },
  },
  // 📌 2026-11-15 운영자 「이대로 만들어」(관리 지급 칸 ③) — 지급 칸에서 XP · 빙옥을 주며 「받은 사람에게 DM」을 켠 지급마다 한 통. 봇 features/payoutDm.js.
  //    지급이 반영된 뒤(XP 는 봇 지급 큐가 반영한 뒤, 빙옥은 사이트가 바로) 보낸다. amount 「50,000 XP」 · 「빙옥 30개」, unit 「XP」 · 「빙옥」, reason 지급 사유
  //    📌 2026-12-23 쿠폰 · 이벤트 코인 지급도 이 틀로(봇 features/giftDm.js) — amount 「30% 할인 쿠폰」 · 「홀리 코인 500개」, unit 「쿠폰」 · 「홀리 코인」
  xpGrantNotice: {
    group: "dm",
    label: "운영진 XP 빙옥 지급",
    desc: "관리자가 지급 칸에서 XP, 빙옥, 쿠폰, 이벤트 코인을 주며 DM 을 켜면 DM 으로 보냅니다.",
    vars: [
      { name: "amount", label: "받은 양", sample: "50,000 XP" },
      { name: "unit", label: "재화", sample: "XP" },
      { name: "reason", label: "지급 사유", sample: "이벤트 우승 보상" },
    ],
    defaults: {
      enabled: true,
      content: "",
      embed: embed({
        authorName: "고급 이글루",
        title: "{unit} 지급",
        url: "{site}/level",
        description: "**{amount}** 지급이 완료되었습니다.",
        footerText: FOOTER_LEVEL,
        timestamp: true,
        fields: [f("받은 양", "{amount}"), f("사유", "{reason}")],
      }),
    },
  },
  renewed: {
    group: "dm",
    label: "기간 연장",
    desc: "기간제 상품을 연장하면 DM 으로 보냅니다.",
    vars: [
      { name: "item", label: "상품 이름", sample: "아이스 네임 컬러" },
      { name: "days", label: "추가 일수", sample: 30 },
      { name: "until", label: "새 만료 시각", sample: "2026.11.26 21:00" },
    ],
    defaults: {
      enabled: true,
      content: "",
      embed: embed({
        authorName: "ARCTIC",
        title: "연장 완료",
        url: "{site}/arctic/inventory",
        description: "**{item}** 이용 기간이 연장되었습니다.",
        footerText: FOOTER_ARCTIC,
        timestamp: true,
        fields: [f("추가", "+{days}일"), f("만료", "{until}")],
      }),
    },
  },
  // 📌 2026-10-04 AFK 방지 시스템(bot/src/features/afkCheck.js) — 태그(멘션)는 글, 내용은 임베드. 버튼은 봇이 붙인다
  afkCheck: {
    group: "channel",
    label: "AFK 방지 시스템",
    desc: "음성 채널에 혼자 있거나 여럿 속에서 마이크를 끄고 오래 있으면 그 음성 채널 채팅에 접속 확인 버튼과 함께 보냅니다.",
    vars: [
      { name: "minutes", label: "응답 시간(분)", sample: 5 },
      { name: "channel", label: "음성 채널", sample: "🎧┆VOICE #2" },
    ],
    defaults: {
      enabled: true,
      content: "{user}",
      embed: embed({
        color: "#e91e3f",
        title: "AFK 방지 시스템",
        description: "접속 확인 · {minutes}분 안에 아래 버튼을 눌러 주세요",
        footerText: FOOTER_LEVEL,
      }),
    },
  },
  expiryReminder: {
    group: "dm",
    label: "만료 임박",
    desc: "기간제 상품이 끝나기 전에 DM 으로 알립니다.",
    vars: [
      { name: "item", label: "상품 이름", sample: "아이스 네임 컬러" },
      { name: "until", label: "만료 시각", sample: "2026.10.27 21:00" },
      { name: "hoursLeft", label: "남은 시간(시간)", sample: 24 },
      { name: "renewUrl", label: "연장 주소", sample: `${SITE_URL}/arctic/inventory` },
    ],
    defaults: {
      enabled: true,
      content: "",
      embed: embed({
        color: "#c39220",
        authorName: "ARCTIC",
        title: "만료 예정",
        url: "{renewUrl}",
        description: "**{item}** 이용 기간이 곧 끝납니다.\n[연장하기]({renewUrl})",
        footerText: FOOTER_ARCTIC,
        timestamp: true,
        fields: [f("만료", "{until}"), f("남은 시간", "약 {hoursLeft}시간")],
      }),
    },
  },
  expired: {
    group: "dm",
    label: "기간 만료",
    desc: "기간이 끝나 회수하면 DM 으로 보냅니다.",
    vars: [
      { name: "item", label: "상품 이름", sample: "아이스 네임 컬러" },
      { name: "days", label: "이용 일수", sample: 30 },
    ],
    defaults: {
      enabled: true,
      content: "",
      embed: embed({
        color: "#8a8a8a",
        authorName: "ARCTIC",
        title: "기간 만료",
        description: "**{item}** 이용 기간({days}일)이 끝나 회수되었습니다.\n[다시 구매하기]({site}/arctic)",
        footerText: FOOTER_ARCTIC,
        timestamp: true,
      }),
    },
  },
  refunded: {
    group: "dm",
    label: "환불",
    desc: "환불로 회수하면 DM 으로 보냅니다.",
    vars: [{ name: "item", label: "상품 이름", sample: "아이스 네임 컬러" }],
    defaults: {
      enabled: true,
      content: "",
      embed: embed({
        color: "#8a8a8a",
        authorName: "ARCTIC",
        title: "환불 완료",
        description: "**{item}** 구매가 환불되었습니다.\n결제한 XP · 빙옥은 돌려드렸습니다.",
        footerText: FOOTER_ARCTIC,
        timestamp: true,
      }),
    },
  },
  // 📌 시즌 종료 D-7 · D-1 18:00(KST) — 받을 수 있는데 안 받은 칸이 있는 유저에게만 (bot/src/features/passReminder.js).
  //    claimable 은 /시즌패스 · 사이트 패스 창의 "받을 보상" 수와 같다. 링크 버튼(시즌 패스 창)은 봇이 붙인다
  passUnclaimed: {
    group: "dm",
    label: "시즌 패스 미수령",
    desc: "시즌 종료 D-7 · D-1 오후 6시, 받지 않은 시즌 패스 보상이 있으면 DM 으로 알립니다.",
    vars: [
      { name: "season", label: "시즌 번호", sample: 2 },
      { name: "seasonName", label: "시즌 이름", sample: "A new world" },
      { name: "claimable", label: "받을 보상 개수", sample: 3 },
      { name: "daysLeft", label: "남은 날(D-day)", sample: 7 },
      { name: "until", label: "시즌 종료 시각", sample: "2026.12.31 23:59" },
    ],
    defaults: {
      enabled: true,
      content: "",
      embed: embed({
        color: "#c39220",
        authorName: "SEASON {season} · {seasonName}",
        title: "시즌 패스",
        url: "{site}/level?tab=pass",
        description: "받지 않은 보상이 **{claimable}개** 있습니다.\n시즌이 끝나면 사라집니다.",
        timestamp: true,
        fields: [f("종료", "{until}"), f("남은 기간", "D-{daysLeft}")],
      }),
    },
  },

  // 📌 2026-10-25 최초 부스팅 보상(봇 features/boosterBonus.js) — 처음 부스트한 사람에게 한 번
  boosterBonus: {
    group: "dm",
    label: "최초 부스팅 보상",
    desc: "처음 서버를 부스트한 사람에게 보상을 지급하면 DM 으로 보냅니다.",
    vars: [
      { name: "xp", label: "지급 XP", sample: "150,000" },
      { name: "point", label: "지급 빙옥", sample: "30" },
    ],
    defaults: {
      enabled: true,
      content: "",
      embed: embed({
        color: "#e2489a",
        authorName: "SERVER BOOSTER",
        title: "최초 부스팅 보상",
        url: "{site}/booster",
        description: "서버를 부스트해 주셔서 감사합니다.\n**{xp} XP**와 **빙옥 {point}개**가 지급되었습니다.",
        timestamp: true,
      }),
    },
  },

  // 📌 2026-10-25 연속 부스팅 보상(봇 features/boosterBonus.js) — 단계(개월)에 닿으면. 한꺼번에 여러 단계를 받으면 한 통(가장 높은 단계 · 합)
  boosterStep: {
    group: "dm",
    label: "연속 부스팅 보상",
    desc: "부스트를 이어 온 개월 수가 보상 단계에 닿으면 DM 으로 보냅니다.",
    vars: [
      { name: "months", label: "닿은 단계(개월)", sample: 3 },
      { name: "xp", label: "지급 XP", sample: "200,000" },
      { name: "point", label: "지급 빙옥", sample: "20" },
    ],
    defaults: {
      enabled: true,
      content: "",
      embed: embed({
        color: "#e2489a",
        authorName: "SERVER BOOSTER",
        title: "연속 부스팅 {months}개월",
        url: "{site}/booster",
        description: "부스트를 이어 주셔서 감사합니다.\n**{xp} XP**와 **빙옥 {point}개**가 지급되었습니다.",
        timestamp: true,
      }),
    },
  },

  // ── 명령어 응답 ──
  cmdLevel: {
    group: "command",
    label: "/레벨",
    desc: "/레벨 응답",
    vars: [
      { name: "level", label: "레벨", sample: 128 },
      { name: "xp", label: "현재 XP", sample: 1079200 },
      { name: "need", label: "다음 레벨까지 남은 XP", sample: 15561 },
      { name: "nextLevel", label: "다음 레벨", sample: 129 },
      { name: "progressBar", label: "진행 막대", sample: BAR_SAMPLE },
      { name: "tier", label: "등급", sample: "브론즈" },
    ],
    defaults: {
      enabled: true,
      card: true,
      content: "",
      embed: embed({
        color: "tier",
        description: "**Lv.{level}** · {tier}",
      }),
    },
    plainEmbed: embed({
      color: "tier",
      authorName: "{name}",
      authorIcon: "{avatar}",
      title: "Lv.{level}",
      description: "`{progressBar}`\nLv.{nextLevel} 까지 **{need} XP**",
      fields: [f("등급", "{tier}"), f("현재 XP", "{xp}")],
    }),
  },
  cmdRank: {
    group: "command",
    label: "/랭크",
    desc: "/랭크 응답",
    vars: [
      { name: "rank", label: "순위", sample: 12 },
      { name: "total", label: "전체 인원", sample: 1284 },
      { name: "level", label: "레벨", sample: 128 },
      { name: "xp", label: "현재 XP", sample: 1079200 },
      { name: "tier", label: "등급", sample: "브론즈" },
      // 📌 2026-10-18 /랭크 「기준」(현재 · 누적 · 이번 달 · 음성 시간 — rankBoards RANK_PERIODS). rank · total 은 그 기준의 순위 · 인원(순위가 없으면 rank "-")
      //    rankLine: 순위 문장 — 현재는 예전 글 그대로 「1,284명 중 **12위**입니다.」, 다른 기준은 앞에 기준 이름(「이번 달 XP · 108명 중 **5위**입니다.」 · 순위 없으면 「이번 달 XP · 아직 기록이 없습니다.」)
      { name: "mode", label: "기준", sample: "현재 XP" },
      { name: "value", label: "기준 값", sample: "1,079,200 XP" },
      { name: "rankLine", label: "순위 문장", sample: "1,284명 중 **12위**입니다." },
    ],
    defaults: {
      enabled: true,
      card: true,
      content: "",
      embed: embed({
        color: "tier",
        description: "{rankLine}",
      }),
    },
    plainEmbed: embed({
      color: "tier",
      authorName: "{name}",
      authorIcon: "{avatar}",
      title: "#{rank}",
      description: "{rankLine}",
      fields: [f("레벨", "Lv.{level}"), f("등급", "{tier}"), f("현재 XP", "{xp}")],
    }),
  },
  cmdAttend: {
    group: "command",
    label: "/출석체크",
    desc: "/출석체크 성공 응답",
    vars: [
      { name: "amount", label: "받은 XP", sample: 10000 },
      { name: "attendCount", label: "누적 출석", sample: 42 },
      { name: "streak", label: "연속 출석", sample: 5 },
      { name: "bestStreak", label: "최고 연속", sample: 12 },
      { name: "streakBonus", label: "연속 보너스 한 줄", sample: "연속 5일 보너스 +3,000 XP" },
    ],
    defaults: {
      enabled: true,
      card: true,
      content: "",
      embed: embed({
        description: "출석 완료 · **+{amount} XP**",
      }),
    },
    plainEmbed: embed({
      authorName: "{name}",
      authorIcon: "{avatar}",
      title: "출석 완료",
      description: "> {streakBonus}",
      fields: [f("받은 XP", "+{amount}"), f("연속 출석", "{streak}일"), f("누적 출석", "{attendCount}일")],
    }),
  },
  cmdAttendAlready: {
    group: "command",
    label: "/출석체크 · 이미 출석",
    desc: "오늘 이미 출석했을 때 (나만 보기)",
    vars: [{ name: "streak", label: "연속 출석", sample: 5 }],
    defaults: {
      enabled: true,
      content: "",
      embed: embed({
        color: "#8a8a8a",
        description: "오늘은 이미 출석했습니다.\n연속 **{streak}일** · 내일 다시 체크해 주세요.",
        footerText: "",
        footerIcon: "",
      }),
    },
  },
  cmdQuest: {
    group: "command",
    label: "/퀘스트",
    desc: "/퀘스트 응답",
    vars: [
      { name: "daily", label: "일일 목록", sample: "`완료` 출석 체크 · 10,000 XP\n`12/30` 채팅 30회 · 1,500 XP" },
      { name: "weekly", label: "주간 목록", sample: "`3/5` 음성 5시간 · 20,000 XP" },
      { name: "monthly", label: "월간 목록", sample: "`8/20` 출석 20일 · 빙옥 100" },
      { name: "claimable", label: "받을 보상 개수", sample: 1 },
    ],
    defaults: {
      enabled: true,
      card: true,
      content: "",
      embed: embed({
        description: "퀘스트 · 받을 보상 **{claimable}개**",
      }),
    },
    plainEmbed: embed({
      authorName: "{name}",
      authorIcon: "{avatar}",
      title: "퀘스트",
      url: "{site}/level",
      description: "받을 보상 **{claimable}개**",
      fields: [f("일일", "{daily}", false), f("주간", "{weekly}", false), f("월간", "{monthly}", false)],
    }),
  },
  cmdInventory: {
    group: "command",
    label: "/인벤토리",
    desc: "/인벤토리 응답",
    vars: [
      { name: "items", label: "보유 목록", sample: "**아이스 네임 컬러** · 2026.10.27 까지\n**XP 부스터** · 영구" },
      { name: "itemCount", label: "보유 개수", sample: 2 },
    ],
    defaults: {
      enabled: true,
      card: true,
      content: "",
      embed: embed({
        description: "인벤토리 · **{itemCount}개**",
        footerText: FOOTER_ARCTIC,
      }),
    },
    plainEmbed: embed({
      authorName: "{name}",
      authorIcon: "{avatar}",
      title: "인벤토리 · {itemCount}개",
      // 📌 레벨 쪽 가방으로 — /arctic/inventory 는 상점 비공개(shopPublic false)면 닫힌 화면이 나온다
      url: "{site}/level?tab=my&bag=1",
      description: "{items}",
      footerText: FOOTER_ARCTIC,
    }),
  },
  cmdPass: {
    group: "command",
    label: "/시즌패스",
    desc: "/시즌패스 응답",
    vars: [
      { name: "season", label: "시즌 번호", sample: 2 },
      { name: "seasonName", label: "시즌 이름", sample: "A new world" },
      { name: "passTier", label: "현재 티어", sample: 7 },
      { name: "passMax", label: "마지막 티어", sample: 30 },
      { name: "passProgressBar", label: "진행 막대", sample: progressBar(0.23) },
      { name: "nextReward", label: "다음 보상", sample: "XP 20,000" },
      { name: "claimable", label: "받을 보상 개수", sample: 2 },
      { name: "premium", label: "프리미엄", sample: "해금" },
    ],
    defaults: {
      enabled: true,
      card: true,
      content: "",
      embed: embed({
        description: "시즌 패스 · **{passTier}** / {passMax} 티어",
      }),
    },
    plainEmbed: embed({
      authorName: "SEASON {season} · {seasonName}",
      title: "시즌 패스",
      url: "{site}/level?tab=pass",
      description: "**{passTier}** / {passMax} 티어\n`{passProgressBar}`",
      thumbnail: "{avatar}",
      fields: [f("프리미엄", "{premium}"), f("받을 보상", "{claimable}개"), f("다음 보상", "{nextReward}")],
    }),
  },
  levelClosed: {
    group: "command",
    label: "비공개 안내",
    desc: "레벨 비공개 기간에 명령어를 쓰면 보냅니다.",
    vars: [],
    defaults: {
      enabled: true,
      content: "",
      embed: embed({
        color: "#8a8a8a",
        title: "SYSTEM : LEVEL",
        description: "준비 중입니다. 공개 후 이용할 수 있습니다.",
      }),
    },
  },
};

export const MESSAGE_KEYS = Object.keys(MESSAGE_DEFS);

// 📌 이미지 카드를 붙일 수 있는 키 — lib/botCards.js · bot/src/botCards.js 의 CARD_KINDS 와 같다.
//    카드가 켜져 있으면(card) 봇이 PNG 를 그려 임베드 큰 이미지 자리에(임베드가 없으면 본문 아래 첨부로) 붙인다.
export const CARD_KEYS = ["levelUp", "roleGrant", "cmdLevel", "cmdRank", "cmdAttend", "autoAttend", "rankerAnnounce", "cmdQuest", "cmdInventory", "cmdPass"];
export const isCardKey = (key) => CARD_KEYS.includes(key);

// 📌 예전 BotSetting 한 줄 문구의 기본값 — 이것과 같으면 관리자가 바꾼 적이 없는 것이라 새 기본 디자인을 쓴다
export const LEGACY_DEFAULTS = {
  levelUp: "🎉 {user} 님이 **Lv.{level}** 에 도달했습니다!",
  roleGrant: "🎖 {user} 님에게 **{role}** 역할이 지급되었습니다! (Lv.{level})",
};

const clone = (o) => JSON.parse(JSON.stringify(o));
const str = (v, max) => (typeof v === "string" ? v : v == null ? "" : String(v)).replace(/\r\n?/g, "\n").slice(0, max);

// "#RGB" · "#rrggbb" · "tier" 만 받는다. 그 밖은 "" (색 없음)
function normColor(v) {
  const c = String(v ?? "").trim().toLowerCase();
  if (c === "tier") return "tier";
  if (/^#[0-9a-f]{6}$/.test(c)) return c;
  if (/^#[0-9a-f]{3}$/.test(c)) return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`;
  return "";
}

// 📌 어떤 입력이 와도 템플릿 모양으로 정리한다 — 관리자 저장(API) · 봇 캐시 · 미리보기가 같은 함수를 쓴다
//    card(이미지 카드)는 없으면 켜짐. key 를 주면 카드 키가 아닌 키는 false 로 정리한다
export function sanitizeTemplate(input, key) {
  const t = input && typeof input === "object" ? input : {};
  const e = t.embed && typeof t.embed === "object" ? t.embed : {};
  const fields = (Array.isArray(e.fields) ? e.fields : []).slice(0, LIMITS.fields).map((x) => ({
    name: str(x?.name, LIMITS.fieldName),
    value: str(x?.value, LIMITS.fieldValue),
    inline: !!x?.inline,
  }));
  return {
    enabled: t.enabled !== false,
    card: t.card !== false && (key === undefined || isCardKey(key)),
    content: str(t.content, LIMITS.content),
    embed: {
      on: e.on !== false,
      color: normColor(e.color),
      authorName: str(e.authorName, LIMITS.authorName),
      authorIcon: str(e.authorIcon, LIMITS.url),
      title: str(e.title, LIMITS.title),
      url: str(e.url, LIMITS.url),
      description: str(e.description, LIMITS.description),
      thumbnail: str(e.thumbnail, LIMITS.url),
      image: str(e.image, LIMITS.url),
      footerText: str(e.footerText, LIMITS.footerText),
      footerIcon: str(e.footerIcon, LIMITS.url),
      timestamp: !!e.timestamp,
      fields,
    },
  };
}

export function defaultTemplate(key) {
  const def = MESSAGE_DEFS[key];
  return def ? sanitizeTemplate(clone(def.defaults), key) : null;
}

// 📌 저장된 문서(doc)가 있으면 그것이 전부다(관리자가 비운 칸은 비운 그대로).
//    문서가 없으면 기본 디자인 — 이때 legacy(BotSetting 문서 또는 문구 문자열)를 주면
//    관리자가 예전에 바꿔 둔 한 줄 문구를 설명 첫 줄로 살리고, roleGrantEnabled=false 도 꺼짐으로 옮긴다.
//    카드가 생기기 전에 저장한 문서(card 없음)는 기본값(카드 키면 켜짐)을 따른다.
export function mergeTemplate(key, doc, { legacy } = {}) {
  const def = MESSAGE_DEFS[key];
  if (!def) return null;
  if (doc && typeof doc === "object") {
    const plain = typeof doc.toObject === "function" ? doc.toObject() : doc;
    const base = clone(def.defaults);
    return sanitizeTemplate({ ...base, ...plain, embed: { ...base.embed, ...(plain.embed || {}) } }, key);
  }
  const t = defaultTemplate(key);
  if (legacy && def.legacyKey) {
    const text = String((typeof legacy === "string" ? legacy : legacy[def.legacyKey]) || "").trim();
    if (text && text !== LEGACY_DEFAULTS[key]) {
      const lines = t.embed.description.split("\n");
      lines[0] = text;
      t.embed.description = str(lines.join("\n"), LIMITS.description);
    }
  }
  if (legacy && typeof legacy === "object" && def.legacyEnabledKey && legacy[def.legacyEnabledKey] === false) {
    t.enabled = false;
  }
  return t;
}

// 공통 변수 + 키 변수의 예시 값 — 미리보기 · 테스트 발송용
export function sampleVars(key) {
  const out = {};
  for (const v of COMMON_VARS) out[v.name] = v.sample;
  for (const v of MESSAGE_DEFS[key]?.vars || []) out[v.name] = v.sample;
  return out;
}

const VAR_RE = /\{([a-zA-Z][a-zA-Z0-9]*)\}/g;
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// 숫자는 천 단위 쉼표, null · undefined 는 빈 글
//   📌 레벨 · 시즌 · 티어 번호는 쉼표 없이 — "Lv.1,000" 이 되지 않게
const RAW_NUMBER_VARS = new Set(["level", "prevLevel", "nextLevel", "season", "passTier", "passMax"]);
function fmtValue(v, name) {
  if (v == null) return "";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "";
    return RAW_NUMBER_VARS.has(name) ? String(v) : v.toLocaleString("ko-KR");
  }
  return String(v);
}

// 📌 {변수} 치환. 모르는 {이름} 은 그대로 둔다(오타가 미리보기에 보이게).
//    변수가 있는 줄에서 그 변수가 전부 비면 그 줄을 통째로 뺀다 — "> {streakBonus}" 처럼 없을 때 빈 줄 · 빈 인용이 남지 않게.
//    주소가 빈 링크 [글]() 도 뺀다.
function fill(src, vars) {
  if (!src) return "";
  const out = [];
  for (const line of String(src).replace(/\r\n?/g, "\n").split("\n")) {
    let known = 0;
    let filled = 0;
    const text = line
      .replace(VAR_RE, (m, name) => {
        if (!has(vars, name)) return m;
        known += 1;
        const v = fmtValue(vars[name], name);
        if (v !== "") filled += 1;
        return v;
      })
      .replace(/\[([^\]\n]*)\]\(\s*\)/g, "");
    if (known > 0 && filled === 0) continue;
    out.push(text);
  }
  return out.join("\n").trim();
}

function cut(s, n) {
  const v = String(s || "");
  if (v.length <= n) return v;
  if (n <= 1) return v.slice(0, Math.max(0, n));
  let head = v.slice(0, n - 1);
  if (/[\uD800-\uDBFF]$/.test(head)) head = head.slice(0, -1); // 이모지 반쪽이 남지 않게
  return `${head}…`;
}

// http(s) 주소만 통과 — 디스코드가 거절하는 주소를 넣으면 메시지 전체가 실패한다
function safeUrl(s) {
  const v = String(s || "").trim();
  if (!/^https?:\/\/[^\s<>"]+$/i.test(v) || v.length > LIMITS.url) return "";
  try {
    new URL(v);
    return v;
  } catch {
    return "";
  }
}

// 색 → "#rrggbb" 또는 "" (색 없음). "tier" 는 vars.level 의 등급 색, level 이 없으면 강조색
export function resolveColor(color, vars = {}) {
  const c = normColor(color);
  if (c === "tier") return vars.level != null && vars.level !== "" ? tierColorOf(vars.level) : BRAND_COLOR;
  return c;
}

// 임베드 하나의 글자 합이 6,000 을 넘으면 뒤 필드부터 빼고, 그래도 넘으면 설명을 줄인다 (본문인 설명을 먼저 지킨다)
function fitTotal(e) {
  const size = () =>
    e.title.length + e.description.length + e.authorName.length + e.footerText.length +
    e.fields.reduce((n, x) => n + x.name.length + x.value.length, 0);
  while (size() > LIMITS.total && e.fields.length) e.fields.pop();
  const over = size() - LIMITS.total;
  if (over > 0) e.description = cut(e.description, Math.max(0, e.description.length - over));
}

// 📌 템플릿 + 변수 → 디스코드에 보낼 모양 그대로(미리보기 · 봇 공용).
//    { enabled, content, embed: { color:"#rrggbb"|"", authorName, authorIcon, title, url, description,
//      thumbnail, image, footerText, footerIcon, timestamp, fields } | null, empty }
//    · 값이 빈 필드는 빠지고, 이름만 빈 필드는 보이지 않는 이름(zero-width space)으로 둔다.
//    · embed.on=false 이거나 보일 칸이 하나도 없으면 embed 는 null. content 도 비면 empty=true.
export function renderTemplate(template, vars = {}) {
  const t = sanitizeTemplate(template);
  const v = { ...(vars || {}) };
  if (v.site === undefined) v.site = SITE_URL;
  if (v.tier === undefined && v.level != null && v.level !== "") v.tier = tierOf(v.level).name;

  const out = { enabled: t.enabled, content: cut(fill(t.content, v), LIMITS.content), embed: null, empty: false };
  const e = t.embed;
  if (e.on) {
    const fields = [];
    for (const x of e.fields) {
      const value = cut(fill(x.value, v), LIMITS.fieldValue);
      if (!value) continue;
      fields.push({ name: cut(fill(x.name, v), LIMITS.fieldName) || "\u200b", value, inline: !!x.inline });
    }
    const r = {
      color: resolveColor(e.color, v),
      authorName: cut(fill(e.authorName, v), LIMITS.authorName),
      authorIcon: safeUrl(fill(e.authorIcon, v)),
      title: cut(fill(e.title, v), LIMITS.title),
      url: safeUrl(fill(e.url, v)),
      description: cut(fill(e.description, v), LIMITS.description),
      thumbnail: safeUrl(fill(e.thumbnail, v)),
      image: safeUrl(fill(e.image, v)),
      footerText: cut(fill(e.footerText, v), LIMITS.footerText),
      footerIcon: safeUrl(fill(e.footerIcon, v)),
      timestamp: !!e.timestamp,
      fields: fields.slice(0, LIMITS.fields),
    };
    fitTotal(r);
    const visible = r.title || r.description || r.fields.length || r.authorName || r.footerText || r.image || r.thumbnail;
    out.embed = visible ? r : null;
  }
  out.empty = !out.content && !out.embed;
  return out;
}

// 📌 변수 하나를 템플릿 글에서 지운다(바로 뒤 띄어쓰기 하나까지). 값이 비면 그 줄을 통째로 빼는 규칙(fill)을 피할 때 —
//    사이트 공지의 멘션 '없음': "{mention} 새 공지" 가 줄째 사라지지 않고 "새 공지" 로 남게. 미리보기(사이트)와 봇이 같이 쓴다
export function dropVar(template, name) {
  const t = template && typeof template === "object" ? template : {};
  const e = t.embed && typeof t.embed === "object" ? t.embed : {};
  const re = new RegExp(`\\{${String(name).replace(/[^a-zA-Z0-9]/g, "")}\\} ?`, "g");
  const cut = (s) => (typeof s === "string" ? s.replace(re, "") : s);
  const embed = { ...e };
  for (const k of ["authorName", "title", "description", "footerText"]) embed[k] = cut(e[k]);
  if (Array.isArray(e.fields)) embed.fields = e.fields.map((x) => ({ ...x, name: cut(x?.name), value: cut(x?.value) }));
  return { ...t, content: cut(t.content), embed };
}

// ═══ 공용 블록 끝 ═══

// ── 모델 — 사이트 models/BotMessage.js · models/BotMessageTest.js 와 이름 · 모양 · 기본값이 같아야 한다 ──
//    (컬렉션 botmessages · botmessagetests. db.js 는 다른 작업이 맡고 있어 이 파일에서 정의한다)
const BotMessageFieldSchema = new mongoose.Schema(
  {
    name: { type: String, default: "" },
    value: { type: String, default: "" },
    inline: { type: Boolean, default: false },
  },
  { _id: false }
);

const BotMessageSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  enabled: { type: Boolean, default: true },
  card: { type: Boolean, default: true },
  content: { type: String, default: "" },
  embed: {
    on: { type: Boolean, default: true },
    color: { type: String, default: "" },
    authorName: { type: String, default: "" },
    authorIcon: { type: String, default: "" },
    title: { type: String, default: "" },
    url: { type: String, default: "" },
    description: { type: String, default: "" },
    thumbnail: { type: String, default: "" },
    image: { type: String, default: "" },
    footerText: { type: String, default: "" },
    footerIcon: { type: String, default: "" },
    timestamp: { type: Boolean, default: false },
    fields: { type: [BotMessageFieldSchema], default: [] },
  },
  updatedAt: { type: Date, default: Date.now },
  updatedBy: { type: String, default: "" },
});
export const BotMessage = mongoose.models.BotMessage || mongoose.model("BotMessage", BotMessageSchema);

const BotMessageTestSchema = new mongoose.Schema({
  key: { type: String, required: true },
  userId: { type: String, required: true },
  template: { type: mongoose.Schema.Types.Mixed, default: null }, // 저장 전 초안 — 있으면 이것으로, 없으면 저장된 디자인으로
  status: { type: String, default: "pending", index: true },       // pending → sending → sent | failed
  error: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now, index: { expires: 60 * 60 * 24 * 7 } }, // 7일 뒤 자동 삭제
  claimedAt: { type: Date, default: null }, // 봇이 선점(sending)한 시각 — 5분 넘게 멈추면 failed 로 돌린다
  sentAt: { type: Date, default: null },
});
export const BotMessageTest = mongoose.models.BotMessageTest || mongoose.model("BotMessageTest", BotMessageTestSchema);

// ── 캐시 ──────────────────────────────────
const REFRESH_MS = 60 * 1000;
const TEST_TICK_MS = 10 * 1000;
const STALE_MS = 5 * 60 * 1000;

let cache = new Map();

export async function refreshBotMessages() {
  try {
    const rows = await BotMessage.find({}).lean();
    cache = new Map(rows.map((r) => [r.key, r]));
  } catch (e) {
    console.error("봇 메시지 설정 갱신 오류:", e.message);
  }
}

// 📌 템플릿 원문(content)에 직접 적은 역할 멘션 · @everyone 만 울린다.
//    이름 · 상품명 같은 변수 값에 섞여 들어온 @everyone · 역할 멘션은 울리지 않는다 (유저 멘션은 울린다)
function mentionsFor(raw) {
  const text = String(raw || "");
  const parse = ["users"];
  if (/@(everyone|here)\b/.test(text)) parse.push("everyone");
  const roles = [...new Set([...text.matchAll(/<@&(\d{5,25})>/g)].map((m) => m[1]))].slice(0, 100);
  return roles.length ? { parse, roles } : { parse };
}

// 렌더 결과 → EmbedBuilder (작성자 · 푸터는 글이 있을 때만, 주소는 제목이 있을 때만)
function toEmbed(r) {
  const e = new EmbedBuilder();
  if (r.color) e.setColor(parseInt(r.color.slice(1), 16));
  if (r.authorName) e.setAuthor(r.authorIcon ? { name: r.authorName, iconURL: r.authorIcon } : { name: r.authorName });
  if (r.title) {
    e.setTitle(r.title);
    if (r.url) e.setURL(r.url);
  }
  if (r.description) e.setDescription(r.description);
  if (r.thumbnail) e.setThumbnail(r.thumbnail);
  if (r.image) e.setImage(r.image);
  if (r.fields.length) e.addFields(r.fields);
  if (r.footerText) e.setFooter(r.footerIcon ? { text: r.footerText, iconURL: r.footerIcon } : { text: r.footerText });
  if (r.timestamp) e.setTimestamp();
  return e;
}

// 📌 keepEmpty — 카드가 켜진 템플릿은 글이 전부 비어도 모양을 돌려준다(카드만 보낼 수 있게). 보낼 게 있는지는 sendable 로 본다
function toPayload(tpl, vars, { keepEmpty = false } = {}) {
  const r = renderTemplate(tpl, vars);
  if (r.empty && !keepEmpty) return null;
  const payload = { allowedMentions: mentionsFor(tpl.content) };
  if (r.content) payload.content = r.content;
  if (r.embed) payload.embeds = [toEmbed(r.embed)];
  return payload;
}

const sendable = (p) => !!(p && (p.content || p.embeds?.length || p.files?.length));

// ── 이미지 카드 (bot/src/botCards.js) ──────────────
//    📌 처음 쓸 때 불러온다 — 그림 모듈(@resvg/resvg-js 네이티브)을 못 불러와도 봇은 뜨고 글(임베드)만 보낸다
let cardsMod = null;
function loadCards() {
  if (!cardsMod) {
    cardsMod = import("./botCards.js").catch((e) => {
      console.error("[카드] 그림 모듈을 불러오지 못했습니다 — 카드 없이 보냅니다:", e?.message || e);
      return null;
    });
  }
  return cardsMod;
}

// 📌 한 번에 둘까지만 그린다 — 음성 지급 한 번에 여러 명이 레벨업해도 CPU 를 몰아 쓰지 않게. 기다리는 게 많으면 카드 없이 보낸다
const CARD_SLOTS = 2;
const CARD_QUEUE_MAX = 10;
let cardBusy = 0;
const cardWaiters = [];
async function withCardSlot(fn) {
  if (cardBusy < CARD_SLOTS) cardBusy += 1;
  else {
    if (cardWaiters.length >= CARD_QUEUE_MAX) return null;
    await new Promise((resolve) => cardWaiters.push(resolve)); // 끝난 쪽이 자리를 그대로 넘겨준다
  }
  try {
    return await fn();
  } finally {
    const next = cardWaiters.shift();
    if (next) next();
    else cardBusy -= 1;
  }
}

/**
 * 카드 PNG 그리기 → { png, name } | null. 던지지 않는다.
 * cardData: 카드 data(CARD_FIELDS 모양) 또는 (cards 모듈) => data | Promise<data> — 함수면 카드가 켜져 있을 때만 부른다(아바타 받기 등)
 */
async function drawCard(key, cardData) {
  const m = await loadCards();
  if (!m || !cardData) return null;
  let data = null;
  try {
    data = typeof cardData === "function" ? await cardData(m) : cardData;
  } catch (e) {
    console.error(`[카드] ${key} 값 준비 오류:`, e?.message || e);
    return null;
  }
  if (!data) return null;
  const png = await withCardSlot(() => m.renderCard(key, data));
  // 유물 카드는 GIF(첫 바이트 "GIF") — 이름도 card.gif 로(임베드 attachment:// 가 같은 이름을 가리킨다)
  const gif = png && png[0] === 0x47 && png[1] === 0x49 && png[2] === 0x46;
  return png ? { png, name: gif ? m.CARD_FILE.replace(/\.png$/, ".gif") : m.CARD_FILE } : null;
}

// 카드 붙이기 — 임베드가 있으면 그 큰 이미지 자리로, 없으면 본문 아래 첨부로
function attachCard(payload, card) {
  const out = { ...payload, files: [...(payload.files || []), { attachment: card.png, name: card.name }] };
  if (out.embeds?.length) out.embeds[0].setImage(`attachment://${card.name}`);
  return out;
}

// 카드용 아바타 — member · user 의 디스코드 아바타(png 256)를 data URI 로. 못 받으면 null(첫 글자 원형)
export async function cardAvatar(x) {
  const m = await loadCards();
  if (!m) return null;
  return m.fetchAvatarDataUri(avatarOf(x)).catch(() => null);
}

// 📌 이 키가 쓰는 변수(공통 + 키 변수)는 호출하는 쪽이 빠뜨려도 빈 값으로 본다 —
//    "{streakBonus}" 같은 원문이 유저에게 그대로 보이지 않게. (모르는 {이름} 을 남기는 규칙은 오타용이라 선언된 변수엔 쓰지 않는다)
//    undefined 로 채워 두므로 tier 는 renderTemplate 이 level 로 계산하고, site 는 사이트 주소로 채워진다.
function withDeclaredVars(key, vars) {
  const base = {};
  for (const x of COMMON_VARS) base[x.name] = undefined;
  for (const x of MESSAGE_DEFS[key]?.vars || []) base[x.name] = undefined;
  return { ...base, ...(vars && typeof vars === "object" ? vars : {}) };
}

// 템플릿 고르기 + 모양 만들기 → { payload, card } | null (꺼진 키 · 보낼 게 없음). 던지지 않는다.
//   card: 카드 키이고 템플릿이 카드를 켰는지 — 켜져 있으면 글이 비어도 payload 를 돌려준다(카드만 보낼 수 있게)
function compose(key, vars) {
  if (!MESSAGE_DEFS[key]) {
    console.error(`알 수 없는 봇 메시지 키: ${key}`);
    return null;
  }
  const v = withDeclaredVars(key, vars);
  const make = (tpl) => {
    const card = isCardKey(key) && tpl.card === true;
    const payload = toPayload(tpl, v, { keepEmpty: card });
    return payload ? { payload, card, tpl, v } : null;
  };
  try {
    const tpl = mergeTemplate(key, cache.get(key), { legacy: getSettings() });
    if (!tpl || !tpl.enabled) return null;
    return make(tpl);
  } catch (e) {
    // 저장된 디자인이 디스코드 검증에 걸려도 알림 자체는 나가게 기본 디자인으로 한 번 더 만든다
    console.error(`봇 메시지 만들기 오류 (${key}) — 기본 디자인으로 보냅니다:`, e.message);
    try {
      return make(defaultTemplate(key));
    } catch {
      return null;
    }
  }
}

// 📌 저장된 디자인을 DB 에서 바로 읽는다 — 1분 캐시를 기다리지 않게(방금 고친 디자인으로 보내야 하는 사이트 공지 등). 못 읽으면 캐시
export async function loadTemplate(key) {
  if (!MESSAGE_DEFS[key]) return null;
  let doc = cache.get(key) || null;
  try {
    doc = await BotMessage.findOne({ key }).lean();
  } catch (e) {
    console.error(`봇 메시지 읽기 오류 (${key}) — 캐시로 보냅니다:`, e.message);
  }
  return mergeTemplate(key, doc, { legacy: getSettings() });
}

// 📌 정해 준 템플릿으로 만들기 — 글마다 고친 디자인(사이트 공지 noticePost 등). 꺼짐(enabled)은 부르는 쪽이 본다. 카드는 붙이지 않는다.
//    멘션(allowedMentions)은 템플릿 본문 기준(mentionsFor) — 다르게 울려야 하면 부르는 쪽이 덮어쓴다. 던지지 않는다 → payload | null
//    fallback: true — 저장된 디자인이 디스코드 검증에 걸리면 기본 디자인으로 한 번 더(buildMessage 와 같다 — 만료 임박 DM 이 쓴다)
export function buildMessageFrom(key, template, vars = {}, { fallback = false } = {}) {
  if (!MESSAGE_DEFS[key]) return null;
  const v = withDeclaredVars(key, vars);
  try {
    const tpl = mergeTemplate(key, template && typeof template === "object" ? template : null);
    const payload = toPayload(tpl, v);
    return sendable(payload) ? payload : null;
  } catch (e) {
    console.error(`봇 메시지 만들기 오류 (${key})${fallback ? " — 기본 디자인으로 보냅니다" : ""}:`, e.message);
    if (!fallback) return null;
    try {
      const payload = toPayload(defaultTemplate(key), v);
      return sendable(payload) ? payload : null;
    } catch {
      return null;
    }
  }
}

// 📌 보낼 메시지 만들기 — 관리자가 끈 키는 null(보내지 않는다). 던지지 않는다. 카드는 붙이지 않는다(buildMessageWithCard).
//    vars 에는 commonVars(member) 와 키 변수를 함께 넣는다: buildMessage("levelUp", { ...commonVars(member), level, … })
export function buildMessage(key, vars = {}) {
  const c = compose(key, vars);
  return c && sendable(c.payload) ? c.payload : null;
}

// 📌 지금 쓰는 틀(관리자 저장본 · 없으면 기본) — 꺼진 키 · 모르는 키는 null. 던지지 않는다.
//    그 틀의 글 몇 칸만 바꿔 한 번 보낼 때 buildMessageFrom 과 함께(운영진 지급 DM — 지급 창에서 고친 제목 · 본문, features/grantDm.js)
export function currentTemplate(key) {
  if (!MESSAGE_DEFS[key]) return null;
  try {
    const tpl = mergeTemplate(key, cache.get(key), { legacy: getSettings() });
    return tpl && tpl.enabled ? tpl : null;
  } catch {
    return null;
  }
}

/**
 * 📌 카드 붙인 메시지 — 카드 키이고 템플릿이 카드를 켰으면 PNG 를 그려 files 에 붙이고 임베드 큰 이미지를 attachment:// 로.
 *    임베드가 꺼져 있으면 본문 + 파일. 그리기 실패 · 시간 초과 · 모듈 없음이면 카드 없이 buildMessage 와 같은 모양. 던지지 않는다.
 *    cardData: CARD_FIELDS 모양(bot/src/botCards.js) 또는 async (cards) => data — 함수면 카드가 켜져 있을 때만 부른다
 *    buildMessageWithCard("levelUp", { ...commonVars(member), level, … }, async () => ({ avatar: await cardAvatar(member), name, level, … }))
 */
export async function buildMessageWithCard(key, vars = {}, cardData = null) {
  const c = compose(key, vars);
  if (!c) return null;
  if (c.card && cardData) {
    const card = await drawCard(key, withSkin(key, vars, cardData));
    if (card) return attachCard(c.payload, card);
    const plain = plainFallback(key, c);
    if (plain) return plain;
  }
  return sendable(c.payload) ? c.payload : null;
}

// 📌 카드를 못 그렸을 때(그리기 실패 · 3초 초과 · 그림 모듈 없음) 카드 전의 글 모양(MESSAGE_DEFS plainEmbed)으로 보내는 키.
//    이 키들은 카드와 쓰는 짧은 임베드(한 줄)만으로는 목록 · 보상(역할 지급은 달성 레벨 · 사진)이 빠진다 — 그래서 카드가 없으면 예전 글 응답 그대로.
//    관리자가 임베드를 고쳐 저장했으면(기본 카드 모양과 다르면) 고친 그대로 보낸다. 던지지 않는다
const PLAIN_ON_CARD_FAIL = new Set(["roleGrant", "cmdQuest", "cmdInventory", "cmdPass"]);
function plainFallback(key, c) {
  const plainEmbed = MESSAGE_DEFS[key]?.plainEmbed;
  if (!PLAIN_ON_CARD_FAIL.has(key) || !plainEmbed || !c?.tpl) return null;
  try {
    if (JSON.stringify(c.tpl.embed) !== JSON.stringify(defaultTemplate(key).embed)) return null;
    const payload = toPayload({ ...c.tpl, card: false, embed: sanitizeTemplate({ embed: plainEmbed }, key).embed }, c.v);
    return sendable(payload) ? payload : null;
  } catch (e) {
    console.error(`봇 메시지 글 모양 만들기 오류 (${key}):`, e?.message || e);
    return null;
  }
}

function avatarOf(x) {
  try {
    return x?.displayAvatarURL?.({ extension: "png", size: 256 }) || "";
  } catch {
    return "";
  }
}

// 📌 카드 스킨(아이템 효과 cardSkin · 카드 배경 cardScene) — commonVars 가 심볼 칸에 실어 둔 멤버로 스킨 · 배경을 찾아 카드 data(skin · scene)에 넣는다.
//    레벨업 · 역할 지급 · /레벨 · /랭크 · /출석체크 · 자동 출석 · /퀘스트 · /인벤토리 · /시즌패스만(RANKER 제외 — botCards.js SKIN_CARD_KINDS 와 같다).
//    data 에 skin 이 이미 있으면 그대로 둔다. 부르는 쪽은 고칠 게 없다
//    가진 스킨이 여럿이면 유저가 인벤토리에서 고른 것(UserXp.cardSkinPick — pickCardSkin), 못 읽으면 관리자 순서상 첫 스킨
//    (vars 를 { ...commonVars(member), … } 로 만들면 심볼 칸도 함께 복사된다 — 템플릿 치환 · JSON 에는 드러나지 않는다)
const VARS_MEMBER = Symbol("member");
const SKIN_KEYS = new Set(["levelUp", "roleGrant", "cmdLevel", "cmdRank", "cmdAttend", "autoAttend", "cmdQuest", "cmdInventory", "cmdPass"]);
// 📌 아바타 테두리 — /레벨 · 레벨업 카드만(botCards profileCard · levelUpCard — 끼면 링 · 배지 대신 테두리). 유저가 인벤토리에서 고른 것(UserXp.avatarFramePick — pickAvatarFrame)만
const FRAME_KEYS = new Set(["cmdLevel", "levelUp"]);
// 유물 — /레벨 · 레벨업 · 출석 카드(botCards RELIC_GEO 와 같다)
const RELIC_KEYS = new Set(["cmdLevel", "levelUp", "cmdAttend", "autoAttend"]);
// 📌 레벨 막대(2026-10-31 — 카드 배경에서 떼어 따로 끼운다) — 막대를 그리는 /레벨 · 레벨업 카드만. 고른 막대(UserXp.cardBarPick — pickCardBar),
//    안 골랐으면 입은 배경의 짝 막대 · "none" 이면 기본. data.bar 에 막대 키("" = 기본)를 넣는다(botCards cardBarStyleOf 가 모양으로)
const BAR_KEYS = new Set(["cmdLevel", "levelUp"]);
// 📌 프로필 배지(2026-12-25 운영자 「등급 아래에 넣으면」) — /레벨 카드만. 유저가 단 것(UserXp.badgePick — pickBadgeIds) 중 지금 가진 것 최대 셋을
//    data.badges 로(그림은 도트 "art:키", 올린 그림은 data URI). 못 읽으면 배지 없이 그린다
async function badgePins(ids, m) {
  if (!ids.length) return [];
  const rows = await Item.find({ _id: { $in: ids } }, { name: 1, type: 1, icon: 1, imageUrl: 1, color: 1 }).lean();
  const by = new Map(rows.map((r) => [String(r._id), r]));
  return Promise.all(
    ids.filter((id) => by.has(id)).map(async (id) => {
      const it = by.get(id);
      const image = it.imageUrl && m?.fetchImageDataUri ? await m.fetchImageDataUri(it.imageUrl).catch(() => null) : null;
      return { name: it.name || "", type: it.type || "cosmetic", color: it.color || "", icon: it.imageUrl && !image ? "" : it.icon || "", image };
    })
  );
}
function withSkin(key, vars, cardData) {
  const member = vars?.[VARS_MEMBER];
  if (!SKIN_KEYS.has(key) || !member) return cardData;
  return async (m) => {
    const data = typeof cardData === "function" ? await cardData(m) : cardData;
    if (!data) return data;
    // 📌 카드 배경(data.scene — 2026-10-15)은 카드 스킨과 같은 카드 종류(SKIN_KEYS)에 따로 고른 값으로. 배경 위에 스킨(테두리)이 그려진다
    const wantSkin = data.skin === undefined, wantScene = data.scene === undefined, wantFrame = FRAME_KEYS.has(key) && data.frame === undefined;
    const wantBar = BAR_KEYS.has(key) && data.bar === undefined;
    // 📌 유물(2026-11-02 「사건의 지평선」) — RELIC_KEYS 카드만. 고른 값(UserXp.relicPick) 중 가진 유물만 data.relic 으로
    const wantRelic = RELIC_KEYS.has(key) && data.relic === undefined;
    const wantBadges = key === "cmdLevel" && data.badges === undefined;
    if (!wantSkin && !wantScene && !wantFrame && !wantBar && !wantRelic && !wantBadges) return data;
    const { cardSkins, cardScenes = [], cardBars = [], avatarFrames = [], relics = [], badgeIds = [] } = perksOf(member);
    // 📌 스킨 · 테두리는 아이템이 없어도 시즌 보상(UserXp.seasonFrame — 등급 카드 스킨 · 티어 테두리)이 있을 수 있어 고른 값과 함께 읽는다.
    //    카드 배경은 시즌 보상이 없어 가진 배경이 없으면 읽지 않는다
    const needSkin = wantSkin, needScene = wantScene && cardScenes.length > 0, needFrame = wantFrame, needBar = wantBar && cardBars.length > 0, needRelic = wantRelic && relics.length > 0, needBadges = wantBadges && badgeIds.length > 0;
    if (!needSkin && !needScene && !needFrame && !needBar && !needRelic && !needBadges) return data;
    let picks = null;
    try {
      const uid = member.id || member.user?.id;
      if (uid) picks = await UserXp.findOne({ userId: uid }, { cardSkinPick: 1, cardScenePick: 1, cardBarPick: 1, avatarFramePick: 1, seasonFrame: 1, relicPick: 1, badgePick: 1 }).lean();
    } catch {}
    const out = { ...data };
    if (needSkin) { const skin = pickCardSkin(withSeasonSkin(cardSkins, picks), picks?.cardSkinPick || ""); if (skin) out.skin = skin; }
    if (needScene) { const scene = pickCardScene(cardScenes, picks?.cardScenePick || ""); if (scene) out.scene = scene; }
    if (needFrame) { const frame = pickAvatarFrame(withSeasonFrame(avatarFrames, picks), picks?.avatarFramePick || ""); if (frame) out.frame = frame; }
    // 막대는 ""(기본)도 넣는다 — 안 넣으면 카드가 입은 배경의 짝 막대를 그린다(일부러 기본 막대를 고른 사람)
    if (needBar) out.bar = pickCardBar(cardBars, picks?.cardBarPick || ""); // 배경과 따로(안 골랐으면 기본 막대)
    // 유물 — 입었으면 카드가 배경 · 테두리 · 막대 · 사진 고리를 통째로 유물로 그린다(botCards buildCard)
    if (needRelic && picks?.relicPick?.key && relics.includes(picks.relicPick.key)) out.relic = { ...picks.relicPick };
    if (needBadges) { const pins = await badgePins(pickBadgeIds(badgeIds, picks?.badgePick), m).catch(() => []); if (pins.length) out.badges = pins; }
    return out;
  };
}

// 공통 변수 — member 는 GuildMember 또는 User (DM 대상이 서버에 없을 때)
export function commonVars(member, guild) {
  const user = member?.user || member || null;
  const g = guild || member?.guild || null;
  return {
    user: user?.id ? `<@${user.id}>` : "",
    name: member?.displayName || user?.globalName || user?.username || "",
    username: user?.username || "",
    avatar: avatarOf(member) || avatarOf(user),
    server: g?.name || "",
    site: SITE_URL,
    [VARS_MEMBER]: member || null, // 카드 스킨용(withSkin) — 글에는 쓰이지 않는다
  };
}

// ── 테스트 발송 대기열 ─────────────────────────
//    관리자 화면에서 "테스트 발송" 을 누르면 BotMessageTest 에 pending 이 쌓인다 → 요청한 관리자에게 예시 값으로 DM.
async function fetchMember(guild, userId) {
  if (!guild) return null;
  return guild.members.cache.get(userId) || (await guild.members.fetch(userId).catch(() => null));
}

async function processTests(client) {
  // 보내다 꺼진 건(sending 에 멈춤)은 실패로 돌려 화면에 사유가 보이게 한다
  //   📌 기준은 선점 시각(claimedAt) — createdAt 으로 보면 봇이 꺼져 있던 동안 쌓인 옛 요청을 보내는 도중에 실패로 바꿔 버린다
  await BotMessageTest.updateMany(
    { status: "sending", claimedAt: { $lt: new Date(Date.now() - STALE_MS) } },
    { $set: { status: "failed", error: "보내는 중 중단되었습니다. 다시 시도해 주세요." } }
  );

  const rows = await BotMessageTest.find({ status: "pending" }).sort({ createdAt: 1 }).limit(10).lean();
  if (!rows.length) return;
  const guild = client.guilds.cache.get(config.guildId) || null;

  for (const t of rows) {
    // 선점 — pending → sending 에 성공한 쪽만 보낸다 (봇이 둘 떠 있어도 한 번만)
    const claimed = await BotMessageTest.findOneAndUpdate(
      { _id: t._id, status: "pending" },
      { $set: { status: "sending", claimedAt: new Date() } }
    );
    if (!claimed) continue;
    let delivered = false;
    try {
      if (!MESSAGE_DEFS[t.key]) throw new Error("알 수 없는 메시지입니다.");
      const user = await client.users.fetch(t.userId).catch(() => null);
      if (!user) throw new Error("디스코드에서 유저를 찾을 수 없습니다.");
      const member = await fetchMember(guild, t.userId);
      // 📌 저장 직후 누른 테스트가 1분 캐시의 옛 디자인으로 가지 않게 — 초안(template)이 있으면 그것, 없으면 DB 에서 바로 읽는다.
      //    꺼 둔 메시지도 모양은 볼 수 있게 enabled 는 보지 않는다.
      const tpl =
        t.template && typeof t.template === "object"
          ? mergeTemplate(t.key, t.template)
          : mergeTemplate(t.key, await BotMessage.findOne({ key: t.key }).lean(), { legacy: getSettings() });
      const vars = { ...sampleVars(t.key), ...commonVars(member || user, guild) };
      // 카드 키 · 카드 켜짐이면 샘플 카드(예시 레벨의 등급 · 요청한 관리자 이름 · 사진)를 붙인다. 못 그리면 글만
      const card = isCardKey(t.key) && tpl.card === true;
      let payload = toPayload(tpl, vars, { keepEmpty: card });
      if (card && payload) {
        const drawn = await drawCard(t.key, async (m) => {
          const data = m.sampleCardData(t.key, m.cardTierIndex(vars.level), await cardAvatar(member || user));
          if (t.key !== "rankerAnnounce" && vars.name) data.name = vars.name;
          return data;
        });
        if (drawn) payload = attachCard(payload, drawn);
      }
      if (!sendable(payload)) throw new Error("보낼 내용이 없습니다.");
      await user.send(payload);
      delivered = true;
      await BotMessageTest.updateOne({ _id: t._id, status: "sending" }, { $set: { status: "sent", sentAt: new Date(), error: "" } });
      console.log(`🧪 봇 메시지 테스트 발송: ${t.key} → ${member?.displayName || user.username}`);
    } catch (e) {
      // DM 은 이미 갔는데 상태 기록만 실패한 경우 — 실패로 덮어쓰지 않는다
      if (delivered) {
        console.error(`🧪 봇 메시지 테스트 상태 기록 오류 (${t.key}):`, e?.message || e);
        continue;
      }
      // 50007 = DM 차단
      const error = e?.code === 50007 ? "DM 이 막혀 있어 보내지 못했습니다." : String(e?.message || e).slice(0, 500);
      await BotMessageTest.updateOne({ _id: t._id }, { $set: { status: "failed", error } }).catch(() => {});
      console.error(`🧪 봇 메시지 테스트 발송 실패 (${t.key}):`, error);
    }
  }
}

let started = false;
let testTicking = false;

export function startBotMessageLoop(client) {
  if (started) return;
  started = true;
  refreshBotMessages();
  setInterval(refreshBotMessages, REFRESH_MS);

  // 틱이 겹치지 않게 잠근다 (DM 이 느리면 10초를 넘길 수 있다)
  const run = async () => {
    if (testTicking) return;
    testTicking = true;
    try {
      await processTests(client);
    } catch (e) {
      console.error("봇 메시지 테스트 대기열 오류:", e.message);
    } finally {
      testTicking = false;
    }
  };
  run();
  setInterval(run, TEST_TICK_MS);
  loadCards(); // 첫 카드가 늦지 않게 그림 모듈을 미리 불러 둔다(실패해도 봇은 그대로)
  console.log("✅ 봇 메시지 템플릿 시작 (1분 주기 갱신 · 테스트 발송 10초 주기)");
}
