"use client";

// 📌 2026-12-27 장착 창 — 인벤토리 옆에 나란히 열리는 창(PC 왼쪽 · 폰 위). 운영자 확정 시안(.claude/mockups/item-equip)
//    닫혔을 때: PC 는 인벤토리 왼쪽 바깥 손잡이, 폰 · 폴드는 창 머리의 「장비」 단추
//    📌 2027-01-01 폰 · 폴드 — 운영자 "장비 버튼을 따로 만들고 누르면 기존 아이템창까지 사용하면 되잖아" → 창 위에 붙던 줄을 없애고, 누르면 인벤토리 창 전체가 장비 화면(GearBoard + 고른 아이템 + 장착할 수 있는 아이템 목록)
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
// ══ 아홉 칸 + 능력 합 + 칸 열기 ══ PC 옆 창과 폰 장비 화면이 같이 쓴다. grid · sum: 자리(style) · h: 칸 키 · room: 능력 합 자리 키 · named: 이름까지
export function GearBoard({ pc = false, named = false, grid, sum, h, room, line0 = 24, gear, items, sel, nameOf, art, tone, onPick, onOff, onEmpty, balance = null, onBuy, busy, onTone }) {
  // 다음 칸 — 「확장」을 누르면 값 두 가지(XP · 빙옥)가 나오고, 거기서 고른다. 다시 누르면 접힌다. 자물쇠 그림은 안 쓴다(운영자 12/27 "잠금처리 된 UI 좀 별로")
  const [askAt, setAsk] = useState(0); // 묻는 중인 칸 번호 — 칸이 열려 번호가 달라지면 저절로 닫힌다
  const cost = gear.nextCost, nth = gear.slots + 1, ask = cost != null && askAt === nth;
  const buy = (how) => onBuy(cost, how);
  const rows = gearSumRows(items.map((it) => it.gear));
  // 능력 줄 — 넉넉하면 line0, 많으면 고르게 좁혀 한 번에 다 보인다
  const line = rows.length ? Math.min(line0, Math.floor(room / rows.length)) : 0, fs = Math.min(pc ? 13 : 13.5, Math.max(9, line * 0.7));
  return (
    <>
      <div className="gw-grid" style={{ ...grid, gridAutoRows: h }}>
        {NINE.map((i) => {
          const it = items[i];
          if (it) return (
            <Tile key={it.gear.id} title={it.name} name={nameOf(it)} tone={tone(it)} on={sel === it.gear.id} bare={!named} plate={38}
              sub={named && it.gear.lv > 0 ? [{ t: `+${it.gear.lv}`, up: true }] : []} art={art(it, named ? Math.min(48, h - 54) : Math.min(48, h - 20))}
              onPick={() => onPick(it)} onWear={() => onOff(it)} />
          );
          if (i < gear.slots) return <button key={i} type="button" className="gw-c go" aria-label="빈 칸" onClick={onEmpty}>{PLUS(pc ? 18 : 16)}</button>;
          if (i === gear.slots && cost != null) return <button key={i} type="button" className={`gw-c nx${ask ? " ask" : ""}`} aria-expanded={ask} aria-label={`${nth}번째 칸 확장`} onClick={() => { setAsk(ask ? 0 : nth); onTone(); }}>확장</button>;
          return <span key={i} aria-hidden className="gw-c lk"></span>;
        })}
      </div>
      <div className="gw-fx" style={{ ...sum, fontSize: fs, visibility: ask && !pc ? "hidden" : undefined }}>
        {rows.map((r, i) => <p key={`${r.k}${i}`} style={{ height: line }}><span>{r.k}</span><b>{r.t}</b></p>)}
      </div>
      {ask && (
        <div className="gw-buy" role="group" aria-label={`${nth}번째 칸 확장`} style={pc ? undefined : { ...sum, height: room }}>
          <p>{nth}번째 칸</p>
          <button type="button" className="iv-bn p" disabled={busy || (balance && (balance.xp || 0) < cost)} onClick={() => buy("xp")}>{cost.toLocaleString()} XP</button>
          <button type="button" className="iv-bn" disabled={busy || (balance && (balance.point || 0) < xpToPoint(cost))} onClick={() => buy("point")}>{xpToPoint(cost).toLocaleString()} 빙옥</button>
        </div>
      )}
    </>
  );
}

// ══ 열렸을 때(PC 옆 창) ══ items: 장착한 아이템(장착 차례) · sel: 고른 아이템 id · nameOf · art · tone 은 인벤토리와 같은 것
export function GearPanel({ z = 1, drop = 0, H, W, full = false, onClose, ...board }) {
  const { gear } = board, h = Math.max(84, Math.min(136, Math.floor((H - 330) / 3))), top = 108 + h * 3 + 16 + 26;
  return (
    <section aria-label="장비 창" className={`gw-win pc${full ? " full" : ""}`} onClick={(e) => e.stopPropagation()} style={{ zoom: z === 1 ? undefined : String(z), height: H, width: W, marginTop: drop ? drop / z : undefined }}>
      <div className="iv pc" style={{ width: "100%", height: "100%" }}>
        <p className="gw-ttl"><span>장비</span><b>{gear.on.length} / {gear.slots}</b></p>
        <button type="button" className="gw-x" aria-label="장비 창 닫기" onClick={onClose}>{X}</button>
        <GearBoard pc named h={h} sum={{ top }} room={H - top - 24} line0={29} {...board} />
      </div>
    </section>
  );
}

