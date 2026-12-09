# DESIGN.md — RKAS SMA Multi-User (Full UI & UX Design Brief)

Dokumen ini menjadi sumber arah desain (direction) untuk seluruh antarmuka **RKAS SMA Multi-User** dan menjadi pasangan filter `antislop`.

---

## 1. Design Principles (3 Aturan Wajib)

1. **Angka Harus Terbaca Sekilas (Ledger-First Clarity)**
   Setiap angka Rupiah, volume bulanan, dan selisih pagu Tahap 1/Tahap 2 wajib menggunakan `tabular-nums`, rata kanan, dan hierarki kontras tinggi agar Operator, Bendahara, dan Kepala Sekolah bisa memverifikasi ketepatan anggaran tanpa salah baca.
2. **Status & Wewenang Peran Selalu Eksplisit**
   Pengguna tidak boleh menebak "kenapa tombol ini hilang/terkunci?". Setiap layar menampilkan status RKAS aktif (`Draft`, `Review Bendahara`, `Menunggu ACC Kepsek`, `Disetujui`, `Revisi`) serta tindakan yang diizinkan sesuai peran aktif.
3. **Nol Dekorasi Tanpa Fungsi (Anti-Slop)**
   Tidak ada gradien ungu/biru generik, kartu statistik fiktif, efek glow, atau badge hiasan. Warna semantik hanya dipakai untuk menyatakan kondisi nyata (aman, melebihi pagu, catatan revisi, atau sudah tersalin ke ARKAS 4).

---

## 2. Visual Direction

- **Mood:** Buku kas resmi sekolah modern — tenang, tegas, rapi, bernuansa kertas kerja keuangan (ledger) yang nyaman dipakai 2–4 jam nonstop oleh Operator ARKAS.
- **Referensi Karakter:** Dokumen anggaran pemerintah yang bersih + spreadsheet finansial modern (kepadatan data terukur, garis pemisah halus, fokus pada tabel dan formulir).
- **Yang Dihindari:**
  - Gradien ungu/neon, glassmorphism berlapis, dark mode paksa, animasi pulse tanpa status live.
  - Kartu KPI dekoratif berlebih yang mendorong tabel RKAS turun ke bawah lipatan layar.
  - Badge/pill seragam di setiap kolom yang membuat status penting tenggelam.

---

## 3. Design Tokens

### Palet Warna (2 Core + 1 Accent + Semantik Terbatas)

| Token | Hex | Peran & Alasan Pemilihan |
|---|---|---|
| `--bg-canvas` | `#F7F8FA` | Latar halaman kertas kerja; mengurangi silau putih murni saat input massal 12 bulan. |
| `--bg-surface` | `#FFFFFF` | Permukaan tabel, form, dan modal agar kontras teks maksimal. |
| `--border-subtle` | `#DCE1E8` | Garis pemisah sel tabel dan batas panel yang tegas namun tidak bising. |
| `--text-primary` | `#0F172A` | Teks utama dan nominal Rupiah (rasio kontras > 15:1 di atas `#FFFFFF`). |
| `--text-secondary` | `#475569` | Label kolom, metadata SNP, satuan (kontras > 7:1 di atas `#FFFFFF`). |
| `--accent-primary` | `#1D4ED8` | Aksi utama (`Simpan`, `Ajukan Review`, menu aktif) — biru institusional pendidikan yang formal dan mudah dibedakan dari status bahaya. |
| `--accent-primary-hover` | `#1E40AF` | State hover tombol utama. |
| `--status-ok` | `#047857` | Status `Disetujui`, saldo aman, dan aksi impor referensi SSH (kontras > 5.4:1). |
| `--status-warn` | `#B45309` | Status `Review` / `Revisi`, catatan Bendahara/Kepsek, dan peringatan harga mendekati batas SSH. |
| `--status-danger` | `#B91C1C` | Pagu jebol (Tahap 1 / Tahap 2 / Tahunan), harga melebihi batas SSH, dan aksi `Hapus`. |

### Tipografi

- **Font Utama (UI & Angka):** `Plus Jakarta Sans` (atau sistem sans-serif bersih) — karakter geometris-humanis yang sangat jelas membedakan angka `0`, `6`, `8`, `9` pada tabel Rupiah, lebih berkarakter untuk produk Indonesia dibanding default Inter polos.
- **Font Kode (Kode Kegiatan & Rekening):** `IBM Plex Mono` / monospace sistem — khusus untuk kode `05.02.01`, `5.1.02.01.01.0024`, dan NPSN agar lebar digit seragam.
- **Skala Tipografi:**
  - Judul Halaman (`h1`): `24px / 1.25` Bold (`-0.02em`)
  - Judul Bagian (`h2`): `16px / 1.35` Semibold
  - Teks & Input (`body`): `14px / 1.5` Regular
  - Tabel Data (`table`): `12.5px / 1.4` Regular + `font-variant-numeric: tabular-nums`
  - Metadata / Catatan (`caption`): `11px / 1.35` Medium

