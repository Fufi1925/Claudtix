const brandAssets = require("./lib/brand-asset-manifest.json");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const assetRoutes = Object.entries(brandAssets).map(([filename, asset]) => {
  const digest = createHash("sha256").update(fs.readFileSync(path.join(__dirname, "public", filename))).digest("hex").slice(0, 16);
  if (digest !== asset.hash) throw new Error(`Update brand-asset-manifest.json after changing ${filename}`);
  return { source: `/brand-assets/${asset.hash}/${asset.slug}`, destination: `/${encodeURIComponent(filename)}` };
});
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: "standalone",
  // Bound build-time workers on small Railway builders; runtime stays intact.
  experimental: { cpus: 2 },
  async rewrites() { return assetRoutes; },
  webpack(config) {
    // Theme compiler changes affect every CSS module, including unchanged tabs.
    // Register them in the persistent cache, not only in newly compiled styles.
    if (config.cache && typeof config.cache === "object") {
      config.cache.buildDependencies = {
        ...config.cache.buildDependencies,
        cloudtixTheme: [require.resolve("./postcss/light-theme.cjs"), require.resolve("./postcss.config.mjs")],
      };
    }
    return config;
  },
  async headers() {
    // Pages remain crawlable so Google can see noindex. It is not access control.
    const privatePages = [
      "/dashboard/:path*",
      "/konto/:path*",
      "/account/:path*",
      "/auth/:path*",
      "/verify/:path*",
      "/api/:path*",
      "/Tickets/:path*",
      "/team/apply",
      "/ideas/new",
      "/ideas/me",
      "/link-preview/:slug",
      "/wartung",
      "/firewall-blocked",
      "/526etrzeqwgoqfu32qzi",
    ];
    return [...assetRoutes.map(({ source }) => ({ source, headers: [
      { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
    ] })), ...privatePages.map((source) => ({
      source,
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    }))];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn.discordapp.com",
      },
    ],
  },
};

module.exports = nextConfig;
