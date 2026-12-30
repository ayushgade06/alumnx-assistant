import type { Metadata, Viewport } from "next";

export const metadata: Metadata = { title: "Agent Analytics | Alumnx AI Labs", robots: { index: false } };
export const viewport: Viewport = { themeColor: "#3b1789" };

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-ax-page text-ax-ink">{children}</div>;
}
