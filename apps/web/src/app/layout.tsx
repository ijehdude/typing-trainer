import type { Metadata, Viewport } from "next";
import { National_Park, Red_Hat_Mono } from "next/font/google";
import { Chrome } from "@/components/chrome";
import { BRAND } from "@/lib/brand";
import { PREPAINT } from "@/lib/prepaint";
import "./globals.css";

/** Close kin of the lettering engraved on keycaps. */
const park = National_Park({ variable: "--font-park", subsets: ["latin"], adjustFontFallback: false });
const type = Red_Hat_Mono({ variable: "--font-type", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: BRAND, template: `%s · ${BRAND}` },
  description:
    "Learn to type faster by building your own keyboard. Every key starts as a bare switch and earns its cap from your measured speed and accuracy.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="pine"
      suppressHydrationWarning // the script below sets data-theme before paint
      className={`${park.variable} ${type.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREPAINT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <Chrome />
        {children}
      </body>
    </html>
  );
}
