import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Committed — Signal over noise",
  description: "Turn meaningful GitHub progress into thoughtful build-in-public updates.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
