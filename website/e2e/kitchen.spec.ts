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
    await expect(page.getByTestId("helper-device")).toBeVisible()
    await expect(page.getByTestId("kitchen-voices-collection")).toBeVisible()
    await expect(page.getByTestId("kitchen-process")).toBeVisible()
    await expect(page.getByTestId("kitchen-source-link")).toHaveAttribute(
      "href",
      "/processed/sources"
    )
    await expect(page.getByTestId("kitchen-latest-link")).toHaveAttribute(
      "href",
      "/processed"
    )
    await expect(page.getByTestId("kitchen-queue-link")).toHaveAttribute(
      "href",
      "/local/queue"
    )
    await expect(page.getByTestId("kitchen-player-link")).toBeVisible()
    await expect(page.getByTestId("kitchen-playlist")).toBeVisible()
  })

  test("Paste/Source toggle and From add-new chooser", async ({ page }) => {
    await page.goto("/kitchen")
    await expect(page.getByTestId("kitchen-source-mode")).toBeVisible({
      timeout: 60_000,
    })
    await expect(page.getByTestId("kitchen-mode-paste")).toBeVisible()
    await expect(page.getByTestId("kitchen-mode-source")).toBeVisible()
    await expect(page.getByTestId("kitchen-text")).toBeVisible()
    await expect(page.getByTestId("kitchen-primary-lang-trigger")).toBeVisible()

    await page.getByTestId("kitchen-mode-source").click()
    await expect(page.getByTestId("kitchen-from")).toBeVisible()
    await page.getByTestId("kitchen-from-trigger").click()
    await expect(page.getByTestId("kitchen-from-menu")).toBeVisible()
    await page.getByTestId("kitchen-from-add-new").click()
    await expect(page.getByTestId("kitchen-add-chooser-aside")).toBeVisible()
    await expect(page.getByTestId("kitchen-add-pick-novel-archive")).toBeVisible()
    await expect(page.getByTestId("kitchen-add-pick-novel-phoenix")).toBeVisible()
    await expect(page.getByTestId("kitchen-add-new-source")).toBeVisible()
  })

  test("submitting without a voice shows an error", async ({ page }) => {
    await page.goto("/kitchen")
    await expect(page.getByTestId("kitchen-text")).toBeVisible({
      timeout: 60_000,
    })
    await page.getByTestId("kitchen-text").fill("Hello kitchen.")
    await page
      .getByTestId("kitchen-source")
      .getByRole("button", { name: "Process" })
      .click()
    await expect(page.getByTestId("kitchen-error")).toContainText(/voice/i)
  })

  test("mix voices toggle sits beside dual language with info", async ({
    page,
  }) => {
    await page.goto("/kitchen")
    await expect(page.getByTestId("kitchen-mix-voices")).toBeVisible({
      timeout: 60_000,
    })
    await expect(page.getByTestId("kitchen-mix-voices-info")).toBeVisible()
    await page.getByTestId("kitchen-mix-voices").click()
    await expect(page.getByTestId("kitchen-mix-voices")).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    await page.getByTestId("kitchen-dual-language").click()
    await expect(page.getByTestId("kitchen-mix-voices")).toHaveAttribute(
      "aria-pressed",
      "false"
    )
  })

  test("dual language shows secondary lang and second voice list", async ({
    page,
  }) => {
    await page.goto("/kitchen")
    await expect(page.getByTestId("kitchen-dual-language")).toBeVisible({
      timeout: 60_000,
    })
    await page.getByTestId("kitchen-dual-language").click()
    await expect(page.getByTestId("kitchen-secondary-source")).toBeVisible()
    await expect(
      page.getByTestId("kitchen-use-google-translate")
    ).toBeVisible()
    await expect(
      page.getByTestId("kitchen-use-google-translate")
    ).toHaveAttribute("aria-pressed", "true")
    await expect(page.getByTestId("kitchen-secondary-mode")).toHaveCount(0)
    await expect(page.getByTestId("kitchen-secondary-lang-trigger")).toBeVisible()
    await expect(page.getByTestId("kitchen-secondary-google-hint")).toBeVisible()
    await expect(page.getByTestId("kitchen-voices-secondary")).toBeVisible()
    await expect(
      page.getByTestId("kitchen-voices-secondary-collection")
    ).toBeVisible()
    await page.getByTestId("kitchen-use-google-translate").click()
    await expect(
      page.getByTestId("kitchen-use-google-translate")
    ).toHaveAttribute("aria-pressed", "false")
    await expect(page.getByTestId("kitchen-secondary-mode")).toBeVisible()
    await page.getByTestId("kitchen-secondary-mode-paste").click()
    await expect(page.getByTestId("kitchen-secondary-text")).toBeVisible()
  })

  test("dual language explains why it is unavailable in Source without a multi-lang pick", async ({
    page,
  }) => {
    await page.goto("/kitchen")
    await expect(page.getByTestId("kitchen-mode-source")).toBeVisible({
      timeout: 60_000,
    })
    await page.getByTestId("kitchen-mode-source").click()
    await page.getByTestId("kitchen-dual-language").click()
    await expect(page.getByTestId("kitchen-error")).toContainText(
      /Choose a Saved pick|only has one language|Paste/i
    )
  })
})
