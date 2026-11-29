import type { IncomingMessage, ServerResponse } from "node:http";
import { createConfiguredApp } from "../server/runtime.js";

// A warm function reuses Fastify and the Supabase client. No listener, filesystem
// writes, local demo authentication or process-local accounting in this deployment.
let application: ReturnType<typeof createConfiguredApp> | undefined;
export default async function handler(
  request: IncomingMessage,
  response: ServerResponse,
) {
  try {
    if (process.env.SERVER_MODE !== "supabase")
      throw new Error("Cloud mode requires Supabase.");
    const app = await (application ??= createConfiguredApp().catch((error) => {
      application = undefined;
      throw error;
    }));
    await app.ready();
    await new Promise<void>((resolve) => {
      response.once("finish", resolve);
      response.once("close", resolve);
      app.server.emit("request", request, response);
    });
  } catch {
    response.statusCode = 503;
    response.setHeader("Content-Type", "application/json");
    response.end(
      JSON.stringify({
        error: "backend_unavailable",
        message: "Backend configuration is incomplete.",
      }),
    );
  }
}
