"use client";

import { useState } from "react";
import { STATUS_LABELS, computeItemTotals } from "@/lib/rkas-rules";
import {
  buildArkasWorksheet,
  formatArkasNumber,
  type WorksheetStage,
} from "@/lib/arkas-worksheet";
import { useFiscalYears } from "@/lib/use-fiscal-years";

const SOURCE_REVENUE_CODE: Record<string, string> = {
  BOSP_REGULER: "4.3.1.01.",
  BOSP_KINERJA: "4.3.1.02.",
  BOSDA_PROV: "4.3.1.03.",
  KOMITE: "4.3.2.01.",
  SILPA: "4.3.9.01.",
  LAINNYA: "4.3.9.99.",
};

export default function ExportPage() {
  const { years, setSelectedYearId: setSelectedId, activeYear, loading } = useFiscalYears();
  const [filterSource, setFilterSource] = useState("ALL");
  const [filterStage, setFilterStage] = useState<WorksheetStage>("ALL");
  const [filterBelanja, setFilterBelanja] = useState<"ALL" | "5.1" | "5.2">("ALL");
  const [hideEmptySources, setHideEmptySources] = useState(true);

  if (loading || !activeYear) {
    return <div className="py-12 text-center text-sm text-[#646C84]">Memuat pratinjau Kertas Kerja...</div>;
  }

  const stagePagu = (s: { paguTahap1: number; paguTahap2: number }) =>
    filterStage === "TAHAP1"
      ? s.paguTahap1
      : filterStage === "TAHAP2"
      ? s.paguTahap2
      : s.paguTahap1 + s.paguTahap2;

  const baseSources =
    filterSource === "ALL"
      ? activeYear.fundingSources
      : activeYear.fundingSources.filter((s) => s.id === Number(filterSource));

  const visibleSources = hideEmptySources
    ? baseSources.filter(
        (s) =>
          stagePagu(s) > 0 ||
          activeYear.rkasItems.some((i) => {
            if (i.fundingSourceId !== s.id) return false;
            const t = computeItemTotals(i);
            return filterStage === "TAHAP1"
              ? t.totalTahap1 > 0
              : filterStage === "TAHAP2"
              ? t.totalTahap2 > 0
              : t.totalAnnual > 0;
          })
      )
    : baseSources;

  const visibleSourceIds = new Set(visibleSources.map((s) => s.id));
  const rawItems = (
    filterSource === "ALL"
      ? activeYear.rkasItems.filter((i) => !hideEmptySources || visibleSourceIds.has(i.fundingSourceId))
      : activeYear.rkasItems.filter((i) => i.fundingSourceId === Number(filterSource))
  ).filter((i) => {
    if (filterBelanja === "5.1" && !i.accountCode.trim().startsWith("5.1")) return false;
    if (filterBelanja === "5.2" && !i.accountCode.trim().startsWith("5.2")) return false;
    return true;
  });

  const visibleItems = hideEmptySources
    ? rawItems.filter((i) => computeItemTotals(i).totalAnnual > 0)
    : rawItems;

  const totalPenerimaan = visibleSources.reduce((acc, s) => acc + stagePagu(s), 0);
  const worksheet = buildArkasWorksheet(visibleItems, filterStage);
  const stageLabel =
    filterStage === "TAHAP1"
      ? "I (Januari - Juni)"
      : filterStage === "TAHAP2"
      ? "II (Juli - Desember)"
      : "I dan II";
  const todayFormatted = new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const excelParams = new URLSearchParams({
    fiscalYearId: String(activeYear.id),
    source: filterSource,
    stage: filterStage,
    belanja: filterBelanja,
    hideEmpty: hideEmptySources ? "1" : "0",
  });

  return (
    <div className="space-y-5 print:space-y-0">
      {/* Toolbar (hidden on print) */}
      <div className="no-print card-surface flex flex-wrap items-center justify-between gap-3 p-4 animate-fade-up">
        <div>
          <h1 className="text-xl font-bold text-[#1A1D2B]">Cetak PDF & Export Excel — Format ARKAS 4</h1>
          <p className="text-xs text-[#646C84]">
            Tampilan cetak persis format resmi Kertas Kerja RKAS Per Tahap Kemendikdasmen.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Pilih Tahun Anggaran"
            value={activeYear.id}
            onChange={(e) => setSelectedId(Number(e.target.value))}
            className="rounded-full border border-[#DCE3F2] bg-[#E4E9F7]/65 px-4 py-2 text-xs font-semibold text-[#2D3C8E]"
          >
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                Tahun {y.year} ({STATUS_LABELS[y.status]})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Sumber Dana Cetak"
            value={filterSource}
            onChange={(e) => setFilterSource(e.target.value)}
            className="rounded-full border border-[#DCE3F2] bg-white px-3.5 py-2 text-xs font-medium text-[#1A1D2B]"
          >
            <option value="ALL">Semua Sumber Dana</option>
            {activeYear.fundingSources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Pilih Tahap Cetak"
            value={filterStage}
            onChange={(e) => setFilterStage(e.target.value as WorksheetStage)}
            className="rounded-full border border-[#DCE3F2] bg-white px-3.5 py-2 text-xs font-medium text-[#1A1D2B]"
          >
            <option value="ALL">Tahap I &amp; II (Setahun)</option>
            <option value="TAHAP1">Khusus Tahap I (Jan–Jun)</option>
            <option value="TAHAP2">Khusus Tahap II (Jul–Des)</option>
          </select>

          <select
            aria-label="Filter Jenis Belanja Cetak"
            value={filterBelanja}
            onChange={(e) => setFilterBelanja(e.target.value as "ALL" | "5.1" | "5.2")}
            className="rounded-full border border-[#DCE3F2] bg-white px-3.5 py-2 text-xs font-medium text-[#1A1D2B]"
          >
            <option value="ALL">Semua Belanja</option>
            <option value="5.1">Belanja Operasi (5.1)</option>
            <option value="5.2">Belanja Modal (5.2)</option>
          </select>

          <label className="flex items-center gap-1.5 rounded-full border border-[#DCE3F2] bg-white px-3 py-2 text-xs font-medium text-[#1A1D2B] cursor-pointer">
            <input
              type="checkbox"
              checked={hideEmptySources}
              onChange={(e) => setHideEmptySources(e.target.checked)}
              className="accent-[#4F67E8]"
            />
            Sembunyikan dana kosong
          </label>

          <a
            data-testid="export-excel-link"
            href={`/api/export/excel?${excelParams.toString()}`}
            className="rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition"
          >
            Download Excel (.xlsx)
          </a>

          <button
            onClick={() => window.print()}
            className="rounded-full bg-[#4F67E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3B52D4] transition"
          >
            Cetak / Simpan PDF
          </button>
        </div>
      </div>

      {/* Printable Official ARKAS 4 Document */}
      <div className="card-surface p-6 sm:p-8 print:rounded-none print:border-0 print:p-0 print:shadow-none bg-white text-black animate-fade-up print:animate-none">
        {/* Official Title */}
        <div className="text-center">
          <h2 className="text-sm sm:text-base font-bold uppercase tracking-wide">
            KERTAS KERJA RENCANA KEGIATAN DAN ANGGARAN SEKOLAH (RKAS) PER TAHAP
          </h2>
          <div className="text-xs sm:text-sm font-bold uppercase">
            TAHUN ANGGARAN : {activeYear.year}
          </div>
        </div>

        {/* School Identity */}
        <table className="mt-5 text-xs">
          <tbody>
            <tr>
              <td className="pr-4 py-0.5 w-32">NPSN</td>
              <td className="pr-2 py-0.5">:</td>
              <td className="py-0.5 font-medium">{activeYear.npsn || "-"}</td>
            </tr>
            <tr>
              <td className="pr-4 py-0.5">Nama Sekolah</td>
              <td className="pr-2 py-0.5">:</td>
              <td className="py-0.5 font-medium uppercase">{activeYear.schoolName}</td>
            </tr>
            <tr>
              <td className="pr-4 py-0.5">Status Dokumen</td>
              <td className="pr-2 py-0.5">:</td>
              <td className="py-0.5">{STATUS_LABELS[activeYear.status]}</td>
            </tr>
            <tr>
              <td className="pr-4 py-0.5">Tahap</td>
              <td className="pr-2 py-0.5">:</td>
              <td className="py-0.5">{stageLabel}</td>
            </tr>
          </tbody>
        </table>

        {/* A. PENERIMAAN */}
        <div className="mt-5">
          <div className="text-xs font-bold uppercase">A. PENERIMAAN</div>
          <div className="mt-1 text-xs font-semibold">Sumber Dana :</div>
          <div className="mt-1.5 overflow-x-auto">
            <table className="w-full max-w-xl border-collapse border border-black text-xs">
              <thead>
                <tr className="bg-slate-100 text-center font-bold">
                  <th className="border border-black px-2 py-1.5 w-24">No. Kode</th>
                  <th className="border border-black px-3 py-1.5">Penerimaan</th>
                  <th className="border border-black px-3 py-1.5 w-36">Jumlah</th>
                </tr>
              </thead>
              <tbody>
                {visibleSources.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="border border-black px-3 py-2 text-center text-slate-500">
                      Belum ada sumber dana terisi.
                    </td>
                  </tr>
                ) : (
                  visibleSources.map((src, idx) => (
                    <tr key={src.id}>
                      <td className="border border-black px-2 py-1 text-center font-mono text-[11px]">
                        {SOURCE_REVENUE_CODE[src.code] ?? `4.3.9.0${idx + 1}.`}
                      </td>
                      <td className="border border-black px-3 py-1">{src.name}</td>
                      <td className="border border-black px-3 py-1 text-right">
                        {formatArkasNumber(stagePagu(src))}
                      </td>
                    </tr>
                  ))
                )}
                <tr className="font-bold">
                  <td colSpan={2} className="border border-black px-3 py-1.5">
                    Total Penerimaan
                  </td>
                  <td className="border border-black px-3 py-1.5 text-right">
                    {formatArkasNumber(totalPenerimaan)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* B. BELANJA */}
        <div className="mt-5">
          <div className="text-xs font-bold uppercase mb-1.5">
            B. BELANJA
            {filterBelanja === "5.1"
              ? " — BELANJA OPERASI (5.1)"
              : filterBelanja === "5.2"
              ? " — BELANJA MODAL (5.2)"
              : ""}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-black text-[11px]">
              <thead>
                <tr className="bg-slate-100 text-center font-bold">
                  <th rowSpan={2} className="border border-black px-1.5 py-1.5 w-10">
                    No.<br />Urut
                  </th>
                  <th rowSpan={2} className="border border-black px-1.5 py-1.5 w-24">
                    Kode<br />Rekening
                  </th>
                  <th rowSpan={2} className="border border-black px-1.5 py-1.5 w-16">
                    Kode<br />Program
                  </th>
                  <th rowSpan={2} className="border border-black px-2.5 py-1.5">
                    Uraian
                  </th>
                  <th colSpan={3} className="border border-black px-1.5 py-1">
                    Rincian Perhitungan
                  </th>
                  <th rowSpan={2} className="border border-black px-2 py-1.5 w-24">
                    Jumlah
                  </th>
                  <th colSpan={2} className="border border-black px-1.5 py-1">
                    Tahap
                  </th>
                </tr>
                <tr className="bg-slate-100 text-center font-bold">
                  <th className="border border-black px-1.5 py-1 w-12">Volume</th>
                  <th className="border border-black px-1.5 py-1 w-16">Satuan</th>
                  <th className="border border-black px-1.5 py-1 w-20">Tarif Harga</th>
                  <th className="border border-black px-2 py-1 w-24">1</th>
                  <th className="border border-black px-2 py-1 w-24">2</th>
                </tr>
              </thead>
              <tbody>
                {worksheet.rows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="border border-black px-3 py-6 text-center text-slate-600">
                      Belum ada rincian belanja.
                    </td>
                  </tr>
                ) : (
                  worksheet.rows.map((row) => {
                    if (row.kind === "snp" || row.kind === "subprogram" || row.kind === "activity") {
                      const bgClass =
                        row.kind === "snp"
                          ? "bg-[#FDE2E2]"
                          : row.kind === "subprogram"
                          ? "bg-[#DCFCE7]"
                          : "bg-[#FEF9C3]";
                      return (
                        <tr key={`exp-${row.kind}-${row.rowNo}`} className={`${bgClass} font-bold`}>
                          <td className="border border-black px-1.5 py-1 text-center">{row.rowNo}.</td>
                          <td className="border border-black px-1.5 py-1" />
                          <td className="border border-black px-1.5 py-1 font-mono">{row.programCode}</td>
                          <td className="border border-black px-2.5 py-1">{row.label}</td>
                          <td className="border border-black px-1.5 py-1" />
                          <td className="border border-black px-1.5 py-1" />
                          <td className="border border-black px-1.5 py-1" />
                          <td className="border border-black px-2 py-1 text-right whitespace-nowrap">
                            {formatArkasNumber(row.total)}
                          </td>
                          <td className="border border-black px-2 py-1 text-right whitespace-nowrap">
                            {formatArkasNumber(row.tahap1)}
                          </td>
                          <td className="border border-black px-2 py-1 text-right whitespace-nowrap">
                            {formatArkasNumber(row.tahap2)}
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={`exp-item-${row.item.id}`}>
                        <td className="border border-black px-1.5 py-1 text-center">{row.rowNo}.</td>
                        <td className="border border-black px-1.5 py-1 font-mono break-all">{row.accountCode}</td>
                        <td className="border border-black px-1.5 py-1 font-mono whitespace-nowrap">{row.programCode}</td>
                        <td className="border border-black px-2.5 py-1">{row.description}</td>
                        <td className="border border-black px-1.5 py-1 text-right whitespace-nowrap">
                          {formatArkasNumber(row.volume)}
                        </td>
                        <td className="border border-black px-1.5 py-1">{row.unit}</td>
                        <td className="border border-black px-1.5 py-1 text-right whitespace-nowrap">
                          {formatArkasNumber(row.unitPrice)}
                        </td>
                        <td className="border border-black px-2 py-1 text-right whitespace-nowrap">
                          {formatArkasNumber(row.total)}
                        </td>
                        <td className="border border-black px-2 py-1 text-right whitespace-nowrap">
                          {formatArkasNumber(row.tahap1)}
                        </td>
                        <td className="border border-black px-2 py-1 text-right whitespace-nowrap">
                          {formatArkasNumber(row.tahap2)}
                        </td>
                      </tr>
                    );
                  })
                )}
                <tr className="font-bold bg-slate-50">
                  <td colSpan={7} className="border border-black px-3 py-1.5 text-center">
                    Jumlah
                  </td>
                  <td className="border border-black px-2 py-1.5 text-right whitespace-nowrap">
                    {formatArkasNumber(worksheet.grandTotal)}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-right whitespace-nowrap">
                    {formatArkasNumber(worksheet.grandTahap1)}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-right whitespace-nowrap">
                    {formatArkasNumber(worksheet.grandTahap2)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* 3-Column Official Signature Block (Komite, Kepala Sekolah, Bendahara) */}
        <div className="mt-10 grid grid-cols-3 gap-6 text-center text-xs break-inside-avoid">
          <div>
            <div className="mt-5 font-bold">Komite Sekolah</div>
            <div className="mt-16 border-b border-black mx-auto w-48" />
            <div className="mt-1 text-[11px] text-slate-600">( ........................................ )</div>
          </div>
          <div>
            <div className="mt-5 font-bold">Kepala Sekolah</div>
            <div className="mt-16 border-b border-black mx-auto w-48" />
            <div className="mt-1 text-[11px] text-slate-600">NIP: ....................................</div>
          </div>
          <div>
            <div className="text-[11px]">{todayFormatted}</div>
            <div className="mt-1 font-bold">Bendahara Sekolah</div>
            <div className="mt-16 border-b border-black mx-auto w-48" />
            <div className="mt-1 text-[11px] text-slate-600">NIP: ....................................</div>
          </div>
        </div>

        {/* Footer note matching ARKAS 4 print */}
        <div className="mt-8 pt-2 border-t border-slate-300 flex items-center justify-between text-[10px] italic text-slate-600">
          <span>
            Kertas Kerja perTahap - NPSN : {activeYear.npsn || "-"}, Nama Sekolah : {activeYear.schoolName}
          </span>
          <span>Tahun Anggaran {activeYear.year}</span>
        </div>
      </div>
    </div>
  );
}
