"use client";

// 📌 2026-12-27 장착 창 — 인벤토리 옆에 나란히 열리는 창(PC 왼쪽 · 폰 위). 운영자 확정 시안(.claude/mockups/item-equip)
//    닫혔을 때: PC 는 인벤토리 왼쪽 바깥 손잡이, 폰은 인벤토리 위 접힌 한 줄(누르면 그 자리에서 펼쳐진다)
//    여기는 모양만 — 장착 · 해제 · 칸 열기는 Inventory.js(BagOverlay)가 /api/xp/gear 로. 규칙 lib/itemGear.js · 능력 글 lib/itemGearView.js
import { useState } from "react";
import { Tile } from "./InventoryWindow";
import { gearSumRows } from "@/lib/itemGearView";
import { xpToPoint } from "@/lib/pointRate";
import { SLOT_MAX } from "@/lib/itemGear";

const NINE = Array.from({ length: SLOT_MAX }, (_, i) => i);
const PLUS = (s) => <svg aria-hidden viewBox="0 0 16 16" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M8 2v12M2 8h12" /></svg>;
const X = <svg aria-hidden viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M2 2l12 12M14 2L2 14" /></svg>;
// 작은 아홉 칸 — 장착한 칸 크림 · 빈 칸 하늘빛 · 잠긴 칸 어둡게
const Mini = ({ on, slots, s = 8, g = 3 }) => {
  const w = s * 3 + g * 2;
  return <svg aria-hidden width={w} height={w} viewBox={`0 0 ${w} ${w}`}>{NINE.map((i) => <rect key={i} x={(i % 3) * (s + g)} y={Math.floor(i / 3) * (s + g)} width={s} height={s} rx="1" fill={i < on ? "#fff4dc" : i < slots ? "#6f86bd" : "#2c3c63"} />)}</svg>;
};

// ══ 닫혔을 때 — PC 손잡이 ══ inHead: 창이 화면을 꽉 채우면(폴더블 등) 바깥 자리가 없어 머리 오른쪽에
// drop: 창 위 이동 탭(HubNav) 키 — 손잡이 · 옆 창이 창과 같은 줄에 서게 그만큼 내린다
export function GearHandle({ gear, z = 1, drop = 0, inHead = false, onOpen }) {
  return (
    <button type="button" className={inHead ? "gw-hd" : "gw-hn"} style={inHead ? undefined : { zoom: z === 1 ? undefined : String(z), marginTop: drop / z }} aria-label={`장비 창 열기 ${gear.on.length}/${gear.slots}`} onClick={(e) => { e.stopPropagation(); onOpen(); }}>
      <Mini on={gear.on.length} slots={gear.slots} s={inHead ? 5 : 8} g={inHead ? 2 : 3} /><span>장비</span>
    </button>
  );
}
// ══ 닫혔을 때 — 폰 한 줄 ══
export function GearBar({ gear, items, z = 1, art, tone, onOpen }) {
  return (
    <button type="button" className="gw-bar" style={{ zoom: z === 1 ? undefined : String(z) }} aria-label={`장비 창 펼치기 ${gear.on.length}/${gear.slots}`} onClick={(e) => { e.stopPropagation(); onOpen(); }}>
      <span>장비</span>
      <span className="gw-row">
        {NINE.slice(0, gear.slots).map((i) => {
          const it = items[i];
          return it
            ? <i key={i} style={{ background: "#1b2947", boxShadow: `inset 0 -2px 0 ${tone(it).c}` }}>{art(it, 21)}</i>
            : <i key={i} className="go">{PLUS(10)}</i>;
        })}
      </span>
      <svg aria-hidden width="13" height="8" viewBox="0 0 13 8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M1.5 1.5l5 5 5-5" /></svg>
    </button>
  );
}