### Spacing, Radius, & Shadow

- **Spacing Scale:** `4px`, `8px`, `12px`, `16px`, `24px`, `32px`.
- **Border Radius:**
  - `6px` (`rounded-md`): tombol, input, select, badge status.
  - `10px` (`rounded-lg`): kartu ringkasan, tabel kontainer, banner peringatan.
  - `12px` (`rounded-xl`): modal dialog.
- **Shadow (Hanya Penanda Elevasi):**
  - Kontainer halaman & tabel: `none` (cukup border `1px solid #DCE1E8`).
  - Modal dialog: `0 16px 40px -12px rgba(15, 23, 42, 0.22)` agar terangkat jelas di atas backdrop.

---

## 4. Screen Inventory

| Route | Tujuan Utama Layar | Pengguna Utama |
|---|---|---|
| `/login` | Autentikasi sesi berbasis peran tanpa kebocoran kredensial. | Operator, Bendahara, Kepsek |
| `/` (Dashboard) | Melihat ringkasan serapan pagu per sumber dana & 8 SNP, status persetujuan, progres salin ARKAS 4, dan tombol transisi status. | Semua peran |
| `/pagu` | Mengelola 6+ sumber dana SMA dan menetapkan pagu Tahap 1 (Jan–Jun) serta Tahap 2 (Jul–Des). | Operator (edit), Bendahara & Kepsek (pantau) |
| `/rkas` | Kertas kerja utama: input/edit/hapus rincian 12 bulan, pilih referensi Kegiatan ARKAS 4 & SSH Barang Jasa/Modal, impor `.xlsx` SSH, catatan revisi, checklist ARKAS 4. | Semua peran sesuai hak akses |
| `/export` | Mengunduh file `.xlsx` siap salin ke ARKAS 4 dan mencetak PDF resmi dengan blok tanda tangan Kepala Sekolah & Bendahara. | Semua peran |

---

## 5. User Flow Utama

1. **Login → Dashboard:** Masuk dengan username/password → validasi cookie `HttpOnly` → mendarat di `/` dengan tahun anggaran aktif.
2. **Input Pagu (`/pagu`):** Operator memilih/membuat Tahun Anggaran → mengisi Pagu Tahap 1 & Tahap 2 per sumber dana → validasi angka bulat ≥ 0.
3. **Penyusunan Kertas Kerja (`/rkas`):** Operator klik `+ Tambah Kegiatan` → pilih Kegiatan Resmi ARKAS 4 (otomatis mengisi SNP & Kode Kegiatan) → pilih item SSH Barang Jasa/Modal (otomatis mengisi Kode Rekening, Uraian, Satuan, Harga + info batas SSH) → isi volume bulan Jan–Des → simpan.
4. **Alur Persetujuan Berjenjang (`/` & `/rkas`):**
   - Operator (`DRAFT`/`REVISI`) → `Ajukan ke Bendahara` (`REVIEW_BENDAHARA`).
   - Bendahara memberi catatan per item di `/rkas` → `Kembalikan Revisi` atau `Teruskan ke Kepsek` (`MENUNGGU_ACC_KEPSEK`).
   - Kepala Sekolah meninjau → `Kembalikan Revisi` atau `Setujui RKAS` (`DISETUJUI`, terkunci).
5. **Sinkronisasi Desktop ARKAS 4 (`/export` & `/rkas`):** Operator mengunduh `.xlsx` / mencetak PDF, menyalin ke aplikasi desktop ARKAS 4, lalu mencentang kolom `ARKAS 4` per item di `/rkas`.

---

## 6. Layout per Screen

- **Header Global (`Navbar`):** Sticky top bar `56px`, brand `RKAS SMA` di kiri, 4 link navigasi utama dengan penanda aktif tegas (border bawah + teks tebal + tint halus), nama + label peran + tombol `Keluar` di kanan. Pada mobile: menu lipat dengan tombol `aria-expanded`.
- **`/` Dashboard:**
  1. Bar judul + pemilih Tahun Anggaran + tombol aksi transisi status (primary action sesuai peran & status).
  2. Banner peringatan pagu jebol (muncul hanya jika ada sumber dana yang over-pagu Tahap 1/Tahap 2/Tahunan).
  3. Ringkasan 3 metrik inti (Total Pagu, Total Rencana, Sisa Pagu + Progres ARKAS 4).
  4. Tabel Realisasi per Sumber Dana (Tahap 1, Tahap 2, Total, Sisa) + Rekap 8 SNP + Riwayat Status.
