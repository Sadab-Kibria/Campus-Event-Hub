import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Campus Event & Ticketing Hub | RUET CSE 3206",
  description:
    "Full-stack campus event discovery, dynamic pricing ticket booking, notifications, and analytics platform for RUET.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
