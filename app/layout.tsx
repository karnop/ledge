import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import { connectDB } from "@/lib/mongodb";
import { getOrCreateSettings } from "@/models/Settings";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  let societyName = "Dhan Sanchay TCCS";
  try {
    if (process.env.MONGODB_URI) {
      await connectDB();
      const settings = await getOrCreateSettings();
      if (settings.societyName?.trim()) {
        societyName = settings.societyName.trim();
      }
    }
  } catch {
    // Fallback cleanly during static build or offline startup
  }

  return {
    title: societyName,
    description: `Bookkeeping and management portal for ${societyName}.`,
  };
}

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
