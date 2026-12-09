import { expect, test } from "@playwright/test";
test("synthetic capture → explicit mock processing → inspector review → PDF export and persistence", async ({
  page,
  context,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const processingRequests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/process") || r.url().includes("api.openai.com"))
      processingRequests.push(r.url());
  });
  await context.addInitScript(() => {
    window.print = () => {};
  });
  await page.goto("/");
  await expect(page.getByText("Every detail. Captured.")).toBeVisible();
  if (testInfo.project.name === "desktop")
    await page.screenshot({
      path: "docs/screenshots/workspace.png",
      fullPage: true,
    });
  await page
    .getByRole("button", { name: "Try a synthetic inspection ↗" })
    .click();
  await expect(page.getByLabel("Customer", { exact: true })).toHaveValue(
    "Synthetic customer",
  );
  await page
    .getByRole("button", { name: "01 · Pump P-01", exact: true })
    .click();
  await expect(
    page.getByText("SYNTHETIC EVIDENCE", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Save & Return", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Finish inspection", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Generate mock draft · $0", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Generate mock draft · $0", exact: true })
    .click();
  await expect(
    page.getByText("AI SUGGESTION · UNVERIFIED", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Use inspector text", exact: true })
    .click();
  await page
    .getByLabel("Inspector-verified finding · manually editable")
    .fill("Synthetic inspector-verified finding. No measurements taken.");
  await page
    .getByRole("button", { name: "Approve finding", exact: true })
    .click();
  await expect(
    page.getByText("INSPECTOR VERIFIED", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Mark report reviewed", exact: true })
    .click();
  await context.setOffline(true);
  const downloadEvent = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export editable Word", exact: true })
    .click();
  const word = await downloadEvent;
  expect(word.suggestedFilename()).toBe("inspection-report.docx");
  expect(await word.failure()).toBeNull();
  await context.setOffline(false);
  const popupEvent = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Export branded PDF ↗" }).click();
  const popup = await popupEvent;
  await expect(
    popup
      .getByText(
        "Synthetic inspector-verified finding. No measurements taken.",
        { exact: true },
      )
      .last(),
  ).toBeVisible();
  await expect(
    popup.getByText("SYNTHETIC EXAMPLE", { exact: false }),
  ).toBeVisible();
  await popup.close();
  expect(processingRequests).toHaveLength(0);
  await expect(
    page.getByText("All changes saved on this device", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Open Demo facility · Brisbane" })
    .click();
  const reportNav = page.getByRole(
    testInfo.project.name === "desktop" ? "tab" : "button",
    { name: "Report review", exact: true },
  );
  await reportNav.click();
  await expect(
    page.getByLabel("Inspector-verified finding · manually editable"),
  ).toHaveValue("Synthetic inspector-verified finding. No measurements taken.");
  expect(errors).toEqual([]);
});
test("offline text capture saves without processing; labels persist between observations", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "＋ New inspection", exact: true })
    .click();
  await context.setOffline(true);
  await page
    .getByLabel("Customer", { exact: true })
    .fill("Offline synthetic customer");
  await page.getByLabel("Site / address").fill("Offline test site");
  await page
    .getByRole("button", { name: "＋ Add observation", exact: true })
    .click();
  await page.getByLabel("Area · persists until changed").fill("Area A");
  await page.getByLabel("Asset", { exact: true }).fill("Asset 1");
  await page
    .getByLabel("Inspector observation · optional")
    .fill("A manually captured observation.");
  await page
    .getByRole("button", { name: "Save & Next Observation", exact: true })
    .click();
  await expect(page.getByLabel("Area · persists until changed")).toHaveValue(
    "Area A",
  );
  await expect(page.getByLabel("Asset", { exact: true })).toHaveValue("");
  await expect(
    page.getByText("All changes saved on this device", { exact: true }),
  ).toBeVisible();
  await context.setOffline(false);
  await page.reload();
  await page.getByRole("button", { name: "Open Offline test site" }).click();
  await expect(page.getByLabel("Customer", { exact: true })).toHaveValue(
    "Offline synthetic customer",
  );
});
test("administrator reads and saves limits through the local backend", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page
    .getByRole(testInfo.project.name === "desktop" ? "tab" : "button", {
      name: "AI expenditure",
      exact: true,
    })
    .click();
  await expect(
    page.getByText("Models & allowances", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Per-inspection spending limit (USD)").fill("0.20");
  await page
    .getByRole("button", { name: "Save configuration", exact: true })
    .click();
  await expect(
    page.getByLabel("Per-inspection spending limit (USD)"),
  ).toHaveValue("0.2");
});
test("browser camera retains an original and resized copy with reported location accuracy", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["camera", "geolocation", "microphone"]);
  await context.setGeolocation({
    latitude: -27.4698,
    longitude: 153.0251,
    accuracy: 8,
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "＋ New inspection", exact: true })
    .click();
  await page
    .getByRole("button", { name: "＋ Add observation", exact: true })
    .click();
  await page
    .getByRole("button", { name: "◎ Take photograph", exact: true })
    .click();
  // Permission is pre-granted above. Its initial async read may briefly render
  // Allow camera, so wait for the granted state instead of clicking a disappearing control.
  const take = page.getByRole("button", {
    name: "Take photograph",
    exact: true,
  });
  await expect(take).toBeEnabled();
  await expect(page.locator("video")).toBeVisible();
  // Wait for the video frame, rather than a fixed timer.
  await page.waitForFunction(() => {
    const v = document.querySelector("video");
    return v && v.readyState >= 2;
  });
  await take.click();
  await expect(take).toBeEnabled();
  await page.getByRole("button", { name: "Close camera", exact: true }).click();
  await expect(
    page.getByRole("img", { name: "Captured inspection evidence" }),
  ).toBeVisible();
  await expect(
    page.getByText(/-27.46980, 153.02510 · device accuracy ±8 m/),
  ).toBeVisible();
});
