"use client";

import React, { useState, useEffect, ChangeEvent, FormEvent } from "react";
import BackLink from "../../components/BackLink";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Reveal } from "../../components/Lux";
import { RenderFormattedText } from "../../components/FormattedText";
import { useAdminView } from "../../components/AdminView";
import { openLogin } from "../../components/LoginPrompt";
import { MIN_AGE, MAX_AGE, kstToday, daysIn, birthKey, manAge } from "@/lib/birth";

/* 📌 구인 한 건 = 한 페이지 (이동 규칙 1). 화이트 & 블랙.
   지원도 모달이 아니라 이 페이지 안 '지원서' 시트에서 받는다. */

const WD = ["일", "월", "화", "수", "목", "금", "토"];
const pad = (n: number) => String(n).padStart(2, "0");
const fmt = (v: string) => {
  const d = new Date(v);
  if (isNaN(d.getTime())) return "";
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}(${WD[d.getDay()]})`;
};

const getRecruitStatus = (post: any) => {
  if (!post?.recruitPeriod) return "ongoing";
  const parts = String(post.recruitPeriod).split("~");
  if (parts.length === 2) {
    const endDateStr = parts[1].trim();
    if (endDateStr === "상시") return "ongoing";
    const now = new Date();
    const kstDate = new Date(now.getTime() + 9 * 60 * 60 * 1000);
    const todayStr = kstDate.toISOString().split("T")[0].replace(/-/g, ".");
    if (endDateStr < todayStr) return "ended";
  }
  return "ongoing";
};

const FIELD = "w-full h-11 bg-transparent border-b border-[#131313] text-[15px] font-bold text-[#131313] outline-none focus:border-[#e91e3f] transition-colors placeholder:font-medium placeholder:text-[#a3a3a3]";
const FIELD_LOCK = "w-full h-11 bg-transparent border-b border-[#ededed] text-[15px] font-bold text-[#5a5a5a] outline-none cursor-not-allowed";
const AREA = "w-full bg-transparent border-b border-[#131313] py-3 text-[14.5px] leading-[1.7] text-[#131313] outline-none focus:border-[#e91e3f] transition-colors resize-none placeholder:text-[#a3a3a3]";
const LABEL = "block text-[11px] font-black text-[#8a8a8a] mb-1";
// 📌 2026-12-07 생년월일 — 「나이」 숫자 칸이 애매해 년 · 월 · 일 고르기로(lib/birth.js). 밑줄 칸 결 그대로, 안 고른 칸은 옅은 글
const SELECT = `${FIELD} appearance-none pr-6 cursor-pointer`;
type Birth = { y: string; m: string; d: string };

function BirthSelect({ value, onChange }: { value: Birth; onChange: (v: Birth) => void }) {
  const t = kstToday();
  const years = Array.from({ length: MAX_AGE - MIN_AGE + 1 }, (_, i) => t.y - MIN_AGE - i);
  const months = Array.from({ length: 12 }, (_, i) => i + 1);
  const days = Array.from({ length: daysIn(Number(value.y) || 2000, Number(value.m) || 1) }, (_, i) => i + 1);
  // 년 · 월을 바꿔 그 달에 없는 날이 되면 일만 비운다(2월 30일 등)
  const set = (k: keyof Birth, v: string) => {
    const next = { ...value, [k]: v };
    if (next.d && next.y && next.m && Number(next.d) > daysIn(Number(next.y), Number(next.m))) next.d = "";
    onChange(next);
  };
  const cols: [keyof Birth, string, number[]][] = [["y", "년", years], ["m", "월", months], ["d", "일", days]];
  return (
    <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-3">
      {cols.map(([k, unit, list]) => (
        <div key={k} className="relative">
          <select name={`birth-${k}`} required value={value[k]} onChange={(e) => set(k, e.target.value)} aria-label={unit}
            className={`${SELECT} ${value[k] ? "" : "!font-medium !text-[#a3a3a3]"}`}>
            <option value="" disabled hidden>{unit}</option>
            {list.map((n) => <option key={n} value={String(n)} className="text-[#131313] font-bold">{n}{unit}</option>)}
          </select>
          <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute right-0.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#8a8a8a]" fill="none" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 8l5 5 5-5" />
          </svg>
        </div>
      ))}
    </div>
  );
}

export default function RecruitDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: session, status } = useSession() as any;
  const isLoggedIn = status === "authenticated";
  const { admin: isAdmin } = useAdminView(); // 📌 「유저 화면으로 보기」 켜면 수정 단추 없음

  const [post, setPost] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [formData, setFormData] = useState({ discordTag: "", intro: "", experience: "" });
  const [birth, setBirth] = useState<Birth>({ y: "", m: "", d: "" });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (session?.user?.name) setFormData((prev) => ({ ...prev, discordTag: String(session.user.name) }));
  }, [session]);

  useEffect(() => {
    fetch(`/api/posts/${id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (d?.success) setPost(d.data); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name as keyof typeof formData]: value }));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!birth.y || !birth.m || !birth.d) { setErrorMsg("생년월일을 골라 주세요."); return; }
    if (manAge({ y: +birth.y, m: +birth.m, d: +birth.d }) < MIN_AGE) { setErrorMsg(`만 ${MIN_AGE}세 이상만 지원할 수 있습니다.`); return; }
    setConfirmOpen(true);
  };

  const executeSubmit = async () => {
    setConfirmOpen(false);
    try {
      const res = await fetch("/api/recruit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...formData, birthDate: birthKey(+birth.y, +birth.m, +birth.d), position: post?.title || "" }),
      });
      const result = await res.json();
      if (result?.success) {
        setSubmitted(true);
        setFormData({ discordTag: session?.user?.name || "", intro: "", experience: "" });
        setBirth({ y: "", m: "", d: "" });
        setToast("지원서를 접수했습니다");
        setTimeout(() => setToast(""), 1800);
      } else {
        setErrorMsg(result?.message || "지원서를 접수하지 못했습니다. 잠시 후 다시 시도해 주세요.");
      }
    } catch {
      setErrorMsg("지원서를 접수하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    }
  };

  if (loading) return <div className="min-h-[60vh] flex items-center justify-center text-[#8a8a8a] text-sm">불러오는 중...</div>;

  if (!post) {
    return (
      <main className="w-full max-w-lg mx-auto px-6 py-40 text-center text-[#131313]">
        <h2 className="text-xl font-black mb-2">글을 찾을 수 없습니다</h2>
        <p className="text-[#8a8a8a] text-sm mb-6">삭제되었거나 잘못된 주소입니다.</p>
        <button onClick={() => router.push("/recruit")} className="rounded-full bg-[#f2f2f2] hover:bg-[#e0e0e0] text-[#5a5a5a] text-xs font-bold px-5 py-3 transition-colors">구인으로</button>
      </main>
    );
  }

  const isEnded = getRecruitStatus(post) === "ended";
  const role = (post.recruitRole || "").toUpperCase();
  const period = post.recruitPeriod || "미지정";

  const sections = [
    { label: "소개", body: post.recruitIntro },
    { label: "지원 자격", body: post.recruitQual },
    { label: "주요 업무", body: post.recruitTasks },
    { label: "우대 사항", body: post.recruitExtra },
    { label: "활동 혜택", body: post.recruitBenefits },
  ].filter((s) => s.body && String(s.body).trim() !== "");

  return (
    <main className="flex-1 w-full flex flex-col text-[#131313]">
      <article className="w-full px-5 md:px-8 pt-10 pb-24 md:pb-16">
        <div className="max-w-[820px] mx-auto">
          <Reveal>
            <div className="flex items-center gap-3 mb-6">
              <BackLink href="/recruit" label="구인" inline />
              <span className="h-px flex-1 bg-[#ededed]" />
              {isAdmin && (
                <button onClick={() => router.push(`/write?id=${post._id}`)}
                  className="text-[11px] font-bold text-[#8a8a8a] hover:text-[#131313] transition-colors">수정</button>
              )}
            </div>

            <div className="flex items-center gap-3 md:gap-4 mb-3 flex-wrap">
              {role && <span className="text-[12px] font-bold tracking-[0.04em] text-[#131313]">{role}</span>}
              <span className="text-[12px] font-bold text-[#8a8a8a] tabular-nums">{period}</span>
              <span className={`text-[11px] font-black ${isEnded ? "text-[#8a8a8a]" : "text-[#e91e3f]"}`}>{isEnded ? "마감" : "모집 중"}</span>
            </div>

            <h1 className="text-[24px] md:text-[32px] font-black tracking-tight leading-snug break-keep">{post.title}</h1>

            <div className="flex items-center gap-3 mt-5 pb-5 border-b border-[#ededed]">
              <span className="text-[11px] font-bold text-[#8a8a8a] tabular-nums">{fmt(post.publishAt || post.createdAt)}</span>
            </div>

            {/* 본문 */}
            <div className="py-7 space-y-7">
              {sections.map((s) => (
                <section key={s.label}>
                  <h2 className="text-[11px] font-black text-[#8a8a8a] pb-2.5 mb-3.5 border-b border-[#ededed]">{s.label}</h2>
                  <div className="text-[14px] md:text-[15px] leading-[1.9] text-[#5a5a5a] break-keep">
                    <RenderFormattedText text={String(s.body)} />
                  </div>
                </section>
              ))}
            </div>

            {/* 지원서 */}
            <div className="border-t border-[#131313] pt-7">
              {isEnded ? (
                <p className="text-[14px] font-bold text-[#8a8a8a]">마감된 모집입니다.</p>
              ) : submitted ? (
                <p className="text-[14px] font-bold text-[#131313]">지원이 접수되었습니다.</p>
              ) : !isLoggedIn ? (
                <div>
                  <h2 className="text-[20px] font-black tracking-tight mb-5">지원서</h2>
                  <button onClick={() => openLogin()}
                    className="h-11 px-6 rounded-full border-[1.5px] border-[#131313] text-[13px] font-extrabold text-[#131313] hover:bg-[#131313] hover:text-white transition-colors">Discord 로그인</button>
                </div>
              ) : (
                <form onSubmit={handleSubmit}>
                  <h2 className="text-[20px] font-black tracking-tight mb-6">지원서</h2>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-7">
                    <div>
                      <label className={LABEL}>디스코드 태그</label>
                      <input type="text" name="discordTag" required readOnly value={formData.discordTag} className={FIELD_LOCK} />
                    </div>
                    <div>
                      <label className={LABEL}>생년월일<span className="ml-1.5 font-bold text-[#a3a3a3]">만 {MIN_AGE}세 이상</span></label>
                      <BirthSelect value={birth} onChange={setBirth} />
                    </div>
                  </div>

                  <div className="mt-7">
                    <label className={LABEL}>포지션</label>
                    <div className={`${FIELD_LOCK} flex items-center truncate`}>{post.title}</div>
                  </div>

                  <div className="mt-7">
                    <label className={LABEL}>자기소개 및 지원 포부</label>
                    <textarea name="intro" required rows={5} value={formData.intro} onChange={handleChange} placeholder="자세히 적을수록 좋습니다." className={AREA} />
                  </div>

                  <div className="mt-7">
                    <label className={LABEL}>관련 경험<span className="ml-1.5 font-bold text-[#a3a3a3]">선택</span></label>
                    <textarea name="experience" rows={4} value={formData.experience} onChange={handleChange} placeholder="스태프 경험이 있다면 적어 주세요." className={AREA} />
                  </div>

                  {errorMsg && <p className="mt-6 text-[13px] font-bold text-[#e91e3f]">{errorMsg}</p>}

                  <div className="mt-8 flex flex-col md:flex-row md:items-center gap-3 md:gap-4">
                    <button type="submit"
                      className="w-full md:w-auto h-11 px-8 rounded-full bg-[#e91e3f] hover:bg-[#d01634] text-white text-[13px] font-extrabold transition-colors order-2 md:order-1">제출하기</button>
                    <span className="text-[12px] font-bold text-[#8a8a8a] order-1 md:order-2">제출 후 수정 불가</span>
                  </div>
                </form>
              )}
            </div>
          </Reveal>
        </div>
      </article>

      {confirmOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={() => setConfirmOpen(false)}>
          <div className="bg-white rounded-3xl w-full max-w-sm p-7 text-center border border-[#ededed] shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-black text-[#131313] mb-2">지원서를 제출할까요?</h2>
            <p className="text-[12px] text-[#8a8a8a] mb-6">제출 후에는 수정할 수 없습니다.</p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmOpen(false)} className="flex-1 py-3 rounded-xl bg-[#f2f2f2] hover:bg-[#e0e0e0] text-[#5a5a5a] text-[13px] font-bold transition-colors">취소</button>
              <button onClick={executeSubmit} className="flex-1 py-3 rounded-xl bg-[#e91e3f] hover:bg-[#d01634] text-white text-[13px] font-bold transition-colors">제출</button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-24 md:bottom-8 right-4 md:right-6 z-[200] pointer-events-none">
          <div className="px-5 py-3 rounded-2xl bg-[#131313] text-white text-xs font-bold shadow-2xl">{toast}</div>
        </div>
      )}
    </main>
  );
}
