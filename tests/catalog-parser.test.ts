import test from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import {
  formatAccountCodeFromId,
  parseBigIntPrice,
  parseCatalogWorkbook,
} from "../src/lib/catalog-parser";

test("formatAccountCodeFromId formats 12-digit trailing account code", () => {
  assert.equal(
    formatAccountCodeFromId("1.1.12.01.03.0011.00157-1-520219010006"),
    "5.2.02.19.01.0006"
  );
  assert.equal(
    formatAccountCodeFromId("8.1.01.01.09.0002.00007-4-510202020021"),
    "5.1.02.02.02.0021"
  );
});

test("parseBigIntPrice handles huge Rupiah values and comma strings", () => {
  assert.equal(parseBigIntPrice("99,000,000,000,000"), 99000000000000n);
  assert.equal(parseBigIntPrice(110000), 110000n);
  assert.equal(parseBigIntPrice(-500), 0n);
});

test("parseCatalogWorkbook parses both Referensi Barang Jasa and Referensi Barang Modal", () => {
  // Barang Jasa format (10 columns with Kode Rekening)
  const wbJasa = XLSX.utils.book_new();
  const wsJasa = XLSX.utils.aoa_to_sheet([
    ["Referensi Barang Jasa - Manajemen Aplikasi RKAS"],
    ["ID Barang", "Kode Rekening", "Nama Barang", "Satuan", "Harga Barang", "Harga Minimal", "Harga Maksimal", "Kode Belanja", "Kategori", "Digunakan RKAS"],
    ["1.1.12.01.03.0002.00027-1-510201010025", "5.1.02.01.01.0025", "Kertas HVS A4 80 g-", "Rim", "55,000", "0", "55,000", "BHP", "ATK", "0"],
  ]);
  XLSX.utils.book_append_sheet(wbJasa, wsJasa, "Referensi Barang Jasa");
  const jasaRes = parseCatalogWorkbook(Buffer.from(XLSX.write(wbJasa, { type: "buffer", bookType: "xlsx" })));
  assert.equal(jasaRes.type, "BARANG_JASA");
  assert.equal(jasaRes.rows.length, 1);
  assert.equal(jasaRes.rows[0].accountCode, "5.1.02.01.01.0025");
  assert.equal(jasaRes.rows[0].name, "Kertas HVS A4 80 g");
  assert.equal(jasaRes.rows[0].price, 55000n);

  // Barang Modal format (9 columns, accountCode derived from ID Barang)
  const wbModal = XLSX.utils.book_new();
  const wsModal = XLSX.utils.aoa_to_sheet([
    ["Referensi Barang Modal - Manajemen Aplikasi RKAS"],
    ["ID Barang", "Nama Barang", "Satuan", "Harga Barang", "Harga Minimal", "Harga Maksimal", "Kode Belanja", "Kategori", "Digunakan RKAS"],
    ["1.3.02.10.01.0002.00010-1-520210010002", "Laptop-Processor AMD Ryzen 5-", "Unit", "15,000,000", "0", "15,000,000", "", "", "0"],
  ]);
  XLSX.utils.book_append_sheet(wbModal, wsModal, "Referensi Barang Modal");
  const modalRes = parseCatalogWorkbook(Buffer.from(XLSX.write(wbModal, { type: "buffer", bookType: "xlsx" })));
  assert.equal(modalRes.type, "MODAL");
  assert.equal(modalRes.rows.length, 1);
  assert.equal(modalRes.rows[0].accountCode, "5.2.02.10.01.0002");
  assert.equal(modalRes.rows[0].name, "Laptop-Processor AMD Ryzen 5");
  assert.equal(modalRes.rows[0].price, 15000000n);
});
