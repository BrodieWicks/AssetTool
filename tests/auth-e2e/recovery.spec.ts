import { expect, test } from "@playwright/test";
const id = "11111111-1111-4111-8111-111111111111";
const user = {
  id,
  aud: "authenticated",
  role: "authenticated",
  email: "synthetic@example.invalid",
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};
const token = [
  Buffer.from(JSON.stringify({ alg: "HS256" })).toString("base64url"),
  Buffer.from(
    JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString("base64url"),
  "synthetic",
].join(".");

test("recovery validates session, changes only password, clears fragment and returns to sign-in", async ({
  page,
}) => {
  const writes: unknown[] = [];
  await page.route("https://synthetic.supabase.co/**", async (route) => {
    const r = route.request();
    if (r.method() === "PUT") writes.push(r.postDataJSON());
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(user),
    });
  });
  await page.route("https://synthetic-api.invalid/**", () => {
    throw new Error("Recovery must not call the app/AI API");
  });
  await page.goto(
    `/#access_token=${token}&refresh_token=synthetic-refresh&expires_in=3600&token_type=bearer&type=recovery`,
  );
  await expect(page.getByLabel("New password", { exact: true })).toBeVisible();
  await expect(page).toHaveURL("http://localhost:8094/");
  await page
    .getByLabel("New password", { exact: true })
    .fill("synthetic-password-only");
  await page.getByLabel("Confirm new password").fill("does-not-match");
  await page
    .getByRole("button", { name: "Update password", exact: true })
    .click();
  await expect(page.getByText("Passwords do not match.")).toBeVisible();
  expect(writes).toHaveLength(0);
  await page.getByLabel("Confirm new password").fill("synthetic-password-only");
  await page
    .getByRole("button", { name: "Update password", exact: true })
    .click();
  await expect(
    page.getByText("Password updated. Sign in with your new password."),
  ).toBeVisible();
  expect(writes).toEqual([
    {
      password: "synthetic-password-only",
      code_challenge: null,
      code_challenge_method: null,
    },
  ]);
  await page
    .getByRole("button", { name: "Return to sign in", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => [localStorage.length, sessionStorage.length]),
  ).toEqual([0, 0]);
});

test("rejected recovery session cannot expose the password form", async ({
  page,
}) => {
  await page.route("https://synthetic.supabase.co/**", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ message: "Invalid JWT", code: "bad_jwt" }),
    }),
  );
  await page.goto(
    `/#access_token=${token}&refresh_token=synthetic-refresh&expires_in=3600&token_type=bearer&type=recovery`,
  );
  await expect(
    page.getByText(/This recovery link is invalid or expired/),
  ).toBeVisible();
  await expect(page.getByLabel("New password", { exact: true })).toHaveCount(0);
  await expect(page).toHaveURL("http://localhost:8094/");
});

test("expired recovery never enables password writes and supports a fresh email", async ({
  page,
}) => {
  let recovery: any;
  await page.route("https://synthetic.supabase.co/**", async (route) => {
    if (route.request().url().includes("/recover"))
      recovery = {
        body: route.request().postDataJSON(),
        url: route.request().url(),
      };
    await route.fulfill({ contentType: "application/json", body: "{}" });
  });
  await page.goto("/#error=access_denied&error_code=otp_expired");
  await expect(
    page.getByText(/This recovery link is invalid or expired/),
  ).toBeVisible();
  await expect(page.getByLabel("New password", { exact: true })).toHaveCount(0);
  await expect(page).toHaveURL("http://localhost:8094/");
  await page
    .getByRole("button", { name: "Cancel and return to sign in" })
    .click();
  await page
    .getByLabel("Email", { exact: true })
    .fill("synthetic@example.invalid");
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await expect(
    page.getByText(/If this account exists, a recovery email has been sent/),
  ).toBeVisible();
  expect(recovery.body.email).toBe("synthetic@example.invalid");
  expect(new URL(recovery.url).searchParams.get("redirect_to")).toBe(
    "http://localhost:8094/",
  );
});
