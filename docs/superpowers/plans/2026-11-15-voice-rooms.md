# 음성 방 만들기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 고급 펭귄 봇이 TempVoice 대신 음성 방을 만들고(번호 순 자리 · 「🎧┆」 고정), 방장 조작판의 이름 · 인원 · 잠금 · 숨김을 아이템 「권한」 효과 보유로 연다.

**Architecture:** 순수 계산(번호 · 이름 · 자리 · 권한 덮어쓰기 · 방장 넘김 · 이름 제한)은 `bot/src/voiceRooms/logic.js` 한 곳에 두고 node 시험으로 확인한다. 디스코드 · DB 를 만지는 부분은 `bot/src/features/voiceRooms.js`(입장 · 퇴장 · 시작 정리)와 `voiceRoomPanel.js`(조작판 메시지 · 버튼 · 입력창)로 나눈다. 권한 상품은 사이트 · 봇 공용 효과 목록에 새 묶음 `access` 를 더해 지금 보유 판정을 그대로 쓴다.

**Tech Stack:** discord.js 14 · mongoose 8(봇) / Next.js · mongoose 9(사이트) · node:assert 시험 스크립트.

**Spec:** `docs/superpowers/specs/2026-11-15-voice-rooms-design.md`

## Global Constraints

- 방 이름은 늘 `🎧┆` + 본문. 기본 본문 `VOICE #번호`. 디스코드 이름 한도 100자(접두 포함).
- 번호 = 쓰는 번호를 뺀 가장 작은 자연수. 자리 = 만들기 채널 바로 아래 번호 순, 나머지 채널은 그 아래 원래 순서.
- 효과 키: `voiceRoomName` · `voiceRoomLimit` · `voiceRoomLock` · `voiceRoomHide`(묶음 `access`, 이름 「권한」).
- 설정 키: `voiceRoomOn`(기본 false) · `voiceRoomHubId`(기본 "").
- 조작판 색 `#e91e3f`. 화면 글에 가운데 점(「 · 」)으로 말 잇지 않기. 안내 문구는 짧게.
- 커밋 · 푸시 · 봇 배포는 하지 않는다(운영자가 함). 봇을 이 PC 에서 띄우지 않는다.
- `lib/itemEffects.js` ↔ `bot/src/itemEffects.js` 효과 목록은 같이 고친다.
- 다른 세션이 `app/admin/bot/page.tsx` · `bot/src/db.js` · `bot/src/index.js` 를 고쳤다 — 고치기 전 다시 읽는다. 빌드 전 연결 세션에 알린다 · 게임 프로세스 확인.

## Review Focus

- 두 사람이 거의 동시에 CREATING 에 들어옴 → 번호가 겹치지 않아야(생성 한 줄 대기열).
- 방장이 나가면서 방이 비는 동시에 다른 사람이 들어옴 → 방이 지워지지 않거나, 지워졌으면 새 방으로.
- 봇 재시작 · 끔 상태 → DB 에 있는 방은 비면 지워지고 조작판 버튼이 계속 먹음.
- 이름 입력에 `🎧┆` 를 붙여 넣거나 `VOICE #3`(남의 번호) → 접두 한 번 · 남의 번호 거절.
- 이름 3번째 바꾸기(10분 안) → 디스코드 대기에 걸리지 않고 「N분 뒤」 안내.

---

### Task 1: 「권한」 효과 4종 (사이트 · 봇)

**Files:**
- Modify: `lib/itemEffects.js` (EFFECT_KINDS · TRIGGERS · pieceOf · DEFAULT_EFFECT_TEMPLATES · EFFECT_TEMPLATE_SAMPLES · perksOfItems)
- Modify: `lib/shopRecommend.js:158-160` (분류 voice)
- Modify: `bot/src/itemEffects.js` (EFFECT_TRIGGERS · perksOf)
- Test: `scripts/test-voice-rooms.mjs` (새로), `scripts/test-effect-templates.mjs` (그대로 돌려 통과)

**Interfaces:**
- Produces: 사이트 `ACCESS_KEYS: string[]`(export), `perksOfItems(items).access: string[]`(가진 권한 키, 중복 없음). 봇 `perksOf(member).access: string[]`.

