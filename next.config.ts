import type { NextConfig } from "next";

const securityHeaders = [
  // shortcut: chưa giới hạn nguồn script, thêm nonce khi web nhúng script bên ngoài.
  {
    key: "Content-Security-Policy",
    value:
      "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    // Micro chỉ dùng cho trang lên dây, và trình duyệt vẫn hỏi khách trước.
    key: "Permissions-Policy",
    value: "camera=(), microphone=(self), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  experimental: {
    // Đủ cho một file 4 MB cộng phần multipart, vẫn dưới giới hạn 4,5 MB của Vercel.
    serverActions: {
      bodySizeLimit: "4350kb",
    },
  },
};

export default nextConfig;
