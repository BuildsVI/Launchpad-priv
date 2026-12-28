import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Bg } from "@/components/Nav";

export const metadata: Metadata = { title: "Launchpad", description: "Private studio: from idea to live token." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet" />
      </head>
      <body>
        <Bg />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
