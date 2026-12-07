// 📌 2026-12-07 글 배너 그림(data: 주소)은 목록 · 상세 응답에 싣지 않는다.
//    배너를 글자(base64)로 글 안에 넣어 두면 DB 가 초당 ~100KB 로 읽혀(실측: 820KB 배너 한 건 8.4초) 이벤트 목록이 11초,
//    대회 목록이 8.5초 걸렸다(홈 · LEVEL · 명예의 전당도 같은 목록을 부른다).
//    응답의 bannerUrl 은 /api/posts/<id>/banner?v=<판> 주소로 바꾸고, 그림은 그 주소가 한 번 읽어 브라우저 · CDN 에 길게 남긴다.
//    v 는 그림 길이 + 가운데 · 끝 조각에서 만든다 — 그림을 바꾸면 주소도 바뀐다(옛 캐시를 볼 일 없다)
//    http(s) 주소 배너는 그대로 싣는다.
import crypto from "crypto";
import mongoose from "mongoose";
import Post from "@/models/Post";

const OID = /^[0-9a-fA-F]{24}$/;
const PIECE = 48;
// 이 사이트 배너 주소(상대 · 절대 모두) — 글쓰기에서 그대로 다시 저장될 때 알아본다
const REF = /^(?:https?:\/\/[^/\s]+)?\/api\/posts\/([0-9a-fA-F]{24})\/banner(?:[?#]|$)/;

export const bannerVersion = (n, mid, tail) =>
  crypto.createHash("sha1").update(`${n}:${mid}:${tail}`).digest("base64url").slice(0, 12);

// 서버가 가진 배너 문자열로 판 계산(그림 주소가 받은 v 와 같은지 볼 때) — DB 쪽 계산과 같은 자리를 자른다
export const bannerVersionOf = (s) => {
  const n = s.length;
  return bannerVersion(n, s.substr(Math.floor(n / 2), PIECE), s.substr(Math.max(0, n - PIECE), PIECE));
};

const bannerPath = (id, v) => `/api/posts/${id}/banner?v=${v}`;

// 글 id 여럿 → Map(id → 응답에 실을 bannerUrl). 배너 문자열은 DB 밖으로 나오지 않는다(길이 · 조각만)
export async function bannerUrls(ids) {
  const list = [...new Set(ids.map(String))].filter((s) => OID.test(s));
  const out = new Map();
  if (!list.length) return out;
  const rows = await Post.aggregate([
    { $match: { _id: { $in: list.map((s) => new mongoose.Types.ObjectId(s)) } } },
    { $project: { b: { $cond: [{ $eq: [{ $type: "$bannerUrl" }, "string"] }, "$bannerUrl", ""] } } },
    { $addFields: { n: { $strLenCP: "$b" }, d: { $eq: [{ $substrCP: ["$b", 0, 5] }, "data:"] } } },
    {
      $project: {
        d: 1,
        n: 1,
        url: { $cond: ["$d", "", "$b"] },
        mid: { $cond: ["$d", { $substrCP: ["$b", { $toInt: { $floor: { $divide: ["$n", 2] } } }, PIECE] }, ""] },
        tail: { $cond: ["$d", { $substrCP: ["$b", { $max: [0, { $subtract: ["$n", PIECE] }] }, PIECE] }, ""] },
      },
    },
  ]);
  for (const r of rows) {
    const id = String(r._id);
    out.set(id, r.d ? bannerPath(id, bannerVersion(r.n, r.mid, r.tail)) : r.url || "");
  }
  return out;
}

// bannerUrl 을 뺀 글(문서 · 객체) → 배너 주소를 채운 객체
export async function withBanners(docs) {
  const map = await bannerUrls(docs.map((d) => d._id));
  return docs.map((d) => {
    const o = typeof d.toObject === "function" ? d.toObject() : { ...d };
    o.bannerUrl = map.get(String(o._id)) ?? "";
    return o;
  });
}

// 글쓰기가 불러온 배너 주소를 그대로 다시 보낼 때 — 제 글 주소면 저장된 그림을 그대로 두고(칸을 뺀다),
//   다른 글 주소면 그 글의 그림을 옮겨 담는다(주소만 남으면 그 글이 지워질 때 그림도 사라진다)
export async function resolveBannerRef(body, selfId) {
  const m = typeof body?.bannerUrl === "string" ? body.bannerUrl.trim().match(REF) : null;
  if (!m) return;
  if (selfId && m[1].toLowerCase() === String(selfId).toLowerCase()) {
    delete body.bannerUrl;
    return;
  }
  const src = await Post.findById(m[1]).select("bannerUrl").lean();
  body.bannerUrl = src?.bannerUrl || "";
}

// data: 주소 → { type, buf }. 그림(image/*)만 — 다른 종류를 이 사이트 주소로 내보내지 않는다
export function decodeBanner(s) {
  if (typeof s !== "string" || !s.startsWith("data:")) return null;
  const comma = s.indexOf(",");
  if (comma < 0) return null;
  const head = s.slice(5, comma);
  const type = (head.split(";")[0] || "").trim().toLowerCase();
  if (!/^image\/[a-z0-9.+-]+$/.test(type)) return null;
  const body = s.slice(comma + 1);
  try {
    const buf = /;base64$/i.test(head) ? Buffer.from(body, "base64") : Buffer.from(decodeURIComponent(body), "utf8");
    return buf.length ? { type, buf } : null;
  } catch {
    return null;
  }
}
