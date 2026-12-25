"use client";

// 📌 2026-12-23 지급 칸 하나(운영자 「이대로 만들기」 — 시안 .claude/mockups/admin-tidy/draft-grant) — XP · 빙옥 · 아이템 · 쿠폰 · 코인을 같은 칸에서.
//    관리 › 지급(오른쪽 칸), 유저 조회 「지급」 창(fixed — 한 사람), 상점 › 쿠폰 「지급」 창이 모두 이 훅과 ./GrantFields 를 쓴다. 고치면 세 곳이 같이 바뀐다.
//    📌 2026-12-25 세트(운영자 "세트 상품을 한 번에 지급") — 상점 세트의 구성을 한 번에. 이미 가진 구성은 빼고 준다(/api/admin/items/grant-set)
//    보내는 곳: XP · 빙옥 /api/xp/grant · 아이템 /api/admin/items/grant · 세트 /api/admin/items/grant-set · 쿠폰 /api/shop/coupons/issue · 코인 /api/admin/event-coin/grant.
//    전부 { targets } 여러 명 또는 { target: "all" }, reason, dm 을 받고 못 찾은 사람이 하나라도 있으면 아무에게도 주지 않는다(409)
import { useCallback, useEffect, useRef, useState } from "react";
import { parseTargetKeys, MAX_TARGETS } from "@/lib/adminTargetKeys";
import type { PickItem } from "../ItemPicker";
import { sfxTick } from "../ui";
import { digits, useReceivers, type CheckOpts, type Row } from "./useReceivers";

export type GrantKind = "xp" | "point" | "item" | "set" | "coupon" | "coin";
export type GrantItem = PickItem & { stackable?: boolean; roleId?: string; goedamTicket?: unknown };
export type SetOpt = { _id: string; name: string; active: boolean; units: number; items: (Omit<PickItem, "_id"> & { itemId: string; days: number; qty: number })[] };
export type CouponOpt = { _id: string; code: string; name: string; benefit: string; off: string };
export type CoinEvent = { key: string; title: string; coinName: string; live: boolean };
export type GrantPreset = {
  id: string; name: string; kind: GrantKind; dir: "give" | "take"; mode: "same" | "each"; amount: number; target: string;
  slots: { amount: number; target: string }[]; reason: string; dm: boolean;
  item: { itemId: string; daysMode: string; days: string; qty: string } | null; couponId?: string; setId?: string;
};
export type Fixed = { userId: string; name: string; xp: number; point: number };
type Fill = {
  kind: GrantKind; rows: Row[]; dir?: "give" | "take"; each?: boolean; amount?: string; reason?: string; dm?: boolean;
  itemId?: string; daysMode?: string; days?: string; qty?: string; couponId?: string; setId?: string; eventKey?: string;
};

export const KIND_LABEL: Record<GrantKind, string> = { xp: "XP", point: "빙옥", item: "아이템", set: "세트", coupon: "쿠폰", coin: "코인" };
const COIN_MAX = 100_000; // app/api/admin/event-coin/grant 와 같은 한도
const TOOL_NOTE_RE = /^역할 (이전|환불|정리)/; // 역할 이전 도구 기록으로 읽히는 사유(lib/roleMigrationTerms.js)
const won = (n: number) => n.toLocaleString("ko-KR");

