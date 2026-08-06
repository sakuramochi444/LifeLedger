import vinext from "vinext";
import { defineConfig } from "vite";
import { resolve } from "node:path";
import { sites } from "./build/sites-vite-plugin";

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";

// Resource bindings come from wrangler.jsonc. Re-declaring them here makes
// Vinext merge duplicate bindings into dist/server/wrangler.json on deploy.
const workerEntryConfig = {
  main: "./worker/index.ts",
};

export default defineConfig(async () => {
  const isE2E = process.env.LIFELEDGER_E2E === "true";
  // Keep Wrangler and Miniflare state project-local. These are non-secret tool
  // settings; application environment belongs in ignored `.env*` files.
  process.env.WRANGLER_WRITE_LOGS ??= "false";
  process.env.WRANGLER_LOG_PATH ??= ".wrangler/logs";
  process.env.MINIFLARE_REGISTRY_PATH ??= ".wrangler/registry";

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const cloudflarePlugin = isE2E
    ? []
    : [
        (await import("@cloudflare/vite-plugin")).cloudflare({
          viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
          config: workerEntryConfig,
          persistState: true,
        }),
      ];

  return {
    resolve: isE2E ? { alias: { "cloudflare:workers": resolve("tests/cloudflare-workers-stub.ts") } } : undefined,
    server: isCodexSeatbeltSandbox
      ? { watch: { useFsEvents: false, usePolling: true } }
      : undefined,
    plugins: [
      vinext(),
      sites(),
      ...cloudflarePlugin,
    ],
  };
});
