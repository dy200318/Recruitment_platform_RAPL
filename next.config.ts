import type { NextConfig } from "next";

const dataSource =
  process.env.NEXT_PUBLIC_DATA_SOURCE ?? process.env.DATA_SOURCE ?? "mock";
const isStaticExport = dataSource !== "supabase";

const nextConfig: NextConfig = {
  ...(isStaticExport ? { output: "export" } : {}),
  env: {
    NEXT_PUBLIC_DATA_SOURCE: dataSource,
    NEXT_PUBLIC_SUPABASE_URL:
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
      process.env.SUPABASE_ANON_KEY ??
      "",
  },
  images: {
    unoptimized: true,
  },
  trailingSlash: true,
};

export default nextConfig;