// ── 고를 목록 — 처음 필요할 때 한 번 ──
type Lists = { item: GrantItem[]; set: SetOpt[]; coupon: CouponOpt[]; coin: CoinEvent[] };
const getJson = (url: string) => fetch(url, { cache: "no-store" }).then((r) => r.json());
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const couponOf = (c: any): CouponOpt => ({
  _id: String(c._id),
  code: String(c.code || ""),
  name: String(c.name || ""),
  benefit: c.type === "flat" ? `${won(Number(c.value) || 0)} XP 할인` : `${won(Number(c.value) || 0)}% 할인${(Number(c.maxDiscount) || 0) > 0 ? ` (최대 ${won(Number(c.maxDiscount))})` : ""}`,
  off: !c.active ? "중지" : c.expiresAt && new Date(c.expiresAt).getTime() < Date.now() ? "만료" : (c.maxUses || 0) > 0 && (c.usedCount || 0) >= c.maxUses ? "소진" : "",
});
const LOADERS: { [K in keyof Lists]: () => Promise<Lists[K]> } = {
  // 기프트카드는 수동 지급 대상이 아니다
  item: () => getJson("/api/admin/items").then((d) => (Array.isArray(d?.data) ? (d.data as GrantItem[]).filter((it) => it.type !== "physical") : Promise.reject())),
  set: () => getJson("/api/admin/items/grant-set").then((d) => (Array.isArray(d?.data) ? (d.data as SetOpt[]) : Promise.reject())),
  // 보상형은 뺀다 — 지갑이 보이지 않아 지급해도 못 쓴다. 쓸 수 있는 것 먼저
  coupon: () => getJson("/api/shop/coupons").then((d) => {
    if (!Array.isArray(d?.data)) return Promise.reject();
    const list = (d.data as { kind?: string }[]).filter((c) => c.kind !== "reward").map(couponOf);
    return [...list.filter((c) => !c.off), ...list.filter((c) => c.off)];
  }),
  coin: () => getJson("/api/admin/event-coin/grant?events=1").then((d) => (Array.isArray(d?.events) ? (d.events as CoinEvent[]) : Promise.reject())),
};

type Answer = { ok: boolean; message: string; partial: boolean; unresolved: boolean };
async function post(url: string, body: Record<string, unknown>): Promise<Answer> {
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => null);
    return {
      ok: r.ok && !!d?.success, message: d?.message || "", partial: !!d?.partial,
      unresolved: r.status === 404 || Array.isArray(d?.missing) || Array.isArray(d?.ambiguous) || Array.isArray(d?.candidates),
    };
  } catch {
    return { ok: false, message: "서버와 통신 중 오류가 발생했습니다.", partial: false, unresolved: false };
  }
}

