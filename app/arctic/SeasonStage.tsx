"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { ICON_PATHS } from "../components/Icons";
import { EquipCard } from "../components/Inventory";
import AvatarFrame from "../components/AvatarFrame";
import ItemIcon from "../components/ItemIcon";
import { IconPackArt, iconPackOf } from "./CardArt";
import { EcBar, GhostTrailBar, CloverVineBar, barStyleOfKey } from "../components/SceneBack";
import { openLogin, LOGIN_CTX } from "../components/LoginPrompt";
import { toast } from "../components/Toast";
import { playTone } from "@/lib/sfx";
import { cardIconsOf, cardIconArtOf } from "@/lib/cardIcons";
import { stagedSets } from "@/lib/seasonStage";
import { rarityOf } from "@/lib/rarity";
import { salePrice, shownPrice, priceUnit, priceText, isPointOnly, isDual, isTimed, durationPrice, durationOptions, affordFor } from "@/lib/shopPricing";
import { inSaleWindow, saleNotStarted } from "@/lib/saleWindow";
import { ProfileCardPreview, whoOf, type Who } from "./CosmeticPreview";
import { itemShortName } from "./ProductCard";
import { bundleViewOf } from "./owned";
import { CHECKOUT_KEY, writeShopList, useShopUid, setCheckoutFrom } from "./shopStore";
import { StageFrame, StageRail, StageTitleArt, type StageKey, type StageTitle } from "./SeasonStageFrame";

// 📌 시즌 탭 「세트 무대」(2026-12-25 운영자 "세트 무대" → 2판 "이대로 만들기") — 시즌 탭 맨 위에 세트마다 무대 하나.
//    왼쪽 제목 글자 · 값(따로 사면 얼마 → 세트 얼마) · 바로 구매 · 찜 | 가운데 내 프로필 카드에 세트를 다 입힌 모습 | 오른쪽 구성 여섯 칸.
//    구성은 상자 없이 무대 위에 하나씩 놓인다 — 작은 받침(개기일식 단상 · 여명 구름, public/arctic/stage/stand-*.png) 위에 그 꾸미기를 입은 모습. 누르면 카드에서 입고 벗고, 벗은 건 받침 불이 꺼진다.
//      12/25 운영자 「굳이 상품 개별 가격을 적을 필요는 없어보이고」 「인벤토리 디자인 똑같은 게 조금 구리긴 해」 → 값 · 등급 색 칸 · 체크 세모를 뺐다. 낱개로 사는 자리는 아래 「낱개 상품」
//    무대 그림이 있는 세트만 선다(lib/seasonStage). 없으면 예전 시즌 탭 그대로(ArcticShopBody)

type Part = {
  itemId: string; name: string; shortName?: string; categoryLabel?: string; value?: number; days?: number; qty?: number; consumable?: boolean; rarity?: string | null;
  icon?: string; imageUrl?: string; color?: string; type?: string; cardIcon?: string; badge?: boolean;
  cosmeticKeys?: { scene?: string; skin?: string; frame?: string; bar?: string; icon?: string };
};
/* eslint-disable @typescript-eslint/no-explicit-any */
type StageSet = { it: any; stage: { key: StageKey; season: number; title: StageTitle; front: boolean } };

// 등급 글자색 — 보랏빛 바탕에서 읽히게 등급 색(lib/rarity)을 밝힌 것
const RARITY_INK: Record<string, string> = { rare: "#8fd6ff", epic: "#d0adff", legendary: "#ffc94d", mythic: "#ff93d2", relic: "#74f1e4" };
const RarityWord = ({ v }: { v?: string | null }) => (v && RARITY_INK[v] ? <b style={{ color: RARITY_INK[v] }}>{rarityOf(v).l}</b> : null);
// 꾸미기가 아닌 구성(기간 · 소모 아이템) — 카드에 입히지 않으니 아래 줄에 따로 선다
const isGear = (p: Part) => !p.cardIcon && !p.badge && !Object.values(p.cosmeticKeys || {}).some(Boolean);

