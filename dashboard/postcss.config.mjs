/** @type {import('postcss-load-config').Config} */
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const config = {
  plugins: {
    tailwindcss: {},
    [require.resolve("./postcss/desktop-motion.cjs")]: {},
    [require.resolve("./postcss/light-theme.cjs")]: {},
  },
};

export default config;
