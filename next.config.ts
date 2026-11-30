import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(__dirname),
  serverExternalPackages: [
    "@electric-sql/pglite",
    "ffmpeg-static",
    "tesseract.js",
    "exceljs",
    "pg",
  ],
};

export default nextConfig;
