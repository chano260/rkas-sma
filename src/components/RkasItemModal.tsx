"use client";

import { useEffect, useState } from "react";
import {
  MONTH_LABELS,
  SNP_STANDARDS,
  computeItemTotals,
  formatRupiah,
} from "@/lib/rkas-rules";
import {
  ARKAS_BOS_ACTIVITIES,
  ARKAS_REF_META,
  type ArkasActivityRef,
} from "@/lib/arkas-activities";
import { getArkasAccountRef } from "@/lib/arkas-accounts";
import type { FundingSourceDto } from "@/lib/client-types";

export type MonthKey =
  | "m1" | "m2" | "m3" | "m4" | "m5" | "m6"
  | "m7" | "m8" | "m9" | "m10" | "m11" | "m12";

export const MONTH_KEYS: MonthKey[] = [
  "m1", "m2", "m3", "m4", "m5", "m6",
  "m7", "m8", "m9", "m10", "m11", "m12",
];

export interface ItemFormState {
  fundingSourceId: number;
  snpCode: number;
  activityCode: string;
  activityName: string;
  accountCode: string;
  accountName: string;
  description: string;
  unit: string;
  unitPrice: number;
  productUrl: string;
  m1: number; m2: number; m3: number; m4: number; m5: number; m6: number;
  m7: number; m8: number; m9: number; m10: number; m11: number; m12: number;
}

interface CatalogItemDto {
  id: number;
  externalId: string;
  type: "BARANG_JASA" | "MODAL";
  accountCode: string;
  accountName?: string;
  name: string;
  unit: string;
  price: number;
  minPrice: number;
  maxPrice: number;
  spendCode: string;
  category: string;
  isNonSsh?: boolean;
  tax?: {
    ppn: boolean;
    pph21: boolean;
    pph23: boolean;
    pph4: boolean;
    sppd: boolean;
    blokBelanja: string;
  } | null;
}

interface CatalogCounts {
  total: number;
  barangJasa: number;
  modal: number;
}

const MAX_SAFE_UNIT_PRICE = 2_000_000_000;

interface RkasItemModalProps {
  open: boolean;
  editingItemId: number | null;
  form: ItemFormState;
  setForm: React.Dispatch<React.SetStateAction<ItemFormState>>;
  fundingSources: FundingSourceDto[];
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function RkasItemModal({
  open,
  editingItemId,
  form,
  setForm,
  fundingSources,
  onClose,
  onSubmit,
}: RkasItemModalProps) {
  const [refSearch, setRefSearch] = useState("");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogType, setCatalogType] = useState<"ALL" | "BARANG_JASA" | "MODAL">("ALL");
  const [catalogItems, setCatalogItems] = useState<CatalogItemDto[]>([]);
  const [catalogCounts, setCatalogCounts] = useState<CatalogCounts>({ total: 0, barangJasa: 0, modal: 0 });
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [selectedCatalog, setSelectedCatalog] = useState<CatalogItemDto | null>(null);

  useEffect(() => {
    if (!open) return;
    setRefSearch("");
    setCatalogSearch("");
    setCatalogType("ALL");
    setSelectedCatalog(null);
  }, [open, editingItemId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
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
  }, [open, catalogSearch, catalogType]);

  if (!open) return null;

  function applyActivityRef(ref: ArkasActivityRef) {
    setForm((prev) => ({
      ...prev,
      snpCode: ref.snpCode,
      activityCode: ref.code,
      activityName: ref.name,
    }));
  }

  function applyCatalogItem(item: CatalogItemDto) {
    setSelectedCatalog(item.isNonSsh ? null : item);
    const officialRef = getArkasAccountRef(item.accountCode);
    setForm((prev) => ({
      ...prev,
      accountCode: item.accountCode || prev.accountCode,
      accountName:
        item.accountName ||
        officialRef?.name ||
        item.category ||
        (item.type === "MODAL" ? "Belanja Modal" : "Belanja Barang dan Jasa"),
      description: item.isNonSsh ? prev.description || item.name : item.name,
      unit: item.unit || prev.unit,
      unitPrice: item.isNonSsh
        ? prev.unitPrice
        : Math.min(Math.max(0, Math.round(item.price)), MAX_SAFE_UNIT_PRICE),
    }));
  }

