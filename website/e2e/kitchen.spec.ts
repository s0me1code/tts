import { expect, test } from "@playwright/test"

test.describe("Kitchen processing", () => {
  test("shows Voices, Source, Queue, and Player with device label", async ({
    page,
  }) => {
    await page.goto("/kitchen")
    await expect(page.getByTestId("kitchen-board")).toBeVisible({
      timeout: 60_000,
    })
    await expect(page.getByTestId("kitchen-voices")).toBeVisible()
    await expect(page.getByTestId("kitchen-source")).toBeVisible()
    await expect(page.getByTestId("kitchen-queue")).toBeVisible()
    await expect(page.getByTestId("kitchen-player")).toBeVisible()
    await expect(page.getByTestId("kitchen-latest")).toBeVisible()
    await expect(page.getByTestId("kitchen-device")).toBeVisible()
  })

  test("submitting without a voice shows an error", async ({ page }) => {
    await page.goto("/kitchen")
    await expect(page.getByTestId("kitchen-text")).toBeVisible({
      timeout: 60_000,
    })
    await page.getByTestId("kitchen-text").fill("Hello kitchen.")
    await page.getByTestId("kitchen-source").getByRole("button", { name: "Process" }).click()
    await expect(page.getByTestId("kitchen-error")).toContainText(/voice/i)
  })
})
