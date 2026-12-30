// 📌 공지 글 판(app/components/mdRender.ts renderArticleHtml) 시험 — DB 없이 순수 함수만.
//    사용 (저장소 루트에서): node scripts/test-notice-article.mjs   (Node 24 — .ts 를 그대로 읽는다)
import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith("@/")) spec = pathToFileURL(path.join(ROOT, spec.slice(2))).href + (path.extname(spec) ? "" : ".js");
    try { return next(spec, ctx); } catch (e) {
      if (e?.code !== "ERR_MODULE_NOT_FOUND" || !spec.startsWith(".")) throw e;
      return next(spec + ".ts", ctx);
    }
  },
});
const T = await import("../lib/itemTag.js");
const { renderArticleHtml: H } = await import("../app/components/mdRender.ts");
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log(`  FAIL ${name}\n       ${String(e?.message || e).split("\n").slice(0, 8).join("\n       ")}`); } };
const A = "6abdc0838fb054deb0c0773a", B = "6aba66fa9e777ba458ae5524";

t("구분선 뒤 제목은 큰 묶음, 그 밖의 구분선은 옅은 줄", () => {
  assert.equal(H("---\n\n## ==UI/UX==\n글"), "<h2 class='md-open'>UI/UX</h2><p>글</p>");
  assert.equal(H("위\n---\n아래"), "<p>위</p><hr><p>아래</p>");
  assert.equal(H("## 이름\n글"), "<h2>이름</h2><p>글</p>");
  assert.equal(H("위\n---"), "<p>위</p>");
});
t("제목을 통째로 감싼 기호는 떼기", () => {
  assert.equal(H("## **==신규 기능 추가 ==**"), "<h2>신규 기능 추가</h2>");
  assert.equal(H("### [인벤토리]"), "<h3>인벤토리</h3>");
  assert.match(H("### ==[이벤트 보러가기](https://a.com/x)=="), /^<h3><a href='https:\/\/a.com\/x'/);
  assert.match(H("### [대시보드] - 이벤트 탭 내 ==<괴담회>=="), /^<h3>\[대시보드\] - 이벤트 탭 내 <span/);
});
t("작은 이름 — 바로 아래 글이 있을 때만", () => {
  assert.equal(H("**난이도**\n다섯 단계"), "<h4>난이도</h4><p>다섯 단계</p>");
  assert.equal(H("**[아이템]**\n바뀜"), "<h4>아이템</h4><p>바뀜</p>");
  assert.equal(H("**기간 : 1월**\n글"), "<p><strong>기간 : 1월</strong><br>글</p>");
  assert.equal(H("**자세한 내용은 글을 봐 주세요.**\n글"), "<p><strong>자세한 내용은 글을 봐 주세요.</strong><br>글</p>");
  assert.equal(H("**끝**"), "<p><strong>끝</strong></p>");
});
t("이어진 태그는 칸, 하나면 카드", () => {
  assert.match(H(`[[item:${A}:가]]`), /data-solo='1'/);
  const h = H(`[[item:${A}:가]]\n[[item:${B}:나]]\n-# 설명`);
  assert.equal((h.match(/data-cell='1'/g) || []).length, 2); assert.match(h, /md-two/); assert.match(h, /<p class='md-note'>설명<\/p>$/);
});
t("목록 · 인용 · 번호 · 표 · 그림", () => {
  assert.equal((H("> 하나\n> 둘").match(/<li>/g) || []).length, 2);
  assert.equal(H("> 하나"), "<blockquote>하나</blockquote>");
  assert.match(H("1. 하나\n2. 둘"), /md-num'>1\.<\/i>.*md-num'>2\.<\/i>/);
  assert.match(H("* 가\n  * 나"), /margin-left:1\.2em/);
  assert.match(H("| 가 | 나 |\n|---|---|\n| 1 |  |"), /<th>가<\/th><th>나<\/th>.*<td>1<\/td><td><\/td>/);
  assert.equal(H("| 표 아님 |"), "<p>| 표 아님 |</p>");
  assert.equal(H("![](https://a.com/b.png)"), "<figure><img src='https://a.com/b.png' alt='' loading='lazy'></figure>");
  assert.ok(!H("![](javascript:alert(1))").includes("<img"));
});
t("빈 줄은 몇 개든 문단 하나 차이 · 꺾쇠는 글자로", () => {
  assert.equal(H("가\n\n\n\n나"), "<p>가</p><p>나</p>");
  assert.equal(H("<b>x</b>"), "<p>&lt;b&gt;x&lt;/b&gt;</p>");
  assert.ok(!H(`[[item:${A}:<img src=x>]]\n[[item:${B}:b]]`).includes("<img"));
});
console.log(`\n${fail ? "❌" : "✅"} ${pass} 통과 · ${fail} 실패`);
process.exit(fail ? 1 : 0);
