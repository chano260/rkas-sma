import test from "node:test";
import assert from "node:assert/strict";
import { calculateArkasTax } from "../src/lib/tax-calc";

test("NETTO_TO_BRUTO computes PPN 11%, PPh 22 SIPLah 0.5%, and flags SSH overflow", () => {
  const ok = calculateArkasTax({
    mode: "NETTO_TO_BRUTO",
    price: 10_000_000,
    qty: 1,
    ppnPercent: 11,
    isSiplah: true,
    sshMaxPrice: 11_100_000,
  });
  assert.equal(ok.rkasUnitPrice, 11_100_000);
  assert.equal(ok.ppnUnit, 1_100_000);
  assert.equal(ok.pph22Total, 50_000);
  assert.equal(ok.isOverSsh, false);
  assert.equal(ok.maxNettoForSsh, 10_000_000);

  const over = calculateArkasTax({
    mode: "NETTO_TO_BRUTO",
    price: 10_500_000,
    qty: 1,
    ppnPercent: 11,
    isSiplah: false,
    sshMaxPrice: 11_100_000,
  });
  assert.equal(over.rkasUnitPrice, 11_655_000);
  assert.equal(over.isOverSsh, true);
  assert.equal(over.sshDiffPerUnit, -555_000);
  assert.equal(over.pph22Total, 157_500);
});

test("BRUTO_TO_NETTO splits DPP and exempts PPh 22 when total <= 2 juta", () => {
  const res = calculateArkasTax({
    mode: "BRUTO_TO_NETTO",
    price: 1_110_000,
    qty: 1,
    ppnPercent: 11,
    isSiplah: true,
    sshMaxPrice: 1_500_000,
  });
  assert.equal(res.dppUnit, 1_000_000);
  assert.equal(res.ppnUnit, 110_000);
  assert.equal(res.isPph22Exempt, true);
  assert.equal(res.pph22Total, 0);
  assert.equal(res.isOverSsh, false);
});
