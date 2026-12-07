import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { connectToDatabase } from "@/lib/mongodb";
import { authOptions } from "@/lib/authOptions";
import { isAdminName } from "@/lib/admins";
import { isSupporterViewer } from "@/lib/adminViewServer";
import { decodeBanner, bannerVersionOf } from "@/lib/postBanner";
import Post from "@/models/Post";

// 📌 2026-12-07 글 배너 그림 — 글 안에 data: 주소로 들어 있는 그림을 그림 파일로 내보낸다(lib/postBanner.js).
//    목록 · 상세 응답은 이 주소만 싣는다. 주소의 v 가 지금 그림과 같으면 1년 캐시(브라우저 · CDN) — 그림을 바꾸면 v 도 바뀐다.
//    가린 글 · 예약 글은 관리자만, 서포터즈 글은 서포터즈만(글 상세 API 와 같은 기준) · 그 그림은 캐시에 남기지 않는다

// 인스턴스 메모리 — 같은 인스턴스의 다음 요청은 DB 를 다시 읽지 않는다(공개 글 그림만 · 합계 상한)
const MEM_LIMIT = 12 * 1024 * 1024;
const mem = new Map(); // `${id}:${v}` → { type, buf }
let memBytes = 0;
const remember = (key, hit) => {
  if (hit.buf.length > MEM_LIMIT / 2) return;
  mem.delete(key);
  mem.set(key, hit);
  memBytes += hit.buf.length;
  for (const [k, h] of mem) {
    if (memBytes <= MEM_LIMIT) break;
    mem.delete(k);
    memBytes -= h.buf.length;
  }
};

const LONG = "public, max-age=31536000, s-maxage=31536000, immutable";
const send = (hit, cache) =>
  new Response(hit.buf, {
    headers: {
      "Content-Type": hit.type,
      "Content-Length": String(hit.buf.length),
      "Cache-Control": cache,
      "X-Content-Type-Options": "nosniff",
      // svg 를 이 사이트 주소로 바로 열어도 글 안의 스크립트가 돌지 않게
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
const notFound = () => NextResponse.json({ error: "그림이 없습니다." }, { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    if (!/^[0-9a-fA-F]{24}$/.test(id)) return notFound();
    const v = new URL(request.url).searchParams.get("v") || "";
    const key = `${id}:${v}`;
    const hit = v && mem.get(key);
    if (hit) return send(hit, LONG);

    await connectToDatabase();
    // 볼 수 있는 글인지 먼저(가벼운 칸만) — 무거운 그림은 그다음에 읽는다
    const meta = await Post.findById(id).select("hidden publishAt category").lean();
    if (!meta) return notFound();
    const scheduled = !!meta.publishAt && new Date(meta.publishAt) > new Date();
    const restricted = !!meta.hidden || scheduled || meta.category === "서포터즈";
    if (restricted) {
      const session = await getServerSession(authOptions);
      const ok = meta.category === "서포터즈" && !meta.hidden && !scheduled
        ? await isSupporterViewer(session)
        : isAdminName(session?.user?.name);
      if (!ok) return notFound();
    }

    const p = await Post.findById(id).select("bannerUrl").lean();
    const s = typeof p?.bannerUrl === "string" ? p.bannerUrl : "";
    // data: 가 아닌 배너(http 주소)는 그 주소로 보낸다
    if (/^https?:\/\//i.test(s)) return NextResponse.redirect(s, { status: 307 });
    const got = decodeBanner(s);
    if (!got) return notFound();
    if (restricted) return send(got, "private, no-store");

    // 옛 주소(그림을 바꾸기 전 v)로 온 요청은 지금 그림을 짧게만 — 옛 주소에 새 그림이 1년 붙어 있지 않게
    const fresh = v && v === bannerVersionOf(s);
    if (fresh) remember(key, got);
    return send(got, fresh ? LONG : "public, max-age=300");
  } catch (error) {
    console.error("배너 그림 에러:", error);
    return NextResponse.json({ error: "그림을 불러오지 못했습니다." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
