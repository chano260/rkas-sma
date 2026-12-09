import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { canEditBudget, validateItemInput, type FiscalStatus } from "@/lib/rkas-rules";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const fiscalYearId = Number(searchParams.get("fiscalYearId"));
  if (!Number.isInteger(fiscalYearId)) {
    return NextResponse.json({ error: "fiscalYearId wajib diisi" }, { status: 400 });
  }

  const fundingSourceId = searchParams.get("fundingSourceId");
  const snpCode = searchParams.get("snpCode");

  const items = await prisma.rkasItem.findMany({
    where: {
      fiscalYearId,
      ...(fundingSourceId ? { fundingSourceId: Number(fundingSourceId) } : {}),
      ...(snpCode ? { snpCode: Number(snpCode) } : {}),
    },
    include: { fundingSource: { select: { id: true, code: true, name: true } } },
    orderBy: [{ snpCode: "asc" }, { activityCode: "asc" }, { id: "asc" }],
  });

  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const fiscalYearId = Number(body?.fiscalYearId);
    if (!Number.isInteger(fiscalYearId)) {
      return NextResponse.json({ error: "fiscalYearId wajib valid" }, { status: 400 });
    }

    const fy = await prisma.fiscalYear.findUnique({ where: { id: fiscalYearId } });
    if (!fy) return NextResponse.json({ error: "Tahun anggaran tidak ditemukan" }, { status: 404 });

    if (!canEditBudget(user.role, fy.status as FiscalStatus)) {
      return NextResponse.json(
        { error: "Kegiatan hanya dapat ditambah oleh Operator saat status Draft atau Revisi" },
        { status: 403 }
      );
    }

    const validated = validateItemInput(body);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const source = await prisma.fundingSource.findFirst({
      where: { id: validated.data.fundingSourceId, fiscalYearId },
    });
    if (!source) {
      return NextResponse.json({ error: "Sumber dana tidak sesuai dengan tahun anggaran" }, { status: 400 });
    }

    const item = await prisma.rkasItem.create({
      data: {
        fiscalYearId,
        ...validated.data,
      },
      include: { fundingSource: { select: { id: true, code: true, name: true } } },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Gagal menambahkan kegiatan RKAS" }, { status: 400 });
  }
}
