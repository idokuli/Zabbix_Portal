import type { NextConfig } from "next";

// Old URLs (?tab= style and the pre-rename paths) forward to the current path-based ones so
// bookmarks, shared links and anything outside this repo keep working. Not permanent (307) so a
// browser never caches a redirect we might still change. Other query params (e.g. ?host=) pass through.
const tabRedirect = (source: string, destination: string) => ({
  source,
  has: [{ type: "query" as const, key: "tab", value: "(?<tab>.+)" }],
  destination,
  permanent: false,
});

const metricsTabs: Record<string, string> = {
  problems: "/problems",
  notifications: "/monitoring/notifications",
  "item-graphs": "/monitoring/item-graphs",
  "alert-rules": "/alerts/rules",
  history: "/monitoring/problem-history",
  "latest-data": "/monitoring/latest-data",
};

const nextConfig: NextConfig = {
  async redirects() {
    return [
      ...Object.entries(metricsTabs).map(([tab, destination]) => ({
        source: "/metrics",
        has: [{ type: "query" as const, key: "tab", value: tab }],
        destination,
        permanent: false,
      })),
      { source: "/metrics", destination: "/problems", permanent: false },
      { source: "/users", destination: "/portal-users", permanent: false },
      // Recent items was folded into Items ("Newest first" sort).
      {
        source: "/dashboard",
        has: [{ type: "query" as const, key: "tab", value: "recent-items" }],
        destination: "/items",
        permanent: false,
      },
      tabRedirect("/dashboard", "/dashboard/:tab"),
      tabRedirect("/data-collection", "/data-collection/:tab"),
      // Action Log was merged into Notifications (same Zabbix alert data, one page).
      { source: "/reports/action-log", destination: "/reports/notifications", permanent: false },
      tabRedirect("/reports", "/reports/:tab"),
      tabRedirect("/administration", "/administration/:tab"),
      // Business Services was removed; old links land on the overview instead of a 404.
      { source: "/services/:path*", destination: "/", permanent: false },
      tabRedirect("/users-management", "/zabbix-access/:tab"),
      tabRedirect("/alerts-management", "/alerts/actions/:tab"),
      { source: "/users-management", destination: "/zabbix-access", permanent: false },
      { source: "/alerts-management", destination: "/alerts/actions", permanent: false },
    ];
  },
  output: "standalone",
  serverExternalPackages: ["dotenv"],
  // Lets browser DevTools (and offline decoding of a copied error stack) resolve
  // minified production stack traces back to real source locations — without this,
  // a crash reported from a production build is nearly undebuggable from the trace
  // alone (chunk-relative file:line:col with no function names).
  productionBrowserSourceMaps: true,

  // TypeScript 7's compiler (tsgo) doesn't expose the old Program/LanguageService
  // API Next's built-in type-checker calls directly — this tells Next to shell out
  // to the `tsc` CLI instead, which TS7 does support.
  experimental: {
    useTypeScriptCli: true,
  },

  // Next 16 runs Turbopack by default. An empty object is a valid, explicit
  // "Turbopack needs no special configuration here" — without it, Next errors out
  // because a `webpack` key is present but no `turbopack` one, assuming the webpack
  // config was meant to be migrated and was forgotten.
  turbopack: {},

  // Only consulted when building with `next build --webpack`. Turbopack resolves
  // hammerjs correctly on its own (verified: the Turbopack build prerenders every
  // chart page without this alias), but the workaround is kept so the webpack
  // fallback keeps working rather than silently regressing.
  webpack: (config, { isServer }) => {
    if (isServer) {
      // hammerjs (required by chartjs-plugin-zoom) accesses `window` at module
      // evaluation time and crashes during Next.js server-side prerendering.
      // Resolve it to an empty module on the server; the real library loads only
      // in the browser where `window` exists.
      config.resolve.alias = {
        ...config.resolve.alias,
        hammerjs: false,
      };
    }
    return config;
  },
};

export default nextConfig;