export function useGrantForm({ fixed, kind: kind0 = "xp", couponId: coupon0 = "", presetsOn = false, say, toast, onDone }: {
  fixed?: Fixed; // 유저 조회 — 받는 사람이 정해져 있다
  kind?: GrantKind;
  couponId?: string;
  presetsOn?: boolean; // 「자주 쓰는 지급」을 쓰는 곳(관리 › 지급)
  say: (message: string, isError?: boolean) => void; // 지급 결과
  toast: (message: string, isError?: boolean, opts?: { action?: { label: string; onClick: () => void } }) => void;
  onDone: (sentAt: number, ok: boolean) => void; // 지급했거나 일부가 들어갔다 — 부른 쪽이 목록을 다시 읽는다
}) {
  const [kind, setKind] = useState<GrantKind>(kind0);
  const [all, setAll] = useState(false);
  const [each, setEach] = useState(false);
  const [dir, setDir] = useState<"give" | "take">("give");
  const [amount, setAmountRaw] = useState("");
  const [itemId, setItemIdRaw] = useState("");
  const [daysMode, setDaysMode] = useState("0");
  const [days, setDays] = useState("");
  const [qtyText, setQty] = useState("1");
  const [setId, setSetIdRaw] = useState("");
  const [couponId, setCouponId] = useState(coupon0);
  const [eventKey, setEventKey] = useState("");
  const [reason, setReason] = useState("");
  const [dm, setDm] = useState(false);
  const [dmText, setDmText] = useState<{ title: string | null; body: string | null }>({ title: null, body: null }); // 아이템 · 세트 DM 에서 고친 글(null = 틀 그대로)
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);

  const [lists, setLists] = useState<{ [K in keyof Lists]: Lists[K] | null }>({ item: null, set: null, coupon: null, coin: null });
  const [listErr, setListErr] = useState<Partial<Record<keyof Lists, boolean>>>({});
  const asked = useRef<{ [K in keyof Lists]?: Promise<Lists[K] | null> }>({});
  const ensure = useCallback(<K extends keyof Lists>(k: K): Promise<Lists[K] | null> => {
    const had = asked.current[k] as Promise<Lists[K] | null> | undefined;
    if (had) return had;
    const p = LOADERS[k]()
      .then((list) => { setLists((l) => ({ ...l, [k]: list })); setListErr((e) => ({ ...e, [k]: false })); return list as Lists[K]; })
      .catch(() => { delete asked.current[k]; setListErr((e) => ({ ...e, [k]: true })); return null; }); // 다음에 고를 때 다시 읽는다
    (asked.current as Record<string, unknown>)[k] = p;
    return p;
  }, []);
  useEffect(() => { void ensure("coin"); }, [ensure]);
  useEffect(() => { if (kind === "item" || kind === "set" || kind === "coupon") void ensure(kind); }, [kind, ensure]);

  const item = lists.item?.find((it) => it._id === itemId) || null;
  const set = lists.set?.find((s) => s._id === setId) || null;
  const coupon = lists.coupon?.find((c) => c._id === couponId) || null;
  const event = lists.coin?.find((e) => e.key === eventKey) || lists.coin?.[0] || null;
  // 코인은 줄 수 있는 이벤트가 있을 때만(맨 뒤 칸이라 다른 칸이 밀리지 않는다)
  const kinds = (["xp", "point", "item", "set", "coupon", "coin"] as GrantKind[]).filter((k) => k !== "coin" || !!lists.coin?.length);

  const opts: CheckOpts = kind === "coupon" ? { members: true, couponId } : kind === "coin" ? { coinKey: event?.key } : kind === "item" && item && !item.stackable ? { itemId: item._id } : kind === "set" && set ? { setId: set._id } : {};
  const to = useReceivers(opts, fixed ? [fixed.userId] : []);

  const signedKind = kind === "xp" || kind === "point"; // 회수가 있는 종류
  const money = signedKind || kind === "coin";
  const eachOn = each && money && !fixed && !all;
  const take = signedKind && !eachOn && dir === "take";
  const unit = kind === "point" ? "빙옥" : kind === "coin" ? "코인" : "XP";
  const unitFull = kind === "coin" ? event?.coinName || "코인" : unit;
  const cap = useCallback((v: string) => (kind === "coin" && Number(v) > COIN_MAX ? String(COIN_MAX) : v), [kind]);
  const n = Number(cap(amount)) || 0;
  const setAmount = (v: string) => setAmountRaw(cap(digits(v)));
  const setPersonAmount = (key: string, v: string) => to.setAmount(key, cap(digits(v)));
  const addAmount = (v: number) => { sfxTick(); setAmountRaw(cap(digits(String(n + v)))); };
  const qty = item?.stackable ? Math.min(99, Math.max(1, Math.trunc(Number(qtyText) || 1))) : 1;
  const dayN = daysMode === "custom" ? Math.min(3650, Math.trunc(Number(days) || 0)) : Number(daysMode);
  const itemName = item ? item.shortName || item.name : "";
  const eachSum = to.people.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const heldNow = (p: { xp: number; point: number; coin: number }) => (kind === "point" ? p.point : kind === "coin" ? p.coin : p.xp);

  // ── 단추 글 · 누를 수 있나 ──
  const one = to.people.length === 1 ? to.people[0] : null;
  const count = to.people.filter((p) => !p.held).length; // 받을 사람(이미 가진 사람은 뺀다)
  const allHeld = !all && to.people.length > 0 && to.people.every((p) => p.state === "ok" && p.held);
  const whoOk = fixed ? !allHeld : all || (to.ready && count > 0);
  const whatOk =
    kind === "item" ? !!item && (daysMode !== "custom" || dayN >= 1)
    : kind === "set" ? !!set
    : kind === "coupon" ? !!coupon
    : eachOn ? (kind !== "coin" || !!event) && to.people.every((p) => Number(p.amount) > 0)
    : n > 0 && (kind !== "coin" || !!event) && !(fixed && take && !heldNow(one || { ...fixed, coin: 0 }));
  const ready = !busy && whoOk && whatOk;
  const who = all ? "전체 유저" : one ? one.name : `${won(count)}명`;
  const what =
    kind === "item" ? (itemName ? `${itemName}${qty > 1 ? ` ×${qty}` : ""}` : "")
    : kind === "set" ? set?.name || ""
    : kind === "coupon" ? (coupon ? "쿠폰" : "")
    : eachOn ? (eachSum ? `${won(eachSum)} ${unit}` : "")
    : n ? `${won(n)} ${unit}` : "";
  const verb = take ? "회수" : "지급";
  const label = allHeld ? "이미 보유"
    : !what ? verb
    : fixed ? `${what} ${verb}`
    : all || to.people.length ? `${who}에게${take ? "서" : ""} ${what} ${verb}`
    : verb;

  // DM 에 적힐 받은 것 — 쿠폰 · 코인은 서버(issue · event-coin/grant)가 남기는 글과 같다
  const dmWhat = (() => {
    if (kind === "coupon") { const t = coupon ? coupon.name || coupon.benefit : ""; return !t || /쿠폰/.test(t) ? t || "쿠폰" : `${t} 쿠폰`; }
    const v = won(eachOn ? Number(to.people[0]?.amount) || 0 : n);
    return kind === "xp" ? `${v} XP` : `${unitFull} ${v}개`;
  })();

  const setItemId = (id: string) => { if (id !== itemId) setDmText({ title: null, body: null }); setItemIdRaw(id); }; // 앞 아이템 이름이 든 글은 버린다
  const setSetId = (id: string) => { if (id !== setId) setDmText({ title: null, body: null }); setSetIdRaw(id); };
  const pickKind = (k: GrantKind) => { if (k === kind) return; sfxTick(); setKind(k); setDmText({ title: null, body: null }); };
  const turnEach = (on: boolean) => {
    sfxTick();
    if (on) { setDir("give"); to.replace(to.rows.map((r) => ({ ...r, amount: r.amount || (n ? String(n) : "") }))); }
    setEach(on);
  };
  const turnAll = (on: boolean) => { sfxTick(); if (on) setEach(false); setAll(on); };
  const addPeople = (input: string | string[], from = "") => {
    const added = to.add(input);
    if (added < 0) return toast(`한 번에 ${MAX_TARGETS}명까지입니다.`, true);
    if (from) { sfxTick(); toast(added ? `${from}에서 ${won(added)}명을 넣었습니다.` : `${from} 유저는 이미 모두 들어 있습니다.`); }
  };

  // ── 보내기 ──
  const clear = () => {
    if (!fixed) to.replace([]);
    setAll(false); setEach(false); setAmountRaw(""); setReason(""); setDmText({ title: null, body: null });
  };
  const run = async () => {
    if (busy) return;
    const sentAt = Date.now();
    const why = reason.trim();
    setBusy(true);
    try {
      if (eachOn) {
        // 금액이 같은 사람끼리 한 번에 보낸다. 된 사람은 빼고 안 된 사람만 남겨 다시 누를 수 있게
        const groups = new Map<string, string[]>();
        for (const r of to.people) groups.set(r.amount, [...(groups.get(r.amount) || []), r.key]);
        const done: string[] = [];
        let last = "";
        for (const [v, targets] of groups) {
          const a = await (kind === "coin"
            ? post("/api/admin/event-coin/grant", { key: event?.key, targets, amount: Number(v), reason: why, dm })
            : post("/api/xp/grant", { targets, amount: Number(v), reason: why, currency: kind, dm }));
          if (a.ok) done.push(...targets);
          else last = a.message;
        }
        const left = to.people.filter((p) => !done.includes(p.key));
        if (!left.length) { say(`${won(done.length)}명에게 지급했습니다.`); clear(); }
        else { to.removeMany(done); say(`${left.map((p) => p.name).join(", ")}에게 지급하지 못했습니다.${last ? ` ${last}` : ""}`, true); }
        if (done.length) onDone(sentAt, !left.length);
        return;
      }
      const targets = all ? { target: "all" } : { targets: to.rows.map((r) => r.key) };
      const give = !take && dm;
      const a =
        kind === "item" ? await post("/api/admin/items/grant", {
          itemId, ...targets, days: dayN, reason: why, qty, dm,
          ...(dm && dmText.title != null ? { dmTitle: dmText.title } : {}), ...(dm && dmText.body != null ? { dmBody: dmText.body } : {}),
        })
        : kind === "set" ? await post("/api/admin/items/grant-set", {
          setId, ...targets, reason: why, dm,
          ...(dm && dmText.title != null ? { dmTitle: dmText.title } : {}), ...(dm && dmText.body != null ? { dmBody: dmText.body } : {}),
        })
        : kind === "coupon" ? await post("/api/shop/coupons/issue", { couponId, ...targets, reason: why, dm })
        : kind === "coin" ? await post("/api/admin/event-coin/grant", { key: event?.key, ...targets, amount: n, reason: why, dm })
        : await post("/api/xp/grant", { ...targets, amount: take ? -n : n, reason: why, currency: kind, dm: give });
      if (a.ok) { say(a.message || `${verb}했습니다.`); clear(); onDone(sentAt, true); return; }
      say(a.message || `${verb}하지 못했습니다.`, true);
      if (a.partial) onDone(sentAt, false);
      if (a.unresolved && !all) to.recheck();
    } finally {
      setBusy(false);
      setAsk(false);
    }
  };
  // 여러 명 · 전체 · 회수는 한 번 확인하고, 한 명에게 주는 것은 바로
  const submit = () => {
    if (!ready) return;
    if ((kind === "item" || kind === "set") && TOOL_NOTE_RE.test(reason.trim())) return toast("'역할 이전', '역할 환불', '역할 정리'로 시작하는 사유는 쓸 수 없습니다.", true);
    if (all || take || eachOn || to.people.length > 1) return setAsk(true);
    void run();
  };

  // ── 칸 채우기(자주 쓰는 지급 · 다시 지급 · 되돌리기) ──
  const fill = async (f: Fill) => {
    if (f.kind === "item" && !(await ensure("item"))?.some((it) => it._id === f.itemId)) { toast("이 아이템은 지금 지급할 수 있는 목록에 없습니다.", true); return false; }
    if (f.kind === "set" && !(await ensure("set"))?.some((s) => s._id === f.setId)) { toast("이 세트는 지금 지급할 수 있는 목록에 없습니다.", true); return false; }
    if (f.kind === "coupon" && !(await ensure("coupon"))?.some((c) => c._id === f.couponId)) { toast("이 쿠폰은 지금 지급할 수 있는 목록에 없습니다.", true); return false; }
    if (f.kind === "coin") {
      const evs = await ensure("coin");
      if (!evs?.length || (f.eventKey && !evs.some((e) => e.key === f.eventKey))) { toast("끝난 이벤트의 코인은 지급할 수 없습니다.", true); return false; }
    }
    setKind(f.kind);
    setAll(false);
    setEach(!!f.each);
    setDir(f.dir || "give");
    setAmountRaw(f.amount || "");
    setReason(f.reason || "");
    if (f.dm !== undefined) setDm(f.dm);
    setDmText({ title: null, body: null });
    setItemIdRaw(f.itemId || "");
    setDaysMode(f.daysMode || "0");
    setDays(f.days || "");
    setQty(f.qty || "1");
    if (f.setId) setSetIdRaw(f.setId);
    if (f.couponId) setCouponId(f.couponId);
    if (f.eventKey) setEventKey(f.eventKey);
    to.replace(f.rows);
    sfxTick();
    return true;
  };

  // ── 자주 쓰는 지급 — 지금 칸에 적힌 그대로(받는 사람까지) ──
  const [presets, setPresets] = useState<GrantPreset[]>([]);
  const [presetId, setPresetId] = useState("");
  const [naming, setNaming] = useState<string | null>(null); // 저장할 이름을 적는 중
  const [presetBusy, setPresetBusy] = useState(false);
  useEffect(() => {
    if (!presetsOn) return;
    getJson("/api/admin/grant-presets").then((d) => { if (d?.success) setPresets(Array.isArray(d.data?.presets) ? d.data.presets : []); }).catch(() => {});
  }, [presetsOn]);
  const putPresets = async (next: GrantPreset[]) => {
    setPresetBusy(true);
    const r = await fetch("/api/admin/grant-presets", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ presets: next }) }).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    setPresetBusy(false);
    if (!r?.ok || !d?.success) { toast(d?.message || "저장하지 못했습니다.", true); return false; }
    setPresets(d.data.presets);
    return true;
  };
  const savePreset = async () => {
    const name = (naming || "").trim();
    if (!name) return toast("이름을 입력해 주십시오.", true);
    const p: GrantPreset = {
      id: `p${Date.now().toString(36)}`, name, kind, dir: take ? "take" : "give", mode: eachOn ? "each" : "same", amount: n,
      target: to.rows.map((r) => r.key).join("\n"),
      slots: eachOn ? to.rows.map((r) => ({ amount: Number(r.amount) || 0, target: r.key })) : [],
      reason, dm,
      item: kind === "item" ? { itemId, daysMode, days, qty: String(qty) } : null,
      couponId: kind === "coupon" ? couponId : "",
      setId: kind === "set" ? setId : "",
    };
    if (await putPresets([...presets, p])) { setNaming(null); setPresetId(p.id); toast(`‘${name}’ 저장했습니다.`); }
  };
  const applyPreset = async (p: GrantPreset) => {
    // 예전에 저장한 「사람마다」는 한 줄에 여러 명일 수 있다 — 한 사람 한 줄로 푼다
    const eachMode = p.mode === "each" && p.kind !== "item" && p.kind !== "set" && p.kind !== "coupon";
    const rows: Row[] = eachMode
      ? p.slots.flatMap((s) => (parseTargetKeys(s.target) as string[]).map((key) => ({ key, amount: s.amount ? String(s.amount) : "" })))
      : (parseTargetKeys(p.target) as string[]).map((key) => ({ key, amount: "" }));
    const ok = await fill({
      kind: p.kind, rows, each: eachMode, dir: p.dir, amount: p.amount ? String(p.amount) : "", reason: p.reason, dm: p.dm,
      itemId: p.item?.itemId, daysMode: p.item?.daysMode, days: p.item?.days, qty: p.item?.qty, couponId: p.couponId, setId: p.setId,
    });
    if (ok) setPresetId(p.id);
  };
  const removePreset = async (p: GrantPreset) => {
    const before = presets;
    if (!(await putPresets(presets.filter((x) => x.id !== p.id)))) return;
    setPresetId("");
    toast(`‘${p.name}’ 지웠습니다.`, false, { action: { label: "되돌리기", onClick: () => { void putPresets(before).then((ok) => { if (ok) { setPresetId(p.id); toast("되돌렸습니다."); } }); } } });
  };

  return {
    fixed, kind, kinds, pickKind, to, addPeople,
    all, turnAll, eachOn, turnEach, eachSum, signedKind, money, take, dir, setDir,
    n, amount, setAmount, setPersonAmount, addAmount, unit, unitFull, heldNow,
    lists, listErr, item, itemId, setItemId, daysMode, setDaysMode, days, setDays, dayN, qty, qtyText, setQty,
    set, setId, setSetId, coupon, couponId, setCouponId, event, setEventKey,
    reason, setReason, dm, setDm, dmText, setDmText, dmWhat,
    label, ready, busy, submit, run, ask, setAsk, fill, who, what, verb, count,
    presets, presetId, naming, setNaming, presetBusy, savePreset, applyPreset, removePreset,
  };
}
export type GrantForm = ReturnType<typeof useGrantForm>;