// 칸 그림 — 상자에 든 아이콘이 아니라 그 꾸미기를 입은 모습(인벤토리 꾸미기 칸과 같은 방식)
function PartArt({ p, who }: { p: Part; who: Who }) {
  const c = p.cosmeticKeys || {};
  if (p.cardIcon) {
    const list = cardIconsOf(p.cardIcon) as string[];
    return (
      <span className="lift grid grid-cols-2 gap-1">
        {list.slice(0, 4).map((v) => {
          const [pack, kind] = v.split(":");
          // eslint-disable-next-line @next/next/no-img-element
          return <img key={v} src={cardIconArtOf(pack, kind)} alt="" draggable={false} width={32} height={32} className="ic" style={{ imageRendering: "pixelated" }} />;
        })}
      </span>
    );
  }
  if (c.scene) return <span className="cd"><EquipCard w={62} skin="" scene={c.scene} bar="" frame="" image={who.image} name={who.name} bare /></span>;
  if (c.skin) return <span className="cd"><EquipCard w={62} skin={c.skin} scene="" bar="" frame="" image={who.image} name={who.name} bare /></span>;
  if (c.frame) return (
    <span className="lift relative flex items-center justify-center" style={{ width: 56, height: 56 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {who.image ? <img src={who.image} alt="" draggable={false} className="rounded-full object-cover" style={{ width: 56, height: 56 }} /> : <span className="absolute inset-0 rounded-full bg-[#2b2350]" />}
      <AvatarFrame frame={c.frame} px={56} style={undefined} />
    </span>
  );
  if (c.bar) {
    const st = String(barStyleOfKey(c.bar) || "");
    return <span className="lift bar block">{st === "ghostTrail" ? <GhostTrailBar pct={45} /> : st === "cloverVine" ? <CloverVineBar pct={45} /> : <EcBar kind={st} pct={45} />}</span>;
  }
  if (iconPackOf(p)) return <span className="lift"><IconPackArt pack={iconPackOf(p)} size={62} gap={4} /></span>; // 아이콘 한 벌은 네 개 다(2026-12-25)
  return <span className="lift"><ItemIcon icon={p.icon || ""} imageUrl={p.imageUrl || ""} color={p.color || ""} type={p.type || "cosmetic"} size={64} /></span>;
}

function PartItem({ p, on, who, onToggle, owned }: { p: Part; on: boolean; who: Who; onToggle: () => void; owned: boolean }) {
  // 처음 그릴 땐 가만히, 누른 뒤에 입으면 톡 튀어 오른다
  const [touched, setTouched] = useState(false);
  const name = p.shortName || p.name;
  return (
    <li>
      <button type="button" aria-pressed={on} aria-label={`${name} ${on ? "벗어 보기" : "입어 보기"}`}
        className={`ss-t${on ? "" : " off"}${on && touched ? " hop" : ""}`} onClick={() => { setTouched(true); onToggle(); }}>
        <span aria-hidden className="std" />
        <span aria-hidden className="pic"><PartArt p={p} who={who} /></span>
        <span className="nm">{name}</span>
        <span className="ss-k"><RarityWord v={p.rarity} /><span>{owned ? "보유 중" : p.categoryLabel}</span></span>
      </button>
    </li>
  );
}

// 구성을 낱개로 파는 상품
const singleOf = (items: any[], p: Part) => items.find((x) => x.type !== "bundle" && String(x.itemId || "") === p.itemId && x.active !== false && inSaleWindow(x));

/** 세트 값 — price: 이 사람이 낼 값(가진 구성만큼 빠진다), apart: 안 가진 구성을 따로 살 때의 합, pct: 그 차이(%) */
export function setPriceOf(it: any, items: any[], orders: any[]) {
  const parts = (it.bundleItems || []) as Part[];
  const { states, quote } = bundleViewOf(orders, it, items);
  const costOf = (p: Part) => {
    const x = singleOf(items, p);
    if (!x || isPointOnly(x) !== isPointOnly(it)) return Number(p.value) || 0;
    // 기간 상품은 그 기간 값으로. 영구 구성인데 낱개는 기간제로만 팔면 가장 긴 기간의 값(살 수 있는 값만 견준다 — 부풀리지 않는다)
    if (isTimed(x)) return durationPrice(x, p.days || 0) ?? (Number(p.days ? p.value : durationOptions(x).at(-1)?.price) || 0);
    return (Number(salePrice(x)) || 0) * (p.qty || 1);
  };
  const all = quote.all;
  const price = Number(all ? quote.full : quote.price) || 0;
  const sum = parts.reduce((a, p, i) => a + (!all && states[i]?.state === "owned" ? 0 : costOf(p)), 0);
  const cut = Number(quote.list) > Number(quote.full); // 세트에 건 할인이 없으면(값 자체가 싸게 매겨진 세트) 낱개 합과 견준다
  const apart = (quote.owned && !all) || !cut ? sum : Math.min(sum, Number(quote.list)); // 상세 · 결제의 정가와 같은 수로(할인율이 정수라 1 빙옥쯤 다를 수 있다)
  const save = apart - price;
  return { states, all, price, apart, pct: save > 0 ? Math.floor((save / apart) * 100) : 0 };
}

/** 구매 단추 글자 — 살 수 있을 때만 BUY */
export const BUY = "바로 구매";
export const setLabelOf = (it: any, all: boolean) => {
  const early = saleNotStarted(it);
  return all ? "보유 중" : it.stock === 0 ? "품절" : early ? "판매 예정" : !inSaleWindow(it) ? "판매 종료" : BUY;
};

/** 내 ARCTIC 할인 % — /api/xp/me data 의 perks.shopDiscount(없으면 0) */
export const shopPctOf = (me: unknown) => Number((me as { perks?: { shopDiscount?: number } } | null)?.perks?.shopDiscount) || 0;

/** 세트 바로 구매 — 결제 화면으로. from: 결제 화면에서 돌아올 곳. 일반(XP) 상품은 XP 에 빙옥을 섞어 낼 수 있다 */
//    shopPct: 내 ARCTIC 할인 %(아이템 효과) — 살 수 있는지를 결제 때 낼 값으로 본다
export function useSetBuy({ isLoggedIn, myXp, myPoint, shopPct = 0 }: { isLoggedIn: boolean; myXp: number | null; myPoint: number | null; shopPct?: number }) {
  const router = useRouter();
  const { uid } = useShopUid();
  return (it: any, price: number, from: { href: string; label: string }) => {
    if (!isLoggedIn) return openLogin({ context: LOGIN_CTX.arcticBuy });
    const dual = isDual(it), po = isPointOnly(it);
    const known = (po || myXp != null) && (!(po || dual) || myPoint != null); // 잔액을 아직 못 읽었으면 막지 않는다(결제 화면이 다시 본다)
    if (known && !affordFor(it, myXp ?? 0, myPoint ?? 0, shopPct)(price)) { toast(dual ? "XP와 빙옥이 모두 부족합니다" : po ? "빙옥이 부족합니다" : "XP가 부족합니다", "err"); return; }
    writeShopList(CHECKOUT_KEY, uid, [{ itemId: it._id, qty: 1, days: 0 }]);
    setCheckoutFrom(from);
    router.push("/arctic/checkout");
  };
}

function Stage({ s, items, orders, who, wished, onWish, isLoggedIn, myPoint, shopPct }: {
  s: StageSet; items: any[]; orders: any[]; who: Who; wished: boolean; onWish: () => void; isLoggedIn: boolean; myPoint: number | null; shopPct: number;
}) {
  const { it, stage } = s;
  const parts = (it.bundleItems || []) as Part[];
  const [off, setOff] = useState<Record<string, boolean>>({});
  const cardRef = useRef<HTMLDivElement>(null);
  const toggle = (p: Part) => {
    const wear = !!off[p.itemId];
    setOff((v) => ({ ...v, [p.itemId]: !v[p.itemId] }));
    playTone(wear ? 660 : 392, 0.06, "sine", 0.03);
    if (wear) setTimeout(() => playTone(880, 0.07, "sine", 0.025), 70);
    if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) cardRef.current?.animate?.([{ transform: "scale(.982)" }, { transform: "scale(1)" }], { duration: 240, easing: "cubic-bezier(.2,.9,.3,1)" });
  };
  const worn = (pick: (p: Part) => string | undefined) => parts.reduce((a, p) => (off[p.itemId] ? a : pick(p) || a), "");
  const badge = parts.find((p) => p.badge);
  const wear = parts.map((p, i) => ({ p, i })).filter(({ p }) => !isGear(p)), gear = parts.filter(isGear);

  const { states, all, price, apart, pct } = setPriceOf(it, items, orders);
  const unit = priceUnit(it);

  const label = setLabelOf(it, all);
  const locked = label !== BUY;
  const href = `/arctic/item/${it._id}`;
  const buySet = useSetBuy({ isLoggedIn, myXp: null, myPoint, shopPct });
  const buy = () => buySet(it, price, { href: "/arctic?type=season", label: "시즌" });

  return (
    <StageFrame k={stage.key} front={stage.front} gear={gear.length}>
      <div className="ss-info">
        <h2><Link href={href}><StageTitleArt t={stage.title} alt={itemShortName(it)} /></Link></h2>
        <div className="ss-price tabular-nums">
          {pct > 0 && <p className="ss-was"><s aria-label={`따로 사면 ${priceText(it, apart)}`}>{priceText(it, apart)}</s></p>}
          <p className="ss-now">{pct > 0 && <b className="ss-pct" aria-label={`${pct}% 할인`}>{pct}%</b>}<span><b>{shownPrice(it, price).toLocaleString()}</b>{unit}</span></p>
        </div>
        <div className="ss-btns">
          <button type="button" className="ss-buy" disabled={locked} onClick={buy}>{label}</button>
          <button type="button" className={`ss-like${wished ? " on" : ""}`} aria-pressed={wished} aria-label={wished ? "찜 해제" : "찜하기"} onClick={onWish}>
            <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill={wished ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={ICON_PATHS.heart} /></svg>
          </button>
        </div>
      </div>
      <div className="ss-card"><div ref={cardRef}>
        <ProfileCardPreview who={who} skin={worn((p) => p.cosmeticKeys?.skin)} scene={worn((p) => p.cosmeticKeys?.scene)} bar={worn((p) => p.cosmeticKeys?.bar)}
          frame={worn((p) => p.cosmeticKeys?.frame)} cardIcon={worn((p) => p.cardIcon)}
          badges={badge ? (off[badge.itemId] ? [] : [{ itemId: badge.itemId, name: badge.shortName || badge.name, icon: badge.icon || "", imageUrl: badge.imageUrl || "", color: badge.color || "", type: badge.type || "cosmetic" }]) : undefined} badgeRoom={!!badge} />
      </div></div>
      <ul className="ss-parts">
        {wear.map(({ p, i }) => <PartItem key={p.itemId} p={p} on={!off[p.itemId]} who={who} onToggle={() => toggle(p)} owned={states[i]?.state === "owned"} />)}
      </ul>
      {gear.length > 0 && (
        <ul className="ss-gear">
          {gear.map((p) => {
            const x = singleOf(items, p), body = (
              <>
                {iconPackOf(p) ? <IconPackArt pack={iconPackOf(p)} size={42} gap={2} /> : <ItemIcon icon={p.icon || ""} imageUrl={p.imageUrl || ""} color={p.color || ""} type={p.type || "item"} size={40} />}
                <span className="nm">{p.shortName || p.name}</span>
                <span className="ss-k"><RarityWord v={p.rarity} /><span>{p.days ? `${p.days}일` : p.consumable || (p.qty || 1) > 1 ? `${p.qty || 1}개` : "영구"}</span></span>
              </>
            );
            return <li key={p.itemId}>{x ? <Link href={`/arctic/item/${x._id}`}>{body}</Link> : <div>{body}</div>}</li>;
          })}
        </ul>
      )}
    </StageFrame>
  );
}

// 폰에서 옆으로 넘기기 — 손으로 밀거나 점을 누르고, 가만히 두면 6초마다 저절로 넘어간다(12/25 운영자 「몇 초 지나면 자동 스크롤」).
//    저절로 넘기지 않을 때: 손을 대고 있는 동안과 그 뒤 12초 · 값과 구매 단추가 보일 때(누르려는 순간 다른 세트로 바뀌면 안 된다) · 창이 떠 있을 때 · 움직임 줄이기
//    hold: 값이 보이면 멈출지 — 첫 화면 벽(./MythWall)은 값이 늘 보여 이 규칙 없이 넘긴다
const TURN = 6000, AFTER_TOUCH = 12000;
export function useTurn(n: number, hold = true) {
  const track = useRef<HTMLDivElement>(null), held = useRef(false), next = useRef(0);
  const [at, setAt] = useState(0);
  const now = useRef(0);
  const go = useCallback((k: number, wait = AFTER_TOUCH) => {
    const el = track.current;
    if (!el) return;
    next.current = Date.now() + wait;
    el.scrollTo({ left: k * el.clientWidth, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, []);
  const onScroll = () => { const el = track.current; if (!el) return; const k = Math.round(el.scrollLeft / Math.max(1, el.clientWidth)); if (k !== now.current) { now.current = k; setAt(k); } };
  useEffect(() => {
    const el = track.current;
    if (!el || n < 2) return;
    next.current = Date.now() + TURN;
    const down = () => { held.current = true; }, up = () => { held.current = false; next.current = Date.now() + AFTER_TOUCH; };
    el.addEventListener("touchstart", down, { passive: true });
    el.addEventListener("touchend", up); el.addEventListener("touchcancel", up); el.addEventListener("click", up);
    const phone = window.matchMedia("(max-width: 767.98px)"), calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const t = setInterval(() => {
      if (!phone.matches || calm.matches || document.hidden || held.current || Date.now() < next.current) return;
      const price = el.children[now.current]?.querySelector(".ss-price")?.getBoundingClientRect(), box = el.getBoundingClientRect();
      if ((hold && (!price || price.top < window.innerHeight - 80)) || box.bottom < 120 || box.top > window.innerHeight * 0.6 || document.querySelector('[role="dialog"]')) { next.current = Date.now() + 2500; return; }
      go((now.current + 1) % n, TURN);
    }, 500);
    return () => { clearInterval(t); el.removeEventListener("touchstart", down); el.removeEventListener("touchend", up); el.removeEventListener("touchcancel", up); el.removeEventListener("click", up); };
  }, [n, go, hold]);
  return { track, at, go, onScroll };
}

/** 무대 줄 — list: 시즌 탭 상품(무대에 설 세트가 섞여 있다), items: 받은 상품 전체(구성 낱개 상품 찾기) */
export default function SeasonStage({ list, items, orders, me, myPoint, isLoggedIn, wish, onWish }: {
  list: any[]; items: any[]; orders: any[]; me: unknown; myPoint: number | null; isLoggedIn: boolean; wish: string[]; onWish: (it: any) => void;
}) {
  const { data: session } = useSession();
  const who = whoOf(session?.user, me);
  const sets = stagedSets(list) as StageSet[];
  const { track, at, go, onScroll } = useTurn(sets.length);
  if (!sets.length) return null;
  const dots = sets.length > 1 && (
    <div className="ss-dots">
      {sets.map((s, i) => <button key={s.it._id} type="button" aria-label={`${itemShortName(s.it)} 보기`} aria-current={i === at} onClick={() => go(i)}><i /></button>)}
    </div>
  );
  return (
    <StageRail dots={dots} track={track} onScroll={onScroll}>
      {sets.map((s) => (
        <Stage key={s.it._id} s={s} items={items} orders={orders} who={who} wished={wish.includes(s.it._id)} onWish={() => onWish(s.it)} isLoggedIn={isLoggedIn} myPoint={myPoint} shopPct={shopPctOf(me)} />
      ))}
    </StageRail>
  );
}
