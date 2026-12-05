export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import { notLiveItemIds } from "@/lib/rewardGrant";
import { NODE_KEYS } from "@/lib/exploreWorld";
import { loadExploreConfig, writeExploreConfig, normalizeExploreConfig, exploreAdminState, exploreTestAction, kstDay } from "@/lib/explore";
import { weatherOf, nextDay } from "@/lib/explorePlanets";
import ExploreState from "@/models/ExploreState";

// 📌 현황(11/8 관리 화면 「현황」 탭) — 이번 회차 진행 문서를 읽어 행성마다 정박 · 오는 중 · 도착한 사람 · 탐사 수 · 조각 찾은 사람, 오늘 · 내일 날씨
async function statsOf(cfg) {
  const rows = await ExploreState.find({ run: cfg.run }, { at: 1, travel: 1, visited: 1, scanN: 1, frags: 1, stats: 1 }).lean();
  const per = Object.fromEntries(NODE_KEYS.map((k) => [k, { docked: 0, inbound: 0, visited: 0, scans: 0, frags: 0 }]));
  let traveling = 0, moves = 0, events = 0, scans = 0;
  for (const r of rows) {
    if (r.travel?.to && per[r.travel.to]) { traveling++; per[r.travel.to].inbound++; } else if (per[r.at]) per[r.at].docked++;
    for (const v of r.visited || []) if (per[v]) per[v].visited++;
    for (const [k, c] of Object.entries(r.scanN || {})) if (per[k]) per[k].scans += Number(c) || 0;
    for (const k of r.frags || []) if (per[k]) per[k].frags++;
    moves += Number(r.stats?.moves) || 0;
    events += Number(r.stats?.events) || 0;
    scans += Number(r.stats?.scans) || 0;
  }
  const today = kstDay();
  return { players: rows.length, traveling, moves, events, scans, per, today: weatherOf(today, cfg), tomorrow: weatherOf(nextDay(today), cfg), day: today };
}

// 📌 항해 설정(관리자) — Setting key "explore". 이벤트 패스 · 친구 초대 설정과 같은 규칙:
//    · 판정은 서버(requireAdmin) · 온 칸만 덮어쓴다 · 저장이 바로 실사이트에 뜬다
//    · 켜기(켜진 채 저장 포함)는 도착 기록 보상 아이템이 전부 실사이트에 있을 때만 — 지급은 실사이트 Item 만 하기 때문
//    GET → { ok, cfg, events, players, test, nodes, stats } · PUT body { enabled?, run?, startsAt?, endsAt?, fuel?, pointWeekly?, first?, records?, mastery?, frags?, planets?, weather?, routes? } → GET 과 같은 본문
//    POST body { test: "reset" | "fill" } — 관리자 본인 연습 진행만 처음으로 · 연료 채우기
const fail = (status, error) => NextResponse.json({ ok: false, error }, { status });
async function relay(res) {
  let j = {};
  try {
    j = await res.clone().json();
  } catch {}
  return fail(res.status, j?.error || j?.message || "권한이 없습니다.");
}

export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return relay(auth.deny);
    await connectToDatabase();
    const cfg = await loadExploreConfig({ fresh: true });
    return NextResponse.json({ ok: true, ...(await exploreAdminState(auth.userId)), stats: await statsOf(cfg) });
  } catch (e) {
    console.error("항해 설정 조회 오류:", e);
    return fail(500, "조회 중 오류가 발생했습니다.");
  }
}

export async function PUT(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return relay(auth.deny);
    await connectToDatabase();
    const b = await request.json().catch(() => ({}));
    const cur = await loadExploreConfig({ fresh: true });
    const next = { ...cur };
    for (const k of ["enabled", "run", "startsAt", "endsAt", "pointWeekly"]) if (b?.[k] !== undefined) next[k] = b[k];
    if (b?.fuel !== undefined) next.fuel = { ...cur.fuel, ...b.fuel };
    if (b?.landing !== undefined) next.landing = { ...cur.landing, ...b.landing };
    if (b?.travel !== undefined) next.travel = { ...cur.travel, ...b.travel };
    if (b?.rescan !== undefined) next.rescan = { ...cur.rescan, ...b.rescan };
    // 11/15 기체 효과 { silverTravel(은빛 날개 항행 시간 −%), shadowXp(그림자 날개 탐사 XP +%) }
    if (b?.craft !== undefined) next.craft = { ...cur.craft, ...b.craft };
    // 11/15 보스 「문지기」 { fuel, dailyTries, minStageSec, rewards, trueRewards } · 개기일식 { start, end, coronaMax }
    if (b?.boss !== undefined) next.boss = { ...cur.boss, ...b.boss };
    if (b?.eclipse !== undefined) next.eclipse = { ...cur.eclipse, ...b.eclipse };
    if (b?.first !== undefined) {
      next.first = { ...cur.first };
      for (const k of NODE_KEYS) if (b.first?.[k]) next.first[k] = b.first[k];
    }
    if (b?.records !== undefined) next.records = b.records;
    // 행성별 콘텐츠 보상(11/8) — 숙련 5단계 { each, all } · 기록 조각 열두 개 { all }
    if (b?.mastery !== undefined) next.mastery = { ...cur.mastery, ...b.mastery };
    if (b?.frags !== undefined) next.frags = { ...cur.frags, ...b.frags };
    // 행성별 세부 설정(11/8) — 행성은 온 곳만 덮어쓴다 · 날씨 · 항로는 통째로(정리 · 기본값은 normalizeExploreConfig)
    if (b?.planets !== undefined) {
      next.planets = { ...cur.planets };
      for (const k of NODE_KEYS) if (b.planets?.[k]) next.planets[k] = b.planets[k];
    }
    if (b?.weather !== undefined) next.weather = b.weather;
    if (b?.routes !== undefined) next.routes = b.routes;
    const norm = normalizeExploreConfig(next);
    if (norm.startsAt && norm.endsAt && norm.endsAt.getTime() <= norm.startsAt.getTime()) return fail(400, "끝 시각은 시작 시각보다 뒤여야 합니다.");
    if (norm.enabled) {
      const dead = await notLiveItemIds([...norm.records.flatMap((r) => r.rewards), ...norm.mastery.each, ...norm.mastery.all, ...norm.frags.all, ...norm.boss.rewards, ...norm.boss.trueRewards, ...NODE_KEYS.flatMap((k) => norm.first[k]?.items || [])]);
      if (dead.length) return fail(400, `실사이트에 없는 보상 아이템 ${dead.length}개 — 반영 후 켜 주십시오.`);
    }
    await writeExploreConfig(norm);
    return NextResponse.json({ ok: true, ...(await exploreAdminState(auth.userId)), stats: await statsOf(norm) });
  } catch (e) {
    console.error("항해 설정 저장 오류:", e);
    return fail(500, "저장 중 오류가 발생했습니다.");
  }
}

export async function POST(request) {
  try {
    const auth = await requireAdmin();
    if (auth.deny) return relay(auth.deny);
    await connectToDatabase();
    const b = await request.json().catch(() => ({}));
    if (!auth.userId) return fail(400, "할 수 없는 동작입니다.");
    const err = await exploreTestAction(auth.userId, String(b?.test || ""));
    if (err) return fail(400, err);
    return NextResponse.json({ ok: true, ...(await exploreAdminState(auth.userId)) });
  } catch (e) {
    console.error("항해 연습 오류:", e);
    return fail(500, "처리 중 오류가 발생했습니다.");
  }
}
