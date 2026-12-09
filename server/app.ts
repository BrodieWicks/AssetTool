import Fastify from "fastify";
import cors from "@fastify/cors";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { inspectionSchema, type Inspection } from "../src/domain.js";
import { settingsSchema } from "./config.js";
import {
  Processor,
  processingPlan,
  type PreparedEvidence,
} from "./processing.js";
import { ProcessingError, type Store } from "./store.js";
import {
  developmentPolicy,
  enforcePolicy,
  requireFirstPaidTestApproval,
  requestDeadline,
  type ProcessingPolicy,
} from "./policy.js";
export interface Identity {
  organisationId: string;
  userId: string;
  role: "admin" | "inspector" | "viewer";
}
export interface AppDependencies {
  store: Store;
  processor: Processor;
  policy?: ProcessingPolicy;
  readiness?: () => Promise<void>;
  openAIKeyConfigured?: () => boolean;
  providerCheck?: (
    settings: import("./config.js").Settings,
  ) => Promise<unknown>;
  authenticate: (token: string, org: string) => Promise<Identity>;
  loadInspection: (id: string, identity: Identity) => Promise<Inspection>;
  prepare: (
    i: Inspection,
    observationId: string,
    includePhotos: boolean,
  ) => Promise<PreparedEvidence>;
}
export async function createApp(d: AppDependencies) {
  const policy = d.policy || developmentPolicy;
  const app = Fastify({
    bodyLimit: 1024 * 1024,
    logger: false,
    genReqId: () => randomUUID(),
  });
  app.addHook("onResponse", async (request, reply) => {
    const route = request.routeOptions.url;
    if (
      process.env.SERVER_MODE === "supabase" &&
      (route === "/estimate" || route === "/process")
    )
      console.info(
        "[Impulse Inspect API]",
        JSON.stringify({
          route,
          method: request.method,
          status: reply.statusCode,
          requestId: request.id,
        }),
      );
  });
  await app.register(cors, {
    origin: (process.env.ALLOWED_ORIGIN || "http://localhost:8081")
      .split(",")
      .map((origin: string) => origin.trim())
      .filter(Boolean),
    methods: ["GET", "POST", "PUT"],
  });
  app.setErrorHandler((error: Error, _request, reply) => {
    if (error instanceof ProcessingError)
      return reply
        .status(error.status)
        .send({ error: error.code, message: error.message });
    if (error instanceof z.ZodError)
      return reply.status(400).send({
        error: "invalid_request",
        message: "Invalid request or inspection data.",
      });
    return reply.status(500).send({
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
  app.get("/ready", async (_request, reply) => {
    reply.header("Cache-Control", "no-store");
    try {
      if (!d.readiness) throw new Error("Readiness is not configured.");
      await d.readiness();
      return {
        status: "ready",
        service: "impulse-inspect",
        ai: {
          openAIKeyConfigured: d.openAIKeyConfigured?.() === true,
          liveProcessingEnabled: policy.paidProcessingEnabled,
          firstPaidTestApproved: policy.firstPaidTestApproved,
          limits: policy.ceilings,
        },
      };
    } catch {
      return reply.status(503).send({
        error: "backend_unavailable",
        message: "Backend connectivity check failed.",
      });
    }
  });
  const requestSchema = z
    .object({
      organisationId: z.uuid(),
      inspectionId: z.uuid(),
      observationId: z.uuid().optional(),
      quoteFingerprint: z.string().optional(),
    })
    .strict();
  const loadPrepared = async (
    body: z.infer<typeof requestSchema>,
    id: Identity,
    checkDeadline: () => void,
  ) => {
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
    enforcePolicy(settings, policy);
    // Every recording needs its own transcription operation. Bound the number
    // of retained audio buffers before any downloads (duration alone is insufficient).
    if (
      inspection.observations
        .flatMap((o) => o.evidence)
        .filter((e) => e.kind === "audio").length >
      settings.maxOperationsPerInspection
    )
      throw new ProcessingError(
        "media_limit",
        "Inspection recording count exceeds the processing allowance.",
        429,
      );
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
    for (const o of inspection.observations) {
      checkDeadline();
      prepared.set(
        o.id,
        await d.prepare(
          inspection,
          o.id,
          !body.observationId || o.id === body.observationId,
        ),
      );
    }

    const audioSeconds = inspection.observations
      .flatMap((o) => o.evidence)
      .filter((e) => e.kind === "audio")
      .reduce((n, e) => n + e.durationSeconds, 0);
    if (audioSeconds > settings.maxAudioSecondsPerInspection)
      throw new ProcessingError(
        "media_limit",
        "Inspection audio duration allowance exceeded.",
        429,
      );
    const fingerprint = createHash("sha256")
      .update(
        JSON.stringify({
          inspection,
          settings,
          target: body.observationId || null,
        }),
      )
      .digest("hex");
    return { inspection, settings, observations, prepared, fingerprint };
  };
  app.post("/estimate", async (request) => {
    const checkDeadline = requestDeadline();
    const body = requestSchema.parse(request.body);
    const id = await identity(request.headers, body.organisationId);
    const { inspection, settings, observations, prepared, fingerprint } =
      await loadPrepared(body, id, checkDeadline);
    const jobs = await d.store.usage(id.organisationId);
    const existing = new Map(jobs.map((j) => [j.key, j]));
    const plans = observations.flatMap((o) => {
      const plan = processingPlan(
        inspection,
        o,
        prepared.get(o.id)!,
        settings,
        jobs,
      );
      return [...plan.audio, plan.analysis];
    });
    const fresh = plans.filter((p) => !existing.has(p.key));
    const estimatedUsd = fresh.reduce((n, p) => n + p.upper, 0);
    const liability = (j: (typeof jobs)[number]) =>
      ["running", "uncertain"].includes(j.state)
        ? Math.max(j.reservedUsd, j.usage.estimatedUsd)
        : j.usage.estimatedUsd;
    const inspectionJobs = jobs.filter((j) => j.inspectionId === inspection.id);
    const blocked =
      inspectionJobs.some((j) => ["running", "uncertain"].includes(j.state)) ||
      plans.some((p) => {
        const j = existing.get(p.key);
        return j && j.state !== "succeeded";
      });
    return {
      fingerprint,
      provider: settings.provider,
      paidProcessingEnabled: policy.paidProcessingEnabled,
      firstPaidTestApproved: policy.firstPaidTestApproved,
      model: settings.model,
      transcriptionModel: settings.transcriptionModel,
      currency: "USD",
      estimatedUsd,
      newOperations: fresh.length,
      cachedOperations: plans.length - fresh.length,
      blocked,
      limits: settings,
      organisationRemainingUsd: Math.max(
        0,
        settings.organisationBudgetUsd -
          jobs.reduce((n, j) => n + liability(j), 0),
      ),
      inspectionRemainingUsd: Math.max(
        0,
        settings.inspectionBudgetUsd -
          inspectionJobs.reduce((n, j) => n + liability(j), 0),
      ),
      allowanceExceeded:
        estimatedUsd + inspectionJobs.reduce((n, j) => n + liability(j), 0) >
          settings.inspectionBudgetUsd ||
        estimatedUsd + jobs.reduce((n, j) => n + liability(j), 0) >
          settings.organisationBudgetUsd ||
        inspectionJobs.length + fresh.length >
          settings.maxOperationsPerInspection,
    };
  });
  app.post("/process", async (request) => {
    const checkDeadline = requestDeadline();
    const body = requestSchema.parse(request.body);
    const id = await identity(request.headers, body.organisationId);
    const { inspection, settings, observations, prepared, fingerprint } =
      await loadPrepared(body, id, checkDeadline);
    enforcePolicy(settings, policy, true);
    requireFirstPaidTestApproval(settings, policy);
    if (settings.provider !== "mock" && body.quoteFingerprint !== fingerprint)
      throw new ProcessingError(
        "estimate_required",
        "Review a current cost estimate and explicitly confirm processing.",
        409,
      );
    const results = [];
    for (const o of observations) {
      try {
        results.push(
          await d.processor.observation(
            inspection,
            o,
            prepared.get(o.id)!,
            settings,
            () => checkDeadline(true),
          ),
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
    return { jobs, settings: await d.store.settings(organisationId), policy };
  });
  app.post("/admin/:organisationId/provider-check", async (request) => {
    const { organisationId } = z
      .object({ organisationId: z.uuid() })
      .parse(request.params);
    await identity(request.headers, organisationId, true);
    if (!d.providerCheck)
      throw new ProcessingError(
        "unavailable",
        "Provider diagnostics are unavailable.",
        400,
      );
    const settings = await d.store.settings(organisationId);
    if (settings.provider !== "openai")
      throw new ProcessingError(
        "unavailable",
        "Configure the OpenAI provider first.",
        400,
      );
    return d.providerCheck(settings);
  });
  app.put("/admin/:organisationId/settings", async (request) => {
    const { organisationId } = z
      .object({ organisationId: z.uuid() })
      .parse(request.params);
    await identity(request.headers, organisationId, true);
    const settings = settingsSchema.parse(request.body);
    enforcePolicy(settings, policy, true);
    await d.store.setSettings(organisationId, settings);
    return { saved: true };
  });
  return app;
}
