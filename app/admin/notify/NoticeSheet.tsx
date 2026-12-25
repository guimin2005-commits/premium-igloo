"use client";

// 📌 알림 보내기 창 — 관리 › 알림 발송 「알림 보내기」 · 유저 조회 「알림」(fixed — 사람 고정)이 같이 쓴다. 열려 있는 동안만 그린다.
//    받는 사람(이름 · ID · 불러오기 · 서버 전체) → 종류 → 제목 → 내용 → 단추. 오른쪽은 받는 사람이 보는 모습 둘(./previews)
//    한 명은 바로, 두 명 이상은 한 번 더 묻고 봇이 한 통씩 보낸다(POST /api/admin/notices). 보내지 않고 닫으면 쓰던 글은 다음에 열 때 그대로
import { useCallback, useEffect, useRef, useState } from "react";
import { CONTENT_MAX, LABEL_MAX, NOTICE_TYPES, PEOPLE_MAX, TITLE_MAX, cleanLink, etaMin } from "@/lib/noticeKinds";
import { Btn, ConfirmDialog, FormSheet, MenuBtn, SwapLabel, sfxTick, useMedia, type MenuItem } from "../ui";
import LoadPicker from "../grant/LoadPicker";
import { useReceivers, type Person, type Receivers } from "../grant/useReceivers";
import { NoticePreviews } from "./previews";

type Say = (message: string, isError?: boolean) => void;
type Screen = { url: string; label: string };
type Draft = { type: string; title: string; content: string; label: string; url: string; custom: boolean };
const EMPTY: Draft = { type: "안내", title: "", content: "", label: "", url: "", custom: false };
let kept: Draft | null = null; // 보내지 않고 닫은 글

const WRAP = "break-keep [overflow-wrap:anywhere]";
// 낮은 화면(노트북)은 간격 · 칸 높이를 줄여 창 안에 스크롤이 생기지 않게
const LAB = "mb-2 md:[@media(max-height:760px)]:mb-1 text-[12px] font-bold text-[#8a8a8a]";
const GAP = "mt-5 md:[@media(max-height:860px)]:mt-3 md:[@media(max-height:760px)]:!mt-2";
const LINK = "text-[12px] font-bold text-[#5a5a5a] whitespace-nowrap outline-none transition-colors hover:text-[#131313] focus-visible:underline disabled:opacity-40";
const INPUT = "block w-full h-11 md:[@media(max-height:760px)]:h-9 px-3.5 rounded-[10px] border border-[#c4c4c4] bg-white text-[14px] font-semibold text-[#131313] outline-none transition-colors placeholder:font-medium placeholder:text-[#a3a3a3] focus:border-[#131313] focus:ring-2 focus:ring-[#131313]/10";
const X = <svg aria-hidden viewBox="0 0 24 24" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>;
const num = (n: number) => n.toLocaleString("ko-KR");
// 내용 서식 — 이름 · 모양 · 감싸는 기호(빈칸은 표)
const TOOLS: [string, React.ReactNode, string][] = [
  ["굵게", <b key="b">B</b>, "**"], ["밑줄", <u key="u">U</u>, "__"], ["취소선", <s key="s">S</s>, "~~"], ["강조", <b key="a" className="text-[#e91e3f]">A</b>, "=="], ["표", <b key="t">표</b>, ""],
];

