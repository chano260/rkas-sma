"use client";

import { useState } from "react";
import {
  MONTH_LABELS,
  SNP_STANDARDS,
  STATUS_LABELS,
  canEditBudget,
  canReviewItem,
  canToggleArkasSync,
  formatRupiah,
} from "@/lib/rkas-rules";
import {
  buildArkasWorksheet,
  formatArkasNumber,
  type WorksheetStage,
} from "@/lib/arkas-worksheet";
import { getArkasAccountRef } from "@/lib/arkas-accounts";
import { useFiscalYears } from "@/lib/use-fiscal-years";
import {
  MONTH_KEYS,
  RkasItemModal,
  type ItemFormState,
} from "@/components/RkasItemModal";
import type { RkasItemDto } from "@/lib/client-types";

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
    productUrl: "",
    m1: 0, m2: 0, m3: 0, m4: 0, m5: 0, m6: 0,
    m7: 0, m8: 0, m9: 0, m10: 0, m11: 0, m12: 0,
  };
}

export default function RkasPage() {
  const { user, years, setSelectedYearId, activeYear, loading, reload } = useFiscalYears();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [importingCatalog, setImportingCatalog] = useState(false);

  const [filterStage, setFilterStage] = useState<WorksheetStage>("ALL");
  const [filterBelanja, setFilterBelanja] = useState<"ALL" | "5.1" | "5.2">("ALL");
  const [filterSource, setFilterSource] = useState("ALL");
  const [filterSnp, setFilterSnp] = useState("ALL");
  const [filterOnlyNotes, setFilterOnlyNotes] = useState(false);
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [form, setForm] = useState<ItemFormState>(() => emptyForm(0));

  const [reviewItem, setReviewItem] = useState<RkasItemDto | null>(null);
  const [reviewText, setReviewText] = useState("");

  const editable = Boolean(user && activeYear && canEditBudget(user.role, activeYear.status));
  const reviewable = Boolean(user && activeYear && canReviewItem(user.role, activeYear.status));
  const syncable = Boolean(user && activeYear && canToggleArkasSync(user.role, activeYear.status));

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

  function openNewModal() {
    if (!activeYear) return;
    const defaultSrc = activeYear.fundingSources[0]?.id ?? 0;
    setEditingItemId(null);
    setForm(emptyForm(defaultSrc));
    setError("");
    setModalOpen(true);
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
      productUrl: item.productUrl ?? "",
      m1: item.m1, m2: item.m2, m3: item.m3, m4: item.m4, m5: item.m5, m6: item.m6,
      m7: item.m7, m8: item.m8, m9: item.m9, m10: item.m10, m11: item.m11, m12: item.m12,
    });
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
    await reload();
  }

  async function handleDeleteItem(item: RkasItemDto) {
    if (!confirm(`Hapus uraian "${item.description}"?`)) return;
    const res = await fetch(`/api/rkas-items/${item.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Gagal menghapus item");
      return;
    }
    await reload();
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
    await reload();
  }

  async function handleToggleSync(item: RkasItemDto) {
    const res = await fetch(`/api/rkas-items/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "sync", isSyncedArkas: !item.isSyncedArkas }),
    });
    if (res.ok) {
      await reload();
    }
  }

  if (loading || !activeYear) {
    return <div className="py-12 text-center text-sm text-[#646C84]">Memuat kertas kerja RKAS...</div>;
  }

  const sourceMap = new Map(activeYear.fundingSources.map((s) => [s.id, s.name]));
  const filteredItems = activeYear.rkasItems.filter((item) => {
    if (filterSource !== "ALL" && item.fundingSourceId !== Number(filterSource)) return false;
    if (filterSnp !== "ALL" && item.snpCode !== Number(filterSnp)) return false;
    if (filterBelanja === "5.1" && !item.accountCode.trim().startsWith("5.1")) return false;
    if (filterBelanja === "5.2" && !item.accountCode.trim().startsWith("5.2")) return false;
    if (filterOnlyNotes && !item.reviewNote) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${item.activityCode} ${item.activityName} ${item.accountCode} ${item.accountName} ${item.description}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const fullSummary = buildArkasWorksheet(filteredItems, "ALL");
  const worksheet =
    filterStage === "ALL" ? fullSummary : buildArkasWorksheet(filteredItems, filterStage);
  const displayedItemCount = worksheet.rows.filter((r) => r.kind === "item").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#1A1D2B]">
            Kertas Kerja RKAS Per Tahap — {activeYear.year}
          </h1>
          <p className="text-sm text-[#646C84] tabular-nums">
            Status: <strong className="text-[#1A1D2B]">{STATUS_LABELS[activeYear.status]}</strong> · {displayedItemCount} rincian · Jumlah:{" "}
            <strong className="text-[#1A1D2B]">{formatRupiah(worksheet.grandTotal)}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Pilih Tahun Anggaran"
            value={activeYear.id}
            onChange={(e) => setSelectedYearId(Number(e.target.value))}
            className="rounded-full border border-[#DCE3F2] bg-[#E4E9F7]/65 px-4 py-2 text-xs font-semibold text-[#2D3C8E]"
          >
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                Tahun {y.year}
              </option>
            ))}
          </select>

          {user?.role === "OPERATOR" && (
            <label
              data-testid="import-ssh-label"
              className="cursor-pointer rounded-full border border-emerald-600/30 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition"
            >
              {importingCatalog ? "Mengimpor SSH..." : "Import SSH (.xlsx)"}
              <input
                data-testid="import-ssh-input"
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
              data-testid="add-rkas-btn"
              onClick={openNewModal}
              className="rounded-full bg-[#4F67E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3B52D4] transition duration-200 hover:-translate-y-0.5"
            >
              + Tambah Kegiatan
            </button>
          )}
        </div>
      </div>

      {/* Stage Tabs: Pisah Tahap 1 & Tahap 2 */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { key: "ALL", label: "Semua (Tahap 1 & 2)", amount: fullSummary.grandTotal },
            { key: "TAHAP1", label: "Tahap 1 (Jan–Jun)", amount: fullSummary.grandTahap1 },
            { key: "TAHAP2", label: "Tahap 2 (Jul–Des)", amount: fullSummary.grandTahap2 },
          ] as const
        ).map((tab) => {
          const active = filterStage === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterStage(tab.key)}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition tabular-nums ${
                active
                  ? "bg-[#4F67E8] text-white shadow-sm"
                  : "border border-[#DCE3F2] bg-white text-[#1A1D2B] hover:bg-[#F3F5FA]"
              }`}
            >
              {tab.label}{" "}
              <span className={active ? "text-white/85 font-normal" : "text-[#646C84] font-normal"}>
                · {formatRupiah(tab.amount)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <div className="card-surface flex flex-wrap items-center gap-3 p-3.5 animate-fade-up">
        <select
          aria-label="Filter Sumber Dana"
          value={filterSource}
          onChange={(e) => setFilterSource(e.target.value)}
          className="rounded-xl border border-[#DCE3F2] bg-white px-3 py-1.5 text-xs font-medium text-[#1A1D2B]"
        >
          <option value="ALL">Semua Sumber Dana</option>
          {activeYear.fundingSources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter Jenis Belanja"
          value={filterBelanja}
          onChange={(e) => setFilterBelanja(e.target.value as "ALL" | "5.1" | "5.2")}
          className="rounded-xl border border-[#DCE3F2] bg-white px-3 py-1.5 text-xs font-medium text-[#1A1D2B]"
        >
          <option value="ALL">Semua Belanja (5.1 &amp; 5.2)</option>
          <option value="5.1">Belanja Operasi (5.1)</option>
          <option value="5.2">Belanja Modal (5.2)</option>
        </select>

        <select
          aria-label="Filter 8 SNP"
          value={filterSnp}
          onChange={(e) => setFilterSnp(e.target.value)}
          className="rounded-xl border border-[#DCE3F2] bg-white px-3 py-1.5 text-xs font-medium text-[#1A1D2B]"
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
          data-testid="rkas-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari kode program / rekening / uraian..."
          className="flex-1 min-w-[200px] rounded-xl border border-[#DCE3F2] bg-[#F7F9FD] px-3 py-1.5 text-xs"
        />

        <label className="flex items-center gap-1.5 text-xs font-medium text-[#646C84]">
          <input
            type="checkbox"
            checked={filterOnlyNotes}
            onChange={(e) => setFilterOnlyNotes(e.target.checked)}
          />
          Hanya yang ada catatan revisi
        </label>
      </div>

      {/* Legend Warna Hirarki ARKAS 4 */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#646C84] px-1">
        <span className="font-semibold text-[#1A1D2B]">Format Kertas Kerja ARKAS 4:</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-4 rounded-xs border border-slate-400 bg-[#FDE2E2]" /> Standar (SNP)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-4 rounded-xs border border-slate-400 bg-[#DCFCE7]" /> Sub-Program
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-4 rounded-xs border border-slate-400 bg-[#FEF9C3]" /> Kegiatan
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-4 rounded-xs border border-slate-400 bg-white" /> Rincian Belanja
        </span>
      </div>

      {notice && (
        <div
          role="alert"
          data-testid="rkas-notice"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          data-testid="rkas-error"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Official ARKAS 4 Hierarchical Worksheet Table */}
      <div className="card-surface overflow-x-auto animate-fade-up p-3 sm:p-4">
        <table className="w-full border-collapse border border-slate-800 text-[12px] text-slate-900">
          <thead>
            <tr className="bg-slate-100 text-center font-bold">
              <th scope="col" rowSpan={2} className="border border-slate-800 px-2 py-2 w-11">
                No.<br />Urut
              </th>
              <th scope="col" rowSpan={2} className="border border-slate-800 px-2 py-2 w-28">
                Kode<br />Rekening
              </th>
              <th scope="col" rowSpan={2} className="border border-slate-800 px-2 py-2 w-20">
                Kode<br />Program
              </th>
              <th scope="col" rowSpan={2} className="border border-slate-800 px-3 py-2 min-w-[240px]">
                Uraian
              </th>
              <th scope="col" colSpan={3} className="border border-slate-800 px-2 py-1.5">
                Rincian Perhitungan
              </th>
              <th scope="col" rowSpan={2} className="border border-slate-800 px-2.5 py-2 w-28">
                Jumlah
              </th>
              <th scope="col" colSpan={2} className="border border-slate-800 px-2 py-1.5">
                Tahap
              </th>
              <th scope="col" rowSpan={2} className="border border-slate-800 px-2 py-2 w-32">
                Catatan
              </th>
              <th scope="col" rowSpan={2} className="border border-slate-800 px-2 py-2 w-14">
                ARKAS<br />4
              </th>
              <th scope="col" rowSpan={2} className="border border-slate-800 px-2 py-2 w-20">
                Aksi
              </th>
            </tr>
            <tr className="bg-slate-100 text-center font-bold">
              <th scope="col" className="border border-slate-800 px-2 py-1 w-14">Volume</th>
              <th scope="col" className="border border-slate-800 px-2 py-1 w-20">Satuan</th>
              <th scope="col" className="border border-slate-800 px-2 py-1 w-24">Tarif Harga</th>
              <th scope="col" className="border border-slate-800 px-2 py-1 w-24">1</th>
              <th scope="col" className="border border-slate-800 px-2 py-1 w-24">2</th>
            </tr>
          </thead>
          <tbody>
            {worksheet.rows.length === 0 ? (
              <tr>
                <td colSpan={13} className="border border-slate-800 px-4 py-8 text-center text-slate-600">
                  Belum ada rincian kegiatan sesuai filter.
                  {editable && " Klik '+ Tambah Kegiatan' atau ubah filter untuk melihat data lain."}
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
                    <tr key={`${row.kind}-${row.rowNo}`} className={`${bgClass} font-bold`}>
                      <td className="border border-slate-800 px-2 py-1.5 text-center">{row.rowNo}.</td>
                      <td className="border border-slate-800 px-2 py-1.5" />
                      <td className="border border-slate-800 px-2 py-1.5 font-mono text-[11px] whitespace-nowrap">
                        {row.programCode}
                      </td>
                      <td className="border border-slate-800 px-3 py-1.5">{row.label}</td>
                      <td className="border border-slate-800 px-2 py-1.5" />
                      <td className="border border-slate-800 px-2 py-1.5" />
                      <td className="border border-slate-800 px-2 py-1.5" />
                      <td className="border border-slate-800 px-2.5 py-1.5 text-right whitespace-nowrap">
                        {formatArkasNumber(row.total)}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right whitespace-nowrap">
                        {formatArkasNumber(row.tahap1)}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right whitespace-nowrap">
                        {formatArkasNumber(row.tahap2)}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5" colSpan={3} />
                    </tr>
                  );
                }

                const { item } = row;
                return (
                  <tr key={`item-${item.id}`} className="bg-white hover:bg-[#F7F9FD] align-top">
                    <td className="border border-slate-800 px-2 py-1.5 text-center">{row.rowNo}.</td>
                    <td className="border border-slate-800 px-2 py-1.5 font-mono text-[11px] break-all">
                      {row.accountCode}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 font-mono text-[11px] whitespace-nowrap">
                      {row.programCode}
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5">
                      <div className="text-slate-900">{row.description}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>
                          {sourceMap.get(item.fundingSourceId) ?? "-"} ·{" "}
                          {MONTH_KEYS.map((k, idx) => {
                            if (filterStage === "TAHAP1" && idx >= 6) return null;
                            if (filterStage === "TAHAP2" && idx < 6) return null;
                            return item[k] > 0 ? `${MONTH_LABELS[idx]}:${item[k]}` : null;
                          })
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                        {(() => {
                          const ref = getArkasAccountRef(item.accountCode);
                          if (!ref) return null;
                          const tags = [
                            ref.ppn && "PPN",
                            ref.pph21 && "PPh21",
                            ref.pph23 && "PPh23",
                            ref.pph4 && "PPh4",
                            ref.sppd && "SPPD",
                          ].filter(Boolean) as string[];
                          if (tags.length === 0) return null;
                          return tags.map((tag) => (
                            <span
                              key={tag}
                              className="inline-flex items-center rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[9px] font-semibold text-slate-700"
                            >
                              {tag}
                            </span>
                          ));
                        })()}
                        {item.productUrl && (
                          <a
                            href={item.productUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center rounded bg-[#E4E9F7] px-1.5 py-0.5 text-[10px] font-semibold text-[#2D3C8E] hover:bg-[#4F67E8] hover:text-white transition"
                          >
                            Link Survei
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right whitespace-nowrap">
                      {formatArkasNumber(row.volume)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5">{row.unit}</td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right whitespace-nowrap">
                      {formatArkasNumber(row.unitPrice)}
                    </td>
                    <td className="border border-slate-800 px-2.5 py-1.5 text-right whitespace-nowrap">
                      {formatArkasNumber(row.total)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right whitespace-nowrap">
                      {formatArkasNumber(row.tahap1)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right whitespace-nowrap">
                      {formatArkasNumber(row.tahap2)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 max-w-[160px]">
                      {item.reviewNote ? (
                        <div className="rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] text-amber-900">
                          <div>{item.reviewNote}</div>
                          {item.reviewBy && <div className="text-[9px] text-amber-700">— {item.reviewBy}</div>}
                        </div>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Status salin ARKAS 4 untuk ${item.description}`}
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
                    <td className="border border-slate-800 px-2 py-1.5 text-center whitespace-nowrap space-x-1.5">
                      {editable && (
                        <>
                          <button
                            onClick={() => openEditModal(item)}
                            className="font-semibold text-[#2D3C8E] hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDeleteItem(item)}
                            className="font-semibold text-red-700 hover:underline"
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
          {worksheet.rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 font-bold">
                <td colSpan={7} className="border border-slate-800 px-3 py-2 text-center">
                  Jumlah
                </td>
                <td className="border border-slate-800 px-2.5 py-2 text-right whitespace-nowrap">
                  {formatArkasNumber(worksheet.grandTotal)}
                </td>
                <td className="border border-slate-800 px-2 py-2 text-right whitespace-nowrap">
                  {formatArkasNumber(worksheet.grandTahap1)}
                </td>
                <td className="border border-slate-800 px-2 py-2 text-right whitespace-nowrap">
                  {formatArkasNumber(worksheet.grandTahap2)}
                </td>
                <td colSpan={3} className="border border-slate-800 px-2 py-2" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <RkasItemModal
        open={modalOpen}
        editingItemId={editingItemId}
        form={form}
        setForm={setForm}
        fundingSources={activeYear.fundingSources}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSaveItem}
      />

      {reviewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1D2B]/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5EAF4] bg-white p-6 shadow-2xl animate-scale-in">
            <h3 id="review-modal-title" className="text-lg font-bold text-[#1A1D2B]">
              Catatan Revisi
            </h3>
            <p className="mt-1 text-xs text-[#646C84]">
              {reviewItem.activityCode} — {reviewItem.description}
            </p>
            <form onSubmit={handleSaveReview} className="mt-4 space-y-3">
              <textarea
                aria-label="Isi catatan revisi"
                rows={4}
                maxLength={1000}
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="Tulis catatan perbaikan harga, volume, atau kode rekening (kosongkan untuk menghapus catatan)..."
                className="w-full rounded-xl border border-[#DCE3F2] p-3 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewItem(null)}
                  className="rounded-full border border-[#DCE3F2] px-4 py-2 text-xs font-semibold text-[#646C84] hover:bg-[#F3F5FA]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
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
