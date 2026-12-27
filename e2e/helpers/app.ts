import type { Page } from "@playwright/test";

export async function clickFooterMenuButton(page: Page, name: "New Run" | "Clear Data"): Promise<void> {
  if (name === "Clear Data") await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name, exact: true }).click();
}
