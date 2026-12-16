import * as XLSX from "xlsx";
import {
  SNP_STANDARDS,
  computeFundingSummary,
  computeItemTotals,
  type MonthlyVolumes,
} from "./rkas-rules";

export interface ExportFundingSource {
  id: number;
  code: string;
  name: string;
  paguTahap1: number;
  paguTahap2: number;
}

export interface ExportRkasItem extends MonthlyVolumes {
  fundingSourceId: number;
  fundingSourceName: string;
  snpCode: number;
  activityCode: string;
  activityName: string;
  accountCode: string;
  accountName: string;
  description: string;
  unit: string;
  unitPrice: number;
  isSyncedArkas: boolean;
  reviewNote: string;
}

export interface ExportPayload {
  year: number;
  schoolName: string;
  npsn: string;
  status: string;
  fundingSources: ExportFundingSource[];
  items: ExportRkasItem[];
}

export function buildRkasWorkbookBuffer(payload: ExportPayload): Buffer {
  const wb = XLSX.utils.book_new();
  const snpMap = new Map(SNP_STANDARDS.map((s) => [s.code, s.name]));

  // Sheet 1: Ringkasan Pagu
  let totalPagu1 = 0;
  let totalPagu2 = 0;
  let totalUsed1 = 0;
  let totalUsed2 = 0;

  const summaryRows = payload.fundingSources.map((src) => {
    const srcItems = payload.items.filter((i) => i.fundingSourceId === src.id);
    const s = computeFundingSummary(src, srcItems);
    totalPagu1 += src.paguTahap1;
    totalPagu2 += src.paguTahap2;
    totalUsed1 += s.usedTahap1;
    totalUsed2 += s.usedTahap2;

    return {
      "Kode": src.code,
      "Sumber Dana": src.name,
      "Pagu Tahap 1": src.paguTahap1,
      "Teranggarkan Tahap 1": s.usedTahap1,
      "Sisa Tahap 1": s.remainingTahap1,
      "Pagu Tahap 2": src.paguTahap2,
      "Teranggarkan Tahap 2": s.usedTahap2,
      "Sisa Tahap 2": s.remainingTahap2,
      "Total Pagu": s.paguTotal,
      "Total Teranggarkan": s.usedTotal,
      "Sisa Pagu": s.remainingTotal,
    };
  });

  summaryRows.push({
    "Kode": "TOTAL",
    "Sumber Dana": `TOTAL SEMUA SUMBER DANA (${payload.schoolName} - ${payload.year})`,
    "Pagu Tahap 1": totalPagu1,
    "Teranggarkan Tahap 1": totalUsed1,
    "Sisa Tahap 1": totalPagu1 - totalUsed1,
    "Pagu Tahap 2": totalPagu2,
    "Teranggarkan Tahap 2": totalUsed2,
    "Sisa Tahap 2": totalPagu2 - totalUsed2,
    "Total Pagu": totalPagu1 + totalPagu2,
    "Total Teranggarkan": totalUsed1 + totalUsed2,
    "Sisa Pagu": totalPagu1 + totalPagu2 - (totalUsed1 + totalUsed2),
  });

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, "Ringkasan Pagu");

  // Sheet 2: Rincian RKAS
  const detailRows = payload.items.map((item, idx) => {
    const t = computeItemTotals(item);
    return {
      "No": idx + 1,
      "Sumber Dana": item.fundingSourceName,
      "SNP": `${item.snpCode}. ${snpMap.get(item.snpCode) ?? ""}`,
      "Kode Kegiatan": item.activityCode,
      "Nama Kegiatan": item.activityName,
      "Kode Rekening": item.accountCode,
      "Nama Rekening": item.accountName,
      "Uraian": item.description,
      "Satuan": item.unit,
      "Harga Satuan": item.unitPrice,
      "Jan": item.m1, "Feb": item.m2, "Mar": item.m3,
      "Apr": item.m4, "Mei": item.m5, "Jun": item.m6,
      "Jul": item.m7, "Agu": item.m8, "Sep": item.m9,
      "Okt": item.m10, "Nov": item.m11, "Des": item.m12,
      "Vol Setahun": t.totalVol,
      "Total Tahap 1": t.totalTahap1,
      "Total Tahap 2": t.totalTahap2,
      "Total Setahun": t.totalAnnual,
      "Status ARKAS 4": item.isSyncedArkas ? "Sudah Salin" : "Belum",
      "Catatan Revisi": item.reviewNote,
    };
  });

  const wsDetail = XLSX.utils.json_to_sheet(detailRows);
  XLSX.utils.book_append_sheet(wb, wsDetail, "Rincian RKAS");

  const belanjaType = (accountCode: string) =>
    accountCode.trim().startsWith("5.2") ? "Belanja Modal (5.2)" : "Belanja Operasi (5.1)";

  // Sheet 3: Tahap 1 (Jan-Jun)
  const tahap1Rows = payload.items
    .map((item) => ({ item, t: computeItemTotals(item) }))
    .filter(({ t }) => t.volTahap1 > 0 || t.totalTahap1 > 0)
    .map(({ item, t }, idx) => ({
      "No": idx + 1,
      "Sumber Dana": item.fundingSourceName,
      "Jenis Belanja": belanjaType(item.accountCode),
      "SNP": `${item.snpCode}. ${snpMap.get(item.snpCode) ?? ""}`,
      "Kode Kegiatan": item.activityCode,
      "Nama Kegiatan": item.activityName,
      "Kode Rekening": item.accountCode,
      "Nama Rekening": item.accountName,
      "Uraian": item.description,
      "Satuan": item.unit,
      "Harga Satuan": item.unitPrice,
      "Jan": item.m1, "Feb": item.m2, "Mar": item.m3,
      "Apr": item.m4, "Mei": item.m5, "Jun": item.m6,
      "Vol Tahap 1": t.volTahap1,
      "Total Tahap 1": t.totalTahap1,
    }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tahap1Rows), "Tahap 1 (Jan-Jun)");

  // Sheet 4: Tahap 2 (Jul-Des)
  const tahap2Rows = payload.items
    .map((item) => ({ item, t: computeItemTotals(item) }))
    .filter(({ t }) => t.volTahap2 > 0 || t.totalTahap2 > 0)
    .map(({ item, t }, idx) => ({
      "No": idx + 1,
      "Sumber Dana": item.fundingSourceName,
      "Jenis Belanja": belanjaType(item.accountCode),
      "SNP": `${item.snpCode}. ${snpMap.get(item.snpCode) ?? ""}`,
      "Kode Kegiatan": item.activityCode,
      "Nama Kegiatan": item.activityName,
      "Kode Rekening": item.accountCode,
      "Nama Rekening": item.accountName,
      "Uraian": item.description,
      "Satuan": item.unit,
      "Harga Satuan": item.unitPrice,
      "Jul": item.m7, "Agu": item.m8, "Sep": item.m9,
      "Okt": item.m10, "Nov": item.m11, "Des": item.m12,
      "Vol Tahap 2": t.volTahap2,
      "Total Tahap 2": t.totalTahap2,
    }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tahap2Rows), "Tahap 2 (Jul-Des)");

  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}
