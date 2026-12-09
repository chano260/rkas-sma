import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { canTransitionStatus, type FiscalStatus } from "@/lib/rkas-rules";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const fiscalYearId = Number(id);
  if (!Number.isInteger(fiscalYearId)) {
    return NextResponse.json({ error: "ID tidak valid" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const targetStatus = body?.toStatus as FiscalStatus;
    const note = typeof body?.note === "string" ? body.note.trim().slice(0, 1000) : "";

    const fy = await prisma.fiscalYear.findUnique({ where: { id: fiscalYearId } });
    if (!fy) return NextResponse.json({ error: "Tahun anggaran tidak ditemukan" }, { status: 404 });

    const fromStatus = fy.status as FiscalStatus;
    if (!canTransitionStatus(user.role, fromStatus, targetStatus)) {
      return NextResponse.json(
        { error: `Peran ${user.role} tidak diizinkan mengubah status dari ${fromStatus} ke ${targetStatus}` },
        { status: 403 }
      );
    }

    const isReopeningApproved = fromStatus === "DISETUJUI" && targetStatus === "REVISI";

    const updated = await prisma.$transaction(async (tx) => {
      const nextFy = await tx.fiscalYear.update({
        where: { id: fiscalYearId },
        data: {
          status: targetStatus,
          revisionNumber: isReopeningApproved ? fy.revisionNumber + 1 : fy.revisionNumber,
        },
      });

      await tx.statusLog.create({
        data: {
          fiscalYearId,
          fromStatus,
          toStatus: targetStatus,
          actorId: user.id,
          note,
        },
      });

      return nextFy;
    });

    return NextResponse.json({ fiscalYear: updated });
  } catch {
    return NextResponse.json({ error: "Gagal mengubah status" }, { status: 400 });
  }
}
