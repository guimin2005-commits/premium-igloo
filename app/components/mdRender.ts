// 📌 본문 서식 → HTML (RenderFormattedText · 글쓰기 미리보기 · 공지 · 이벤트 · 대회 · 서포터즈 · 구인이 같은 규칙)
//    JSX 없는 순수 함수 — scripts/test-md-edit.mjs 가 그대로 돌려 본다.
//  · 글자: **굵게** __밑줄__ ~~취소선~~ ==강조== [링크](url) ![설명](이미지) {복사코드}
//  · 줄 앞(2026-10-11 운영자 "* 하면 점이 너무 얇고 · 글자 크기도 내 맘대로 못 하고"):
//      # 큰 제목 · ## 중간 제목 · ### 작은 제목 · -# 작은 글씨 (디스코드와 같은 기호)
//      * 또는 - 목록(굵은 점, 앞 공백 두 칸마다 한 단 들여쓰기) · 1. 번호 목록 · > 인용 · --- 구분선(그 줄에 그것만)
//    줄 앞 서식은 한 줄을 통째로 차지하는 덩어리(block)라 그 뒤 줄바꿈(\n)을 붙이지 않는다 — 붙이면 빈 줄이 하나 더 생긴다(실측).
//    표는 예전 그대로(뒤에 \n — 이미 쓴 글 간격이 바뀌지 않게)
//  · dark — 어두운 바탕(대회 글). 제목 글자색만 다르다(밝은 바탕은 짙은 잉크, 어두운 바탕은 흰색)
//  · 📌 아이템 태그 [[item:<id>:<이름>]](2026-10-18 — lib/itemTag) — 여기서는 자리(<span class='itag' data-itag …>)만 그린다. 안의 글자는 이름(읽기 전 · JS 없을 때).
//    그 줄에 태그만 있으면 큰 카드 자리(data-solo — 한 줄 덩어리), 문장 안이면 작은 알약 자리. 실제 모양은 FormattedText 가 아이템 값을 읽어 채운다(./ItemTag)
import { itemTagRe, soloItemTagOf } from "@/lib/itemTag";

