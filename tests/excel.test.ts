import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { buildRkasWorkbookBuffer } from "../src/lib/excel";

test("buildRkasWorkbookBuffer creates styled ARKAS 4 sheets, stage sheets, Ringkasan Pagu, and Rincian RKAS", async () => {
  const buf = await buildRkasWorkbookBuffer({
    year: 2026,
    schoolName: "SMA Negeri 1 Contoh",
    npsn: "20100001",
    status: "DISETUJUI",
    fundingSources: [
      { id: 1, code: "BOSP_REGULER", name: "BOSP Reguler", paguTahap1: 100_000_000, paguTahap2: 100_000_000 },
      { id: 2, code: "SILPA", name: "SiLPA", paguTahap1: 10_000_000, paguTahap2: 0 },
    ],
    items: [
      {
        id: 1,
        fundingSourceId: 1,
        fundingSourceName: "BOSP Reguler",
        snpCode: 5,
        activityCode: "05.02.01",
        activityName: "Pengadaan Buku",
        accountCode: "5.2.05.01",
        accountName: "Belanja Modal Buku",
        description: "Buku Teks",
        unit: "Eks",
        unitPrice: 50_000,
        m1: 100, m2: 0, m3: 0, m4: 0, m5: 0, m6: 0,
        m7: 100, m8: 0, m9: 0, m10: 0, m11: 0, m12: 0,
        isSyncedArkas: true,
        reviewNote: "",
      },
    ],
  });

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);

  assert.deepEqual(
    wb.worksheets.map((s) => s.name),
    [
      "Kertas Kerja ARKAS 4",
      "Tahap 1 (Jan-Jun)",
      "Tahap 2 (Jul-Des)",
      "Ringkasan Pagu",
      "Rincian RKAS",
    ]
  );

  // Verify styled ARKAS 4 sheet has official title and colored SNP/SubProgram/Activity rows
  const arkasSheet = wb.getWorksheet("Kertas Kerja ARKAS 4")!;
  assert.match(String(arkasSheet.getCell("A1").value), /KERTAS KERJA/);

  let foundPinkSnp = false;
  let foundTotal = false;
  arkasSheet.eachRow((row) => {
    const fill = row.getCell(4).fill as ExcelJS.FillPattern | undefined;
    if (fill?.fgColor?.argb === "FFFDE2E2") {
      foundPinkSnp = true;
      assert.equal(row.getCell(8).value, 10_000_000);
    }
    if (row.getCell(1).value === "Jumlah") {
      foundTotal = true;
      assert.equal(row.getCell(8).value, 10_000_000);
      assert.equal(row.getCell(9).value, 5_000_000);
      assert.equal(row.getCell(10).value, 5_000_000);
    }
  });
  assert.equal(foundPinkSnp, true);
  assert.equal(foundTotal, true);

  // Verify Tahap 1 sheet grand total is 5_000_000 (Tahap 2 = 0)
  const t1Sheet = wb.getWorksheet("Tahap 1 (Jan-Jun)")!;
  let t1TotalFound = false;
  t1Sheet.eachRow((row) => {
    if (row.getCell(1).value === "Jumlah") {
      t1TotalFound = true;
      assert.equal(row.getCell(8).value, 5_000_000);
      assert.equal(row.getCell(9).value, 5_000_000);
      assert.equal(row.getCell(10).value, 0);
    }
  });
  assert.equal(t1TotalFound, true);

  // Verify Ringkasan Pagu totals
  const summarySheet = wb.getWorksheet("Ringkasan Pagu")!;
  assert.equal(summarySheet.getRow(2).getCell(2).value, "BOSP Reguler");
  assert.equal(summarySheet.getRow(2).getCell(4).value, 5_000_000);
  assert.equal(summarySheet.getRow(2).getCell(7).value, 5_000_000);
  assert.equal(summarySheet.getRow(2).getCell(11).value, 190_000_000);

  // Verify Rincian RKAS
  const detailSheet = wb.getWorksheet("Rincian RKAS")!;
  assert.equal(detailSheet.getRow(2).getCell(3).value, "Belanja Modal (5.2)");
  assert.equal(detailSheet.getRow(2).getCell(27).value, 10_000_000);
  assert.equal(detailSheet.getRow(2).getCell(28).value, "Sudah Salin");
});
