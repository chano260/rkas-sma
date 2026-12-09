import fs from "node:fs";
import path from "node:path";
import { test as base, expect, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

const AUTH_DIR = path.resolve(__dirname, ".auth");
const prisma = new PrismaClient();

export const E2E_YEAR = 2099;

const ACCOUNTS = {
  operator: { username: "operator", password: process.env.SEED_OPERATOR_PASSWORD || "operator123" },
  bendahara: { username: "bendahara", password: process.env.SEED_BENDAHARA_PASSWORD || "bendahara123" },
  kepsek: { username: "kepsek", password: process.env.SEED_KEPSEK_PASSWORD || "kepsek123" },
} as const;

type RoleKey = keyof typeof ACCOUNTS;

async function ensureAuthState(role: RoleKey, baseURL: string): Promise<string> {
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  const stateFile = path.join(AUTH_DIR, `${role}.json`);

  const res = await fetch(`${baseURL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(ACCOUNTS[role]),
  });
  if (!res.ok) {
    throw new Error(`E2E auth fixture login failed for ${role}: ${res.status}`);
  }
  const setCookie = res.headers.get("set-cookie") || "";
  const match = setCookie.match(/rkas_session=([^;]+)/);
  if (!match) {
    throw new Error(`Missing rkas_session cookie for ${role}`);
  }

  const url = new URL(baseURL);
  const storageState = {
    cookies: [
      {
        name: "rkas_session",
        value: match[1],
        domain: url.hostname,
        path: "/",
        expires: Math.floor(Date.now() / 1000) + 3600,
        httpOnly: true,
        secure: false,
        sameSite: "Lax" as const,
      },
    ],
    origins: [],
  };
  fs.writeFileSync(stateFile, JSON.stringify(storageState, null, 2));
  return stateFile;
}

export async function resetE2eFiscalYear() {
  const existing = await prisma.fiscalYear.findUnique({ where: { year: E2E_YEAR } });
  if (existing) {
    await prisma.fiscalYear.delete({ where: { id: existing.id } });
  }
  return prisma.fiscalYear.create({
    data: {
      year: E2E_YEAR,
      schoolName: "SMA Negeri E2E Testing",
      npsn: "20990001",
      status: "DRAFT",
      fundingSources: {
        create: [
          {
            code: "BOSP_REGULER",
            name: "BOSP Reguler",
            paguTahap1: 50_000_000,
            paguTahap2: 50_000_000,
          },
        ],
      },
    },
    include: { fundingSources: true },
  });
}

export async function cleanupE2eFiscalYear() {
  await prisma.fiscalYear.deleteMany({ where: { year: E2E_YEAR } });
  await prisma.$disconnect();
}

export const test = base.extend<{
  operatorPage: Page;
  bendaharaPage: Page;
  kepsekPage: Page;
}>({
  operatorPage: async ({ browser, baseURL }, use) => {
    const storageState = await ensureAuthState("operator", baseURL!);
    const ctx = await browser.newContext({ storageState });
    const page = await ctx.newPage();
    await use(page);
    await ctx.close();
  },
  bendaharaPage: async ({ browser, baseURL }, use) => {
    const storageState = await ensureAuthState("bendahara", baseURL!);
    const ctx = await browser.newContext({ storageState });
    const page = await ctx.newPage();
    await use(page);
    await ctx.close();
  },
  kepsekPage: async ({ browser, baseURL }, use) => {
    const storageState = await ensureAuthState("kepsek", baseURL!);
    const ctx = await browser.newContext({ storageState });
    const page = await ctx.newPage();
    await use(page);
    await ctx.close();
  },
});

export { expect };
