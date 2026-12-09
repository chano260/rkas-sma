"use client";

import { useEffect, useState, useCallback } from "react";
import {
  STATUS_LABELS,
  canEditBudget,
  computeFundingSummary,
  formatRupiah,
} from "@/lib/rkas-rules";
import type { FiscalYearDto, FundingSourceDto, MeUserDto } from "@/lib/client-types";

export default function PaguPage() {
  const [user, setUser] = useState<MeUserDto | null>(null);
  const [years, setYears] = useState<FiscalYearDto[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<FundingSourceDto | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [formName, setFormName] = useState("");
  const [formT1, setFormT1] = useState("0");
  const [formT2, setFormT2] = useState("0");
  const [formNotes, setFormNotes] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [meRes, fyRes] = await Promise.all([
        fetch("/api/auth/me"),
        fetch("/api/fiscal-years"),
      ]);
      if (meRes.ok) setUser((await meRes.json()).user);
      if (fyRes.ok) {
        const fy = await fyRes.json();
        setYears(fy.fiscalYears);
        if (fy.fiscalYears.length > 0) {
          setSelectedId((prev) => prev ?? fy.fiscalYears[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeYear = years.find((y) => y.id === selectedId) ?? years[0] ?? null;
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
            value={activeYear.id}
            onChange={(e) => setSelectedId(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              + Tambah Sumber Dana
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600">
            <tr>
              <th className="px-4 py-3">Sumber Dana</th>
              <th className="px-4 py-3 text-right">Pagu Tahap 1 (Jan–Jun)</th>
              <th className="px-4 py-3 text-right">Pagu Tahap 2 (Jul–Des)</th>
              <th className="px-4 py-3 text-right">Total Pagu</th>
              <th className="px-4 py-3 text-right">Teranggarkan</th>
              <th className="px-4 py-3 text-right">Sisa Pagu</th>
              {editable && <th className="px-4 py-3 text-right">Aksi</th>}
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
                    {src.notes && <div className="text-xs text-slate-500">{src.notes}</div>}
                  </td>
                  <td className="px-4 py-3 text-right">{formatRupiah(src.paguTahap1)}</td>
                  <td className="px-4 py-3 text-right">{formatRupiah(src.paguTahap2)}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatRupiah(sum.paguTotal)}</td>
                  <td className="px-4 py-3 text-right text-blue-700">{formatRupiah(sum.usedTotal)}</td>
                  <td className={`px-4 py-3 text-right font-semibold ${sum.isOverTotal ? "text-red-600" : "text-emerald-700"}`}>
                    {formatRupiah(sum.remainingTotal)}
                  </td>
                  {editable && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        onClick={() => openEdit(src)}
                        className="mr-2 text-xs font-semibold text-blue-700 hover:underline"
                      >
                        Ubah
                      </button>
                      <button
                        onClick={() => handleDelete(src)}
                        className="text-xs font-semibold text-red-600 hover:underline"
                      >
                        Hapus
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Edit / Add Modal */}
      {(editing || showAdd) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-lg">
            <h3 className="text-lg font-bold text-slate-900">
              {editing ? `Ubah Pagu — ${editing.name}` : "Tambah Sumber Dana Baru"}
            </h3>
            <form onSubmit={editing ? handleSaveEdit : handleAddSource} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Nama Sumber Dana</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Mis. BOSP Reguler / Hibah Provinsi"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Pagu Tahap 1 (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={formT1}
                    onChange={(e) => setFormT1(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Pagu Tahap 2 (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={formT2}
                    onChange={(e) => setFormT2(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Keterangan</label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Mis. 600 siswa x Rp 1.500.000"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    setShowAdd(false);
                  }}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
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
