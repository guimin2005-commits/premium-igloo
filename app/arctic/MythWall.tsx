"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import ItemIcon from "../components/ItemIcon";
import SkinFrame from "../components/SkinFrame";
import { MYTH_NAME, mythSets } from "@/lib/mythWall";
import { stagedSets } from "@/lib/seasonStage";
import { altPointOf, isPointOnly, priceUnit, shownPrice } from "@/lib/shopPricing";
import { ProfileCardPreview, whoOf } from "./CosmeticPreview";
import { Head, Style, picOf, seasonTitle } from "./MythWallFrame";
import { itemShortName } from "./ProductCard";
import { BUY, setLabelOf, setPriceOf, useSetBuy, useTurn } from "./SeasonStage";

// 📌 ARCTIC 첫 화면(2026-12-25 운영자 「메인 홈에 위치하면 좋겠는데, 시즌 상품도 그렇고」 → 시안 「이대로 만들기」 · 「그래도 메인 배너는 있어야 해」)
//    메인 배너 → 시즌 세트 두 칸(SeasonDuo, 시즌이 열렸을 때만 — 운영자 「시즌3 나오면 그 배너를 신화보다 위로」) → 「신화의 새해」 네 칸 벽(MythWall) → 나머지 홈. 벽은 테마 탭(?type=myth) 맨 위에도 머리 없이 선다.
//    PC 는 마우스를 올린 칸(처음엔 첫 칸)만 그림이 움직이고 카드 테두리 · 구매 단추가 나온다. 태블릿은 두 칸씩, 폰은 한 칸씩 옆으로 넘기고(6초마다 저절로) 아래 배지로 고른다.
//    칸 어디를 눌러도 세트 상세로 간다. 값은 XP, 빙옥으로도 낼 수 있어 아래에 같이 적는다(상품의 pointPrice)

/* eslint-disable @typescript-eslint/no-explicit-any */
type WallSet = { it: any; wall: { key: string; scene: string; name: string; bg: string } };
type Part = { itemId: string; icon?: string; imageUrl?: string; color?: string; type?: string; badge?: boolean; cosmeticKeys?: { scene?: string; skin?: string; frame?: string; bar?: string } };

// 값 — 따로 살 때 값(취소선) → 세트 값. 빙옥 값을 따로 매긴 세트는 그 값도 한 줄
function Price({ it, price, apart, pct }: { it: any; price: number; apart: number; pct: number }) {
  const alt = altPointOf(it, price);
  return (
    <span className="mw-q">
      {pct > 0 && <s aria-label={`따로 사면 ${shownPrice(it, apart).toLocaleString()} ${priceUnit(it)}`}>{shownPrice(it, apart).toLocaleString()}</s>}
      <span className="mw-v">{shownPrice(it, price).toLocaleString()}<i>{priceUnit(it)}</i></span>
      {alt > 0 && <span className="mw-o">{alt.toLocaleString()} 빙옥</span>}
    </span>
  );
}

const Icon = ({ p, size }: { p: Part; size: number }) => <ItemIcon icon={p.icon || ""} imageUrl={p.imageUrl || ""} color={p.color || ""} type={p.type || "cosmetic"} size={size} />;

function Panel({ s, on, items, orders, onOn, onBuy }: { s: WallSet; on: boolean; items: any[]; orders: any[]; onOn: () => void; onBuy: (it: any, price: number) => void }) {
  const { it, wall } = s;
  const parts = (it.bundleItems || []) as Part[];
  const { all, price, apart, pct } = setPriceOf(it, items, orders);
  const label = setLabelOf(it, all);
  const skin = parts.find((p) => p.cosmeticKeys?.skin)?.cosmeticKeys?.skin || "";
  return (
    <article className={`mw-p${on ? " on" : ""}`} style={picOf(wall)} onMouseEnter={onOn} onFocus={onOn}>
      <span aria-hidden className="mw-g" />
      {on && skin && <div aria-hidden className="mw-b"><SkinFrame skin={skin} /></div>}
      <h3 className="mw-n">{wall.name}</h3>
      <Link href={`/arctic/item/${it._id}`} className="mw-a" aria-label={itemShortName(it)} />
      <div className="mw-f">
        <span aria-hidden className="mw-i">{parts.map((p) => <Icon key={p.itemId} p={p} size={36} />)}</span>
        <div className="mw-r">
          <Price it={it} price={price} apart={apart} pct={pct} />
          <button type="button" className="mw-buy" disabled={label !== BUY} onClick={() => onBuy(it, price)}>{label}</button>
        </div>
      </div>
    </article>
  );
}

