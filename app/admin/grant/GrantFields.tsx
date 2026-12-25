"use client";

// 📌 2026-12-23 지급 칸의 화면(운영자 「이대로 만들기」 — 시안 .claude/mockups/admin-tidy/draft-grant/2-종류별.png) — 상태 · 보내기는 ./useGrantForm.
//    종류 → 받는 사람(한 줄씩) → 금액 · 아이템 · 쿠폰 → 사유 → DM. 종류를 바꿔도 받는 사람 · 사유는 그대로.
//    ⚠️ DetailPane 은 PC · 폰 판을 둘 다 그린다 — 지급에 쓰는 값은 모두 훅에 두고, 여기 상태는 펼침 같은 보기뿐
import { useId, useLayoutEffect, useRef, useState } from "react";
import ItemPicker, { itemIconOf } from "../ItemPicker";
import { Btn, ConfirmDialog, FormSheet, MenuBtn, Segmented, Switch, type MenuItem } from "../ui";
import GrantDmBox from "./GrantDmBox";
import LoadPicker from "./LoadPicker";
import PickList from "./PickList";
import XpGrantDm from "./XpGrantDm";
import { KIND_LABEL, type GrantForm, type GrantKind, type GrantPreset } from "./useGrantForm";
import type { Person } from "./useReceivers";

const WRAP = "break-keep [overflow-wrap:anywhere]";
const LINK = "text-[12px] font-bold text-[#5a5a5a] whitespace-nowrap outline-none transition-colors hover:text-[#131313] focus-visible:underline disabled:opacity-40";
const FOCUS = "transition-colors focus-within:border-[#131313] focus-within:ring-2 focus-within:ring-[#131313]/10";
const BOX = `flex items-center h-11 rounded-[10px] border border-[#c4c4c4] bg-white ${FOCUS}`;
export const GRANT_INPUT = "block w-full h-11 px-3.5 rounded-[10px] border border-[#c4c4c4] bg-white text-[14px] font-medium text-[#131313] outline-none transition-colors placeholder:text-[#a3a3a3] focus:border-[#131313] focus:ring-2 focus:ring-[#131313]/10";
const QUICK: Partial<Record<GrantKind, (readonly [number, string])[]>> = {
  xp: [[10000, "+1만"], [50000, "+5만"], [100000, "+10만"], [500000, "+50만"]],
  point: [[10, "+10"], [50, "+50"], [100, "+100"], [500, "+500"]],
  coin: [[100, "+100"], [500, "+500"], [1000, "+1,000"], [5000, "+5,000"]],
};
const DAYS = [{ v: "0", l: "영구" }, { v: "7", l: "7일" }, { v: "30", l: "30일" }, { v: "custom", l: "직접" }];
const num = (n: number) => n.toLocaleString("ko-KR");

// 숫자 칸 — 쉼표를 붙여 보이되 값은 숫자만. 쉼표가 늘고 줄어도 커서는 보던 숫자 옆에 그대로
function NumInput({ value, onChange, label, className = "" }: { value: string; onChange: (v: string) => void; label: string; className?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const after = useRef<number | null>(null); // 커서 오른쪽에 있던 숫자 수
  const shown = value ? num(Number(value)) : "";
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || after.current === null) return;
    let left = after.current, i = shown.length;
    while (i > 0 && left > 0) { i--; if (shown[i] !== ",") left--; }
    after.current = null;
    if (document.activeElement === el) el.setSelectionRange(i, i);
  });
  return (
    <input ref={ref} type="text" inputMode="numeric" autoComplete="off" aria-label={label} placeholder="0" value={shown}
      onChange={(e) => {
        after.current = e.target.value.slice(e.target.selectionEnd ?? e.target.value.length).replace(/[^\d]/g, "").length;
        onChange(e.target.value);
      }}
      className={`min-w-0 flex-1 h-full bg-transparent font-black tabular-nums text-[#131313] outline-none placeholder:text-[#c4c4c4] ${className}`} />
  );
}

function Field({ label, right, className = "mt-[22px]", children }: { label: string; right?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <div className={`relative ${className}`}>
      <div className="flex items-center gap-4 min-h-5 mb-2">
        <b className="mr-auto text-[13px] font-extrabold">{label}</b>
        {right}
      </div>
      {children}
    </div>
  );
}

