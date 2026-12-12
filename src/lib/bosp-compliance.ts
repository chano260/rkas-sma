import { SNP_STANDARDS, computeItemTotals, type ItemAmountLike } from "./rkas-rules";

export interface ComplianceFundingSource {
  id: number;
  code: string;
  name: string;
  paguTahap1: number;
  paguTahap2: number;
}

export interface ComplianceRkasItem extends ItemAmountLike {
  id: number;
  fundingSourceId: number;
  snpCode: number;
  activityCode: string;
  activityName: string;
  accountCode: string;
}

export type IndicatorRuleType = "MAX" | "MIN" | "INFO";
export type IndicatorStatus = "OK" | "VIOLATION" | "INFO";

export interface StageComplianceSplit {
  tahap1: {
    amount: number;
    pagu: number;
    limit: number;
    pct: number;
    diff: number;
    isOver: boolean;
  };
  tahap2: {
    amount: number;
    pagu: number;
    limit: number;
    pct: number;
    diff: number;
    isOver: boolean;
  };
}

export interface ComplianceIndicator {
  id: string;
  label: string;
  ruleLabel: string;
  ruleType: IndicatorRuleType;
  targetPct: number | null;
  actualAmount: number;
  actualPct: number;
  limitAmount: number | null;
  diffAmount: number | null; // positive = safe margin, negative = over MAX or under MIN
  status: IndicatorStatus;
  itemCount: number;
  helperText: string;
  stageSplit?: StageComplianceSplit;
}

export interface SnpBreakdownRow {
  code: number;
  name: string;
  itemCount: number;
  amount: number;
  pctOfUsed: number;
  pctOfPagu: number;
}

