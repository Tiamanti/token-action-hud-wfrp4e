import { defineConfig } from "vitest/config"

// Real Foundry server and client on a simulated DOM. See tests/README.md.
export default defineConfig({
    test: {
        include: ["tests/**/*.test.mjs"],
        globalSetup: ["./tests/global-setup.mjs"],
        testTimeout: 30_000,
        hookTimeout: 60_000,
        silent: "passed-only",

        // Tests share one world and one Foundry client, so they run in a single process, one at a time.
        pool: "forks",
        poolOptions: { forks: { singleFork: true } },
        isolate: false,

        // Node must load the framework natively: it evaluates Foundry's own scripts in the global scope.
        server: { deps: { external: [/foundryvtt-test-framework/] } },
    },
})
