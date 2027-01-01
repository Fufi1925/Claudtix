const brandAssets = require("./lib/brand-asset-manifest.json");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
require("./scripts/vercel-preflight.cjs").validate(process.env);
const assetRoutes = Object.entries(brandAssets).map(([filename, asset]) => {
  const digest = createHash("sha256").update(fs.readFileSync(path.join(__dirname, "public", filename))).digest("hex").slice(0, 16);
  if (digest !== asset.hash) throw new Error(`Update brand-asset-manifest.json after changing ${filename}`);
  return { source: `/brand-assets/${asset.hash}/${asset.slug}`, destination: `/${encodeURIComponent(filename)}` };
});
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: "standalone",
  // Bound build-time workers on small builders; runtime stays intact.
  experimental: { cpus: 2 },
  async redirects() {
    const aliases = {
      "/imprint": ["/impressum", "/legal-notice"],
      "/privacy": ["/datenschutz", "/datenschutzerklaerung", "/privacy-policy"],
      "/terms": ["/nutzungsbedingungen", "/agb", "/tos", "/terms-of-service"],
      "/cookies": ["/cookie-richtlinie", "/cookie-policy"],
      "/legal": ["/rechtliches"],
    };
    const german = ["/impressum", "/datenschutz", "/datenschutzerklaerung", "/nutzungsbedingungen", "/agb", "/cookie-richtlinie", "/rechtliches"];
    return Object.entries(aliases).flatMap(([destination, sources]) => sources.map((source) => ({
      source, destination: german.includes(source) ? `${destination}?lang=de` : destination, permanent: true,
    })));
  },
  async rewrites() {
    // Louckup keeps its own OAuth/session implementation on Python. Next.js
    // never recreates a persistent Python worker in a serverless function.
    const backend = process.env.VERCEL === "1" ? new URL(process.env.API_BASE_URL).origin : null;
    // Image addresses in links that were shared before the artwork became files.
    const formerPreviews = [
      { source: "/link-preview/:slug/image", destination: "/link-previews/:slug.png" },
      { source: "/premium/opengraph-image", destination: "/link-previews/premium.png" },
    ];
    return [...assetRoutes, ...formerPreviews, ...(backend && !process.env.BACKEND_TLS_CA_CERT ? [
      { source: "/louckup", destination: `${backend}/louckup/` },
      { source: "/louckup/:path*", destination: `${backend}/louckup/:path*` },
    ] : [])];
  },
  webpack(config) {
    // Disposable constrained verification environments can avoid a large disk cache.
    if (process.env.CLOUDTIX_DISABLE_BUILD_CACHE === "1") config.cache = false;
    // Theme compiler changes affect every CSS module, including unchanged tabs.
    // Register them in the persistent cache, not only in newly compiled styles.
    if (config.cache && typeof config.cache === "object") {
      config.cache.buildDependencies = {
        ...config.cache.buildDependencies,
        cloudtixTheme: [require.resolve("./postcss/light-theme.cjs"), require.resolve("./postcss/desktop-motion.cjs"), require.resolve("./postcss.config.mjs")],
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
      "/werkstatt-bcedc61df7462a209fa6",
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
