import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "YearWise — honest, evidence-backed year in review",
  description: "A GenAI assistant that turns your notes, calendar and CSVs into an honest year-in-review, a plan for next year and a privacy-safe shareable story.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-amber-300 focus:px-3 focus:py-2 focus:text-slate-950">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
