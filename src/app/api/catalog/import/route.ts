import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { parseCatalogWorkbook } from "@/lib/catalog-parser";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "OPERATOR") {
    return NextResponse.json(
      { error: "Hanya Operator ARKAS yang dapat mengimpor referensi SSH" },
      { status: 403 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "File Excel (.xlsx) wajib dipilih" }, { status: 400 });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: "Ukuran file maksimal 25 MB" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const isZipXlsx = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
    const isOleXls = buffer.length >= 4 && buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
    if (!isZipXlsx && !isOleXls) {
      return NextResponse.json(
        { error: "File bukan format Excel (.xlsx/.xls) yang valid" },
        { status: 400 }
      );
    }

    const { type, rows } = parseCatalogWorkbook(buffer);
    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Tidak ada baris referensi barang/jasa yang valid di file ini" },
        { status: 400 }
      );
    }

    await prisma.$transaction(
      async (tx) => {
        await tx.catalogItem.deleteMany({ where: { type } });
        const CHUNK = 500;
        for (let i = 0; i < rows.length; i += CHUNK) {
          await tx.catalogItem.createMany({
            data: rows.slice(i, i + CHUNK),
          });
        }
      },
      { timeout: 60000 }
    );

    return NextResponse.json({
      ok: true,
      type,
      imported: rows.length,
    });
  } catch (err) {
    const known =
      err instanceof Error &&
      (err.message.includes("Header 'ID Barang'") || err.message.includes("tidak memiliki sheet"));
    return NextResponse.json(
      { error: known ? err.message : "Gagal memproses file Excel. Pastikan format sesuai referensi ARKAS." },
      { status: 400 }
    );
  }
}
