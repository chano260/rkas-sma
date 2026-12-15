"use client";

import { useEffect, useState } from "react";
import { formatRupiah } from "@/lib/rkas-rules";
import { calculateArkasTax, type TaxCalcMode } from "@/lib/tax-calc";

interface CatalogHit {
  id: number;
  type: "BARANG_JASA" | "MODAL";
  accountCode: string;
  name: string;
  unit: string;
  price: number;
  maxPrice: number;
}

export default function KalkulatorPajakPage() {
  const [mode, setMode] = useState<TaxCalcMode>("NETTO_TO_BRUTO");
  const [price, setPrice] = useState<number>(5_276_000);
  const [qty, setQty] = useState<number>(1);
  const [ppnPercent, setPpnPercent] = useState<number>(11);
  const [sshMaxPrice, setSshMaxPrice] = useState<number>(6_155_000);
  const [copied, setCopied] = useState(false);

  const [sshQuery, setSshQuery] = useState("");
  const [sshType, setSshType] = useState<"ALL" | "BARANG_JASA" | "MODAL">("MODAL");
  const [sshItems, setSshItems] = useState<CatalogHit[]>([]);
  const [sshLoading, setSshLoading] = useState(false);
  const [pickedItem, setPickedItem] = useState<CatalogHit | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSshLoading(true);
      try {
        const params = new URLSearchParams({ type: sshType });
        if (sshQuery.trim()) params.set("q", sshQuery.trim());
        const res = await fetch(`/api/catalog?${params.toString()}`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          setSshItems(data.items ?? []);
        }
      } finally {
        if (!cancelled) setSshLoading(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [sshQuery, sshType]);

  function applySsh(item: CatalogHit) {
    setPickedItem(item);
    const maxVal = item.maxPrice > 0 ? item.maxPrice : item.price;
    setSshMaxPrice(maxVal);
    if (mode === "BRUTO_TO_NETTO") {
      setPrice(item.price > 0 ? item.price : maxVal);
    } else {
      setPrice(Math.floor(maxVal / (1 + ppnPercent / 100)));
    }
  }

  const calc = calculateArkasTax({
    mode,
    price,
    qty,
    ppnPercent,
    sshMaxPrice,
  });

  async function handleCopyUnitPrice() {
    try {
      await navigator.clipboard.writeText(String(calc.rkasUnitPrice));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#1A1D2B]">
          Kalkulator PPN & Batas SSH (BOSP / ARKAS 4)
        </h1>
        <p className="text-sm text-[#646C84]">
          Hitung harga satuan bruto (include PPN 11%) sesuai pencatatan BKU BOSP agar tidak melebihi batas maksimal SSH.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 items-start">
        <div className="xl:col-span-7 space-y-5">
          {/* SSH Quick Lookup */}
          <section className="card-surface p-5 animate-fade-up">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div>
                <h2 className="text-sm font-bold text-[#1A1D2B]">1. Ambil Batas SSH dari Referensi (Opsional)</h2>
                <p className="text-xs text-[#646C84]">
                  Cari barang/modal (mis. &quot;All in One&quot;, &quot;Printer&quot;, &quot;Laptop&quot;) untuk mengisi Batas Maksimal SSH otomatis.
                </p>
              </div>
              <div className="flex items-center gap-1 text-[11px]">
                {(
                  [
                    { key: "ALL", label: "Semua" },
                    { key: "MODAL", label: "Modal" },
                    { key: "BARANG_JASA", label: "Barang/Jasa" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setSshType(t.key)}
                    className={`rounded-full px-3 py-1 font-semibold transition ${
                      sshType === t.key
                        ? "bg-[#4F67E8] text-white"
                        : "bg-[#E4E9F7]/70 text-[#2D3C8E] hover:bg-[#E4E9F7]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <input
              type="text"
              value={sshQuery}
              onChange={(e) => setSshQuery(e.target.value)}
              placeholder="Ketik nama barang/modal (mis. All in One, Komputer, Printer)..."
              className="w-full rounded-xl border border-[#DCE3F2] bg-[#F7F9FD] px-3.5 py-2 text-xs"
            />

            {(pickedItem?.name || sshQuery.trim()) && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-[#646C84] font-medium">Survei harga pasar:</span>
                {(() => {
                  const q = encodeURIComponent((pickedItem?.name || sshQuery).trim());
                  return (
                    <>
                      <a
                        href={`https://siplah.blibli.com/search?s=${q}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full bg-[#4F67E8] px-2.5 py-0.5 font-semibold text-white hover:bg-[#3B52D4] transition"
                      >
                        Cek SIPLah
                      </a>
                      <a
                        href={`https://www.tokopedia.com/search?st=product&q=${q}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full bg-emerald-600 px-2.5 py-0.5 font-semibold text-white hover:bg-emerald-700 transition"
                      >
                        Cek Tokopedia
                      </a>
                      <a
                        href={`https://shopee.co.id/search?keyword=${q}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full bg-orange-600 px-2.5 py-0.5 font-semibold text-white hover:bg-orange-700 transition"
                      >
                        Cek Shopee
                      </a>
                    </>
                  );
                })()}
              </div>
            )}

            <div className="mt-2.5 max-h-40 overflow-y-auto rounded-xl border border-[#E5EAF4] bg-white divide-y divide-[#EEF2F9]">
              {sshLoading ? (
                <div className="px-3 py-2.5 text-xs text-[#646C84]">Mencari referensi SSH...</div>
              ) : sshItems.length === 0 ? (
                <div className="px-3 py-2.5 text-xs text-[#646C84]">
                  Tidak ada item cocok. Anda tetap bisa mengisi Batas Maksimal SSH secara manual di bawah.
                </div>
              ) : (
                sshItems.slice(0, 25).map((item) => {
                  const active = pickedItem?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => applySsh(item)}
                      className={`w-full text-left px-3.5 py-2 text-xs hover:bg-[#F3F5FA] transition ${
                        active ? "bg-[#E4E9F7]/70" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#1A1D2B] truncate">{item.name}</span>
                        <span className="font-bold text-[#2D3C8E] tabular-nums whitespace-nowrap">
                          Maks: {formatRupiah(item.maxPrice > 0 ? item.maxPrice : item.price)}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#646C84] mt-0.5">
                        <span className="font-mono">{item.accountCode || "-"}</span> · Satuan: {item.unit} · Harga standar: {formatRupiah(item.price)}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* Calculator Form */}
          <section className="card-surface p-5 space-y-4 animate-fade-up">
            <h2 className="text-sm font-bold text-[#1A1D2B]">2. Masukkan Nominal & Tarif PPN</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode("NETTO_TO_BRUTO")}
                className={`rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                  mode === "NETTO_TO_BRUTO"
                    ? "border-[#4F67E8] bg-[#E4E9F7]/65 text-[#2D3C8E] font-bold"
                    : "border-[#DCE3F2] bg-white text-[#646C84] hover:bg-[#F7F9FD]"
                }`}
              >
                <div>Harga Toko (Belum PPN)</div>
                <div className="mt-0.5 text-[11px] font-normal">Tambahkan PPN 11% & cek agar tidak lebih dari SSH</div>
              </button>
              <button
                type="button"
                onClick={() => setMode("BRUTO_TO_NETTO")}
                className={`rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                  mode === "BRUTO_TO_NETTO"
                    ? "border-[#4F67E8] bg-[#E4E9F7]/65 text-[#2D3C8E] font-bold"
                    : "border-[#DCE3F2] bg-white text-[#646C84] hover:bg-[#F7F9FD]"
                }`}
              >
                <div>Harga SSH / Bruto (Sudah PPN)</div>
                <div className="mt-0.5 text-[11px] font-normal">Pecah harga toko (DPP) & PPN 11% dari harga RKAS</div>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="calc-price" className="block text-xs font-semibold text-[#1A1D2B]">
                  {mode === "BRUTO_TO_NETTO" ? "Harga Satuan Bruto / RKAS (Rp)" : "Harga Toko Sebelum PPN (Rp)"}
                </label>
                <input
                  id="calc-price"
                  type="number"
                  min={0}
                  step={1000}
                  value={price}
                  onChange={(e) => setPrice(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#DCE3F2] px-3.5 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="calc-qty" className="block text-xs font-semibold text-[#1A1D2B]">
                  Volume / Jumlah Unit
                </label>
                <input
                  id="calc-qty"
                  type="number"
                  min={1}
                  step={1}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                  className="mt-1 w-full rounded-xl border border-[#DCE3F2] px-3.5 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="calc-ppn" className="block text-xs font-semibold text-[#1A1D2B]">
                  Tarif PPN
                </label>
                <select
                  id="calc-ppn"
                  value={ppnPercent}
                  onChange={(e) => setPpnPercent(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#DCE3F2] bg-white px-3 py-2 text-sm"
                >
                  <option value={11}>PPN 11% (Standar BOSP)</option>
                  <option value={0}>0% (Bebas PPN)</option>
                </select>
              </div>
              <div>
                <label htmlFor="calc-ssh" className="block text-xs font-semibold text-[#1A1D2B]">
                  Batas Maksimal SSH (Rp)
                </label>
                <input
                  id="calc-ssh"
                  type="number"
                  min={0}
                  step={1000}
                  value={sshMaxPrice}
                  onChange={(e) => setSshMaxPrice(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#DCE3F2] px-3.5 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Right: Live Result & BKU Preview */}
        <div className="xl:col-span-5 space-y-4">
          {sshMaxPrice > 0 && (
            <div
              role="alert"
              className={`rounded-2xl border p-4 text-sm animate-fade-up ${
                calc.isOverSsh
                  ? "border-red-300 bg-red-50 text-red-900"
                  : "border-emerald-300 bg-emerald-50 text-emerald-900"
              }`}
            >
              <div className="font-bold">
                {calc.isOverSsh ? "MELEBIHI BATAS SSH!" : "AMAN — Sesuai Batas SSH"}
              </div>
              <p className="mt-1 text-xs tabular-nums">
                {calc.isOverSsh ? (
                  <>
                    Harga satuan bruto melebihi SSH sebesar{" "}
                    <strong>{formatRupiah(Math.abs(calc.sshDiffPerUnit))}</strong> per unit. Agar pas SSH, harga toko sebelum PPN maksimal{" "}
                    <strong>{formatRupiah(calc.maxNettoForSsh)}</strong>.
                  </>
                ) : (
                  <>
                    Masuk batas SSH {formatRupiah(sshMaxPrice)} (selisih aman{" "}
                    <strong>{formatRupiah(calc.sshDiffPerUnit)}</strong> per unit). Harga toko sebelum PPN maksimal{" "}
                    <strong>{formatRupiah(calc.maxNettoForSsh)}</strong>.
                  </>
                )}
              </p>
            </div>
          )}

          <section className="card-surface p-5 space-y-4 animate-fade-up">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-[#646C84]">Angka yang Dimasukkan ke Harga Satuan RKAS</div>
                <div className="mt-1 text-2xl font-bold text-[#2D3C8E] tabular-nums">
                  {formatRupiah(calc.rkasUnitPrice)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyUnitPrice}
                className="rounded-full border border-[#DCE3F2] bg-[#F7F9FD] px-3.5 py-1.5 text-xs font-semibold text-[#2D3C8E] hover:bg-[#E4E9F7] transition"
              >
                {copied ? "Tersalin" : "Salin Angka"}
              </button>
            </div>

            <div className="border-t border-[#E5EAF4] pt-3 space-y-2 text-xs tabular-nums">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#646C84]">
                Simulasi Pencatatan BKU ARKAS 4 ({qty} unit)
              </div>
              <div className="flex justify-between">
                <span className="text-[#646C84]">Pengeluaran Belanja (Bruto)</span>
                <strong className="text-[#1A1D2B]">{formatRupiah(calc.totalBruto)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#646C84]">Harga Barang / DPP (Ke Toko)</span>
                <span className="font-medium text-[#1A1D2B]">
                  {formatRupiah(calc.totalDpp)} <span className="text-[#646C84]">({formatRupiah(calc.dppUnit)}/unit)</span>
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#646C84]">Terima PPN ({ppnPercent}%)</span>
                <span className="font-semibold text-emerald-700">{formatRupiah(calc.totalPpn)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#646C84]">Setor PPN ({ppnPercent}%)</span>
                <span className="font-semibold text-red-700">{formatRupiah(calc.totalPpn)}</span>
              </div>
            </div>

            <div className="rounded-xl bg-[#F3F5FA] p-3 text-[11px] text-[#646C84] leading-relaxed">
              <strong className="text-[#1A1D2B]">Catatan BOSP (PMK 59/2022):</strong> Belanja barang dana BOSP dikecualikan dari PPh Pasal 22 — di BKU hanya dicatat <strong>Belanja Bruto</strong> lalu <strong>Terima PPN</strong> &amp; <strong>Setor PPN {ppnPercent}%</strong>.
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
