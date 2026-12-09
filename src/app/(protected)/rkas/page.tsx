"use client";

import { useEffect, useState, useCallback } from "react";
import {
  MONTH_LABELS,
  SNP_STANDARDS,
  STATUS_LABELS,
  canEditBudget,
  canReviewItem,
  canToggleArkasSync,
  computeItemTotals,
  formatRupiah,
} from "@/lib/rkas-rules";
import {
  ARKAS_BOS_ACTIVITIES,
  ARKAS_REF_META,
  type ArkasActivityRef,
} from "@/lib/arkas-activities";
import type { FiscalYearDto, MeUserDto, RkasItemDto } from "@/lib/client-types";

type MonthKey = "m1" | "m2" | "m3" | "m4" | "m5" | "m6" | "m7" | "m8" | "m9" | "m10" | "m11" | "m12";
const MONTH_KEYS: MonthKey[] = [
  "m1", "m2", "m3", "m4", "m5", "m6", "m7", "m8", "m9", "m10", "m11", "m12",
];

interface CatalogItemDto {
  id: number;
  externalId: string;
  type: "BARANG_JASA" | "MODAL";
  accountCode: string;
  name: string;
  unit: string;
  price: number;
  minPrice: number;
  maxPrice: number;
  spendCode: string;
  category: string;
}

interface CatalogCounts {
  total: number;
  barangJasa: number;
  modal: number;
}

const MAX_SAFE_UNIT_PRICE = 2_000_000_000;

interface ItemFormState {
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
}

function emptyForm(defaultFundingSourceId: number): ItemFormState {
  return {
    fundingSourceId: defaultFundingSourceId,
    snpCode: 1,
    activityCode: "",
    activityName: "",
    accountCode: "",
    accountName: "",
    description: "",
    unit: "Paket",
    unitPrice: 0,
    m1: 0, m2: 0, m3: 0, m4: 0, m5: 0, m6: 0,
    m7: 0, m8: 0, m9: 0, m10: 0, m11: 0, m12: 0,
  };
}

