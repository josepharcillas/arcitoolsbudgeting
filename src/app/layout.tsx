import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "arcitoolsbudget",
  description: "Global, multi-currency personal-finance budgeting with an AI layer.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-neutral-50 text-neutral-900 antialiased">
        <nav className="border-b border-neutral-200 bg-white">
          <div className="mx-auto flex max-w-3xl gap-4 px-6 py-3 text-sm">
            <Link href="/" className="font-medium text-neutral-700 hover:text-neutral-950">
              Entry
            </Link>
            <Link href="/budget" className="font-medium text-neutral-700 hover:text-neutral-950">
              Budget
            </Link>
          </div>
        </nav>
        {children}
      </body>
    </html>
  );
}