- [ ] **Step 1: 시험 쓰기** — `scripts/test-voice-rooms.mjs` 「권한 효과」 묶음:
  - `normalizeEffects([{ on: "voiceRoomLock" }])` → `[{ on: "voiceRoomLock", mode: "add", amount: 1, ... }]`
  - `TRIGGER_OF.voiceRoomName.kind === "access"`, `EFFECT_KINDS` 에 `{ v: "access", l: "권한" }`
  - `describeEffect({ on: "voiceRoomName", mode: "add", amount: 1 }) === "음성 방 이름 바꾸기"` (Lock「음성 방 잠금」 · Hide「음성 방 숨김」 · Limit「음성 방 인원 정하기」)
  - `perksOfItems([{ type: "item", effects: [{ on: "voiceRoomLock" }, { on: "voiceRoomHide" }] }, { type: "item", effects: [{ on: "voiceRoomLock" }] }]).access` deep-equal `["voiceRoomLock", "voiceRoomHide"]`
  - 봇 사본: `bot/src/itemEffects.js` 를 import 해 `EFFECT_TRIGGERS` 를 export 하지 않으면 글자 검사로 4 키가 있는지 확인(`fs.readFileSync` + 정규식).
- [ ] **Step 2: 실행해 실패 확인** — `node scripts/test-voice-rooms.mjs` → 「voiceRoomLock」 없음으로 실패.
- [ ] **Step 3: 구현**
  - `EFFECT_KINDS` 끝에 `{ v: "access", l: "권한" }`. `TRIGGERS` 꾸미기 앞에 4줄 `{ v, l, kind: "access", modes: ["add"], noAmount: true }`(l = 위 문구).
  - `pieceOf`: `{ label: <문구>, amount: "", unit: "", tile: { label: "음성 방", amount: <이름 바꾸기|인원 정하기|잠금|숨김> } }`.
  - 틀 · 미리 보기 값: 틀은 문구 그대로, 값 `{ mode: "add", amount: 1 }`(test-effect-templates 가 비꾸미기 종류마다 요구).
  - `perksOfItems`: `else if (t.kind === "access") { if (!access.includes(e.on)) access.push(e.on); }`, 반환에 `access`. `ACCESS_KEYS = TRIGGERS.filter(k=access).map(v)`.
  - `shopRecommend`: 4 키 → `"voice"`.
  - 봇 `EFFECT_TRIGGERS` 같은 4줄(`kind: "access"`), `perksOf` out 에 `access: []` 모으기.
- [ ] **Step 4: 통과 확인** — `node scripts/test-voice-rooms.mjs` · `node scripts/test-effect-templates.mjs` 둘 다 ✓, `node --check bot/src/itemEffects.js`.

### Task 2: 순수 계산 `bot/src/voiceRooms/logic.js`

**Files:**
- Create: `bot/src/voiceRooms/logic.js`
- Test: `scripts/test-voice-rooms.mjs` 「계산」 묶음

**Interfaces (Produces):**
- `PREFIX = "🎧┆"`, `NAME_MAX = 100`, `RENAME_WINDOW_MS = 600000`, `RENAME_MAX = 2`
- `pickNumber(used: number[]): number`
- `roomName(num: number, body?: string): string` — 본문 없으면 `VOICE #num`
- `parseRoomNumber(name: string): number | null` — 정확히 `🎧┆VOICE #n` 일 때만
- `cleanBody(input: string, num: number): { body: string } | { error: "empty" | "long" | "number" }`
- `parseLimit(input: string): number | null` — 0~99 정수
- `renameWaitMs(times: number[], now: number): number` — 0 이면 바꿀 수 있음
- `nextOwner(joined: Record<string, number>, present: string[], exclude?: string): string | null`
- `layout(chs: { id: string, position: number }[], hubId: string, nums: Record<string, number>): { id: string, position: number }[]` — 바뀌는 채널만
- `accessOverwrites(base: { id, type, allow: bigint, deny: bigint }[], o: { locked, hidden, everyoneId, keepRoleIds: string[], keepUserIds: string[] }): 같은 꼴[]`

