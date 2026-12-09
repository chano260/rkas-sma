import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim();
  const typeParam = (searchParams.get("type") ?? "ALL").toUpperCase();
  const typeFilter =
    typeParam === "BARANG_JASA" || typeParam === "MODAL" ? typeParam : undefined;

  const where = {
    ...(typeFilter ? { type: typeFilter } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q } },
            { accountCode: { contains: q } },
            { externalId: { contains: q } },
            { category: { contains: q } },
          ],
        }
      : {}),
  };

  const [rows, barangJasa, modal] = await Promise.all([
    prisma.catalogItem.findMany({
      where,
      orderBy: [{ name: "asc" }],
      take: 40,
    }),
    prisma.catalogItem.count({ where: { type: "BARANG_JASA" } }),
    prisma.catalogItem.count({ where: { type: "MODAL" } }),
  ]);

  const items = rows.map((r) => ({
    id: r.id,
    externalId: r.externalId,
    type: r.type,
    accountCode: r.accountCode,
    name: r.name,
    unit: r.unit,
    price: Number(r.price),
    minPrice: Number(r.minPrice),
    maxPrice: Number(r.maxPrice),
    spendCode: r.spendCode,
    category: r.category,
  }));

  return NextResponse.json({
    items,
    counts: {
      total: barangJasa + modal,
      barangJasa,
      modal,
    },
  });
}
