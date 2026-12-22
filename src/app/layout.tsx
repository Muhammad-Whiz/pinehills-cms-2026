import type { Metadata, Viewport } from "next";
import { Lato, IBM_Plex_Serif, Pinyon_Script } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const lato = Lato({ subsets: ["latin"], weight: ["300", "400", "700", "900"], variable: "--font-lato", display: "swap" });
const plex = IBM_Plex_Serif({ subsets: ["latin"], weight: ["300", "400", "500", "600", "700"], variable: "--font-plex", display: "swap" });
const pinyon = Pinyon_Script({ subsets: ["latin"], weight: "400", variable: "--font-pinyon", display: "swap" });

export const metadata: Metadata = {
  title: "Pine Hills CMS 2026 — Campus Management",
  description:
    "All-in-one campus management for Pine Hills Institute of Nursing and Allied Health Sciences, Abbottabad. Students, staff, attendance, exams with generative AI, fees, LMS, communication and campus operations.",
  icons: { icon: "/pinehills-logo.png" },
};

export const viewport: Viewport = {
  themeColor: "#0b3d2e",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning data-scroll-behavior="smooth" className={`${lato.variable} ${plex.variable} ${pinyon.variable}`}>
      <body className="min-h-screen bg-background font-sans">
        <ThemeProvider attribute="class" defaultTheme="light" disableTransitionOnChange>
          {children}
          <Toaster position="top-center" richColors />
        </ThemeProvider>
      </body>
    </html>
  );
}
