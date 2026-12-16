import test from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { buildRkasWorkbookBuffer } from "../src/lib/excel";

test("buildRkasWorkbookBuffer creates Ringkasan Pagu and Rincian RKAS sheets with exact totals", () => {
  const buf = buildRkasWorkbookBuffer({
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

  const wb = XLSX.read(buf, { type: "buffer" });
  assert.deepEqual(wb.SheetNames, [
    "Ringkasan Pagu",
    "Rincian RKAS",
    "Tahap 1 (Jan-Jun)",
    "Tahap 2 (Jul-Des)",
  ]);

  const summaryRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets["Ringkasan Pagu"]);
  assert.equal(summaryRows.length, 3); // 2 sources + 1 TOTAL row
  assert.equal(summaryRows[0]["Sumber Dana"], "BOSP Reguler");
  assert.equal(summaryRows[0]["Teranggarkan Tahap 1"], 5_000_000);
  assert.equal(summaryRows[0]["Teranggarkan Tahap 2"], 5_000_000);
  assert.equal(summaryRows[0]["Sisa Pagu"], 190_000_000);

  const detailRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets["Rincian RKAS"]);
  assert.equal(detailRows.length, 1);
  assert.equal(detailRows[0]["Total Setahun"], 10_000_000);
  assert.equal(detailRows[0]["Status ARKAS 4"], "Sudah Salin");

  const t1Rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets["Tahap 1 (Jan-Jun)"]);
  assert.equal(t1Rows.length, 1);
  assert.equal(t1Rows[0]["Vol Tahap 1"], 100);
  assert.equal(t1Rows[0]["Total Tahap 1"], 5_000_000);
  assert.equal(t1Rows[0]["Jenis Belanja"], "Belanja Modal (5.2)");

  const t2Rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets["Tahap 2 (Jul-Des)"]);
  assert.equal(t2Rows.length, 1);
  assert.equal(t2Rows[0]["Vol Tahap 2"], 100);
  assert.equal(t2Rows[0]["Total Tahap 2"], 5_000_000);
});
