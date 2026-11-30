import { expect, test } from "@playwright/test"

test.describe("Processed All and Playlists", () => {
  test("nav has All, Playlists, Sources under Processed; Dual-reader is outer; no Play", async ({
    page,
  }) => {
    await page.goto("/processed")
    await expect(page.getByRole("link", { name: "All" })).toBeVisible()
    await expect(page.getByRole("link", { name: "Playlists" })).toBeVisible()
    await expect(page.getByRole("link", { name: "Sources" })).toBeVisible()
    await expect(page.getByRole("link", { name: "Dual-reader" })).toBeVisible()
    await expect(page.getByRole("link", { name: /^Play$/ })).toHaveCount(0)
  })

  test("Dual-reader page loads", async ({ page }) => {
    await page.goto("/processed/dual-reader")
    await expect(page.getByTestId("dual-reader-page")).toBeVisible({
      timeout: 15_000,
    })
  })

  test("All page shows group-by control", async ({ page }) => {
    await page.goto("/processed")
    await page.getByTestId("processed-filter-button").click()
    await expect(page.getByTestId("processed-group-by")).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.getByTestId("processed-group-by-source")).toHaveAttribute(
      "aria-checked",
      "true"
    )
  })

  test("Playlists page shows new playlist card", async ({ page }) => {
    await page.goto("/processed/playlists")
    await expect(page.getByTestId("playlist-new-card")).toBeVisible({
      timeout: 15_000,
    })
  })
})