export default function RkasPage() {
  const [user, setUser] = useState<MeUserDto | null>(null);
  const [years, setYears] = useState<FiscalYearDto[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters
  const [filterSource, setFilterSource] = useState("ALL");
  const [filterSnp, setFilterSnp] = useState("ALL");
  const [filterOnlyNotes, setFilterOnlyNotes] = useState(false);
  const [search, setSearch] = useState("");

  // Add/Edit item modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [form, setForm] = useState<ItemFormState>(() => emptyForm(0));
  const [refSearch, setRefSearch] = useState("");

  // SSH Barang Jasa & Modal catalog
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogType, setCatalogType] = useState<"ALL" | "BARANG_JASA" | "MODAL">("ALL");
  const [catalogItems, setCatalogItems] = useState<CatalogItemDto[]>([]);
  const [catalogCounts, setCatalogCounts] = useState<CatalogCounts>({ total: 0, barangJasa: 0, modal: 0 });
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [selectedCatalog, setSelectedCatalog] = useState<CatalogItemDto | null>(null);
  const [importingCatalog, setImportingCatalog] = useState(false);
  const [notice, setNotice] = useState("");

  // Review note modal
  const [reviewItem, setReviewItem] = useState<RkasItemDto | null>(null);
  const [reviewText, setReviewText] = useState("");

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
          setSelectedYearId((prev) => prev ?? fy.fiscalYears[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!modalOpen) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setCatalogLoading(true);
      try {
        const params = new URLSearchParams({ type: catalogType });
        if (catalogSearch.trim()) params.set("q", catalogSearch.trim());
        const res = await fetch(`/api/catalog?${params.toString()}`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          setCatalogItems(data.items ?? []);
          if (data.counts) setCatalogCounts(data.counts);
        }
      } finally {
        if (!cancelled) setCatalogLoading(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [modalOpen, catalogSearch, catalogType]);

  async function handleImportCatalog(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setNotice("");
    setImportingCatalog(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/catalog/import", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal mengimpor file SSH");
        return;
      }
      const label = data.type === "MODAL" ? "Barang Modal" : "Barang & Jasa";
      setNotice(`Berhasil mengimpor ${Number(data.imported).toLocaleString("id-ID")} item referensi ${label}.`);
    } finally {
      setImportingCatalog(false);
    }
  }

  function applyCatalogItem(item: CatalogItemDto) {
    setSelectedCatalog(item);
    setForm((prev) => ({
      ...prev,
      accountCode: item.accountCode || prev.accountCode,
      accountName: item.category || (item.type === "MODAL" ? "Belanja Modal" : "Belanja Barang dan Jasa"),
      description: item.name,
      unit: item.unit || prev.unit,
      unitPrice: Math.min(Math.max(0, Math.round(item.price)), MAX_SAFE_UNIT_PRICE),
    }));
  }

  const activeYear = years.find((y) => y.id === selectedYearId) ?? years[0] ?? null;
  const editable = Boolean(user && activeYear && canEditBudget(user.role, activeYear.status));
  const reviewable = Boolean(user && activeYear && canReviewItem(user.role, activeYear.status));
  const syncable = Boolean(user && activeYear && canToggleArkasSync(user.role, activeYear.status));

  function openNewModal() {
    if (!activeYear) return;
    const defaultSrc = activeYear.fundingSources[0]?.id ?? 0;
    setEditingItemId(null);
    setForm(emptyForm(defaultSrc));
    setRefSearch("");
    setCatalogSearch("");
    setCatalogType("ALL");
    setSelectedCatalog(null);
    setError("");
    setModalOpen(true);
  }

  function applyActivityRef(ref: ArkasActivityRef) {
    setForm((prev) => ({
      ...prev,
      snpCode: ref.snpCode,
      activityCode: ref.code,
      activityName: ref.name,
    }));
  }

  function openEditModal(item: RkasItemDto) {
    setEditingItemId(item.id);
    setForm({
      fundingSourceId: item.fundingSourceId,
      snpCode: item.snpCode,
      activityCode: item.activityCode,
      activityName: item.activityName,
      accountCode: item.accountCode,
      accountName: item.accountName,
      description: item.description,
      unit: item.unit,
      unitPrice: item.unitPrice,
      m1: item.m1, m2: item.m2, m3: item.m3, m4: item.m4, m5: item.m5, m6: item.m6,
      m7: item.m7, m8: item.m8, m9: item.m9, m10: item.m10, m11: item.m11, m12: item.m12,
    });
    setRefSearch("");
    setCatalogSearch("");
    setCatalogType("ALL");
    setSelectedCatalog(null);
    setError("");
    setModalOpen(true);
  }

  async function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
    if (!activeYear) return;
    setError("");
    const url = editingItemId ? `/api/rkas-items/${editingItemId}` : "/api/rkas-items";
    const method = editingItemId ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, fiscalYearId: activeYear.id }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Gagal menyimpan kegiatan");
      return;
    }
    setModalOpen(false);
    await loadData();
  }

  async function handleDeleteItem(item: RkasItemDto) {
    if (!confirm(`Hapus uraian "${item.description}"?`)) return;
    const res = await fetch(`/api/rkas-items/${item.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Gagal menghapus item");
      return;
    }
    await loadData();
  }

  async function handleSaveReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewItem) return;
    const res = await fetch(`/api/rkas-items/${reviewItem.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "review", reviewNote: reviewText }),
    });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Gagal menyimpan catatan");
      return;
    }
    setReviewItem(null);
    await loadData();
  }

  async function handleToggleSync(item: RkasItemDto) {
    const res = await fetch(`/api/rkas-items/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "sync", isSyncedArkas: !item.isSyncedArkas }),
    });
    if (res.ok) {
      await loadData();
    }
  }

  if (loading || !activeYear) {
    return <div className="py-12 text-center text-sm text-slate-500">Memuat kertas kerja RKAS...</div>;
  }

  const sourceMap = new Map(activeYear.fundingSources.map((s) => [s.id, s.name]));
  const filteredItems = activeYear.rkasItems.filter((item) => {
    if (filterSource !== "ALL" && item.fundingSourceId !== Number(filterSource)) return false;
    if (filterSnp !== "ALL" && item.snpCode !== Number(filterSnp)) return false;
    if (filterOnlyNotes && !item.reviewNote) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${item.activityCode} ${item.activityName} ${item.accountCode} ${item.accountName} ${item.description}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const filteredTotal = filteredItems.reduce((acc, i) => acc + computeItemTotals(i).totalAnnual, 0);
  const previewTotals = computeItemTotals(form);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Kertas Kerja RKAS 1 Tahun — {activeYear.year}</h1>
          <p className="text-sm text-slate-600">
            Status: <strong>{STATUS_LABELS[activeYear.status]}</strong> · {filteredItems.length} item ditampilkan · Total:{" "}
            <strong>{formatRupiah(filteredTotal)}</strong>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={activeYear.id}
            onChange={(e) => setSelectedYearId(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                Tahun {y.year}
              </option>
            ))}
          </select>

          {user?.role === "OPERATOR" && (
            <label className="cursor-pointer rounded-lg border border-emerald-600 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100">
              {importingCatalog ? "Mengimpor SSH..." : "Import SSH (.xlsx)"}
              <input
                type="file"
                accept=".xlsx,.xls"
                disabled={importingCatalog}
                onChange={handleImportCatalog}
                className="hidden"
              />
            </label>
          )}

          {editable && (
            <button
              onClick={openNewModal}
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              + Tambah Kegiatan
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <select
          value={filterSource}
          onChange={(e) => setFilterSource(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        >
          <option value="ALL">Semua Sumber Dana</option>
          {activeYear.fundingSources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={filterSnp}
          onChange={(e) => setFilterSnp(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        >
          <option value="ALL">Semua 8 SNP</option>
          {SNP_STANDARDS.map((s) => (
            <option key={s.code} value={s.code}>
              SNP {s.code}: {s.name}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari kode / kegiatan / uraian..."
          className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        />

        <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={filterOnlyNotes}
            onChange={(e) => setFilterOnlyNotes(e.target.checked)}
          />
          Hanya yang ada catatan revisi
        </label>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* RKAS Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-3 py-2.5">Sumber Dana & SNP</th>
              <th className="px-3 py-2.5">Kegiatan & Rekening</th>
              <th className="px-3 py-2.5">Uraian</th>
              <th className="px-3 py-2.5 text-right">Vol × Harga</th>
              <th className="px-3 py-2.5 text-right">Tahap 1</th>
              <th className="px-3 py-2.5 text-right">Tahap 2</th>
              <th className="px-3 py-2.5 text-right">Total 1 Tahun</th>
              <th className="px-3 py-2.5">Catatan Revisi</th>
              <th className="px-3 py-2.5 text-center">ARKAS 4</th>
              <th className="px-3 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-slate-500">
                  Belum ada rincian kegiatan sesuai filter.
                </td>
              </tr>
            ) : (
              filteredItems.map((item) => {
                const t = computeItemTotals(item);
                return (
                  <tr key={item.id} className="hover:bg-slate-50 align-top">
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">
                        {sourceMap.get(item.fundingSourceId) ?? "-"}
                      </div>
                      <div className="text-[11px] text-slate-500">SNP {item.snpCode}</div>
                    </td>
                    <td className="px-3 py-2.5 max-w-[220px]">
                      <div className="font-medium text-slate-900">
                        <span className="font-mono text-[11px] text-blue-700">{item.activityCode}</span>{" "}
                        {item.activityName}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        <span className="font-mono">{item.accountCode}</span> {item.accountName}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 max-w-[200px]">
                      <div className="text-slate-900">{item.description}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {MONTH_KEYS.map((k, idx) => (item[k] > 0 ? `${MONTH_LABELS[idx]}:${item[k]}` : null))
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div>
                        {t.totalVol} {item.unit}
                      </div>
                      <div className="text-[11px] text-slate-500">× {formatRupiah(item.unitPrice)}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">{formatRupiah(t.totalTahap1)}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">{formatRupiah(t.totalTahap2)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900 whitespace-nowrap">
                      {formatRupiah(t.totalAnnual)}
                    </td>
                    <td className="px-3 py-2.5 max-w-[180px]">
                      {item.reviewNote ? (
                        <div className="rounded bg-amber-50 border border-amber-200 px-2 py-1 text-[11px] text-amber-900">
                          <div>{item.reviewNote}</div>
                          {item.reviewBy && <div className="text-[10px] text-amber-700 mt-0.5">— {item.reviewBy}</div>}
                        </div>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={item.isSyncedArkas}
                        disabled={!syncable}
                        onChange={() => handleToggleSync(item)}
                        title={
                          syncable
                            ? "Centang jika sudah disalin ke aplikasi desktop ARKAS 4"
                            : "Checklist aktif untuk Operator setelah RKAS Disetujui"
                        }
                        className="h-4 w-4 accent-emerald-600"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-2">
                      {editable && (
                        <>
                          <button
                            onClick={() => openEditModal(item)}
                            className="font-semibold text-blue-700 hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDeleteItem(item)}
                            className="font-semibold text-red-600 hover:underline"
                          >
                            Hapus
                          </button>
                        </>
                      )}
                      {reviewable && (
                        <button
                          onClick={() => {
                            setReviewItem(item);
                            setReviewText(item.reviewNote);
                          }}
                          className="font-semibold text-amber-700 hover:underline"
                        >
                          Catatan
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Tambah / Edit Rincian RKAS */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl my-8">
            <h3 className="text-lg font-bold text-slate-900">
              {editingItemId ? "Edit Rincian Kegiatan RKAS" : "Tambah Rincian Kegiatan RKAS"}
            </h3>
            <form onSubmit={handleSaveItem} className="mt-4 space-y-3 text-sm">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Sumber Dana</label>
                  <select
                    required
                    value={form.fundingSourceId}
                    onChange={(e) => setForm({ ...form, fundingSourceId: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {activeYear.fundingSources.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">8 Standar Nasional (SNP)</label>
                  <select
                    required
                    value={form.snpCode}
                    onChange={(e) => setForm({ ...form, snpCode: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {SNP_STANDARDS.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code}. {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Referensi Kegiatan Resmi ARKAS 4 BOS */}
              <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-semibold text-blue-900">
                    Pilih Referensi Kegiatan Resmi ARKAS 4 ({ARKAS_REF_META.totalCount} Kode BOS)
                  </label>
                  <a
                    href={ARKAS_REF_META.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-blue-700 underline"
                  >
                    Sumber Kemendikdasmen ↗
                  </a>
                </div>
                <input
                  type="text"
                  value={refSearch}
                  onChange={(e) => setRefSearch(e.target.value)}
                  placeholder="Cari kode (mis. 05.02.01), komponen, atau nama kegiatan ARKAS 4..."
                  className="w-full rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
                <div className="mt-2 max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                  {ARKAS_BOS_ACTIVITIES.filter((ref) => {
                    const q = refSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      ref.code.toLowerCase().includes(q) ||
                      ref.name.toLowerCase().includes(q) ||
                      ref.component.toLowerCase().includes(q) ||
                      ref.snpLabel.toLowerCase().includes(q)
                    );
                  })
                    .slice(0, 40)
                    .map((ref) => {
                      const selected = form.activityCode === ref.code;
                      return (
                        <button
                          key={ref.code}
                          type="button"
                          onClick={() => applyActivityRef(ref)}
                          className={`w-full text-left px-3 py-1.5 text-xs hover:bg-blue-50 transition ${
                            selected ? "bg-blue-100/70" : ""
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-blue-700">{ref.code}</span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                              SNP {ref.snpCode} · {ref.snpLabel}
                            </span>
                            <span className="text-[10px] text-slate-500 truncate">{ref.component}</span>
                          </div>
                          <div className="text-slate-800 mt-0.5">{ref.name}</div>
                        </button>
                      );
                    })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Kode Kegiatan ARKAS</label>
                  <input
                    type="text"
                    required
                    placeholder="05.02.01"
                    value={form.activityCode}
                    onChange={(e) => setForm({ ...form, activityCode: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">Nama Kegiatan</label>
                  <input
                    type="text"
                    required
                    placeholder="Pengadaan Buku Teks Utama"
                    value={form.activityName}
                    onChange={(e) => setForm({ ...form, activityName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              {/* Referensi Barang Jasa & Modal (SSH MARKAS/ARKAS) */}
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-semibold text-emerald-900">
                    Pilih Referensi Barang Jasa & Modal (SSH — {catalogCounts.total.toLocaleString("id-ID")} item)
                  </label>
                  <div className="flex items-center gap-1 text-[11px]">
                    {(
                      [
                        { key: "ALL", label: "Semua" },
                        { key: "BARANG_JASA", label: `Barang & Jasa (${catalogCounts.barangJasa.toLocaleString("id-ID")})` },
                        { key: "MODAL", label: `Modal (${catalogCounts.modal.toLocaleString("id-ID")})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setCatalogType(tab.key)}
                        className={`rounded px-2 py-0.5 font-medium transition ${
                          catalogType === tab.key
                            ? "bg-emerald-700 text-white"
                            : "bg-white text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Cari nama barang/jasa/modal, kode rekening (mis. 5.1.02 atau 5.2.02), atau kategori..."
                  className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs focus:border-emerald-600 focus:outline-none"
                />
                <div className="mt-2 max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                  {catalogLoading ? (
                    <div className="px-3 py-2 text-xs text-slate-500">Mencari referensi SSH...</div>
                  ) : catalogItems.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-slate-500">
                      Tidak ada item SSH cocok. Anda tetap bisa mengisi rekening & uraian secara manual.
                    </div>
                  ) : (
                    catalogItems.map((item) => {
                      const selected = selectedCatalog?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => applyCatalogItem(item)}
                          className={`w-full text-left px-3 py-1.5 text-xs hover:bg-emerald-50 transition ${
                            selected ? "bg-emerald-100/70" : ""
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  item.type === "MODAL"
                                    ? "bg-purple-100 text-purple-800"
                                    : "bg-emerald-100 text-emerald-800"
                                }`}
                              >
                                {item.type === "MODAL" ? "MODAL" : "BARANG/JASA"}
                              </span>
                              <span className="font-mono text-[11px] text-slate-700">{item.accountCode || "-"}</span>
                              <span className="text-[10px] text-slate-500 truncate">{item.category}</span>
                            </div>
                            <span className="font-semibold text-emerald-800 whitespace-nowrap">
                              {formatRupiah(item.price)} / {item.unit}
                            </span>
                          </div>
                          <div className="text-slate-900 mt-0.5">{item.name}</div>
                        </button>
                      );
                    })
                  )}
                </div>
                {selectedCatalog && (
                  <div className="mt-1.5 text-[11px] text-emerald-900">
                    Batas SSH: <strong>{formatRupiah(selectedCatalog.minPrice)}</strong> –{" "}
                    <strong>{formatRupiah(selectedCatalog.maxPrice)}</strong>
                    {selectedCatalog.price > MAX_SAFE_UNIT_PRICE && (
                      <span className="ml-2 text-amber-700 font-medium">
                        (Harga standar melebihi Rp 2 M, dibatasi ke Rp 2 M — silakan sesuaikan manual)
                      </span>
                    )}
                    {selectedCatalog.maxPrice > 0 && form.unitPrice > selectedCatalog.maxPrice && (
                      <span className="ml-2 text-red-700 font-semibold">
                        ⚠ Harga satuan melebihi harga maksimal SSH!
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Kode Rekening</label>
                  <input
                    type="text"
                    required
                    placeholder="5.1.02.01.01.0024"
                    value={form.accountCode}
                    onChange={(e) => setForm({ ...form, accountCode: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">Nama Rekening</label>
                  <input
                    type="text"
                    required
                    placeholder="Belanja Alat/Bahan untuk Kegiatan Kantor - ATK"
                    value={form.accountName}
                    onChange={(e) => setForm({ ...form, accountName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">Uraian Barang / Jasa</label>
                  <input
                    type="text"
                    required
                    placeholder="Kertas HVS A4 70gr"
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Satuan</label>
                  <input
                    type="text"
                    required
                    placeholder="Rim / Eks / Bulan"
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Harga Satuan (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={form.unitPrice}
                    onChange={(e) => setForm({ ...form, unitPrice: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              {/* 12 Month Volumes */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Sebaran Volume per Bulan (Jan–Jun = Tahap 1 · Jul–Des = Tahap 2)
                  </label>
                  <span className="text-xs font-semibold text-blue-700">
                    Total: {previewTotals.totalVol} {form.unit} = {formatRupiah(previewTotals.totalAnnual)}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                  {MONTH_KEYS.map((key, idx) => (
                    <div key={key}>
                      <label className="block text-[11px] text-slate-500">{MONTH_LABELS[idx]}</label>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={form[key]}
                        onChange={(e) => setForm({ ...form, [key]: Number(e.target.value) })}
                        className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Tahap 1: <strong>{formatRupiah(previewTotals.totalTahap1)}</strong> · Tahap 2:{" "}
                  <strong>{formatRupiah(previewTotals.totalTahap2)}</strong>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
                >
                  Simpan Kegiatan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Catatan Revisi (Bendahara / Kepsek) */}
      {reviewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-lg">
            <h3 className="text-lg font-bold text-slate-900">Catatan Revisi</h3>
            <p className="mt-1 text-xs text-slate-600">
              {reviewItem.activityCode} — {reviewItem.description}
            </p>
            <form onSubmit={handleSaveReview} className="mt-4 space-y-3">
              <textarea
                rows={4}
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="Tulis catatan perbaikan harga, volume, atau kode rekening (kosongkan untuk menghapus catatan)..."
                className="w-full rounded-lg border border-slate-300 p-3 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewItem(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
                >
                  Simpan Catatan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
