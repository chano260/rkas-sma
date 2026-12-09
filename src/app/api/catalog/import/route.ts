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
    const msg = err instanceof Error ? err.message : "Gagal memproses file Excel";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
