import { ARKAS_BOS_ACTIVITIES } from "./arkas-activities";
import { SNP_STANDARDS, computeItemTotals, type ItemAmountLike } from "./rkas-rules";

export type WorksheetStage = "ALL" | "TAHAP1" | "TAHAP2";

export interface WorksheetSourceItem extends ItemAmountLike {
  id: number;
  fundingSourceId: number;
  snpCode: number;
  activityCode: string;
  activityName: string;
  accountCode: string;
  accountName: string;
  description: string;
  unit: string;
  reviewNote: string;
  reviewBy: string;
  productUrl?: string;
  isSyncedArkas: boolean;
}

export type WorksheetRow<T extends WorksheetSourceItem = WorksheetSourceItem> =
  | {
      kind: "snp";
      rowNo: number;
      programCode: string;
      label: string;
      total: number;
      tahap1: number;
      tahap2: number;
    }
  | {
      kind: "subprogram";
      rowNo: number;
      programCode: string;
      label: string;
      total: number;
      tahap1: number;
      tahap2: number;
    }
  | {
      kind: "activity";
      rowNo: number;
      programCode: string;
      label: string;
      total: number;
      tahap1: number;
      tahap2: number;
    }
  | {
      kind: "item";
      rowNo: number;
      accountCode: string;
      programCode: string;
      description: string;
      volume: number;
      unit: string;
      unitPrice: number;
      total: number;
      tahap1: number;
      tahap2: number;
      item: T;
    };

const SNP_NAME_MAP = new Map(SNP_STANDARDS.map((s) => [s.code, s.name]));

// Build lookup of 2-segment subprogram code ("03.01") -> official Kemendikdasmen component name
const SUBPROGRAM_NAME_MAP = new Map<string, string>();
for (const act of ARKAS_BOS_ACTIVITIES) {
  const parts = act.code.split(".");
  if (parts.length >= 2) {
    const subKey = `${parts[0]}.${parts[1]}`;
    if (!SUBPROGRAM_NAME_MAP.has(subKey) && act.component) {
      SUBPROGRAM_NAME_MAP.set(subKey, act.component);
    }
  }
}

