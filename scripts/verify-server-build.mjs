import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// Vercel transpiles shared source independently of tsconfig.server.json. A .ts
// runtime specifier can pass a rewritten local build yet fail after deployment.
assert.doesNotMatch(
  readFileSync(new URL("../src/domain.ts", import.meta.url), "utf8"),
  /from\s+["'][^"']+\.ts["']/,
  "Shared domain runtime imports must survive Vercel transpilation",
);
// Exercise emitted Node ES modules, rather than tsx/Vite's extension resolver.
// Fake credentials intentionally never contact an external service.
process.env.VERCEL = "1";
process.env.SERVER_MODE = "supabase";
process.env.SUPABASE_URL = "https://synthetic-test.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "synthetic-not-a-credential";
process.env.AI_ALLOW_PAID_PROCESSING = "false";
const { createConfiguredApp } =
  await import("../.server-build/server/runtime.js");
const app = await createConfiguredApp();
try {
  assert.equal(
    (await app.inject({ method: "GET", url: "/health" })).statusCode,
    200,
  );
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url: "/process",
        payload: {
          organisationId: "00000000-0000-4000-8000-000000000001",
          inspectionId: "00000000-0000-4000-8000-000000000002",
        },
      })
    ).statusCode,
    401,
  );
  await import("../.server-build/api/index.js");
  console.log(
    "PASS emitted Node ES module imports, health and unauthenticated rejection; no external requests",
  );
} finally {
  await app.close();
}
