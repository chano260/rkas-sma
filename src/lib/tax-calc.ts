export type TaxCalcMode = "NETTO_TO_BRUTO" | "BRUTO_TO_NETTO";

export interface TaxCalcInput {
  mode: TaxCalcMode;
  price: number;
  qty: number;
  ppnPercent: number; // 11 or 0
  sshMaxPrice: number; // 0 if not set
}

export interface TaxCalcResult {
  rkasUnitPrice: number; // Bruto per unit (entered into RKAS)
  dppUnit: number; // Harga barang bersih ke toko per unit
  ppnUnit: number; // PPN per unit
  totalBruto: number; // Total keluar BKU
  totalDpp: number; // Total bayar ke toko
  totalPpn: number; // Total Terima & Setor PPN di BKU
  maxNettoForSsh: number; // Maksimal harga toko (DPP) agar bruto <= sshMaxPrice
  sshDiffPerUnit: number; // sshMaxPrice - rkasUnitPrice (negatif = melebihi SSH)
  isOverSsh: boolean;
}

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

  const maxNettoForSsh =
    sshMaxPrice > 0 ? Math.floor(sshMaxPrice / (1 + ppnPercent / 100)) : 0;

  const sshDiffPerUnit = sshMaxPrice > 0 ? sshMaxPrice - rkasUnitPrice : 0;
  const isOverSsh = sshMaxPrice > 0 && rkasUnitPrice > sshMaxPrice;

  return {
    rkasUnitPrice,
    dppUnit,
    ppnUnit,
    totalBruto,
    totalDpp,
    totalPpn,
    maxNettoForSsh,
    sshDiffPerUnit,
    isOverSsh,
  };
}
