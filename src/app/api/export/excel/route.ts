import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { buildRkasWorkbookBuffer } from "@/lib/excel";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const fiscalYearId = Number(searchParams.get("fiscalYearId"));
  if (!Number.isInteger(fiscalYearId)) {
    return NextResponse.json({ error: "fiscalYearId wajib diisi" }, { status: 400 });
  }

  const fy = await prisma.fiscalYear.findUnique({
    where: { id: fiscalYearId },
    include: {
      fundingSources: { orderBy: { id: "asc" } },
      rkasItems: {
        include: { fundingSource: { select: { name: true } } },
        orderBy: [{ fundingSourceId: "asc" }, { snpCode: "asc" }, { activityCode: "asc" }],
      },
    },
  });

  if (!fy) {
    return NextResponse.json({ error: "Tahun anggaran tidak ditemukan" }, { status: 404 });
  }

  const buffer = buildRkasWorkbookBuffer({
    year: fy.year,
    schoolName: fy.schoolName,
    npsn: fy.npsn,
    status: fy.status,
    fundingSources: fy.fundingSources,
    items: fy.rkasItems.map((i) => ({
      ...i,
      fundingSourceName: i.fundingSource.name,
    })),
  });

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="RKAS-SMA-${fy.year}.xlsx"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