export default function NoticeSheet({ fixed, init, toast, onClose, onDone }: {
  fixed?: { userId: string; name: string; username?: string };
  init?: Partial<Draft>; // 사람 고정일 때 채워서 연다(구인 지원자 「결과 알리기」)
  toast: Say;
  onClose: () => void;
  onDone: () => void; // 보냈다 — 부른 쪽이 목록을 다시 읽는다
}) {
  const [clock] = useState(() => Date.now());
  const [d, setD] = useState<Draft>(() => (fixed ? { ...EMPTY, ...init } : kept || EMPTY));
  const [all, setAll] = useState(false);
  const [form, setForm] = useState<{ members: number; screens: Screen[] }>({ members: 0, screens: [] });
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const autoLabel = useRef(""); // 화면을 고를 때 채운 단추 글자 — 손대지 않았으면 다른 화면을 골라도 따라 바뀐다
  const ta = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const to = useReceivers({ members: true }, [], PEOPLE_MAX);
  const set = (p: Partial<Draft>) => setD((o) => ({ ...o, ...p }));

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/notices?form=1", { cache: "no-store" }).then((r) => r.json())
      .then((x) => { if (alive && x?.success) setForm({ members: x.members || 0, screens: x.screens || [] }); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const n = fixed ? 1 : all ? form.members : to.people.length;
  const many = !fixed && (all || n > 1);
  const link = cleanLink({ label: d.label, url: d.url });
  const notice = { type: d.type, title: d.title.trim(), content: d.content, link };
  const first = fixed?.name || (!all && to.people[0]?.state === "ok" ? to.people[0].name : "");
  const whoText = all ? `서버 전체${form.members ? ` ${num(form.members)}명` : ""}` : `${num(n)}명`;

  const close = () => {
    if (!fixed) kept = d.title || d.content || d.label || d.url ? d : null;
    onClose();
  };
  // 비어 있는 것부터 하나씩 알려 준다
  const missing = () => {
    if (!fixed && !all) {
      if (!to.people.length) return "받는 사람을 넣어 주세요.";
      if (to.tooMany) return `한 번에 ${num(PEOPLE_MAX)}명까지 보낼 수 있습니다.`;
      if (to.pending) return "받는 사람을 확인하는 중입니다.";
      if (!to.ready) return "받는 사람을 확인해 주세요.";
    }
    if (!d.title.trim()) { titleRef.current?.focus(); return "제목을 입력해 주세요."; }
    if (!d.content.trim()) { ta.current?.focus(); return "내용을 입력해 주세요."; }
    if ((d.label.trim() || d.url.trim()) && !link) return !d.label.trim() ? "단추 글자를 입력해 주세요." : d.url.trim() ? "사이트 주소가 아닙니다." : "단추로 열 화면을 골라 주세요.";
    return "";
  };
  const submit = () => {
    if (busy) return;
    const m = missing();
    if (m) return toast(m, true);
    if (many) { sfxTick(); setAsk(true); } else void send();
  };
  const send = async () => {
    if (busy) return;
    setBusy(true);
    const who = all ? { all: true } : { userIds: fixed ? [fixed.userId] : to.people.map((p) => p.key) };
    const r = await fetch("/api/admin/notices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...who, type: d.type, title: d.title, content: d.content, ...(link ? { link } : {}) }) }).catch(() => null);
    const x = await r?.json().catch(() => null);
    setBusy(false);
    setAsk(false);
    if (!r?.ok || !x?.success) return toast(x?.message || "서버와 통신 중 오류가 발생했습니다.", true);
    if (!fixed) kept = null;
    if (!x.one) toast(`${whoText}에게 보내기 시작했습니다.`);
    else if (x.dmSent) toast("알림을 보냈습니다.");
    else toast("알림함에 남겼습니다. DM은 보내지 못했습니다.", true);
    onDone();
    onClose();
  };

  // ── 내용 서식 ──
  const wrap = (s: string) => {
    const el = ta.current;
    if (!el) return;
    const [a, b] = [el.selectionStart, el.selectionEnd];
    const inner = d.content.slice(a, b) || "텍스트";
    set({ content: d.content.slice(0, a) + s + inner + s + d.content.slice(b) });
    setTimeout(() => { el.focus({ preventScroll: true }); el.setSelectionRange(a + s.length, a + s.length + inner.length); }, 0);
  };
  const table = () => {
    const el = ta.current;
    if (!el) return;
    const at = el.selectionStart;
    const t = "| 헤더1 | 헤더2 |\n| --- | --- |\n| 데이터1 | 데이터2 |\n| 데이터1 | 데이터2 |\n";
    set({ content: d.content.slice(0, at) + (at > 0 && d.content[at - 1] !== "\n" ? "\n" : "") + t + d.content.slice(at) });
    setTimeout(() => el.focus({ preventScroll: true }), 0);
  };
  // ── 단추 ──
  const pickScreen = (s: Screen | null) => {
    const label = !d.label.trim() || d.label === autoLabel.current ? (s ? `${s.label} 가기`.slice(0, LABEL_MAX) : "") : s ? d.label : "";
    autoLabel.current = s ? label : "";
    set({ url: s?.url || "", label, custom: false });
  };
  const screen = form.screens.find((s) => s.url === d.url);
  const screenItems: MenuItem[] = [
    { key: "none", label: "단추 없음", on: !d.url && !d.custom, onSelect: () => pickScreen(null) },
    ...form.screens.map((s, i) => ({ key: s.url, label: s.label, on: d.url === s.url, divider: i === 0, onSelect: () => pickScreen(s) })),
    { key: "custom", label: "주소 직접 입력", divider: true, onSelect: () => set({ custom: true, url: "" }) },
  ];

  return (
    <>
      <FormSheet open onClose={close} title="알림 보내기" width={1080} flush busy={busy}
        sub={fixed ? <><span>{fixed.name}</span>{fixed.username && fixed.username !== fixed.name && <span className="ml-2 text-[#8a8a8a]">@{fixed.username}</span>}</> : undefined}
        footer={
          <>
            {many && n > 0 && <span className="hidden md:block mr-auto text-[13px] font-extrabold text-[#5a5a5a] tabular-nums">{num(n)}명, 약 {etaMin(n)}분</span>}
            <Btn variant="secondary" className="flex-1 md:flex-none" onClick={close}>취소</Btn>
            {/* 창을 폼으로 만들지 않는다 — 입력칸 Enter · Ctrl+S 에 알림이 나가지 않게 */}
            <Btn className="flex-1 md:flex-none md:w-[132px]" onClick={submit}><SwapLabel swap={busy} to="보내는 중…">보내기</SwapLabel></Btn>
          </>
        }
      >
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {/* md 최소 높이 — 제재 창과 같은 틀. 화면이 낮으면 내용 칸이 줄고 안쪽 스크롤은 없다 */}
          <div className="flex flex-col md:flex-row md:min-h-[min(668px,calc(84dvh-154px))]">
            <div className="shrink-0 md:w-[420px] min-w-0 px-5 md:px-6 pt-5 pb-6 md:[@media(max-height:860px)]:pt-4 md:[@media(max-height:860px)]:pb-4 md:[@media(max-height:760px)]:!pt-2.5 md:[@media(max-height:760px)]:!pb-2.5 flex flex-col">
              {!fixed && <To to={to} all={all} members={form.members} onAll={setAll} toast={toast} />}

              <p className={`${LAB} ${fixed ? "" : GAP}`}>종류</p>
              <div className="flex flex-wrap gap-1.5">
                {NOTICE_TYPES.map((t) => (
                  <button key={t} type="button" aria-pressed={d.type === t} onClick={() => { sfxTick(); set({ type: t }); }}
                    className={`shrink-0 h-8 md:[@media(max-height:760px)]:h-7 md:[@media(max-height:760px)]:leading-[26px] px-3.5 rounded-full border text-[13px] font-bold leading-[30px] whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#131313]/30 ${d.type === t ? "bg-[#131313] border-[#131313] text-white" : "bg-white border-[#e0e0e0] text-[#5a5a5a] hover:border-[#131313] hover:text-[#131313]"}`}>
                    {t}
                  </button>
                ))}
              </div>

              <p className={`${LAB} ${GAP}`}>제목</p>
              <input ref={titleRef} type="text" maxLength={TITLE_MAX} value={d.title} aria-label="제목" onChange={(e) => set({ title: e.target.value })} className={INPUT}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); ta.current?.focus(); } }} />

              <p className={`${LAB} ${GAP}`}>내용</p>
              <div className="flex-1 flex flex-col rounded-[10px] border border-[#c4c4c4] overflow-hidden transition-colors focus-within:border-[#131313] focus-within:ring-2 focus-within:ring-[#131313]/10">
                <div className="shrink-0 flex items-center gap-1 h-[38px] px-1.5 border-b border-[#ededed]">
                  {TOOLS.map(([l, icon, mark]) => (
                    <button key={l} type="button" aria-label={l} title={l} onClick={() => (mark ? wrap(mark) : table())} className="inline-flex items-center justify-center min-w-8 h-8 rounded-lg text-[13px] text-[#5a5a5a] outline-none transition-colors hover:bg-[#f2f2f2] hover:text-[#131313] focus-visible:bg-[#f2f2f2]">{icon}</button>
                  ))}
                  {d.content.length > CONTENT_MAX - 300 && <span className="ml-auto pr-2 text-[11px] font-bold text-[#a3a3a3] tabular-nums">{num(d.content.length)} / {num(CONTENT_MAX)}</span>}
                </div>
                <textarea ref={ta} rows={1} value={d.content} maxLength={CONTENT_MAX} aria-label="내용" onChange={(e) => set({ content: e.target.value })}
                  className="block w-full flex-1 min-h-[210px] md:min-h-[110px] md:[@media(max-height:760px)]:min-h-[42px] px-3.5 py-3 bg-white text-[14px] font-medium leading-[1.65] text-[#131313] resize-none outline-none break-keep" />
              </div>

              <p className={`${LAB} ${GAP}`}>단추</p>
              <div className="flex gap-2">
                <input type="text" maxLength={LABEL_MAX} value={d.label} aria-label="단추 글자" placeholder="단추 글자" onChange={(e) => set({ label: e.target.value })} className={`${INPUT} !w-auto min-w-0 flex-1`} />
                {d.custom ? (
                  <span className="relative min-w-0 flex-1">
                    <input type="text" value={d.url} autoFocus aria-label="단추 주소" placeholder="/level" onChange={(e) => set({ url: e.target.value })} className={`${INPUT} !pr-10`} />
                    <button type="button" aria-label="주소 지우기" onClick={() => pickScreen(null)} className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-9 h-9 text-[#8a8a8a] hover:text-[#131313] outline-none focus-visible:text-[#131313]">{X}</button>
                  </span>
                ) : (
                  <MenuBtn size="md" cols={2} width={300} maxH={760} align="end" label={screen?.label || "화면 선택"} items={screenItems}
                    className={`shrink-0 [&>button]:!h-11 md:[@media(max-height:760px)]:[&>button]:!h-9 [&>button]:!min-w-[146px] [&>button]:!justify-between [&>button]:!rounded-[10px] [&>button]:!border-[#c4c4c4] [&>button]:hover:!border-[#131313] [&>button]:!px-3.5 [&>button]:!text-[14px] [&>button]:!font-semibold ${screen ? "" : "[&>button]:!text-[#a3a3a3]"}`} />
                )}
              </div>
            </div>

            <div className="flex-1 min-w-0 px-5 md:px-6 pt-5 pb-6 bg-[#fafafa] border-t md:border-t-0 md:border-l border-[#ededed]">
              <p className="mb-4 text-[12px] font-bold text-[#8a8a8a]">받는 사람이 보는 모습</p>
              <NoticePreviews notice={notice} to={first || "받는 사람"} at={clock} />
            </div>
          </div>
        </div>
      </FormSheet>
      <ConfirmDialog open={ask} busy={busy} title={`${whoText}에게 보내기`} confirmLabel="보내기" onCancel={() => setAsk(false)} onConfirm={send}
        body={<><p className={`font-bold text-[#131313] ${WRAP}`}>{d.title.trim()}</p><p className="mt-1">DM을 한 통씩 보냅니다. 약 {etaMin(n)}분 걸립니다.</p></>} />
    </>
  );
}

