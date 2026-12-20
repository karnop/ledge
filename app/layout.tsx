import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "Dhan Sanchay — Society Ledger",
  description:
    "Minimalist bookkeeping and management portal for a Thrift & Credit Cooperative Society.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body
        suppressHydrationWarning
        className="min-h-full bg-background text-foreground"
      >
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
