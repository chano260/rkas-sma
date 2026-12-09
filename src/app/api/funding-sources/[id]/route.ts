import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { canEditBudget, type FiscalStatus } from "@/lib/rkas-rules";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const sourceId = Number(id);
  if (!Number.isInteger(sourceId)) {
    return NextResponse.json({ error: "ID tidak valid" }, { status: 400 });
  }

  const existing = await prisma.fundingSource.findUnique({
    where: { id: sourceId },
    include: { fiscalYear: true },
  });
  if (!existing) return NextResponse.json({ error: "Sumber dana tidak ditemukan" }, { status: 404 });

  if (!canEditBudget(user.role, existing.fiscalYear.status as FiscalStatus)) {
    return NextResponse.json(
      { error: "Pagu tidak bisa diubah pada status saat ini atau oleh peran Anda" },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const name = typeof body?.name === "string" && body.name.trim() ? body.name.trim().slice(0, 150) : existing.name;
    const paguTahap1 = body?.paguTahap1 !== undefined ? Number(body.paguTahap1) : existing.paguTahap1;
    const paguTahap2 = body?.paguTahap2 !== undefined ? Number(body.paguTahap2) : existing.paguTahap2;
    const notes = typeof body?.notes === "string" ? body.notes.trim().slice(0, 500) : existing.notes;

    if (
      !Number.isInteger(paguTahap1) ||
      paguTahap1 < 0 ||
      paguTahap1 > 2_000_000_000 ||
      !Number.isInteger(paguTahap2) ||
      paguTahap2 < 0 ||
      paguTahap2 > 2_000_000_000
    ) {
      return NextResponse.json({ error: "Pagu Tahap 1 dan Tahap 2 harus bilangan bulat 0 s.d. 2 M" }, { status: 400 });
    }

    const updated = await prisma.fundingSource.update({
      where: { id: sourceId },
      data: { name, paguTahap1, paguTahap2, notes },
    });

    return NextResponse.json({ fundingSource: updated });
  } catch {
    return NextResponse.json({ error: "Gagal mengubah sumber dana" }, { status: 400 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const sourceId = Number(id);
  if (!Number.isInteger(sourceId)) {
    return NextResponse.json({ error: "ID tidak valid" }, { status: 400 });
  }

  const existing = await prisma.fundingSource.findUnique({
    where: { id: sourceId },
    include: { fiscalYear: true, _count: { select: { rkasItems: true } } },
  });
  if (!existing) return NextResponse.json({ error: "Sumber dana tidak ditemukan" }, { status: 404 });

  if (!canEditBudget(user.role, existing.fiscalYear.status as FiscalStatus)) {
    return NextResponse.json({ error: "Tidak diizinkan menghapus sumber dana saat ini" }, { status: 403 });
  }

  if (existing._count.rkasItems > 0) {
    return NextResponse.json(
      { error: "Hapus dulu rincian kegiatan di sumber dana ini sebelum menghapus sumber dana" },
      { status: 409 }
    );
  }

  await prisma.fundingSource.delete({ where: { id: sourceId } });
  return NextResponse.json({ ok: true });
}