const safeUrl = (u: string) => (/^https?:\/\/[^"'<>\s]+$/i.test(String(u).trim()) ? String(u).trim() : "");
// 본문의 꺾쇠·따옴표를 먼저 글자로 바꿔 둔다 (a<b 가 태그로 먹히거나 속성이 깨지지 않게)
const escapeHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// 복사 단추 data-copy — 앞 단계(링크 · 이미지)가 만든 태그는 떼고, 따옴표 · 꺾쇠 · 서식 기호는 문자 참조로(속성을 깨고 나가거나 뒤 단계 **·__·~~·== 가 속성 안을 바꾸지 않게).
//    이미 escapeHtml 이 만든 &#39; 같은 참조는 그대로 — getAttribute 가 원래 글자로 돌려준다
const copyAttr = (code: string) => code.replace(/<[^>]*>/g, "").replace(/['"<>`*_~=\[\]()!]/g, (c) => `&#${c.charCodeAt(0)};`);

// 📌 아이템 태그 자리 — name 은 이미 글자 처리(escapeHtml)된 이름. solo 면 한 줄 카드 자리(block)
const itemTagSlot = (id: string, name: string, solo: boolean) => {
  const label = name.trim() || "아이템";
  return solo
    ? `<span class='itag block my-3' data-itag='${id}' data-iname='${label}' data-solo='1'><span class='font-bold'>${label}</span></span>`
    : `<span class='itag' data-itag='${id}' data-iname='${label}'><span class='font-bold'>${label}</span></span>`;
};

// 줄 안 글자 서식 — cell: 표 칸(칸 머리 "* " 는 예전처럼 점 글자로)
export function formatInline(t: string, cell = false): string {
  // 📌 아이템 태그는 맨 먼저 자리표(\u0001n\u0001)로 빼 두었다가 끝에 넣는다 — 뒤 서식(링크 · 굵게 · 복사 칸 …)이 이름 · 속성을 건드리지 않게
  const tags: string[] = [];
  let s = escapeHtml(t)
    .replace(itemTagRe(), (_m: string, id: string, name?: string) => {
      tags.push(itemTagSlot(id, name || "", false));
      return `\u0001${tags.length - 1}\u0001`;
    })
    // 이미지 — 링크보다 먼저 걸러야 한다 (뒤에 두면 링크로 잡히고 ! 만 남는다)
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (m: string, alt: string, url: string) => {
      const src = safeUrl(url);
      if (!src) return m;
      const cap = String(alt || "").replace(/[<>"']/g, "");
      return `<img src='${src}' alt='${cap}' loading='lazy' class='block w-full h-auto rounded-xl border border-[rgba(128,128,128,.35)] my-5' />`
        + (cap ? `<span class='block text-center text-[12px] text-[#8a8a8a] -mt-3 mb-5'>${cap}</span>` : "");
    })
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (m: string, label: string, url: string) => {
      const href = safeUrl(url);
      if (!href) return label;
      return `<a href='${href}' target='_blank' rel='noopener noreferrer' class='text-[#e91e3f] hover:underline'>${label}</a>`;
    })
    // 복사 단추는 type='button' — 글쓰기 미리보기처럼 form 안에 그려져도 누를 때 글이 제출되지 않게
    .replace(/\{([^}]+)\}/g, (_m, code) => `<span class='inline-flex items-center gap-1.5 bg-[rgba(128,128,128,.16)] px-2.5 py-1 rounded'><code class='text-[#e91e3f] font-mono text-sm'>${code}</code><button type='button' class='copy-btn text-[#e91e3f] hover:opacity-70 transition-opacity flex-shrink-0' data-copy='${copyAttr(code)}' title='복사'><svg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' strokeWidth='2' stroke='currentColor' class='w-3.5 h-3.5'><path strokeLinecap='round' strokeLinejoin='round' d='M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z' /></svg></button></span>`)
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/__(.*?)__/g, "<span class='underline'>$1</span>")
    .replace(/~~(.*?)~~/g, "<span class='line-through'>$1</span>")
    .replace(/==(.*?)==/g, "<span class='text-[#e91e3f] font-bold'>$1</span>");
  if (cell) s = s.replace(/^(\s*)\*[ \t]+/, "$1<span class='text-[#e91e3f]'>·</span> ");
  if (tags.length) s = s.replace(/\u0001(\d+)\u0001/g, (_m: string, n: string) => tags[Number(n)] ?? "");
  return s;
}

// 줄 앞 서식 하나 — 맞으면 { kind, depth, n, body }. 본문 편집기(app/write/mdEdit.ts)도 같은 판정
export type LineKind = "h1" | "h2" | "h3" | "small" | "bullet" | "number" | "quote" | "hr";
export function lineKindOf(line: string): { kind: LineKind; depth: number; n: number; body: string; prefix: string } | null {
  if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) return { kind: "hr", depth: 0, n: 0, body: "", prefix: line };
  let m = /^(#{1,3}) (.*)$/.exec(line);
  if (m) return { kind: (["h1", "h2", "h3"] as const)[m[1].length - 1], depth: 0, n: 0, body: m[2], prefix: m[1] + " " };
  m = /^-# (.*)$/.exec(line);
  if (m) return { kind: "small", depth: 0, n: 0, body: m[1], prefix: "-# " };
  m = /^>(?: (.*))?$/.exec(line); // "> 글" · ">" 만 — ">_<" 같은 글자는 인용이 아니다
  if (m) return { kind: "quote", depth: 0, n: 0, body: m[1] ?? "", prefix: line.slice(0, line.length - (m[1] ?? "").length) };
  m = /^( *)([*-])[ \t]+(.*)$/.exec(line);
  if (m) return { kind: "bullet", depth: Math.min(4, Math.floor(m[1].length / 2)), n: 0, body: m[3], prefix: line.slice(0, line.length - m[3].length) };
  // 「10. 12.(일) 예선」 같은 날짜 줄은 번호가 아니다 — 글이 또 「숫자.」로 시작하면 빼고(「1. 2.5kg」 은 번호)
  m = /^( *)(\d{1,3})[.)][ \t]+(?!\d{1,2}[.)](?:[ \t(]|$))(.*)$/.exec(line);
  if (m) return { kind: "number", depth: Math.min(4, Math.floor(m[1].length / 2)), n: Number(m[2]), body: m[3], prefix: line.slice(0, line.length - m[3].length) };
  return null;
}

function blockHtml(line: string, dark: boolean): string | null {
  const k = lineKindOf(line);
  if (!k) return null;
  const strong = dark ? "text-white" : "text-[#131313]";
  const body = formatInline(k.body);
  const pad = k.depth ? ` style='padding-left:${k.depth * 1.4}em'` : "";
  switch (k.kind) {
    case "hr":
      return "<span class='block my-5 border-t border-[rgba(128,128,128,.35)]'></span>";
    case "h1":
      return `<span class='block mt-7 mb-2 first:mt-0 text-[24px] md:text-[28px] leading-snug font-black tracking-tight ${strong}'>${body}</span>`;
    case "h2":
      return `<span class='block mt-6 mb-1.5 first:mt-0 text-[20px] md:text-[22px] leading-snug font-black tracking-tight ${strong}'>${body}</span>`;
    case "h3":
      return `<span class='block mt-5 mb-1 first:mt-0 text-[16.5px] md:text-[17.5px] leading-snug font-bold ${strong}'>${body}</span>`;
    case "small":
      return `<span class='block text-[0.86em] opacity-75'>${body}</span>`;
    case "quote":
      return `<span class='block pl-3.5 border-l-[3px] border-[rgba(128,128,128,.4)] opacity-85'>${body || "&nbsp;"}</span>`;
    case "bullet":
      // 점은 줄 높이(1lh) 가운데 — 글이 여러 줄로 넘어가도 둘째 줄은 글 첫 글자에 맞춘다(내어쓰기)
      return `<span class='flex'${pad}><span aria-hidden class='shrink-0 w-[1.3em] h-[1lh] flex items-center'><span class='block w-[0.42em] h-[0.42em] rounded-full bg-[#e91e3f]'></span></span><span class='min-w-0 flex-1'>${body}</span></span>`;
    case "number":
      return `<span class='flex'${pad}><span class='shrink-0 min-w-[1.7em] pr-[0.35em] font-bold tabular-nums text-[#e91e3f]'>${k.n}.</span><span class='min-w-0 flex-1'>${body}</span></span>`;
  }
  return null;
}

function parseTable(lines: string[]): string | null {
  if (lines.length < 2) return null;
  const headerLine = lines[0].trim();
  const separatorLine = lines[1].trim();
  if (!/^\|.*\|$/.test(headerLine) || !/^\|[\s|-]+\|$/.test(separatorLine)) return null;
  const parseRow = (line: string): string[] => line.split("|").slice(1, -1).map((cell) => cell.trim());
  const headerCells = parseRow(headerLine);
  const dataRows = lines.slice(2).map(parseRow);
  let html = "<table class='w-full border-collapse border border-[rgba(128,128,128,.35)] my-4'>";
  html += "<thead><tr>";
  headerCells.forEach((cell) => {
    html += `<th class='border border-[rgba(128,128,128,.35)] px-3 py-2 bg-[rgba(128,128,128,.12)] text-left font-bold'>${formatInline(cell, true)}</th>`;
  });
  html += "</tr></thead><tbody>";
  dataRows.forEach((cells) => {
    html += "<tr>";
    cells.forEach((cell) => {
      html += `<td class='border border-[rgba(128,128,128,.35)] px-3 py-2'>${formatInline(cell, true)}</td>`;
    });
    html += "</tr>";
  });
  html += "</tbody></table>";
  return html;
}

export function renderMarkdownHtml(input: string, { dark = false }: { dark?: boolean } = {}): string {
  const lines = String(input || "").replace(/\r\n?/g, "\n").split("\n");
  const parts: { html: string; block: boolean }[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) tableLines.push(lines[i++]);
      const table = parseTable(tableLines);
      if (table) parts.push({ html: table, block: false });
      else parts.push(...tableLines.map((l) => ({ html: formatInline(l), block: false })));
      continue;
    }
    // 📌 태그만 있는 줄 — 큰 카드 자리(한 줄 덩어리)
    const solo = soloItemTagOf(line);
    if (solo) {
      parts.push({ html: itemTagSlot(solo.id, escapeHtml(solo.name), true), block: true });
      i++;
      continue;
    }
    const b = blockHtml(line, dark);
    parts.push(b != null ? { html: b, block: true } : { html: formatInline(line), block: false });
    i++;
  }
  let out = "";
  parts.forEach((p, j) => {
    if (j > 0 && !parts[j - 1].block) out += "\n";
    out += p.html;
  });
  return out;
}

