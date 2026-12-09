"use client";

import {
  STATUS_LABELS,
  computeFundingSummary,
  computeItemTotals,
  formatRupiah,
} from "@/lib/rkas-rules";
import { useFiscalYears } from "@/lib/use-fiscal-years";

export default function ExportPage() {
  const { years, setSelectedYearId: setSelectedId, activeYear, loading } = useFiscalYears();

  if (loading || !activeYear) {
    return <div className="py-12 text-center text-sm text-slate-500">Memuat pratinjau cetak...</div>;
  }

  const sourceMap = new Map(activeYear.fundingSources.map((s) => [s.id, s.name]));
  const summaries = activeYear.fundingSources.map((src) => ({
    src,
    ...computeFundingSummary(
      src,
      activeYear.rkasItems.filter((i) => i.fundingSourceId === src.id)
    ),
  }));
  const grandTotal = summaries.reduce((acc, s) => acc + s.usedTotal, 0);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="no-print card-surface flex flex-wrap items-center justify-between gap-3 p-4 animate-fade-up">
        <div>
          <h1 className="text-xl font-bold text-[#1A1D2B]">Cetak PDF & Export Excel</h1>
          <p className="text-xs text-[#646C84]">
            Format siap tanda tangan dan siap salin ke aplikasi desktop ARKAS 4.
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

          <a
            data-testid="export-excel-link"
            href={`/api/export/excel?fiscalYearId=${activeYear.id}`}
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

      {/* Printable Document */}
      <div className="card-surface p-6 sm:p-8 print:border-0 print:p-0 animate-fade-up">
        <div className="border-b-2 border-slate-900 pb-4 text-center">
          <h2 className="text-lg font-bold uppercase tracking-wide">
            Rencana Kegiatan dan Anggaran Sekolah (RKAS) — Tahun Anggaran {activeYear.year}
          </h2>
          <div className="mt-1 text-base font-semibold">{activeYear.schoolName}</div>
          <div className="text-xs text-slate-600">
            NPSN: {activeYear.npsn || "-"} · Status Dokumen: {STATUS_LABELS[activeYear.status]}
          </div>
        </div>

        {/* Summary Table */}
        <h3 className="mt-5 mb-2 text-sm font-bold text-slate-900">A. Ringkasan Sumber Dana</h3>
        <table className="w-full border-collapse border border-slate-300 text-xs">
          <thead className="bg-slate-100">
            <tr>
              <th className="border border-slate-300 px-2 py-1.5 text-left">Sumber Dana</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Pagu 1 Tahun</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Rencana Tahap 1</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Rencana Tahap 2</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Total Rencana</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Sisa Pagu</th>
            </tr>
          </thead>
          <tbody>
            {summaries.map((s) => (
              <tr key={s.src.id}>
                <td className="border border-slate-300 px-2 py-1">{s.src.name}</td>
                <td className="border border-slate-300 px-2 py-1 text-right">{formatRupiah(s.paguTotal)}</td>
                <td className="border border-slate-300 px-2 py-1 text-right">{formatRupiah(s.usedTahap1)}</td>
                <td className="border border-slate-300 px-2 py-1 text-right">{formatRupiah(s.usedTahap2)}</td>
                <td className="border border-slate-300 px-2 py-1 text-right font-semibold">{formatRupiah(s.usedTotal)}</td>
                <td className="border border-slate-300 px-2 py-1 text-right">{formatRupiah(s.remainingTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Detailed Items */}
        <h3 className="mt-6 mb-2 text-sm font-bold text-slate-900">B. Rincian Kegiatan RKAS (1 Tahun)</h3>
        <table className="w-full border-collapse border border-slate-300 text-[11px]">
          <thead className="bg-slate-100">
            <tr>
              <th className="border border-slate-300 px-2 py-1.5">No</th>
              <th className="border border-slate-300 px-2 py-1.5 text-left">Sumber Dana</th>
              <th className="border border-slate-300 px-2 py-1.5 text-left">Kode Keg. & Rekening</th>
              <th className="border border-slate-300 px-2 py-1.5 text-left">Uraian</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Vol</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Harga Satuan</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Tahap 1</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Tahap 2</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Jumlah</th>
            </tr>
          </thead>
          <tbody>
            {activeYear.rkasItems.map((item, idx) => {
              const t = computeItemTotals(item);
              return (
                <tr key={item.id}>
                  <td className="border border-slate-300 px-2 py-1 text-center">{idx + 1}</td>
                  <td className="border border-slate-300 px-2 py-1">
                    {sourceMap.get(item.fundingSourceId)}
                  </td>
                  <td className="border border-slate-300 px-2 py-1">
                    <div>
                      <strong>{item.activityCode}</strong> {item.activityName}
                    </div>
                    <div className="text-[10px] text-slate-600">
                      {item.accountCode} — {item.accountName}
                    </div>
                  </td>
                  <td className="border border-slate-300 px-2 py-1">{item.description}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right whitespace-nowrap">
                    {t.totalVol} {item.unit}
                  </td>
                  <td className="border border-slate-300 px-2 py-1 text-right whitespace-nowrap">
                    {formatRupiah(item.unitPrice)}
                  </td>
                  <td className="border border-slate-300 px-2 py-1 text-right whitespace-nowrap">
                    {formatRupiah(t.totalTahap1)}
                  </td>
                  <td className="border border-slate-300 px-2 py-1 text-right whitespace-nowrap">
                    {formatRupiah(t.totalTahap2)}
                  </td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-semibold whitespace-nowrap">
                    {formatRupiah(t.totalAnnual)}
                  </td>
                </tr>
              );
            })}
            <tr className="bg-slate-50 font-bold">
              <td colSpan={8} className="border border-slate-300 px-2 py-1.5 text-right">
                TOTAL ANGGARAN 1 TAHUN
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-right whitespace-nowrap">
                {formatRupiah(grandTotal)}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Signature Block */}
        <div className="mt-10 grid grid-cols-2 gap-8 text-center text-xs">
          <div>
            <div>Mengetahui,</div>
            <div className="font-semibold">Kepala {activeYear.schoolName}</div>
            <div className="h-16" />
            <div className="font-semibold underline">___________________________</div>
            <div>NIP. _______________________</div>
          </div>
          <div>
            <div>Dibuat / Diverifikasi oleh,</div>
            <div className="font-semibold">Bendahara Sekolah</div>
            <div className="h-16" />
            <div className="font-semibold underline">___________________________</div>
            <div>NIP. _______________________</div>
          </div>
        </div>
      </div>
    </div>
  );
}
