import test from "node:test";
import assert from "node:assert/strict";
import { calculateArkasTax } from "../src/lib/tax-calc";

test("NETTO_TO_BRUTO matches real BOSP BKU (5.276.000 + 11% PPN 580.360 = 5.856.360)", () => {
  const res = calculateArkasTax({
    mode: "NETTO_TO_BRUTO",
    price: 5_276_000,
    qty: 1,
    ppnPercent: 11,
    sshMaxPrice: 6_155_000,
  });
  assert.equal(res.dppUnit, 5_276_000);
  assert.equal(res.ppnUnit, 580_360);
  assert.equal(res.rkasUnitPrice, 5_856_360);
  assert.equal(res.totalPpn, 580_360);
  assert.equal(res.isOverSsh, false);
});

test("BRUTO_TO_NETTO splits DPP and flags SSH overflow accurately", () => {
  const res = calculateArkasTax({
    mode: "BRUTO_TO_NETTO",
    price: 5_856_360,
    qty: 1,
    ppnPercent: 11,
    sshMaxPrice: 5_500_000,
  });
  assert.equal(res.dppUnit, 5_276_000);
  assert.equal(res.ppnUnit, 580_360);
  assert.equal(res.isOverSsh, true);
  assert.equal(res.sshDiffPerUnit, -356_360);
  assert.equal(res.maxNettoForSsh, 4_954_954);
});
