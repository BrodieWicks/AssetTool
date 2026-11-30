import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { newInspection, newObservation } from "../../src/domain";
import { savedRecord } from "../../src/storage.types";

for (const estimateFails of [false, true]) {
  test(`processing without AbortSignal.timeout: ${estimateFails ? "estimate failure is recoverable" : "paid confirmation remains explicit"}`, async ({
    page,
    context,
  }) => {
    const uid = randomUUID(),
      org = randomUUID();
    const user = {
      id: uid,
      aud: "authenticated",
      role: "authenticated",
      email: "synthetic@example.invalid",
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    };
    const token = [
      Buffer.from('{"alg":"HS256"}').toString("base64url"),
      Buffer.from(
        JSON.stringify({ sub: uid, exp: Math.floor(Date.now() / 1000) + 3600 }),
      ).toString("base64url"),
      "synthetic",
    ].join(".");
    const inspection = newInspection(randomUUID(), org);
    inspection.site = "Runtime regression fixture";
    inspection.status = "finished";
    const observation = newObservation(randomUUID());
    observation.text = "Synthetic inspector note, preserved after failure.";
    inspection.observations = [observation];
    let document = inspection,
      revision = 0,
      estimates = 0,
      processes = 0;
    await page.addInitScript(() => {
      Object.defineProperty(AbortSignal, "timeout", {
        value: undefined,
        configurable: true,
      });
    });
    await context.route("https://synthetic.supabase.co/**", async (route) => {
      const request = route.request(),
        url = new URL(request.url()),
        path = url.pathname;
      let body: unknown;
      if (path.endsWith("/token"))
        body = {
          access_token: token,
          refresh_token: "synthetic",
          token_type: "bearer",
          expires_in: 3600,
          user,
        };
      else if (path.endsWith("/user")) body = user;
      else if (path.endsWith("/organisation_members"))
        body = request.headers().accept?.includes("vnd.pgrst.object")
          ? { organisation_id: org, role: "admin" }
          : [{ organisation_id: org, role: "admin" }];
      else if (
        path.endsWith("/inspection_templates") ||
        path.endsWith("/evidence")
      )
        body = [];
      else if (path.endsWith("/inspections"))
        body = revision ? [{ document, revision }] : [];
      else if (path.endsWith("/rpc/save_inspection")) {
        const data = request.postDataJSON();
        expect(data.p_expected_revision).toBe(revision);
        document = data.p_document;
        body = ++revision;
      } else throw Error(`Unexpected synthetic auth route: ${path}`);
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    });
    await context.route("https://synthetic-api.invalid/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/estimate") {
        estimates++;
        if (estimateFails) return route.abort("failed");
        return route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({
            provider: "openai",
            model: "synthetic-test-model",
            estimatedUsd: 0.0176,
            newOperations: 4,
            cachedOperations: 0,
            organisationRemainingUsd: 2,
            inspectionRemainingUsd: 0.25,
            fingerprint: "synthetic-fingerprint",
            firstPaidTestApproved: true,
            paidProcessingEnabled: true,
          }),
        });
      }
      if (path === "/process") {
        processes++;
        expect(route.request().postDataJSON().quoteFingerprint).toBe(
          "synthetic-fingerprint",
        );
        return route.abort("failed");
      }
      throw Error(`Unexpected synthetic API route: ${path}`);
    });
    await page.goto("/");
    await page.evaluate(
      async ({ scope, record }) => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const r = indexedDB.open(scope, 2);
          r.onupgradeneeded = () => {
            r.result.createObjectStore("records", { keyPath: "id" });
            r.result.createObjectStore("capture_intents", { keyPath: "id" });
          };
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        });
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction("records", "readwrite");
          tx.objectStore("records").put({
            id: record.document.id,
            value: record,
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        db.close();
      },
      { scope: `impulse-${uid}-${org}`, record: savedRecord(inspection) },
    );
    await page.getByLabel("Email", { exact: true }).fill(user.email);
    await page
      .getByLabel("Password", { exact: true })
      .fill("synthetic-test-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page
      .getByRole("button", {
        name: "Open Runtime regression fixture",
        exact: true,
      })
      .click();
    await page
      .getByRole("button", { name: "Request AI processing", exact: true })
      .click();
    if (estimateFails) {
      await expect(
        page.getByText(/Processing failed while requesting a cost estimate/),
      ).toBeVisible();
      expect(processes).toBe(0);
      await expect(page.getByText("Review processing expenditure")).toHaveCount(
        0,
      );
    } else {
      await expect(
        page.getByText("Review processing expenditure"),
      ).toBeVisible();
      await expect(
        page.getByText(/Conservative maximum estimate: USD 0.0176/),
      ).toBeVisible();
      expect(processes).toBe(0);
      await page
        .getByRole("button", { name: "Confirm paid processing", exact: true })
        .click();
      await expect(
        page.getByText(/Processing failed while requesting AI processing/),
      ).toBeVisible();
      expect(processes).toBe(1);
    }
    expect(estimates).toBe(1);
    expect(document.observations[0]!.text).toBe(observation.text);
    expect(document.observations[0]!.suggestion).toBeNull();
    await page.reload();
    // Sessions are memory-only on web; reload still retains the local record.
    const retained = await page.evaluate(
      async ({ scope, id }) => {
        const db = await new Promise<IDBDatabase>((resolve) => {
          const r = indexedDB.open(scope);
          r.onsuccess = () => resolve(r.result);
        });
        const record = await new Promise<any>((resolve) => {
          const r = db.transaction("records").objectStore("records").get(id);
          r.onsuccess = () => resolve(r.result);
        });
        db.close();
        return record.value.document;
      },
      { scope: `impulse-${uid}-${org}`, id: inspection.id },
    );
    expect(retained.observations).toEqual(inspection.observations);
    expect(estimates).toBe(1);
    expect(processes).toBe(estimateFails ? 0 : 1);
  });
}
