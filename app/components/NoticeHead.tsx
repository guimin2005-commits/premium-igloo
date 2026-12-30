import React from "react";

// 📌 공지 글 머리(12/30 시안 1 「다듬은 글」) — 종류 · 날짜 한 줄, 제목, 가는 줄. 공지 보기(app/notice/[id])와 글쓰기 미리보기(app/write/PostPreview)가 같이 쓴다
//    right — 줄 오른쪽(링크 복사)
export default function NoticeHead({ tag, pinned, date, title, right }: { tag: string; pinned?: boolean; date: string; title: React.ReactNode; right?: React.ReactNode }) {
  const red = tag === "중요" || tag === "업데이트";
  return (
    <header className="pb-6 mb-6 md:pb-9 md:mb-9 border-b border-[#ededed]">
      <div className="flex items-center gap-3 text-[13px] md:text-[14px]">
        <span className={`font-bold ${red ? "text-[#e91e3f]" : "text-[#131313]"}`}>{tag}</span>
        <span className="font-medium text-[#6f6f6f] tabular-nums">{date}</span>
        {pinned && <span className="font-bold text-[#6f6f6f]">고정</span>}
        {right}
      </div>
      <h1 className="mt-2.5 text-[27px] md:text-[38px] font-black leading-[1.3] tracking-[-.02em] break-keep text-balance">{title}</h1>
    </header>
  );
}
