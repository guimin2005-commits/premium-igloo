export const dynamic = "force-dynamic";
export const runtime = "nodejs"; // 글꼴을 fs 로 읽는다

import { createElement } from "react";
import { NextResponse } from "next/server";
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { requireAdmin } from "@/lib/apiAuth";
import { buildCard, cardSizeOf, CARD_FONT, CARD_TIERS, CARD_SKIN_KEYS, CARD_SCENE_KEYS, SKIN_CARD_KINDS, isCardKind, sampleCardData, fontCoverage, fetchAvatarDataUri } from "@/lib/botCards";
import { itemArtSvg } from "@/lib/itemArt";
import { FRAME_OF } from "@/lib/itemEffects";
import { FRAME_ART } from "@/lib/avatarFrameArt";
import { badgesOfUsers } from "@/lib/itemPerks";
// 카드 배경 그림(장면 PNG) — 서버 경로만 읽어 buildCard 에 넣는다(lib/botCards 는 그림을 끌어오지 않는다 — app/api/shop/skin-card 와 같은 방식)
import { sceneLayer } from "@/lib/cardScenes/art";
import { passCardArt } from "@/lib/passCardArt";
import { currentSeason } from "@/lib/season";
import { usesPassXp, passGainOf } from "@/lib/passXp";

// 📌 관리자 '봇 메시지' 이미지 카드 미리보기 — 봇이 붙이는 PNG 와 같은 템플릿(lib/botCards.js)을 샘플 값으로 그린다
//    GET ?key=levelUp|roleGrant|cmdLevel|cmdRank|cmdAttend|cmdQuest|cmdInventory|cmdPass|rankerAnnounce&tier=<0-9, 없으면 브론즈>
//    한 사람 카드는 미리보기를 여는 관리자 이름 · 사진으로 그린다(사진을 못 받으면 첫 글자 원형).
//    📌 2026-10-16 운영자 "디코 메시지 창에 스킨 껴서 확인 가능하게" — &skin=<카드 테두리> · &scene=<카드 배경> · &frame=<프로필 테두리>(아는 키만, 아니면 400).
//       카드 테두리 · 배경은 SKIN_CARD_KINDS 카드에만 그려진다(봇과 같다)

const fail = (message, status = 400) => NextResponse.json({ success: false, message, error: message }, { status });

// 📌 경로는 글자 그대로 적는다 — 배포 때 파일 추적이 이 글꼴들을 함수에 함께 싣도록 (lib/botCards.js 의 CARD_FONT_FILES 와 같은 파일)
const FONT_FILES = [
  { weight: 500, path: join(process.cwd(), "assets/fonts/Pretendard-Medium.otf") },
  { weight: 700, path: join(process.cwd(), "assets/fonts/Pretendard-Bold.otf") },
  { weight: 900, path: join(process.cwd(), "assets/fonts/Pretendard-Black.otf") },
];

let fontsPromise = null;
function loadFonts() {
  if (!fontsPromise) {
    fontsPromise = Promise.all(FONT_FILES.map((f) => readFile(f.path)))
      .then((bufs) => ({
        fonts: bufs.map((data, i) => ({ name: CARD_FONT, data, weight: FONT_FILES[i].weight, style: "normal" })),
        has: fontCoverage(bufs[0]),
      }))
      .catch((e) => {
        fontsPromise = null; // 다음 요청에서 다시 읽는다
        throw e;
      });
  }
  return fontsPromise;
}

export async function GET(request) {
  const auth = await requireAdmin();
  if (auth.deny) return auth.deny;

  const sp = request.nextUrl.searchParams;
  const key = sp.get("key") || "";
  if (!isCardKind(key)) return fail("잘못된 카드입니다.");
  const tierRaw = sp.get("tier");
  if (tierRaw !== null && tierRaw !== "" && !(/^\d+$/.test(tierRaw) && Number(tierRaw) < CARD_TIERS.length)) return fail("잘못된 등급입니다.");
  const tier = tierRaw === null || tierRaw === "" ? 1 : Number(tierRaw);
  const skin = sp.get("skin") || "", scene = sp.get("scene") || "", frame = sp.get("frame") || "";
  if (skin && !CARD_SKIN_KEYS.includes(skin)) return fail("잘못된 카드 테두리입니다.");
  if (scene && !CARD_SCENE_KEYS.includes(scene)) return fail("잘못된 카드 배경입니다.");
  if (frame && !(Object.prototype.hasOwnProperty.call(FRAME_OF, frame) && Object.prototype.hasOwnProperty.call(FRAME_ART, frame))) return fail("잘못된 프로필 테두리입니다.");
  const dressed = SKIN_CARD_KINDS.includes(key);

  try {
    const one = key !== "rankerAnnounce";
    const [{ fonts, has }, avatar] = await Promise.all([loadFonts(), one ? fetchAvatarDataUri(auth.session?.user?.image) : null]);
    const data = sampleCardData(key, tier, avatar, dressed ? skin : "", dressed ? scene : "");
    if (one && auth.name) data.name = auth.name;
    if (frame) data.frame = frame;
    // 📌 /시즌패스 · /인벤토리 — 지금 시즌의 카드로(시즌 3부터 새 모습 — 봇과 같다)
    if (key === "cmdPass" || key === "cmdInventory") {
      const season = currentSeason();
      data.season = season.number;
      data.seasonName = season.name;
    }
    // 📌 출석 — 시즌 3부터 패스 XP 한 줄(봇과 같다)
    if ((key === "cmdAttend" || key === "autoAttend") && usesPassXp(currentSeason())) data.passXp = passGainOf("attend");
    // 📌 /레벨 — 보는 관리자가 단 배지(등급 아래). 못 읽으면 배지 없이
    if (key === "cmdLevel" && auth.session?.user?.id) {
      const id = String(auth.session.user.id);
      data.badges = ((await badgesOfUsers([id]).catch(() => null))?.get(id) || []).filter((b) => !b.imageUrl);
    }
    const { width, height } = cardSizeOf(key, data);
    // 도트 아이콘("art:<키>") — 봇과 같은 96px 그림
    const art = (k) => itemArtSvg(k, { size: 96 });
    return new ImageResponse(buildCard(key, data, createElement, { has, art, scene: sceneLayer, pass: passCardArt }), {
      width,
      height,
      fonts,
      headers: { "Cache-Control": "private, max-age=60" },
    });
  } catch (e) {
    console.error("봇 메시지 카드 미리보기 오류:", e);
    return fail("카드를 그리지 못했습니다.", 500);
  }
}
