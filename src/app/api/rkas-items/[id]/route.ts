import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import {
  canEditBudget,
  canReviewItem,
  canToggleArkasSync,
  validateItemInput,
  type FiscalStatus,
} from "@/lib/rkas-rules";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const itemId = Number(id);
  if (!Number.isInteger(itemId)) {
    return NextResponse.json({ error: "ID tidak valid" }, { status: 400 });
  }

  const existing = await prisma.rkasItem.findUnique({
    where: { id: itemId },
    include: { fiscalYear: true },
  });
  if (!existing) return NextResponse.json({ error: "Item kegiatan tidak ditemukan" }, { status: 404 });

  const status = existing.fiscalYear.status as FiscalStatus;

  try {
    const body = await request.json();
    const mode = body?.mode as string | undefined;

    if (mode === "review") {
      if (!canReviewItem(user.role, status)) {
        return NextResponse.json({ error: "Anda tidak diizinkan memberi catatan pada status ini" }, { status: 403 });
      }
      const reviewNote = typeof body?.reviewNote === "string" ? body.reviewNote.trim().slice(0, 1000) : "";
      const updated = await prisma.rkasItem.update({
        where: { id: itemId },
        data: { reviewNote, reviewBy: reviewNote ? user.name : "" },
        include: { fundingSource: { select: { id: true, code: true, name: true } } },
      });
      return NextResponse.json({ item: updated });
    }

    if (mode === "sync") {
      if (!canToggleArkasSync(user.role, status)) {
        return NextResponse.json(
          { error: "Checklist salin ke ARKAS 4 hanya bisa diubah Operator setelah RKAS Disetujui" },
          { status: 403 }
        );
      }
      const updated = await prisma.rkasItem.update({
        where: { id: itemId },
        data: { isSyncedArkas: Boolean(body?.isSyncedArkas) },
        include: { fundingSource: { select: { id: true, code: true, name: true } } },
      });
      return NextResponse.json({ item: updated });
    }

    // Full budget item edit
    if (!canEditBudget(user.role, status)) {
      return NextResponse.json(
        { error: "Item hanya dapat diubah oleh Operator saat status Draft atau Revisi" },
        { status: 403 }
      );
    }

    const validated = validateItemInput(body);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const source = await prisma.fundingSource.findFirst({
      where: { id: validated.data.fundingSourceId, fiscalYearId: existing.fiscalYearId },
    });
    if (!source) {
      return NextResponse.json({ error: "Sumber dana tidak sesuai tahun anggaran" }, { status: 400 });
    }

    const updated = await prisma.rkasItem.update({
      where: { id: itemId },
      data: validated.data,
      include: { fundingSource: { select: { id: true, code: true, name: true } } },
    });
    return NextResponse.json({ item: updated });
  } catch {
    return NextResponse.json({ error: "Gagal memperbarui item kegiatan" }, { status: 400 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const itemId = Number(id);
  if (!Number.isInteger(itemId)) {
    return NextResponse.json({ error: "ID tidak valid" }, { status: 400 });
  }

  const existing = await prisma.rkasItem.findUnique({
    where: { id: itemId },
    include: { fiscalYear: true },
  });
  if (!existing) return NextResponse.json({ error: "Item kegiatan tidak ditemukan" }, { status: 404 });

  if (!canEditBudget(user.role, existing.fiscalYear.status as FiscalStatus)) {
    return NextResponse.json(
      { error: "Item hanya dapat dihapus oleh Operator saat status Draft atau Revisi" },
      { status: 403 }
    );
  }

  await prisma.rkasItem.delete({ where: { id: itemId } });
  return NextResponse.json({ ok: true });
}
