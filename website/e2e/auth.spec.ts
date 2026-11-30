import { expect, test, type Browser } from "@playwright/test"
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

test.describe("Auth against real WorkOS and Postgres", () => {
  let user: TestUser | null = null

  test.afterEach(async () => {
    await cleanup(user)
    user = null
  })

  test("public reads stay reachable without a session", async ({ page }) => {
    await page.goto("/")
    await page.getByTestId("voice-filter-button").click()
    await expect(page.getByTestId("voice-filters")).toBeVisible()

    await page.goto("/voices/collections")
    await expect(page.locator("h1")).toHaveText("Voice Collections")

    await page.goto("/voices/tier-lists")
    await expect(page.locator("h1")).toHaveText("Browse Tier Lists")
  })

  test("write pages without a session start AuthKit sign-in", async ({
    page,
  }) => {
    await page.goto("/account")
    await page.waitForURL(/sign-in|authkit\.|workos/i, { timeout: 30_000 })
    expect(page.url()).toMatch(/sign-in|authkit\.|workos/i)
  })

  test("registering via WorkOS creates a Postgres account and shows profile", async ({
    browser,
  }) => {
    user = await createAuthenticatedUser("register")
    const { context, page } = await openAuthedPage(
      browser,
      user.sealedSession
    )

    await page.goto("/account")
    await expect(page.getByTestId("community-sharing-prompt")).toBeVisible()
    await page.getByTestId("decline-sharing").click()
    await expect(page.getByTestId("account-details")).toBeVisible()
    await expect(page.getByTestId("account-email")).toHaveText(user.email)
    await expect(page.getByTestId("account-workos-id")).toHaveText(
      user.workosUserId
    )
    await expect(page.getByTestId("account-sharing")).toHaveText("declined")

    const [row] = await db()
      .select()
      .from(accounts)
      .where(eq(accounts.workosUserId, user.workosUserId))
      .limit(1)
    expect(row?.email).toBe(user.email)

    await context.close()
  })

  test("refresh keeps the session", async ({ browser }) => {
    user = await createAuthenticatedUser("refresh")
    const { context, page } = await openAuthedPage(
      browser,
      user.sealedSession
    )

    await page.goto("/account")
    await page.getByTestId("approve-sharing").click()
    await expect(page.getByTestId("account-email")).toHaveText(user.email)

    await page.reload()
    await expect(page.getByTestId("account-email")).toHaveText(user.email)

    await context.close()
  })

  test("settings can approve declined sharing but not reverse approved", async ({
    browser,
  }) => {
    user = await createAuthenticatedUser("settings")
    const { context, page } = await openAuthedPage(
      browser,
      user.sealedSession
    )

    await page.goto("/account")
    await page.getByTestId("decline-sharing").click()
    await page.goto("/account/settings")
    await expect(page.getByTestId("settings-sharing")).toHaveText("declined")
    await page.getByTestId("settings-approve-sharing").click()
    await page.goto("/account/settings")
    await expect(page.getByTestId("settings-sharing")).toHaveText("approved")
    await expect(page.getByTestId("settings-approved-locked")).toBeVisible()
    await expect(page.getByTestId("settings-approve-sharing")).toHaveCount(0)

    await context.close()
  })

  test("logout makes write pages unreachable while public pages stay open", async ({
    browser,
  }: {
    browser: Browser
  }) => {
    user = await createAuthenticatedUser("logout")
    const { context, page } = await openAuthedPage(
      browser,
      user.sealedSession
    )

    await page.goto("/account")
    await page.getByTestId("approve-sharing").click()
    await page.getByTestId("sign-out").click()
    await page.waitForURL(/\/$|authkit\.|workos|sign-in/i, {
      timeout: 30_000,
    })

    await page.goto("/voices/tier-lists/new")
    await page.waitForURL(/sign-in|authkit\.|workos/i, { timeout: 30_000 })

    await page.goto("/")
    await page.getByTestId("voice-filter-button").click()
    await expect(page.getByTestId("voice-filters")).toBeVisible()
    await page.goto("/voices/collections")
    await expect(page.locator("h1")).toHaveText("Voice Collections")
    await page.goto("/voices/tier-lists")
    await expect(page.locator("h1")).toHaveText("Browse Tier Lists")

    await context.close()
  })
})
