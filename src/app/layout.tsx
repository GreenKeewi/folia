import type { Metadata } from "next";
import { Inter, Instrument_Serif, Lora } from "next/font/google";
import "./globals.css";
import { metadataSiteUrl } from "@/lib/auth/routes";
import { HashSessionHandler } from "@/components/auth/hash-session-handler";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

const lora = Lora({
  variable: "--font-lora",
  subsets: ["latin"],
});

const SITE_URL = metadataSiteUrl();
const DESCRIPTION =
  "Folia turns what you say into notes worth keeping — clean structure, math, diagrams, and to-dos, straight from your voice. Currently in private beta.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Folia — You talk. Folia writes.",
    template: "%s — Folia",
  },
  description: DESCRIPTION,
  applicationName: "Folia",
  keywords: [
    "voice notes",
    "AI note taking",
    "speech to text",
    "lecture notes app",
    "meeting notes",
    "voice to text",
    "structured notes",
  ],
  authors: [{ name: "Folia" }],
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
  icons: {
    icon: "/favicon.ico",
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "Folia",
    title: "Folia — You talk. Folia writes.",
    description: DESCRIPTION,
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "Folia — You talk. Folia writes.",
    description: DESCRIPTION,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${instrumentSerif.variable} ${lora.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <HashSessionHandler />
        {children}
      </body>
    </html>
  );
}
