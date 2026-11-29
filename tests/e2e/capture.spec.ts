import { expect, test } from "@playwright/test";
async function begin(page: any) {
  await page.goto("/");
  await page
    .getByRole("button", { name: "＋ New inspection", exact: true })
    .click();
  await page
    .getByRole("button", { name: "＋ Add observation", exact: true })
    .click();
}
test("continuous offline capture carries labels, prevents empty records, and keeps dock visible with focused text", async ({
  page,
  context,
}) => {
  await begin(page);
  await context.setOffline(true);
  await page.getByLabel("Area · persists until changed").fill("Zone A");
  await page.getByLabel("Room", { exact: true }).fill("Plant room");
  await page
    .getByLabel("Inspector observation · optional")
    .fill("Observed synthetic item.");
  await page
    .getByRole("button", { name: "Save & Next Observation", exact: true })
    .click();
  await expect(page.getByLabel("Area · persists until changed")).toHaveValue(
    "Zone A",
  );
  await expect(page.getByLabel("Room", { exact: true })).toHaveValue(
    "Plant room",
  );
  await expect(page.getByLabel("Inspector observation · optional")).toHaveValue(
    "",
  );
  await page
    .getByRole("button", { name: "Save & Next Observation", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Save & Return", exact: true })
    .click();
  await expect(page.getByTestId("capture-dock")).toContainText(
    "1 observations",
  );
  await page
    .getByLabel("Description · keyboard dictation supported")
    .fill("Long context. ".repeat(250));
  await page.getByLabel("Description · keyboard dictation supported").focus();
  await page.setViewportSize({ width: 393, height: 500 });
  const dock = page.getByTestId("capture-dock");
  await expect(dock).toBeVisible();
  const box = await dock.boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(501);
  await page
    .getByRole("button", { name: "＋ Add observation", exact: true })
    .click();
  await page
    .getByLabel("Inspector observation · optional")
    .fill("Second offline observation.");
  await page
    .getByRole("button", { name: "Save & Return", exact: true })
    .click();
  await context.setOffline(false);
  await page.reload();
  await page.getByRole("button", { name: "Open Untitled inspection" }).click();
  await expect(page.getByTestId("capture-dock")).toContainText(
    "2 observations",
  );
});
test("multiple photographs confirm persistence, preview originals, remove accidents and preserve next observation separation", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["camera", "geolocation"]);
  await context.setGeolocation({ latitude: -27, longitude: 153, accuracy: 8 });
  await begin(page);
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/process") || r.url().includes("api.openai.com"))
      requests.push(r.url());
  });
  await page
    .getByRole("button", { name: "◎ Take photograph", exact: true })
    .click();
  const allow = page.getByRole("button", { name: "Allow camera", exact: true });
  if (await allow.isVisible()) await allow.click();
  await page.waitForFunction(() => {
    const v = document.querySelector("video");
    return v && v.readyState >= 2;
  });
  for (let n = 1; n <= 2; n++) {
    await page
      .getByRole("button", { name: "Take photograph", exact: true })
      .click();
    await expect(
      page.getByText("Photo attached · " + n + " in this session", {
        exact: true,
      }),
    ).toBeVisible();
  }
  await page.getByRole("button", { name: "Close camera", exact: true }).click();
  await expect(page.getByTestId("capture-dock")).toContainText(
    "Photo attached",
  );
  await expect(
    page.getByRole("img", { name: "Captured inspection evidence" }),
  ).toHaveCount(2);
  const note = page.getByLabel("Inspector observation · optional");
  await note.scrollIntoViewIfNeeded();
  await expect(note).toBeInViewport({ ratio: 1 });
  const dockBox = await page.getByTestId("capture-dock").boundingBox();
  const noteBox = await note.boundingBox();
  expect(noteBox!.y + noteBox!.height).toBeLessThanOrEqual(dockBox!.y + 1);
  await page
    .getByRole("button", { name: "Preview photograph", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("img", { name: "Original photograph preview" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Close preview", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Remove photograph", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("img", { name: "Captured inspection evidence" }),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: "Save & Next Observation", exact: true })
    .click();
  await expect(
    page.getByRole("img", { name: "Captured inspection evidence" }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Save & Return", exact: true })
    .click();
  await expect(page.getByTestId("capture-dock")).toContainText(
    "1 observations",
  );
  expect(requests).toEqual([]);
});
test("voice recording shows elapsed state, blocks navigation, attaches multiple notes and supports playback and removal", async ({
  page,
  context,
}, info) => {
  await context.grantPermissions(["microphone"]);
  await begin(page);
  for (let n = 1; n <= 2; n++) {
    await page
      .getByRole("button", { name: "♫ Record voice note", exact: true })
      .click();
    const stop = page.getByRole("button", { name: /■ Stop recording/ });
    await expect(stop).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Save & Return", exact: true }),
    ).toBeDisabled();
    if (info.project.name === "desktop")
      await expect(
        page.getByRole("tab", { name: "Inspections", exact: true }),
      ).toBeDisabled();
    else
      await expect(
        page.getByRole("button", { name: "Inspections", exact: true }),
      ).toHaveCount(0);
    await expect(stop).not.toHaveAccessibleName("■ Stop recording · 0s");
    await stop.click();
    await expect(page.getByTestId("capture-dock")).toContainText(
      "Voice note attached",
    );
    await expect(
      page.getByRole("button", { name: "Play voice note", exact: true }),
    ).toHaveCount(n);
  }
  await page
    .getByRole("button", { name: "Play voice note", exact: true })
    .first()
    .click();
  await page
    .getByRole("button", { name: "Remove voice note", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Play voice note", exact: true }),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: "Save & Return", exact: true })
    .click();
  await expect(page.getByTestId("capture-dock")).toContainText(
    "1 observations",
  );
});

test("capture persists originals offline with pending preparation across restart, then prepares explicitly without AI", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["camera", "geolocation"]);
  await context.setGeolocation({ latitude: -27, longitude: 153, accuracy: 20 });
  await begin(page);
  const paid: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/process") || r.url().includes("api.openai.com"))
      paid.push(r.url());
  });
  await context.setOffline(true);
  await page
    .getByRole("button", { name: "◎ Take photograph", exact: true })
    .click();
  const allow = page.getByRole("button", { name: "Allow camera", exact: true });
  if (await allow.isVisible()) await allow.click();
  await page.waitForFunction(() => {
    const v = document.querySelector("video");
    return v && v.readyState >= 2;
  });
  await page
    .getByRole("button", { name: "Take photograph", exact: true })
    .click();
  await expect(
    page.getByText("Photo attached · 1 in this session", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close camera", exact: true }).click();
  await expect(page.getByTestId("capture-dock")).toContainText(
    "preparation pending",
  );
  await page
    .getByRole("button", { name: "Save & Return", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Finish inspection", exact: true })
    .click();
  await context.setOffline(false);
  await page.reload();
  await page.getByRole("button", { name: "Open Untitled inspection" }).click();
  await page
    .getByRole("button", { name: "01 · Observation", exact: true })
    .click();
  await expect(page.getByText(/Preparation: pending/)).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Captured inspection evidence" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Save & Return", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Prepare images / retry", exact: true })
    .click();
  await expect(
    page.getByText(
      "Image preparation complete. No transcription or AI was requested.",
      { exact: true },
    ),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "01 · Observation", exact: true })
    .click();
  await expect(page.getByText(/Preparation: ready/)).toBeVisible();
  expect(paid).toEqual([]);
});
