"use client";

import { useEffect, useState } from "react";
import {
  STATUS_LABELS,
  computeFundingSummary,
  computeItemTotals,
  formatRupiah,
} from "@/lib/rkas-rules";
import type { FiscalYearDto } from "@/lib/client-types";

export default function ExportPage() {
  const [years, setYears] = useState<FiscalYearDto[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/fiscal-years")
      .then((r) => r.json())
      .then((d) => {
        setYears(d.fiscalYears || []);
        if (d.fiscalYears?.length > 0) setSelectedId(d.fiscalYears[0].id);
      })
      .finally(() => setLoading(false));
  }, []);

  const activeYear = years.find((y) => y.id === selectedId) ?? years[0] ?? null;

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
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Cetak PDF & Export Excel</h1>
          <p className="text-xs text-slate-500">
            Format siap tanda tangan dan siap salin ke aplikasi desktop ARKAS 4.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeYear.id}
            onChange={(e) => setSelectedId(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                Tahun {y.year} ({STATUS_LABELS[y.status]})
              </option>
            ))}
          </select>

          <a
            href={`/api/export/excel?fiscalYearId=${activeYear.id}`}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Download Excel (.xlsx)
          </a>

          <button
            onClick={() => window.print()}
            className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
          >
            Cetak / Simpan PDF
          </button>
        </div>
      </div>

      {/* Printable Document */}
      <div className="rounded-xl border border-slate-200 bg-white p-8 print:border-0 print:p-0">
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