export function formatArkasNumber(n: number): string {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(n);
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function normalizeProgramParts(snpCode: number, activityCode: string): {
  snpKey: string;
  subKey: string;
  actKey: string;
} {
  const clean = activityCode.trim().replace(/\.+$/, "");
  const parts = clean.split(".").filter(Boolean);
  const snpKey = parts[0] ? parts[0].padStart(2, "0") : pad2(snpCode);
  const subKey = parts.length >= 2 ? `${snpKey}.${parts[1].padStart(2, "0")}` : `${snpKey}.00`;
  const actKey =
    parts.length >= 3
      ? `${subKey}.${parts[2].padStart(2, "0")}`
      : clean || `${subKey}.00`;
  return { snpKey, subKey, actKey };
}

/**
 * Groups flat RKAS items into the official ARKAS 4 3-level hierarchy:
 * Level 1: SNP (03.) -> Level 2: Sub-Program (03.01.) -> Level 3: Kegiatan (03.01.01.) -> Level 4: Item
 */
export function buildArkasWorksheet<T extends WorksheetSourceItem>(
  items: T[],
  stage: WorksheetStage = "ALL"
): {
  rows: WorksheetRow<T>[];
  grandTotal: number;
  grandTahap1: number;
  grandTahap2: number;
} {
  interface ActivityBucket {
    actKey: string;
    name: string;
    total: number;
    tahap1: number;
    tahap2: number;
    items: Array<{ item: T; volume: number; total: number; tahap1: number; tahap2: number }>;
  }
  interface SubProgramBucket {
    subKey: string;
    name: string;
    total: number;
    tahap1: number;
    tahap2: number;
    activities: Map<string, ActivityBucket>;
  }
  interface SnpBucket {
    snpKey: string;
    snpCode: number;
    name: string;
    total: number;
    tahap1: number;
    tahap2: number;
    subPrograms: Map<string, SubProgramBucket>;
  }

  const snpMap = new Map<string, SnpBucket>();
  let grandTotal = 0;
  let grandTahap1 = 0;
  let grandTahap2 = 0;

  const sorted = [...items].sort((a, b) => {
    if (a.snpCode !== b.snpCode) return a.snpCode - b.snpCode;
    const cmpAct = a.activityCode.localeCompare(b.activityCode);
    if (cmpAct !== 0) return cmpAct;
    const cmpAcc = a.accountCode.localeCompare(b.accountCode);
    if (cmpAcc !== 0) return cmpAcc;
    return a.id - b.id;
  });

  for (const item of sorted) {
    const t = computeItemTotals(item);
    if (stage === "TAHAP1" && t.volTahap1 === 0 && t.totalTahap1 === 0) continue;
    if (stage === "TAHAP2" && t.volTahap2 === 0 && t.totalTahap2 === 0) continue;

    const rowVol =
      stage === "TAHAP1" ? t.volTahap1 : stage === "TAHAP2" ? t.volTahap2 : t.totalVol;
    const rowTahap1 = stage === "TAHAP2" ? 0 : t.totalTahap1;
    const rowTahap2 = stage === "TAHAP1" ? 0 : t.totalTahap2;
    const rowTotal =
      stage === "TAHAP1" ? t.totalTahap1 : stage === "TAHAP2" ? t.totalTahap2 : t.totalAnnual;

    const { snpKey, subKey, actKey } = normalizeProgramParts(item.snpCode, item.activityCode);

    grandTotal += rowTotal;
    grandTahap1 += rowTahap1;
    grandTahap2 += rowTahap2;

    let snpBucket = snpMap.get(snpKey);
    if (!snpBucket) {
      snpBucket = {
        snpKey,
        snpCode: item.snpCode,
        name: SNP_NAME_MAP.get(item.snpCode) ?? `Standar ${snpKey}`,
        total: 0,
        tahap1: 0,
        tahap2: 0,
        subPrograms: new Map(),
      };
      snpMap.set(snpKey, snpBucket);
    }
    snpBucket.total += rowTotal;
    snpBucket.tahap1 += rowTahap1;
    snpBucket.tahap2 += rowTahap2;

    let subBucket = snpBucket.subPrograms.get(subKey);
    if (!subBucket) {
      subBucket = {
        subKey,
        name: SUBPROGRAM_NAME_MAP.get(subKey) ?? `Program ${subKey}`,
        total: 0,
        tahap1: 0,
        tahap2: 0,
        activities: new Map(),
      };
      snpBucket.subPrograms.set(subKey, subBucket);
    }
    subBucket.total += rowTotal;
    subBucket.tahap1 += rowTahap1;
    subBucket.tahap2 += rowTahap2;

    let actBucket = subBucket.activities.get(actKey);
    if (!actBucket) {
      actBucket = {
        actKey,
        name: item.activityName,
        total: 0,
        tahap1: 0,
        tahap2: 0,
        items: [],
      };
      subBucket.activities.set(actKey, actBucket);
    }
    actBucket.total += rowTotal;
    actBucket.tahap1 += rowTahap1;
    actBucket.tahap2 += rowTahap2;
    actBucket.items.push({
      item,
      volume: rowVol,
      total: rowTotal,
      tahap1: rowTahap1,
      tahap2: rowTahap2,
    });
  }

  const rows: WorksheetRow<T>[] = [];
  let rowNo = 1;

  for (const snp of [...snpMap.values()].sort((a, b) => a.snpKey.localeCompare(b.snpKey))) {
    rows.push({
      kind: "snp",
      rowNo: rowNo++,
      programCode: `${snp.snpKey}.`,
      label: snp.name,
      total: snp.total,
      tahap1: snp.tahap1,
      tahap2: snp.tahap2,
    });

    for (const sub of [...snp.subPrograms.values()].sort((a, b) => a.subKey.localeCompare(b.subKey))) {
      rows.push({
        kind: "subprogram",
        rowNo: rowNo++,
        programCode: `${sub.subKey}.`,
        label: sub.name,
        total: sub.total,
        tahap1: sub.tahap1,
        tahap2: sub.tahap2,
      });

      for (const act of [...sub.activities.values()].sort((a, b) => a.actKey.localeCompare(b.actKey))) {
        rows.push({
          kind: "activity",
          rowNo: rowNo++,
          programCode: `${act.actKey}.`,
          label: act.name,
          total: act.total,
          tahap1: act.tahap1,
          tahap2: act.tahap2,
        });

        for (const entry of act.items) {
          rows.push({
            kind: "item",
            rowNo: rowNo++,
            accountCode: entry.item.accountCode,
            programCode: `${act.actKey}.`,
            description: entry.item.description,
            volume: entry.volume,
            unit: entry.item.unit,
            unitPrice: entry.item.unitPrice,
            total: entry.total,
            tahap1: entry.tahap1,
            tahap2: entry.tahap2,
            item: entry.item,
          });
        }
      }
    }
  }

  return { rows, grandTotal, grandTahap1, grandTahap2 };
}
