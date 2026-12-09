# RKAS SMA Multi-User

Aplikasi web multi-user (**Operator ARKAS**, **Bendahara**, **Kepala Sekolah**) untuk menyusun, memverifikasi, menyetujui, mencetak format resmi **Kertas Kerja RKAS Per Tahap (ARKAS 4)**, dan mengekspor Excel **RKAS 1 Tahun jenjang SMA** lintas semua sumber dana (**BOSP Reguler**, **BOSP Kinerja**, **BOSDA/BOP Provinsi**, **Komite/Sumbangan**, **SiLPA**, dan **Lainnya**).

## Fitur Utama

- **3 Peran + Alur Persetujuan Berjenjang:** `Draft` → `Review Bendahara` → `Menunggu ACC Kepsek` → `Disetujui & Terkunci` (dengan fitur *Batalkan Pengajuan* sebelum diteruskan Bendahara, catatan revisi per item, dan buka pergeseran).
- **151 Kode Kegiatan Resmi ARKAS 4 BOS** dari Kemendikdasmen + picker pencarian cepat.
- **Referensi SSH Barang Jasa & Modal (`.xlsx`):** impor langsung dari UI (`Import SSH (.xlsx)`) atau CLI (`scripts/import-catalog-xlsx.ts`).
- **Kertas Kerja & Cetak PDF Resmi ARKAS 4:** hirarki 3 level warna (Standar SNP → Sub-Program → Kegiatan → Rincian Belanja), `A. PENERIMAAN`, `B. BELANJA`, dan blok tanda tangan 3 kolom (Komite, Kepala Sekolah, Bendahara).

## Akun Default (Seed Awal)

| Peran | Username | Password |
| :--- | :--- | :--- |
| Operator ARKAS | `operator` | `operator123` |
| Bendahara Sekolah | `bendahara` | `bendahara123` |
| Kepala Sekolah | `kepsek` | `kepsek123` |

> **Penting:** Segera ubah password seed (di `prisma/seed.ts` sebelum seed atau langsung di DB) dan isi `SESSION_SECRET` acak minimal 32 karakter di `.env` produksi.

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
npm run test:unit
npm run test:e2e
```

## 1. Push ke GitHub (dari Laptop Windows)

1. Buat repository baru (kosong, tanpa README) di GitHub, misal `rkas-sma`.
2. Jalankan di PowerShell:
   ```powershell
   cd C:\Users\cavat\.gemini\antigravity\scratch\rkas-sma
   git branch -M main
   git remote add origin https://github.com/<USERNAME_GITHUB>/rkas-sma.git
   git push -u origin main
   ```

## 2. Deploy di VPS Ubuntu/Debian + Domain Sendiri

1. **Install Node.js 22, Git, PM2, Nginx, dan Certbot di VPS:**
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt update && sudo apt install -y nodejs git nginx certbot python3-certbot-nginx
   sudo npm install -g pm2
   ```
2. **Clone repo dari GitHub ke `/var/www/rkas-sma`:**
   ```bash
   sudo mkdir -p /var/www && sudo chown -R $USER:$USER /var/www
   git clone https://github.com/<USERNAME_GITHUB>/rkas-sma.git /var/www/rkas-sma
   cd /var/www/rkas-sma
   ```
3. **Buat file `.env` produksi:**
   ```bash
   SECRET=$(openssl rand -hex 32)
   cat > .env <<EOF
   DATABASE_URL="file:./rkas.db"
   SESSION_SECRET="$SECRET"
   COOKIE_SECURE="true"
   EOF
   ```
   *(Jika belum pasang HTTPS/SSL dan masih tes pakai IP/HTTP, set sementara `COOKIE_SECURE="false"`, lalu ubah ke `"true"` setelah SSL aktif).*
4. **Install dependency, migrasi DB, seed awal, dan build:**
   ```bash
   npm ci
   npx prisma db push
   npx tsx prisma/seed.ts
   npm run build
   ```
5. **Jalankan dengan PM2:**
   ```bash
   pm2 start npm --name "rkas-sma" -- start
   pm2 save
   pm2 startup
   ```
6. **Konfigurasi Nginx Reverse Proxy (`/etc/nginx/sites-available/rkas-sma`):**
   ```nginx
   server {
       server_name rkas.domainsekolah.sch.id;
       client_max_body_size 30M;

       location / {
           proxy_pass http://127.0.0.1:3000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
           proxy_cache_bypass $http_upgrade;
       }
   }
   ```
   Aktifkan situs dan pasang SSL gratis:
   ```bash
   sudo ln -s /etc/nginx/sites-available/rkas-sma /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot --nginx -d rkas.domainsekolah.sch.id
   ```
7. **Unggah Referensi SSH Barang Jasa & Modal di VPS:**
   Login sebagai **Operator ARKAS** → buka menu **Kertas Kerja** → klik **Import SSH (.xlsx)** untuk mengunggah kedua file Excel Referensi Barang Jasa & Barang Modal (`client_max_body_size 30M` di atas memastikan file besar tidak ditolak Nginx).
8. **Update Aplikasi di VPS di Masa Depan:**
   ```bash
   cd /var/www/rkas-sma
   git pull origin main
   npm ci
   npx prisma db push
   npm run build
   pm2 restart rkas-sma
   ```
9. **Backup Database Harian (SQLite):**
   ```bash
   mkdir -p /var/backups/rkas-sma
   # Tambahkan di crontab -e (tiap jam 02:00 malam):
   # 0 2 * * * cp /var/www/rkas-sma/prisma/rkas.db /var/backups/rkas-sma/rkas-$(date +\%F).db
   ```
