import type { NextConfig } from "next";

const privateHeaders = [
  { key: "Cache-Control", value: "private, no-store, max-age=0" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Frame-Options", value: "DENY" },
];

const config: NextConfig = {
  async headers() {
    return [
      { source: "/admin/:path*", headers: privateHeaders },
      { source: "/api/analytics/:path*", headers: privateHeaders },
    ];
  },
};
export default config;
