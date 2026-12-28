import { defineConfig } from "wxt";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "node:path";
import pkg from "./package.json";
export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  hooks: {
    "build:publicAssets"(wxt, files) {
      files.push({
        absoluteSrc: resolve(wxt.config.root, "LICENSE"),
        relativeDest: "LICENSE.txt",
      });
    },
  },
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: ({ mode, browser }) => ({
    name: "Rewards Stock Monitor",
    author: pkg.author,
    homepage_url: pkg.homepage,
    description:
      "Never miss a restock. Watch Microsoft Rewards items and get alerts when they return.",
    permissions: [
      "storage",
      "alarms",
      "notifications",
      ...(browser === "edge" ? [] : ["scripting", "webRequest"]),
    ],
    host_permissions: ["https://rewards.bing.com/*"],
    optional_host_permissions: ["https://api.telegram.org/*"],
    options_ui: { page: "dashboard.html", open_in_tab: true },
    ...(mode === "production"
      ? {
          content_security_policy: {
            extension_pages:
              "default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-src 'none'; connect-src 'self' https://api.telegram.org https://rewards.bing.com; img-src 'self' https://bing.com; style-src 'self'",
          },
        }
      : {}),
  }),
});
