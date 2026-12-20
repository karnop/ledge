"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/Sidebar";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  if (pathname === "/login") {
    return <main className="min-h-screen">{children}</main>;
  }

  return (
    <>
      <Sidebar />
      <main className="min-h-screen lg:pl-60 print:pl-0">
        <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 lg:px-10 print:max-w-none print:p-0">
          {children}
        </div>
      </main>
    </>
  );
}
