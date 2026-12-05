export const dynamic = "force-dynamic";
// 디스코드 멤버 명단을 처음 읽을 때 몇 초 걸릴 수 있다
export const maxDuration = 60;

// 📌 2026-11-15 관리 › 레벨 설정 › 지급·내역 지급 칸 「불러오기」(운영자 「이대로 만들어」 ①) — 대상 칸에 한 번에 넣을 사람 목록. 읽기만 한다.
//    ?kind=roles      → { roles: [{ id, name, color, count }] } 역할마다 XP 기록이 있는 멤버 수(0명 역할 · @everyone 은 뺀다, 위 역할부터)
//    ?kind=role&id=…  → { users: [{ userId, name }] } 그 역할을 가진 멤버 중 XP 기록이 있는 사람(지급 대상 찾기와 같은 기준 — UserXp)
//    ?kind=voice      → { channels: [{ id, name, users: [{ userId, name }] }] } 지금 음성 채널에 있는 사람 — 봇이 20초마다 적는 진행 중 바퀴
//                       (UserXp.voiceCycle · bot/src/features/voiceTime.js)가 2분 안에 적힌 사람. XP 를 못 받는 자리(제외 채널 · XP 중단)는 안 잡힌다
//    지난 지급 탭은 화면이 내역 목록(/api/xp/grant · /api/admin/items/grant)에서 바로 만든다
import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/apiAuth";
import { getGuildRoster } from "@/lib/guildRoster";
import UserXp from "@/models/UserXp";

const VOICE_FRESH_MS = 2 * 60 * 1000;
const hex = (n) => (n ? `#${Number(n).toString(16).padStart(6, "0")}` : "");
const nameOf = (r) => r.displayName || r.username || r.userId;

export async function GET(request) {
  try {
    const { deny } = await requireAdmin();
    if (deny) return deny;
    await connectToDatabase();
    const sp = new URL(request.url).searchParams;
    const kind = sp.get("kind");

    if (kind === "voice") {
      const since = new Date(Date.now() - VOICE_FRESH_MS);
      const rows = await UserXp.find(
        { "voiceCycle.at": { $gte: since }, "voiceCycle.ch": { $exists: true } },
        { userId: 1, displayName: 1, username: 1, "voiceCycle.ch": 1, "voiceCycle.chName": 1 }
      ).lean();
      const byCh = new Map();
      for (const r of rows) {
        const ch = String(r.voiceCycle?.ch || "");
        if (!ch) continue;
        const c = byCh.get(ch) || { id: ch, name: r.voiceCycle?.chName || "음성 채널", users: [] };
        c.users.push({ userId: r.userId, name: nameOf(r) });
        byCh.set(ch, c);
      }
      const channels = [...byCh.values()].sort((a, b) => b.users.length - a.users.length || a.name.localeCompare(b.name, "ko"));
      return NextResponse.json({ success: true, data: { channels } });
    }

    if (kind === "roles" || kind === "role") {
      const roster = await getGuildRoster({ maxAgeMs: 3 * 60 * 1000 });
      // XP 기록이 있는 사람만 — 지급은 UserXp 로 대상을 찾는다(없는 사람이 섞이면 여러 명 지급이 통째로 막힌다)
      const known = await UserXp.find({}, { userId: 1, displayName: 1, username: 1 }).lean();
      const byId = new Map(known.map((r) => [r.userId, r]));
      const members = roster.members.filter((m) => !m.bot && byId.has(m.id));
      if (kind === "role") {
        const id = String(sp.get("id") || "");
        const role = roster.roles.find((r) => r.id === id);
        if (!role) return NextResponse.json({ success: false, message: "역할을 찾을 수 없습니다." }, { status: 404 });
        const users = members.filter((m) => m.roles.includes(id)).map((m) => ({ userId: m.id, name: nameOf(byId.get(m.id)) }));
        return NextResponse.json({ success: true, data: { users } });
      }
      const count = new Map();
      for (const m of members) for (const rid of m.roles) count.set(rid, (count.get(rid) || 0) + 1);
      const roles = roster.roles
        .filter((r) => r.id !== roster.guildId && (count.get(r.id) || 0) > 0)
        .sort((a, b) => (b.position || 0) - (a.position || 0))
        .map((r) => ({ id: r.id, name: r.name, color: hex(r.color), count: count.get(r.id) || 0 }));
      return NextResponse.json({ success: true, data: { roles } });
    }

    return NextResponse.json({ success: false, message: "kind 를 확인해 주십시오." }, { status: 400 });
  } catch (e) {
    console.error("지급 대상 불러오기 오류:", e);
    return NextResponse.json({ success: false, message: "목록을 불러오지 못했습니다." }, { status: 500 });
  }
}
