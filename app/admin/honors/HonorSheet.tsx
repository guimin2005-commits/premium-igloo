"use client";

// 📌 명예의 전당 창(2026-12-24 — 알림 발송과 같은 틀) — 기록 추가 · 기록 수정 · 대회 우승 정보가 같이 쓴다
//    왼쪽 칸, 오른쪽은 공개 화면(app/hall-of-fame)의 그 줄 그대로(움직임만 뺐다). 저장은 부르는 쪽(page.tsx)
import React, { useEffect, useState } from "react";
import { DiscordIdInput, parseIds, useDiscordProfiles } from "../../components/DiscordIds";
import { HONOR_CATEGORIES, dateOf, groupOf, rankLabelOf, yearsOf } from "@/lib/honors";
import { Btn, ConfirmDialog, FormSheet, SwapLabel, inputClass } from "../ui";
import { PickPills, SHEET_LAB, SheetSplit, WRAP } from "../listParts";

export type HonorForm = {
  _id: string; // "" = 새 기록
  source: "manual" | "tournament";
  category: string; title: string; winner: string; winnerId: string; detail: string; dateLabel: string; createdAt?: string;
};
export const EMPTY_HONOR: HonorForm = { _id: "", source: "manual", category: "SYSTEM : LEVEL", title: "", winner: "", winnerId: "", detail: "", dateLabel: "" };

export default function HonorSheet({ form, onChange, onClose, onSave, busy }: { form: HonorForm; onChange: (f: HonorForm) => void; onClose: () => void; onSave: () => void; busy: boolean }) {
  const set = (p: Partial<HonorForm>) => onChange({ ...form, ...p });
  const tour = form.source === "tournament";
  const input = (key: "title" | "winner" | "dateLabel" | "detail", label: string, placeholder: string, max = 120) => (
    <label className="block mb-4">
      <span className={SHEET_LAB}>{label}</span>
      <input type="text" value={form[key]} maxLength={max} placeholder={placeholder} onChange={(e) => set({ [key]: e.target.value })} className={inputClass} />
    </label>
  );
  // 고치던 것이 있으면 닫기 전에 한 번 묻는다
  const [first] = useState(form);
  const [ask, setAsk] = useState(false);
  const dirty = (["category", "title", "winner", "winnerId", "detail", "dateLabel"] as const).some((k) => form[k] !== first[k]);
  const leave = () => { if (dirty) setAsk(true); else onClose(); };
  const ready = !!form.winner.trim() && (tour || !!form.title.trim());
  return (
    <>
    <FormSheet open onClose={leave} title={tour ? "우승 정보 수정" : form._id ? "기록 수정" : "기록 추가"} sub={tour ? form.title : undefined} width={1080} flush busy={busy}
      onSubmit={() => { if (ready) onSave(); }}
      footer={
        <>
          <Btn variant="secondary" className="flex-1 md:flex-none !h-11" onClick={leave}>취소</Btn>
          <Btn type="submit" className="flex-1 md:flex-none md:!min-w-[132px] !h-11" disabled={!ready}><SwapLabel swap={busy} to="저장 중…">{form._id ? "저장" : "추가"}</SwapLabel></Btn>
        </>
      }>
      <SheetSplit label="공개 화면에서 보이는 모습" left={
        <>
          {!tour && (
            <div className="mb-4">
              <p className={SHEET_LAB}>분류</p>
              <PickPills options={HONOR_CATEGORIES.map((c) => ({ v: c, l: c }))} value={form.category} onChange={(category) => set({ category })} />
            </div>
          )}
          {input("winner", tour ? "우승팀, 우승자" : "우승자, 팀 이름", "팀 이글루", 60)}
          {!tour && input("title", "기록 제목", "SYSTEM : LEVEL // S2")}
          {!tour && input("dateLabel", "표시 기간", "2026.01.01 ~ 2026.06.30", 60)}
          {!tour && input("detail", "부가 설명", "최종 512레벨 달성")}
          <DiscordIdInput light value={form.winnerId} onChange={(winnerId) => set({ winnerId })} label="명단" accent="#131313" />
        </>
      } right={<HonorPreview form={form} />} />
    </FormSheet>
    <ConfirmDialog open={ask} danger title="저장하지 않은 수정" confirmLabel="버리기" cancelLabel="계속 수정" onConfirm={onClose} onCancel={() => setAsk(false)} />
    </>
  );
}

// 공개 화면 한 줄 — 값은 app/hall-of-fame/page.tsx HofStyles 의 폰 크기와 같다
function HonorPreview({ form }: { form: HonorForm }) {
  const { profiles, load } = useDiscordProfiles();
  useEffect(() => { load(parseIds(form.winnerId)); }, [form.winnerId, load]);
  const members = parseIds(form.winnerId).map((id) => profiles[id]).filter((p) => p && !p.failed);
  const showMembers = members.length > 1 || (members.length === 1 && members[0].globalName !== form.winner);
  const name = form.winner.trim();
  return (
    <div className="rounded-xl bg-[#080808] px-6 pt-6 pb-7 text-white">
      <p className="mb-5 text-[40px] font-black leading-none tracking-[-0.05em] tabular-nums text-[#d4af37]">{yearsOf(form)[0]}</p>
      <div className="border-l border-[#d4af37]/40 pl-5">
        <div className="mb-3.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d4af37]/40 bg-[#d4af37]/[0.06] px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-[#d4af37]"><span aria-hidden>✦</span>{rankLabelOf(form)}</span>
          <span className="text-[10px] font-black uppercase tracking-[0.05em] text-[#6b7280]">{groupOf(form)}</span>
          {form.dateLabel && <span className="ml-auto text-[12px] font-bold text-[#9ca3af] tabular-nums">{dateOf(form.dateLabel)}</span>}
        </div>
        <div className="mb-2.5 flex flex-wrap items-center gap-3">
          {members.length > 0 && (
            <div className="flex shrink-0 -space-x-3">
              {members.map((p) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={p.id} src={p.avatarUrl} alt="" className="h-11 w-11 rounded-full bg-[#1f2937] object-cover ring-2 ring-[#080808]" />
              ))}
            </div>
          )}
          <h3 className={`min-w-0 text-[30px] font-black leading-[1.1] tracking-[-0.03em] ${WRAP} ${name ? "" : "text-white/25"}`}>{name || "우승자"}</h3>
        </div>
        {showMembers && <p className="mb-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] font-medium text-[#9ca3af]">{members.map((p) => <span key={p.id}>{p.globalName}</span>)}</p>}
        <p className={`text-[13px] ${WRAP} ${form.title.trim() ? "text-[#d1d5db]" : "text-white/25"}`}>{form.title.trim() || "기록 제목"}</p>
        {form.detail.trim() && <p className={`mt-1.5 text-[12px] text-[#6b7280] ${WRAP}`}>{form.detail}</p>}
      </div>
    </div>
  );
}
