import type { NextConfig } from "next";
import { UPLOAD_BODY_LIMIT } from "./src/lib/files/limits";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1"],
  experimental: {
    serverActions: {
      bodySizeLimit: UPLOAD_BODY_LIMIT,
    },
    middlewareClientMaxBodySize: UPLOAD_BODY_LIMIT,
  },
};

export default nextConfig;
