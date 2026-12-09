import { createConfiguredApp } from "./runtime.js";

async function main() {
  const app = await createConfiguredApp();
  const host =
    (process.env.SERVER_MODE || "local") === "local"
      ? "127.0.0.1"
      : process.env.HOST || "0.0.0.0";
  await app.listen({ port: Number(process.env.PORT || 8787), host });
  console.log(
    `Impulse Inspect backend listening on ${host}:${process.env.PORT || 8787}`,
  );
}
main().catch(() => {
  console.error(
    "Backend failed to start. Check server-only environment configuration.",
  );
  process.exitCode = 1;
});
