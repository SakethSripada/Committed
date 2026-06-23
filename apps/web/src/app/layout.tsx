import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Committed",
  description: "Analyze Git changes and prepare social posts.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
