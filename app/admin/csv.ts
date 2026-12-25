// 📌 CSV 내려받기 — 엑셀이 한글을 읽게 BOM, 수식으로 읽히지 않게 = + - @ 로 시작하는 글은 앞에 '. 상점 쿠폰 코드 · 내역(구매 · 뽑기)이 같이 쓴다
const csvCell = (v: unknown) => {
  if (typeof v === "number") return String(v);
  let t = String(v ?? "");
  if (/^[=+\-@]/.test(t)) t = `'${t}`;
  return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
export const downloadCsv = (name: string, rows: unknown[][]) => {
  const text = `\uFEFF${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
export const ymd = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
