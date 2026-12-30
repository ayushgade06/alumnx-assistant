import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Alumnx AI Labs Assistant",
  description: "Ask about Alumnx AI Labs programs and find jobs that fit your resume.",
};

export const viewport: Viewport = { themeColor: "#008069", interactiveWidget: "resizes-content" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
