import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Allow OAuth avatars (Google, LINE) and Supabase Storage public assets
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "profile.line-scdn.net",
      },
    ],
  },
};

export default nextConfig;
