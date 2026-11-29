import Fastify from "fastify";
import cors from "@fastify/cors";
import { z } from "zod";
import { inspectionSchema, type Inspection } from "../src/domain";
import { settingsSchema } from "./config";
import { Processor, type PreparedEvidence } from "./processing";
import { ProcessingError, type Store } from "./store";
export interface Identity {
  organisationId: string;
  userId: string;
  role: "admin" | "inspector" | "viewer";
}
export interface AppDependencies {
  store: Store;
  processor: Processor;
  authenticate: (token: string, org: string) => Promise<Identity>;
  loadInspection: (id: string, identity: Identity) => Promise<Inspection>;
  prepare: (
    i: Inspection,
    observationId: string,
    includePhotos: boolean,
  ) => Promise<PreparedEvidence>;
}
export async function createApp(d: AppDependencies) {
  const app = Fastify({ bodyLimit: 1024 * 1024, logger: false });
  await app.register(cors, {
    origin: process.env.ALLOWED_ORIGIN || "http://localhost:8081",
    methods: ["GET", "POST", "PUT"],
  });
  app.setErrorHandler((error: Error, _request, reply) => {
    if (error instanceof ProcessingError)
      return reply
        .status(error.status)
        .send({ error: error.code, message: error.message });
    if (error instanceof z.ZodError)
      return reply
        .status(400)
        .send({
          error: "invalid_request",
          message: "Invalid request or inspection data.",
        });
    return reply
      .status(500)
      .send({
        error: "internal_error",
        message:
          "Request failed. Check backend logs without exposing inspection content.",
      });
  });
  const identity = async (
    headers: Record<string, any>,
    org: string,
    admin = false,
  ) => {
    const token = headers.authorization?.replace(/^Bearer /, "");
    if (!token)
      throw new ProcessingError("unauthenticated", "Sign in first.", 401);
    const id = await d.authenticate(token, org);
    if (
      id.organisationId !== org ||
      id.role === "viewer" ||
      (admin && id.role !== "admin")
    )
      throw new ProcessingError(
        "forbidden",
        "Insufficient organisation permissions.",
        403,
      );
    return id;
  };
  app.get("/health", async () => ({
    status: "ok",
    service: "impulse-inspect",
  }));
  app.post("/process", async (request) => {
    const body = z
      .object({
        organisationId: z.uuid(),
        inspectionId: z.uuid(),
        observationId: z.uuid().optional(),
      })
      .strict()
      .parse(request.body);
    const id = await identity(request.headers, body.organisationId);
    const inspection = inspectionSchema.parse(
      await d.loadInspection(body.inspectionId, id),
    );
    if (inspection.organisationId !== id.organisationId)
      throw new ProcessingError("forbidden", "Inspection not accessible.", 403);
    if (inspection.status === "capturing")
      throw new ProcessingError(
        "unfinished",
        "Finish and synchronise the inspection first.",
        400,
      );
    const settings = await d.store.settings(id.organisationId);
    if (
      inspection.observations
        .flatMap((o) => o.evidence)
        .filter((e) => e.kind === "photo").length >
      settings.maxPhotosPerInspection
    )
      throw new ProcessingError(
        "media_limit",
        "Inspection photograph allowance exceeded.",
        429,
      );
    if (
      settings.provider !== "mock" &&
      inspection.observations.some((o) => o.evidence.some((e) => e.synthetic))
    )
      throw new ProcessingError(
        "synthetic_evidence",
        "Synthetic evidence stubs require mock processing.",
        400,
      );
    const observations = inspection.observations.filter(
      (o) => !body.observationId || o.id === body.observationId,
    );
    if (!observations.length)
      throw new ProcessingError(
        "not_found",
        "No observations to process.",
        404,
      );
    // Prepare ALL evidence first so total audio limits use server-measured durations.
    const prepared = new Map<string, PreparedEvidence>();
    for (const o of inspection.observations)
      prepared.set(
        o.id,
        await d.prepare(
          inspection,
          o.id,
          !body.observationId || o.id === body.observationId,
        ),
      );
    const results = [];
    for (const o of observations) {
      try {
        results.push(
          await d.processor.observation(inspection, o, prepared.get(o.id)!),
        );
      } catch (error) {
        // Preserve successful cached work if a later observation fails.
        if (error instanceof ProcessingError)
          return {
            results,
            failure: { error: error.code, message: error.message },
          };
        throw error;
      }
    }
    return { results };
  });
  app.get("/admin/:organisationId/usage", async (request) => {
    const { organisationId } = z
      .object({ organisationId: z.uuid() })
      .parse(request.params);
    await identity(request.headers, organisationId, true);
    const jobs = await d.store.usage(organisationId);
    return { jobs, settings: await d.store.settings(organisationId) };
  });
  app.put("/admin/:organisationId/settings", async (request) => {
    const { organisationId } = z
      .object({ organisationId: z.uuid() })
      .parse(request.params);
    await identity(request.headers, organisationId, true);
    await d.store.setSettings(
      organisationId,
      settingsSchema.parse(request.body),
    );
    return { saved: true };
  });
  return app;
}
