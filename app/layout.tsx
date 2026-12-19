import type { Metadata, Viewport } from "next";
import { Inter, Patrick_Hand, Dancing_Script } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { AlumniDataProvider } from "@/components/AlumniDataProvider";
import { ToastProvider } from "@/components/ToastProvider";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import TeacherSecurityModal from "@/components/TeacherSecurityModal";
import ChristmasSnow from "@/components/ChristmasSnow";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "vietnamese"],
  display: "swap",
  weight: ["400", "500", "600", "700", "800", "900"],
});

const patrickHand = Patrick_Hand({
  variable: "--font-patrick-hand",
  subsets: ["latin", "vietnamese"],
  display: "swap",
  weight: ["400"],
});

const dancingScript = Dancing_Script({
  variable: "--font-dancing-script",
  subsets: ["latin", "vietnamese"],
  display: "swap",
  weight: ["600", "700"],
});

export const viewport: Viewport = {
  themeColor: "#003B5C",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL("https://tcdn4.top"),
  title: {
    default: "TCDN4 Alumni Hub | Cổng Kết Nối Cựu Sinh Viên K33 UEH",
    template: "%s | TCDN4 K33 UEH",
  },
  description:
    "Cổng kết nối cựu sinh viên TCDN4 - K33 Đại học Kinh Tế TP.HCM (UEH) — TC10, TC11, TC12. Lưu giữ Sổ kỷ yếu họp mặt 15 năm, góc kỷ niệm, danh bạ toàn khóa và sổ lưu bút gắn kết lâu dài.",
  keywords: [
    "TCDN4",
    "TCDN4 K33",
    "K33 UEH",
    "Đại học Kinh tế TP.HCM",
    "Cựu sinh viên UEH",
    "Hội ngộ 15 năm",
    "TCDN4 Alumni Hub",
    "Tài chính doanh nghiệp UEH",
    "TC10",
    "TC11",
    "TC12",
  ],
  authors: [{ name: "Ban Liên Lạc Cựu Sinh Viên TCDN4 K33 UEH" }],
  creator: "Ban Liên Lạc TCDN4 K33 UEH",
  publisher: "TCDN4 Alumni Hub",
  manifest: "/manifest.json",
  icons: {
    icon: "/favicon.png",
    shortcut: "/favicon.png",
    apple: "/favicon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "TCDN4 Hub",
  },
  openGraph: {
    type: "website",
    locale: "vi_VN",
    url: "https://tcdn4.top",
    siteName: "TCDN4 Alumni Hub - K33 UEH",
    title: "TCDN4 Alumni Hub | Cổng Kết Nối Cựu Sinh Viên K33 UEH",
    description:
      "“Rồi chúng ta sẽ bay xa... sẽ hạnh phúc...” — Cổng kết nối & Sổ kỷ yếu 15 năm cựu sinh viên TCDN4 - K33 UEH (TC10 • TC11 • TC12).",
    images: [
      {
        url: "/images/reunion-15y-hero.jpg",
        width: 1024,
        height: 682,
        alt: "TCDN4 Alumni Hub - Hội ngộ 15 Năm K33 UEH",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "TCDN4 Alumni Hub | Cổng Kết Nối Cựu Sinh Viên K33 UEH",
    description:
      "Cổng kết nối & Sổ kỷ yếu 15 năm cựu sinh viên TCDN4 - K33 UEH (TC10 • TC11 • TC12).",
    images: ["/images/reunion-15y-hero.jpg"],
  },
  verification: {
    google: "wRuQrnY9qMCDcDLefupZXxBG4VTd8Q0f2MSam9GTysY",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      className={`${inter.variable} ${patrickHand.variable} ${dancingScript.variable} h-full antialiased`}
    >
      <head>
        <link
          rel="preconnect"
          href="https://tijbvigtbmecwgoacdlu.supabase.co"
          crossOrigin="anonymous"
        />
        <link rel="dns-prefetch" href="https://lh3.googleusercontent.com" />
      </head>
      <body className={`${inter.className} font-sans flex min-h-full flex-col pb-16 md:pb-0`}>
        <ToastProvider>
          <AlumniDataProvider>
            <AuthProvider>
              <Navbar />
              <main className="flex-1">{children}</main>
              <Footer />
              {/* Hiệu ứng tuyết rơi Giáng sinh nhẹ mượt kèm nút Hide Snow */}
              <ChristmasSnow />
              {/* Lớp bảo vệ vui vẻ: Xác thực đúng thầy giáo K33 */}
              <TeacherSecurityModal />
              {/* Thanh menu định hướng phong cách App ở chân trang trên Mobile */}
              <MobileBottomNav />
            </AuthProvider>
          </AlumniDataProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
