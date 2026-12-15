export type UserRole = "OPERATOR" | "BENDAHARA" | "KEPSEK";

export type FiscalStatus =
  | "DRAFT"
  | "REVIEW_BENDAHARA"
  | "MENUNGGU_ACC_KEPSEK"
  | "DISETUJUI"
  | "REVISI";

export const ROLE_LABELS: Record<UserRole, string> = {
  OPERATOR: "Operator ARKAS",
  BENDAHARA: "Bendahara Sekolah",
  KEPSEK: "Kepala Sekolah",
};

export const STATUS_LABELS: Record<FiscalStatus, string> = {
  DRAFT: "Draft Penyusunan",
  REVISI: "Perlu Revisi",
  REVIEW_BENDAHARA: "Review Bendahara",
  MENUNGGU_ACC_KEPSEK: "Menunggu ACC Kepsek",
  DISETUJUI: "Disetujui (Terkunci)",
};

export const MONTH_LABELS = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
] as const;

export const SNP_STANDARDS: ReadonlyArray<{ code: number; name: string }> = [
  { code: 1, name: "Pengembangan Kompetensi Lulusan" },
  { code: 2, name: "Pengembangan Standar Isi" },
  { code: 3, name: "Pengembangan Standar Proses" },
  { code: 4, name: "Pengembangan Pendidik dan Tenaga Kependidikan" },
  { code: 5, name: "Pengembangan Sarana dan Prasarana Sekolah" },
  { code: 6, name: "Pengembangan Standar Pengelolaan" },
  { code: 7, name: "Pengembangan Standar Pembiayaan" },
  { code: 8, name: "Pengembangan dan Implementasi Sistem Penilaian" },
];

export const DEFAULT_SMA_FUNDING_SOURCES = [
  { code: "BOSP_REGULER", name: "BOSP Reguler" },
  { code: "BOSP_KINERJA", name: "BOSP Kinerja" },
  { code: "BOSDA_PROV", name: "BOSDA / BOP Provinsi" },
  { code: "KOMITE", name: "Komite / Sumbangan" },
  { code: "SILPA", name: "SiLPA Tahun Sebelumnya" },
  { code: "LAINNYA", name: "Sumber Dana Lainnya" },
] as const;

export interface MonthlyVolumes {
  m1: number; m2: number; m3: number; m4: number; m5: number; m6: number;
  m7: number; m8: number; m9: number; m10: number; m11: number; m12: number;
}

export interface ItemAmountLike extends MonthlyVolumes {
  unitPrice: number;
}

export interface ValidatedItemInput extends MonthlyVolumes {
  fundingSourceId: number;
  snpCode: number;
  activityCode: string;
  activityName: string;
  accountCode: string;
  accountName: string;
  description: string;
  unit: string;
  unitPrice: number;
  productUrl: string;
}

export function computeItemTotals(item: ItemAmountLike) {
  const volTahap1 = item.m1 + item.m2 + item.m3 + item.m4 + item.m5 + item.m6;
  const volTahap2 = item.m7 + item.m8 + item.m9 + item.m10 + item.m11 + item.m12;
  const totalVol = volTahap1 + volTahap2;
  const totalTahap1 = volTahap1 * item.unitPrice;
  const totalTahap2 = volTahap2 * item.unitPrice;
  const totalAnnual = totalTahap1 + totalTahap2;
  return { volTahap1, volTahap2, totalVol, totalTahap1, totalTahap2, totalAnnual };
}

function isNonNegativeInt(val: unknown): val is number {
  return typeof val === "number" && Number.isInteger(val) && val >= 0;
}

