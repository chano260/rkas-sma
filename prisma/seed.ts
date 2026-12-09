import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const users = [
    { username: "operator", name: "Operator ARKAS SMA", role: "OPERATOR", pass: "operator123" },
    { username: "bendahara", name: "Bendahara Sekolah", role: "BENDAHARA", pass: "bendahara123" },
    { username: "kepsek", name: "Kepala Sekolah SMA", role: "KEPSEK", pass: "kepsek123" },
  ];

  for (const u of users) {
    const passwordHash = await bcrypt.hash(u.pass, 10);
    await prisma.user.upsert({
      where: { username: u.username },
      update: { name: u.name, role: u.role },
      create: { username: u.username, name: u.name, role: u.role, passwordHash },
    });
  }

  const fy = await prisma.fiscalYear.upsert({
    where: { year: 2026 },
    update: {},
    create: {
      year: 2026,
      schoolName: "SMA Negeri 1 Contoh",
      npsn: "20100001",
      status: "DRAFT",
    },
  });

  const defaultSources = [
    { code: "BOSP_REGULER", name: "BOSP Reguler", paguTahap1: 450_000_000, paguTahap2: 450_000_000, notes: "600 siswa x Rp 1.500.000 / tahun" },
    { code: "BOSP_KINERJA", name: "BOSP Kinerja", paguTahap1: 45_000_000, paguTahap2: 0, notes: "Prestasi / Sekolah Penggerak" },
    { code: "BOSDA_PROV", name: "BOSDA / BOP Provinsi", paguTahap1: 120_000_000, paguTahap2: 120_000_000, notes: "Bantuan Operasional Daerah Provinsi" },
    { code: "KOMITE", name: "Komite / Sumbangan", paguTahap1: 75_000_000, paguTahap2: 75_000_000, notes: "Sumbangan pengembangan pendidikan" },
    { code: "SILPA", name: "SiLPA Tahun Sebelumnya", paguTahap1: 18_500_000, paguTahap2: 0, notes: "Sisa lebih perhitungan anggaran tahun lalu" },
    { code: "LAINNYA", name: "Sumber Dana Lainnya", paguTahap1: 10_000_000, paguTahap2: 10_000_000, notes: "Hibah / kerjasama" },
  ];

  const sourceMap = new Map<string, number>();
  for (const s of defaultSources) {
    const row = await prisma.fundingSource.upsert({
      where: { fiscalYearId_code: { fiscalYearId: fy.id, code: s.code } },
      update: {},
      create: { fiscalYearId: fy.id, ...s },
    });
    sourceMap.set(s.code, row.id);
  }

  const existingItems = await prisma.rkasItem.count({ where: { fiscalYearId: fy.id } });
  if (existingItems === 0) {
    await prisma.rkasItem.createMany({
      data: [
        {
          fiscalYearId: fy.id,
          fundingSourceId: sourceMap.get("BOSP_REGULER")!,
          snpCode: 5,
          activityCode: "05.02.01",
          activityName: "Pengadaan Buku Teks Utama & Pendamping",
          accountCode: "5.2.05.01.01.0001",
          accountName: "Belanja Modal Buku Umum",
          description: "Buku Teks Kurikulum Merdeka Kelas X-XII",
          unit: "Eksemplar",
          unitPrice: 45_000,
          m1: 400,
          m7: 400,
        },
        {
          fiscalYearId: fy.id,
          fundingSourceId: sourceMap.get("BOSP_REGULER")!,
          snpCode: 6,
          activityCode: "06.07.01",
          activityName: "Pembayaran Daya dan Jasa (Listrik & Internet)",
          accountCode: "5.1.02.02.01.0061",
          accountName: "Belanja Tagihan Listrik & Internet",
          description: "Langganan Internet Fiber 100Mbps + Listrik",
          unit: "Bulan",
          unitPrice: 4_500_000,
          m1: 1, m2: 1, m3: 1, m4: 1, m5: 1, m6: 1,
          m7: 1, m8: 1, m9: 1, m10: 1, m11: 1, m12: 1,
        },
        {
          fiscalYearId: fy.id,
          fundingSourceId: sourceMap.get("BOSP_REGULER")!,
          snpCode: 8,
          activityCode: "08.04.01",
          activityName: "Pelaksanaan Penilaian & Asesmen Sekolah",
          accountCode: "5.1.02.01.01.0024",
          accountName: "Belanja Alat/Bahan untuk Kegiatan Kantor - ATK",
          description: "Kertas HVS A4 & F4 untuk STS/SAS",
          unit: "Rim",
          unitPrice: 55_000,
          m3: 80, m6: 100, m9: 80, m12: 100,
        },
        {
          fiscalYearId: fy.id,
          fundingSourceId: sourceMap.get("BOSP_KINERJA")!,
          snpCode: 4,
          activityCode: "04.06.05",
          activityName: "Peningkatan Kompetensi Guru & Pelatihan",
          accountCode: "5.1.02.02.01.0003",
          accountName: "Honorarium Narasumber / Pelatihan",
          description: "Workshop Pembelajaran Mendalam & Literasi Numerasi",
          unit: "Kegiatan",
          unitPrice: 12_500_000,
          m2: 1, m5: 1,
        },
        {
          fiscalYearId: fy.id,
          fundingSourceId: sourceMap.get("BOSDA_PROV")!,
          snpCode: 5,
          activityCode: "05.08.01",
          activityName: "Pemeliharaan Sarana dan Prasarana Sekolah",
          accountCode: "5.1.02.03.03.0001",
          accountName: "Belanja Pemeliharaan Gedung & Lab",
          description: "Servis AC Ruang Kelas & Lab Komputer",
          unit: "Unit",
          unitPrice: 250_000,
          m2: 30, m8: 30,
        },
        {
          fiscalYearId: fy.id,
          fundingSourceId: sourceMap.get("SILPA")!,
          snpCode: 3,
          activityCode: "03.03.06",
          activityName: "Kegiatan Ekstrakurikuler & Lomba Siswa",
          accountCode: "5.1.02.01.01.0052",
          accountName: "Belanja Makanan dan Minuman Kegiatan",
          description: "Pembinaan OSN, O2SN, dan FLS2N SMA",
          unit: "Paket",
          unitPrice: 3_500_000,
          m2: 2, m4: 2,
        },
      ],
    });
  }

  console.log("Seed selesai: 3 user (operator, bendahara, kepsek), Tahun Anggaran 2026, 6 sumber dana, 6 contoh kegiatan.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
