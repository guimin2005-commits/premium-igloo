export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Auction from "@/models/Auction";
import AuctionChat from "@/models/AuctionChat";
import { totalSlots, slotLimitOf, phase1RoleOf, roleNames } from "@/lib/auctionGames";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { isAdminName } from "@/lib/admins";
// 📌 진행자 시야(숨은 포지션 · 모스트 · 공개 전 discordId) · 리더 대신 조작은 「유저 화면으로 보기」를 따른다. host:* 권한은 isAdminName 그대로
import { isAdminViewer } from "@/lib/adminViewServer";
import { denyIfMaintenance } from "@/lib/apiAuth";
import { nickOf } from "@/lib/nick";

const slotCount = (leader, slot) => leader.roster.filter((r) => r.slot === slot).length;

// 📌 인벤토리 용량 = 기본 용량 + '인벤토리 플러스'로 산 추가 칸
//    용량을 넘겨 소지하면 배정으로 줄이기 전까지 다음 입찰을 막는다.
// 리더 본인 포지션의 특수값 — 슬롯에 못 박히지 않고 '리더 카드' 상태로 남는다
const ALLPOS = "올 포지션";
const invCapacityOf = (S, leader) => Math.max(1, (S?.invCapacity ?? 1) + (leader?.invExtra || 0));
const invOver = (S, leader) => (leader?.inventory?.length || 0) > invCapacityOf(S, leader);

const addLog = (auction, msg) => {
  auction.log.push({ t: new Date(), msg });
  if (auction.log.length > 100) auction.log = auction.log.slice(-100);
};

const sysChat = (auctionId, message) =>
  AuctionChat.create({ auctionId, message, isSystem: true }).catch(() => {});

// [상태 조회] — 폴링용. ?chatSince=ISO 로 신규 채팅만
export async function GET(request, { params }) {
  try {
    await connectToDatabase();
    const { id } = await params;
    const auction = await Auction.findById(id);
    if (!auction) return NextResponse.json({ success: false }, { status: 404 });

    const chatSince = new URL(request.url).searchParams.get("chatSince");
    const chatQuery = { auctionId: id };
    if (chatSince) chatQuery.createdAt = { $gt: new Date(chatSince) };
    // 첫 요청은 최근 80개를, 이후는 chatSince 다음 것부터 (둘 다 오래된 순으로 전달)
    const chat = chatSince
      ? await AuctionChat.find(chatQuery).sort({ createdAt: 1 }).limit(80)
      : (await AuctionChat.find(chatQuery).sort({ createdAt: -1 }).limit(80)).reverse();

    // 🔒 스카우터 정보는 사용한 리더에게만 — 서버에서 가려서 전송 (진행자/종료 후엔 전체 공개)
    const session = await getServerSession(authOptions);
    const viewerId = session?.user?.id;
    const asParam = new URL(request.url).searchParams.get("as");
    // 관리자라도 리더 역할로 관전 중이면(as 지정) 해당 리더 시야로 제한 — 테스트 시 정보 유출 방지 (as=spec 은 관전자 시야)
    //   유저 화면으로 보는 관리자는 진행자가 아니다 — 같은 계정의 일반 유저와 같은 시야
    const asAdmin = await isAdminViewer(session);
    const isHostViewer = asAdmin && (asParam === null || asParam === "");
    const data = auction.toObject();
    // 모든 응답에 hasMost(공개할 모스트 보유 여부) 포함 — 진행자·종료 시에도 동일 기준
    data.players = data.players.map((p) => ({ ...p, hasMost: Array.isArray(p.mostChampions) && p.mostChampions.filter(Boolean).length > 0 }));
    if (!isHostViewer && data.status !== "종료") {
      // 1순위: 디스코드 ID로 본인 확인. 2순위: 관리자가 알린 리더 역할(as)
      let viewerIdx = data.leaders.findIndex((l) => l.discordId && l.discordId === viewerId);
      if (viewerIdx < 0 && asParam !== null && asParam !== "") {
        const asIdx = Number(asParam);
        // 관리자가 리더 역할로 관전 중일 때만 허용 (ID 미등록 리더는 관리자만 조작할 수 있으므로)
        const canUseAs = Number.isInteger(asIdx) && data.leaders[asIdx] && asAdmin;
        if (canUseAs) viewerIdx = asIdx;
      }
      data.players = data.players.map((p) => {
        // 값은 가리되, '공개할 정보가 있는지'만 알려 스카우터 버튼 노출 판단이 가능하도록
        const hasMost = Array.isArray(p.mostChampions) && p.mostChampions.filter(Boolean).length > 0;
        const scouted = viewerIdx >= 0 && Array.isArray(p.scoutedBy) && p.scoutedBy.includes(viewerIdx);
        if (scouted) return { ...p, hasMost };
        return { ...p, hasMost, mainPos: "", subPos: "", mostChampions: [] };
      });
    }
    // 🔒 공개(host:reveal) 전 선수의 디스코드 ID 는 진행자에게만 — 프로필 조회로 정체가 드러나지 않게 (종료 후에도 공개는 진행자 재량)
    if (!isHostViewer) {
      data.players = data.players.map((p) => (p.revealed ? p : { ...p, discordId: "" }));
    }

    return NextResponse.json({ success: true, auction: data, chat, now: new Date().toISOString() });
  } catch (e) {
    return NextResponse.json({ success: false }, { status: 500 });
  }
}

