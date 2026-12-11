export type TaxCalcMode = "NETTO_TO_BRUTO" | "BRUTO_TO_NETTO";

export interface TaxCalcInput {
  mode: TaxCalcMode;
  price: number;
  qty: number;
  ppnPercent: number; // 11 or 0
  isSiplah: boolean; // true = PPh 22 0.5% (PMK 58/2022), false = PPh 22 1.5%
  sshMaxPrice: number; // 0 if not set
}

export interface TaxCalcResult {
  rkasUnitPrice: number; // Bruto per unit (entered into RKAS)
  dppUnit: number;
  ppnUnit: number;
  totalBruto: number;
  totalDpp: number;
  totalPpn: number;
  pph22Rate: number;
  pph22Total: number;
  isPph22Exempt: boolean; // totalBruto <= 2_000_000
  maxNettoForSsh: number; // Max pre-tax store price so bruto <= sshMaxPrice
  sshDiffPerUnit: number; // sshMaxPrice - rkasUnitPrice (negative = over SSH)
  isOverSsh: boolean;
}

const PPH22_THRESHOLD = 2_000_000;

export function calculateArkasTax(input: TaxCalcInput): TaxCalcResult {
  const price = Math.max(0, Math.round(Number.isFinite(input.price) ? input.price : 0));
  const qty = Math.max(1, Math.round(Number.isFinite(input.qty) ? input.qty : 1));
  const ppnPercent = Math.max(0, Math.min(100, Number.isFinite(input.ppnPercent) ? input.ppnPercent : 11));
  const sshMaxPrice = Math.max(0, Math.round(Number.isFinite(input.sshMaxPrice) ? input.sshMaxPrice : 0));

  let rkasUnitPrice: number;
  let dppUnit: number;
  let ppnUnit: number;

  if (input.mode === "NETTO_TO_BRUTO") {
    dppUnit = price;
    ppnUnit = Math.round((dppUnit * ppnPercent) / 100);
    rkasUnitPrice = dppUnit + ppnUnit;
  } else {
    rkasUnitPrice = price;
    dppUnit = ppnPercent > 0 ? Math.round(rkasUnitPrice / (1 + ppnPercent / 100)) : rkasUnitPrice;
    ppnUnit = rkasUnitPrice - dppUnit;
  }

  const totalBruto = rkasUnitPrice * qty;
  const totalDpp = dppUnit * qty;
  const totalPpn = ppnUnit * qty;

  const isPph22Exempt = totalBruto <= PPH22_THRESHOLD;
  const pph22Rate = input.isSiplah ? 0.5 : 1.5;
  const pph22Total = isPph22Exempt ? 0 : Math.round((totalDpp * pph22Rate) / 100);

  const maxNettoForSsh =
    sshMaxPrice > 0
      ? Math.floor(sshMaxPrice / (1 + ppnPercent / 100))
      : 0;

  const sshDiffPerUnit = sshMaxPrice > 0 ? sshMaxPrice - rkasUnitPrice : 0;
  const isOverSsh = sshMaxPrice > 0 && rkasUnitPrice > sshMaxPrice;

  return {
    rkasUnitPrice,
    dppUnit,
    ppnUnit,
    totalBruto,
    totalDpp,
    totalPpn,
    pph22Rate,
    pph22Total,
    isPph22Exempt,
    maxNettoForSsh,
    sshDiffPerUnit,
    isOverSsh,
  };
}
