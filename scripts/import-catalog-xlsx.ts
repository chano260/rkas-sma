import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { parseCatalogWorkbook } from "../src/lib/catalog-parser";

const prisma = new PrismaClient();

async function importFile(filePath: string) {
  const abs = path.resolve(filePath);
  const buf = fs.readFileSync(abs);
  const { type, rows } = parseCatalogWorkbook(buf);

  await prisma.$transaction(
    async (tx) => {
      await tx.catalogItem.deleteMany({ where: { type } });
      const CHUNK = 500;
      for (let i = 0; i < rows.length; i += CHUNK) {
        await tx.catalogItem.createMany({
          data: rows.slice(i, i + CHUNK),
        });
      }
    },
    { timeout: 60000 }
  );

  console.log(`Imported ${rows.length} rows (${type}) from ${path.basename(abs)}`);
}

async function main() {
  const files = process.argv.slice(2);
  if (files.length === 0) {
    console.error("Usage: npx tsx scripts/import-catalog-xlsx.ts <file1.xlsx> [file2.xlsx ...]");
    process.exit(1);
  }
  for (const f of files) {
    await importFile(f);
  }
  const [total, barangJasa, modal] = await Promise.all([
    prisma.catalogItem.count(),
    prisma.catalogItem.count({ where: { type: "BARANG_JASA" } }),
    prisma.catalogItem.count({ where: { type: "MODAL" } }),
  ]);
  console.log(`Total CatalogItem in DB: ${total} (BARANG_JASA: ${barangJasa}, MODAL: ${modal})`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
