import test from "node:test";
import assert from "node:assert/strict";
import {
  SNP_STANDARDS,
  computeItemTotals,
  validateItemInput,
  computeFundingSummary,
  canEditBudget,
  canReviewItem,
  canToggleArkasSync,
  canTransitionStatus,
} from "../src/lib/rkas-rules";
import { ARKAS_BOS_ACTIVITIES, ARKAS_REF_META } from "../src/lib/arkas-activities";
import { ARKAS_ACCOUNTS, getArkasAccountRef } from "../src/lib/arkas-accounts";
import { buildArkasWorksheet } from "../src/lib/arkas-worksheet";

test("ARKAS_BOS_ACTIVITIES contains official Kemendikdasmen BOS activity codes", () => {
  assert.ok(ARKAS_BOS_ACTIVITIES.length >= 150);
  assert.equal(ARKAS_BOS_ACTIVITIES.length, ARKAS_REF_META.totalCount);
  for (const act of ARKAS_BOS_ACTIVITIES) {
    assert.match(act.code, /^\d{2}\.\d{2}\.\d{2}/);
    assert.ok(act.snpCode >= 1 && act.snpCode <= 8);
    assert.ok(act.snpLabel.length > 0);
    assert.ok(act.name.length > 0);
  }
});

test("SNP_STANDARDS has all 8 national standards", () => {
  assert.equal(SNP_STANDARDS.length, 8);
  assert.equal(SNP_STANDARDS[0].code, 1);
  assert.equal(SNP_STANDARDS[7].code, 8);
});

test("computeItemTotals splits Jan-Jun (Tahap 1) and Jul-Des (Tahap 2)", () => {
  const res = computeItemTotals({
    unitPrice: 50_000,
    m1: 10, m2: 0, m3: 5, m4: 0, m5: 0, m6: 5,
    m7: 10, m8: 0, m9: 0, m10: 0, m11: 0, m12: 10,
  });
  assert.equal(res.volTahap1, 20);
  assert.equal(res.volTahap2, 20);
  assert.equal(res.totalVol, 40);
  assert.equal(res.totalTahap1, 1_000_000);
  assert.equal(res.totalTahap2, 1_000_000);
  assert.equal(res.totalAnnual, 2_000_000);
});

test("validateItemInput rejects negative or fractional volumes and unitPrice", () => {
  const base = {
    fundingSourceId: 1,
    snpCode: 5,
    activityCode: "05.02.01",
    activityName: "Pengadaan Buku",
    accountCode: "5.2.05.01",
    accountName: "Belanja Modal Buku",
    description: "Buku Matematika",
    unit: "Eks",
    unitPrice: 45_000,
    m1: 10, m2: 0, m3: 0, m4: 0, m5: 0, m6: 0,
    m7: 0, m8: 0, m9: 0, m10: 0, m11: 0, m12: 0,
  };

  assert.equal(validateItemInput(base).ok, true);
  assert.equal(validateItemInput({ ...base, unitPrice: -100 }).ok, false);
  assert.equal(validateItemInput({ ...base, unitPrice: 100.5 }).ok, false);
  assert.equal(validateItemInput({ ...base, m3: -1 }).ok, false);
  assert.equal(validateItemInput({ ...base, m6: 1.5 }).ok, false);
  assert.equal(validateItemInput({ ...base, snpCode: 9 }).ok, false);
  assert.equal(validateItemInput({ ...base, productUrl: "javascript:alert(1)" }).ok, false);
  const withUrl = validateItemInput({ ...base, productUrl: "https://www.tokopedia.com/search?q=pc" });
  assert.equal(withUrl.ok, true);
  if (withUrl.ok) {
    assert.equal(withUrl.data.productUrl, "https://www.tokopedia.com/search?q=pc");
  }
});