// 「45,721,115 → 45,821,115」 — 회수는 0 아래로 내려가지 않는다(서버도 그렇게 자른다)
function Change({ from, delta }: { from: number; delta: number }) {
  return (
    <span className="inline-flex flex-wrap justify-end gap-x-[7px] text-[13px] font-bold text-[#8a8a8a] tabular-nums">
      <span className="whitespace-nowrap">{num(from)}</span>
      {delta !== 0 && <b className="font-extrabold text-[#131313] whitespace-nowrap"><span aria-hidden>→ </span>{num(Math.max(0, from + delta))}</b>}
    </span>
  );
}

function PersonRow({ f, p }: { f: GrantForm; p: Person }) {
  const [open, setOpen] = useState(false); // 같은 이름 후보
  const side = p.state === "miss" ? <span className="text-[#d01634]">{p.name === p.key ? "못 찾음" : "XP 기록 없음"}</span>
    : p.state === "fail" ? <button type="button" onClick={f.to.recheck} className="text-[#d01634] underline underline-offset-[3px] outline-none">다시 확인</button>
    : p.state === "amb" ? <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="text-[#a66400] underline underline-offset-[3px] outline-none">같은 이름 {p.candidates.length}명</button>
    : f.eachOn ? (
      <span className={`flex items-center w-[124px] h-[34px] px-2.5 rounded-lg border border-[#c4c4c4] bg-white ${FOCUS}`}>
        <NumInput value={p.amount} onChange={(v) => f.setPersonAmount(p.key, v)} label={`${p.name} 금액`} className="text-[14px]" />
        <span className="shrink-0 ml-1.5 text-[12px] font-bold text-[#8a8a8a]">{f.unit}</span>
      </span>
    )
    : p.held ? <span className="text-[#8a8a8a]">이미 보유, 건너뜀</span>
    : p.own ? <span className="text-[#8a8a8a]">{num(p.own)}개는 이미 보유</span>
    : f.money && (p.state === "ok" || p.name !== p.key) ? <Change from={f.heldNow(p)} delta={f.take ? -f.n : f.n} />
    : null;
  return (
    <li className="border-b border-[#f2f2f2]">
      <div className="flex items-center gap-2.5 min-h-11 py-1">
        <b className={`min-w-0 mr-auto text-[14px] font-extrabold ${WRAP} ${p.state === "wait" ? "animate-pulse text-[#8a8a8a]" : ""}`} title={p.name === p.key ? undefined : p.key}>{p.name}</b>
        <span className="shrink-0 max-w-[68%] text-right text-[13px] font-bold">{side}</span>
        <button type="button" aria-label={`${p.name} 빼기`} onClick={() => f.to.remove(p.key)}
          className="shrink-0 -mr-1.5 inline-flex items-center justify-center w-7 h-8 text-[#b4b4b4] hover:text-[#131313] outline-none focus-visible:text-[#131313]">
          <svg aria-hidden viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      {open && p.state === "amb" && (
        <ul className="pb-2">
          {p.candidates.map((c) => (
            <li key={c.userId}>
              <button type="button" onClick={() => f.to.pick(p.key, c.userId)} className={`flex flex-wrap items-baseline gap-x-2 min-h-8 text-left text-[13px] font-extrabold underline underline-offset-[3px] decoration-[#c4c4c4] hover:decoration-[#131313] outline-none ${WRAP}`}>
                {c.name || "이름 없음"}<span className="font-bold text-[#8a8a8a] tabular-nums">{c.userId}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

// 받는 사람 — Enter · 쉼표 · 붙여 넣기 · 칸 밖 누르기로 한 줄씩 들어간다
const SHOW = 8;
function Receivers({ f }: { f: GrantForm }) {
  const [text, setText] = useState("");
  const [more, setMore] = useState(false);
  const { people, tooMany } = f.to;
  const put = (v: string) => { setText(""); if (v.trim()) f.addPeople(v); };
  // 많으면 앞 여섯과 문제 있는 줄만 — 금액을 사람마다 적을 때는 모두 보여야 적는다
  const fold = !more && !f.eachOn && people.length > SHOW;
  const shown = fold ? people.filter((p, i) => i < SHOW - 2 || p.state === "miss" || p.state === "amb" || p.state === "fail") : people;
  return (
    <Field label="받는 사람" right={
      <>
        <LoadPicker disabled={f.all} onPick={(ids, from) => f.addPeople(ids, from)} />
        {/* 자리는 늘 그대로 — 누르면 아래 칸이 「전체 유저」로 바뀌고 ×로 돌아온다 */}
        <button type="button" disabled={f.all} onClick={() => f.turnAll(true)} className={LINK}>전체 유저</button>
      </>
    }>
      {f.all ? (
        <div className={`${BOX} px-3.5`}>
          <b className="mr-auto text-[14px] font-extrabold">전체 유저</b>
          <button type="button" aria-label="전체 유저 풀기" onClick={() => f.turnAll(false)} className="-mr-2 inline-flex items-center justify-center w-8 h-8 text-[#8a8a8a] hover:text-[#131313] outline-none focus-visible:text-[#131313]">
            <svg aria-hidden viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
      ) : (
        <>
          <input value={text} spellCheck={false} autoComplete="off" aria-label="받는 사람" placeholder="이름 또는 ID" className={GRANT_INPUT}
            onChange={(e) => (/[,\n]/.test(e.target.value) ? put(e.target.value) : setText(e.target.value))}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              if (text.trim()) { e.preventDefault(); put(text); }
            }}
            onPaste={(e) => {
              const t = e.clipboardData.getData("text");
              if (/[\n\r,]/.test(t)) { e.preventDefault(); put(`${text}${t}`); }
            }}
            onBlur={() => put(text)} />
          {tooMany && <p className="mt-2 text-[12px] font-bold text-[#d01634]">한 번에 200명까지입니다.</p>}
          {shown.length > 0 && <ul>{shown.map((p) => <PersonRow key={p.key} f={f} p={p} />)}</ul>}
          {(fold || (more && !f.eachOn && people.length > SHOW)) && (
            <button type="button" onClick={() => setMore(!more)} className={`${LINK} h-9`}>{more ? "접기" : `외 ${num(people.length - shown.length)}명 모두 보기`}</button>
          )}
          {f.eachOn && (
            <div className="flex items-center gap-4 mt-3.5">
              <span className="mr-auto text-[12px] font-bold text-[#5a5a5a] tabular-nums">합 {num(f.eachSum)} {f.unit}</span>
              <button type="button" onClick={() => f.turnEach(false)} className={LINK}>모두 같게</button>
            </div>
          )}
        </>
      )}
    </Field>
  );
}

function Amount({ f }: { f: GrantForm }) {
  const mine = f.fixed ? f.to.people[0] : null;
  return (
    <Field label="금액" right={!f.fixed && <button type="button" disabled={f.all} onClick={() => f.turnEach(true)} className={LINK}>사람마다 다르게</button>}>
      <div className={`${BOX} ${f.signedKind ? "pl-1.5" : "pl-3.5"} pr-3.5`}>
        {f.signedKind && (
          <span role="radiogroup" aria-label="지급 또는 회수" className="shrink-0 inline-flex p-[3px] mr-2.5 rounded-[7px] bg-[#f2f2f2]">
            {([["give", "지급"], ["take", "회수"]] as const).map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={f.dir === v} onClick={() => f.setDir(v)}
                className={`h-[26px] px-[11px] rounded-[5px] text-[12px] font-extrabold whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/20 ${f.dir === v ? "bg-white text-[#131313]" : "text-[#8a8a8a] hover:text-[#131313]"}`}>{l}</button>
            ))}
          </span>
        )}
        <NumInput value={f.amount} onChange={f.setAmount} label="금액" className="text-[17px]" />
        <span className="shrink-0 ml-2.5 text-[13px] font-bold text-[#8a8a8a]">{f.unitFull}</span>
      </div>
      <div className="flex gap-[18px] mt-2">
        {(QUICK[f.kind] || []).map(([v, l]) => <button key={v} type="button" onClick={() => f.addAmount(v)} className={`${LINK} tabular-nums`}>{l}</button>)}
      </div>
      {mine && (
        <div className="flex items-center justify-between gap-3 mt-3 min-h-5 text-[13px] font-bold text-[#5a5a5a]">
          보유
          <Change from={mine.state === "ok" ? f.heldNow(mine) : f.kind === "point" ? f.fixed!.point : f.kind === "coin" ? 0 : f.fixed!.xp} delta={f.take ? -f.n : f.n} />
        </div>
      )}
    </Field>
  );
}

function ItemPart({ f }: { f: GrantForm }) {
  const fixedQty = !f.item?.stackable;
  const retry = f.listErr.item && !f.lists.item;
  return (
    <>
      <Field label="아이템">
        <ItemPicker items={f.lists.item || []} value={f.itemId} label="지급할 아이템" emptyText={retry ? "불러오지 못했습니다" : "불러오는 중"} onChange={f.setItemId}
          className="!min-h-11 !px-3.5 !py-2 !rounded-[10px] !border-[#c4c4c4] hover:!border-[#131313] [&_.flex-1]:flex-wrap [&_.truncate]:!whitespace-normal [&_.truncate]:!overflow-visible" />
      </Field>
      <div className="flex items-start gap-3.5 mt-[22px]">
        <Field label="기간" className="min-w-0 flex-[1.7]">
          <Segmented className="gap-x-[18px] !gap-y-0 h-11 !flex-nowrap [&>*]:!text-[14px]" options={DAYS} value={f.daysMode} onChange={f.setDaysMode} />
        </Field>
        <Field label="수량" className="min-w-0 flex-1">
          {/* ×N 으로 쌓이는 아이템만 고친다 — 칸은 늘 두어 아이템을 바꿔도 아래가 밀리지 않게 */}
          <div className={`${BOX} px-3.5 ${fixedQty ? "!bg-[#f7f7f7] !border-[#ededed]" : ""}`}>
            <input type="text" inputMode="numeric" aria-label="수량" disabled={fixedQty} value={fixedQty ? "1" : f.qtyText}
              onChange={(e) => { const v = e.target.value.replace(/[^\d]/g, "").slice(0, 2); f.setQty(v); }} onBlur={() => f.setQty(String(f.qty))}
              className="min-w-0 w-0 flex-1 h-full bg-transparent text-[17px] font-black tabular-nums outline-none disabled:text-[#8a8a8a]" />
            <span className="shrink-0 ml-2 text-[13px] font-bold text-[#8a8a8a]">개</span>
          </div>
        </Field>
      </div>
      {f.daysMode === "custom" && (
        <div className={`${BOX} px-3.5 mt-2`}>
          <input autoFocus type="text" inputMode="numeric" aria-label="기간(일)" placeholder="일수" value={f.days} onChange={(e) => f.setDays(e.target.value.replace(/[^\d]/g, "").replace(/^0+/, "").slice(0, 4))}
            className="min-w-0 flex-1 h-full bg-transparent text-[17px] font-black tabular-nums outline-none placeholder:text-[14px] placeholder:font-medium placeholder:text-[#a3a3a3]" />
          <span className="shrink-0 ml-2 text-[13px] font-bold text-[#8a8a8a]">일</span>
        </div>
      )}
    </>
  );
}

// 세트 — 고르면 들어 있는 아이템을 모두 보인다(이미 가진 것은 사람마다 빼고 준다)
function SetPart({ f }: { f: GrantForm }) {
  return (
    <Field label="세트">
      <PickList label="세트" value={f.setId} onChange={f.setSetId}
        placeholder={f.lists.set ? (f.lists.set.length ? "세트 고르기" : "세트 상품이 없습니다") : f.listErr.set ? "불러오지 못했습니다" : "불러오는 중"}
        options={(f.lists.set || []).map((s) => ({ id: s._id, label: s.name, sub: `아이템 ${num(s.units)}개`, off: s.active ? "" : "숨김" }))} />
      {f.set && (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5 mt-4">
          {f.set.items.map((c) => (
            <li key={c.itemId} className="flex items-center gap-2.5 min-w-0">
              <span aria-hidden className="shrink-0 inline-flex items-center justify-center w-7 h-7">{itemIconOf({ ...c, _id: c.itemId }, 28)}</span>
              <span className={`min-w-0 text-[13px] leading-[18px] ${WRAP}`}>
                <b className="block font-extrabold">{c.name}{c.qty > 1 && ` ×${num(c.qty)}`}</b>
                <span className="block text-[12px] font-bold text-[#8a8a8a]">{[c.categoryLabel, c.days ? `${num(c.days)}일` : ""].filter(Boolean).join(", ")}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Field>
  );
}

function DmPart({ f }: { f: GrantForm }) {
  const [open, setOpen] = useState(false);
  // 역할 아이템은 봇의 역할 지급 DM 이 늘 따로 간다(서버도 이 DM 을 세우지 않는다)
  const always = f.kind === "item" && !!f.item?.roleId;
  const on = always || (f.dm && !f.take);
  return (
    <div className="mt-[22px] pt-[18px] border-t border-[#ededed]">
      <div className="flex items-center gap-3 min-h-6">
        <span className={`text-[13px] font-extrabold ${f.take ? "text-[#a3a3a3]" : ""}`}>받은 사람에게 DM</span>
        {on && !always && <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={LINK}>{open ? "접기" : "내용 보기"}</button>}
        <span className="ml-auto inline-flex"><Switch on={on} disabled={always || f.take} onChange={f.setDm} label="받은 사람에게 DM 보내기" /></span>
      </div>
      {on && !always && open && (
        <div className="mt-3">
          {f.kind === "item" || f.kind === "set" ? (
            <GrantDmBox itemName={(f.kind === "set" ? f.set?.name : f.item?.name) || ""} ticket={f.kind === "item" && !!f.item?.goedamTicket} qty={f.kind === "set" ? f.set?.units || 1 : f.qty} reason={f.reason} title={f.dmText.title} body={f.dmText.body}
              onChange={(p) => f.setDmText((t) => ({ ...t, ...p }))} />
          ) : (
            <XpGrantDm what={f.dmWhat} unit={f.kind === "coupon" ? "쿠폰" : f.unitFull} reason={f.reason} />
          )}
        </div>
      )}
    </div>
  );
}

export function GrantFields({ f, recent = [] }: { f: GrantForm; recent?: string[] }) {
  const listId = useId();
  return (
    <div>
      <Segmented className="w-full gap-x-6 !gap-y-0 border-b border-[#ededed] [&>*]:!h-10 [&>*]:!text-[14px] [&>*[aria-selected=false]]:!text-[#8a8a8a] [&>*[aria-selected=false]:hover]:!text-[#131313]"
        options={f.kinds.map((k) => ({ v: k, l: KIND_LABEL[k] }))} value={f.kind} onChange={(v) => f.pickKind(v as GrantKind)} />
      {!f.fixed && <Receivers f={f} />}
      {f.kind === "coin" && (f.lists.coin?.length || 0) > 1 && (
        <Field label="이벤트">
          <PickList label="이벤트" placeholder="이벤트 고르기" value={f.event?.key || ""} onChange={f.setEventKey}
            options={(f.lists.coin || []).map((e) => ({ id: e.key, label: e.title, sub: e.coinName, off: e.live ? "" : "비공개" }))} />
        </Field>
      )}
      {f.kind === "item" ? <ItemPart f={f} />
        : f.kind === "set" ? <SetPart f={f} />
        : f.kind === "coupon" ? (
          <Field label="쿠폰">
            <PickList label="쿠폰" value={f.couponId} onChange={f.setCouponId}
              placeholder={f.lists.coupon ? (f.lists.coupon.length ? "쿠폰 고르기" : "쿠폰이 없습니다") : f.listErr.coupon ? "불러오지 못했습니다" : "불러오는 중"}
              options={(f.lists.coupon || []).map((c) => ({ id: c._id, label: c.code, sub: c.benefit, off: c.off }))} />
          </Field>
        )
        : !f.eachOn && <Amount f={f} />}
      <Field label="사유">
        <input value={f.reason} maxLength={80} list={recent.length ? listId : undefined} autoComplete="off" aria-label="사유" onChange={(e) => f.setReason(e.target.value)} placeholder={f.take ? "관리자 회수" : "관리자 지급"} className={GRANT_INPUT} />
        {recent.length > 0 && <datalist id={listId}>{recent.map((r) => <option key={r} value={r} />)}</datalist>}
      </Field>
      <DmPart f={f} />
    </div>
  );
}

// 아래 단추 — 누르면 무엇이 되는지 그대로 적힌다(길면 줄을 바꾼다)
export function GrantButton({ f }: { f: GrantForm }) {
  return (
    <Btn busy={f.busy} disabled={!f.ready} onClick={f.submit} className={`w-full !h-auto !min-h-[46px] !py-2.5 !px-5 !rounded-[23px] !text-[14px] !font-black !whitespace-normal leading-snug ${WRAP}`}>
      {f.label}
    </Btn>
  );
}

// 확인 창 — 여러 명 · 전체 · 회수 · 사람마다 다르게
export function GrantConfirm({ f }: { f: GrantForm }) {
  const got = f.to.getting;
  const skipped = f.to.people.length - got.length;
  const some = f.kind === "set" && (f.all || got.some((p) => p.own > 0));
  const term = f.kind === "set" ? `아이템 ${num(f.set?.units || 0)}개` : f.kind === "item" ? (f.dayN ? `${num(f.dayN)}일` : "영구") : f.kind === "coupon" ? f.coupon?.code || "" : "";
  const one = got.length === 1 && f.money && !f.eachOn && !f.all ? got[0] : null;
  const dmOn = !f.take && (f.dm || (f.kind === "item" && !!f.item?.roleId));
  const names = got.slice(0, 10).map((p) => p.name).join(", ") + (got.length > 10 ? ` 외 ${num(got.length - 10)}명` : "");
  return (
    <ConfirmDialog
      open={f.ask}
      danger={f.take}
      busy={f.busy}
      title={f.fixed ? `${f.fixed.name}에게${f.take ? "서" : ""} ${f.label}` : f.label}
      confirmLabel={f.verb}
      onCancel={() => f.setAsk(false)}
      onConfirm={() => void f.run()}
      body={
        <div className={WRAP}>
          {term && <p className="font-extrabold text-[#131313]">{term}</p>}
          {f.all ? <p>{f.kind === "coupon" ? "서버 멤버 전원과 XP 기록이 있는 유저" : "XP 기록이 있는 모든 유저"}가 대상입니다.{f.kind === "coupon" || f.kind === "coin" ? " 지급한 뒤에는 되돌릴 수 없습니다." : ""}</p>
            : f.eachOn ? (
              <ul className="tabular-nums">
                {f.to.people.slice(0, 12).map((p) => (
                  <li key={p.key} className="flex items-baseline justify-between gap-3 py-0.5"><span>{p.name}</span><b className="shrink-0 font-black text-[#131313]">{num(Number(p.amount))} {f.unit}</b></li>
                ))}
                {f.to.people.length > 12 && <li>외 {num(f.to.people.length - 12)}명</li>}
              </ul>
            )
            : one ? <p className="flex justify-between gap-3">보유<Change from={f.heldNow(one)} delta={f.take ? -f.n : f.n} /></p>
            : <p>{names}</p>}
          {!f.all && skipped > 0 && <p className="mt-1">이미 보유한 {num(skipped)}명은 건너뜁니다.</p>}
          {f.all && (f.kind === "coupon" || (f.kind === "item" && !f.item?.stackable)) && <p className="mt-1">이미 보유한 유저는 건너뜁니다.</p>}
          {some && <p className="mt-1">이미 가진 아이템은 빼고 지급합니다.</p>}
          {dmOn && <p className="mt-1">받은 사람마다 DM이 갑니다.</p>}
        </div>
      }
    />
  );
}

// 자주 쓰는 지급 — 고르면 칸이 그대로 채워진다. 지우기는 목록 안에서(되돌릴 수 있다)
export function PresetMenu({ f }: { f: GrantForm }) {
  const [del, setDel] = useState(false);
  const wrap = (t: string) => <span className={`whitespace-normal ${WRAP}`}>{t}</span>;
  const row = (p: GrantPreset): MenuItem => del
    ? { key: p.id, label: wrap(p.name), hint: "지우기", danger: true, disabled: f.presetBusy, onSelect: () => { setDel(false); void f.removePreset(p); } }
    : { key: p.id, label: wrap(p.name), hint: KIND_LABEL[p.kind], onSelect: () => void f.applyPreset(p) };
  const items: MenuItem[] = [
    ...f.presets.map(row),
    ...(del
      ? [{ key: "back", label: "취소", divider: true, stay: true, onSelect: () => setDel(false) }]
      : [
        { key: "save", label: "지금 칸 저장", divider: true, onSelect: () => f.setNaming("") },
        ...(f.presets.length ? [{ key: "del", label: "지우기", stay: true, onSelect: () => setDel(true) }] : []),
      ]),
  ];
  return <MenuBtn tone="text" align="end" width={260} label="자주 쓰는 지급" items={items} onOpenChange={(o) => { if (!o) setDel(false); }} />;
}
// 저장할 이름 — 칸 밖(페이지)에 하나만 둔다(칸은 PC · 폰 판을 둘 다 그린다)
export function PresetSheet({ f }: { f: GrantForm }) {
  return (
    <FormSheet open={f.naming !== null} onClose={() => f.setNaming(null)} title="지금 칸 저장" sub={f.what ? `${f.to.people.length || f.all ? `${f.who}에게 ` : ""}${f.what} ${f.verb}` : undefined} width={560} busy={f.presetBusy} onSubmit={() => void f.savePreset()}
      footer={<><Btn variant="ghost" onClick={() => f.setNaming(null)}>취소</Btn><Btn type="submit">저장</Btn></>}>
      <input autoFocus maxLength={20} aria-label="이름" placeholder="이름" value={f.naming || ""} onChange={(e) => f.setNaming(e.target.value)} className={GRANT_INPUT} />
    </FormSheet>
  );
}
