"use client";

import { useState } from "react";
import {
  STATUS_LABELS,
  canEditBudget,
  computeFundingSummary,
  formatRupiah,
} from "@/lib/rkas-rules";
import { useFiscalYears } from "@/lib/use-fiscal-years";
import type { FundingSourceDto } from "@/lib/client-types";

export default function PaguPage() {
  const { user, years, setSelectedYearId: setSelectedId, activeYear, loading, reload: loadData } = useFiscalYears();
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<FundingSourceDto | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [formName, setFormName] = useState("");
  const [formT1, setFormT1] = useState("0");
  const [formT2, setFormT2] = useState("0");
  const [formNotes, setFormNotes] = useState("");

  const editable = Boolean(user && activeYear && canEditBudget(user.role, activeYear.status));

  function openEdit(src: FundingSourceDto) {
    setEditing(src);
    setFormName(src.name);
    setFormT1(String(src.paguTahap1));
    setFormT2(String(src.paguTahap2));
    setFormNotes(src.notes);
    setError("");
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setError("");
    const res = await fetch(`/api/funding-sources/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: formName,
        paguTahap1: Number(formT1),
        paguTahap2: Number(formT2),
        notes: formNotes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Gagal menyimpan pagu");
      return;
    }
    setEditing(null);
    await loadData();
  }

  async function handleAddSource(e: React.FormEvent) {
    e.preventDefault();
    if (!activeYear) return;
    setError("");
    const res = await fetch("/api/funding-sources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fiscalYearId: activeYear.id,
        name: formName,
        paguTahap1: Number(formT1),
        paguTahap2: Number(formT2),
        notes: formNotes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Gagal menambah sumber dana");
      return;
    }
    setShowAdd(false);
    await loadData();
  }

  async function handleDelete(src: FundingSourceDto) {
    if (!confirm(`Hapus sumber dana "${src.name}"?`)) return;
    setError("");
    const res = await fetch(`/api/funding-sources/${src.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Gagal menghapus sumber dana");
      return;
    }
    await loadData();
  }

  if (loading || !activeYear) {
    return <div className="py-12 text-center text-sm text-slate-500">Memuat data pagu...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pagu & Sumber Dana — {activeYear.year}</h1>
          <p className="text-sm text-slate-600">
            Status: <strong>{STATUS_LABELS[activeYear.status]}</strong>{" "}
            {!editable && "· Mode baca saja (hanya Operator dapat mengedit saat Draft/Revisi)"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Pilih Tahun Anggaran"
            value={activeYear.id}
            onChange={(e) => setSelectedId(Number(e.target.value))}
            className="rounded-full border border-[#DCE3F2] bg-[#E4E9F7]/65 px-4 py-2 text-xs font-semibold text-[#2D3C8E]"
          >
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                Tahun {y.year}
              </option>
            ))}
          </select>

          {editable && (
            <button
              onClick={() => {
                setShowAdd(true);
                setFormName("");
                setFormT1("0");
                setFormT2("0");
                setFormNotes("");
                setError("");
              }}
              className="rounded-full bg-[#4F67E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3B52D4] transition duration-200 hover:-translate-y-0.5"
            >
              + Tambah Sumber Dana
            </button>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="card-surface overflow-x-auto animate-fade-up">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-700">
            <tr>
              <th scope="col" className="px-4 py-3">Sumber Dana</th>
              <th scope="col" className="px-4 py-3 text-right">Pagu Tahap 1 (Jan–Jun)</th>
              <th scope="col" className="px-4 py-3 text-right">Pagu Tahap 2 (Jul–Des)</th>
              <th scope="col" className="px-4 py-3 text-right">Total Pagu</th>
              <th scope="col" className="px-4 py-3 text-right">Teranggarkan</th>
              <th scope="col" className="px-4 py-3 text-right">Sisa Pagu</th>
              {editable && <th scope="col" className="px-4 py-3 text-right">Aksi</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {activeYear.fundingSources.map((src) => {
              const items = activeYear.rkasItems.filter((i) => i.fundingSourceId === src.id);
              const sum = computeFundingSummary(src, items);
              return (
                <tr key={src.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{src.name}</div>
                    {src.notes && <div className="text-xs text-slate-600">{src.notes}</div>}
                  </td>
                  <td className="px-4 py-3 text-right">{formatRupiah(src.paguTahap1)}</td>
                  <td className="px-4 py-3 text-right">{formatRupiah(src.paguTahap2)}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatRupiah(sum.paguTotal)}</td>
                  <td className="px-4 py-3 text-right text-blue-700">{formatRupiah(sum.usedTotal)}</td>
                  <td className={`px-4 py-3 text-right font-semibold ${sum.isOverTotal ? "text-red-700" : "text-emerald-700"}`}>
                    {formatRupiah(sum.remainingTotal)}
                  </td>
                  {editable && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        onClick={() => openEdit(src)}
                        className="mr-3 text-xs font-semibold text-blue-700 hover:underline"
                      >
                        Ubah
                      </button>
                      <button
                        onClick={() => handleDelete(src)}
                        className="text-xs font-semibold text-red-700 hover:underline"
                      >
                        Hapus
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
          <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
            {(() => {
              const totals = activeYear.fundingSources.reduce(
                (acc, src) => {
                  const items = activeYear.rkasItems.filter((i) => i.fundingSourceId === src.id);
                  const sum = computeFundingSummary(src, items);
                  return {
                    t1: acc.t1 + src.paguTahap1,
                    t2: acc.t2 + src.paguTahap2,
                    pagu: acc.pagu + sum.paguTotal,
                    used: acc.used + sum.usedTotal,
                    rem: acc.rem + sum.remainingTotal,
                  };
                },
                { t1: 0, t2: 0, pagu: 0, used: 0, rem: 0 }
              );
              return (
                <tr>
                  <td className="px-4 py-3">Total Semua Sumber Dana</td>
                  <td className="px-4 py-3 text-right">{formatRupiah(totals.t1)}</td>
                  <td className="px-4 py-3 text-right">{formatRupiah(totals.t2)}</td>
                  <td className="px-4 py-3 text-right">{formatRupiah(totals.pagu)}</td>
                  <td className="px-4 py-3 text-right text-blue-700">{formatRupiah(totals.used)}</td>
                  <td className={`px-4 py-3 text-right ${totals.rem < 0 ? "text-red-700" : "text-emerald-700"}`}>
                    {formatRupiah(totals.rem)}
                  </td>
                  {editable && <td className="px-4 py-3" />}
                </tr>
              );
            })()}
          </tfoot>
        </table>
      </div>

      {(editing || showAdd) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pagu-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 id="pagu-modal-title" className="text-lg font-bold text-slate-900">
              {editing ? `Ubah Pagu — ${editing.name}` : "Tambah Sumber Dana Baru"}
            </h3>
            <form onSubmit={editing ? handleSaveEdit : handleAddSource} className="mt-4 space-y-3">
              <div>
                <label htmlFor="pagu-name" className="block text-xs font-medium text-slate-700">
                  Nama Sumber Dana
                </label>
                <input
                  id="pagu-name"
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Mis. BOSP Reguler / Hibah Provinsi"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pagu-t1" className="block text-xs font-medium text-slate-700">
                    Pagu Tahap 1 (Rp)
                  </label>
                  <input
                    id="pagu-t1"
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={formT1}
                    onChange={(e) => setFormT1(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="pagu-t2" className="block text-xs font-medium text-slate-700">
                    Pagu Tahap 2 (Rp)
                  </label>
                  <input
                    id="pagu-t2"
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={formT2}
                    onChange={(e) => setFormT2(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="pagu-notes" className="block text-xs font-medium text-slate-700">
                  Keterangan
                </label>
                <input
                  id="pagu-notes"
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Mis. 600 siswa x Rp 1.500.000"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    setShowAdd(false);
                  }}
                  className="rounded-md border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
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
