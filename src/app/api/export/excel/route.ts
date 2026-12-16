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

  const sourceParam = searchParams.get("source") ?? "ALL";
  const stageParam = searchParams.get("stage");
  const stage =
    stageParam === "TAHAP1" || stageParam === "TAHAP2" ? stageParam : "ALL";
  const belanjaParam = searchParams.get("belanja");
  const belanjaFilter =
    belanjaParam === "5.1" || belanjaParam === "5.2" ? belanjaParam : "ALL";
  const hideEmptySources = searchParams.get("hideEmpty") !== "0";

  const selectedSourceId =
    sourceParam !== "ALL" && Number.isInteger(Number(sourceParam))
      ? Number(sourceParam)
      : null;

  const fundingSources = selectedSourceId
    ? fy.fundingSources.filter((s) => s.id === selectedSourceId)
    : fy.fundingSources;

  const items = selectedSourceId
    ? fy.rkasItems.filter((i) => i.fundingSourceId === selectedSourceId)
    : fy.rkasItems;

  const buffer = await buildRkasWorkbookBuffer({
    year: fy.year,
    schoolName: fy.schoolName,
    npsn: fy.npsn,
    status: fy.status,
    fundingSources,
    items: items.map((i) => ({
      ...i,
      fundingSourceName: i.fundingSource.name,
    })),
    stage,
    belanjaFilter,
    hideEmptySources,
  });

  const stageFileTag =
    stage === "TAHAP1" ? "-Tahap1" : stage === "TAHAP2" ? "-Tahap2" : "";

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="RKAS-SMA-${fy.year}${stageFileTag}.xlsx"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