test("computeFundingSummary flags Tahap 1 overflow even when annual total is under pagu", () => {
  const summary = computeFundingSummary(
    { paguTahap1: 10_000_000, paguTahap2: 10_000_000 },
    [
      {
        unitPrice: 1_000_000,
        m1: 12, m2: 0, m3: 0, m4: 0, m5: 0, m6: 0,
        m7: 2, m8: 0, m9: 0, m10: 0, m11: 0, m12: 0,
      },
    ]
  );

  assert.equal(summary.paguTotal, 20_000_000);
  assert.equal(summary.usedTahap1, 12_000_000);
  assert.equal(summary.usedTahap2, 2_000_000);
  assert.equal(summary.usedTotal, 14_000_000);
  assert.equal(summary.remainingTahap1, -2_000_000);
  assert.equal(summary.isOverTahap1, true);
  assert.equal(summary.isOverTahap2, false);
  assert.equal(summary.isOverTotal, false);
});

test("RBAC & status lock rules enforce Operator, Bendahara, and Kepsek boundaries", () => {
  // Edit budget: only OPERATOR during DRAFT or REVISI
  assert.equal(canEditBudget("OPERATOR", "DRAFT"), true);
  assert.equal(canEditBudget("OPERATOR", "REVISI"), true);
  assert.equal(canEditBudget("OPERATOR", "REVIEW_BENDAHARA"), false);
  assert.equal(canEditBudget("OPERATOR", "MENUNGGU_ACC_KEPSEK"), false);
  assert.equal(canEditBudget("OPERATOR", "DISETUJUI"), false);
  assert.equal(canEditBudget("BENDAHARA", "DRAFT"), false);
  assert.equal(canEditBudget("KEPSEK", "DRAFT"), false);

  // Review note: BENDAHARA in REVIEW_BENDAHARA, KEPSEK in MENUNGGU_ACC_KEPSEK
  assert.equal(canReviewItem("BENDAHARA", "REVIEW_BENDAHARA"), true);
  assert.equal(canReviewItem("BENDAHARA", "DRAFT"), false);
  assert.equal(canReviewItem("KEPSEK", "MENUNGGU_ACC_KEPSEK"), true);
  assert.equal(canReviewItem("OPERATOR", "REVIEW_BENDAHARA"), false);

  // Toggle ARKAS sync: only OPERATOR when DISETUJUI
  assert.equal(canToggleArkasSync("OPERATOR", "DISETUJUI"), true);
  assert.equal(canToggleArkasSync("OPERATOR", "DRAFT"), false);
  assert.equal(canToggleArkasSync("KEPSEK", "DISETUJUI"), false);

  // Status transitions
  assert.equal(canTransitionStatus("OPERATOR", "DRAFT", "REVIEW_BENDAHARA"), true);
  assert.equal(canTransitionStatus("OPERATOR", "REVISI", "REVIEW_BENDAHARA"), true);
  assert.equal(canTransitionStatus("OPERATOR", "REVIEW_BENDAHARA", "DRAFT"), true);
  assert.equal(canTransitionStatus("OPERATOR", "MENUNGGU_ACC_KEPSEK", "DRAFT"), false);
  assert.equal(canTransitionStatus("OPERATOR", "DISETUJUI", "DRAFT"), false);
  assert.equal(canTransitionStatus("OPERATOR", "DRAFT", "DISETUJUI"), false);
  assert.equal(canTransitionStatus("BENDAHARA", "REVIEW_BENDAHARA", "MENUNGGU_ACC_KEPSEK"), true);
  assert.equal(canTransitionStatus("BENDAHARA", "REVIEW_BENDAHARA", "REVISI"), true);
  assert.equal(canTransitionStatus("BENDAHARA", "REVIEW_BENDAHARA", "DISETUJUI"), false);
  assert.equal(canTransitionStatus("KEPSEK", "MENUNGGU_ACC_KEPSEK", "DISETUJUI"), true);
  assert.equal(canTransitionStatus("KEPSEK", "MENUNGGU_ACC_KEPSEK", "REVISI"), true);
  assert.equal(canTransitionStatus("KEPSEK", "DISETUJUI", "REVISI"), true);
  assert.equal(canTransitionStatus("OPERATOR", "DISETUJUI", "REVISI"), false);
});

