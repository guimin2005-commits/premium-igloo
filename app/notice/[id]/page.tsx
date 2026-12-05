"use client";

import React, { useState, useEffect } from "react";
import BackLink from "../../components/BackLink";
import { useParams, useRouter } from "next/navigation";
import { Reveal } from "../../components/Lux";
import { RenderFormattedText } from "../../components/FormattedText";
import { useAdminView } from "../../components/AdminView";
import { Sk, SkWrap } from "../../arctic/skeletons/Sk";

/* 📌 소식 공지 한 건 = 한 페이지 (이동 규칙 1). 화이트 & 블랙. */

// 📌 2026-11-14 로딩 뼈대 — 글과 같은 틀(돌아가기 줄 · 태그 · 제목 · 날짜 줄 · 본문)
const DetailSkeleton = () => (
  <main className="flex-1 w-full flex flex-col text-[#131313]">
    <article className="w-full px-5 md:px-8 pt-10 pb-20">
      <SkWrap className="max-w-[820px] mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <Sk className="h-4 w-20 rounded" />
          <span className="h-px flex-1 bg-[#ededed]" />
        </div>
        <Sk i={1} className="h-[13px] w-10 rounded mb-4" />
        <Sk i={1} className="h-[30px] md:h-[40px] w-4/5 rounded" />
        <div className="flex items-center gap-3 mt-5 pb-5 border-b border-[#ededed]">
          <Sk i={2} className="h-[13px] w-24 rounded" />
          <Sk i={2} className="ml-auto h-[27px] w-[70px] rounded-full" />
        </div>
        <Sk i={3} className="mt-7 h-4 w-full rounded" />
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
        <div className="max-w-[820px] mx-auto">
          <Reveal>
            <div className="flex items-center gap-3 mb-6">
              <BackLink href="/notice" label="공지사항" inline />
              <span className="h-px flex-1 bg-[#ededed]" />
              {isAdmin && (
                <button onClick={() => router.push(`/write?id=${post._id}`)}
                  className="text-[11px] font-bold text-[#8a8a8a] hover:text-[#131313] transition-colors">수정</button>
              )}
            </div>

            <div className="flex items-center gap-2 mb-4 flex-wrap">
              <span className={`text-[11px] font-black ${important ? "text-[#e91e3f]" : "text-[#8a8a8a]"}`}>
                {important ? "중요" : post.noticeTag === "업데이트" ? "업데이트" : "일반"}
              </span>
              {post.isPinned && <span className="text-[11px] font-black text-[#a3a3a3]">고정</span>}
            </div>

            <h1 className="text-[24px] md:text-[32px] font-black tracking-tight leading-snug break-keep">{post.title}</h1>

            <div className="flex items-center gap-3 mt-5 pb-5 border-b border-[#ededed]">
              <span className="text-[11px] font-bold text-[#8a8a8a] tabular-nums">{fmt(shown)}</span>
              <button
                onClick={() => { navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 1600); }}
                className="ml-auto inline-grid place-items-center rounded-full px-3.5 py-1.5 text-[10px] font-bold bg-[#f2f2f2] hover:bg-[#e0e0e0] text-[#5a5a5a] transition-colors">
                {/* 📌 두 글자를 한 칸에 겹쳐 폭을 긴 쪽에 고정 — 누른 뒤 "복사됨"으로 바뀌며 단추가 줄어들지 않게 */}
                <span className={`col-start-1 row-start-1 ${copied ? "invisible" : ""}`}>링크 복사</span>
                <span aria-hidden={!copied} className={`col-start-1 row-start-1 ${copied ? "" : "invisible"}`}>복사됨</span>
              </button>
            </div>

            {post.bannerUrl && (
              <div className="mt-7 w-full aspect-[16/7] bg-[#f2f2f2] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={post.bannerUrl} alt="" className="w-full h-full object-cover" />
              </div>
            )}

            <div className="mt-7 text-[14px] md:text-[15px] leading-[1.9] text-[#5a5a5a] break-keep">
              <RenderFormattedText text={post.content || ""} />
            </div>
          </Reveal>
        </div>
      </article>
    </main>
  );
}