export const GEAR_CSS = `
.iv-hold{position:relative;flex:none}
.iv-hold.m{width:100%}
.gw-hn{position:absolute;right:100%;top:108px;width:60px;height:84px;border-radius:16px 0 0 16px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;background:#0d1526;color:#fff4dc;font-weight:900;font-size:14px;line-height:18px;cursor:pointer;transition:background .15s;animation:gwHn .24s .1s ease-out both}
.gw-hn:hover{background:#17223b}
.gw-hn:focus-visible{outline:2px solid #fff4dc;outline-offset:2px}
@keyframes gwHn{from{opacity:0;transform:translateX(12px)}}
.iv .gw-hd{position:absolute;z-index:20;top:14px;right:64px;height:32px;padding:0 14px;border-radius:16px;display:flex;align-items:center;gap:8px;background:#24345a;color:#fff4dc;font-weight:900;font-size:13.5px;line-height:32px}
.gw-win{position:relative;flex:none;overflow:hidden;background:#0d1526;box-shadow:0 40px 90px -30px rgba(0,0,0,.7)}
.gw-win.pc{margin-right:12px;border-radius:18px;animation:gwIn .28s cubic-bezier(.16,1,.3,1)}
.gw-win.pc.full{border-radius:0}
@keyframes gwIn{from{opacity:0;transform:translateX(40px)}}
.out>.gw-win{animation:uxOut .18s cubic-bezier(.4,0,1,1) forwards}
.gw-ttl{position:absolute;left:24px;top:48px;display:flex;align-items:baseline;gap:10px;font-weight:900;font-size:27px;line-height:36px;color:#fff4dc}
.gw-ttl b{font-size:15px;font-weight:900;color:#9fb0d0}
.gw-x{position:absolute;z-index:2;right:14px;top:14px;width:32px;height:32px;display:grid;place-items:center;border-radius:8px}
.gw-x:hover{background:rgba(255,244,220,.1)}
.gw-grid{position:absolute;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));left:24px;right:24px;top:108px;gap:8px}
.iv.m .gw-grid{right:auto;gap:6px}
.iv.m .gw-hd{top:14px;right:50px;padding:0 13px}
.iv .gw-grid .gw-c{border-radius:11px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;font-weight:900;font-size:12.5px;line-height:15px;text-align:center;transition:filter .15s,transform .12s}
.iv.m .gw-grid .gw-c{font-size:13px;line-height:18px}
.iv .gw-c.go{background:#2b3d68;color:#fff4dc}
.iv .gw-c.nx{box-shadow:inset 0 0 0 2px #35487a;color:#aebcdb;font-size:14px;line-height:20px}
.iv.m .gw-c.nx{font-size:13px;line-height:18px}
.iv .gw-c.nx:hover{color:#fff4dc;box-shadow:inset 0 0 0 2px #5a70a8}
.iv .gw-c.nx.ask{color:#fff4dc;box-shadow:inset 0 0 0 2px #fff4dc}
.iv .gw-c.lk{box-shadow:inset 0 0 0 1px #1c2947}
.gw-buy{position:absolute;z-index:3;display:grid;gap:8px;background:#0d1526;animation:gwBuy .2s ease-out}
.iv.pc .gw-buy{left:0;right:0;bottom:0;padding:18px 24px 26px;grid-template-columns:1.35fr 1fr;border-top:1px solid #1f2c4b}
.iv.m .gw-buy{align-content:center}
.gw-buy p{font-weight:900;font-size:15px;line-height:20px;color:#fff4dc}
.iv.pc .gw-buy p{grid-column:1/-1;padding-bottom:2px}
.iv .gw-buy .iv-bn{height:42px;padding:0 6px}
@keyframes gwBuy{from{opacity:0;transform:translateY(8px)}}
.iv button.gw-c:enabled:hover{filter:brightness(1.14)}.iv button.gw-c:enabled:active{transform:scale(.96)}
.gw-fx{position:absolute;left:24px;right:24px}
.gw-fx p{display:flex;justify-content:space-between;align-items:center;gap:8px;white-space:nowrap;font-weight:700;color:#9fb0d0}
.gw-fx b{font-weight:900;font-size:1.1em;color:#fff4dc}
@media (prefers-reduced-motion:reduce){.gw-hn,.gw-win.pc,.gw-buy{animation:none}}
`;