  const previewTotals = computeItemTotals(form);
  const activeAccountRef = getArkasAccountRef(form.accountCode);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rkas-modal-title"
      data-testid="rkas-item-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1D2B]/50 backdrop-blur-[1px] p-4 sm:p-6"
    >
      <div className="flex w-full max-w-3xl max-h-[calc(100vh-3rem)] flex-col overflow-hidden rounded-2xl border border-[#E5EAF4] bg-white shadow-2xl animate-scale-in">
        {/* Sticky Modal Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E5EAF4] px-6 py-4">
          <div>
            <h3 id="rkas-modal-title" className="text-base sm:text-lg font-bold text-[#1A1D2B]">
              {editingItemId ? "Edit Rincian Kegiatan RKAS" : "Tambah Rincian Kegiatan RKAS"}
            </h3>
            <p className="text-xs text-[#646C84]">
              Pilih referensi kegiatan ARKAS 4 & item SSH, lalu isi sebaran volume bulanan.
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup modal"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DCE3F2] text-sm font-semibold text-[#646C84] hover:bg-[#F3F5FA] hover:text-[#1A1D2B] transition"
          >
            ✕
          </button>
        </div>

        {/* Scrollable Form Body + Sticky Footer */}
        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="rkas-funding-source" className="block text-xs font-medium text-slate-700">
                Sumber Dana
              </label>
              <select
                id="rkas-funding-source"
                data-testid="rkas-funding-source"
                required
                value={form.fundingSourceId}
                onChange={(e) => setForm({ ...form, fundingSourceId: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
              >
                {fundingSources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rkas-snp-code" className="block text-xs font-medium text-slate-700">
                8 Standar Nasional (SNP)
              </label>
              <select
                id="rkas-snp-code"
                data-testid="rkas-snp-code"
                required
                value={form.snpCode}
                onChange={(e) => setForm({ ...form, snpCode: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
              >
                {SNP_STANDARDS.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code}. {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label htmlFor="arkas-activity-search" className="text-xs font-semibold text-blue-900">
                Pilih Referensi Kegiatan Resmi ARKAS 4 ({ARKAS_REF_META.totalCount} Kode BOS)
              </label>
              <a
                href={ARKAS_REF_META.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-blue-700 underline"
              >
                Sumber Kemendikdasmen
              </a>
            </div>
            <input
              id="arkas-activity-search"
              data-testid="arkas-activity-search"
              type="text"
              value={refSearch}
              onChange={(e) => setRefSearch(e.target.value)}
              placeholder="Cari kode (mis. 05.02.01), komponen, atau nama kegiatan ARKAS 4..."
              className="w-full rounded-md border border-blue-200 bg-white px-3 py-1.5 text-xs focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20"
            />
            <div className="mt-2 max-h-36 overflow-y-auto rounded-md border border-slate-200 bg-white divide-y divide-slate-100">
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
                      data-testid={`arkas-ref-${ref.code}`}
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
              <label htmlFor="rkas-activity-code" className="block text-xs font-medium text-slate-700">
                Kode Kegiatan ARKAS
              </label>
              <input
                id="rkas-activity-code"
                data-testid="rkas-activity-code"
                type="text"
                required
                placeholder="05.02.01"
                value={form.activityCode}
                onChange={(e) => setForm({ ...form, activityCode: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="rkas-activity-name" className="block text-xs font-medium text-slate-700">
                Nama Kegiatan
              </label>
              <input
                id="rkas-activity-name"
                data-testid="rkas-activity-name"
                type="text"
                required
                placeholder="Pengadaan Buku Teks Utama"
                value={form.activityName}
                onChange={(e) => setForm({ ...form, activityName: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label htmlFor="ssh-catalog-search" className="text-xs font-semibold text-emerald-900">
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
              id="ssh-catalog-search"
              data-testid="ssh-catalog-search"
              type="text"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder="Cari nama barang/jasa/modal, kode rekening (mis. 5.1.02 atau 5.2.02), atau kategori..."
              className="w-full rounded-md border border-emerald-200 bg-white px-3 py-1.5 text-xs focus-visible:border-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/20"
            />
            <div className="mt-2 max-h-36 overflow-y-auto rounded-md border border-slate-200 bg-white divide-y divide-slate-100">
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
                      data-testid="ssh-catalog-option"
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
                                ? "bg-slate-200 text-slate-800"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {item.type === "MODAL" ? "MODAL" : "BARANG/JASA"}
                          </span>
                          {item.isNonSsh && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              REF REKENING
                            </span>
                          )}
                          <span className="font-mono text-[11px] text-slate-700">{item.accountCode || "-"}</span>
                          <span className="text-[10px] text-slate-500 truncate">{item.category}</span>
                        </div>
                        <span className="font-semibold text-emerald-800 tabular-nums whitespace-nowrap">
                          {item.isNonSsh ? "Isi Harga Manual" : `${formatRupiah(item.price)} / ${item.unit}`}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mt-0.5">
                        <span className="text-slate-900">{item.name}</span>
                        {item.tax && (
                          <span className="flex flex-wrap items-center gap-1 text-[10px]">
                            {item.tax.ppn && <span className="rounded bg-blue-100 px-1.5 py-0.2 text-blue-800 font-semibold">PPN</span>}
                            {item.tax.pph21 && <span className="rounded bg-purple-100 px-1.5 py-0.2 text-purple-800 font-semibold">PPh21</span>}
                            {item.tax.pph23 && <span className="rounded bg-amber-100 px-1.5 py-0.2 text-amber-800 font-semibold">PPh23</span>}
                            {item.tax.pph4 && <span className="rounded bg-rose-100 px-1.5 py-0.2 text-rose-800 font-semibold">PPh4</span>}
                            {item.tax.sppd && <span className="rounded bg-teal-100 px-1.5 py-0.2 text-teal-800 font-semibold">SPPD</span>}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
            {selectedCatalog && (
              <div className="mt-1.5 text-[11px] text-emerald-900 tabular-nums space-y-0.5">
                <div>
                  Batas SSH: <strong>{formatRupiah(selectedCatalog.minPrice)}</strong> –{" "}
                  <strong>{formatRupiah(selectedCatalog.maxPrice)}</strong>
                  {selectedCatalog.maxPrice > 0 && (
                    <span className="ml-2 text-slate-700">
                      (Maks. harga toko sebelum PPN 11%:{" "}
                      <strong>{formatRupiah(Math.floor(selectedCatalog.maxPrice / 1.11))}</strong>)
                    </span>
                  )}
                </div>
                {selectedCatalog.price > MAX_SAFE_UNIT_PRICE && (
                  <div className="text-amber-700 font-medium">
                    (Harga standar melebihi Rp 2 M, dibatasi ke Rp 2 M — silakan sesuaikan manual)
                  </div>
                )}
                {selectedCatalog.maxPrice > 0 && form.unitPrice > selectedCatalog.maxPrice && (
                  <div className="text-red-700 font-semibold" role="alert">
                    Harga satuan melebihi harga maksimal SSH.
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="rkas-account-code" className="block text-xs font-medium text-slate-700">
                Kode Rekening
              </label>
              <input
                id="rkas-account-code"
                data-testid="rkas-account-code"
                type="text"
                required
                placeholder="5.1.02.01.01.0024"
                value={form.accountCode}
                onChange={(e) => {
                  const nextCode = e.target.value;
                  const ref = getArkasAccountRef(nextCode);
                  setForm((prev) => ({
                    ...prev,
                    accountCode: nextCode,
                    accountName: ref && !prev.accountName.trim() ? ref.name : prev.accountName,
                  }));
                }}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="rkas-account-name" className="block text-xs font-medium text-slate-700">
                Nama Rekening
              </label>
              <input
                id="rkas-account-name"
                data-testid="rkas-account-name"
                type="text"
                required
                placeholder="Belanja Alat/Bahan untuk Kegiatan Kantor - ATK"
                value={form.accountName}
                onChange={(e) => setForm({ ...form, accountName: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          {/* Ketentuan Pajak per Kode Rekening (true / false) */}
          {activeAccountRef && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">
                  Ketentuan Pajak Kode Rekening {activeAccountRef.code}
                  {activeAccountRef.blokBelanja ? ` · Blok ${activeAccountRef.blokBelanja}` : ""}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ["PPN", activeAccountRef.ppn],
                      ["PPh 21", activeAccountRef.pph21],
                      ["PPh 23", activeAccountRef.pph23],
                      ["PPh 4(2)", activeAccountRef.pph4],
                      ["SPPD", activeAccountRef.sppd],
                    ] as const
                  ).map(([label, enabled]) => (
                    <span
                      key={label}
                      className={`rounded-full px-2 py-0.5 font-semibold ${
                        enabled
                          ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                          : "bg-slate-200/70 text-slate-500"
                      }`}
                    >
                      {label}: {enabled ? "Ya" : "Tidak"}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label htmlFor="rkas-description" className="block text-xs font-medium text-slate-700">
                Uraian Barang / Jasa
              </label>
              <input
                id="rkas-description"
                data-testid="rkas-description"
                type="text"
                required
                placeholder="Kertas HVS A4 70gr"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="rkas-unit" className="block text-xs font-medium text-slate-700">
                Satuan
              </label>
              <input
                id="rkas-unit"
                data-testid="rkas-unit"
                type="text"
                required
                placeholder="Rim / Eks / Bulan"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="rkas-unit-price" className="block text-xs font-medium text-slate-700">
                Harga Satuan (Rp)
              </label>
              <input
                id="rkas-unit-price"
                data-testid="rkas-unit-price"
                type="number"
                min={0}
                step={1}
                required
                value={form.unitPrice}
                onChange={(e) => setForm({ ...form, unitPrice: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 tabular-nums"
              />
            </div>
          </div>

          {/* Survei Harga 1-Klik & Link Produk */}
          <div className="rounded-lg border border-[#E5EAF4] bg-[#F7F9FD] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1A1D2B]">
                Survei Harga Pasar &amp; Link Produk (Opsional)
              </span>
              {form.description.trim() ? (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <a
                    href={`https://siplah.blibli.com/search?s=${encodeURIComponent(form.description.trim())}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full bg-[#4F67E8] px-2.5 py-0.5 font-semibold text-white hover:bg-[#3B52D4] transition"
                  >
                    Cek SIPLah
                  </a>
                  <a
                    href={`https://www.tokopedia.com/search?st=product&q=${encodeURIComponent(form.description.trim())}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full bg-emerald-600 px-2.5 py-0.5 font-semibold text-white hover:bg-emerald-700 transition"
                  >
                    Cek Tokopedia
                  </a>
                  <a
                    href={`https://shopee.co.id/search?keyword=${encodeURIComponent(form.description.trim())}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full bg-orange-600 px-2.5 py-0.5 font-semibold text-white hover:bg-orange-700 transition"
                  >
                    Cek Shopee
                  </a>
                </div>
              ) : (
                <span className="text-[11px] text-[#646C84]">Isi Uraian Barang dulu untuk tombol survei 1-klik</span>
              )}
            </div>
            <div>
              <label htmlFor="rkas-product-url" className="sr-only">
                Link Produk / Survei Harga
              </label>
              <input
                id="rkas-product-url"
                type="url"
                maxLength={500}
                value={form.productUrl}
                onChange={(e) => setForm({ ...form, productUrl: e.target.value })}
                placeholder="Tempel link produk SIPLah / Tokopedia / Shopee (https://...) untuk bukti review Bendahara & Kepsek"
                className="w-full rounded-md border border-[#DCE3F2] bg-white px-3 py-1.5 text-xs"
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Sebaran Volume per Bulan (Jan–Jun = Tahap 1 · Jul–Des = Tahap 2)
              </span>
              <span className="text-xs font-semibold text-blue-700 tabular-nums">
                Total: {previewTotals.totalVol} {form.unit} = {formatRupiah(previewTotals.totalAnnual)}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {MONTH_KEYS.map((key, idx) => (
                <div key={key}>
                  <label htmlFor={`rkas-${key}`} className="block text-[11px] text-slate-600">
                    {MONTH_LABELS[idx]}
                  </label>
                  <input
                    id={`rkas-${key}`}
                    data-testid={`rkas-${key}`}
                    type="number"
                    min={0}
                    step={1}
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: Number(e.target.value) })}
                    className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-xs tabular-nums"
                  />
                </div>
              ))}
            </div>
            <div className="mt-1 text-[11px] text-slate-600 tabular-nums">
              Tahap 1: <strong>{formatRupiah(previewTotals.totalTahap1)}</strong> · Tahap 2:{" "}
              <strong>{formatRupiah(previewTotals.totalTahap2)}</strong>
            </div>
          </div>

          </div>

          {/* Sticky Modal Footer */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF4] bg-[#F7F9FD] px-6 py-3.5">
            <div className="text-xs text-[#646C84] tabular-nums">
              Total:{" "}
              <strong className="text-[#1A1D2B]">
                {previewTotals.totalVol} {form.unit} = {formatRupiah(previewTotals.totalAnnual)}
              </strong>
              <span className="hidden sm:inline ml-2">
                (T1: {formatRupiah(previewTotals.totalTahap1)} · T2: {formatRupiah(previewTotals.totalTahap2)})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[#DCE3F2] bg-white px-4 py-2 text-xs font-semibold text-[#646C84] hover:bg-[#F3F5FA] transition"
              >
                Batal
              </button>
              <button
                type="submit"
                data-testid="rkas-save-btn"
                className="rounded-full bg-[#4F67E8] px-5 py-2 text-xs font-semibold text-white hover:bg-[#3B52D4] transition"
              >
                Simpan Kegiatan
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
