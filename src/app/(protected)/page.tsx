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
import { computeBospCompliance } from "@/lib/bosp-compliance";
import { useFiscalYears } from "@/lib/use-fiscal-years";

const SNP_SHORT_LABELS: Record<number, string> = {
  1: "Kompetensi",
  2: "Isi",
  3: "Proses",
  4: "PTK",
  5: "Sarpras",
  6: "Pengelolaan",
  7: "Pembiayaan",
  8: "Penilaian",
};

function DonutGauge({ percent, label, amount }: { percent: number; label: string; amount: string }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <div
      title={`${label}: ${amount} (${clamped}%)`}
      className="flex flex-col items-center text-center group"
    >
      <div className="relative h-16 w-16 flex items-center justify-center">
        <svg className="h-16 w-16 -rotate-90" viewBox="0 0 60 60" aria-hidden="true">
          <circle
            cx="30"
            cy="30"
            r={r}
            fill="none"
            stroke="#E4E9F7"
            strokeWidth="6"
          />
          <circle
            cx="30"
            cy="30"
            r={r}
            fill="none"
            stroke="#556CE8"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            className="transition-all duration-500 ease-out"
          />
        </svg>
        <span className="absolute text-xs font-bold text-[#1A1D2B] tabular-nums">
          {clamped}%
        </span>
      </div>
      <span className="mt-1.5 text-[11px] font-medium text-[#646C84] leading-tight line-clamp-1">
        {label}
      </span>
    </div>
  );
}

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
    return (
      <div className="grid gap-5 xl:grid-cols-12 animate-pulse">
        <div className="xl:col-span-8 space-y-5">
          <div className="h-36 rounded-2xl bg-white/80" />
          <div className="grid gap-5 md:grid-cols-12">
            <div className="md:col-span-7 h-64 rounded-2xl bg-white/80" />
            <div className="md:col-span-5 h-64 rounded-2xl bg-white/80" />
          </div>
        </div>
        <div className="xl:col-span-4 h-96 rounded-2xl bg-white/80" />
      </div>
    );
  }

  if (!activeYear || !user) {
    return (
      <div className="card-surface p-8 text-center">
        <p className="text-[#646C84]">Belum ada data tahun anggaran.</p>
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
  const absorptionPct = grandPagu > 0 ? Math.round((grandUsed / grandPagu) * 100) : 0;
  const syncedCount = activeYear.rkasItems.filter((i) => i.isSyncedArkas).length;
  const totalItems = activeYear.rkasItems.length;
  const anyOverflow = summaries.some((s) => s.isOverTahap1 || s.isOverTahap2 || s.isOverTotal);

  const snpTotals = SNP_STANDARDS.map((snp) => {
    const items = activeYear.rkasItems.filter((i) => i.snpCode === snp.code);
    const total = items.reduce((acc, i) => acc + computeItemTotals(i).totalAnnual, 0);
    const pct = grandUsed > 0 ? Math.round((total / grandUsed) * 100) : 0;
    return { ...snp, total, pct, count: items.length };
  });

  const compliance = computeBospCompliance(activeYear.fundingSources, activeYear.rkasItems);

  const status = activeYear.status;
  const timelineSteps = [
    { key: "DRAFT", step: "Tahap 1", title: "Draft Operator", desc: "Penyusunan rincian 12 bulan & pagu" },
    { key: "REVIEW_BENDAHARA", step: "Tahap 2", title: "Review Bendahara", desc: "Verifikasi kewajaran harga & rekening" },
    { key: "MENUNGGU_ACC_KEPSEK", step: "Tahap 3", title: "Menunggu ACC Kepsek", desc: "Pengesahan akhir Kepala Sekolah" },
    { key: "DISETUJUI", step: "Tahap 4", title: "Disetujui & Terkunci", desc: `${syncedCount}/${totalItems} item tersalin ke ARKAS 4` },
  ] as const;

  const order = ["DRAFT", "REVIEW_BENDAHARA", "MENUNGGU_ACC_KEPSEK", "DISETUJUI"];
  const currentStepIdx = status === "REVISI" ? 0 : order.indexOf(status);

  return (
    <div className="space-y-5">
      {message && (
        <div
          role="alert"
          className={`rounded-2xl border px-4 py-3 text-sm animate-fade-up ${
            message.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {message.text}
        </div>
      )}

      {anyOverflow && (
        <div role="alert" className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 animate-fade-up">
          <strong>Peringatan Pagu:</strong> Ada sumber dana yang melebihi pagu Tahap 1, Tahap 2, atau Total. Periksa tabel sumber dana di bawah sebelum mengajukan pengesahan.
        </div>
      )}

      {/* Main Asymmetric Grid (Pinterest Light-Mode Academic Dashboard Layout) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 items-start">
        {/* Left & Center Column (8 cols) */}
        <div className="xl:col-span-8 space-y-5 min-w-0">
          {/* Greeting Hero Card */}
          <section className="card-surface p-6 animate-fade-up">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1D2B]">
                    Halo, {user.name}
                  </h1>
                  <span className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${statusBadgeClass(status)}`}>
                    {STATUS_LABELS[status]}
                    {activeYear.revisionNumber > 0 ? ` · Revisi #${activeYear.revisionNumber}` : ""}
                  </span>
                </div>
                <p className="text-sm text-[#646C84]">
                  <strong className="text-[#1A1D2B]">{activeYear.schoolName}</strong> (NPSN {activeYear.npsn || "-"}) ·{" "}
                  <span className="tabular-nums">
                    {totalItems} rincian kegiatan di {activeYear.fundingSources.length} sumber dana · Serapan{" "}
                    <strong className="text-[#2D3C8E]">{absorptionPct}%</strong>.
                  </span>
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-4 text-xs font-semibold">
                  <Link href="/rkas" className="text-[#4F67E8] underline underline-offset-4 hover:text-[#2D3C8E]">
                    Buka Kertas Kerja RKAS
                  </Link>
                  <Link href="/export" className="text-[#646C84] underline underline-offset-4 hover:text-[#1A1D2B]">
                    Cetak & Export Excel
                  </Link>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  aria-label="Pilih Tahun Anggaran"
                  value={activeYear.id}
                  onChange={(e) => setSelectedId(Number(e.target.value))}
                  className="rounded-full border border-[#DCE3F2] bg-[#E4E9F7]/65 px-4 py-2 text-xs font-semibold text-[#2D3C8E] hover:bg-[#E4E9F7] transition"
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
                    className="rounded-full bg-[#4F67E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3B52D4] transition duration-200 hover:-translate-y-0.5"
                  >
                    + Tahun Baru
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Indikator Kepatuhan Juknis BOSP (Honor <= 20%, Buku >= 10%, Pemeliharaan Sarpras <= 20%) */}
          <section className="card-surface p-5 animate-fade-up space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#1A1D2B]">
                  Indikator Batas & Pemisahan Anggaran (Juknis BOSP)
                </h2>
                <p className="text-xs text-[#646C84] tabular-nums">
                  Basis perhitungan: <strong className="text-[#1A1D2B]">{compliance.baseLabel}</strong> ({formatRupiah(compliance.basePagu)})
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                  compliance.hasViolation
                    ? "bg-red-100 text-red-700 border border-red-200"
                    : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                }`}
              >
                {compliance.hasViolation ? "Ada Indikator Perlu Penyesuaian" : "Sesuai Batas Juknis"}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {compliance.indicators.slice(0, 3).map((ind) => {
                const isRed = ind.status === "VIOLATION";
                const barWidth = Math.min(100, Math.max(0, ind.actualPct));
                return (
                  <div
                    key={ind.id}
                    className={`rounded-xl border p-3.5 transition ${
                      isRed
                        ? "border-red-300 bg-red-50/80"
                        : "border-emerald-200 bg-emerald-50/45"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-[#1A1D2B] leading-snug">{ind.label}</span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isRed ? "bg-red-600 text-white" : "bg-emerald-700 text-white"
                        }`}
                      >
                        {ind.ruleLabel}
                      </span>
                    </div>

                    <div className="mt-2 flex items-baseline justify-between gap-2 tabular-nums">
                      <span className={`text-xl font-bold ${isRed ? "text-red-700" : "text-emerald-800"}`}>
                        {ind.actualPct}%
                      </span>
                      <span className="text-xs font-semibold text-[#1A1D2B]">
                        {formatRupiah(ind.actualAmount)}
                      </span>
                    </div>

                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/80 border border-slate-200/70">
                      <div
                        className={`h-full transition-all duration-500 ${isRed ? "bg-red-600" : "bg-emerald-600"}`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>

                    <div className={`mt-2 text-[11px] font-medium tabular-nums ${isRed ? "text-red-700" : "text-emerald-800"}`}>
                      {ind.ruleType === "MAX" ? (
                        isRed ? (
                          ind.stageSplit && (ind.stageSplit.tahap1.isOver || ind.stageSplit.tahap2.isOver) && (ind.diffAmount ?? 0) >= 0 ? (
                            <>Melebihi batas 20% pada salah satu tahap</>
                          ) : (
                            <>Melebihi batas {formatRupiah(Math.abs(ind.diffAmount ?? 0))}</>
                          )
                        ) : (
                          <>Aman · sisa kuota {formatRupiah(ind.diffAmount ?? 0)}</>
                        )
                      ) : isRed ? (
                        <>Kurang {formatRupiah(Math.abs(ind.diffAmount ?? 0))} dari minimal 10%</>
                      ) : (
                        <>Memenuhi · +{formatRupiah(ind.diffAmount ?? 0)} di atas 10%</>
                      )}
                    </div>

                    {ind.stageSplit && (
                      <div className="mt-2.5 grid grid-cols-2 gap-1.5 border-t border-slate-200/70 pt-2 text-[10px] tabular-nums">
                        <div
                          className={`rounded-lg px-2 py-1.5 ${
                            ind.stageSplit.tahap1.isOver
                              ? "bg-red-100/90 text-red-800 border border-red-200"
                              : "bg-white/85 text-[#1A1D2B] border border-slate-200/70"
                          }`}
                        >
                          <div className="flex items-center justify-between font-bold">
                            <span>Tahap 1</span>
                            <span className={ind.stageSplit.tahap1.isOver ? "text-red-700" : "text-[#2D3C8E]"}>
                              {ind.stageSplit.tahap1.pct}%
                            </span>
                          </div>
                          <div className="mt-0.5 font-semibold">{formatRupiah(ind.stageSplit.tahap1.amount)}</div>
                          {ind.ruleType === "MAX" && (
                            <div className="text-[9px] opacity-80">Maks {formatRupiah(ind.stageSplit.tahap1.limit)}</div>
                          )}
                        </div>

                        <div
                          className={`rounded-lg px-2 py-1.5 ${
                            ind.stageSplit.tahap2.isOver
                              ? "bg-red-100/90 text-red-800 border border-red-200"
                              : "bg-white/85 text-[#1A1D2B] border border-slate-200/70"
                          }`}
                        >
                          <div className="flex items-center justify-between font-bold">
                            <span>Tahap 2</span>
                            <span className={ind.stageSplit.tahap2.isOver ? "text-red-700" : "text-[#2D3C8E]"}>
                              {ind.stageSplit.tahap2.pct}%
                            </span>
                          </div>
                          <div className="mt-0.5 font-semibold">{formatRupiah(ind.stageSplit.tahap2.amount)}</div>
                          {ind.ruleType === "MAX" && (
                            <div className="text-[9px] opacity-80">Maks {formatRupiah(ind.stageSplit.tahap2.limit)}</div>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="mt-1.5 text-[10px] text-[#646C84]">{ind.helperText}</div>
                  </div>
                );
              })}
            </div>

            {/* Pemisahan Belanja Modal vs Operasional (Per Tahap 1 & 2) */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {compliance.indicators.slice(3).map((ind) => (
                <div
                  key={ind.id}
                  className="rounded-xl border border-[#E5EAF4] bg-[#F7F9FD] px-4 py-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#1A1D2B]">{ind.label}</div>
                      <div className="text-[10px] text-[#646C84] truncate">{ind.helperText} ({ind.itemCount} item)</div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="text-sm font-bold text-[#2D3C8E]">{ind.actualPct}%</div>
                      <div className="text-[11px] font-medium text-[#1A1D2B]">{formatRupiah(ind.actualAmount)}</div>
                    </div>
                  </div>
                  {ind.stageSplit && (
                    <div className="grid grid-cols-2 gap-1.5 border-t border-[#E5EAF4] pt-2 text-[10px] tabular-nums">
                      <div className="rounded-lg bg-white border border-[#E5EAF4] px-2.5 py-1 flex items-center justify-between">
                        <span className="text-[#646C84] font-semibold">T1 ({ind.stageSplit.tahap1.pct}%)</span>
                        <span className="font-semibold text-[#1A1D2B]">{formatRupiah(ind.stageSplit.tahap1.amount)}</span>
                      </div>
                      <div className="rounded-lg bg-white border border-[#E5EAF4] px-2.5 py-1 flex items-center justify-between">
                        <span className="text-[#646C84] font-semibold">T2 ({ind.stageSplit.tahap2.pct}%)</span>
                        <span className="font-semibold text-[#1A1D2B]">{formatRupiah(ind.stageSplit.tahap2.amount)}</span>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 2-Column Visual Analytics Row */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
            {/* Performance-Style Vertical Bar Chart: Serapan per Sumber Dana */}
            <section className="md:col-span-7 card-surface p-5 animate-fade-up flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-[#1A1D2B]">Serapan Sumber Dana</h2>
                    <div className="mt-2 flex flex-wrap items-baseline gap-2 tabular-nums">
                      <span className="text-2xl font-bold tracking-tight text-[#1A1D2B]">
                        {formatRupiah(grandUsed)}
                      </span>
                      <span className="text-xs text-[#646C84]">
                        / {formatRupiah(grandPagu)}
                      </span>
                    </div>
                    <p className={`mt-0.5 text-xs font-medium tabular-nums ${grandRemaining < 0 ? "text-red-600" : "text-emerald-700"}`}>
                      Sisa pagu: {formatRupiah(grandRemaining)}
                    </p>
                  </div>
                  <Link
                    href="/pagu"
                    className="rounded-full border border-[#1A1D2B]/20 px-3.5 py-1.5 text-xs font-semibold text-[#1A1D2B] hover:border-[#4F67E8] hover:text-[#4F67E8] transition shrink-0"
                  >
                    Kelola Pagu
                  </Link>
                </div>

                {/* Vertical Pill Bars */}
                <div className="mt-6 grid grid-cols-3 sm:grid-cols-6 gap-3 items-end">
                  {summaries.slice(0, 6).map((s) => {
                    const pct = s.paguTotal > 0 ? Math.round((s.usedTotal / s.paguTotal) * 100) : 0;
                    const barHeight = Math.max(pct > 0 ? 8 : 0, Math.min(100, pct));
                    const isOver = s.isOverTotal || s.isOverTahap1 || s.isOverTahap2;
                    return (
                      <div
                        key={s.source.id}
                        title={`${s.source.name}: ${formatRupiah(s.usedTotal)} / ${formatRupiah(s.paguTotal)} (${pct}%)`}
                        className="flex flex-col items-center min-w-0"
                      >
                        <span className={`text-[11px] font-bold tabular-nums mb-1.5 ${isOver ? "text-red-600" : "text-[#1A1D2B]"}`}>
                          {pct}%
                        </span>
                        <div className="h-28 w-7 rounded-xl bg-[#E4E9F7] flex items-end overflow-hidden p-0.5">
                          <div
                            className={`w-full rounded-lg transition-all duration-500 ease-out ${
                              isOver ? "bg-red-500" : "bg-[#556CE8]"
                            }`}
                            style={{ height: `${barHeight}%` }}
                          />
                        </div>
                        <span className="mt-2 text-[10px] font-medium text-[#646C84] text-center leading-tight line-clamp-2 w-full">
                          {s.source.name}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* My-Visit-Style Circular Donut Gauges: 8 SNP */}
            <section className="md:col-span-5 card-surface p-5 animate-fade-up">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-sm font-bold text-[#1A1D2B]">Sebaran 8 SNP</h2>
                <span className="rounded-full bg-[#E4E9F7] px-2.5 py-0.5 text-[11px] font-semibold text-[#2D3C8E]">
                  {activeYear.year}
                </span>
              </div>
              <div className="grid grid-cols-4 md:grid-cols-2 gap-x-2 gap-y-3">
                {snpTotals.map((snp) => (
                  <DonutGauge
                    key={snp.code}
                    percent={snp.pct}
                    label={`${snp.code}. ${SNP_SHORT_LABELS[snp.code] ?? snp.name}`}
                    amount={formatRupiah(snp.total)}
                  />
                ))}
              </div>
            </section>
          </div>

          {/* Clean Funding Source Tahap 1 & Tahap 2 Table */}
          <section className="card-surface overflow-hidden animate-fade-up">
            <div className="flex items-center justify-between border-b border-[#E5EAF4] px-5 py-3.5">
              <h2 className="text-sm font-bold text-[#1A1D2B]">Ringkasan Pagu Tahap 1 & Tahap 2</h2>
              <Link href="/rkas" className="text-xs font-semibold text-[#4F67E8] hover:underline">
                Lihat Rincian
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#F7F9FD] text-xs text-[#646C84]">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">Sumber Dana</th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold whitespace-nowrap">Pagu T1</th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold whitespace-nowrap">Rencana T1</th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold whitespace-nowrap">Pagu T2</th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold whitespace-nowrap">Rencana T2</th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold whitespace-nowrap">Sisa Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F9]">
                  {summaries.map((s) => (
                    <tr key={s.source.id} className="hover:bg-[#F7F9FD] transition-colors">
                      <td className="px-4 py-3 font-medium text-[#1A1D2B]">
                        <span>{s.source.name}</span>
                        <span className="ml-2 text-xs text-[#646C84]">({s.count})</span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-[#646C84]">{formatRupiah(s.source.paguTahap1)}</td>
                      <td className={`px-4 py-3 text-right whitespace-nowrap font-medium ${s.isOverTahap1 ? "text-red-600" : "text-[#1A1D2B]"}`}>
                        {formatRupiah(s.usedTahap1)}
                        {s.isOverTahap1 && <span className="block text-[10px] font-semibold">Melebihi T1</span>}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-[#646C84]">{formatRupiah(s.source.paguTahap2)}</td>
                      <td className={`px-4 py-3 text-right whitespace-nowrap font-medium ${s.isOverTahap2 ? "text-red-600" : "text-[#1A1D2B]"}`}>
                        {formatRupiah(s.usedTahap2)}
                        {s.isOverTahap2 && <span className="block text-[10px] font-semibold">Melebihi T2</span>}
                      </td>
                      <td className={`px-4 py-3 text-right whitespace-nowrap font-bold ${s.isOverTotal ? "text-red-600" : "text-emerald-700"}`}>
                        {formatRupiah(s.remainingTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Pemisahan Anggaran Lengkap 8 Standar Nasional Pendidikan (8 SNP) */}
          <section className="card-surface overflow-hidden animate-fade-up">
            <div className="flex items-center justify-between border-b border-[#E5EAF4] px-5 py-3.5">
              <h2 className="text-sm font-bold text-[#1A1D2B]">Pemisahan Anggaran per 8 Standar Nasional (SNP)</h2>
              <span className="text-xs text-[#646C84] tabular-nums">
                Total: <strong className="text-[#1A1D2B]">{formatRupiah(compliance.totalUsedAll)}</strong>
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#F7F9FD] text-xs text-[#646C84]">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Standar Nasional Pendidikan (SNP)</th>
                    <th scope="col" className="px-2.5 py-2.5 text-center font-semibold">Item</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Tahap 1</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Tahap 2</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">Total (Rp)</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">% Belanja</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">% Pagu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F9]">
                  {compliance.snpBreakdown.map((row) => (
                    <tr key={row.code} className="hover:bg-[#F7F9FD] transition-colors">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-[#1A1D2B]">
                          <span className="font-mono text-xs font-bold text-[#4F67E8] mr-1.5">0{row.code}.</span>
                          {row.name}
                        </div>
                        <div className="mt-1 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-[#E4E9F7]">
                          <div
                            className="h-full bg-[#556CE8] transition-all duration-500"
                            style={{ width: `${Math.min(100, row.pctOfUsed)}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 text-center text-[#646C84]">{row.itemCount}</td>
                      <td className="px-3 py-2.5 text-right text-[#646C84] whitespace-nowrap">
                        {formatRupiah(row.tahap1)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#646C84] whitespace-nowrap">
                        {formatRupiah(row.tahap2)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-[#1A1D2B] whitespace-nowrap">
                        {formatRupiah(row.amount)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-[#2D3C8E] whitespace-nowrap">
                        {row.pctOfUsed}%
                      </td>
                      <td className="px-4 py-2.5 text-right text-[#646C84] whitespace-nowrap">
                        {row.pctOfPagu}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right Column (4 cols): Approval Timeline + Activity History */}
        <div className="xl:col-span-4 space-y-5 min-w-0">
          {/* Calendar-Style Approval Timeline Card */}
          <section className="card-surface p-5 animate-fade-up">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold text-[#1A1D2B]">Alur Persetujuan</h2>
                <p className="text-xs text-[#646C84]">Peran Anda: {ROLE_LABELS[user.role]}</p>
              </div>
              <span className="rounded-full bg-[#E4E9F7] px-2.5 py-1 text-[11px] font-semibold text-[#2D3C8E]">
                {STATUS_LABELS[status]}
              </span>
            </div>

            <ol aria-label="Tahapan persetujuan RKAS" className="space-y-3">
              {timelineSteps.map((st, idx) => {
                const isActive = idx === currentStepIdx;
                const isDone = idx < currentStepIdx;
                return (
                  <li key={st.key} className="space-y-2.5">
                    <div
                      className={`rounded-xl px-4 py-3 transition-all duration-200 ${
                        isActive
                          ? status === "REVISI"
                            ? "bg-amber-600 text-white shadow-md"
                            : "bg-[#556CE8] text-white shadow-md"
                          : isDone
                          ? "bg-emerald-50 border border-emerald-200 text-emerald-900"
                          : "bg-[#EBEEF5] text-[#1A1D2B]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{st.title}</span>
                        <span
                          className={`text-[10px] font-semibold ${
                            isActive ? "text-white/85" : isDone ? "text-emerald-700" : "text-[#646C84]"
                          }`}
                        >
                          {isActive && status === "REVISI" ? "Perlu Revisi" : isDone ? "Selesai" : st.step}
                        </span>
                      </div>
                      <p className={`mt-0.5 text-[11px] ${isActive ? "text-white/85" : "text-[#646C84]"}`}>
                        {st.desc}
                      </p>
                    </div>
                    {isActive && idx < timelineSteps.length - 1 && (
                      <div className="flex items-center gap-2 px-1" aria-hidden="true">
                        <span className="h-2 w-2 rounded-full bg-[#556CE8]" />
                        <span className="flex-1 border-t border-dashed border-[#556CE8]/50" />
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>

            {/* Role Action Controls */}
            <div className="mt-5 pt-4 border-t border-[#E5EAF4] space-y-2.5">
              <input
                aria-label="Catatan perubahan status"
                type="text"
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="Catatan persetujuan / revisi (opsional)..."
                className="w-full rounded-xl border border-[#DCE3F2] bg-[#F7F9FD] px-3.5 py-2 text-xs text-[#1A1D2B] placeholder:text-[#646C84]"
              />
              <div className="flex flex-col gap-2">
                {canTransitionStatus(user.role, status, "REVIEW_BENDAHARA") && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (confirm("Ajukan dokumen RKAS ini ke Bendahara untuk direview?")) {
                        handleStatusTransition("REVIEW_BENDAHARA");
                      }
                    }}
                    className="w-full rounded-xl bg-[#4F67E8] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3B52D4] transition disabled:opacity-50"
                  >
                    Ajukan ke Bendahara
                  </button>
                )}

                {canTransitionStatus(user.role, status, "DRAFT") && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (confirm("Tarik kembali pengajuan ke Draft agar Anda bisa mengubah atau menghapus rincian?")) {
                        handleStatusTransition("DRAFT");
                      }
                    }}
                    className="w-full rounded-xl border border-[#4F67E8] bg-[#E4E9F7]/60 px-4 py-2 text-xs font-semibold text-[#2D3C8E] hover:bg-[#E4E9F7] transition disabled:opacity-50"
                  >
                    Batalkan Pengajuan (Kembali ke Draft)
                  </button>
                )}

                {canTransitionStatus(user.role, status, "MENUNGGU_ACC_KEPSEK") && (
                  <button
                    disabled={busy}
                    onClick={() => handleStatusTransition("MENUNGGU_ACC_KEPSEK")}
                    className="w-full rounded-xl bg-[#4F67E8] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3B52D4] transition disabled:opacity-50"
                  >
                    Verifikasi OK & Teruskan ke Kepsek
                  </button>
                )}

                {canTransitionStatus(user.role, status, "DISETUJUI") && (
                  <button
                    disabled={busy}
                    onClick={() => handleStatusTransition("DISETUJUI")}
                    className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 transition disabled:opacity-50"
                  >
                    Setujui (ACC) & Kunci RKAS
                  </button>
                )}

                {canTransitionStatus(user.role, status, "REVISI") && (
                  <button
                    disabled={busy}
                    onClick={() => handleStatusTransition("REVISI")}
                    className="w-full rounded-xl border border-amber-400 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition disabled:opacity-50"
                  >
                    {status === "DISETUJUI" ? "Buka Pergeseran / Revisi" : "Kembalikan (Revisi)"}
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Upcoming-Events-Style Status Log List */}
          <section className="space-y-3 animate-fade-up">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-bold text-[#1A1D2B]">Riwayat Status Terbaru</h2>
              <span className="text-xs text-[#646C84]">{activeYear.statusLogs.length} catatan</span>
            </div>

            {activeYear.statusLogs.length === 0 ? (
              <div className="card-surface p-4 text-xs text-[#646C84]">
                Belum ada riwayat perubahan status pada tahun anggaran ini.
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeYear.statusLogs.slice(0, 5).map((log) => (
                  <div key={log.id} className="card-surface p-3.5 flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E4E9F7] text-xs font-bold text-[#2D3C8E]">
                      {log.actor.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#1A1D2B] truncate">
                        {STATUS_LABELS[log.toStatus as FiscalStatus] ?? log.toStatus}
                      </div>
                      <div className="text-[11px] text-[#646C84] truncate">
                        {log.actor.name} · {new Date(log.createdAt).toLocaleString("id-ID")}
                      </div>
                      {log.note && (
                        <p className="mt-1 text-[11px] text-[#1A1D2B] bg-[#F3F5FA] rounded-lg px-2.5 py-1">
                          {log.note}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Modal Tambah Tahun Anggaran */}
      {showNewYear && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-year-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1D2B]/45 px-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5EAF4] bg-white p-6 shadow-2xl animate-scale-in">
            <h3 id="new-year-title" className="text-lg font-bold text-[#1A1D2B]">
              Buat Tahun Anggaran Baru
            </h3>
            <p className="mt-1 text-xs text-[#646C84]">
              Otomatis membuat 6 sumber dana standar SMA (BOSP Reguler, Kinerja, BOSDA, Komite, SiLPA, Lainnya).
            </p>
            <form onSubmit={handleCreateYear} className="mt-4 space-y-3">
              <div>
                <label htmlFor="ny-year" className="block text-xs font-semibold text-[#1A1D2B]">Tahun</label>
                <input
                  id="ny-year"
                  type="number"
                  required
                  min={2020}
                  max={2100}
                  value={newYear}
                  onChange={(e) => setNewYear(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DCE3F2] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="ny-school" className="block text-xs font-semibold text-[#1A1D2B]">Nama SMA</label>
                <input
                  id="ny-school"
                  type="text"
                  required
                  placeholder="SMA Negeri 1 ..."
                  value={newSchool}
                  onChange={(e) => setNewSchool(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DCE3F2] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="ny-npsn" className="block text-xs font-semibold text-[#1A1D2B]">NPSN</label>
                <input
                  id="ny-npsn"
                  type="text"
                  placeholder="2010xxxx"
                  value={newNpsn}
                  onChange={(e) => setNewNpsn(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DCE3F2] px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewYear(false)}
                  className="rounded-xl border border-[#DCE3F2] px-4 py-2 text-sm font-medium text-[#646C84] hover:bg-[#F3F5FA]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#4F67E8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#3B52D4] disabled:opacity-50"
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
