import { createHash } from "node:crypto";
import { z } from "zod";
import {
  emptyUsage,
  UsageSchema,
  validateSuggestion,
  type Inspection,
  type Observation,
  type Usage,
} from "../src/domain";
import type { Settings } from "./config";
import { ProcessingError, type Store } from "./store";
import {
  ProviderFailure,
  type AIProvider,
  type AudioInput,
  type PhotoInput,
} from "./providers";
export interface PreparedEvidence {
  photos: PhotoInput[];
  audio: AudioInput[];
}
const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export function budgetUpperBound(
  o: Observation,
  photos: number,
  s: Settings,
): number {
  // UTF-8 bytes conservatively bound text tokens; add schema/prompt/response framing.
  // Low-detail images use a conservative 4,000 tokens each. No tool calls or retries.
  const inputBound =
    Buffer.byteLength(
      JSON.stringify({
        text: o.text,
        area: o.area,
        room: o.room,
        asset: o.asset,
      }),
    ) +
    8192 +
    photos * 4000;
  return s.provider === "mock"
    ? 0
    : (inputBound * s.inputUsdPerMillion +
        s.maxOutputTokens * s.outputUsdPerMillion) /
        1e6;
}
export class Processor {
  constructor(
    private store: Store,
    private providerFor: (s: Settings) => AIProvider,
  ) {}
  private async run<T>(
    key: string,
    i: Inspection,
    upper: number,
    call: () => Promise<{ value: unknown; usage: Usage }>,
    validate: (v: unknown) => T,
  ) {
    const reservation = await this.store.reserve(
      key,
      i.organisationId,
      i.id,
      upper,
    );
    if (reservation.cached) {
      if (reservation.job.state === "succeeded")
        return {
          value: reservation.job.result as T,
          usage: reservation.job.usage,
          cached: true,
        };
      throw new ProcessingError(
        reservation.job.state,
        reservation.job.error ||
          "Request already reserved; retry cannot create another provider call.",
      );
    }
    let usage = emptyUsage();
    try {
      const result = await call();
      const validUsage = UsageSchema.safeParse(result.usage);
      if (!validUsage.success)
        throw new ProviderFailure(
          "Provider usage is invalid.",
          emptyUsage(),
          true,
        );
      usage = validUsage.data;
      const value = validate(result.value);
      await this.store.settle(key, "succeeded", value, usage);
      return { value, usage, cached: false };
    } catch (error) {
      if (error instanceof ProviderFailure) usage = error.usage;
      const uncertain = error instanceof ProviderFailure && error.uncertain;
      await this.store.settle(
        key,
        uncertain ? "uncertain" : "failed",
        null,
        usage,
        uncertain
          ? "Provider outcome unknown; reconcile before any retry."
          : "Processing failed; no automatic retry.",
      );
      throw new ProcessingError(
        uncertain ? "uncertain" : "processing_failed",
        uncertain
          ? "Provider outcome unknown. Reservation retained; automatic retry blocked."
          : "Processing failed. Review usage before requesting a new generation.",
        502,
      );
    }
  }
  async observation(i: Inspection, o: Observation, evidence: PreparedEvidence) {
    const settings = await this.store.settings(i.organisationId);
    if (i.status === "capturing")
      throw new ProcessingError(
        "unfinished",
        "Finish the inspection before requesting processing.",
      );
    const photos = i.observations
      .flatMap((x) => x.evidence)
      .filter((e) => e.kind === "photo").length;
    const seconds = i.observations
      .flatMap((x) => x.evidence)
      .reduce((sum, e) => sum + e.durationSeconds, 0);
    if (
      photos > settings.maxPhotosPerInspection ||
      seconds > settings.maxAudioSecondsPerInspection
    )
      throw new ProcessingError(
        "media_limit",
        "Inspection media allowance exceeded.",
        429,
      );
    const provider = this.providerFor(settings);
    const configKey = {
      provider: settings.provider,
      model: settings.model,
      transcriptionModel: settings.transcriptionModel,
      input: settings.inputUsdPerMillion,
      output: settings.outputUsdPerMillion,
      audio: settings.audioUsdPerMinute,
      maxOutput: settings.maxOutputTokens,
      schema: 1,
      prompt: 1,
    };
    const transcripts: string[] = [];
    const jobs: { usage: Usage; cached: boolean }[] = [];
    for (const audio of evidence.audio) {
      // Audio key excludes generation, so individual finding regeneration never retranscribes unchanged speech.
      const key = digest({
        org: i.organisationId,
        inspection: i.id,
        type: "transcribe",
        model: settings.transcriptionModel,
        provider: settings.provider,
        sha: createHash("sha256").update(audio.bytes).digest("hex"),
        evidence: audio.id,
      });
      const r = await this.run(
        key,
        i,
        settings.provider === "mock"
          ? 0
          : (Math.ceil(audio.seconds + 1) / 60) * settings.audioUsdPerMinute,
        () => provider.transcribe(audio, settings),
        (v) =>
          z
            .object({ text: z.string().max(12000) })
            .strict()
            .parse(v),
      );
      transcripts.push(r.value.text);
      jobs.push(r);
    }
    const key = digest({
      org: i.organisationId,
      inspection: i.id,
      observation: o.id,
      generation: o.generation,
      configKey,
      text: o.text,
      labels: [o.area, o.room, o.asset],
      template: i.template,
      evidence: o.evidence.map((e) => [
        e.id,
        e.sha256,
        e.aiPath,
        e.originalPath,
      ]),
      photos: evidence.photos.map((p) => [p.id, digest(p.dataUrl)]),
    });
    const r = await this.run(
      key,
      i,
      budgetUpperBound(o, evidence.photos.length, settings),
      () => provider.analyse(o, evidence.photos, settings),
      (v) => validateSuggestion(v, o),
    );
    jobs.push(r);
    return {
      observationId: o.id,
      suggestion: r.value,
      transcript: transcripts.join("\n"),
      cached: jobs.every((j) => j.cached),
      usage: jobs.reduce(
        (sum, j) => ({
          inputTokens: sum.inputTokens + j.usage.inputTokens,
          outputTokens: sum.outputTokens + j.usage.outputTokens,
          audioSeconds: sum.audioSeconds + j.usage.audioSeconds,
          estimatedUsd: sum.estimatedUsd + j.usage.estimatedUsd,
        }),
        emptyUsage(),
      ),
    };
  }
}
