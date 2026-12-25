import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Đủ cho một file 4 MB cộng phần multipart, vẫn dưới giới hạn 4,5 MB của Vercel.
    serverActions: {
      bodySizeLimit: "4350kb",
    },
  },
};

export default nextConfig;
