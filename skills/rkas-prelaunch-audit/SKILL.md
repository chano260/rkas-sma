---
name: nextjs-prelaunch-audit
description: "Jalankan audit pra-peluncuran lengkap (Design Brief DESIGN.md, Security Audit, Dead Code Audit, dan Playwright E2E) untuk aplikasi web Next.js + Prisma. Gunakan saat user berkata 'audit sebelum deploy', 'cek celah keamanan', 'rapikan dead code', 'setup playwright e2e', atau 'siapkan aplikasi untuk produksi'. Jangan gunakan untuk tugas bugfix tunggal kecil, perubahan copy singkat, atau proyek non-web."
---

# Next.js Pre-Launch Audit & Hardening Workflow

Skill mandiri untuk mengaudit, merapikan, dan memverifikasi kesiapan produksi aplikasi web Next.js (App Router + Prisma + Cookie Auth) dalam dua fase tegas: **Audit Read-Only → Approval User → Eksekusi & Verifikasi**.

---

## 1. Instructions (Langkah demi Langkah)

1. **Inventarisasi Awal (Read-Only):**
   - Baca `package.json`, `next.config.*`, `prisma/schema.prisma`, semua file auth (`src/lib/auth*`), dan daftar seluruh route API di `src/app/api/`.
   - Hitung jumlah baris setiap file di `src/` untuk mendeteksi file kebesaran (> 400 baris) dan duplikasi.
   - Jalankan `npm audit --omit=dev` untuk mendeteksi kerentanan dependency produksi.
2. **Buat `DESIGN.md` (Jika Belum Ada):**
   - Jika tidak ada `DESIGN.md` di root proyek, tulis 10 bagian: Design principles (3 aturan), Visual direction, Design tokens (warna + hex, tipografi, spacing, radius, shadow), Screen inventory, User flow, Layout per screen, Component library, States, Responsive behaviour, dan Accessibility (WCAG AA).
3. **Jalankan 3 Audit Read-Only (JANGAN ubah kode aplikasi dulu):**
   - **Security Audit:** Periksa 10 kategori (autentikasi/session, otorisasi/IDOR, hardcoded secret, injeksi SQL/command/XSS, API tanpa auth, validasi input, rate limiting, CORS/security headers/cookie flags, vulnerable deps, kebocoran data di log/error). Urutkan temuan dari `Critical → Low`. Nyatakan eksplisit kategori yang **BERSIH**.
   - **Playwright E2E Plan:** Identifikasi 4–7 critical user journeys (happy path + failure states) dan tandai journey yang tidak bisa dites secara reliable (mis. dialog cetak OS, software desktop eksternal).
   - **Dead Code Audit (Fase 1):** Scan export/file/dependency/endpoint tidak terpakai dan duplikasi kode. Sajikan tabel dengan `Risk Level` dan `Confidence (%)`. Tandai item dengan confidence `< 90%` sebagai **JANGAN hapus otomatis**.
4. **Berhenti & Minta Persetujuan User:**
   - Sajikan ringkasan temuan dan tanyakan item mana yang di-approve untuk dieksekusi.
5. **Eksekusi Hanya Item yang Di-Approve:**
   - Terapkan security fixes dengan unit test pendukung.
   - Refactor duplikasi & pecah file kebesaran tanpa mengubah behavior atau public API.
   - Setup Playwright (`playwright.config.ts`, auth fixture tanpa ulang login UI, seeding/cleanup data terisolasi, script `test:e2e`, `test:e2e:ui`, `test:e2e:ci`, serta `.github/workflows/e2e.yml`).
6. **Verifikasi Akhir Wajib:**
   - Jalankan seluruh unit test, seluruh E2E Playwright test, dan `npm run build`. Pastikan 0 error sebelum melapor selesai.

---

## 2. Rules & Constraints

