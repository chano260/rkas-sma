import test from "node:test";
import assert from "node:assert/strict";
import { computeBospCompliance } from "../src/lib/bosp-compliance";

const sources = [
  { id: 1, code: "BOSP_REGULER", name: "BOSP Reguler", paguTahap1: 500_000_000, paguTahap2: 500_000_000 },
];

function makeItem(partial: {
  id: number;
  snpCode: number;
  activityCode: string;
  accountCode: string;
  unitPrice: number;
}) {
  return {
    id: partial.id,
    fundingSourceId: 1,
    snpCode: partial.snpCode,
    activityCode: partial.activityCode,
    activityName: "Test",
    accountCode: partial.accountCode,
    unitPrice: partial.unitPrice,
    m1: 1, m2: 0, m3: 0, m4: 0, m5: 0, m6: 0,
    m7: 0, m8: 0, m9: 0, m10: 0, m11: 0, m12: 0,
  };
}

test("computeBospCompliance flags red when Honor > 20%, Buku < 10%, or Pemeliharaan Sarpras > 20%", () => {
  const report = computeBospCompliance(sources, [
    makeItem({ id: 1, snpCode: 7, activityCode: "07.12.01", accountCode: "5.1.02.02.01.0013", unitPrice: 250_000_000 }), // 25% -> VIOLATION
    makeItem({ id: 2, snpCode: 5, activityCode: "05.02.03", accountCode: "5.2.05.01.01.0001", unitPrice: 50_000_000 }),  // 5% -> VIOLATION
    makeItem({ id: 3, snpCode: 5, activityCode: "05.08.01", accountCode: "5.1.02.01.01.0001", unitPrice: 210_000_000 }), // 21% -> VIOLATION
  ]);

  assert.equal(report.basePagu, 1_000_000_000);
  assert.equal(report.hasViolation, true);

  const byId = new Map(report.indicators.map((i) => [i.id, i]));
  assert.equal(byId.get("honor")?.status, "VIOLATION");
  assert.equal(byId.get("honor")?.actualPct, 25);
  assert.equal(byId.get("buku")?.status, "VIOLATION");
  assert.equal(byId.get("buku")?.actualPct, 5);
  assert.equal(byId.get("pemeliharaan_sarpras")?.status, "VIOLATION");
  assert.equal(byId.get("pemeliharaan_sarpras")?.actualPct, 21);
});

test("computeBospCompliance passes green when Honor <= 20%, Buku >= 10%, Pemeliharaan <= 20%, and splits 8 SNP", () => {
  const report = computeBospCompliance(sources, [
    makeItem({ id: 1, snpCode: 7, activityCode: "07.12.01", accountCode: "5.1.02.02.01.0013", unitPrice: 180_000_000 }), // 18% OK
    makeItem({ id: 2, snpCode: 5, activityCode: "05.02.03", accountCode: "5.2.05.01.01.0001", unitPrice: 120_000_000 }), // 12% OK
    makeItem({ id: 3, snpCode: 5, activityCode: "05.08.01", accountCode: "5.1.02.01.01.0001", unitPrice: 150_000_000 }), // 15% OK
  ]);

  assert.equal(report.hasViolation, false);
  assert.equal(report.snpBreakdown.length, 8);
  const snp5 = report.snpBreakdown.find((s) => s.code === 5);
  assert.equal(snp5?.amount, 270_000_000);
  assert.equal(snp5?.pctOfPagu, 27);
  assert.equal(snp5?.pctOfUsed, 60);
});
