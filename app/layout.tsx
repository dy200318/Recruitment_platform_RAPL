import type { Metadata } from "next";
import "./globals.css";
import { DemoStoreProvider } from "@/lib/store/demo-store";
import { AppShell } from "@/components/shell/app-shell";

export const metadata: Metadata = {
  title: "Right Advisors — Recruitment Platform (Prototype)",
  description:
    "Stage A clickable demo of the Right Advisors Recruitment Platform.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans">
        <DemoStoreProvider>
          <AppShell>{children}</AppShell>
        </DemoStoreProvider>
      </body>
    </html>
  );
}