// [액션 처리]
export async function POST(request, { params }) {
  try {
    await connectToDatabase();
    const { id } = await params;
    const body = await request.json();
    const { action } = body;

    // 🔒 호출한 사람을 서버에서 확인한다 (화면의 역할 구분은 버튼을 숨길 뿐)
    //  · 진행자 조작(host:*)은 관리자만 — host:posSwap 은 이름과 달리 리더가 쓰는 포지션 체인지라 아래 리더 확인으로 막는다
    //  · 리더 조작은 디스코드 ID 가 일치하는 리더 본인만 (ID 미등록 리더는 진행자가 리더 시점으로 대신 조작)
    const session = await getServerSession(authOptions);
    const isAdmin = isAdminName(session?.user?.name);
    // 리더 대신 조작(ID 미등록 리더 · 남의 리더 자리)은 관리자로 볼 때만 — 유저 화면에선 본인 리더만
    const asAdmin = await isAdminViewer(session);
    const myId = session?.user?.id || "";
    const isLeaderSelf = (leader) => asAdmin || (!!leader?.discordId && leader.discordId === myId);
    if (typeof action === "string" && action.startsWith("host:") && action !== "host:posSwap" && !isAdmin) {
      return NextResponse.json({ success: false, message: "권한이 없습니다." }, { status: 403 });
    }
    // 📌 점검 중에는 입찰·채팅 등 쓰기를 막는다 (진행자인 관리자는 통과)
    const maint = await denyIfMaintenance(session);
    if (maint) return maint;

    // ── 입장 알림 (최소화 표시용) — 이름은 세션 기준 ──
    //    📌 2026-11-01 서버 별명(nickOf). 계정 이름(session.user.name)은 위 관리자 판정에만
    if (action === "enter") {
      const userName = nickOf(session?.user);
      if (!userName) return NextResponse.json({ success: true });
      await AuctionChat.create({
        auctionId: id,
        message: `${userName}님이 입장했습니다`,
        isSystem: true,
        kind: "join",
      });
      return NextResponse.json({ success: true });
    }

    // ── 채팅 — 이름·프로필 사진은 세션 기준 (본문 값으로 남을 사칭하지 못하게) ──
    if (action === "chat") {
      if (!session?.user?.name) return NextResponse.json({ success: false, message: "로그인이 필요합니다." }, { status: 401 });
      if (!body.message?.trim()) return NextResponse.json({ success: false }, { status: 400 });
      // 📌 생성된 메시지를 즉시 돌려줘 보낸 사람 화면에 바로 표시 (폴링 대기 없음)
      const created = await AuctionChat.create({
        auctionId: id,
        userName: nickOf(session.user), // 📌 2026-11-01 서버 별명(채팅 기록엔 userId 가 없어 쓸 때 정한다)
        avatar: session.user.image || "",
        message: body.message.trim().slice(0, 200),
      });
      return NextResponse.json({ success: true, message: created });
    }

    // ── 입찰 (원자적 업데이트로 동시 충돌 방지) ──
    if (action === "bid" || action === "allin") {
      const { leaderIdx, amount, playerIdx } = body;
      const auction = await Auction.findById(id);
      if (!auction || auction.status !== "진행중") return NextResponse.json({ success: false, message: "진행 중인 경매가 아닙니다." }, { status: 400 });
      // 🔒 남의 리더 이름으로 입찰하지 못하게
      if (auction.leaders[leaderIdx] && !isLeaderSelf(auction.leaders[leaderIdx])) {
        return NextResponse.json({ success: false, message: "본인 리더로만 입찰할 수 있습니다." }, { status: 403 });
      }
      if (auction.current.playerIdx !== playerIdx) return NextResponse.json({ success: false, message: "경매 대상이 변경되었습니다." }, { status: 409 });

      // 📌 인벤토리 초과 소지 중에는 입찰 불가 — 먼저 배정해 칸을 비워야 한다
      {
        const S0 = auction.settings;
        const me = auction.leaders[leaderIdx];
        if (me && S0.assignMode === "inventory" && invOver(S0, me)) {
          return NextResponse.json({
            success: false,
            message: `인벤토리가 가득 찼습니다. (${me.inventory.length}/${invCapacityOf(S0, me)}) 선수를 배정해 칸을 비운 뒤 입찰할 수 있습니다.`,
          }, { status: 403 });
        }
      }
      // 전략 타임 중 입찰 불가
      if (auction.strategyUntil && Date.now() < new Date(auction.strategyUntil).getTime()) {
        return NextResponse.json({ success: false, message: "전략 타임 중에는 입찰할 수 없습니다." }, { status: 403 });
      }
      // 스카우터 타임 중 입찰 불가
      if (auction.current.scoutUntil && Date.now() < new Date(auction.current.scoutUntil).getTime()) {
        return NextResponse.json({ success: false, message: "스카우터 타임 중에는 입찰할 수 없습니다." }, { status: 403 });
      }
      // 카운트다운 종료 후 입찰 차단
      if (auction.current.endsAt && Date.now() > new Date(auction.current.endsAt).getTime()) {
        return NextResponse.json({ success: false, message: "카운트다운이 종료되어 입찰할 수 없습니다." }, { status: 403 });
      }

      const leader = auction.leaders[leaderIdx];
      const player = auction.players[playerIdx];
      if (!leader || !player) return NextResponse.json({ success: false }, { status: 400 });

      const p1Role = phase1RoleOf(auction.settings); // 선경매 포지션
      const invMode = auction.settings.assignMode === "inventory"; // 인벤토리 모드
      if (p1Role && player.phase === 1 && auction.phase === 1 && leader.position === p1Role) {
        return NextResponse.json({ success: false, message: `${p1Role} 포지션 리더는 1페이즈 경매에 참가할 수 없습니다.` }, { status: 403 });
      }
      // 1페이즈에선 선경매 슬롯이 이미 찬 리더 입찰 불가 (인벤토리 모드는 배정을 나중에 하므로 총원으로 판정)
      if (!invMode && p1Role && auction.phase === 1 && slotCount(leader, p1Role) >= slotLimitOf(auction.settings, p1Role)) {
        return NextResponse.json({ success: false, message: `${p1Role} 슬롯이 이미 채워져 1페이즈에 입찰할 수 없습니다.` }, { status: 403 });
      }
      // 총원(로스터 + 인벤토리) 기준 잔여 슬롯
      const emptySlots = totalSlots(auction.settings) - (leader.roster.length + (leader.inventory?.length || 0));
      if (emptySlots <= 0) {
        return NextResponse.json({ success: false, message: "모든 슬롯이 채워져 더 이상 입찰할 수 없습니다." }, { status: 403 });
      }

      let bidAmount = Number(amount);
      if (action === "allin") {
        const reserve = (emptySlots - 1) * auction.settings.basePrice;
        bidAmount = leader.points - reserve;
        if (bidAmount <= auction.current.price) {
          return NextResponse.json({ success: false, message: "올인 가능 금액이 현재가보다 낮습니다." }, { status: 400 });
        }
      } else {
        if (!bidAmount || bidAmount <= auction.current.price) {
          return NextResponse.json({ success: false, message: "현재가보다 높은 금액을 입찰해주세요." }, { status: 400 });
        }
        if (bidAmount - auction.current.price < auction.settings.minIncrement && auction.current.leaderIdx !== null) {
          return NextResponse.json({ success: false, message: `최소 입찰 단위는 ${auction.settings.minIncrement.toLocaleString()} Point 입니다.` }, { status: 400 });
        }
      }
      if (bidAmount > leader.points) {
        return NextResponse.json({ success: false, message: "보유 Point가 부족합니다." }, { status: 400 });
      }

      const endsAt = new Date(Date.now() + auction.settings.timerSeconds * 1000);
      const updated = await Auction.findOneAndUpdate(
        { _id: id, "current.playerIdx": playerIdx, "current.price": { $lt: bidAmount } },
        {
          $set: { "current.price": bidAmount, "current.leaderIdx": leaderIdx, "current.endsAt": endsAt, "current.isAllin": action === "allin" },
          $push: { log: { $each: [{ t: new Date(), msg: `${leader.name} ${action === "allin" ? "올인" : "입찰"} ${bidAmount.toLocaleString()} Point` }], $slice: -100 } },
        },
        { new: true }
      );
      if (!updated) return NextResponse.json({ success: false, message: "먼저 들어온 더 높은 입찰이 있습니다." }, { status: 409 });

      sysChat(id, `${leader.name}님이 [${player.isAllPos ? "올 포지션 선수" : player.alias}] ${action === "allin" ? "올인" : "입찰"} — ${bidAmount.toLocaleString()} Point`);
      return NextResponse.json({ success: true });
    }

    // ── 이하 액션은 문서 로드 후 저장 ──
    const auction = await Auction.findById(id);
    if (!auction) return NextResponse.json({ success: false }, { status: 404 });
    const S = auction.settings;

    // 🔒 리더 조작은 실제 대상 리더 본인만 — byLeaderIdx 는 클라이언트 값이라 빼고 보내도 진행자로 통하지 않게 대상 리더로 확인한다
    {
      const byBodyLeader = ["scout", "scout:owned", "leader:ready", "leader:setPos", "assign:place", "overflow:toInventory", "leader:invPlus", "overflow:leaderPos", "host:posSwap"];
      const targetIdx = byBodyLeader.includes(action) ? body.leaderIdx
        : action === "assignSlot" ? auction.pendingAssign?.leaderIdx
        : action === "moveSlot" ? auction.pendingOverflow?.leaderIdx
        : undefined;
      const target = targetIdx !== null && targetIdx !== undefined ? auction.leaders[targetIdx] : null;
      if (target && !isLeaderSelf(target)) {
        return NextResponse.json({ success: false, message: "본인 팀만 조작할 수 있습니다." }, { status: 403 });
      }
    }

    switch (action) {
      // 스카우터: 호명된 현재 선수에 대해서만 사용 가능
      case "scout": {
        const { leaderIdx, playerIdx } = body;
        const leader = auction.leaders[leaderIdx];
        const player = auction.players[playerIdx];
        if (!leader || !player) return NextResponse.json({ success: false }, { status: 400 });
        if (auction.current.playerIdx !== playerIdx) {
          return NextResponse.json({ success: false, message: "호명된 선수에게만 스카우터를 사용할 수 있습니다." }, { status: 403 });
        }
        if (player.scoutedBy.includes(leaderIdx)) return NextResponse.json({ success: false, message: "이미 스카우트한 선수입니다." }, { status: 409 });
        // 📌 2026-11-28 운영자 「0초 되면 스카우터 못 쓰게 해」 — 입찰과 같은 기준(카운트다운이 끝나면 막는다)
        if (auction.current.endsAt && Date.now() > new Date(auction.current.endsAt).getTime()) {
          return NextResponse.json({ success: false, message: "시간이 끝나 스카우터를 사용할 수 없습니다." }, { status: 403 });
        }
        // 📌 황금카드(올 포지션)도 스카우터 사용 가능 — 전용 가격, 모스트만 공개
        const cost = player.isAllPos ? (S.goldenScoutCost ?? 4000) : S.scoutCost;
        if (leader.points < cost) return NextResponse.json({ success: false, message: "보유 Point가 부족합니다." }, { status: 400 });
        leader.points -= cost;
        player.scoutedBy.push(leaderIdx);
        // 🔒 스카우터 사용은 공개 로그에 남기지 않음 (누가 누구를 봤는지 노출 방지)
        await auction.save();
        // 🔒 공개 정보는 이 응답으로만 전달 (다른 리더에게는 폴링에서도 가려짐)
        return NextResponse.json({
          success: true,
          cost,
          reveal: { mainPos: player.mainPos || "", subPos: player.subPos || "", mostChampions: player.mostChampions || [] },
        });
      }

      // 리더: 이미 낙찰받은 선수에게 뒤늦게 스카우터를 쓴다.
      // 경매 중에 안 본 대가로 값이 더 비싸다. 내가 가진 선수(인벤토리·로스터)에게만 가능.
      case "scout:owned": {
        const { leaderIdx, playerIdx } = body;
        const leader = auction.leaders[leaderIdx];
        const player = auction.players[playerIdx];
        if (!leader || !player) return NextResponse.json({ success: false }, { status: 400 });
        const owns =
          (leader.inventory || []).some((c) => c.playerIdx === playerIdx) ||
          (leader.roster || []).some((r) => r.playerIdx === playerIdx);
        if (!owns) return NextResponse.json({ success: false, message: "보유한 선수에게만 사용할 수 있습니다." }, { status: 403 });
        if (player.scoutedBy.includes(leaderIdx)) return NextResponse.json({ success: false, message: "이미 스카우트한 선수입니다." }, { status: 409 });
        // 황금카드는 공개할 모스트가 없으면 볼 것이 없다
        if (player.isAllPos && !player.hasMost) {
          return NextResponse.json({ success: false, message: "공개할 정보가 없는 선수입니다." }, { status: 400 });
        }
        // 황금카드는 경매 중과 마찬가지로 전용 가격
        const cost = player.isAllPos ? (S.ownedGoldenScoutCost ?? 4900) : (S.ownedScoutCost ?? 2900);
        if (leader.points < cost) return NextResponse.json({ success: false, message: "보유 Point가 부족합니다." }, { status: 400 });
        leader.points -= cost;
        player.scoutedBy.push(leaderIdx);
        // 🔒 경매 중 스카우터와 마찬가지로 공개 로그·공지에 남기지 않는다
        await auction.save();
        return NextResponse.json({
          success: true,
          cost,
          reveal: { mainPos: player.mainPos || "", subPos: player.subPos || "", mostChampions: player.mostChampions || [] },
        });
      }

      // 리더: 준비 완료 토글
      case "leader:ready": {
        const { leaderIdx, ready } = body;
        const leader = auction.leaders[leaderIdx];
        if (!leader) return NextResponse.json({ success: false }, { status: 400 });
        const wasReady = !!leader.ready;
        if (wasReady === !!ready) return NextResponse.json({ success: true }); // 상태 변화 없으면 공지·로그 생략(연타 도배 방지)
        leader.ready = !!ready;
        addLog(auction, `${leader.name} ${ready ? "준비 완료" : "준비 해제"}`);
        await auction.save();
        sysChat(id, `${leader.name} 리더가 ${ready ? "준비를 완료했습니다." : "준비를 해제했습니다."}`);
        return NextResponse.json({ success: true });
      }

      // 리더: 본인 포지션 직접 선택.
      //  · 최초 선택은 자유, 이후 변경은 팀당 단 한 번
      //  · "올 포지션" 은 진행자만 지정할 수 있다 (host:setLeaderPos)
      case "leader:setPos": {
        const { leaderIdx, position } = body;
        const leader = auction.leaders[leaderIdx];
        if (position === ALLPOS) {
          return NextResponse.json({ success: false, message: "올 포지션은 진행자만 지정할 수 있습니다." }, { status: 403 });
        }
        if (!leader || !roleNames(S).includes(position)) return NextResponse.json({ success: false }, { status: 400 });

        // 남의 리더 자리를 대신 고르지 못하게 — ID가 등록된 리더는 본인(또는 진행자)만
        if (leader.discordId && leader.discordId !== myId && !asAdmin) {
          return NextResponse.json({ success: false, message: "본인 리더만 선택할 수 있습니다." }, { status: 403 });
        }
        // 📌 최초 선택은 자유, 그 뒤 변경은 팀당 단 한 번.
        //    "올 포지션" 은 아직 자리를 정하지 않은 상태에 가까우므로, 거기서 실제 슬롯으로
        //    들어가는 것은 변경으로 세지 않는다. (진행자는 이 제한을 받지 않는다)
        const before = leader.position;
        const isChange = !!before && before !== ALLPOS;
        if (before === position) {
          return NextResponse.json({ success: false, message: "이미 해당 포지션입니다." }, { status: 400 });
        }
        if (isChange && leader.selfPosChanged) {
          return NextResponse.json({ success: false, message: "포지션 변경은 한 번만 가능합니다. 추가 변경은 진행자에게 요청해 주세요." }, { status: 409 });
        }

        // 📌 올 포지션 리더 카드는 황금카드와 동일하게 동작한다 — 이미 찬 슬롯에도 들어가고,
        //    밀려나는 기존 선수는 보유 선수(인벤토리)로 돌아간다.
        const fromAll = before === ALLPOS;
        const selfIdx = leader.roster.findIndex((r) => r.playerIdx === -1);
        const occupied = leader.roster.filter((r, i) => r.slot === position && i !== selfIdx).length;
        const isFull = occupied >= slotLimitOf(S, position);
        if (isFull && !fromAll) {
          return NextResponse.json({ success: false, message: `${position} 슬롯이 이미 가득 찼습니다.` }, { status: 400 });
        }
        if (selfIdx >= 0) { leader.roster[selfIdx].slot = position; leader.roster[selfIdx].golden = fromAll; }
        else leader.roster.push({ playerIdx: -1, slot: position, price: 0, golden: fromAll });
        leader.position = position;
        if (isChange) leader.selfPosChanged = true;

        if (isFull && fromAll) {
          const cands = leader.roster
            .map((r, ri) => ({ r, ri }))
            .filter(({ r }) => r.slot === position && !r.golden && r.playerIdx !== -1);
          if (cands.length === 1) {
            const { r: out, ri: outIdx } = cands[0];
            leader.inventory.push({ playerIdx: out.playerIdx, price: out.price, golden: false });
            leader.roster.splice(outIdx, 1);
            auction.pendingOverflow = { leaderIdx: null, slot: null };
            const outName = auction.players[out.playerIdx]?.alias;
            addLog(auction, `${leader.name} 리더(올 포지션) → [${position}] 초과 배정 — ${outName} 자동으로 보유 선수 복귀`);
            await auction.save();
            sysChat(id, `${leader.name} 리더이 [${position}] 슬롯에 들어가 ${outName} 선수가 보유 선수로 돌아갔습니다.`);
            return NextResponse.json({ success: true, autoEjected: outName });
          }
          auction.pendingOverflow = { leaderIdx, slot: position };
          addLog(auction, `${leader.name} 리더(올 포지션) → [${position}] 초과 배정 — 기존 선수 이동 필요`);
          await auction.save();
          sysChat(id, `${leader.name} 리더이 [${position}] 슬롯에 배정되었습니다. ${leader.name} 리더는 내보낼 선수 한 명을 선택해주세요.`);
          return NextResponse.json({ success: true, overflow: true });
        }

        addLog(auction, isChange ? `${leader.name} 리더 포지션 변경 [${before} → ${position}] (1회 소진)` : `${leader.name} 리더 포지션 선택 → ${position}`);
        await auction.save();
        sysChat(id, isChange
          ? `${leader.name} 리더가 포지션을 [${before}] 에서 [${position}] 으로 변경했습니다.`
          : `${leader.name} 리더가 포지션을 [${position}]으로 선택했습니다.`);
        return NextResponse.json({ success: true });
      }

      // 개최자: 경매 제목 수정
      case "host:title": {
        if (!isAdmin) return NextResponse.json({ success: false, message: "권한이 없습니다." }, { status: 403 });
        const title = String(body.title || "").trim().slice(0, 60);
        if (!title) return NextResponse.json({ success: false, message: "제목을 입력해 주세요." }, { status: 400 });
        if (title === auction.title) return NextResponse.json({ success: true, title });

        const before = auction.title;
        auction.title = title;
        addLog(auction, `제목 변경: ${before} → ${title}`);
        await auction.save();
        sysChat(id, `경매 제목이 [${title}]으로 변경되었습니다.`);
        return NextResponse.json({ success: true, title });
      }

      case "host:start": {
        const notReady = auction.leaders.filter((l) => !l.ready);
        if (notReady.length > 0 && !body.force) {
          return NextResponse.json({ success: false, message: `아직 준비하지 않은 리더가 있습니다: ${notReady.map((l) => l.name).join(", ")}`, notReady: true }, { status: 409 });
        }
        auction.status = "진행중";
        addLog(auction, "경매 시작");
        // 개최 때 포지션을 비워 둔 리더는 각자 화면에서 직접 고르게 한다
        const noPos = auction.leaders.filter((l) => !l.position).map((l) => l.name);
        await auction.save();
        sysChat(id, "경매가 시작되었습니다.");
        if (noPos.length > 0) sysChat(id, `${noPos.join(", ")} 리더는 화면에 뜬 창에서 포지션을 선택해 주세요.`);
        return NextResponse.json({ success: true, noPos });
      }

      case "host:end":
        auction.status = "종료";
        auction.current = { playerIdx: null, price: 0, leaderIdx: null, endsAt: null, scoutUntil: null, isAllin: false };
        auction.strategyUntil = null;
        addLog(auction, "경매 종료");
        await auction.save();
        sysChat(id, "모든 경매가 종료되었습니다.");
        return NextResponse.json({ success: true });

      // 개최자: 페이즈 시작 선언
      case "host:phase": {
        const { phase } = body;
        auction.phase = phase;
        if (phase === 2) {
          // 1페이즈에서 낙찰되지 못한 선수들은 자연스럽게 2페이즈로 편입
          auction.players.forEach((p) => {
            if (p.phase === 1 && (p.status === "유찰" || p.status === "경매중")) p.status = "대기";
          });
          auction.current = { playerIdx: null, price: 0, leaderIdx: null, endsAt: null, scoutUntil: null, isAllin: false };
        }
        addLog(auction, `${phase}페이즈 시작`);
        await auction.save();
        const p1r = phase1RoleOf(auction.settings);
        sysChat(id, phase === 1 ? `1페이즈 경매가 시작됩니다.${p1r ? ` ${p1r} 가능 선수들이 경매에 투입됩니다.` : ""}` : "2페이즈 경매가 시작됩니다.");
        return NextResponse.json({ success: true });
      }

      // 개최자: 진행 중 입찰 타이머 조절 (초 단위 가감 · 남은 시간 즉시 반영)
      case "host:timer": {
        const { delta } = body;
        if (auction.current.playerIdx === null) {
          return NextResponse.json({ success: false, message: "진행 중인 경매가 없습니다." }, { status: 400 });
        }
        if (!auction.current.endsAt) {
          return NextResponse.json({ success: false, message: "아직 입찰이 없어 타이머가 시작되지 않았습니다." }, { status: 400 });
        }
        const base = new Date(auction.current.endsAt).getTime();
        const next = Math.max(Date.now() + 1000, base + Number(delta || 0) * 1000); // 최소 1초는 남김
        auction.current.endsAt = new Date(next);
        const left = Math.ceil((next - Date.now()) / 1000);
        addLog(auction, `진행자 타이머 조절 (${Number(delta) > 0 ? "+" : ""}${Number(delta)}초 · 남은 ${left}초)`);
        await auction.save();
        sysChat(id, `진행자가 입찰 시간을 조절했습니다. 남은 시간 ${left}초`);
        return NextResponse.json({ success: true, left });
      }

      // 개최자: 선수 호명
      case "host:call": {
        const { playerIdx } = body;
        const player = auction.players[playerIdx];
        if (!player || player.status === "낙찰") return NextResponse.json({ success: false }, { status: 400 });
        if (auction.pendingAssign?.playerIdx !== null && auction.pendingAssign?.playerIdx !== undefined) {
          return NextResponse.json({ success: false, message: "이전 낙찰 선수의 슬롯 배정이 완료되지 않았습니다." }, { status: 409 });
        }
        if (auction.pendingOverflow?.leaderIdx !== null && auction.pendingOverflow?.leaderIdx !== undefined) {
          return NextResponse.json({ success: false, message: "황금카드 초과 배정 정리가 완료되지 않았습니다." }, { status: 409 });
        }
        if (auction.phase === 1 && phase1RoleOf(auction.settings) && player.phase !== 1) {
          const p1r = phase1RoleOf(auction.settings);
          return NextResponse.json({ success: false, message: `1페이즈에는 ${p1r} 가능 선수만 호명할 수 있습니다.` }, { status: 403 });
        }
        if (auction.phase === 0) {
          return NextResponse.json({ success: false, message: "먼저 페이즈를 시작해주세요." }, { status: 403 });
        }

        const base = player.isAllPos ? S.goldenBasePrice : S.basePrice;
        auction.players.forEach((p) => { if (p.status === "경매중") p.status = "대기"; });
        player.status = "경매중";
        // 스카우터 타임 — 황금카드는 소환 연출(약 4.2초)이 끝난 뒤부터 시간이 흐르도록 보정
        const GOLDEN_FX_MS = 4200;
        const scoutSec = S.scoutSeconds || 7;
        const scoutUntil = new Date(Date.now() + (player.isAllPos ? GOLDEN_FX_MS : 0) + scoutSec * 1000);
        auction.current = { playerIdx, price: base - 1, leaderIdx: null, endsAt: null, scoutUntil, isAllin: false };
        auction.reveal = { playerIdx: null };
        addLog(auction, `${player.isAllPos ? "올 포지션 선수" : player.alias} 호명 (시작가 ${base.toLocaleString()} Point)`);
        await auction.save();
        sysChat(id, `${player.isAllPos ? "[올 포지션 선수]" : player.alias} 경매가 시작되었습니다. 시작가 ${base.toLocaleString()} Point · 스카우터 타임 ${scoutSec}초`);
        return NextResponse.json({ success: true });
      }

      // 개최자: 낙찰 확정
      case "host:sold": {
        const { playerIdx, price, leaderIdx } = auction.current;
        if (playerIdx === null || leaderIdx === null) return NextResponse.json({ success: false, message: "입찰자가 없습니다." }, { status: 400 });
        const player = auction.players[playerIdx];
        const leader = auction.leaders[leaderIdx];

        // 📌 인벤토리 모드: 슬롯 배정 없이 리더 인벤토리에 카드로 보관 (나중에 배정)
        if (S.assignMode === "inventory") {
          leader.points -= price;
          leader.inventory.push({ playerIdx, price, golden: !!player.isAllPos });
          player.status = "낙찰";
          player.soldTo = leaderIdx;
          player.soldPrice = price;
          auction.current = { playerIdx: null, price: 0, leaderIdx: null, endsAt: null, scoutUntil: null, isAllin: false };
          addLog(auction, `${player.isAllPos ? "올 포지션 선수" : player.alias} → ${leader.name} 인벤토리 (${price.toLocaleString()} Point)`);
          // ⚠️ 로그는 save 전에 쌓아야 저장된다
          const over = invOver(S, leader);
          if (over) addLog(auction, `${leader.name} 인벤토리 초과 (${leader.inventory.length}/${invCapacityOf(S, leader)}) — 배정 전까지 입찰 불가`);
          await auction.save();
          sysChat(id, `낙찰. ${player.isAllPos ? "올 포지션 선수" : player.alias} 선수가 ${leader.name} 팀 인벤토리에 담겼습니다. (${price.toLocaleString()} Point)`);
          if (over) sysChat(id, `${leader.name} 팀의 인벤토리가 가득 찼습니다. (${leader.inventory.length}/${invCapacityOf(S, leader)}) 선수를 배정해야 다음 입찰이 가능합니다.`);
          return NextResponse.json({ success: true });
        }

        // 1페이즈: 선경매 포지션 슬롯 자동 배정 (리더 선택 없음)
        const p1Slot = phase1RoleOf(S);
        if (auction.phase === 1 && p1Slot) {
          if (slotCount(leader, p1Slot) >= slotLimitOf(S, p1Slot)) {
            return NextResponse.json({ success: false, message: `해당 팀의 ${p1Slot} 슬롯이 가득 찼습니다.` }, { status: 400 });
          }
          leader.points -= price;
          leader.roster.push({ playerIdx, slot: p1Slot, price, golden: false });
          player.status = "낙찰";
          player.soldTo = leaderIdx;
          player.soldPrice = price;
          auction.current = { playerIdx: null, price: 0, leaderIdx: null, endsAt: null, scoutUntil: null, isAllin: false };
          addLog(auction, `${player.alias} → ${leader.name} [${p1Slot}] 낙찰 (${price.toLocaleString()} Point)`);
          await auction.save();
          sysChat(id, `낙찰. ${player.alias} 선수가 ${leader.name} 팀 [${p1Slot}] 슬롯에 배정되었습니다. (${price.toLocaleString()} Point)`);
          return NextResponse.json({ success: true });
        }

        player.status = "배정중";
        auction.pendingAssign = { playerIdx, leaderIdx, price };
        auction.current = { playerIdx: null, price: 0, leaderIdx: null, endsAt: null, scoutUntil: null, isAllin: false };
        addLog(auction, `${player.alias} 낙찰 — ${leader.name} 슬롯 배정 대기`);
        await auction.save();
        sysChat(id, `낙찰. ${player.isAllPos ? "올 포지션 선수" : player.alias} — ${leader.name} 리더가 슬롯을 배정하고 있습니다. (${price.toLocaleString()} Point)`);
        return NextResponse.json({ success: true });
      }

      // 인벤토리 모드: 인벤토리 카드를 슬롯에 배정
      case "assign:place": {
        const { leaderIdx, invIdx, slot, byLeaderIdx } = body;
        const leader = auction.leaders[leaderIdx];
        if (!leader) return NextResponse.json({ success: false }, { status: 400 });
        if (byLeaderIdx !== null && byLeaderIdx !== undefined && byLeaderIdx !== leaderIdx) {
          return NextResponse.json({ success: false, message: "본인 팀만 배정할 수 있습니다." }, { status: 403 });
        }
        if (!roleNames(S).includes(slot)) return NextResponse.json({ success: false, message: "잘못된 포지션입니다." }, { status: 400 });
        const card = leader.inventory?.[invIdx];
        if (!card) return NextResponse.json({ success: false, message: "인벤토리 카드가 없습니다." }, { status: 400 });
        if (auction.pendingOverflow?.leaderIdx !== null && auction.pendingOverflow?.leaderIdx !== undefined) {
          return NextResponse.json({ success: false, message: "초과 배정 정리가 완료되지 않았습니다." }, { status: 409 });
        }
        const isFull = slotCount(leader, slot) >= slotLimitOf(S, slot);
        // 📌 황금카드(올 포지션)는 이미 찬 슬롯에도 배정 가능 → 기존 선수를 다른 슬롯으로 옮겨야 함
        if (isFull && !card.golden) {
          return NextResponse.json({ success: false, message: `${slot} 슬롯이 가득 찼습니다.` }, { status: 400 });
        }
        leader.roster.push({ playerIdx: card.playerIdx, slot, price: card.price, golden: card.golden });
        leader.inventory.splice(invIdx, 1);
        const pl = auction.players[card.playerIdx];
        const nm = card.golden && !pl?.revealed ? "올 포지션 선수" : pl?.alias;
        if (isFull && card.golden) {
          // 📌 밀려나는 선수는 자동으로 보유 선수(인벤토리)로 되돌린다 — 리더가 원하는 포지션에 다시 배정
          //   · 후보가 둘 이상이면 누구를 뺄지 서버가 정할 수 없으므로 기존처럼 리더가 직접 고른다
          const cands = leader.roster
            .map((r, ri) => ({ r, ri }))
            .filter(({ r }) => r.slot === slot && !r.golden && r.playerIdx !== -1);
          if (cands.length === 1) {
            const { r: out, ri: outIdx } = cands[0];
            leader.inventory.push({ playerIdx: out.playerIdx, price: out.price, golden: false });
            leader.roster.splice(outIdx, 1);
            auction.pendingOverflow = { leaderIdx: null, slot: null };
            const outName = auction.players[out.playerIdx]?.alias;
            addLog(auction, `${nm} → ${leader.name} [${slot}] 초과 배정 — ${outName} 자동으로 보유 선수 복귀`);
            await auction.save();
            sysChat(id, `올 포지션 선수가 ${leader.name} 팀 [${slot}] 슬롯에 배정되어 ${outName} 선수가 보유 선수로 돌아갔습니다.`);
            return NextResponse.json({ success: true, autoEjected: outName });
          }
          auction.pendingOverflow = { leaderIdx, slot };
          addLog(auction, `${nm} → ${leader.name} [${slot}] 초과 배정 — 기존 선수 이동 필요`);
          await auction.save();
          sysChat(id, `올 포지션 선수가 ${leader.name} 팀 [${slot}] 슬롯에 배정되었습니다. ${leader.name} 리더는 내보낼 선수 한 명을 선택해주세요.`);
          return NextResponse.json({ success: true, overflow: true });
        }
        addLog(auction, `${nm} → ${leader.name} [${slot}] 배정`);
        await auction.save();
        return NextResponse.json({ success: true });
      }

      // 인벤토리 모드: 황금카드 초과 배정 정리 — 밀려난 선수를 보유 선수(인벤토리)로 되돌림
      case "overflow:toInventory": {
        const { leaderIdx, rosterIdx, byLeaderIdx } = body;
        const leader = auction.leaders[leaderIdx];
        if (!leader) return NextResponse.json({ success: false }, { status: 400 });
        if (byLeaderIdx !== null && byLeaderIdx !== undefined && byLeaderIdx !== leaderIdx) {
          return NextResponse.json({ success: false, message: "본인 팀만 정리할 수 있습니다." }, { status: 403 });
        }
        if (auction.pendingOverflow?.leaderIdx !== leaderIdx) {
          return NextResponse.json({ success: false, message: "정리할 초과 배정이 없습니다." }, { status: 400 });
        }
        const entry = leader.roster?.[rosterIdx];
        if (!entry) return NextResponse.json({ success: false, message: "대상을 찾을 수 없습니다." }, { status: 400 });
        if (entry.slot !== auction.pendingOverflow.slot) {
          return NextResponse.json({ success: false, message: "초과된 포지션의 선수만 옮길 수 있습니다." }, { status: 400 });
        }
        if (entry.golden) return NextResponse.json({ success: false, message: "올 포지션 선수는 옮길 수 없습니다." }, { status: 400 });
        if (entry.playerIdx === -1) return NextResponse.json({ success: false, message: "리더 본인 슬롯은 옮길 수 없습니다." }, { status: 400 });

        leader.inventory.push({ playerIdx: entry.playerIdx, price: entry.price, golden: false });
        leader.roster.splice(rosterIdx, 1);
        auction.pendingOverflow = { leaderIdx: null, slot: null };
        const mp = auction.players[entry.playerIdx];
        addLog(auction, `${mp?.alias} → ${leader.name} 인벤토리로 이동 (초과 배정 정리)`);
        await auction.save();
        sysChat(id, `${leader.name} 팀의 ${mp?.alias} 선수가 인벤토리로 돌아갔습니다. 다른 포지션에 다시 배정해주세요.`);
        return NextResponse.json({ success: true });
      }

      // 📌 인벤토리 플러스 — 용량을 한 칸 늘린다
      case "leader:invPlus": {
        const { leaderIdx, byLeaderIdx } = body;
        const leader = auction.leaders[leaderIdx];
        if (!leader) return NextResponse.json({ success: false }, { status: 400 });
        if (byLeaderIdx !== null && byLeaderIdx !== undefined && byLeaderIdx !== leaderIdx) {
          return NextResponse.json({ success: false, message: "본인 팀만 구매할 수 있습니다." }, { status: 403 });
        }
        if (auction.status !== "진행중") {
          return NextResponse.json({ success: false, message: "진행 중인 경매가 아닙니다." }, { status: 400 });
        }
        if (S.assignMode !== "inventory") {
          return NextResponse.json({ success: false, message: "인벤토리 방식이 아닙니다." }, { status: 400 });
        }
        // 인벤토리 플러스는 팀당 1회만 (포지션 체인지와 같은 규칙)
        if ((leader.invExtra || 0) >= 1) {
          return NextResponse.json({ success: false, message: "인벤토리 플러스는 팀당 한 번만 사용할 수 있습니다." }, { status: 400 });
        }
        const cost = S.invPlusCost ?? 5000;
        if (leader.points < cost) {
          return NextResponse.json({ success: false, message: `Point 가 부족합니다. (필요 ${cost.toLocaleString()} Point)` }, { status: 400 });
        }
        leader.points -= cost;
        leader.invExtra = (leader.invExtra || 0) + 1;
        const cap = invCapacityOf(S, leader);
        // 개인 구매라 전체 공지는 하지 않는다 (로그에만 남김)
        addLog(auction, `${leader.name} 인벤토리 플러스 구매 — 용량 ${cap}칸 (-${cost.toLocaleString()} Point)`);
        await auction.save();
        return NextResponse.json({ success: true, capacity: cap });
      }

      // 📌 초과 배정으로 밀려난 대상이 '리더 본인'인 경우 — 인벤토리로 보낼 수 없으므로 그 자리에서 포지션을 다시 지정
      case "overflow:leaderPos": {
        const { leaderIdx, position, byLeaderIdx } = body;
        const leader = auction.leaders[leaderIdx];
        if (!leader) return NextResponse.json({ success: false }, { status: 400 });
        if (byLeaderIdx !== null && byLeaderIdx !== undefined && byLeaderIdx !== leaderIdx) {
          return NextResponse.json({ success: false, message: "본인 팀만 지정할 수 있습니다." }, { status: 403 });
        }
        if (auction.pendingOverflow?.leaderIdx !== leaderIdx) {
          return NextResponse.json({ success: false, message: "정리할 초과 배정이 없습니다." }, { status: 400 });
        }
        if (!roleNames(S).includes(position)) return NextResponse.json({ success: false, message: "잘못된 포지션입니다." }, { status: 400 });
        const poSlot = auction.pendingOverflow.slot;
        if (position === poSlot) return NextResponse.json({ success: false, message: "다른 포지션을 선택해주세요." }, { status: 400 });
        const p1Slot3 = phase1RoleOf(S);
        if (p1Slot3 && position === p1Slot3) {
          return NextResponse.json({ success: false, message: `${p1Slot3} 슬롯으로는 이동할 수 없습니다.` }, { status: 400 });
        }
        const selfIdx = leader.roster.findIndex((r) => r.playerIdx === -1);
        if (selfIdx < 0) return NextResponse.json({ success: false, message: "리더 슬롯을 찾을 수 없습니다." }, { status: 400 });
        if (leader.roster[selfIdx].slot !== poSlot) {
          return NextResponse.json({ success: false, message: "초과된 포지션에 리더가 없습니다." }, { status: 400 });
        }
        if (slotCount(leader, position) >= slotLimitOf(S, position)) {
          return NextResponse.json({ success: false, message: `${position} 슬롯이 가득 찼습니다.` }, { status: 400 });
        }
        leader.roster[selfIdx].slot = position;
        leader.position = position;
        auction.pendingOverflow = { leaderIdx: null, slot: null };
        addLog(auction, `${leader.name} 리더 — 초과 배정으로 본인 포지션 [${poSlot} → ${position}] 재지정`);
        await auction.save();
        sysChat(id, `${leader.name} 리더가 본인 포지션을 [${position}]으로 다시 지정했습니다.`);
        return NextResponse.json({ success: true });
      }

      // ⚠️ 리더는 배정을 되돌릴 수 없음 (포지션 체인지 host:posSwap 으로만 조정)
      //    단, 진행자는 오배정 정정을 위해 슬롯 → 인벤토리 회수 가능
      case "host:unassign": {
        const { leaderIdx, rosterIdx } = body;
        const leader = auction.leaders[leaderIdx];
        if (!leader) return NextResponse.json({ success: false }, { status: 400 });
        const entry = leader.roster?.[rosterIdx];
        if (!entry) return NextResponse.json({ success: false, message: "대상을 찾을 수 없습니다." }, { status: 400 });
        if (entry.playerIdx === -1) return NextResponse.json({ success: false, message: "리더 본인 슬롯은 해제할 수 없습니다." }, { status: 400 });
        leader.inventory.push({ playerIdx: entry.playerIdx, price: entry.price, golden: entry.golden });
        leader.roster.splice(rosterIdx, 1);
        const un = auction.players[entry.playerIdx];
        addLog(auction, `[진행자] ${un?.isAllPos && !un?.revealed ? "올 포지션 선수" : un?.alias} 포지션 해제 → ${leader.name} 인벤토리`);
        await auction.save();
        sysChat(id, `진행자가 ${leader.name} 팀의 [${entry.slot}] 배정을 해제했습니다.`);
        return NextResponse.json({ success: true });
      }

      // 개최자: 팀원 배정 시간 부여 (인벤토리 모드)
      case "host:assignTime": {
        const { seconds } = body;
        auction.assignUntil = new Date(Date.now() + (Number(seconds) || 120) * 1000);
        addLog(auction, `팀원 배정 시간 ${Number(seconds) || 120}초 부여`);
        await auction.save();
        sysChat(id, "팀원 배정 시간이 부여되었습니다. 리더은 인벤토리 선수를 포지션에 배정해주세요.");
        return NextResponse.json({ success: true });
      }

      // 낙찰 리더(또는 진행자 대행): 슬롯 배정 확정
      case "assignSlot": {
        const { slot, byLeaderIdx } = body;
        const paPlayerIdx = auction.pendingAssign?.playerIdx;
        const paLeaderIdx = auction.pendingAssign?.leaderIdx;
        const paPrice = auction.pendingAssign?.price;
        if (paPlayerIdx === null || paPlayerIdx === undefined) {
          return NextResponse.json({ success: false, message: "배정 대기 중인 선수가 없습니다." }, { status: 400 });
        }
        if (byLeaderIdx !== null && byLeaderIdx !== undefined && byLeaderIdx !== paLeaderIdx) {
          return NextResponse.json({ success: false, message: "낙찰 리더만 슬롯을 배정할 수 있습니다." }, { status: 403 });
        }
        const player = auction.players[paPlayerIdx];
        const leader = auction.leaders[paLeaderIdx];

        const isFull = slotCount(leader, slot) >= slotLimitOf(S, slot);
        // 황금카드는 꽉 찬 슬롯에도 배정 가능 → 초과 정리 상태로 전환
        if (isFull && !player.isAllPos) {
          return NextResponse.json({ success: false, message: `${slot} 슬롯이 가득 찼습니다.` }, { status: 400 });
        }

        leader.points -= paPrice;
        leader.roster.push({ playerIdx: paPlayerIdx, slot, price: paPrice, golden: player.isAllPos });
        player.status = "낙찰";
        player.soldTo = paLeaderIdx;
        player.soldPrice = paPrice;
        auction.pendingAssign = { playerIdx: null, leaderIdx: null, price: null };

        if (isFull && player.isAllPos) {
          auction.pendingOverflow = { leaderIdx: paLeaderIdx, slot };
          addLog(auction, `올 포지션 선수 → ${leader.name} [${slot}] 초과 배정 — 기존 선수 이동 필요`);
          await auction.save();
          sysChat(id, `올 포지션 선수가 ${leader.name} 팀 [${slot}] 슬롯에 배정되었습니다. ${leader.name} 리더는 기존 선수 한 명을 다른 슬롯으로 이동해주세요.`);
          return NextResponse.json({ success: true, overflow: true });
        }

        addLog(auction, `${player.alias} → ${leader.name} [${slot}] 배정 완료 (${(paPrice || 0).toLocaleString()} Point)`);
        await auction.save();
        sysChat(id, `${player.alias} 선수가 ${leader.name} 팀 [${slot}] 슬롯에 배정되었습니다.`);
        return NextResponse.json({ success: true });
      }

      // 황금카드 초과 배정 정리: 기존 선수를 다른 슬롯으로 이동
      case "moveSlot": {
        const { rosterIdx, toSlot, byLeaderIdx } = body;
        const poLeaderIdx = auction.pendingOverflow?.leaderIdx;
        const poSlot = auction.pendingOverflow?.slot;
        if (poLeaderIdx === null || poLeaderIdx === undefined) {
          return NextResponse.json({ success: false, message: "이동이 필요한 상태가 아닙니다." }, { status: 400 });
        }
        if (byLeaderIdx !== null && byLeaderIdx !== undefined && byLeaderIdx !== poLeaderIdx) {
          return NextResponse.json({ success: false, message: "해당 리더만 이동할 수 있습니다." }, { status: 403 });
        }
        const leader = auction.leaders[poLeaderIdx];
        const entry = leader.roster[rosterIdx];
        if (!entry || entry.slot !== poSlot) {
          return NextResponse.json({ success: false, message: "초과된 슬롯의 선수를 선택해주세요." }, { status: 400 });
        }
        if (entry.golden) {
          return NextResponse.json({ success: false, message: "올 포지션 선수는 이동할 수 없습니다." }, { status: 400 });
        }
        if (toSlot === poSlot) return NextResponse.json({ success: false, message: "다른 슬롯을 선택해주세요." }, { status: 400 });
        // 선경매 포지션 슬롯으로의 이동은 금지 (1페이즈 확정 슬롯 보호)
        const p1Slot2 = phase1RoleOf(S);
        if (p1Slot2 && toSlot === p1Slot2) {
          return NextResponse.json({ success: false, message: `${p1Slot2} 슬롯으로는 이동할 수 없습니다.` }, { status: 400 });
        }
        if (slotCount(leader, toSlot) >= slotLimitOf(S, toSlot)) {
          return NextResponse.json({ success: false, message: `${toSlot} 슬롯이 가득 찼습니다.` }, { status: 400 });
        }
        const movedName = entry.playerIdx === -1 ? `${leader.name} (리더)` : auction.players[entry.playerIdx]?.alias;
        entry.slot = toSlot;
        auction.pendingOverflow = { leaderIdx: null, slot: null };
        addLog(auction, `${leader.name} 팀 — ${movedName} [${poSlot} → ${toSlot}] 이동`);
        await auction.save();
        sysChat(id, `${leader.name} 팀 — ${movedName} 선수가 [${toSlot}] 슬롯으로 이동했습니다.`);
        return NextResponse.json({ success: true });
      }

      // 개최자: 낙찰 선수 디스코드 프로필 공개
      case "host:reveal": {
        const { playerIdx } = body;
        const player = auction.players[playerIdx];
        if (!player || player.status !== "낙찰") return NextResponse.json({ success: false, message: "낙찰된 선수만 공개할 수 있습니다." }, { status: 400 });
        if (!player.discordId) return NextResponse.json({ success: false, message: "이 선수에 등록된 디스코드 ID가 없습니다." }, { status: 400 });
        player.revealed = true;
        auction.reveal = { playerIdx };
        const leader = auction.leaders[player.soldTo];
        addLog(auction, `${player.alias} 프로필 공개`);
        await auction.save();
        sysChat(id, `${player.alias} 선수의 정체가 공개되었습니다. (${leader?.name} 팀)`);
        return NextResponse.json({ success: true });
      }

      // 개최자: 전략 타임 시작/종료
      case "host:strategy": {
        const { seconds } = body;
        if (!seconds || seconds <= 0) {
          auction.strategyUntil = null;
          addLog(auction, "전략 타임 종료");
          await auction.save();
          sysChat(id, "전략 타임이 종료되었습니다. 경매를 재개합니다.");
        } else {
          auction.strategyUntil = new Date(Date.now() + seconds * 1000);
          addLog(auction, `전략 타임 ${Math.round(seconds / 60)}분 시작`);
          await auction.save();
          sysChat(id, `전략 타임이 시작되었습니다. (${Math.round(seconds / 60)}분) 리더와 팀원들은 전략을 논의해주세요.`);
        }
        return NextResponse.json({ success: true });
      }

      // 개최자: 리더 포인트 실시간 조정 (+/-)
      case "host:adjustPoints": {
        const { leaderIdx, delta } = body;
        const leader = auction.leaders[leaderIdx];
        if (!leader || !delta) return NextResponse.json({ success: false, message: "조정할 값이 없습니다." }, { status: 400 });
        leader.points = Math.max(0, leader.points + Number(delta));
        addLog(auction, `${leader.name} 포인트 ${delta > 0 ? "+" : ""}${Number(delta).toLocaleString()} 조정 (현재 ${leader.points.toLocaleString()})`);
        await auction.save();
        sysChat(id, `운영진이 ${leader.name} 리더의 포인트를 조정했습니다. (${delta > 0 ? "+" : ""}${Number(delta).toLocaleString()} Point)`);
        return NextResponse.json({ success: true });
      }

      // 개최자: 낙찰 취소 (환불 + 선수 대기 복귀) / 배정 대기 취소
      case "host:unsold": {
        const { playerIdx } = body;
        const player = auction.players[playerIdx];
        if (!player) return NextResponse.json({ success: false }, { status: 400 });

        // 배정 대기 중이면 대기로만 복귀 (포인트는 아직 차감 전)
        if (player.status === "배정중" && auction.pendingAssign?.playerIdx === playerIdx) {
          player.status = "대기";
          auction.pendingAssign = { playerIdx: null, leaderIdx: null, price: null };
          addLog(auction, `${player.alias} 낙찰 취소 (배정 전)`);
          await auction.save();
          sysChat(id, `운영진이 ${player.alias} 선수의 낙찰을 취소했습니다.`);
          return NextResponse.json({ success: true });
        }

        if (player.status !== "낙찰") return NextResponse.json({ success: false, message: "낙찰된 선수만 취소할 수 있습니다." }, { status: 400 });
        const leader = auction.leaders[player.soldTo];
        if (leader) {
          // ⚠️ 인벤토리 모드에서는 낙찰 카드가 슬롯이 아니라 인벤토리에 들어간다.
          //    roster 만 뒤지면 카드가 인벤토리에 그대로 남고 환불도 되지 않는다.
          const ri = leader.roster.findIndex((r) => r.playerIdx === playerIdx);
          const ci = (leader.inventory || []).findIndex((c) => c.playerIdx === playerIdx);
          if (ri >= 0) {
            leader.points += leader.roster[ri].price || 0; // 환불
            leader.roster.splice(ri, 1);
          } else if (ci >= 0) {
            leader.points += leader.inventory[ci].price || 0;
            leader.inventory.splice(ci, 1);
          } else {
            // 어느 쪽에서도 못 찾으면 낙찰가로 환불 (상태가 어긋나도 포인트는 돌려준다)
            leader.points += player.soldPrice || 0;
          }
          // 이 선수를 옮기려고 잡아둔 초과 배정 상태가 있으면 함께 푼다
          if (auction.pendingOverflow?.leaderIdx === player.soldTo) {
            auction.pendingOverflow = { leaderIdx: null, slot: null };
          }
        }
        player.status = "대기";
        player.soldTo = null;
        player.soldPrice = null;
        player.revealed = false;
        if (auction.reveal?.playerIdx === playerIdx) auction.reveal = { playerIdx: null };
        addLog(auction, `${player.alias} 낙찰 취소 — ${leader?.name || ""} 포인트 환불`);
        await auction.save();
        sysChat(id, `운영진이 ${player.alias} 선수의 낙찰을 취소했습니다. (포인트 환불 완료)`);
        return NextResponse.json({ success: true });
      }

      // 개최자: 인벤토리에 있는 카드를 직접 회수 (환불 + 선수 대기 복귀)
      //  낙찰 취소와 결과는 같지만, PLAYERS 를 찾지 않고 인벤토리에서 바로 지울 수 있다.
      case "host:invRemove": {
        if (!isAdmin) return NextResponse.json({ success: false, message: "권한이 없습니다." }, { status: 403 });
        const { leaderIdx, invIdx } = body;
        const leader = auction.leaders[leaderIdx];
        const card = leader?.inventory?.[invIdx];
        if (!leader || !card) return NextResponse.json({ success: false, message: "대상을 찾을 수 없습니다." }, { status: 400 });
        if (card.playerIdx === -1) {
          return NextResponse.json({ success: false, message: "리더 카드는 회수할 수 없습니다. 포지션 지정으로 처리하세요." }, { status: 400 });
        }
        leader.points += card.price || 0; // 환불
        leader.inventory.splice(invIdx, 1);
        const rp = auction.players[card.playerIdx];
        if (rp) {
          rp.status = "대기";
          rp.soldTo = null;
          rp.soldPrice = null;
          rp.revealed = false;
        }
        if (auction.reveal?.playerIdx === card.playerIdx) auction.reveal = { playerIdx: null };
        if (auction.pendingOverflow?.leaderIdx === leaderIdx) auction.pendingOverflow = { leaderIdx: null, slot: null };
        const rn = card.golden && !rp?.revealed ? "올 포지션 선수" : rp?.alias;
        addLog(auction, `[진행자] ${rn} 카드 회수 — ${leader.name} (${(card.price || 0).toLocaleString()} Point 환불)`);
        await auction.save();
        sysChat(id, `운영진이 ${leader.name} 팀의 ${rn} 카드를 회수했습니다. (포인트 환불 완료)`);
        return NextResponse.json({ success: true });
      }

      // 개최자: 리더 포지션 지정/변경 (본인 슬롯 배치)
      // 진행자는 준비중·진행중 어느 때나 리더 포지션을 고칠 수 있다 (1회 제한 없음).
      // "올 포지션" 으로 두면 슬롯을 비우고 리더 카드 상태가 된다.
      case "host:setLeaderPos": {
        const { leaderIdx, position } = body;
        const leader = auction.leaders[leaderIdx];
        const hIsAll = position === ALLPOS;
        if (!leader || !(hIsAll || roleNames(S).includes(position))) return NextResponse.json({ success: false }, { status: 400 });

        const selfIdx = leader.roster.findIndex((r) => r.playerIdx === -1);
        if (hIsAll) {
          if (selfIdx >= 0) leader.roster.splice(selfIdx, 1);
        } else {
          // 대상 슬롯 잔여 확인 (본인 기존 슬롯 제외)
          const occupied = leader.roster.filter((r, i) => r.slot === position && i !== selfIdx).length;
          if (occupied >= slotLimitOf(S, position)) {
            return NextResponse.json({ success: false, message: `${position} 슬롯이 이미 가득 찼습니다.` }, { status: 400 });
          }
          if (selfIdx >= 0) leader.roster[selfIdx].slot = position;
          else leader.roster.push({ playerIdx: -1, slot: position, price: 0, golden: false });
        }
        leader.position = position;
        addLog(auction, `${leader.name} 리더 포지션 → ${position}`);
        await auction.save();
        sysChat(id, `운영진이 ${leader.name} 리더의 포지션을 [${position}]으로 지정했습니다.`);
        return NextResponse.json({ success: true });
      }

      // 개최자: 유찰
      case "host:pass": {
        const { playerIdx } = auction.current;
        if (playerIdx === null) return NextResponse.json({ success: false }, { status: 400 });
        const player = auction.players[playerIdx];
        player.status = "유찰";
        auction.current = { playerIdx: null, price: 0, leaderIdx: null, endsAt: null, scoutUntil: null, isAllin: false };
        addLog(auction, `${player.alias} 유찰`);
        await auction.save();
        sysChat(id, `${player.alias} 선수가 유찰되었습니다.`);
        return NextResponse.json({ success: true });
      }

      // 개최자: 유찰 선수 강제 랜덤 배정
      case "host:assignPassed": {
        const passed = auction.players.map((p, i) => ({ p, i })).filter(({ p }) => p.status === "유찰");
        let assigned = 0;
        for (const { p, i } of passed.sort(() => Math.random() - 0.5)) {
          const candidates = auction.leaders
            .map((l, li) => ({ l, li }))
            .filter(({ l }) => l.roster.length < totalSlots(S))
            .sort((a, b) => a.l.points - b.l.points);
          if (candidates.length === 0) break;
          const { l, li } = candidates[0];
          const slots = roleNames(S).filter((name) => slotCount(l, name) < slotLimitOf(S, name));
          const fit = slots.find((s) => s === p.mainPos) || slots.find((s) => s === p.subPos) || slots[0];
          l.points -= S.basePrice;
          l.roster.push({ playerIdx: i, slot: fit, price: S.basePrice, golden: p.isAllPos });
          p.status = "낙찰";
          p.soldTo = li;
          p.soldPrice = S.basePrice;
          assigned++;
          addLog(auction, `유찰 배정: ${p.alias} → ${l.name} [${fit}]`);
        }
        await auction.save();
        sysChat(id, `유찰 선수 ${assigned}명이 랜덤 배정되었습니다.`);
        return NextResponse.json({ success: true, assigned });
      }

      // 포지션 체인지 — 경매 진행 중 리더가 유동적으로 1회 사용 (종료 후 불가)
      case "host:posSwap": {
        const { leaderIdx, a, b, byLeaderIdx } = body;
        const leader = auction.leaders[leaderIdx];
        if (!leader) return NextResponse.json({ success: false }, { status: 400 });
        if (auction.status === "종료") {
          return NextResponse.json({ success: false, message: "경매 종료 후에는 포지션 체인지를 사용할 수 없습니다." }, { status: 403 });
        }
        if (byLeaderIdx !== null && byLeaderIdx !== undefined && byLeaderIdx !== leaderIdx) {
          return NextResponse.json({ success: false, message: "본인 팀만 포지션 체인지를 사용할 수 있습니다." }, { status: 403 });
        }
        if (leader.positionChanged) return NextResponse.json({ success: false, message: "이미 포지션 체인지를 사용했습니다." }, { status: 409 });
        if (leader.points < S.posChangeCost) return NextResponse.json({ success: false, message: "보유 Point가 부족합니다." }, { status: 400 });
        const ra = leader.roster[a], rb = leader.roster[b];
        if (!ra || !rb) return NextResponse.json({ success: false }, { status: 400 });
        // 선경매 포지션 ↔ 타 포지션 교환 금지 (선경매 확정 슬롯 보호)
        const p1x = phase1RoleOf(S);
        if (p1x && (ra.slot === p1x) !== (rb.slot === p1x)) {
          return NextResponse.json({ success: false, message: `${p1x} 슬롯은 타 포지션과 교환할 수 없습니다.` }, { status: 400 });
        }
        // 같은 포지션끼리는 교환 의미가 없으므로 금지
        if (ra.slot === rb.slot) {
          return NextResponse.json({ success: false, message: "같은 포지션끼리는 변경할 수 없습니다." }, { status: 400 });
        }
        [ra.slot, rb.slot] = [rb.slot, ra.slot];
        leader.points -= S.posChangeCost;
        leader.positionChanged = true;
        addLog(auction, `${leader.name} 포지션 체인지 사용`);
        await auction.save();
        return NextResponse.json({ success: true });
      }

      default:
        return NextResponse.json({ success: false, message: "알 수 없는 액션" }, { status: 400 });
    }
  } catch (e) {
    return NextResponse.json({ success: false, message: e.message }, { status: 500 });
  }
}
