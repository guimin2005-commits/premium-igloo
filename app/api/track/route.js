export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { getSession } from "@/lib/apiAuth";
import { isAdminName } from "@/lib/admins";
import { nickOf } from "@/lib/nick";
import { kstToday } from "@/lib/kst";
import SiteVisit from "@/models/SiteVisit";
import PostView from "@/models/PostView";
import Post from "@/models/Post";

// 📌 2026-12-13 방문 · 글 조회 기록 받기 — 화면(app/components/SiteTracker.tsx)이 브라우저 세션마다 하루 한 번(v) · 글마다 한 번(post) 보낸다.
//    POST { a: 브라우저 ID, v?: true, post?: 글 ID } → 언제나 { ok: true }(기록 실패가 화면을 막지 않게)
//    · 관리자 계정 · 봇(헤드리스 포함)은 적지 않는다
//    · 본 도메인(premiumigloo.com) 밖은 dev 로 적어 통계에서 뺀다(테스트 사이트 · 캡처 도구가 숫자를 부풀리지 않게)
const OK = () => NextResponse.json({ ok: true });
const ANON = /^[a-z0-9-]{8,64}$/i;
const BOT_UA = /bot|crawl|spider|slurp|headless|lighthouse|facebookexternalhit|embedly/i;

// 같은 키로 동시에 두 번 오면 upsert 하나가 중복 키로 실패한다 — 그건 이미 적힌 것이라 넘긴다
const upsert = (Model, filter, set, base) =>
  Model.updateOne(filter, { $setOnInsert: base, $set: set, $inc: { hits: 1 } }, { upsert: true }).catch((e) => {
    if (e?.code !== 11000) throw e;
  });

export async function POST(req) {
  try {
    if (BOT_UA.test(req.headers.get("user-agent") || "")) return OK();
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return OK();
    const session = await getSession();
    const user = session?.user;
    if (user?.name && isAdminName(user.name)) return OK();
    const userId = user?.id ? String(user.id) : "";
    const anon = typeof body.a === "string" && ANON.test(body.a) ? body.a : "";
    const vid = userId ? `u:${userId}` : anon ? `a:${anon}` : "";
    if (!vid) return OK();

    const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "").toLowerCase().split(":")[0];
    const dev = !/(^|\.)premiumigloo\.com$/.test(host);
    const now = new Date();
    const who = userId ? { name: nickOf(user), account: String(user.name || "") } : {};
    const base = { first: now, userId, dev };

    await connectToDatabase();
    const jobs = [];
    if (body.v === true) jobs.push(upsert(SiteVisit, { day: kstToday(), vid }, { last: now, ...who }, base));
    const postId = typeof body.post === "string" ? body.post : "";
    if (mongoose.isValidObjectId(postId) && /^[0-9a-f]{24}$/i.test(postId)) {
      jobs.push(
        Post.exists({ _id: postId }).then((hit) => (hit ? upsert(PostView, { postId, vid }, { last: now, ...who }, base) : null))
      );
    }
    await Promise.all(jobs);
  } catch (e) {
    console.error("방문 기록 실패:", e?.message || e);
  }
  return OK();
}
