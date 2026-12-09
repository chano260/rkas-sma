"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ROLE_LABELS, type UserRole } from "@/lib/rkas-rules";

interface NavbarProps {
  user: {
    name: string;
    username: string;
    role: UserRole;
  };
}

const NAV_ITEMS = [
  { href: "/", label: "Dashboard" },
  { href: "/pagu", label: "Pagu & Sumber Dana" },
  { href: "/rkas", label: "Kertas Kerja RKAS" },
  { href: "/export", label: "Cetak & Export" },
];

export function Navbar({ user }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="no-print border-b border-slate-200 bg-white sticky top-0 z-30">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-6">
          <Link href="/" className="font-bold text-slate-900 text-lg tracking-tight">
            RKAS <span className="text-blue-700">SMA</span>
          </Link>
          <nav className="flex flex-wrap items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? "bg-blue-50 text-blue-700 font-semibold border-b-2 border-blue-700 rounded-b-none"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right leading-tight">
            <div className="text-sm font-semibold text-slate-900">{user.name}</div>
            <div className="text-xs text-blue-700 font-medium">{ROLE_LABELS[user.role]}</div>
          </div>
          <button
            data-testid="logout-btn"
            onClick={handleLogout}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Keluar
          </button>
        </div>
      </div>
    </header>
  );
}
