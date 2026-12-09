"use client";

import { useState } from "react";
import Link from "next/link";
import {
  SNP_STANDARDS,
  STATUS_LABELS,
  ROLE_LABELS,
  canTransitionStatus,
  computeFundingSummary,
  computeItemTotals,
  formatRupiah,
  type FiscalStatus,
} from "@/lib/rkas-rules";
import { statusBadgeClass } from "@/lib/client-types";
import { useFiscalYears } from "@/lib/use-fiscal-years";

export default function DashboardPage() {
  const { user, years, setSelectedYearId: setSelectedId, activeYear, loading, reload: loadData } = useFiscalYears();
  const [statusNote, setStatusNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [showNewYear, setShowNewYear] = useState(false);
  const [newYear, setNewYear] = useState(String(new Date().getFullYear() + 1));
  const [newSchool, setNewSchool] = useState("");
  const [newNpsn, setNewNpsn] = useState("");

  async function handleStatusTransition(toStatus: FiscalStatus) {
    if (!activeYear) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/fiscal-years/${activeYear.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toStatus, note: statusNote }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "err", text: data.error || "Gagal mengubah status" });
        return;
      }
      setStatusNote("");
      setMessage({ type: "ok", text: `Status berhasil diubah ke ${STATUS_LABELS[toStatus]}.` });
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateYear(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/fiscal-years", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: Number(newYear),
          schoolName: newSchool,
          npsn: newNpsn,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "err", text: data.error || "Gagal membuat tahun anggaran" });
        return;
      }
      setShowNewYear(false);
      setNewSchool("");
      setNewNpsn("");
      await loadData();
      setSelectedId(data.fiscalYear.id);
      setMessage({ type: "ok", text: `Tahun anggaran ${data.fiscalYear.year} berhasil dibuat.` });
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-500">Memuat data RKAS...</div>;
  }

  if (!activeYear || !user) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-slate-600">Belum ada data tahun anggaran.</p>
      </div>
    );
  }

  const summaries = activeYear.fundingSources.map((src) => {
    const srcItems = activeYear.rkasItems.filter((i) => i.fundingSourceId === src.id);
    return { source: src, ...computeFundingSummary(src, srcItems), count: srcItems.length };
  });

  const grandPagu = summaries.reduce((acc, s) => acc + s.paguTotal, 0);
  const grandUsed = summaries.reduce((acc, s) => acc + s.usedTotal, 0);
  const grandRemaining = grandPagu - grandUsed;
  const syncedCount = activeYear.rkasItems.filter((i) => i.isSyncedArkas).length;
  const totalItems = activeYear.rkasItems.length;
  const anyOverflow = summaries.some((s) => s.isOverTahap1 || s.isOverTahap2 || s.isOverTotal);

  const snpTotals = SNP_STANDARDS.map((snp) => {
    const items = activeYear.rkasItems.filter((i) => i.snpCode === snp.code);
    const total = items.reduce((acc, i) => acc + computeItemTotals(i).totalAnnual, 0);
    return { ...snp, total, count: items.length };
  });

  const status = activeYear.status;

  return (
    <div className="space-y-6">
      {/* Header & Year Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">
              {activeYear.schoolName} — RKAS {activeYear.year}
            </h1>
            <span className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${statusBadgeClass(status)}`}>
              {STATUS_LABELS[status]}
              {activeYear.revisionNumber > 0 ? ` (Pergeseran #${activeYear.revisionNumber})` : ""}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            NPSN: {activeYear.npsn || "-"} · Semua Sumber Dana SMA (1 Tahun Anggaran)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={activeYear.id}
            onChange={(e) => setSelectedId(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
          >
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                Tahun {y.year} ({STATUS_LABELS[y.status]})
              </option>
            ))}
          </select>

          {user.role === "OPERATOR" && (
            <button
              onClick={() => setShowNewYear(true)}
              className="rounded-lg border border-blue-700 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
            >
              + Tahun Baru
            </button>
          )}
        </div>
      </div>

      {message && (
        <div
          role="alert"
          className={`rounded-lg border px-4 py-3 text-sm ${
            message.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {message.text}
        </div>
      )}

      {anyOverflow && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          <strong>Peringatan Pagu:</strong> Ada sumber dana yang melebihi pagu Tahap 1, Tahap 2, atau Total. Periksa tabel rincian sumber dana di bawah sebelum mengajukan pengesahan.
        </div>
      )}

      {/* Ledger Summary Panel */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-slate-600">Total Teranggarkan / Total Pagu ({activeYear.fundingSources.length} sumber dana)</div>
              <div className="mt-1 flex flex-wrap items-baseline gap-2 tabular-nums">
                <span className="text-2xl font-bold text-slate-900">{formatRupiah(grandUsed)}</span>
                <span className="text-sm text-slate-500">dari {formatRupiah(grandPagu)}</span>
              </div>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-xs font-medium text-slate-600">Sisa Pagu Keseluruhan</div>
              <div className={`text-lg font-bold ${grandRemaining < 0 ? "text-red-700" : "text-emerald-700"}`}>
                {formatRupiah(grandRemaining)}
              </div>
            </div>
          </div>

          <div className="mt-3">
            <div className="flex items-center justify-between text-xs text-slate-600 mb-1 tabular-nums">
              <span>Serapan anggaran ({totalItems} rincian kegiatan)</span>
              <span className="font-semibold text-slate-900">
                {grandPagu > 0 ? Math.round((grandUsed / grandPagu) * 100) : 0}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full transition-all ${grandRemaining < 0 ? "bg-red-600" : "bg-blue-700"}`}
                style={{ width: `${Math.min(100, grandPagu > 0 ? Math.round((grandUsed / grandPagu) * 100) : 0)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="text-xs font-medium text-slate-600">Progres Salin ke Desktop ARKAS 4</div>
            <div className="mt-1 flex items-baseline justify-between tabular-nums">
              <span className="text-2xl font-bold text-slate-900">
                {syncedCount} <span className="text-sm font-normal text-slate-500">/ {totalItems} item</span>
              </span>
              <span className="text-xs font-semibold text-emerald-700">
                {totalItems > 0 ? Math.round((syncedCount / totalItems) * 100) : 0}%
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-emerald-600 transition-all"
                style={{ width: `${totalItems > 0 ? Math.round((syncedCount / totalItems) * 100) : 0}%` }}
              />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-slate-600">
              {status === "DISETUJUI" ? "Checklist aktif di Kertas Kerja" : "Aktif setelah ACC Kepsek"}
            </span>
            <Link href="/rkas" className="font-semibold text-blue-700 hover:underline">
              Buka RKAS
            </Link>
          </div>
        </div>
      </div>

      {/* Workflow Action Bar + Approval Stepper */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <ol aria-label="Tahapan persetujuan RKAS" className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
          {(
            [
              { key: "DRAFT", label: "1. Draft Operator" },
              { key: "REVIEW_BENDAHARA", label: "2. Review Bendahara" },
              { key: "MENUNGGU_ACC_KEPSEK", label: "3. Menunggu ACC Kepsek" },
              { key: "DISETUJUI", label: "4. Disetujui & Terkunci" },
            ] as const
          ).map((step) => {
            const order = ["DRAFT", "REVIEW_BENDAHARA", "MENUNGGU_ACC_KEPSEK", "DISETUJUI"];
            const currentIdx = status === "REVISI" ? 0 : order.indexOf(status);
            const stepIdx = order.indexOf(step.key);
            const isCurrent = stepIdx === currentIdx;
            const isDone = stepIdx < currentIdx;
            return (
              <li
                key={step.key}
                className={`rounded-md border px-3 py-2 font-medium ${
                  isCurrent
                    ? status === "REVISI"
                      ? "border-amber-400 bg-amber-50 text-amber-900 font-semibold"
                      : "border-blue-600 bg-blue-50 text-blue-900 font-semibold"
                    : isDone
                    ? "border-emerald-200 bg-emerald-50/60 text-emerald-800"
                    : "border-slate-200 bg-slate-50 text-slate-500"
                }`}
              >
                {step.label}
                {isCurrent && status === "REVISI" ? " (Revisi)" : ""}
              </li>
            );
          })}
        </ol>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
          <div>
            <h2 className="font-semibold text-slate-900">Tindakan Persetujuan Dokumen</h2>
            <p className="text-xs text-slate-600">
              Anda masuk sebagai <strong>{ROLE_LABELS[user.role]}</strong>. Status saat ini:{" "}
              <strong>{STATUS_LABELS[status]}</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label="Catatan perubahan status"
              type="text"
              value={statusNote}
              onChange={(e) => setStatusNote(e.target.value)}
              placeholder="Catatan persetujuan / revisi (opsional)..."
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm w-64"
            />

            {canTransitionStatus(user.role, status, "REVIEW_BENDAHARA") && (
              <button
                disabled={busy}
                onClick={() => handleStatusTransition("REVIEW_BENDAHARA")}
                className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                Ajukan ke Bendahara
              </button>
            )}

            {canTransitionStatus(user.role, status, "MENUNGGU_ACC_KEPSEK") && (
              <button
                disabled={busy}
                onClick={() => handleStatusTransition("MENUNGGU_ACC_KEPSEK")}
                className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                Verifikasi OK & Teruskan ke Kepsek
              </button>
            )}

            {canTransitionStatus(user.role, status, "DISETUJUI") && (
              <button
                disabled={busy}
                onClick={() => handleStatusTransition("DISETUJUI")}
                className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                Setujui (ACC) & Kunci RKAS
              </button>
            )}

            {canTransitionStatus(user.role, status, "REVISI") && (
              <button
                disabled={busy}
                onClick={() => handleStatusTransition("REVISI")}
                className="rounded-md border border-amber-500 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
              >
                {status === "DISETUJUI" ? "Buka Pergeseran / Revisi" : "Kembalikan (Revisi)"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Funding Source Summary Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="font-semibold text-slate-900">Ringkasan per Sumber Dana (Tahap 1 & Tahap 2)</h2>
          <Link href="/pagu" className="text-xs font-semibold text-blue-700 hover:underline">
            Kelola Pagu
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-700">
              <tr>
                <th scope="col" className="px-4 py-2.5">Sumber Dana</th>
                <th scope="col" className="px-4 py-2.5 text-right">Pagu T1 (Jan–Jun)</th>
                <th scope="col" className="px-4 py-2.5 text-right">Rencana T1</th>
                <th scope="col" className="px-4 py-2.5 text-right">Pagu T2 (Jul–Des)</th>
                <th scope="col" className="px-4 py-2.5 text-right">Rencana T2</th>
                <th scope="col" className="px-4 py-2.5 text-right">Sisa Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summaries.map((s) => (
                <tr key={s.source.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-slate-900">
                    {s.source.name}
                    <span className="ml-2 text-xs text-slate-400">({s.count} item)</span>
                  </td>
                  <td className="px-4 py-2.5 text-right">{formatRupiah(s.source.paguTahap1)}</td>
                  <td className={`px-4 py-2.5 text-right font-medium ${s.isOverTahap1 ? "text-red-600" : ""}`}>
                    {formatRupiah(s.usedTahap1)}
                    {s.isOverTahap1 && <span className="block text-[10px]">Melebihi T1!</span>}
                  </td>
                  <td className="px-4 py-2.5 text-right">{formatRupiah(s.source.paguTahap2)}</td>
                  <td className={`px-4 py-2.5 text-right font-medium ${s.isOverTahap2 ? "text-red-600" : ""}`}>
                    {formatRupiah(s.usedTahap2)}
                    {s.isOverTahap2 && <span className="block text-[10px]">Melebihi T2!</span>}
                  </td>
                  <td className={`px-4 py-2.5 text-right font-semibold ${s.isOverTotal ? "text-red-600" : "text-emerald-700"}`}>
                    {formatRupiah(s.remainingTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 8 SNP & Status Logs */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
            <h2 className="font-semibold text-slate-900">Sebaran per 8 Standar (SNP)</h2>
            <Link href="/rkas" className="text-xs font-semibold text-blue-700 hover:underline">
              Buka Kertas Kerja →
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {snpTotals.map((snp) => (
              <div key={snp.code} className="flex items-center justify-between px-5 py-2.5 text-sm">
                <span className="text-slate-700">
                  <strong>{snp.code}.</strong> {snp.name}
                </span>
                <span className="font-semibold text-slate-900 whitespace-nowrap ml-3">
                  {formatRupiah(snp.total)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3">
            <h2 className="font-semibold text-slate-900">Riwayat Persetujuan</h2>
          </div>
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {activeYear.statusLogs.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500">Belum ada riwayat perubahan status.</p>
            ) : (
              activeYear.statusLogs.map((log) => (
                <div key={log.id} className="px-5 py-3 text-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      <strong>{log.actor.name}</strong> ({ROLE_LABELS[log.actor.role]})
                    </span>
                    <span>{new Date(log.createdAt).toLocaleString("id-ID")}</span>
                  </div>
                  <div className="mt-1 text-slate-800">
                    {STATUS_LABELS[log.fromStatus]} → <strong>{STATUS_LABELS[log.toStatus]}</strong>
                  </div>
                  {log.note && <div className="mt-0.5 text-xs text-slate-600 italic">&ldquo;{log.note}&rdquo;</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Modal Tambah Tahun Anggaran */}
      {showNewYear && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-lg">
            <h3 className="text-lg font-bold text-slate-900">Buat Tahun Anggaran Baru</h3>
            <p className="mt-1 text-xs text-slate-500">
              6 sumber dana standar SMA akan dibuat otomatis.
            </p>
            <form onSubmit={handleCreateYear} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Tahun Anggaran</label>
                <input
                  type="number"
                  required
                  value={newYear}
                  onChange={(e) => setNewYear(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Nama Sekolah SMA</label>
                <input
                  type="text"
                  required
                  value={newSchool}
                  onChange={(e) => setNewSchool(e.target.value)}
                  placeholder="SMA Negeri 1 ..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">NPSN</label>
                <input
                  type="text"
                  value={newNpsn}
                  onChange={(e) => setNewNpsn(e.target.value)}
                  placeholder="2010xxxx"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewYear(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