// 받는 사람 — 한 칸 안에 이름이 줄지어 들어간다. 많으면 여덟 명씩(낮은 화면은 세 명씩) 넘겨 본다(문제 있는 사람부터)
const BAD = ["miss", "amb", "fail"];
function To({ to, all, members, onAll, toast }: { to: Receivers; all: boolean; members: number; onAll: (v: boolean) => void; toast: Say }) {
  const [text, setText] = useState("");
  const [page, setPage] = useState(0);
  const [amb, setAmb] = useState(""); // 같은 이름 후보를 펼친 사람
  const low = useMedia("(min-width: 768px) and (max-height: 760px)");
  const PER = low ? 3 : 8;
  const { people } = to;
  const add = useCallback((v: string | string[], from = "") => {
    const n = to.add(v);
    if (n < 0) return toast(`한 번에 ${num(PEOPLE_MAX)}명까지 보낼 수 있습니다.`, true);
    if (from) toast(n ? `${from}, ${num(n)}명을 넣었습니다.` : "이미 모두 들어 있습니다.");
  }, [to, toast]);
  const put = (v: string) => { setText(""); if (v.trim()) add(v); };

  const sorted = [...people.filter((p) => BAD.includes(p.state)), ...people.filter((p) => !BAD.includes(p.state))];
  const pages = Math.max(1, Math.ceil(sorted.length / PER));
  const at = Math.min(page, pages - 1);
  const shown = sorted.slice(at * PER, at * PER + PER);
  const open = people.find((p) => p.key === amb && p.state === "amb");
  const turn = (k: number) => { sfxTick(); setPage(at + k); };
  const arrow = (k: number, off: boolean) => (
    <button type="button" aria-label={k < 0 ? "이전" : "다음"} disabled={off} onClick={() => turn(k)} className="inline-flex items-center justify-center w-7 h-7 rounded-full text-[#5a5a5a] outline-none hover:bg-[#f2f2f2] focus-visible:bg-[#f2f2f2] disabled:opacity-30">
      <svg aria-hidden viewBox="0 0 24 24" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><path d={k < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} /></svg>
    </button>
  );

  return (
    <div className="relative">
      <div className={`flex items-center gap-4 ${LAB}`}>
        <span className="mr-auto">받는 사람</span>
        <LoadPicker everyone max={PEOPLE_MAX} disabled={all} onPick={(ids, from) => add(ids, from)} />
        <button type="button" disabled={all} onClick={() => { sfxTick(); onAll(true); }} className={LINK}>서버 전체</button>
      </div>
      {all ? (
        <div className="flex items-center h-11 md:[@media(max-height:760px)]:h-10 pl-3.5 pr-1.5 rounded-[10px] border border-[#c4c4c4] bg-white text-[14px] font-extrabold">
          서버 전체{members > 0 && <span className="ml-2 font-bold text-[#8a8a8a] tabular-nums">{num(members)}명</span>}
          <button type="button" aria-label="서버 전체 풀기" onClick={() => { sfxTick(); onAll(false); }} className="ml-auto inline-flex items-center justify-center w-8 h-8 text-[#8a8a8a] hover:text-[#131313] outline-none focus-visible:text-[#131313]">{X}</button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-h-11 md:[@media(max-height:760px)]:min-h-10 px-2 py-1.5 md:[@media(max-height:760px)]:py-[3px] rounded-[10px] border border-[#c4c4c4] bg-white transition-colors focus-within:border-[#131313] focus-within:ring-2 focus-within:ring-[#131313]/10">
          {shown.map((p) => <Name key={p.key} p={p} on={amb === p.key} onRemove={() => to.remove(p.key)} onAmb={() => setAmb(amb === p.key ? "" : p.key)} onRetry={to.recheck} />)}
          <input value={text} spellCheck={false} autoComplete="off" aria-label="받는 사람" placeholder={people.length ? "" : "이름 또는 ID"}
            className="min-w-[72px] flex-1 h-8 px-1.5 bg-transparent text-[14px] font-medium text-[#131313] outline-none placeholder:text-[#a3a3a3]"
            onChange={(e) => (/[,\n]/.test(e.target.value) ? put(e.target.value) : setText(e.target.value))}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter") { e.preventDefault(); put(text); }
              else if (e.key === "Backspace" && !text && people.length) to.remove(people[people.length - 1].key);
            }}
            onPaste={(e) => {
              const t = e.clipboardData.getData("text");
              if (/[\n\r,]/.test(t)) { e.preventDefault(); put(`${text}${t}`); }
            }}
            onBlur={() => put(text)} />
          {pages > 1 && (
            <span className="ml-auto inline-flex items-center text-[12px] font-extrabold text-[#5a5a5a] tabular-nums">
              {arrow(-1, at === 0)}<span className="min-w-[44px] text-center">{at + 1} / {pages}</span>{arrow(1, at >= pages - 1)}
            </span>
          )}
        </div>
      )}
      {!all && open && (
        <ul className="mt-1.5">
          {open.candidates.slice(0, 4).map((c) => (
            <li key={c.userId}>
              <button type="button" onClick={() => { to.pick(open.key, c.userId); setAmb(""); }} className={`flex flex-wrap items-baseline gap-x-2 min-h-7 text-left text-[13px] font-extrabold underline underline-offset-[3px] decoration-[#c4c4c4] hover:decoration-[#131313] outline-none focus-visible:decoration-[#131313] ${WRAP}`}>
                {c.name || "이름 없음"}<span className="font-bold text-[#8a8a8a] tabular-nums">{c.userId}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Name({ p, on, onRemove, onAmb, onRetry }: { p: Person; on: boolean; onRemove: () => void; onAmb: () => void; onRetry: () => void }) {
  const bad = p.state === "miss" || p.state === "fail";
  const side = "text-[12px] font-extrabold underline underline-offset-[3px] outline-none";
  return (
    <span className={`inline-flex items-center gap-1.5 min-h-8 max-w-full pl-2.5 rounded-lg text-[13px] font-extrabold ${bad ? "bg-[#fdecef] text-[#d01634]" : p.state === "amb" ? "bg-[#fff4e0] text-[#8a5a00]" : "bg-[#f2f2f2] text-[#131313]"} ${p.state === "wait" ? "animate-pulse" : ""}`}>
      <span className={WRAP}>{p.name}</span>
      {p.state === "miss" && <span className="text-[12px]">못 찾음</span>}
      {p.state === "fail" && <button type="button" onClick={onRetry} className={side}>다시 확인</button>}
      {p.state === "amb" && <button type="button" aria-expanded={on} onClick={onAmb} className={side}>같은 이름 {p.candidates.length}명</button>}
      <button type="button" aria-label={`${p.name} 빼기`} onClick={onRemove} className="inline-flex items-center justify-center w-7 h-8 opacity-50 hover:opacity-100 outline-none focus-visible:opacity-100">{X}</button>
    </span>
  );
}