function nonEmptyString(val: unknown): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function validateItemInput(
  input: unknown
): { ok: true; data: ValidatedItemInput } | { ok: false; error: string } {
  if (!input || typeof input !== "object") {
    return { ok: false, error: "Payload tidak valid" };
  }
  const obj = input as Record<string, unknown>;

  const fundingSourceId = Number(obj.fundingSourceId);
  if (!Number.isInteger(fundingSourceId) || fundingSourceId <= 0) {
    return { ok: false, error: "Sumber dana wajib dipilih" };
  }

  const snpCode = Number(obj.snpCode);
  if (!Number.isInteger(snpCode) || snpCode < 1 || snpCode > 8) {
    return { ok: false, error: "Standar SNP harus antara 1 sampai 8" };
  }

  const activityCode = nonEmptyString(obj.activityCode);
  const activityName = nonEmptyString(obj.activityName);
  const accountCode = nonEmptyString(obj.accountCode);
  const accountName = nonEmptyString(obj.accountName);
  const description = nonEmptyString(obj.description);
  const unit = nonEmptyString(obj.unit);

  if (!activityCode || !activityName || !accountCode || !accountName || !description || !unit) {
    return { ok: false, error: "Kode kegiatan, nama kegiatan, kode rekening, uraian, dan satuan wajib diisi" };
  }

  const unitPrice = Number(obj.unitPrice);
  if (!isNonNegativeInt(unitPrice)) {
    return { ok: false, error: "Harga satuan harus bilangan bulat >= 0" };
  }

  const rawUrl = typeof obj.productUrl === "string" ? obj.productUrl.trim() : "";
  if (rawUrl) {
    if (rawUrl.length > 500) {
      return { ok: false, error: "Link produk maksimal 500 karakter" };
    }
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return { ok: false, error: "Link produk harus diawali https:// atau http://" };
      }
    } catch {
      return { ok: false, error: "Format link produk tidak valid (contoh: https://...)" };
    }
  }

  const months: Record<string, number> = {};
  for (let i = 1; i <= 12; i++) {
    const key = `m${i}`;
    const raw = obj[key] === undefined || obj[key] === "" ? 0 : Number(obj[key]);
    if (!isNonNegativeInt(raw)) {
      return { ok: false, error: `Volume bulan ke-${i} harus bilangan bulat >= 0` };
    }
    months[key] = raw;
  }

  return {
    ok: true,
    data: {
      fundingSourceId,
      snpCode,
      activityCode,
      activityName,
      accountCode,
      accountName,
      description,
      unit,
      unitPrice,
      productUrl: rawUrl,
      m1: months.m1, m2: months.m2, m3: months.m3, m4: months.m4,
      m5: months.m5, m6: months.m6, m7: months.m7, m8: months.m8,
      m9: months.m9, m10: months.m10, m11: months.m11, m12: months.m12,
    },
  };
}

export function computeFundingSummary(
  source: { paguTahap1: number; paguTahap2: number },
  items: ItemAmountLike[]
) {
  let usedTahap1 = 0;
  let usedTahap2 = 0;
  for (const item of items) {
    const t = computeItemTotals(item);
    usedTahap1 += t.totalTahap1;
    usedTahap2 += t.totalTahap2;
  }
  const paguTotal = source.paguTahap1 + source.paguTahap2;
  const usedTotal = usedTahap1 + usedTahap2;
  const remainingTahap1 = source.paguTahap1 - usedTahap1;
  const remainingTahap2 = source.paguTahap2 - usedTahap2;
  const remainingTotal = paguTotal - usedTotal;

  return {
    paguTotal,
    usedTahap1,
    usedTahap2,
    usedTotal,
    remainingTahap1,
    remainingTahap2,
    remainingTotal,
    isOverTahap1: remainingTahap1 < 0,
    isOverTahap2: remainingTahap2 < 0,
    isOverTotal: remainingTotal < 0,
  };
}

export function canEditBudget(role: UserRole, status: FiscalStatus): boolean {
  return role === "OPERATOR" && (status === "DRAFT" || status === "REVISI");
}

export function canReviewItem(role: UserRole, status: FiscalStatus): boolean {
  if (role === "BENDAHARA" && status === "REVIEW_BENDAHARA") return true;
  if (role === "KEPSEK" && status === "MENUNGGU_ACC_KEPSEK") return true;
  return false;
}

export function canToggleArkasSync(role: UserRole, status: FiscalStatus): boolean {
  return role === "OPERATOR" && status === "DISETUJUI";
}

export function canTransitionStatus(
  role: UserRole,
  from: FiscalStatus,
  to: FiscalStatus
): boolean {
  if (role === "OPERATOR") {
    if ((from === "DRAFT" || from === "REVISI") && to === "REVIEW_BENDAHARA") return true;
    // Allow operator to withdraw accidental submission before Bendahara forwards it
    if (from === "REVIEW_BENDAHARA" && to === "DRAFT") return true;
    return false;
  }
  if (role === "BENDAHARA") {
    return from === "REVIEW_BENDAHARA" && (to === "MENUNGGU_ACC_KEPSEK" || to === "REVISI");
  }
  if (role === "KEPSEK") {
    if (from === "MENUNGGU_ACC_KEPSEK" && (to === "DISETUJUI" || to === "REVISI")) return true;
    if (from === "DISETUJUI" && to === "REVISI") return true;
  }
  return false;
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}
