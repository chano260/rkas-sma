# RKAS SMA Multi-User

Aplikasi web multi-user (**Operator ARKAS**, **Bendahara**, **Kepala Sekolah**) untuk menyusun, memverifikasi, menyetujui, dan mengekspor **RKAS 1 Tahun jenjang SMA** lintas semua sumber dana (**BOSP Reguler**, **BOSP Kinerja**, **BOSDA/BOP Provinsi**, **Komite/Sumbangan**, **SiLPA**, dan **Lainnya**) sebelum disalin ke aplikasi desktop **ARKAS 4**.

## Akun Default (Seed Awal)

| Peran | Username | Password |
| :--- | :--- | :--- |
| Operator ARKAS | `operator` | `operator123` |
| Bendahara Sekolah | `bendahara` | `bendahara123` |
| Kepala Sekolah | `kepsek` | `kepsek123` |

> **Penting:** Segera ganti password default dan ubah `SESSION_SECRET` di file `.env` sebelum dipakai online di server sekolah.

## Menjalankan di Laptop (Lokal)

```bash
npm install
npx prisma db push
npx tsx prisma/seed.ts
npm run dev
```

Buka `http://localhost:3000`.

## Menjalankan Tes

```bash
npx tsx --test tests/rkas-rules.test.ts tests/auth.test.ts tests/excel.test.ts
```

## Deploy di Server Sendiri (Ubuntu/Linux + Domain Sendiri)

1. **Siapkan Node.js 20/22+ & PM2** di server:
   ```bash
   npm install -g pm2
   ```
2. **Salin proyek ke server** (mis. `/var/www/rkas-sma`), lalu buat file `.env`:
   ```env
   DATABASE_URL="file:./rkas.db"
   SESSION_SECRET="isi-string-acak-panjang-minimal-32-karakter"
   COOKIE_SECURE="true"
   ```
   *(Set `COOKIE_SECURE="true"` jika domain sudah memakai HTTPS).*
3. **Install, migrasi DB, seed, dan build:**
   ```bash
   npm ci
   npx prisma db push
   npx tsx prisma/seed.ts
   npm run build
   ```
4. **Jalankan dengan PM2:**
   ```bash
   pm2 start npm --name "rkas-sma" -- start
   pm2 save
   pm2 startup
   ```
5. **Arahkan Domain dengan Nginx + HTTPS (Certbot):**
   ```nginx
   server {
       server_name rkas.domainsekolah.sch.id;

       location / {
           proxy_pass http://127.0.0.1:3000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_cache_bypass $http_upgrade;
       }
   }
   ```
   Lalu aktifkan SSL gratis:
   ```bash
   sudo certbot --nginx -d rkas.domainsekolah.sch.id
   ```
6. **Backup Database Harian (SQLite):**
   Cukup jadwalkan cron untuk menyalin `prisma/rkas.db` ke folder backup setiap malam.

### Opsi Ganti ke PostgreSQL
Jika ingin memakai PostgreSQL di server sendiri, ubah `provider = "postgresql"` di `prisma/schema.prisma`, ganti `DATABASE_URL` di `.env` ke URL PostgreSQL Anda, lalu jalankan `npx prisma db push`.
