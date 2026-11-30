import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "HookLab — Compliant Instagram Reel Hook & Skip-Rate Workspace",
  description:
    "Compliant hook research workspace for agencies and pro creators: extract 1-5s hooks, track competitor outliers, and prove hook effectiveness against reels_skip_rate.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#FAF8F5] text-[#18181B] antialiased selection:bg-[#D94E28]/15 selection:text-[#B13917]">
        {children}
      </body>
    </html>
  );
}
