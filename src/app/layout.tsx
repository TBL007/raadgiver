import type { Metadata } from "next";
import { Roboto, Roboto_Slab } from "next/font/google";
import type { ReactNode } from "react";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { PrototypeBanner } from "@/components/PrototypeBanner";
import { assertProductionEnv } from "@/lib/env";
import { SCHOOL_NAME } from "@/lib/site";
import "./globals.css";

const roboto = Roboto({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-roboto",
  display: "swap",
});

const robotoSlab = Roboto_Slab({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-roboto-slab",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: `${SCHOOL_NAME} – Rådgivning og rådgivertime`,
    template: `%s – ${SCHOOL_NAME}`,
  },
  description:
    "Bestill tid hos en rådgiver ved Hamar katedralskole uten å logge inn. Få hjelp med studievalg, karriere, praksis og trivsel, og finn nyttige ressurser.",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  assertProductionEnv();

  return (
    <html
      lang="nb"
      data-color-scheme="light"
      className={`${roboto.variable} ${robotoSlab.variable}`}
    >
      <body>
        <PrototypeBanner />
        <Header />
        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
