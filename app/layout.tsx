import type { Metadata } from "next";
import "./globals.css";
import "./refined.css";
import "./race.css";
import "./race-polish.css";
import "./finish.css";

export const metadata: Metadata = {
  title: "APEX Formula — Grand Prix Racing",
  description: "Lights out. All in. Twenty-car grids, 24 Grand Prix destinations, and a championship to win.",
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
