import type { Metadata } from "next";
import "./globals.css";
import "./refined.css";
import "./race.css";

export const metadata: Metadata = {
  title: "APEX Formula — Grand Prix Racing",
  description: "Lights out. All in. Six Formula challengers, three Grand Prix venues, and a championship to win.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
