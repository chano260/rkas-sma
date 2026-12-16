"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ROLE_LABELS, type UserRole } from "@/lib/rkas-rules";

interface AppShellProps {
  user: {
    name: string;
    username: string;
    role: UserRole;
  };
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: "grid" },
  { href: "/pagu", label: "Pagu & Dana", icon: "wallet" },
  { href: "/rkas", label: "Kertas Kerja", icon: "sheet" },
  { href: "/kalkulator", label: "Kalkulator Pajak", icon: "calc" },
  { href: "/export", label: "Cetak & Export", icon: "printer" },
] as const;

function NavIcon({ name, active }: { name: (typeof NAV_ITEMS)[number]["icon"]; active?: boolean }) {
  const stroke = active ? "currentColor" : "currentColor";
  switch (name) {
    case "grid":
      return (
        <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "wallet":
      return (
        <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5" />
          <circle cx="16.5" cy="13" r="1" fill="currentColor" />
        </svg>
      );
    case "sheet":
      return (
        <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
          <path d="M8 13h8" />
          <path d="M8 17h5" />
        </svg>
      );
    case "calc":
      return (
        <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="4" y="2" width="16" height="20" rx="2" />
          <line x1="8" y1="6" x2="16" y2="6" />
          <line x1="8" y1="11" x2="8.01" y2="11" />
          <line x1="12" y1="11" x2="12.01" y2="11" />
          <line x1="16" y1="11" x2="16.01" y2="11" />
          <line x1="8" y1="15" x2="8.01" y2="15" />
          <line x1="12" y1="15" x2="12.01" y2="15" />
          <line x1="16" y1="15" x2="16.01" y2="15" />
          <line x1="8" y1="19" x2="16" y2="19" />
        </svg>
      );
    case "printer":
      return (
        <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9V2h12v7" />
          <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
          <rect x="6" y="14" width="12" height="8" rx="1" />
        </svg>
      );
  }
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const initials = user.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  const currentNav = NAV_ITEMS.find((i) => i.href === pathname) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex bg-[#F3F5FA] text-[#1A1D2B] print:block print:min-h-0 print:bg-white">
      {/* Desktop Dual-Rail Academic Royal-Blue Sidebar */}
      <aside
        aria-label="Navigasi samping"
        className="no-print hidden lg:flex fixed inset-y-0 left-0 z-30 w-64 select-none shadow-[4px_0_24px_-8px_rgba(45,60,142,0.28)]"
      >
        {/* Left Cornflower Icon Rail */}
        <div className="w-14 bg-[#556CE8] flex flex-col items-center py-6 text-white/85 shrink-0">
          <Link
            href="/"
            aria-label="Beranda RKAS SMA"
            className="mb-8 flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white font-bold text-sm hover:bg-white/25 transition"
          >
            RK
          </Link>
          <div className="flex flex-col items-center gap-2 w-full">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  aria-label={item.label}
                  className={`flex h-11 w-10 items-center justify-center rounded-xl transition duration-200 ${
                    active ? "bg-white/25 text-white shadow-sm" : "text-white/75 hover:bg-white/15 hover:text-white"
                  }`}
                >
                  <NavIcon name={item.icon} active={active} />
                </Link>
              );
            })}
          </div>
        </div>

        {/* Main Deep Navy Menu Panel */}
        <div className="flex-1 bg-[#2D3C8E] flex flex-col justify-between py-6 text-white">
          <div>
            <div className="px-5 mb-8 flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-white">RKAS</span>
              <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[11px] font-semibold text-blue-100">
                SMA
              </span>
            </div>

            <nav aria-label="Navigasi utama" className="pl-3 space-y-1.5">
              {NAV_ITEMS.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center h-11 px-4 text-sm rounded-l-full transition-all duration-200 ${
                      active
                        ? "bg-[#F3F5FA] text-[#2D3C8E] font-semibold shadow-sm"
                        : "text-blue-100/85 font-medium hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="px-5 pt-4 border-t border-white/10">
            <button
              data-testid="logout-btn"
              onClick={handleLogout}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-blue-100 hover:bg-white/10 hover:text-white transition"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#1A1D2B]/45 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi"
            className="relative z-10 flex w-72 max-w-[82vw] flex-col justify-between bg-[#2D3C8E] text-white p-5 shadow-2xl animate-scale-in"
          >
            <div>
              <div className="flex items-center justify-between pb-5 border-b border-white/15">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#556CE8] font-bold text-xs">
                    RK
                  </span>
                  <span className="text-base font-bold">RKAS SMA</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/20"
                >
                  Tutup
                </button>
              </div>

              <nav className="mt-4 space-y-1.5">
                {NAV_ITEMS.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition ${
                        active
                          ? "bg-[#F3F5FA] text-[#2D3C8E] font-semibold"
                          : "text-blue-100 hover:bg-white/10"
                      }`}
                    >
                      <NavIcon name={item.icon} active={active} />
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="border-t border-white/15 pt-4">
              <div className="mb-3 text-xs text-blue-100/80">
                <div className="font-semibold text-white">{user.name}</div>
                <div>{ROLE_LABELS[user.role]}</div>
              </div>
              <button
                onClick={handleLogout}
                className="w-full rounded-xl bg-white/10 px-3 py-2.5 text-sm font-semibold text-white hover:bg-white/20 transition"
              >
                Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col lg:pl-64 print:pl-0">
        {/* Clean Light Topbar */}
        <header className="no-print sticky top-0 z-20 bg-[#F3F5FA]/90 backdrop-blur-sm border-b border-[#E5EAF4]/80">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Buka menu navigasi"
                aria-expanded={drawerOpen}
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-[#E5EAF4] text-[#2D3C8E] shadow-xs hover:bg-[#E4E9F7]/50 transition"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <line x1="4" y1="7" x2="20" y2="7" />
                  <line x1="4" y1="12" x2="20" y2="12" />
                  <line x1="4" y1="17" x2="20" y2="17" />
                </svg>
              </button>

              <div className="min-w-0">
                <div className="text-xs font-medium text-[#646C84] hidden sm:block">
                  Sistem RKAS 1 Tahun · Multi-Sumber Dana
                </div>
                <div className="text-sm sm:text-base font-bold text-[#1A1D2B] truncate">
                  {currentNav.label}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span className="hidden sm:inline-flex items-center rounded-full bg-[#E4E9F7] px-3 py-1 text-xs font-semibold text-[#2D3C8E]">
                {ROLE_LABELS[user.role]}
              </span>

              <div className="flex items-center gap-2.5 rounded-full bg-white border border-[#E5EAF4] py-1 pl-1.5 pr-3 shadow-xs">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#556CE8] text-xs font-bold text-white">
                  {initials || "U"}
                </span>
                <span className="text-xs sm:text-sm font-semibold text-[#1A1D2B] max-w-[120px] truncate">
                  {user.name}
                </span>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-6 min-w-0 print:max-w-none print:p-0 print:m-0">
          {children}
        </main>
      </div>
    </div>
  );
}
