import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { randomUUID, createHash } from "node:crypto";
import { syntheticInspection } from "../../src/synthetic";
import { savedRecord } from "../../src/storage.types";
import { DEMO_ORG, type Inspection } from "../../src/domain";

test("explicit local import preserves source and synchronises photo/audio between two authenticated browser devices", async ({
  page,
  context,
  browser,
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
  const cloud = new Map<string, { document: Inspection; revision: number }>(),
    media = new Map<string, Buffer>();
  async function routes(ctx: BrowserContext) {
    await ctx.route("https://synthetic-api.invalid/**", () => {
      throw Error("Import/sync must not request AI");
    });
    await ctx.route("https://synthetic.supabase.co/**", async (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        path = url.pathname;
      let body: unknown = {};
      let status = 200;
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
        body = req.headers().accept?.includes("vnd.pgrst.object")
          ? { organisation_id: org, role: "admin" }
          : [{ organisation_id: org, role: "admin" }];
      else if (path.endsWith("/inspection_templates")) body = [];
      else if (path.endsWith("/inspections")) {
        const id = url.searchParams.get("id")?.replace("eq.", "");
        body = id
          ? cloud.has(id)
            ? [cloud.get(id)]
            : []
          : [...cloud.values()];
      } else if (path.endsWith("/rpc/save_inspection")) {
        const b = req.postDataJSON(),
          d = b.p_document as Inspection;
        expect(b.p_expected_revision).toBe(cloud.get(d.id)?.revision || 0);
        const revision = b.p_expected_revision + 1;
        cloud.set(d.id, { document: d, revision });
        body = revision;
      } else if (path.endsWith("/evidence")) body = [];
      else if (path.includes("/storage/v1/object/")) {
        const key = path.split("inspection-evidence/")[1]!;
        if (req.method() === "POST") {
          media.set(key, req.postDataBuffer()!);
          body = { Key: key };
        } else {
          await route.fulfill({
            contentType: key.endsWith(".jpg") ? "image/jpeg" : "audio/mp4",
            body: media.get(key)!,
          });
          return;
        }
      } else if (!path.endsWith("/logout")) {
        status = 404;
      }
      await route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    });
  }
  async function login(p: Page) {
    await p.goto("/");
    await p.getByLabel("Email", { exact: true }).fill(user.email);
    await p
      .getByLabel("Password", { exact: true })
      .fill("synthetic-test-password");
    await p.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(
      p.getByRole("button", { name: "Review local mock inspections" }),
    ).toBeEnabled();
  }
  await routes(context);
  await page.goto("/");
  const source = syntheticInspection(randomUUID);
  source.synthetic = false;
  const photo = source.observations[0]!.evidence[0]!;
  const bytes = Buffer.from([255, 216, 1, 2]);
  photo.synthetic = false;
  photo.originalUri = "data:image/jpeg;base64," + bytes.toString("base64");
  photo.sha256 = createHash("sha256").update(bytes).digest("hex");
  source.observations[0]!.evidence.push({
    ...photo,
    id: randomUUID(),
    kind: "audio",
    mimeType: "audio/mp4",
    durationSeconds: 3,
    originalUri: "data:audio/mp4;base64," + bytes.toString("base64"),
  });
  const original = savedRecord(source);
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
    { scope: `impulse-demo-${DEMO_ORG}`, record: original },
  );
  await login(page);
  await page
    .getByRole("button", {
      name: "Inspect local history on this device",
      exact: true,
    })
    .click();
  await expect(page.getByText(/1 local record\(s\)/)).toBeVisible();
  expect(cloud.size).toBe(0);
  await page
    .getByRole("button", { name: "Review local mock inspections" })
    .click();
  await page.getByRole("button", { name: /^Select: Demo facility/ }).click();
  await page
    .getByRole("button", { name: "Copy 1 selected inspection(s)", exact: true })
    .click();
  await expect(
    page.getByText(/1 inspection\(s\) copied; 0 already imported/),
  ).toBeVisible();
  expect(cloud.size).toBe(0);
  await page
    .getByRole("button", { name: "Synchronise queue", exact: true })
    .click();
  await expect(
    page.getByText("Synchronisation complete. No AI processing was requested."),
  ).toBeVisible();
  expect(cloud.size).toBe(1);
  expect(media.size).toBe(2);
  const desktopContext = await browser.newContext({
    baseURL: "http://localhost:8094",
  });
  try {
    await routes(desktopContext);
    const desktop = await desktopContext.newPage();
    await login(desktop);
    await desktop
      .getByRole("button", { name: "Synchronise queue", exact: true })
      .click();
    await expect(
      desktop.getByRole("button", {
        name: "Open Demo facility · Brisbane",
        exact: true,
      }),
    ).toBeVisible();
    await desktop
      .getByRole("button", {
        name: "Open Demo facility · Brisbane",
        exact: true,
      })
      .click();
    await desktop
      .getByLabel("Site / address", { exact: true })
      .fill("Desktop round trip");
    await desktop
      .getByRole("button", { name: "Synchronise inspection", exact: true })
      .click();
    await expect(
      desktop.getByText(
        "Synchronisation complete. No AI processing was requested.",
      ),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Synchronise queue", exact: true })
      .click();
    await expect(
      page.getByRole("button", {
        name: "Open Desktop round trip",
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Review local mock inspections" })
      .click();
    await page.getByRole("button", { name: /^Select: Demo facility/ }).click();
    await page
      .getByRole("button", {
        name: "Copy 1 selected inspection(s)",
        exact: true,
      })
      .click();
    await expect(
      page.getByText(/0 inspection\(s\) copied; 1 already imported/),
    ).toBeVisible();
    expect(cloud.size).toBe(1);
    const retained = await page.evaluate(async (scope) => {
      const db = await new Promise<IDBDatabase>((resolve) => {
        const r = indexedDB.open(scope);
        r.onsuccess = () => resolve(r.result);
      });
      const all = await new Promise<any[]>((resolve) => {
        const r = db.transaction("records").objectStore("records").getAll();
        r.onsuccess = () => resolve(r.result);
      });
      db.close();
      return all.map((r) => r.value);
    }, `impulse-demo-${DEMO_ORG}`);
    expect(retained).toEqual([original]);
  } finally {
    await desktopContext.close();
  }
});