- **`/pagu`:** Bar judul + tombol `+ Tambah Sumber Dana` (Operator) → tabel sumber dana dengan input inline atau modal edit pagu Tahap 1 & Tahap 2.
- **`/rkas`:** Bar judul + tombol `Import SSH (.xlsx)` + `+ Tambah Kegiatan` → bilah filter (Sumber Dana, 8 SNP, pencarian, checkbox catatan revisi) → tabel rincian 10 kolom horizontal-scroll → modal Tambah/Edit (2 picker terpisah: Kegiatan ARKAS 4 & SSH Barang Jasa/Modal).
- **`/export`:** Bar aksi (Download `.xlsx` + Cetak PDF `no-print`) → pratinjau dokumen cetak A4/F4 lengkap dengan kop sekolah, tabel ringkasan, dan blok tanda tangan.

---

## 7. Component Library (Reusable + Variant & State)

- **Button:** `primary` (biru), `secondary` (outline slate), `success` (emerald untuk ACC/Import), `danger` (merah untuk Hapus/Tolak). State: `default`, `hover`, `focus-visible` (ring 2px), `disabled` (`opacity-50 cursor-not-allowed`).
- **StatusBadge:** `DRAFT` (slate), `REVIEW_BENDAHARA` (amber), `MENUNGGU_ACC_KEPSEK` (blue), `DISETUJUI` (emerald), `REVISI` (red).
- **ModalDialog:** Backdrop `bg-slate-900/50`, tombol tutup `Escape` + klik tombol Batal, `role="dialog" aria-modal="true"`.
- **SearchablePicker (Kegiatan ARKAS 4 & SSH):** Input pencarian + tab filter (khusus SSH) + daftar hasil maksimal 40 baris + indikator item terpilih + pesan kosong yang jelas.
- **AlertBanner:** `info`, `success`, `warning`, `error` dengan `role="alert"` untuk error/sukses.

---

## 8. States per Screen Kunci

- **Loading:** Tampilkan teks spesifik ("Memuat kertas kerja RKAS...", "Mencari referensi SSH...", "Mengimpor file SSH...") — hindari layar kosong.
- **Empty:** Jelaskan sebab kosong dan beri 1 aksi lanjut (mis. "Belum ada rincian kegiatan pada filter ini. Klik `+ Tambah Kegiatan` atau reset filter.").
- **Error:** Tampilkan pesan error spesifik dari API di `AlertBanner` merah tanpa menghapus input form pengguna.
- **Success:** Banner hijau singkat (`Berhasil mengimpor 14.510 item referensi Barang & Jasa`) setelah aksi penting.
- **Offline / Network Error:** Tangkap `fetch` gagal dan tampilkan pesan "Koneksi ke server terputus. Periksa jaringan lalu coba lagi."

---

## 9. Responsive Behaviour

- **Desktop (`>= 1024px`):** Container `max-w-7xl`, grid 2–3 kolom di modal, tabel penuh tanpa terpotong.
- **Tablet (`640px – 1023px`):** Filter RKAS membungkus rapi (`flex-wrap`), modal 2 kolom, tabel dengan `overflow-x-auto` dan kolom nominal tetap `whitespace-nowrap`.
- **Mobile (`< 640px`):** Navigasi kolaps/wrap dengan target sentuh minimal `40–44px`, form modal 1 kolom, grid 12 bulan menjadi 3 kolom × 4 baris agar input angka mudah diketik.

---

## 10. Accessibility (WCAG AA)

- **Kontras:** Minimal `4.5:1` untuk teks normal dan `3:1` untuk elemen UI/border fokus.
- **Keyboard Navigation:** Semua modal mendukung `Tab` antar field, `Enter` untuk submit, dan `Escape` untuk menutup; fokus kembali ke tombol pemicu.
- **Focus Visible:** Setiap tombol, link, input, dan checkbox wajib menampilkan outline `focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1` (tidak boleh `outline-none` tanpa pengganti).
- **ARIA & Semantik:** Semua `<label>` terhubung via `htmlFor`/`id` ke `<input>`/`<select>`; tabel memakai `<thead>`/`<th scope="col">`; error banner memakai `role="alert"`; tombol ikon/checkbox menyertakan `aria-label` yang jelas.
