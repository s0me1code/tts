import { expect, test } from "@playwright/test"

test.describe("Kokoro browse against real catalog", () => {
  test("Browse Voices shows seeded Kokoro cards with name, tags, and model", async ({
    page,
  }) => {
    await page.goto("/")
    await page.getByTestId("voice-filter-button").click()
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
    await page.evaluate(() =>
      window.localStorage.removeItem("tts.browse-voices.filters")
    )
    await page.goto("/")
    await page.getByTestId("voice-filter-button").click()
    await expect(page.getByTestId("voice-filters")).toBeVisible()

    await page.getByTestId("voice-search").fill("Heart")
    await expect(page.getByTestId("voice-card-af_heart")).toBeVisible()
    await expect(page.getByTestId("voice-count")).toContainText("1 of")

    await page.getByTestId("clear-filters").click()
    await page.getByTestId("filter-gender-female").click()
    await expect(page.getByTestId("voice-card-af_heart")).toBeVisible()
    await expect(page.getByTestId("voice-card-am_adam")).toHaveCount(0)
  })

  test("Browse Voices filters survive navigation", async ({ page }) => {
    await page.goto("/")
    await page.evaluate(() =>
      window.localStorage.removeItem("tts.browse-voices.filters")
    )
    await page.goto("/")
    await page.getByTestId("voice-filter-button").click()
    await expect(page.getByTestId("voice-filters")).toBeVisible()
    await page.getByTestId("filter-gender-female").click()
    await expect(page.getByTestId("filter-gender-female")).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    await expect
      .poll(async () =>
        page.evaluate(() =>
          window.localStorage.getItem("tts.browse-voices.filters")
        )
      )
      .toContain("Female")

    await page.goto("/local/models")
    await page.goto("/")
    await expect(page.getByTestId("filter-gender-female")).toHaveAttribute(
      "aria-pressed",
      "true",
      { timeout: 15_000 }
    )
    await expect(page.getByTestId("voice-card-am_adam")).toHaveCount(0)
  })

  test("Kokoro detail shows processed sample only (no original row)", async ({
    page,
  }) => {
    await page.goto("/")
    const heart = page.getByTestId("voice-card-af_heart")
    await expect(heart).toBeVisible({ timeout: 60_000 })
    await heart.click()

    const samples = page.getByTestId("voice-samples")
    await expect(samples).toBeVisible({ timeout: 15_000 })
    await expect(page.getByTestId("sample-original")).toHaveCount(0)
    await expect(page.getByTestId("sample-processed")).toBeVisible()

    const processed = page.getByTestId("sample-processed")
    const label = await processed.textContent()
    // Seeded: Play control; not seeded yet: Unavailable
    expect(label).toMatch(/Processed sample/)
  })

  test("clicking processed sample starts playback", async ({ page }) => {
    await page.goto("/")
    const heart = page.getByTestId("voice-card-af_heart")
    await expect(heart).toBeVisible({ timeout: 60_000 })
    await heart.click()

    const processed = page.getByTestId("sample-processed")
    await expect(processed).toBeVisible({ timeout: 15_000 })
    const label = (await processed.textContent()) ?? ""
    if (label.includes("Unavailable")) return

    await processed.click()
    await expect(processed).toContainText(/Playing|Installing/, {
      timeout: 30_000,
    })
    // After install/stream resolve, Playing (or still Installing on slow helper).
    await expect(processed).toContainText("Playing", { timeout: 60_000 })
  })

  test("selecting a voice card plays processed sample", async ({ page }) => {
    await page.goto("/")
    const heart = page.getByTestId("voice-card-af_heart")
    await expect(heart).toBeVisible({ timeout: 60_000 })
    await heart.click()

    const processed = page.getByTestId("sample-processed")
    await expect(processed).toBeVisible({ timeout: 15_000 })
    const label = (await processed.textContent()) ?? ""
    if (label.includes("Unavailable")) return

    await expect(processed).toContainText(/Playing|Installing/, {
      timeout: 30_000,
    })
    await expect(processed).toContainText("Playing", { timeout: 60_000 })
  })
})
