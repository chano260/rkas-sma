import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { canEditBudget, type FiscalStatus } from "@/lib/rkas-rules";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const fiscalYearId = Number(searchParams.get("fiscalYearId"));
  if (!Number.isInteger(fiscalYearId)) {
    return NextResponse.json({ error: "fiscalYearId wajib diisi" }, { status: 400 });
  }

  const fundingSources = await prisma.fundingSource.findMany({
    where: { fiscalYearId },
    orderBy: { id: "asc" },
  });

  return NextResponse.json({ fundingSources });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const fiscalYearId = Number(body?.fiscalYearId);
    const name = typeof body?.name === "string" ? body.name.trim().slice(0, 150) : "";
    const code =
      typeof body?.code === "string" && body.code.trim()
        ? body.code.trim().toUpperCase().replace(/\s+/g, "_").slice(0, 40)
        : name.toUpperCase().replace(/[^A-Z0-9]+/g, "_").slice(0, 24);
    const paguTahap1 = Number(body?.paguTahap1 ?? 0);
    const paguTahap2 = Number(body?.paguTahap2 ?? 0);
    const notes = typeof body?.notes === "string" ? body.notes.trim().slice(0, 500) : "";

    if (
      !Number.isInteger(fiscalYearId) ||
      !name ||
      !code ||
      !Number.isInteger(paguTahap1) ||
      paguTahap1 < 0 ||
      paguTahap1 > 2_000_000_000 ||
      !Number.isInteger(paguTahap2) ||
      paguTahap2 < 0 ||
      paguTahap2 > 2_000_000_000
    ) {
      return NextResponse.json({ error: "Nama sumber dana dan pagu (0 s.d. 2 M bilangan bulat) wajib valid" }, { status: 400 });
    }

    const fy = await prisma.fiscalYear.findUnique({ where: { id: fiscalYearId } });
    if (!fy) return NextResponse.json({ error: "Tahun anggaran tidak ditemukan" }, { status: 404 });

    if (!canEditBudget(user.role, fy.status as FiscalStatus)) {
      return NextResponse.json(
        { error: "Sumber dana hanya bisa ditambah oleh Operator saat status Draft atau Revisi" },
        { status: 403 }
      );
    }

    const created = await prisma.fundingSource.create({
      data: { fiscalYearId, code, name, paguTahap1, paguTahap2, notes },
    });

    return NextResponse.json({ fundingSource: created }, { status: 201 });
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === "P2002") {
      return NextResponse.json({ error: "Kode sumber dana sudah ada pada tahun ini" }, { status: 409 });
    }
    return NextResponse.json({ error: "Gagal menambah sumber dana" }, { status: 400 });
  }
}