- **Wajib:** JANGAN mengubah satu baris pun kode aplikasi pada fase audit sebelum user memberi persetujuan eksplisit.
- **Wajib:** Setiap temuan security mencantumkan `Severity`, `File & Baris`, `Cara Eksploitasi`, dan `Fix Kode Pasti`.
- **Wajib:** Kategori security yang aman harus disebut eksplisit (`BERSIH`), tidak boleh dilewati diam-diam.
- **Wajib:** Data E2E test harus terisolasi (mis. tahun/record khusus E2E) dan selalu dibersihkan di `afterAll`.
- **Dilarang:** Menghapus kode/endpoint dengan confidence `< 90%`, menambah dependency baru saat refactor dead code, atau mengubah behavior/public API saat refactor.

---

## 3. Output Format (Template Fase Audit)

```markdown
# Pre-Launch Audit — <Nama Proyek>

## A. Security Audit (Critical → Low)
### 1. [CRITICAL] <Judul Temuan>
- File & Baris: `path/to/file.ts:10-20`
- Cara Eksploitasi: <skenario nyata>
- Fix Kode Pasti: <snippet kode>

### Kategori Bersih
- SQL Injection: BERSIH — <alasan>
- ...

## B. Critical User Journeys (Playwright E2E)
1. <Journey> — Happy path + Failure states
- Tidak reliable dites: <alasan>

## C. Dead Code Audit (Fase 1)
| # | Kategori | Lokasi | Bukti | Risk | Confidence |
|---|----------|--------|-------|------|------------|

## Keputusan yang Dibutuhkan
- [ ] Approve Security (#...)
- [ ] Approve Playwright Journeys (#...)
- [ ] Approve Refactor Fase 2 (#...)
```

---

## 4. Contoh Lengkap (Input → Output)

- **Input User:** `"Lakukan audit pre-launch keamanan, dead code, dan siapkan rencana E2E Playwright untuk aplikasi RKAS Next.js ini sebelum deploy."`
- **Output Agent (Fase 1):**
  - Menulis `DESIGN.md` di root repo.
  - Melaporkan 8 temuan security terurut (`[CRITICAL] Fallback SESSION_SECRET di src/lib/auth-core.ts:19-24`, `[HIGH] Kredensial default tampil di src/app/login/page.tsx:88-95`, dst.) + menyatakan eksplisit 6 kategori bersih (`SQL Injection`, `Command Injection`, `XSS`, `Unprotected API`, `IDOR`, `Sensitive Logs`).
  - Melaporkan 6 critical user journeys Playwright (Auth, Pagu, Kertas Kerja RKAS, Import SSH, Approval Workflow, Export Excel) + menandai `window.print()` & desktop ARKAS 4 tidak reliable di E2E.
  - Melaporkan tabel dead code (duplikasi `loadData()` 98%, `rkas/page.tsx` 877 baris 95%, export internal < 90% ditandai jangan hapus).
  - Berhenti dan menunggu approval user sebelum mengedit kode.

---

## 5. Failure Modes & Cara Menghindarinya

1. **Mengedit kode sebelum approval user:**
   - *Pencegahan:* Pisahkan jelas fase read-only; hanya tulis dokumen audit/desain sebelum user membalas approve.
2. **Menyatakan "aman" tanpa memeriksa file aktual atau `npm audit`:**
   - *Pencegahan:* Selalu baca setiap route API & auth file dan jalankan `npm audit --omit=dev` sebelum menulis laporan.
3. **E2E test merusak data asli di database lokal:**
   - *Pencegahan:* Selalu buat record terisolasi khusus E2E (mis. tahun `2099`) di `beforeAll` dan hapus di `afterAll`.
4. **Cookie `Secure: true` membuat E2E di `http://127.0.0.1` gagal login:**
   - *Pencegahan:* Set `COOKIE_SECURE: "false"` pada `webServer.env` di `playwright.config.ts` sementara produksi tetap default `Secure: true`.
5. **Menghapus endpoint REST yang dipakai skrip/test karena tidak muncul di UI:**
   - *Pencegahan:* Tandai endpoint tanpa pemanggil UI dengan confidence `< 90%` dan jangan hapus otomatis.
