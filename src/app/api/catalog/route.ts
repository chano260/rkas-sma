import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { ARKAS_ACCOUNTS, getArkasAccountRef } from "@/lib/arkas-accounts";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim();
  const qLower = q.toLowerCase();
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

  const [rows, barangJasa, modal, existingCodesRaw] = await Promise.all([
    prisma.catalogItem.findMany({
      where,
      orderBy: [{ name: "asc" }],
      take: 40,
    }),
    prisma.catalogItem.count({ where: { type: "BARANG_JASA" } }),
    prisma.catalogItem.count({ where: { type: "MODAL" } }),
    prisma.catalogItem.findMany({
      select: { accountCode: true },
      distinct: ["accountCode"],
    }),
  ]);

  const existingAccountCodes = new Set(
    existingCodesRaw.map((r) => r.accountCode.trim()).filter(Boolean)
  );

  // Deduplicated non-SSH reference accounts (only those NOT already in SSH CatalogItem)
  const nonSshAccounts = ARKAS_ACCOUNTS.filter(
    (a) => !existingAccountCodes.has(a.code)
  );
  const nonSshOperasiCount = nonSshAccounts.filter((a) => a.type === "OPERASI").length;
  const nonSshModalCount = nonSshAccounts.filter((a) => a.type === "MODAL").length;

  const matchedNonSsh = nonSshAccounts
    .filter((a) => {
      if (typeFilter === "BARANG_JASA" && a.type !== "OPERASI") return false;
      if (typeFilter === "MODAL" && a.type !== "MODAL") return false;
      if (!qLower) return true;
      return (
        a.code.toLowerCase().includes(qLower) ||
        a.name.toLowerCase().includes(qLower) ||
        a.blokBelanja.toLowerCase().includes(qLower)
      );
    })
    .slice(0, Math.max(10, 40 - rows.length))
    .map((a, idx) => ({
      id: -(idx + 1),
      externalId: `REF-${a.code}`,
      type: a.type === "MODAL" ? ("MODAL" as const) : ("BARANG_JASA" as const),
      accountCode: a.code,
      accountName: a.name,
      name: a.name,
      unit: "Paket",
      price: 0,
      minPrice: 0,
      maxPrice: 0,
      spendCode: a.blokBelanja,
      category: a.type === "MODAL" ? "Referensi Rekening Modal (5.2)" : "Referensi Rekening Operasi (5.1)",
      isNonSsh: true,
      tax: {
        ppn: a.ppn,
        pph21: a.pph21,
        pph23: a.pph23,
        pph4: a.pph4,
        sppd: a.sppd,
        blokBelanja: a.blokBelanja,
      },
    }));

  const sshItems = rows.map((r) => {
    const ref = getArkasAccountRef(r.accountCode);
    return {
      id: r.id,
      externalId: r.externalId,
      type: r.type,
      accountCode: r.accountCode,
      accountName: ref?.name ?? "",
      name: r.name,
      unit: r.unit,
      price: Number(r.price),
      minPrice: Number(r.minPrice),
      maxPrice: Number(r.maxPrice),
      spendCode: r.spendCode,
      category: r.category,
      isNonSsh: false,
      tax: ref
        ? {
            ppn: ref.ppn,
            pph21: ref.pph21,
            pph23: ref.pph23,
            pph4: ref.pph4,
            sppd: ref.sppd,
            blokBelanja: ref.blokBelanja,
          }
        : null,
    };
  });

  // Put matched non-SSH references first when searching an account code not in SSH, otherwise append
  const items = qLower && sshItems.length === 0
    ? matchedNonSsh
    : [...sshItems.slice(0, 30), ...matchedNonSsh.slice(0, 15)];

  return NextResponse.json({
    items,
    counts: {
      total: barangJasa + modal + nonSshOperasiCount + nonSshModalCount,
      barangJasa: barangJasa + nonSshOperasiCount,
      modal: modal + nonSshModalCount,
    },
  });
}
