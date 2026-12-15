import type { FiscalStatus, UserRole } from "./rkas-rules";

export interface FundingSourceDto {
  id: number;
  fiscalYearId: number;
  code: string;
  name: string;
  paguTahap1: number;
  paguTahap2: number;
  notes: string;
}

export interface RkasItemDto {
  id: number;
  fiscalYearId: number;
  fundingSourceId: number;
  snpCode: number;
  activityCode: string;
  activityName: string;
  accountCode: string;
  accountName: string;
  description: string;
  unit: string;
  unitPrice: number;
  m1: number; m2: number; m3: number; m4: number; m5: number; m6: number;
  m7: number; m8: number; m9: number; m10: number; m11: number; m12: number;
  reviewNote: string;
  reviewBy: string;
  productUrl: string;
  isSyncedArkas: boolean;
}

export interface StatusLogDto {
  id: number;
  fromStatus: FiscalStatus;
  toStatus: FiscalStatus;
  note: string;
  createdAt: string;
  actor: { name: string; role: UserRole };
}

export interface FiscalYearDto {
  id: number;
  year: number;
  schoolName: string;
  npsn: string;
  status: FiscalStatus;
  revisionNumber: number;
  fundingSources: FundingSourceDto[];
  rkasItems: RkasItemDto[];
  statusLogs: StatusLogDto[];
}

export interface MeUserDto {
  id: number;
  username: string;
  name: string;
  role: UserRole;
}

export function statusBadgeClass(status: FiscalStatus): string {
  switch (status) {
    case "DRAFT":
      return "bg-slate-100 text-slate-700 border-slate-300";
    case "REVISI":
      return "bg-amber-50 text-amber-800 border-amber-300";
    case "REVIEW_BENDAHARA":
      return "bg-blue-50 text-blue-800 border-blue-300";
    case "MENUNGGU_ACC_KEPSEK":
      return "bg-purple-50 text-purple-800 border-purple-300";
    case "DISETUJUI":
      return "bg-emerald-50 text-emerald-800 border-emerald-300";
  }
}