// ══ 열렸을 때 ══ items: 장착한 아이템(장착 차례) · sel: 고른 아이템 id · nameOf · art · tone 은 인벤토리와 같은 것
export function GearPanel({ pc, z = 1, drop = 0, H, W, full = false, gear, items, sel, nameOf, art, tone, onPick, onOff, onEmpty, balance = null, onBuy, busy, onTone, onClose }) {
  // 다음 칸 — 「열기」를 누르면 아래(폰은 옆)에 값 두 가지(XP · 빙옥)가 나오고, 거기서 고른다. 다시 누르면 접힌다. 자물쇠 그림은 안 쓴다(운영자 12/27 "잠금처리 된 UI 좀 별로")
  const [askAt, setAsk] = useState(0); // 묻는 중인 칸 번호 — 칸이 열려 번호가 달라지면 저절로 닫힌다
  const cost = gear.nextCost, nth = gear.slots + 1, ask = cost != null && askAt === nth;
  const buy = (how) => onBuy(cost, how);
  const rows = gearSumRows(items.map((it) => it.gear));
  const h = pc ? Math.max(84, Math.min(136, Math.floor((H - 330) / 3))) : 54;
  const fxTop = pc ? 108 + h * 3 + 16 + 26 : 47, room = (pc ? H : 236) - fxTop - (pc ? 24 : 14);
  // 능력 줄 — 넉넉하면 한 줄 29(폰 24), 많으면 고르게 좁혀 한 번에 다 보인다
  const line = rows.length ? Math.min(pc ? 29 : 24, Math.floor(room / rows.length)) : 0, fs = Math.min(pc ? 13 : 12, Math.max(9, line * 0.7));
  return (
    <section aria-label="장비 창" className={`gw-win ${pc ? "pc" : "m"}${full ? " full" : ""}`} onClick={(e) => e.stopPropagation()} style={{ zoom: z === 1 ? undefined : String(z), height: pc ? H : 236, width: pc ? W : undefined, marginTop: pc && drop ? drop / z : undefined }}>
      <div className={`iv ${pc ? "pc" : "m"}`} style={{ width: "100%", height: "100%" }}>
        <p className="gw-ttl"><span>장비</span><b>{gear.on.length} / {gear.slots}</b></p>
        <button type="button" className="gw-x" aria-label="장비 창 닫기" onClick={onClose}>{X}</button>
        <div className="gw-grid" style={{ gridAutoRows: h }}>
          {NINE.map((i) => {
            const it = items[i];
            if (it) return (
              <Tile key={it.gear.id} title={it.name} name={nameOf(it)} tone={tone(it)} on={sel === it.gear.id} bare={!pc} plate={38}
                sub={pc && it.gear.lv > 0 ? [{ t: `+${it.gear.lv}`, up: true }] : []} art={art(it, pc ? Math.min(48, h - 54) : 34)}
                onPick={() => onPick(it)} onWear={() => onOff(it)} />
            );
            if (i < gear.slots) return <button key={i} type="button" className="gw-c go" aria-label="빈 칸" onClick={onEmpty}>{PLUS(pc ? 18 : 15)}</button>;
            if (i === gear.slots && cost != null) return <button key={i} type="button" className={`gw-c nx${ask ? " ask" : ""}`} aria-expanded={ask} aria-label={`${nth}번째 칸 확장`} onClick={() => { setAsk(ask ? 0 : nth); onTone(); }}>확장</button>;
            return <span key={i} aria-hidden className="gw-c lk"></span>;
          })}
        </div>
        <div className="gw-fx" style={{ top: fxTop, fontSize: fs }}>
          {rows.map((r, i) => <p key={`${r.k}${i}`} style={{ height: line }}><span>{r.k}</span><b>{r.t}</b></p>)}
        </div>
        {ask && (
          <div className="gw-buy" role="group" aria-label={`${nth}번째 칸 확장`}>
            <p>{nth}번째 칸</p>
            <button type="button" className="iv-bn p" disabled={busy || (balance && (balance.xp || 0) < cost)} onClick={() => buy("xp")}>{cost.toLocaleString()} XP</button>
            <button type="button" className="iv-bn" disabled={busy || (balance && (balance.point || 0) < xpToPoint(cost))} onClick={() => buy("point")}>{xpToPoint(cost).toLocaleString()} 빙옥</button>
          </div>
        )}
      </div>
    </section>
  );
}

