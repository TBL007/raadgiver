import { SkipLink } from "@digdir/designsystemet-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Rådgivertime – Rådgivning for studenter",
    template: "%s – Rådgivertime",
  },
  description:
    "Bestill tid hos en rådgiver uten å logge inn. Du får bekreftelse på e-post og kan endre eller avbestille timen med en personlig lenke.",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="nb" data-color-scheme="light">
      <body>
        <SkipLink href="#main-content">Hopp til hovedinnhold</SkipLink>
        <Header />
        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
