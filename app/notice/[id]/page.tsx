"use client";

import React, { useState, useEffect } from "react";
import BackLink from "../../components/BackLink";
import { useParams, useRouter } from "next/navigation";
import { Reveal } from "../../components/Lux";
import { RenderFormattedText } from "../../components/FormattedText";
import NoticeHead from "../../components/NoticeHead";
import { useAdminView } from "../../components/AdminView";
import { Sk, SkWrap } from "../../arctic/skeletons/Sk";

/* 📌 소식 공지 한 건 = 한 페이지 (이동 규칙 1). 화이트 & 블랙. */

// 📌 2026-11-14 로딩 뼈대 — 글과 같은 틀(돌아가기 줄 · 태그 · 제목 · 날짜 줄 · 본문)
const DetailSkeleton = () => (
  <main className="flex-1 w-full flex flex-col text-[#131313]">
    <article className="w-full px-5 md:px-8 pt-10 pb-20">
      <SkWrap className="max-w-[860px] mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <Sk className="h-4 w-20 rounded" />
          <span className="h-px flex-1 bg-[#ededed]" />
        </div>
        <div className="flex items-center gap-3 h-8">
          <Sk i={1} className="h-[14px] w-12 rounded" />
          <Sk i={1} className="h-[14px] w-24 rounded" />
          <Sk i={1} className="ml-auto h-8 w-[78px] rounded-full" />
        </div>
        <div className="mt-2.5 pb-6 mb-6 md:pb-9 md:mb-9 border-b border-[#ededed]">
          <Sk i={2} className="h-[35px] md:h-[49px] w-4/5 rounded" />
        </div>
        <Sk i={3} className="h-4 w-full rounded" />
        <Sk i={3} className="mt-3 h-4 w-11/12 rounded" />
        <Sk i={4} className="mt-3 h-4 w-3/4 rounded" />
        <Sk i={4} className="mt-3 h-4 w-2/3 rounded" />
      </SkWrap>
    </article>
  </main>
);

const WD = ["일", "월", "화", "수", "목", "금", "토"];
const pad = (n: number) => String(n).padStart(2, "0");
const fmt = (v: string) => {
  const d = new Date(v);
  if (isNaN(d.getTime())) return "";
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}(${WD[d.getDay()]})`;
};

export default function NoticeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { admin: isAdmin } = useAdminView(); // 📌 「유저 화면으로 보기」 켜면 수정 단추 없음

  const [post, setPost] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch(`/api/posts/${id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (d?.success) setPost(d.data); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <DetailSkeleton />;

  if (!post) {
    return (
      <main className="w-full max-w-lg mx-auto px-6 py-40 text-center text-[#131313]">
        <h2 className="text-xl font-black mb-2">글을 찾을 수 없습니다</h2>
        <p className="text-[#8a8a8a] text-sm mb-6">삭제되었거나 잘못된 주소입니다.</p>
        <button onClick={() => router.push("/notice")} className="rounded-full bg-[#f2f2f2] hover:bg-[#e0e0e0] text-[#5a5a5a] text-xs font-bold px-5 py-3 transition-colors">공지사항으로</button>
      </main>
    );
  }

  const important = post.noticeTag === "중요" || post.noticeTag === "필독" || post.noticeType === "중요" || post.isImportant;
  const shown = post.publishAt || post.createdAt;

  return (
    <main className="flex-1 w-full flex flex-col text-[#131313]">
      <article className="w-full px-5 md:px-8 pt-10 pb-20">
        <div className="max-w-[860px] mx-auto">
          <Reveal>
            <div className="flex items-center gap-3 mb-6">
              <BackLink href="/notice" label="공지사항" inline />
              <span className="h-px flex-1 bg-[#ededed]" />
              {isAdmin && (
                <button onClick={() => router.push(`/write?id=${post._id}`)}
                  className="text-[11px] font-bold text-[#8a8a8a] hover:text-[#131313] transition-colors">수정</button>
              )}
            </div>

            {/* 📌 12/30 시안 1 「다듬은 글」 — 머리는 NoticeHead, 본문은 article 판(글쓰기 미리보기 app/write/PostPreview 와 같이) */}
            <NoticeHead
              tag={important ? "중요" : post.noticeTag === "업데이트" ? "업데이트" : "일반"}
              pinned={!!post.isPinned}
              date={fmt(shown)}
              title={post.title}
              right={(
                <button
                  onClick={() => { navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 1600); }}
                  className="ml-auto inline-grid place-items-center rounded-full px-3.5 h-8 text-[12px] font-bold bg-[#f2f2f2] hover:bg-[#e0e0e0] text-[#5a5a5a] transition-colors">
                  {/* 📌 두 글자를 한 칸에 겹쳐 폭을 긴 쪽에 고정 — 누른 뒤 "복사됨"으로 바뀌며 단추가 줄어들지 않게 */}
                  <span className={`col-start-1 row-start-1 ${copied ? "invisible" : ""}`}>링크 복사</span>
                  <span aria-hidden={!copied} className={`col-start-1 row-start-1 ${copied ? "" : "invisible"}`}>복사됨</span>
                </button>
              )}
            />

            {post.bannerUrl && (
              <div className="mb-7 w-full aspect-[16/7] rounded-xl md:rounded-2xl bg-[#f2f2f2] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={post.bannerUrl} alt="" className="w-full h-full object-cover" />
              </div>
            )}

            <RenderFormattedText article text={post.content || ""} />
          </Reveal>
        </div>
      </article>
    </main>
  );
}