- [ ] **Step 1: 시험 쓰기** (값 그대로):
  - `pickNumber([])===1`, `pickNumber([1,2,4])===3`, `pickNumber([2,3])===1`
  - `roomName(3)==="🎧┆VOICE #3"`, `roomName(3,"롤 듀오")==="🎧┆롤 듀오"`
  - `parseRoomNumber("🎧┆VOICE #12")===12`, `parseRoomNumber("🎧┆롤")===null`, `parseRoomNumber("VOICE #2")===null`
  - `cleanBody("🎧┆🎧┆ 롤  듀오 ",3)` → `{body:"롤 듀오"}`; `cleanBody("  ",3)` → `{error:"empty"}`; `cleanBody("VOICE #5",3)` → `{error:"number"}`; `cleanBody("voice #3",3)` → `{body:"voice #3"}`; `cleanBody("가".repeat(99),3)` → `{error:"long"}`
  - `parseLimit("0")===0`, `parseLimit("99")===99`, `parseLimit("100")===null`, `parseLimit("2.5")===null`, `parseLimit("")===null`
  - `renameWaitMs([],0)===0`, `renameWaitMs([0,1000],5000)===595000`, `renameWaitMs([0,1000],600001)===0`
  - `nextOwner({a:5,b:1,c:3},["a","c"])==="c"`, `nextOwner({a:5},["a","x"],"a")==="x"`, `nextOwner({},[])===null`
  - `layout` — 입력 hub(0) · r3(1) · old(2) · r1(3) · r2(4), nums {r1:1,r2:2,r3:3} → 순서 hub · r1 · r2 · r3 · old, 바뀐 것만(old·r1·r2·r3) 위치 0~4 기준
  - `accessOverwrites` — base: everyone(allow 0, deny SEND), 애기펭귄(allow VIEW), BOT(allow VIEW); keepRoleIds [BOT]; keepUserIds [u1]
    - 잠금: everyone deny 에 CONNECT 더함 · 애기펭귄 deny CONNECT · BOT 그대로 · u1 allow VIEW|CONNECT 새 줄
    - 숨김: everyone · 애기펭귄 deny VIEW|CONNECT(allow 에서 VIEW 빠짐) · u1 allow VIEW|CONNECT
    - 둘 다 끔: base 그대로
- [ ] **Step 2: 실패 확인** — 모듈 없음.
- [ ] **Step 3: 구현** — VIEW = `1n<<10n`, CONNECT = `1n<<20n`. 숨김이 잠금보다 우선. keepRoleIds 는 bypass 역할마다 allow VIEW|CONNECT 줄을 넣는다(없으면 새 줄).
- [ ] **Step 4: 통과 확인** — `node scripts/test-voice-rooms.mjs`.

### Task 3: 설정 칸 · VoiceRoom 모델 · 관리 화면

**Files:**
- Modify: `models/BotSetting.js`, `bot/src/db.js`(BotSettingSchema + 새 `VoiceRoom`), `bot/src/botSettings.js` DEFAULTS
- Modify: `app/api/bot-settings/route.js` POST(본문에 없으면 저장값 유지 — hotTime 와 같은 방식, Hub 는 숫자만 32자)
- Modify: `app/admin/bot/page.tsx` — AFK 방지 패널 아래 `Panel id="sec-voiceroom" title="음성 방"`: 「사용」 Toggle(`voiceRoomOn`, 사용 중 / 사용 안 함), 「만들기 채널」 Dropdown(음성 채널만, `voiceRoomHubId`). 섹션 주소표(143줄 `policy`)에 `voiceroom` 추가.

**Interfaces (Produces):** `VoiceRoom` 모델 칸 — `channelId`(unique) · `guildId` · `num` · `ownerId` · `panelMessageId` · `locked` · `hidden` · `renames: [Date]` · `joined: Mixed({ userId: ms })` · `createdAt`. `getSettings().voiceRoomOn` · `.voiceRoomHubId`.

- [ ] **Step 1:** 모델 · 기본값 · API 칸 넣기, `node --check bot/src/db.js bot/src/botSettings.js`.
- [ ] **Step 2:** 관리 화면 패널. 확인은 Task 5 빌드에서.

### Task 4: 봇 기능

**Files:**
- Create: `bot/src/features/voiceRoomPanel.js` — `panelPayload(room, channel): { embeds, components }`, `handlePanelInteraction(interaction): Promise<boolean>`(customId `vr:` 로 시작하면 처리)
- Create: `bot/src/features/voiceRooms.js` — `registerVoiceRooms(client)`, `startVoiceRooms(client)`, 공용 `rooms: Map<channelId, doc>` · `refreshPanel(channelId)`
- Modify: `bot/src/features/voiceTime.js:83` — `if (channel.id === getSettings().voiceRoomHubId) return 0;`
- Modify: `bot/src/index.js` — `registerVoiceRooms(client)`(non-nudge 블록), `startVoiceRooms(c)`(ready)

