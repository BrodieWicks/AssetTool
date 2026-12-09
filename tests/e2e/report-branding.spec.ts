import { test, expect } from "@playwright/test";
test("administrator can preview report branding without AI processing", async ({
  page,
}, info) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/process") || r.url().includes("openai.com"))
      requests.push(r.url());
  });
  await page.goto("/");
  await page
    .getByRole(info.project.name === "desktop" ? "tab" : "button", {
      name: "Report branding",
      exact: true,
    })
    .click();
  await page
    .getByLabel("companyName", { exact: true })
    .fill("Synthetic Branding Preview");
  await page
    .getByLabel("reportTitle", { exact: true })
    .fill("Reviewed property condition");
  await expect(
    page.getByText("Synthetic Branding Preview", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Reviewed property condition", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Save organisation branding",
      exact: true,
    }),
  ).toBeDisabled();
  expect(requests).toHaveLength(0);
});
