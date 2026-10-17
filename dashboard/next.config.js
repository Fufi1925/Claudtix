/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: "standalone",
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
    return privatePages.map((source) => ({
      source,
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    }));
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
