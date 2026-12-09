import * as XLSX from "xlsx";

export type CatalogType = "BARANG_JASA" | "MODAL";

export interface ParsedCatalogRow {
  externalId: string;
  type: CatalogType;
  accountCode: string;
  name: string;
  unit: string;
  price: bigint;
  minPrice: bigint;
  maxPrice: bigint;
  spendCode: string;
  category: string;
}

/**
 * Extracts a 12-digit trailing account code from MARKAS ID Barang
 * e.g. "1.1.12.01.03.0011.00157-1-520219010006" -> "5.2.02.19.01.0006"
 */
export function formatAccountCodeFromId(externalId: string): string {
  const match = externalId.trim().match(/(\d{12})$/);
  if (!match) return "";
  const d = match[1];
  return `${d[0]}.${d[1]}.${d.slice(2, 4)}.${d.slice(4, 6)}.${d.slice(6, 8)}.${d.slice(8, 12)}`;
}

export function cleanCatalogName(raw: string): string {
  return raw.replace(/\\\[/g, "[").replace(/\\\]/g, "]").replace(/-+$/, "").trim();
}

const ZERO = BigInt(0);

export function parseBigIntPrice(val: unknown): bigint {
  if (typeof val === "bigint") return val < ZERO ? ZERO : val;
  if (typeof val === "number" && Number.isFinite(val)) {
    const rounded = Math.round(val);
    return rounded < 0 ? ZERO : BigInt(rounded);
  }
  const str = String(val ?? "").replace(/[^0-9-]/g, "");
  if (!str || str === "-") return ZERO;
  try {
    const parsed = BigInt(str);
    return parsed < ZERO ? ZERO : parsed;
  } catch {
    return ZERO;
  }
}

export function parseCatalogWorkbook(buffer: Buffer): {
  type: CatalogType;
  rows: ParsedCatalogRow[];
} {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error("File Excel tidak memiliki sheet");
  }

  const ws = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "" });

  // Find header row containing "ID Barang"
  const headerIdx = rawRows.findIndex(
    (r) => Array.isArray(r) && String(r[0] ?? "").trim().toLowerCase() === "id barang"
  );
  if (headerIdx === -1) {
    throw new Error("Header 'ID Barang' tidak ditemukan. Pastikan format file dari Referensi ARKAS/MARKAS.");
  }

  const header = (rawRows[headerIdx] as unknown[]).map((c) => String(c ?? "").trim().toLowerCase());
  const hasKodeRekening = header[1] === "kode rekening";
  const type: CatalogType =
    sheetName.toLowerCase().includes("modal") || !hasKodeRekening ? "MODAL" : "BARANG_JASA";

  const seen = new Set<string>();
  const rows: ParsedCatalogRow[] = [];

  for (let i = headerIdx + 1; i < rawRows.length; i++) {
    const r = rawRows[i] as unknown[];
    if (!Array.isArray(r)) continue;
    const externalId = String(r[0] ?? "").trim();
    if (!externalId || seen.has(externalId)) continue;

    let accountCode: string;
    let name: string;
    let unit: string;
    let price: bigint;
    let minPrice: bigint;
    let maxPrice: bigint;
    let spendCode: string;
    let category: string;

    if (hasKodeRekening) {
      accountCode = String(r[1] ?? "").trim() || formatAccountCodeFromId(externalId);
      name = cleanCatalogName(String(r[2] ?? ""));
      unit = String(r[3] ?? "").trim();
      price = parseBigIntPrice(r[4]);
      minPrice = parseBigIntPrice(r[5]);
      maxPrice = parseBigIntPrice(r[6]);
      spendCode = String(r[7] ?? "").trim();
      category = String(r[8] ?? "").trim();
    } else {
      accountCode = formatAccountCodeFromId(externalId);
      name = cleanCatalogName(String(r[1] ?? ""));
      unit = String(r[2] ?? "").trim();
      price = parseBigIntPrice(r[3]);
      minPrice = parseBigIntPrice(r[4]);
      maxPrice = parseBigIntPrice(r[5]);
      spendCode = String(r[6] ?? "").trim();
      category = String(r[7] ?? "").trim();
    }

    if (!name) continue;
    seen.add(externalId);
    rows.push({
      externalId,
      type,
      accountCode,
      name,
      unit: unit || "Unit",
      price,
      minPrice,
      maxPrice,
      spendCode,
      category,
    });
  }

  return { type, rows };
}
