import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RKAS SMA Multi-User — Penyusunan & Persetujuan RKAS 1 Tahun",
  description:
    "Aplikasi web multi-user untuk penyusunan, verifikasi, dan persetujuan RKAS SMA semua sumber dana siap salin ke ARKAS 4.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
