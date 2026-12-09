import fs from "node:fs";
import path from "node:path";

const ARTICLE_API =
  "https://pusatinformasi.rumahpendidikan.kemendikdasmen.go.id/api/v2/help_center/id/articles/52436049920153.json";
const ARTICLE_HTML_URL =
  "https://pusatinformasi.rumahpendidikan.kemendikdasmen.go.id/hc/id/articles/52436049920153-Kode-Referensi-Pada-ARKAS-4";

const SNP_FALLBACK = {
  1: "Kompetensi Lulusan",
  2: "Isi",
  3: "Proses",
  4: "PTK",
  5: "Sarpras",
  6: "Pengelolaan",
  7: "Pembiayaan",
  8: "Penilaian",
};

function decodeHtml(str) {
  return str
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

async function main() {
  const res = await fetch(ARTICLE_API);
  if (!res.ok) throw new Error(`HTTP ${res.status} saat mengambil referensi ARKAS 4`);
  const json = await res.json();
  const body = json.article.body;

  const start = body.indexOf('<div id="test1">');
  const end = body.indexOf('<div id="test2">');
  if (start === -1 || end === -1) {
    throw new Error("Struktur tab #test1 (ARKAS BOS) tidak ditemukan pada artikel");
  }

  const section = body.slice(start, end);
  const rows = [];
  const seen = new Set();
  const trRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  const tdRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;

  let trMatch;
  while ((trMatch = trRegex.exec(section)) !== null) {
    const cells = [];
    let tdMatch;
    while ((tdMatch = tdRegex.exec(trMatch[1])) !== null) {
      cells.push(decodeHtml(tdMatch[1]));
    }
    if (cells.length >= 4 && /^\d{2}\.\d{2}\.\d{2}/.test(cells[0])) {
      const code = cells[0].trim();
      if (seen.has(code)) continue;
      seen.add(code);
      const snpCode = parseInt(code.slice(0, 2), 10);
      rows.push({
        code,
        snpCode,
        snpLabel: cells[1] || SNP_FALLBACK[snpCode] || "",
        component: cells[2],
        name: cells[3],
      });
    }
  }

  const outPath = path.resolve("src/lib/arkas-activities.ts");
  const content = `// Auto-generated from official Kemendikdasmen ARKAS 4 BOS reference table
// Source: ${ARTICLE_HTML_URL}
// Article updated_at: ${json.article.updated_at}

export interface ArkasActivityRef {
  code: string;
  snpCode: number;
  snpLabel: string;
  component: string;
  name: string;
}

export const ARKAS_REF_META = {
  sourceUrl: ${JSON.stringify(ARTICLE_HTML_URL)},
  updatedAt: ${JSON.stringify(json.article.updated_at)},
  totalCount: ${rows.length},
} as const;

export const ARKAS_BOS_ACTIVITIES: ReadonlyArray<ArkasActivityRef> = ${JSON.stringify(rows, null, 2)};
`;

  fs.writeFileSync(outPath, content, "utf8");
  console.log(`Berhasil menulis ${rows.length} kode kegiatan ARKAS 4 BOS ke ${outPath}`);
  console.log("SNP:", [...new Set(rows.map((r) => `${r.snpCode}:${r.snpLabel}`))].join(", "));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
