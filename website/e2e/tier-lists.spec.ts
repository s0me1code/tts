import { expect, test } from "@playwright/test"
import { eq } from "drizzle-orm"

import { createTierList } from "../db/tier-lists"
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

async function ensureAccount(workosUserId: string) {
  const [account] = await db()
    .select()
    .from(accounts)
    .where(eq(accounts.workosUserId, workosUserId))
    .limit(1)
  expect(account).toBeTruthy()
  return account!
}

test.describe("Tier Lists against real WorkOS and Postgres", () => {
  let user: TestUser | null = null

  test.afterEach(async () => {
    await cleanup(user)
    user = null
  })

  test("guest can open Browse Tier Lists", async ({ page }) => {
    await page.goto("/voices/tier-lists")
    await expect(page.locator("h1")).toHaveText("Browse Tier Lists")
  })

  test("create page without a session starts sign-in", async ({ page }) => {
    await page.goto("/voices/tier-lists/new")
    await page.waitForURL(/sign-in|authkit\.|workos/i, { timeout: 30_000 })
    expect(page.url()).toMatch(/sign-in|authkit\.|workos/i)
  })

  test("signed-in user can create a tier list", async ({ browser }) => {
    user = await createAuthenticatedUser("tierlists-create")
    const { context, page } = await openAuthedPage(
      browser,
      user.sealedSession
    )

    await page.goto("/account")
    await expect(page.getByTestId("community-sharing-prompt")).toBeVisible()
    await page.getByTestId("decline-sharing").click()
    await expect(page.getByTestId("account-details")).toBeVisible()

    await page.goto("/voices/tier-lists")
    await page.getByTestId("create-tier-list").click()
    await page.waitForURL(/\/voices\/tier-lists\/new$/, { timeout: 15_000 })
    await expect(page.locator("h1")).toHaveText("new")
    await page.locator("#tier-list-name").fill("My first ranks")
    await page.getByRole("button", { name: "Save tier list" }).click()
    await page.waitForURL(/\/voices\/tier-lists\/[0-9a-f-]+$/i, {
      timeout: 30_000,
    })
    await expect(page.locator("h1")).toHaveText("My first ranks")
    await expect(page.getByTestId("breadcrumb-page")).toHaveText(
      "My first ranks"
    )

    await context.close()
  })

  test("new page breadcrumb is new until save", async ({ browser }) => {
    user = await createAuthenticatedUser("tierlists-new-crumb")
    const { context, page } = await openAuthedPage(
      browser,
      user.sealedSession
    )

    await page.goto("/account")
    await page.getByTestId("decline-sharing").click()
    await expect(page.getByTestId("account-details")).toBeVisible()

    await page.goto("/voices/tier-lists/new")
    await expect(page.locator("h1")).toHaveText("new")

    const crumb = page.getByTestId("app-breadcrumb")
    await expect(crumb).toContainText("Voices")
    await expect(crumb).toContainText("Browse Tier Lists")
    await expect(page.getByTestId("breadcrumb-page")).toHaveText("new")

    await expect(
      page.locator(
        '[data-sidebar="menu-sub-button"][data-active][href="/voices/tier-lists"]'
      )
    ).toBeVisible()

    await context.close()
  })

  test("tier list detail keeps nav and breadcrumb", async ({ browser }) => {
    user = await createAuthenticatedUser("tierlists-crumb")
    const { context, page } = await openAuthedPage(
      browser,
      user.sealedSession
    )

    await page.goto("/voices/tier-lists")
    await expect(page.locator("h1")).toHaveText("Browse Tier Lists")

    const account = await ensureAccount(user.workosUserId)
    const tierList = await createTierList({
      accountId: account.id,
      name: "Breadcrumb ranks",
      visibility: "private",
    })

    await page.goto(`/voices/tier-lists/${tierList.id}`)
    await expect(page.locator("h1")).toHaveText("Breadcrumb ranks")

    const crumb = page.getByTestId("app-breadcrumb")
    await expect(crumb).toContainText("Voices")
    await expect(crumb).toContainText("Browse Tier Lists")
    await expect(page.getByTestId("breadcrumb-page")).toHaveText(
      "Breadcrumb ranks"
    )

    await expect(
      page.locator(
        '[data-sidebar="menu-sub-button"][data-active][href="/voices/tier-lists"]'
      )
    ).toBeVisible()

    await context.close()
  })
})
