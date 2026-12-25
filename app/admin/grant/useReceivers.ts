"use client";

// 📌 2026-12-23 지급 칸의 받는 사람(운영자 「이대로 만들기」 — 시안 .claude/mockups/admin-tidy/draft-grant) — 한 사람 한 줄.
//    · 이름 · ID 로 넣으면 서버가 찾은 사람(유저 ID)으로 바꿔 둔다 — 이름과 ID 를 둘 다 적어도 한 줄, 사람마다 다른 금액이 섞이지 않게
//    · 종류를 바꿔도 받는 사람은 그대로. 종류마다 더 볼 것(코인 잔액 · 이미 가진 쿠폰 아이템)이 다르면 그때만 다시 묻는다(POST /api/admin/targets — 쓰기 없음)
//    · 서버 지급과 같은 규칙으로 찾으므로 여기서 다 찾은 줄은 지급에서도 찾는다
import { useCallback, useEffect, useMemo, useState } from "react";
import { parseTargetKeys, MAX_TARGETS } from "@/lib/adminTargetKeys";

export type CheckOpts = { members?: boolean; coinKey?: string; couponId?: string; itemId?: string; setId?: string };
type Found = { userId: string; name: string; username: string; xp: number; point: number; coin?: number; held?: boolean; own?: number };
type Hit = { sig: string; state: "ok" | "miss" | "amb" | "fail"; f?: Found; candidates?: { userId: string; name: string }[] };
export type Row = { key: string; amount: string };
export type Person = Row & {
  state: "wait" | "ok" | "miss" | "amb" | "fail";
  name: string;
  xp: number;
  point: number;
  coin: number;
  held: boolean; // 이미 가져 지급이 건너뛰는 사람
  own: number; // 세트 — 이미 가져서 빼고 주는 구성 수
  candidates: { userId: string; name: string }[];
};

export const digits = (v: string, max = 12) => v.replace(/[^\d]/g, "").replace(/^0+/, "").slice(0, max);
const uniqRows = (rows: Row[]) => {
  const seen = new Set<string>();
  return rows.filter((r) => (seen.has(r.key) ? false : (seen.add(r.key), true)));
};

// max — 한 번에 넣을 수 있는 사람(지급 200 · 알림은 더 많이). 확인은 200명씩 나눠 묻는다
export function useReceivers(opts: CheckOpts, initial: string[] = [], max: number = MAX_TARGETS) {
  const [rows, setRows] = useState<Row[]>(() => initial.map((key) => ({ key, amount: "" })));
  const [hits, setHits] = useState<Record<string, Hit>>({});
  const [nonce, setNonce] = useState(0);
  const sig = [opts.members ? "m" : "", opts.coinKey || "", opts.couponId || "", opts.itemId || "", opts.setId || "", nonce].join("|");
  const tooMany = rows.length > max;
  const need = tooMany ? "" : rows.filter((r) => hits[r.key]?.sig !== sig).map((r) => r.key).join("\n");

  useEffect(() => {
    if (!need) return;
    let alive = true;
    const keys = need.split("\n").slice(0, MAX_TARGETS); // 나머지는 이만큼이 끝나면 이어서
    const [members, coinKey, couponId, itemId, setId] = sig.split("|");
    fetch("/api/admin/targets", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keys, ...(members ? { members: true } : {}), ...(coinKey ? { coinKey } : {}), ...(couponId ? { couponId } : {}), ...(itemId ? { itemId } : {}), ...(setId ? { setId } : {}) }),
    })
      .then((r) => r.json().then((d) => (r.ok && d?.success ? d.data : null)))
      .catch(() => null)
      .then((d: { found: Found[]; missing: string[]; ambiguous: { key: string; candidates: { userId: string; name: string }[] }[] } | null) => {
        if (!alive) return;
        const next: Record<string, Hit> = {};
        const toId = new Map<string, string>();
        for (const k of keys) {
          const f = d?.found?.find((x) => x.userId === k) || d?.found?.find((x) => x.username === k || x.name === k);
          const amb = d?.ambiguous?.find((a) => a.key === k);
          if (!d) next[k] = { sig, state: "fail" };
          else if (amb) next[k] = { sig, state: "amb", candidates: amb.candidates };
          else if (!f) next[k] = { sig, state: "miss" };
          else {
            next[f.userId] = { sig, state: "ok", f };
            if (f.userId !== k) toId.set(k, f.userId);
          }
        }
        setHits((h) => ({ ...h, ...next }));
        if (toId.size) setRows((rs) => uniqRows(rs.map((r) => ({ ...r, key: toId.get(r.key) || r.key }))));
      });
    return () => { alive = false; };
  }, [need, sig]);

  const people = useMemo<Person[]>(
    () => rows.map((r) => {
      const h = hits[r.key];
      const now = h?.sig === sig;
      const f = h?.f;
      return {
        ...r,
        // 종류를 바꿔 다시 묻는 동안에도 이미 찾은 이름은 그대로 보인다
        state: now ? h.state : "wait",
        name: f?.name || r.key,
        xp: f?.xp || 0,
        point: f?.point || 0,
        coin: (now && f?.coin) || 0,
        held: !!(now && f?.held),
        own: (now && f?.own) || 0,
        candidates: h?.candidates || [],
      };
    }),
    [rows, hits, sig],
  );

  // 이름 · ID 글 또는 ID 목록을 더한다 — 이미 있으면 그대로. 넣은 수, max 를 넘으면 -1(하나도 넣지 않는다)
  const add = useCallback((input: string | string[]) => {
    const has = new Set(rows.map((r) => r.key));
    const fresh = (parseTargetKeys(input) as string[]).filter((k) => !has.has(k));
    if (rows.length + fresh.length > max) return -1;
    if (fresh.length) setRows((rs) => uniqRows([...rs, ...fresh.map((key) => ({ key, amount: "" }))]));
    return fresh.length;
  }, [rows, max]);
  const remove = useCallback((key: string) => setRows((rs) => rs.filter((r) => r.key !== key)), []);
  const removeMany = useCallback((keys: string[]) => setRows((rs) => rs.filter((r) => !keys.includes(r.key))), []);
  const pick = useCallback((key: string, userId: string) => setRows((rs) => uniqRows(rs.map((r) => (r.key === key ? { ...r, key: userId } : r)))), []);
  const setAmount = useCallback((key: string, amount: string) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, amount: digits(amount) } : r))), []);
  const replace = useCallback((list: Row[]) => setRows(uniqRows(list)), []);
  // 다시 확인 — 못 불러온 줄 · 지급이 「못 찾음 · 이름 겹침」으로 막힌 뒤(그 사이 이름이 바뀐 경우)
  const recheck = useCallback(() => setNonce((n) => n + 1), []);

  const ok = people.filter((p) => p.state === "ok");
  return {
    rows, people, add, remove, removeMany, pick, setAmount, replace, recheck, tooMany,
    pending: !!need,
    // 다 찾았나 — 한 사람이라도 못 찾았으면 지급을 잠근다(서버도 전부 아니면 없음)
    ready: rows.length > 0 && !tooMany && ok.length === people.length,
    getting: ok.filter((p) => !p.held), // 실제로 받을 사람
  };
}
export type Receivers = ReturnType<typeof useReceivers>;
