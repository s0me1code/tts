import { expect, test } from "@playwright/test"

test.describe("Models browse against helper", () => {
  test("Models page uses browse layout and lists installed Kokoro when helper has it", async ({
    page,
  }) => {
    await page.goto("/local/models")
    await page.getByTestId("model-filter-button").click()
    await expect(page.getByTestId("model-filters")).toBeVisible({
      timeout: 60_000,
    })

    const loading = page.getByTestId("models-loading")
    const missing = page.getByTestId("models-helper-missing")
    const empty = page.getByTestId("models-empty")
    const card = page.getByTestId("model-card-kokoro-82m")

    await expect(loading.or(missing).or(empty).or(card)).toBeVisible({
      timeout: 30_000,
    })

    if (await card.isVisible()) {
      await expect(card).toContainText("Kokoro 82M")
      await card.click()
      await expect(page.getByTestId("model-inspector")).toBeVisible()
      await expect(page.getByTestId("model-inspector")).toContainText(
        /MB|GB/
      )
    }
  })
})
