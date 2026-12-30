import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicMediaPatterns = (() => {
  if (!supabaseUrl) return [];
  try {
    const url = new URL(supabaseUrl);
    if (url.protocol !== "https:") return [];
    return ["pet-media", "archive-media", "blog-media", "project-media"].map((bucket) =>
      new URL(`/storage/v1/object/public/${bucket}/**`, url.origin),
    );
  } catch {
    return [];
  }
})();

const nextConfig: NextConfig = {
  images: {
    remotePatterns: publicMediaPatterns,
    maximumRedirects: 0,
  },
  experimental: {
    // Allow larger request bodies for file uploads (default is 10MB)
    proxyClientMaxBodySize: "60mb",
  },
};

export default nextConfig;