// ── 📌 공지 글 판(12/30 운영자 시안 네 가지 가운데 1 「다듬은 글」 "가장 괜찮네") — 같은 서식 기호를 읽어 글 꼴만 다르게 그린다. 모양은 ./article.css(.md-article) ──
//    공지 보기(app/notice/[id]) · 글쓰기의 공지 미리보기만 쓴다. 이벤트 · 대회 · 서포터즈 · 구인은 위 renderMarkdownHtml 그대로
//    · 구분선(---) 바로 뒤의 # · ## 는 굵은 선으로 시작하는 큰 묶음, 그 밖의 구분선은 옅은 줄
//    · 제목 전체를 감싼 ** · == · [ ] 는 떼고 이름만(전부 빨강 · 괄호면 어수선해서). 제목 일부만 감쌌거나 링크면 그대로
//    · 굵은 글씨만 있는 짧은 줄 + 바로 아래 글 = 작은 이름(「**난이도**」 아래 한 줄) · 이어진 아이템 태그는 칸으로 나란히(하나면 예전 카드)
//    · 빈 줄은 문단 사이 한 번만 — 여러 줄이어도 간격은 같다
const bareHead = (t: string): string => {
  let s = t.trim();
  for (let k = 0; k < 4; k++) {
    const m = /^\*\*((?:(?!\*\*).)+)\*\*$/.exec(s) || /^==((?:(?!==).)+)==$/.exec(s) || /^\[([^[\]]+)\]$/.exec(s);
    if (!m) break;
    s = m[1].trim();
  }
  return s;
};
const labelOf = (line: string, next: string | undefined): string => {
  const m = /^\*\*((?:(?!\*\*).)+)\*\*$/.exec(line.trim());
  if (!m || !next?.trim()) return "";
  const t = bareHead(m[1]);
  const k = lineKindOf(next);
  if (t.length > 30 || /[:.!?]/.test(t) || (k && k.kind !== "bullet" && k.kind !== "number" && k.kind !== "quote")) return "";
  return t;
};
const onlyImage = (line: string) => /^\s*!\[([^\]]*)\]\(([^)]+)\)\s*$/.exec(line);