**Interfaces:** Consumes Task 1 `perksOf(member).access`, Task 2 전부, Task 3 `VoiceRoom` · `getSettings()`.

- [ ] **Step 1: voiceRooms.js**
  - 생성은 한 줄 대기열(promise chain). 만들기: 카테고리 = 허브 parent, overwrites = 카테고리 것 복사, bitrate = `guild.maximumBitrate`, 이름 `roomName(num)`, DB 저장 → `layout` 으로 `guild.channels.setPositions` → 사람 옮기기 → 조작판 보내기(`panelMessageId` 저장).
  - 이미 방장인 방이 있으면 그 방으로 옮기기만.
  - 나감: 봇 아닌 사람 0 → 채널 · 문서 지움. 방장이 나갔으면 `nextOwner` → 저장 · 조작판 고침. `joined` 에서 지움.
  - 들어옴: `joined[userId] ??= now`, 조작판 인원 고침(2초 몰아서).
  - 시작(`startVoiceRooms`): 문서 읽기 → 채널 없으면 문서 지움, 비었으면 채널 · 문서 지움, 방장 없으면 넘김. 켜짐 + 허브면 `parseRoomNumber` 로 넘겨받기 · 허브에 앉은 사람 처리. 60초마다 설정이 꺼짐→켜짐으로 바뀌면 넘겨받기 다시.
  - 끔이어도 문서 있는 방의 나감 · 버튼은 처리(새로 만들기만 끔).
- [ ] **Step 2: voiceRoomPanel.js**
  - 조작판: 빨간 줄 임베드(제목 = 이름에서 접두 뺀 본문, 칸 방장 `<@id>` · 인원 `n / 제한` 또는 `n / 제한 없음` · 상태 숨김 > 잠김 > 열림), 버튼 한 줄 [이름][인원][잠금][숨김] + 둘째 줄 [방장 넘기기]. 잠금 · 숨김 켜짐은 Primary 스타일(글자는 그대로).
  - 누른 사람 ≠ 방장 → 본인만 「방장만 쓸 수 있어요」.
  - 권한 없음 → 본인만 「「잠금」 권한이 없어요」 + 링크 단추 「ARCTIC에서 보기」(`${SITE_URL}/arctic`).
  - 이름: 먼저 `renameWaitMs` — 막히면 「이름은 N분 뒤에 다시 바꿀 수 있어요」(올림 분). 입력창(본문, 최대 98자) → `cleanBody` 오류 문구: empty「이름을 적어 주세요」 · long「이름이 너무 길어요」 · number「다른 방 번호는 쓸 수 없어요」 → `setName` · `renames` 저장 · 「이름을 바꿨어요」.
  - 인원: 입력창 → `parseLimit` 실패 「0부터 99까지 숫자로 적어 주세요」 → `setUserLimit` · 「인원을 바꿨어요」.
  - 잠금 · 숨김: 토글 → `accessOverwrites`(keepUserIds = 지금 방 사람, keepRoleIds = 관리자 아님 · 봇 관리 아님 · MoveMembers 있는 역할 + Administrator 역할) → `permissionOverwrites.set` → 조작판 고침(deferUpdate).
  - 방장 넘기기(무료): 본인만 보이는 UserSelect → 방에 있는 봇 아닌 다른 사람만 받음, 아니면 「방에 있는 사람만 고를 수 있어요」 → 「방장을 넘겼어요」.
- [ ] **Step 3:** voiceTime 허브 제외 · index 연결.
- [ ] **Step 4: 확인** — `node --check` 새 · 고친 봇 파일 전부, `node -e "import('./bot/src/features/voiceRooms.js')"` 로 import 오류 없음(로그인 없이).

### Task 5: 검증 · 테스트 사이트 반영

- [ ] `node scripts/test-voice-rooms.mjs` · `node scripts/test-effect-templates.mjs` 통과.
- [ ] 게임 프로세스 확인 → 연결 세션에 빌드 알림 → `npx next build` 통과 → 3000 재시작.
- [ ] localhost:3000 관리 화면: 레벨 설정 › 「음성 방」 패널(토글 · 음성 채널만), 상점 관리 아이템 효과 고르기에 「권한」 묶음 4개 · 크기 칸 없음.
- [ ] 봇 실동작은 운영자 반영 뒤 디스코드에서(이 PC 에서 띄우지 않음) — 남은 확인으로 보고.
