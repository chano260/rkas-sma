import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { DEFAULT_SMA_FUNDING_SOURCES } from "@/lib/rkas-rules";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const years = await prisma.fiscalYear.findMany({
    orderBy: { year: "desc" },
    include: {
      fundingSources: { orderBy: { id: "asc" } },
      rkasItems: { orderBy: [{ snpCode: "asc" }, { activityCode: "asc" }, { id: "asc" }] },
      statusLogs: {
        orderBy: { createdAt: "desc" },
        take: 20,
        include: { actor: { select: { name: true, role: true } } },
      },
    },
  });

  return NextResponse.json({ fiscalYears: years });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "OPERATOR") {
    return NextResponse.json({ error: "Hanya Operator ARKAS yang dapat menambah tahun anggaran" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const year = Number(body?.year);
    const schoolName = typeof body?.schoolName === "string" ? body.schoolName.trim() : "";
    const npsn = typeof body?.npsn === "string" ? body.npsn.trim() : "";

    if (!Number.isInteger(year) || year < 2020 || year > 2100 || !schoolName) {
      return NextResponse.json({ error: "Tahun (2020-2100) dan nama sekolah wajib diisi" }, { status: 400 });
    }

    const created = await prisma.fiscalYear.create({
      data: {
        year,
        schoolName,
        npsn,
        status: "DRAFT",
        fundingSources: {
          create: DEFAULT_SMA_FUNDING_SOURCES.map((s) => ({
            code: s.code,
            name: s.name,
            paguTahap1: 0,
            paguTahap2: 0,
          })),
        },
      },
      include: { fundingSources: true },
    });

    return NextResponse.json({ fiscalYear: created }, { status: 201 });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "P2002") {
      return NextResponse.json({ error: "Tahun anggaran tersebut sudah ada" }, { status: 409 });
    }
    return NextResponse.json({ error: "Gagal membuat tahun anggaran" }, { status: 400 });
  }
}