test("buildArkasWorksheet groups items into SNP -> SubProgram -> Activity -> Item with exact subtotals", () => {
  const res = buildArkasWorksheet([
    {
      id: 1,
      fundingSourceId: 1,
      snpCode: 3,
      activityCode: "03.01.01",
      activityName: "Pelaksanaan Pendaftaran Peserta Didik Baru (PPDB)",
      accountCode: "5.1.02.01.01.0024",
      accountName: "Belanja ATK",
      description: "Map Kertas Biasa",
      unit: "lembar",
      unitPrice: 4000,
      m1: 100, m2: 0, m3: 0, m4: 0, m5: 0, m6: 0,
      m7: 0, m8: 0, m9: 0, m10: 0, m11: 0, m12: 0,
      reviewNote: "",
      reviewBy: "",
      isSyncedArkas: false,
    },
    {
      id: 2,
      fundingSourceId: 1,
      snpCode: 3,
      activityCode: "03.01.01",
      activityName: "Pelaksanaan Pendaftaran Peserta Didik Baru (PPDB)",
      accountCode: "5.1.02.01.01.0024",
      accountName: "Belanja ATK",
      description: "Spidol",
      unit: "buah",
      unitPrice: 12000,
      m1: 0, m2: 0, m3: 0, m4: 0, m5: 0, m6: 0,
      m7: 4, m8: 0, m9: 0, m10: 0, m11: 0, m12: 0,
      reviewNote: "",
      reviewBy: "",
      isSyncedArkas: false,
    },
  ]);

  assert.equal(res.rows.length, 5); // 1 snp + 1 subprogram + 1 activity + 2 items
  assert.equal(res.rows[0].kind, "snp");
  assert.equal(res.rows[0].programCode, "03.");
  assert.equal(res.rows[0].total, 448000);
  assert.equal(res.rows[0].tahap1, 400000);
  assert.equal(res.rows[0].tahap2, 48000);
  assert.equal(res.rows[1].kind, "subprogram");
  assert.equal(res.rows[1].programCode, "03.01.");
  assert.equal(res.rows[2].kind, "activity");
  assert.equal(res.rows[2].programCode, "03.01.01.");
  assert.equal(res.rows[3].kind, "item");
  assert.equal(res.rows[3].rowNo, 4);
  assert.equal(res.grandTotal, 448000);

  // Stage filtering: TAHAP1 only includes item 1, TAHAP2 only includes item 2
  const t1 = buildArkasWorksheet(
    res.rows.filter((r) => r.kind === "item").map((r) => r.item),
    "TAHAP1"
  );
  assert.equal(t1.rows.length, 4); // snp + subprogram + activity + 1 item
  assert.equal(t1.grandTotal, 400000);
  assert.equal(t1.grandTahap1, 400000);
  assert.equal(t1.grandTahap2, 0);

  const t2 = buildArkasWorksheet(
    res.rows.filter((r) => r.kind === "item").map((r) => r.item),
    "TAHAP2"
  );
  assert.equal(t2.rows.length, 4);
  assert.equal(t2.grandTotal, 48000);
  assert.equal(t2.grandTahap1, 0);
  assert.equal(t2.grandTahap2, 48000);
});

test("ARKAS_ACCOUNTS has 279 unique deduplicated 5.1/5.2 account codes with boolean tax flags", () => {
  assert.equal(ARKAS_ACCOUNTS.length, 279);
  const uniqueCodes = new Set(ARKAS_ACCOUNTS.map((a) => a.code));
  assert.equal(uniqueCodes.size, ARKAS_ACCOUNTS.length);

  const bhp = getArkasAccountRef("5.1.02.01.01.0001");
  assert.ok(bhp);
  assert.equal(bhp.type, "OPERASI");
  assert.equal(bhp.ppn, true);
  assert.equal(bhp.pph21, false);
  assert.equal(bhp.blokBelanja, "BHP");

  const modal = getArkasAccountRef("5.2.04.04.02.0002");
  assert.ok(modal);
  assert.equal(modal.type, "MODAL");
  assert.equal(modal.ppn, true);
  assert.equal(modal.pph4, false);
});
