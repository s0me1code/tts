import { expect, test } from "@playwright/test"

test.describe("Local Queue", () => {
  test("Queue page shows control surface sections or helper-missing", async ({
    page,
  }) => {
    await page.goto("/local/queue")
    await expect(page.getByTestId("queue-board")).toBeVisible({
      timeout: 60_000,
    })
    await expect(page.getByTestId("queue-toolbar")).toBeVisible()

    const loading = page.getByTestId("queue-loading")
    const missing = page.getByTestId("queue-helper-missing")
    const now = page.getByTestId("queue-now")

    await expect(loading.or(missing).or(now)).toBeVisible({ timeout: 30_000 })

    if (await now.isVisible()) {
      await expect(page.getByTestId("queue-waiting")).toBeVisible()
      await expect(page.getByTestId("queue-recent")).toBeVisible()
      await expect(page.getByTestId("queue-pause")).toBeVisible()
    } else if (await missing.isVisible()) {
      await expect(missing).toContainText(/helper/i)
    }
  })
})
