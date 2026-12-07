import { NextResponse } from "next/server";
import { connectToDatabase } from "../../lib/mongodb";
import { requireUser, denyIfMaintenance } from "@/lib/apiAuth";
import Apply from "../../models/Apply";
import { MIN_AGE, MAX_AGE, parseBirth, manAge, birthText } from "@/lib/birth";

export async function POST(req) {
  try {
    // ⚠️ 지원자 식별은 세션 기준 — body의 discordTag를 믿으면 타인 명의로 지원서를 넣을 수 있다
    const auth = await requireUser();
    if (auth.deny) return auth.deny;
    const maint = await denyIfMaintenance(auth.session);
    if (maint) return maint;

    const data = await req.json();
    const webhookUrl = process.env.DISCORD_WEBHOOK_URL;

    // 📌 2026-12-07 생년월일 — 화면에서 막아도 서버에서 다시 본다(만 나이는 서버가 센다)
    const birth = parseBirth(data.birthDate);
    if (!birth) return NextResponse.json({ success: false, message: "생년월일을 골라 주세요." }, { status: 400 });
    const age = manAge(birth);
    if (age < MIN_AGE) return NextResponse.json({ success: false, message: `만 ${MIN_AGE}세 이상만 지원할 수 있습니다.` }, { status: 400 });
    if (age > MAX_AGE + 1) return NextResponse.json({ success: false, message: "생년월일을 다시 확인해 주세요." }, { status: 400 });

    await connectToDatabase();
    // 📌 ID 를 함께 저장한다 — 본인 조회 · 취소는 ID 로 한다(이름은 바뀔 수 있다). 이름(discordTag)은 표시용
    await Apply.create({
      discordTag: auth.name,
      userId: String(auth.userId || ""),
      position: data.position || " ",
      age,
      birthDate: data.birthDate,
      intro: data.intro || " ",
      experience: data.experience || ""
    });

    // 디스코드 임베드 필드는 1024자 한도 — 넘기면 웹훅이 거절돼 알림이 빠진다
    const clip = (v, fb = " ") => { const t = String(v || "").trim(); return t ? (t.length > 1000 ? t.slice(0, 1000) + "…" : t) : fb; };
    if (webhookUrl) {
      // 웹훅이 실패해도 지원서는 이미 저장됐으니 성공으로 응답한다
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          embeds: [{
            title: "새로운 구인 지원",
            color: 15275839,
            fields: [
              { name: "지원 분야", value: data.position || " ", inline: true },
              { name: "디스코드 태그", value: auth.name, inline: true },
              { name: "생년월일", value: `${birthText(data.birthDate)} (만 ${age}세)`, inline: true },
              { name: "자기소개", value: clip(data.intro) },
              { name: "경험 (선택)", value: clip(data.experience, "없음") }
            ]
          }]
        }),
        signal: AbortSignal.timeout(5000),
      }).then((r) => { if (!r.ok) console.error("구인 지원 웹훅 실패:", r.status); }).catch((e) => console.error("구인 지원 웹훅 오류:", e));
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ success: false, error: "서버 오류가 발생했습니다." }, { status: 500 });
  }
}