export const GEAR_CSS = `
.iv-hold{position:relative;flex:none}
.iv-hold.m{width:100%}
.gw-hn{position:absolute;right:100%;top:108px;width:60px;height:84px;border-radius:16px 0 0 16px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;background:#0d1526;color:#fff4dc;font-weight:900;font-size:14px;line-height:18px;cursor:pointer;transition:background .15s;animation:gwHn .24s .1s ease-out both}
.gw-hn:hover,.gw-bar:hover{background:#17223b}
.gw-hn:focus-visible,.gw-bar:focus-visible{outline:2px solid #fff4dc;outline-offset:2px}
@keyframes gwHn{from{opacity:0;transform:translateX(12px)}}
.iv .gw-hd{position:absolute;z-index:20;top:14px;right:64px;height:32px;padding:0 14px;border-radius:16px;display:flex;align-items:center;gap:8px;background:#24345a;color:#fff4dc;font-weight:900;font-size:13.5px;line-height:32px}
.gw-bar{flex:none;width:100%;height:52px;margin-bottom:8px;padding:0 16px;border-radius:18px;display:flex;align-items:center;justify-content:space-between;background:#0d1526;color:#fff4dc;font-weight:900;font-size:14.5px;line-height:20px;cursor:pointer;animation:ivIn .32s cubic-bezier(.16,1,.3,1)}
.gw-bar .gw-row{display:flex;gap:4px;margin:0 auto 0 12px}
.gw-bar i{width:29px;height:29px;border-radius:7px;display:grid;place-items:center;overflow:hidden}
.gw-bar i.go{background:#2b3d68}
.gw-win{position:relative;flex:none;overflow:hidden;background:#0d1526;box-shadow:0 40px 90px -30px rgba(0,0,0,.7)}
.gw-win.pc{margin-right:12px;border-radius:18px;animation:gwIn .28s cubic-bezier(.16,1,.3,1)}
.gw-win.pc.full{border-radius:0}
.gw-win.m{width:100%;margin-bottom:8px;border-radius:20px;animation:gwInM .28s cubic-bezier(.16,1,.3,1)}
@keyframes gwIn{from{opacity:0;transform:translateX(40px)}}
@keyframes gwInM{from{opacity:0;transform:translateY(-14px)}}
.out>.gw-win,.out>.gw-bar{animation:uxOut .18s cubic-bezier(.4,0,1,1) forwards}
.gw-ttl{position:absolute;left:24px;top:48px;display:flex;align-items:baseline;gap:10px;font-weight:900;font-size:27px;line-height:36px;color:#fff4dc}
.gw-ttl b{font-size:15px;font-weight:900;color:#9fb0d0}
.iv.m .gw-ttl{left:16px;top:12px;gap:8px;font-size:17px;line-height:24px}.iv.m .gw-ttl b{font-size:14px}
.gw-x{position:absolute;z-index:2;right:14px;top:14px;width:32px;height:32px;display:grid;place-items:center;border-radius:8px}
.iv.m .gw-x{right:9px;top:8px}
.gw-x:hover{background:rgba(255,244,220,.1)}
.gw-grid{position:absolute;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));left:24px;right:24px;top:108px;gap:8px}
.iv.m .gw-grid{left:16px;right:auto;top:46px;width:174px;gap:6px}
.iv .gw-grid .gw-c{border-radius:11px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;font-weight:900;font-size:12.5px;line-height:15px;text-align:center;transition:filter .15s,transform .12s}
.iv.m .gw-grid .gw-c{gap:3px;font-size:11px;line-height:12px}
.iv .gw-c.go{background:#2b3d68;color:#fff4dc}
.iv .gw-c.nx{box-shadow:inset 0 0 0 2px #35487a;color:#aebcdb;font-size:14px;line-height:20px}
.iv.m .gw-c.nx{font-size:12px;line-height:16px}
.iv .gw-c.nx:hover{color:#fff4dc;box-shadow:inset 0 0 0 2px #5a70a8}
.iv .gw-c.nx.ask{color:#fff4dc;box-shadow:inset 0 0 0 2px #fff4dc}
.iv .gw-c.lk{box-shadow:inset 0 0 0 1px #1c2947}
.gw-buy{position:absolute;z-index:3;display:grid;gap:8px;background:#0d1526;animation:gwBuy .2s ease-out}
.iv.pc .gw-buy{left:0;right:0;bottom:0;padding:18px 24px 26px;grid-template-columns:1.35fr 1fr;border-top:1px solid #1f2c4b}
.iv.m .gw-buy{left:204px;right:10px;top:44px;bottom:8px;padding:0 6px;align-content:center}
.gw-buy p{font-weight:900;font-size:15px;line-height:20px;color:#fff4dc}
.iv.pc .gw-buy p{grid-column:1/-1;padding-bottom:2px}
.iv .gw-buy .iv-bn{height:42px;padding:0 6px}
@keyframes gwBuy{from{opacity:0;transform:translateY(8px)}}
.iv button.gw-c:enabled:hover{filter:brightness(1.14)}.iv button.gw-c:enabled:active{transform:scale(.96)}
.gw-fx{position:absolute;left:24px;right:24px}
.iv.m .gw-fx{left:210px;right:16px}
.gw-fx p{display:flex;justify-content:space-between;align-items:center;gap:8px;white-space:nowrap;font-weight:700;color:#9fb0d0}
.gw-fx b{font-weight:900;font-size:1.1em;color:#fff4dc}
@media (prefers-reduced-motion:reduce){.gw-hn,.gw-bar,.gw-win.pc,.gw-win.m,.gw-buy{animation:none}}
`;
