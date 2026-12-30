import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const petImagePattern = (() => {
  if (!supabaseUrl) return [];
  try {
    const url = new URL(supabaseUrl);
    if (url.protocol !== "https:") return [];
    return [new URL("/storage/v1/object/public/pet-media/**", url.origin)];
  } catch {
    return [];
  }
})();

const nextConfig: NextConfig = {
  images: {
    remotePatterns: petImagePattern,
  },
  experimental: {
    // Allow larger request bodies for file uploads (default is 10MB)
    proxyClientMaxBodySize: "60mb",
  },
};

export default nextConfig;
