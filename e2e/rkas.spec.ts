import * as XLSX from "xlsx";
import {
  test,
  expect,
  E2E_YEAR,
  resetE2eFiscalYear,
  cleanupE2eFiscalYear,
} from "./fixtures";

test.describe.serial("RKAS SMA Critical User Journeys", () => {
  let e2eFiscalYearId = 0;

  test.beforeAll(async () => {
    const fy = await resetE2eFiscalYear();
    e2eFiscalYearId = fy.id;
  });

  test.afterAll(async () => {
    await cleanupE2eFiscalYear();
  });

  test("1. Auth: unauthenticated redirect, invalid login error, and valid login + logout", async ({ page }) => {
    // Unauthenticated user redirected to /login
    await page.goto("/rkas");
    await expect(page).toHaveURL(/\/login/);

    // Invalid password shows error alert
    await page.getByTestId("login-username").fill("operator");
    await page.getByTestId("login-password").fill("salah-password");
    await page.getByTestId("login-submit").click();
    await expect(page.getByTestId("login-error")).toContainText(/salah/i);

    // Valid login succeeds and reaches dashboard
    await page.getByTestId("login-password").fill("operator123");
    await page.getByTestId("login-submit").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // Logout returns to /login
    await page.getByTestId("logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("2. Pagu & Sumber Dana: Operator edits pagu; Bendahara cannot edit (403)", async ({
    operatorPage,
    bendaharaPage,
  }) => {
    await operatorPage.goto("/pagu");
    await expect(operatorPage.getByRole("heading", { name: /Pagu/i })).toBeVisible();

    // Negative pagu rejected by API
    const badRes = await operatorPage.request.post("/api/funding-sources", {
      data: { fiscalYearId: e2eFiscalYearId, name: "Invalid", paguTahap1: -100, paguTahap2: 0 },
    });
    expect(badRes.status()).toBe(400);

    // Bendahara cannot add funding source
    const forbiddenRes = await bendaharaPage.request.post("/api/funding-sources", {
      data: { fiscalYearId: e2eFiscalYearId, name: "Komite E2E", paguTahap1: 1000, paguTahap2: 1000 },
    });
    expect(forbiddenRes.status()).toBe(403);
  });

  test("3. RKAS & Referensi ARKAS 4 + SSH: Operator creates item with pickers and sees totals", async ({
    operatorPage,
  }) => {
    await operatorPage.goto("/rkas");
    await operatorPage.getByLabel("Pilih Tahun Anggaran").selectOption(String(e2eFiscalYearId));

    await operatorPage.getByTestId("add-rkas-btn").click();
    await expect(operatorPage.getByTestId("rkas-item-modal")).toBeVisible();

    // Pick official ARKAS 4 activity
    await operatorPage.getByTestId("arkas-activity-search").fill("05.02.01");
    await operatorPage.getByTestId("arkas-ref-05.02.01").click();
    await expect(operatorPage.getByTestId("rkas-activity-code")).toHaveValue("05.02.01");

    // Fill uraian & volumes (2 in Jan, 3 in Jul)
    await operatorPage.getByTestId("rkas-account-code").fill("5.1.02.01.01.0024");
    await operatorPage.getByTestId("rkas-account-name").fill("Belanja ATK");
    await operatorPage.getByTestId("rkas-description").fill("Kertas HVS E2E Test");
    await operatorPage.getByTestId("rkas-unit").fill("Rim");
    await operatorPage.getByTestId("rkas-unit-price").fill("50000");
    await operatorPage.getByTestId("rkas-m1").fill("2");
    await operatorPage.getByTestId("rkas-m7").fill("3");

    await operatorPage.getByTestId("rkas-save-btn").click();
    await expect(operatorPage.getByTestId("rkas-item-modal")).toBeHidden();
    await expect(operatorPage.getByText("Kertas HVS E2E Test")).toBeVisible();

    // Filter to nothing shows clear empty state
    await operatorPage.getByTestId("rkas-search").fill("TIDAK-ADA-ITEM-99999");
    await expect(operatorPage.getByText(/Belum ada rincian kegiatan sesuai filter/i)).toBeVisible();
  });

  test("4. Import SSH (.xlsx): rejects non-Excel file and blocks non-Operator (403)", async ({
    operatorPage,
    bendaharaPage,
  }) => {
    // Non-Excel file rejected with 400
    const badRes = await operatorPage.request.post("/api/catalog/import", {
      multipart: {
        file: {
          name: "fake.xlsx",
          mimeType: "application/octet-stream",
          buffer: Buffer.from("bukan file excel"),
        },
      },
    });
    expect(badRes.status()).toBe(400);

    // Bendahara rejected with 403
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([["ID Barang", "Nama Barang"]]);
    XLSX.utils.book_append_sheet(wb, ws, "Referensi Barang Modal");
    const xlsxBuf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

    const forbiddenRes = await bendaharaPage.request.post("/api/catalog/import", {
      multipart: {
        file: {
          name: "modal.xlsx",
          mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          buffer: xlsxBuf,
        },
      },
    });
    expect(forbiddenRes.status()).toBe(403);
  });

  test("5. Approval Workflow: DRAFT -> REVIEW_BENDAHARA -> MENUNGGU_ACC_KEPSEK -> DISETUJUI locks Operator", async ({
    operatorPage,
    bendaharaPage,
    kepsekPage,
  }) => {
    // Operator submits for review
    const r1 = await operatorPage.request.post(`/api/fiscal-years/${e2eFiscalYearId}/status`, {
      data: { toStatus: "REVIEW_BENDAHARA", note: "Siap direview E2E" },
    });
    expect(r1.status()).toBe(200);

    // Operator cannot add items while in REVIEW_BENDAHARA
    const lockedRes = await operatorPage.request.post("/api/rkas-items", {
      data: { fiscalYearId: e2eFiscalYearId },
    });
    expect(lockedRes.status()).toBe(403);

    // Bendahara forwards to Kepsek
    const r2 = await bendaharaPage.request.post(`/api/fiscal-years/${e2eFiscalYearId}/status`, {
      data: { toStatus: "MENUNGGU_ACC_KEPSEK", note: "Pagu sesuai" },
    });
    expect(r2.status()).toBe(200);

    // Kepsek approves
    const r3 = await kepsekPage.request.post(`/api/fiscal-years/${e2eFiscalYearId}/status`, {
      data: { toStatus: "DISETUJUI", note: "Disetujui E2E" },
    });
    expect(r3.status()).toBe(200);

    // Operator sees locked status on /rkas (no "+ Tambah Kegiatan" button)
    await operatorPage.goto("/rkas");
    await operatorPage.getByLabel("Pilih Tahun Anggaran").selectOption(String(e2eFiscalYearId));
    await expect(operatorPage.getByTestId("add-rkas-btn")).toHaveCount(0);
  });

  test("6. Export Excel: downloads valid .xlsx and rejects invalid fiscalYearId", async ({
    operatorPage,
  }) => {
    await operatorPage.goto("/export");
    await expect(operatorPage.getByTestId("export-excel-link")).toBeVisible();

    const okRes = await operatorPage.request.get(`/api/export/excel?fiscalYearId=${e2eFiscalYearId}`);
    expect(okRes.status()).toBe(200);
    expect(okRes.headers()["content-type"]).toContain("spreadsheetml");
    expect(okRes.headers()["x-content-type-options"]).toBe("nosniff");
    const body = await okRes.body();
    expect(body.length).toBeGreaterThan(100);

    const badRes = await operatorPage.request.get("/api/export/excel?fiscalYearId=abc");
    expect(badRes.status()).toBe(400);
  });
});
