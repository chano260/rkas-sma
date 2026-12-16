import ExcelJS from "exceljs";
import {
  SNP_STANDARDS,
  STATUS_LABELS,
  computeFundingSummary,
  computeItemTotals,
  type MonthlyVolumes,
} from "./rkas-rules";
import {
  buildArkasWorksheet,
  type WorksheetStage,
} from "./arkas-worksheet";

export interface ExportFundingSource {
  id: number;
  code: string;
  name: string;
  paguTahap1: number;
  paguTahap2: number;
}

export interface ExportRkasItem extends MonthlyVolumes {
  id?: number;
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
  reviewBy?: string;
}

export interface ExportPayload {
  year: number;
  schoolName: string;
  npsn: string;
  status: string;
  fundingSources: ExportFundingSource[];
  items: ExportRkasItem[];
  stage?: WorksheetStage;
  belanjaFilter?: "ALL" | "5.1" | "5.2";
  hideEmptySources?: boolean;
}

const SOURCE_REVENUE_CODE: Record<string, string> = {
  BOSP_REGULER: "4.3.1.01.",
  BOSP_KINERJA: "4.3.1.02.",
  BOSDA_PROV: "4.3.1.03.",
  KOMITE: "4.3.2.01.",
  SILPA: "4.3.9.01.",
  LAINNYA: "4.3.9.99.",
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FF0F172A" } },
  left: { style: "thin", color: { argb: "FF0F172A" } },
  bottom: { style: "thin", color: { argb: "FF0F172A" } },
  right: { style: "thin", color: { argb: "FF0F172A" } },
};

const NUM_FMT = "#,##0";

function solidFill(argb: string): ExcelJS.Fill {
  return { type: "pattern", pattern: "solid", fgColor: { argb } };
}

function stagePagu(src: ExportFundingSource, stage: WorksheetStage): number {
  if (stage === "TAHAP1") return src.paguTahap1;
  if (stage === "TAHAP2") return src.paguTahap2;
  return src.paguTahap1 + src.paguTahap2;
}

function stageLabel(stage: WorksheetStage): string {
  if (stage === "TAHAP1") return "I (Januari - Juni)";
  if (stage === "TAHAP2") return "II (Juli - Desember)";
  return "I dan II";
}

function addArkasWorksheetSheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  payload: ExportPayload,
  stage: WorksheetStage
) {
  const ws = wb.addWorksheet(sheetName, {
    pageSetup: {
      paperSize: 9, // A4
      orientation: "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
  });

  ws.columns = [
    { width: 7 },  // A: No. Urut
    { width: 20 }, // B: Kode Rekening
    { width: 12 }, // C: Kode Program
    { width: 46 }, // D: Uraian
    { width: 10 }, // E: Volume
    { width: 13 }, // F: Satuan
    { width: 15 }, // G: Tarif Harga
    { width: 16 }, // H: Jumlah
    { width: 15 }, // I: Tahap 1
    { width: 15 }, // J: Tahap 2
  ];

  // Official Title
  ws.mergeCells("A1:J1");
  const titleCell = ws.getCell("A1");
  titleCell.value = "KERTAS KERJA RENCANA KEGIATAN DAN ANGGARAN SEKOLAH (RKAS) PER TAHAP";
  titleCell.font = { name: "Calibri", size: 12, bold: true };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 20;

  ws.mergeCells("A2:J2");
  const yearCell = ws.getCell("A2");
  yearCell.value = `TAHUN ANGGARAN : ${payload.year}`;
  yearCell.font = { name: "Calibri", size: 11, bold: true };
  yearCell.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(2).height = 18;

  // School Identity
  const statusText = STATUS_LABELS[payload.status as keyof typeof STATUS_LABELS] ?? payload.status;
  const metaRows: Array<[string, string]> = [
    ["NPSN", payload.npsn || "-"],
    ["Nama Sekolah", payload.schoolName.toUpperCase()],
    ["Status Dokumen", statusText],
    ["Tahap", stageLabel(stage)],
  ];
  let r = 4;
  for (const [label, val] of metaRows) {
    ws.mergeCells(`A${r}:B${r}`);
    ws.getCell(`A${r}`).value = label;
    ws.getCell(`A${r}`).font = { name: "Calibri", size: 10 };
    ws.mergeCells(`C${r}:J${r}`);
    ws.getCell(`C${r}`).value = `: ${val}`;
    ws.getCell(`C${r}`).font = { name: "Calibri", size: 10, bold: label === "Nama Sekolah" };
    r++;
  }

  // A. PENERIMAAN
  r += 1;
  ws.getCell(`A${r}`).value = "A. PENERIMAAN";
  ws.getCell(`A${r}`).font = { name: "Calibri", size: 10, bold: true };
  r++;
  ws.getCell(`A${r}`).value = "Sumber Dana :";
  ws.getCell(`A${r}`).font = { name: "Calibri", size: 10, bold: true };
  r++;

  ws.mergeCells(`A${r}:B${r}`);
  ws.mergeCells(`C${r}:D${r}`);
  ws.mergeCells(`E${r}:G${r}`);
  ws.getCell(`A${r}`).value = "No. Kode";
  ws.getCell(`C${r}`).value = "Penerimaan";
  ws.getCell(`E${r}`).value = "Jumlah";
  for (let col = 1; col <= 7; col++) {
    const cell = ws.getRow(r).getCell(col);
    cell.font = { name: "Calibri", size: 10, bold: true };
    cell.fill = solidFill("FFF1F5F9");
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = THIN_BORDER;
  }
  ws.getRow(r).height = 20;
  r++;

  const hideEmpty = payload.hideEmptySources ?? true;
  const visibleSources = hideEmpty
    ? payload.fundingSources.filter(
        (s) =>
          stagePagu(s, stage) > 0 ||
          payload.items.some((i) => {
            if (i.fundingSourceId !== s.id) return false;
            const t = computeItemTotals(i);
            return stage === "TAHAP1"
              ? t.totalTahap1 > 0
              : stage === "TAHAP2"
              ? t.totalTahap2 > 0
              : t.totalAnnual > 0;
          })
      )
    : payload.fundingSources;

  let totalPenerimaan = 0;
  visibleSources.forEach((src, idx) => {
    const amount = stagePagu(src, stage);
    totalPenerimaan += amount;
    ws.mergeCells(`A${r}:B${r}`);
    ws.mergeCells(`C${r}:D${r}`);
    ws.mergeCells(`E${r}:G${r}`);
    ws.getCell(`A${r}`).value = SOURCE_REVENUE_CODE[src.code] ?? `4.3.9.0${idx + 1}.`;
    ws.getCell(`C${r}`).value = src.name;
    ws.getCell(`E${r}`).value = amount;
    ws.getCell(`A${r}`).alignment = { horizontal: "center", vertical: "middle" };
    ws.getCell(`C${r}`).alignment = { horizontal: "left", vertical: "middle" };
    ws.getCell(`E${r}`).alignment = { horizontal: "right", vertical: "middle" };
    ws.getCell(`E${r}`).numFmt = NUM_FMT;
    for (let col = 1; col <= 7; col++) {
      const cell = ws.getRow(r).getCell(col);
      cell.font = { name: "Calibri", size: 10 };
      cell.border = THIN_BORDER;
    }
    r++;
  });

  ws.mergeCells(`A${r}:D${r}`);
  ws.mergeCells(`E${r}:G${r}`);
  ws.getCell(`A${r}`).value = "Total Penerimaan";
  ws.getCell(`E${r}`).value = totalPenerimaan;
  ws.getCell(`A${r}`).alignment = { horizontal: "left", vertical: "middle" };
  ws.getCell(`E${r}`).alignment = { horizontal: "right", vertical: "middle" };
  ws.getCell(`E${r}`).numFmt = NUM_FMT;
  for (let col = 1; col <= 7; col++) {
    const cell = ws.getRow(r).getCell(col);
    cell.font = { name: "Calibri", size: 10, bold: true };
    cell.fill = solidFill("FFF8FAFC");
    cell.border = THIN_BORDER;
  }
  ws.getRow(r).height = 20;
  r += 2;

  // B. BELANJA
  const belanjaSuffix =
    payload.belanjaFilter === "5.1"
      ? " — BELANJA OPERASI (5.1)"
      : payload.belanjaFilter === "5.2"
      ? " — BELANJA MODAL (5.2)"
      : "";
  ws.getCell(`A${r}`).value = `B. BELANJA${belanjaSuffix}`;
  ws.getCell(`A${r}`).font = { name: "Calibri", size: 10, bold: true };
  r++;

  // 2-row merged ARKAS 4 header
  const h1 = r;
  const h2 = r + 1;
  ws.mergeCells(`A${h1}:A${h2}`);
  ws.mergeCells(`B${h1}:B${h2}`);
  ws.mergeCells(`C${h1}:C${h2}`);
  ws.mergeCells(`D${h1}:D${h2}`);
  ws.mergeCells(`E${h1}:G${h1}`);
  ws.mergeCells(`H${h1}:H${h2}`);
  ws.mergeCells(`I${h1}:J${h1}`);

  ws.getCell(`A${h1}`).value = "No.\nUrut";
  ws.getCell(`B${h1}`).value = "Kode\nRekening";
  ws.getCell(`C${h1}`).value = "Kode\nProgram";
  ws.getCell(`D${h1}`).value = "Uraian";
  ws.getCell(`E${h1}`).value = "Rincian Perhitungan";
  ws.getCell(`H${h1}`).value = "Jumlah";
  ws.getCell(`I${h1}`).value = "Tahap";

  ws.getCell(`E${h2}`).value = "Volume";
  ws.getCell(`F${h2}`).value = "Satuan";
  ws.getCell(`G${h2}`).value = "Tarif Harga";
  ws.getCell(`I${h2}`).value = "1";
  ws.getCell(`J${h2}`).value = "2";

  for (const hr of [h1, h2]) {
    ws.getRow(hr).height = 19;
    for (let col = 1; col <= 10; col++) {
      const cell = ws.getRow(hr).getCell(col);
      cell.font = { name: "Calibri", size: 10, bold: true };
      cell.fill = solidFill("FFF1F5F9");
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      cell.border = THIN_BORDER;
    }
  }
  r = h2 + 1;

  // Build hierarchical ARKAS 4 rows
  const filteredItems = payload.items
    .filter((i) => {
      if (hideEmpty && computeItemTotals(i).totalAnnual <= 0) return false;
      if (payload.belanjaFilter === "5.1" && !i.accountCode.trim().startsWith("5.1")) return false;
      if (payload.belanjaFilter === "5.2" && !i.accountCode.trim().startsWith("5.2")) return false;
      return true;
    })
    .map((item, idx) => ({
      ...item,
      id: item.id ?? idx + 1,
      reviewBy: item.reviewBy ?? "",
    }));

  const worksheet = buildArkasWorksheet(filteredItems, stage);

  for (const row of worksheet.rows) {
    const excelRow = ws.getRow(r);
    if (row.kind === "snp" || row.kind === "subprogram" || row.kind === "activity") {
      const fillArgb =
        row.kind === "snp"
          ? "FFFDE2E2"
          : row.kind === "subprogram"
          ? "FFDCFCE7"
          : "FFFEF9C3";

      excelRow.getCell(1).value = `${row.rowNo}.`;
      excelRow.getCell(3).value = row.programCode;
      excelRow.getCell(4).value = row.label;
      excelRow.getCell(8).value = row.total;
      excelRow.getCell(9).value = row.tahap1;
      excelRow.getCell(10).value = row.tahap2;

      for (let col = 1; col <= 10; col++) {
        const cell = excelRow.getCell(col);
        cell.font = { name: "Calibri", size: 10, bold: true };
        cell.fill = solidFill(fillArgb);
        cell.border = THIN_BORDER;
        cell.alignment = {
          horizontal: col === 1 ? "center" : col >= 8 ? "right" : "left",
          vertical: "middle",
          wrapText: col === 4,
        };
        if (col >= 8) cell.numFmt = NUM_FMT;
      }
    } else {
      excelRow.getCell(1).value = `${row.rowNo}.`;
      excelRow.getCell(2).value = row.accountCode;
      excelRow.getCell(3).value = row.programCode;
      excelRow.getCell(4).value = row.description;
      excelRow.getCell(5).value = row.volume;
      excelRow.getCell(6).value = row.unit;
      excelRow.getCell(7).value = row.unitPrice;
      excelRow.getCell(8).value = row.total;
      excelRow.getCell(9).value = row.tahap1;
      excelRow.getCell(10).value = row.tahap2;

      for (let col = 1; col <= 10; col++) {
        const cell = excelRow.getCell(col);
        cell.font = { name: "Calibri", size: 10 };
        cell.border = THIN_BORDER;
        cell.alignment = {
          horizontal:
            col === 1
              ? "center"
              : col === 5 || col >= 7
              ? "right"
              : "left",
          vertical: "middle",
          wrapText: col === 2 || col === 4 || col === 6,
        };
        if (col === 5 || col >= 7) cell.numFmt = NUM_FMT;
      }
    }
    r++;
  }

  // Jumlah Total Row
  ws.mergeCells(`A${r}:G${r}`);
  ws.getCell(`A${r}`).value = "Jumlah";
  ws.getCell(`H${r}`).value = worksheet.grandTotal;
  ws.getCell(`I${r}`).value = worksheet.grandTahap1;
  ws.getCell(`J${r}`).value = worksheet.grandTahap2;
  ws.getRow(r).height = 20;
  for (let col = 1; col <= 10; col++) {
    const cell = ws.getRow(r).getCell(col);
    cell.font = { name: "Calibri", size: 10, bold: true };
    cell.fill = solidFill("FFF1F5F9");
    cell.border = THIN_BORDER;
    cell.alignment = {
      horizontal: col <= 7 ? "center" : "right",
      vertical: "middle",
    };
    if (col >= 8) cell.numFmt = NUM_FMT;
  }

  // Signature block (3 columns)
  r += 3;
  const todayFormatted = new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  ws.mergeCells(`H${r}:J${r}`);
  ws.getCell(`H${r}`).value = todayFormatted;
  ws.getCell(`H${r}`).font = { name: "Calibri", size: 10 };
  ws.getCell(`H${r}`).alignment = { horizontal: "center" };
  r++;

  ws.mergeCells(`A${r}:C${r}`);
  ws.mergeCells(`D${r}:G${r}`);
  ws.mergeCells(`H${r}:J${r}`);
  ws.getCell(`A${r}`).value = "Komite Sekolah";
  ws.getCell(`D${r}`).value = "Kepala Sekolah";
  ws.getCell(`H${r}`).value = "Bendahara Sekolah";
  for (const colRef of [`A${r}`, `D${r}`, `H${r}`]) {
    ws.getCell(colRef).font = { name: "Calibri", size: 10, bold: true };
    ws.getCell(colRef).alignment = { horizontal: "center" };
  }

  r += 4;
  ws.mergeCells(`A${r}:C${r}`);
  ws.mergeCells(`D${r}:G${r}`);
  ws.mergeCells(`H${r}:J${r}`);
  ws.getCell(`A${r}`).value = "( ........................................ )";
  ws.getCell(`D${r}`).value = "NIP: ....................................";
  ws.getCell(`H${r}`).value = "NIP: ....................................";
  for (const colRef of [`A${r}`, `D${r}`, `H${r}`]) {
    ws.getCell(colRef).font = { name: "Calibri", size: 10 };
    ws.getCell(colRef).alignment = { horizontal: "center" };
  }
}

export async function buildRkasWorkbookBuffer(payload: ExportPayload): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "RKAS SMA Multi-User";
  wb.created = new Date();

  const snpMap = new Map(SNP_STANDARDS.map((s) => [s.code, s.name]));
  const primaryStage = payload.stage ?? "ALL";

  // Sheet 1..3: Official Styled ARKAS 4 Worksheets (matching the web print view)
  addArkasWorksheetSheet(wb, "Kertas Kerja ARKAS 4", payload, primaryStage);
  addArkasWorksheetSheet(wb, "Tahap 1 (Jan-Jun)", payload, "TAHAP1");
  addArkasWorksheetSheet(wb, "Tahap 2 (Jul-Des)", payload, "TAHAP2");

  // Sheet 4: Ringkasan Pagu
  const wsSummary = wb.addWorksheet("Ringkasan Pagu");
  const summaryHeaders = [
    "Kode",
    "Sumber Dana",
    "Pagu Tahap 1",
    "Teranggarkan Tahap 1",
    "Sisa Tahap 1",
    "Pagu Tahap 2",
    "Teranggarkan Tahap 2",
    "Sisa Tahap 2",
    "Total Pagu",
    "Total Teranggarkan",
    "Sisa Pagu",
  ];
  wsSummary.columns = [
    { width: 16 },
    { width: 28 },
    { width: 16 },
    { width: 18 },
    { width: 16 },
    { width: 16 },
    { width: 18 },
    { width: 16 },
    { width: 16 },
    { width: 18 },
    { width: 16 },
  ];
  const shRow = wsSummary.addRow(summaryHeaders);
  shRow.height = 24;
  shRow.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = solidFill("FF2D3C8E");
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = THIN_BORDER;
  });

  let totalPagu1 = 0;
  let totalPagu2 = 0;
  let totalUsed1 = 0;
  let totalUsed2 = 0;

  for (const src of payload.fundingSources) {
    const srcItems = payload.items.filter((i) => i.fundingSourceId === src.id);
    const s = computeFundingSummary(src, srcItems);
    totalPagu1 += src.paguTahap1;
    totalPagu2 += src.paguTahap2;
    totalUsed1 += s.usedTahap1;
    totalUsed2 += s.usedTahap2;

    const row = wsSummary.addRow([
      src.code,
      src.name,
      src.paguTahap1,
      s.usedTahap1,
      s.remainingTahap1,
      src.paguTahap2,
      s.usedTahap2,
      s.remainingTahap2,
      s.paguTotal,
      s.usedTotal,
      s.remainingTotal,
    ]);
    row.eachCell((cell, colNumber) => {
      cell.font = { name: "Calibri", size: 10 };
      cell.border = THIN_BORDER;
      if (colNumber >= 3) {
        cell.numFmt = NUM_FMT;
        cell.alignment = { horizontal: "right", vertical: "middle" };
      }
    });
  }

  const totalRow = wsSummary.addRow([
    "TOTAL",
    `TOTAL SEMUA SUMBER DANA (${payload.schoolName} - ${payload.year})`,
    totalPagu1,
    totalUsed1,
    totalPagu1 - totalUsed1,
    totalPagu2,
    totalUsed2,
    totalPagu2 - totalUsed2,
    totalPagu1 + totalPagu2,
    totalUsed1 + totalUsed2,
    totalPagu1 + totalPagu2 - (totalUsed1 + totalUsed2),
  ]);
  totalRow.eachCell((cell, colNumber) => {
    cell.font = { name: "Calibri", size: 10, bold: true };
    cell.fill = solidFill("FFEEF2FF");
    cell.border = THIN_BORDER;
    if (colNumber >= 3) {
      cell.numFmt = NUM_FMT;
      cell.alignment = { horizontal: "right", vertical: "middle" };
    }
  });

  // Sheet 5: Rincian RKAS (12-month detail for filtering/sorting)
  const wsDetail = wb.addWorksheet("Rincian RKAS", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  const detailHeaders = [
    "No",
    "Sumber Dana",
    "Jenis Belanja",
    "SNP",
    "Kode Kegiatan",
    "Nama Kegiatan",
    "Kode Rekening",
    "Nama Rekening",
    "Uraian",
    "Satuan",
    "Harga Satuan",
    "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
    "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
    "Vol Setahun",
    "Total Tahap 1",
    "Total Tahap 2",
    "Total Setahun",
    "Status ARKAS 4",
    "Catatan Revisi",
  ];
  wsDetail.columns = [
    { width: 6 },  { width: 18 }, { width: 20 }, { width: 26 }, { width: 13 },
    { width: 32 }, { width: 20 }, { width: 28 }, { width: 36 }, { width: 12 },
    { width: 14 },
    { width: 6 }, { width: 6 }, { width: 6 }, { width: 6 }, { width: 6 }, { width: 6 },
    { width: 6 }, { width: 6 }, { width: 6 }, { width: 6 }, { width: 6 }, { width: 6 },
    { width: 12 }, { width: 15 }, { width: 15 }, { width: 16 }, { width: 14 }, { width: 24 },
  ];
  const dhRow = wsDetail.addRow(detailHeaders);
  dhRow.height = 24;
  dhRow.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = solidFill("FF2D3C8E");
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = THIN_BORDER;
  });

  payload.items.forEach((item, idx) => {
    const t = computeItemTotals(item);
    const belanjaType = item.accountCode.trim().startsWith("5.2")
      ? "Belanja Modal (5.2)"
      : "Belanja Operasi (5.1)";
    const row = wsDetail.addRow([
      idx + 1,
      item.fundingSourceName,
      belanjaType,
      `${item.snpCode}. ${snpMap.get(item.snpCode) ?? ""}`,
      item.activityCode,
      item.activityName,
      item.accountCode,
      item.accountName,
      item.description,
      item.unit,
      item.unitPrice,
      item.m1, item.m2, item.m3, item.m4, item.m5, item.m6,
      item.m7, item.m8, item.m9, item.m10, item.m11, item.m12,
      t.totalVol,
      t.totalTahap1,
      t.totalTahap2,
      t.totalAnnual,
      item.isSyncedArkas ? "Sudah Salin" : "Belum",
      item.reviewNote,
    ]);
    row.eachCell((cell, colNumber) => {
      cell.font = { name: "Calibri", size: 10 };
      cell.border = THIN_BORDER;
      if (colNumber === 11 || (colNumber >= 24 && colNumber <= 27)) {
        cell.numFmt = NUM_FMT;
        cell.alignment = { horizontal: "right", vertical: "middle" };
      } else if (colNumber === 1 || (colNumber >= 12 && colNumber <= 23)) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      }
    });
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