export interface BospComplianceReport {
  baseLabel: string;
  basePagu: number;
  totalUsedAll: number;
  totalPaguAll: number;
  hasViolation: boolean;
  indicators: ComplianceIndicator[];
  snpBreakdown: SnpBreakdownRow[];
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function isHonorItem(item: ComplianceRkasItem): boolean {
  const act = item.activityCode.trim();
  const acc = item.accountCode.trim();
  if (act.startsWith("07.12")) return true;
  if (
    acc.startsWith("5.1.02.02.01.0013") ||
    acc.startsWith("5.1.02.02.01.0026") ||
    acc.startsWith("5.1.02.02.01.0030") ||
    acc.startsWith("5.1.02.02.01.0031")
  ) {
    return true;
  }
  return false;
}

function isBookLibraryItem(item: ComplianceRkasItem): boolean {
  const act = item.activityCode.trim();
  const acc = item.accountCode.trim();
  if (act.startsWith("05.02")) return true;
  if (acc.startsWith("5.2.05.01")) return true;
  return false;
}

function isMaintenanceSarprasItem(item: ComplianceRkasItem): boolean {
  return item.activityCode.trim().startsWith("05.08");
}

function isModalItem(item: ComplianceRkasItem): boolean {
  return item.accountCode.trim().startsWith("5.2");
}

export function computeBospCompliance(
  fundingSources: ComplianceFundingSource[],
  rkasItems: ComplianceRkasItem[]
): BospComplianceReport {
  const totalPaguAll = fundingSources.reduce((acc, s) => acc + s.paguTahap1 + s.paguTahap2, 0);
  const totalUsedAll = rkasItems.reduce((acc, i) => acc + computeItemTotals(i).totalAnnual, 0);

  // Juknis BOSP Reguler rules apply to BOSP_REGULER pagu & items when present; otherwise fallback to all sources
  const bospReg = fundingSources.find(
    (s) => s.code === "BOSP_REGULER" && s.paguTahap1 + s.paguTahap2 > 0
  );
  const scopedItems = bospReg
    ? rkasItems.filter((i) => i.fundingSourceId === bospReg.id)
    : rkasItems;
  const basePagu = bospReg ? bospReg.paguTahap1 + bospReg.paguTahap2 : totalPaguAll;
  const basePaguT1 = bospReg
    ? bospReg.paguTahap1
    : fundingSources.reduce((acc, s) => acc + s.paguTahap1, 0);
  const basePaguT2 = bospReg
    ? bospReg.paguTahap2
    : fundingSources.reduce((acc, s) => acc + s.paguTahap2, 0);
  const baseLabel = bospReg ? `Pagu ${bospReg.name}` : "Total Semua Pagu";

  const calcPct = (amt: number, base: number = basePagu) => (base > 0 ? round1((amt / base) * 100) : 0);

  const sumMatching = (pred: (i: ComplianceRkasItem) => boolean) => {
    let amount = 0;
    let tahap1 = 0;
    let tahap2 = 0;
    let count = 0;
    for (const item of scopedItems) {
      if (pred(item)) {
        const t = computeItemTotals(item);
        amount += t.totalAnnual;
        tahap1 += t.totalTahap1;
        tahap2 += t.totalTahap2;
        count += 1;
      }
    }
    return { amount, tahap1, tahap2, count };
  };

  const honor = sumMatching(isHonorItem);
  const honorLimit = Math.round(basePagu * 0.2);
  const honorPct = calcPct(honor.amount);
  const honorT1Limit = Math.round(basePaguT1 * 0.2);
  const honorT2Limit = Math.round(basePaguT2 * 0.2);
  const honorT1Over = basePaguT1 > 0 && honor.tahap1 > honorT1Limit;
  const honorT2Over = basePaguT2 > 0 && honor.tahap2 > honorT2Limit;
  const honorOver = (basePagu > 0 && honor.amount > honorLimit) || honorT1Over || honorT2Over;

  const buku = sumMatching(isBookLibraryItem);
  const bukuMin = Math.round(basePagu * 0.1);
  const bukuPct = calcPct(buku.amount);
  const bukuUnder = basePagu > 0 && buku.amount < bukuMin;

  const sarprasMaint = sumMatching(isMaintenanceSarprasItem);
  const sarprasLimit = Math.round(basePagu * 0.2);
  const sarprasPct = calcPct(sarprasMaint.amount);
  const sarprasOver = basePagu > 0 && sarprasMaint.amount > sarprasLimit;

  const modal = sumMatching(isModalItem);
  const operasionalNonHonor = sumMatching((i) => !isModalItem(i) && !isHonorItem(i));

  const indicators: ComplianceIndicator[] = [
    {
      id: "honor",
      label: "Honor Guru & Tendik Non-ASN",
      ruleLabel: "Maksimal 20%",
      ruleType: "MAX",
      targetPct: 20,
      actualAmount: honor.amount,
      actualPct: honorPct,
      limitAmount: honorLimit,
      diffAmount: honorLimit - honor.amount,
      status: honorOver ? "VIOLATION" : "OK",
      itemCount: honor.count,
      helperText: "Kode 07.12.xx / rekening honorarium non-ASN (dicek per Tahap 1 & 2)",
      stageSplit: {
        tahap1: {
          amount: honor.tahap1,
          pagu: basePaguT1,
          limit: honorT1Limit,
          pct: calcPct(honor.tahap1, basePaguT1),
          diff: honorT1Limit - honor.tahap1,
          isOver: honorT1Over,
        },
        tahap2: {
          amount: honor.tahap2,
          pagu: basePaguT2,
          limit: honorT2Limit,
          pct: calcPct(honor.tahap2, basePaguT2),
          diff: honorT2Limit - honor.tahap2,
          isOver: honorT2Over,
        },
      },
    },
    {
      id: "buku",
      label: "Pengadaan Buku & Perpustakaan",
      ruleLabel: "Minimal 10%",
      ruleType: "MIN",
      targetPct: 10,
      actualAmount: buku.amount,
      actualPct: bukuPct,
      limitAmount: bukuMin,
      diffAmount: buku.amount - bukuMin,
      status: bukuUnder ? "VIOLATION" : "OK",
      itemCount: buku.count,
      helperText: "Kode 05.02.xx / belanja modal buku (5.2.05.01)",
    },
    {
      id: "pemeliharaan_sarpras",
      label: "Pemeliharaan Sarana & Prasarana",
      ruleLabel: "Maksimal 20%",
      ruleType: "MAX",
      targetPct: 20,
      actualAmount: sarprasMaint.amount,
      actualPct: sarprasPct,
      limitAmount: sarprasLimit,
      diffAmount: sarprasLimit - sarprasMaint.amount,
      status: sarprasOver ? "VIOLATION" : "OK",
      itemCount: sarprasMaint.count,
      helperText: "Kode 05.08.xx (pemeliharaan lahan, gedung, alat)",
    },
    {
      id: "belanja_modal",
      label: "Total Belanja Modal (Aset 5.2)",
      ruleLabel: "Alokasi Aset",
      ruleType: "INFO",
      targetPct: null,
      actualAmount: modal.amount,
      actualPct: calcPct(modal.amount),
      limitAmount: null,
      diffAmount: null,
      status: "INFO",
      itemCount: modal.count,
      helperText: "Seluruh kode rekening 5.2.xx (komputer, buku, mebel, alat)",
    },
    {
      id: "operasional",
      label: "Operasional Barang & Jasa (Non-Honor)",
      ruleLabel: "Alokasi Operasional",
      ruleType: "INFO",
      targetPct: null,
      actualAmount: operasionalNonHonor.amount,
      actualPct: calcPct(operasionalNonHonor.amount),
      limitAmount: null,
      diffAmount: null,
      status: "INFO",
      itemCount: operasionalNonHonor.count,
      helperText: "Belanja barang/jasa 5.1.xx di luar pembayaran honor",
    },
  ];

  const snpBreakdown: SnpBreakdownRow[] = SNP_STANDARDS.map((snp) => {
    const items = rkasItems.filter((i) => i.snpCode === snp.code);
    const amount = items.reduce((acc, i) => acc + computeItemTotals(i).totalAnnual, 0);
    return {
      code: snp.code,
      name: snp.name,
      itemCount: items.length,
      amount,
      pctOfUsed: totalUsedAll > 0 ? round1((amount / totalUsedAll) * 100) : 0,
      pctOfPagu: totalPaguAll > 0 ? round1((amount / totalPaguAll) * 100) : 0,
    };
  });

  return {
    baseLabel,
    basePagu,
    totalUsedAll,
    totalPaguAll,
    hasViolation: indicators.some((ind) => ind.status === "VIOLATION"),
    indicators,
    snpBreakdown,
  };
}
