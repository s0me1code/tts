import { expect, test } from "@playwright/test"

test.describe("Local Storage", () => {
  test("Storage dashboard shows kind cards and latest or helper-missing", async ({
    page,
  }) => {
    await page.goto("/local/storage")
    await expect(page.getByTestId("storage-board")).toBeVisible({
      timeout: 60_000,
    })

    const loading = page.getByTestId("storage-loading")
    const missing = page.getByTestId("storage-helper-missing")
    const grid = page.getByTestId("storage-kind-grid")

    await expect(loading.or(missing).or(grid)).toBeVisible({ timeout: 30_000 })

    if (await grid.isVisible()) {
      await expect(page.getByTestId("storage-kind-audio")).toBeVisible()
      await expect(page.getByTestId("storage-kind-text")).toBeVisible()
      await expect(page.getByTestId("storage-kind-models")).toBeVisible()
      await expect(page.getByTestId("storage-kind-voice-samples")).toBeVisible()
      await expect(page.getByTestId("storage-space-strip")).toBeVisible()
      await expect(page.getByTestId("storage-latest")).toBeVisible()
    } else if (await missing.isVisible()) {
      await expect(missing).toContainText(/helper/i)
    }
  })
})
