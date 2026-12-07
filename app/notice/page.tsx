import { connectToDatabase } from "@/lib/mongodb";
import Post from "@/models/Post";
import { bannerUrls } from "@/lib/postBanner";
import NoticeClient from "./NoticeClient";

// 📌 공지 URL(/notice?id=...) 공유 시 디스코드/카톡 카드에 해당 공지 제목이 뜨도록 동적 OG 태그 생성
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const params = await searchParams;
  const id = params?.id;

  if (id && /^[0-9a-fA-F]{24}$/.test(id)) {
    try {
      await connectToDatabase();
      // 📌 2026-12-07 배너 그림(data:)은 빼고 읽는다 — 그림 주소로 바꿔 미리보기에 싣는다(lib/postBanner.js)
      const post: any = await Post.findById(id).select("-bannerUrl").lean();
      if (post) post.bannerUrl = (await bannerUrls([id])).get(String(post._id)) || "";
      // 가린 글·서포터즈 글·공개 시각 전 예약 글은 링크 미리보기로도 새면 안 된다
      if (post && !post.hidden && post.category !== "서포터즈" && !(post.publishAt && new Date(post.publishAt) > new Date())) {
        const desc = (post.content || "").replace(/[*_~=#>\[\]{}|]/g, "").slice(0, 90) || "나의 활동이 곧 나의 자산이 되는 곳";
        return {
          title: `${post.title} | 고급 이글루`,
          description: desc,
          openGraph: {
            title: post.title,
            description: desc,
            // siteName 은 넣지 않는다 — 프리뷰 맨 위에 사이트 이름 줄이 하나 더 붙는다
            type: "article",
            images: post.bannerUrl ? [{ url: post.bannerUrl }] : [{ url: "/logo.png", width: 500, height: 500 }],
          },
        };
      }
    } catch {}
  }

  return {
    title: "공지사항 | 고급 이글루",
    description: "고급 이글루의 최신 소식과 주요 안내를 확인하세요.",
  };
}

export default function NoticePage() {
  return <NoticeClient />;
}
