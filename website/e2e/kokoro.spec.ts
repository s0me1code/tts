import { expect, test } from "@playwright/test"

test.describe("Kokoro browse against real catalog", () => {
  test("Browse Voices shows seeded Kokoro cards with name, tags, and model", async ({
    page,
  }) => {
    await page.goto("/")
    await expect(page.getByTestId("voice-filters")).toBeVisible()
    await expect(page.getByTestId("voice-count")).toContainText("voices")

    const heart = page.getByTestId("voice-card-af_heart")
    await expect(heart).toBeVisible({ timeout: 60_000 })
    await expect(heart).toContainText("Heart")
    await expect(heart).toContainText("Kokoro 82M")
    await expect(heart).toContainText("Female")
  })

  test("choosing a Kokoro voice prompts install with size and requirements", async ({
    page,
  }) => {
    await page.goto("/")
    const heart = page.getByTestId("voice-card-af_heart")
    await expect(heart).toBeVisible({ timeout: 60_000 })
    await heart.click()

    const inspector = page.getByTestId("voice-inspector")
    await expect(inspector).toBeVisible({ timeout: 15_000 })

    const prompt = page.getByTestId("model-install-prompt")
    await expect(prompt).toBeVisible({ timeout: 15_000 })
    await expect(prompt).toContainText("Kokoro 82M")
    await expect(prompt).toContainText(/MB|GB/)
    await expect(prompt).toContainText(/GPU|CPU|CUDA|Apple/i)

    const installOrUse = page.getByRole("button", {
      name: /Install Kokoro 82M|Use voice/,
    })
    await expect(installOrUse).toBeVisible({ timeout: 30_000 })

    const ready = page.getByTestId("model-ready")
    if (await ready.isVisible()) {
      await expect(ready).toContainText("Installed")
      await expect(
        page.getByRole("button", { name: "Use voice" })
      ).toBeDisabled()
    } else {
      await expect(
        page.getByRole("button", { name: /Install Kokoro 82M/i })
      ).toBeVisible()
    }
  })

  test("filters narrow Browse Voices by search and gender", async ({
    page,
  }) => {
    await page.goto("/")
    await expect(page.getByTestId("voice-filters")).toBeVisible()

    await page.getByTestId("voice-search").fill("Heart")
    await expect(page.getByTestId("voice-card-af_heart")).toBeVisible()
    await expect(page.getByTestId("voice-count")).toContainText("1 of")

    await page.getByTestId("clear-filters").click()
    await page.getByTestId("filter-gender-female").click()
    await expect(page.getByTestId("voice-card-af_heart")).toBeVisible()
    await expect(page.getByTestId("voice-card-am_adam")).toHaveCount(0)
  })
})