/** 네 칸 벽 — bare: 머리(제목 · 전체 ›) 없이(테마 탭). from: 결제 화면에서 돌아올 곳 */
export default function MythWall({ items, orders, isLoggedIn, myXp, myPoint, shopPct, from, bare = false }: {
  items: any[]; orders: any[]; isLoggedIn: boolean; myXp: number | null; myPoint: number | null; shopPct: number; from: { href: string; label: string }; bare?: boolean;
}) {
  const sets = mythSets(items) as WallSet[];
  const { track, at, go, onScroll } = useTurn(sets.length, false);
  const [over, setOver] = useState(0);
  const phone = usePhone();
  const buy = useSetBuy({ isLoggedIn, myXp, myPoint, shopPct });
  if (!sets.length) return null;
  const cur = phone ? at : over;
  return (
    <section className={`mw${bare ? " bare" : ""}`}>
      <Style />
      {!bare && <Head title={MYTH_NAME} href="/arctic?type=myth" />}
      <div ref={track} className="mw-w" onScroll={onScroll}>
        {sets.map((s, i) => <Panel key={s.it._id} s={s} on={i === cur} items={items} orders={orders} onOn={() => setOver(i)} onBuy={(it, price) => buy(it, price, from)} />)}
      </div>
      {sets.length > 1 && (
        <div className="mw-d">
          {sets.map((s, i) => {
            const badge = ((s.it.bundleItems || []) as Part[]).find((p) => p.badge);
            return <button key={s.it._id} type="button" aria-label={`${s.wall.name} 보기`} aria-current={i === at} onClick={() => go(i)}>{badge && <Icon p={badge} size={40} />}</button>;
          })}
        </div>
      )}
    </section>
  );
}

function usePhone() {
  const [v, setV] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(max-width: 767.98px)"), on = () => setV(q.matches);
    on(); q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return v;
}

// 화면 가까이 왔을 때만 그린다 — 카드 두 장이 움직이는 그림이라 처음부터 돌리지 않는다
function Near({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null), [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect(); } }, { rootMargin: "400px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <span ref={ref} className={className}>{on && children}</span>;
}

/** 시즌 세트 두 칸 — 무대 그림(lib/seasonStage)이 있는 세트. 왼쪽 제목 · 값, 오른쪽에 세트를 다 입은 내 카드 */
export function SeasonDuo({ items, orders, me }: { items: any[]; orders: any[]; me: unknown }) {
  const { data: session } = useSession();
  const sets = stagedSets(items.filter((it) => isPointOnly(it) && it.active !== false)) as { it: any; stage: any }[];
  if (!sets.length) return null;
  const who = whoOf(session?.user, me), n = sets[0].stage.season;
  return (
    <section className="mw">
      <Style />
      <Head title={seasonTitle(n)} href="/arctic?type=season" />
      <div className="sd-w">
        {sets.map(({ it, stage }) => {
          const parts = (it.bundleItems || []) as (Part & { cardIcon?: string; name?: string })[], v = setPriceOf(it, items, orders);
          const of = (k: "scene" | "skin" | "bar" | "frame") => parts.map((p) => p.cosmeticKeys?.[k]).find(Boolean) || "", badge = parts.find((p) => p.badge);
          return (
            <Link key={it._id} href={`/arctic/item/${it._id}`} className={`sd-p sd-${stage.key}`} aria-label={itemShortName(it)}>
              <span className="sd-l">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="sd-t" src={stage.title.src} alt="" width={stage.title.w} height={stage.title.h} draggable={false} />
                <Price it={it} price={v.price} apart={v.apart} pct={v.pct} />
              </span>
              <Near className="sd-c">
                <ProfileCardPreview who={who} skin={of("skin")} scene={of("scene")} bar={of("bar")} frame={of("frame")} cardIcon={parts.find((p) => p.cardIcon)?.cardIcon || ""}
                  badges={badge ? [{ itemId: badge.itemId, name: badge.name || "", icon: badge.icon || "", imageUrl: badge.imageUrl || "", color: badge.color || "", type: badge.type || "cosmetic" }] : undefined} />
              </Near>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
