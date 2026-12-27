import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@typing-trainer/engine", "@typing-trainer/content"],
  redirects() {
    return [{ source: "/dashboard", destination: "/progress", permanent: true }];
  },
};

export default nextConfig;
