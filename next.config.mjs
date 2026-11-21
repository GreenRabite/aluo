import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

/** @type {import('next').NextConfig} */
const productionConfig = {
  output: "export",
  distDir: "./dist",
};

export default function nextConfig(phase) {
  // Keep the dev cache separate from production build and static export files.
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    return { distDir: ".next-dev" };
  }

  return productionConfig;
}
