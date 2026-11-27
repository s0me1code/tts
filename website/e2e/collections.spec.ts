import { expect, test } from "@playwright/test"
import { eq } from "drizzle-orm"

import { accounts } from "../db/schema"
import { db } from "../db/index"
import {
  createAuthenticatedUser,
  deleteWorkosUser,
  openAuthedPage,
  type TestUser,
} from "./workos-session"

async function cleanup(user: TestUser | null) {
  if (!user) return
  await db()
    .delete(accounts)
    .where(eq(accounts.workosUserId, user.workosUserId))
    .catch(() => undefined)
  await deleteWorkosUser(user.workosUserId).catch(() => undefined)
}

test.describe("Voice Collections against real WorkOS and Postgres", () => {
  let user: TestUser | null = null

  test.afterEach(async () => {
    await cleanup(user)
    user = null
  })

  test("guest can open Voice Collections", async ({ page }) => {
    await page.goto("/voices/collections")
    await expect(page.locator("h1")).toHaveText("Voice Collections")
    await expect(page.getByText("Sign in")).toBeVisible()
  })

  test("signed-in user sees Favorites and can create a collection", async ({
    browser,
  }) => {
    user = await createAuthenticatedUser("collections-create")
    const { context, page } = await openAuthedPage(
      browser,
      user.sealedSession
    )

    await page.goto("/voices/collections")
    await expect(page.locator("h1")).toHaveText("Voice Collections")
    await expect(page.getByText("Favorites", { exact: true }).first()).toBeVisible()

    await page.locator("#new-collection-name").fill("Audiobook picks")
    await page.getByRole("button", { name: "Create" }).click()
    await page.waitForURL(/\/voices\/collections\/[0-9a-f-]+$/i, {
      timeout: 30_000,
    })
    await expect(page.locator("h1")).toHaveText("Audiobook picks")

    await context.close()
  })

  test("collection detail keeps nav and breadcrumb", async ({ browser }) => {
    user = await createAuthenticatedUser("collections-crumb")
    const { context, page } = await openAuthedPage(
      browser,
      user.sealedSession
    )

    await page.goto("/voices/collections")
    await page.locator("#new-collection-name").fill("Breadcrumb list")
    await page.getByRole("button", { name: "Create" }).click()
    await page.waitForURL(/\/voices\/collections\/[0-9a-f-]+$/i, {
      timeout: 30_000,
    })

    const crumb = page.getByTestId("app-breadcrumb")
    await expect(crumb).toContainText("Voices")
    await expect(crumb).toContainText("Voice Collections")
    await expect(page.getByTestId("breadcrumb-page")).toHaveText(
      "Breadcrumb list"
    )

    await expect(
      page.locator(
        '[data-sidebar="menu-sub-button"][data-active][href="/voices/collections"]'
      )
    ).toBeVisible()

    await context.close()
  })

  test("favorites route redirects to the Favorites collection", async ({
    browser,
  }) => {
    user = await createAuthenticatedUser("collections-fav-redirect")
    const { context, page } = await openAuthedPage(
      browser,
      user.sealedSession
    )

    await page.goto("/voices/favorites")
    await page.waitForURL(/\/voices\/collections\/[0-9a-f-]+$/i, {
      timeout: 30_000,
    })
    await expect(page.locator("h1")).toHaveText("Favorites")
    await expect(page.getByTestId("breadcrumb-page")).toHaveText("Favorites")

    await context.close()
  })

  test("browse voices can add a voice to a collection", async ({ browser }) => {
    user = await createAuthenticatedUser("collections-add-voice")
    const { context, page } = await openAuthedPage(
      browser,
      user.sealedSession
    )

    // Ensure the Postgres account + Favorites exist before browsing.
    await page.goto("/voices/collections")
    await expect(page.getByText("Favorites", { exact: true }).first()).toBeVisible()

    const [account] = await db()
      .select()
      .from(accounts)
      .where(eq(accounts.workosUserId, user.workosUserId))
      .limit(1)
    expect(account?.favoritesCollectionId).toBeTruthy()
    const favoritesId = account!.favoritesCollectionId!

    await page.goto("/")
    const heart = page.getByTestId("voice-card-af_heart")
    await expect(heart).toBeVisible({ timeout: 60_000 })

    const save = page.getByTestId("add-to-collection-af_heart")
    await save.click()
    await expect(save).toHaveAttribute("aria-pressed", "true")

    await page.goto(`/voices/collections/${favoritesId}`)
    await expect(page.locator("h1")).toHaveText("Favorites")
    await expect(page.getByTestId("collection-voice-af_heart")).toBeVisible({
      timeout: 30_000,
    })

    await context.close()
  })

  test("browse voices can multi-select and add to a collection", async ({
    browser,
  }) => {
    user = await createAuthenticatedUser("collections-bulk-add")
    const { context, page } = await openAuthedPage(
      browser,
      user.sealedSession
    )

    await page.goto("/voices/collections")
    await page.locator("#new-collection-name").fill("Bulk select list")
    await page.getByRole("button", { name: "Create" }).click()
    await page.waitForURL(/\/voices\/collections\/[0-9a-f-]+$/i, {
      timeout: 30_000,
    })
    const collectionUrl = page.url()
    const collectionId = collectionUrl.split("/").pop()!

    await page.goto("/")
    await expect(page.getByTestId("voice-card-af_heart")).toBeVisible({
      timeout: 60_000,
    })

    await page.getByTestId("filter-gender-female").click()
    const voiceCount = page.getByTestId("voice-count")
    await expect(voiceCount).toContainText("of")
    const countLabel = await voiceCount.innerText()
    const filteredTotal = Number(
      countLabel.match(/^(\d+)\s+of/)?.[1] ?? "0"
    )
    expect(filteredTotal).toBeGreaterThan(0)

    await page.getByTestId("bulk-select-all").click()
    await expect(page.getByTestId("bulk-add-count")).toHaveText(
      `${filteredTotal} of ${filteredTotal} selected`
    )
    await expect(page.getByTestId("bulk-select-all")).toHaveText("Deselect all")

    await page.getByTestId("bulk-add-collection-select").click()
    await page.getByRole("option", { name: "Bulk select list" }).click()
    await page.getByTestId("bulk-add-submit").click()
    await expect(page.getByTestId("bulk-add-count")).toHaveText(
      `0 of ${filteredTotal} selected`
    )

    await page.goto(`/voices/collections/${collectionId}`)
    await expect(page.getByTestId("collection-voice-af_heart")).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.getByTestId("collection-voice-af_bella")).toBeVisible()
    await expect(
      page.locator('[data-testid^="collection-voice-"]')
    ).toHaveCount(filteredTotal)

    await context.close()
  })
})
