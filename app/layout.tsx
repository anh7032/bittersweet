import type { Metadata } from "next";
import { Be_Vietnam_Pro, Playball } from "next/font/google";
import { preconnect } from "react-dom";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const playball = Playball({
  variable: "--font-playball",
  weight: "400",
  subsets: ["vietnamese", "latin"],
  display: "swap",
});

const beVietnamPro = Be_Vietnam_Pro({
  variable: "--font-be-vietnam-pro",
  weight: ["400", "500", "700"],
  subsets: ["vietnamese", "latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Bittersweet — Tiệm nhạc cụ",
    template: "%s | Bittersweet",
  },
  description:
    "Buồn vui gì cũng thành nhạc. Tiệm nhạc cụ online: guitar, phím, trống, violin, kèn sáo, nhạc cụ dân tộc và phụ kiện.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // Ảnh sản phẩm nằm ở Supabase: mở kết nối sớm để ảnh đầu trang hiện nhanh hơn.
  const imageHost = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (imageHost) preconnect(imageHost);

  return (
    <html lang="vi" className={`${playball.variable} ${beVietnamPro.variable}`}>
      <body>
        <a href="#noi-dung" className="skip-link">
          Chuyển đến nội dung chính
        </a>
        <SiteHeader />
        <main id="noi-dung">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
