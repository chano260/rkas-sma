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

test("computeBospCompliance passes green when Honor <= 20% per stage, Buku >= 10%, Pemeliharaan <= 20%, and splits 8 SNP", () => {
  const honorItem = {
    ...makeItem({ id: 1, snpCode: 7, activityCode: "07.12.01", accountCode: "5.1.02.02.01.0013", unitPrice: 90_000_000 }),
    m1: 1,
    m7: 1, // 90M Tahap 1 (18%) + 90M Tahap 2 (18%) = 180M Annual (18%)
  };
  const sarprasItem = {
    ...makeItem({ id: 3, snpCode: 5, activityCode: "05.08.01", accountCode: "5.1.02.01.01.0001", unitPrice: 75_000_000 }),
    m1: 1,
    m7: 1, // 75M T1 (15%) + 75M T2 (15%) = 150M Annual (15%)
  };
  const report = computeBospCompliance(sources, [
    honorItem,
    makeItem({ id: 2, snpCode: 5, activityCode: "05.02.03", accountCode: "5.2.05.01.01.0001", unitPrice: 120_000_000 }), // 12% OK
    sarprasItem,
  ]);

  assert.equal(report.hasViolation, false);
  assert.equal(report.indicators.every((i) => Boolean(i.stageSplit)), true);
  assert.equal(report.snpBreakdown.length, 8);
  const snp5 = report.snpBreakdown.find((s) => s.code === 5);
  assert.equal(snp5?.amount, 270_000_000);
  assert.equal(snp5?.tahap1, 195_000_000);
  assert.equal(snp5?.tahap2, 75_000_000);
  assert.equal(snp5?.pctOfPagu, 27);
  assert.equal(snp5?.pctOfUsed, 60);
});

test("computeBospCompliance flags Honor VIOLATION if Tahap 1 exceeds 20% even when annual <= 20%", () => {
  // Pagu T1 = 500M (max 20% = 100M), Pagu T2 = 500M (max 20% = 100M), Annual = 1B (max 20% = 200M)
  // Put 120M in Tahap 1 and 0 in Tahap 2 -> Annual is 12% (OK) but Tahap 1 is 24% (VIOLATION!)
  const report = computeBospCompliance(sources, [
    makeItem({ id: 1, snpCode: 7, activityCode: "07.12.01", accountCode: "5.1.02.02.01.0013", unitPrice: 120_000_000 }),
    makeItem({ id: 2, snpCode: 5, activityCode: "05.02.03", accountCode: "5.2.05.01.01.0001", unitPrice: 120_000_000 }),
  ]);
  const honor = report.indicators.find((i) => i.id === "honor");
  assert.equal(honor?.status, "VIOLATION");
  assert.equal(honor?.actualPct, 12);
  assert.equal(honor?.stageSplit?.tahap1.pct, 24);
  assert.equal(honor?.stageSplit?.tahap1.isOver, true);
  assert.equal(honor?.stageSplit?.tahap2.pct, 0);
  assert.equal(honor?.stageSplit?.tahap2.isOver, false);
});
