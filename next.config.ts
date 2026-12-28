import type { NextConfig } from "next";

const isStaticExport = process.env.DATA_SOURCE !== "supabase";

const nextConfig: NextConfig = {
  ...(isStaticExport ? { output: "export" } : {}),
  images: {
    unoptimized: true,
  },
  trailingSlash: true,
};

export default nextConfig;