export function renderArticleHtml(input: string): string {
  const lines = String(input || "").replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push(`<p>${para.join("<br>")}</p>`);
    para = [];
  };
  let afterHr = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) { flush(); continue; }
    const k = lineKindOf(line);
    if (k?.kind === "hr") { flush(); afterHr = true; continue; }
    const head = k?.kind === "h1" || k?.kind === "h2";
    if (afterHr && !head) out.push("<hr>");
    const open = afterHr && head;
    afterHr = false;

    if (line.trim().startsWith("|")) {
      const rows: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(lines[i++]);
      i--;
      const cells = (r: string) => r.trim().replace(/\|$/, "").split("|").slice(1).map((c) => formatInline(c.trim(), true));
      if (rows.length > 1 && /^\|[\s|:-]+\|$/.test(rows[1].trim())) {
        flush();
        out.push(`<div class='md-table'><table><thead><tr>${cells(rows[0]).map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows.slice(2).map((r) => `<tr>${cells(r).map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      } else para.push(...rows.map((r) => formatInline(r)));
      continue;
    }

    const solo = soloItemTagOf(line);
    if (solo) {
      flush();
      const run = [solo];
      for (let n; i + 1 < lines.length && (n = soloItemTagOf(lines[i + 1])); i++) run.push(n);
      if (run.length === 1) out.push(itemTagSlot(solo.id, escapeHtml(solo.name), true));
      else out.push(`<div class='md-items${run.length % 3 ? " md-two" : ""}'>${run.map((t) => { const nm = escapeHtml(t.name).trim() || "아이템"; return `<span class='itag' data-itag='${t.id}' data-iname='${nm}' data-cell='1'><b>${nm}</b></span>`; }).join("")}</div>`);
      continue;
    }

    const im = onlyImage(line), src = im ? safeUrl(im[2]) : "";
    if (im && src) {
      flush();
      const cap = im[1].replace(/[<>"']/g, "").trim();
      out.push(`<figure><img src='${src}' alt='${cap}' loading='lazy'>${cap ? `<figcaption>${cap}</figcaption>` : ""}</figure>`);
      continue;
    }

    if (k && (head || k.kind === "h3")) {
      flush();
      const tag = k.kind === "h3" ? "h3" : "h2";
      out.push(`<${tag}${open ? " class='md-open'" : ""}>${formatInline(bareHead(k.body))}</${tag}>`);
      continue;
    }
    if (k?.kind === "small") { flush(); out.push(`<p class='md-note'>${formatInline(k.body)}</p>`); continue; }
    if (k?.kind === "quote" || k?.kind === "bullet" || k?.kind === "number") {
      flush();
      const kind = k.kind, run = [k];
      for (let n; i + 1 < lines.length && (n = lineKindOf(lines[i + 1])) && n.kind === kind; i++) run.push(n);
      // 인용 한 줄은 옆 선 글, 두 줄부터는 점 목록(「이용 안내」 아래 > 여러 줄)
      if (kind === "quote" && run.length === 1) out.push(`<blockquote>${formatInline(k.body) || "&nbsp;"}</blockquote>`);
      else out.push(`<ul class='md-list'>${run.map((r) => `<li${r.depth ? ` style='margin-left:${r.depth * 1.2}em'` : ""}><i aria-hidden${kind === "number" ? ` class='md-num'>${r.n}.` : ">"}</i><span>${formatInline(r.body) || "&nbsp;"}</span></li>`).join("")}</ul>`);
      continue;
    }
    const label = labelOf(line, lines[i + 1]);
    if (label) { flush(); out.push(`<h4>${formatInline(label)}</h4>`); continue; }
    para.push(formatInline(line.trim()));
  }
  flush();
  return out.join("");
}
