/**
 * Real WorkOS staging session for Playwright.
 * Hosted AuthKit UI is not driven: WorkOS Radar challenges bots.
 * Session cookies are sealed through the User Management API instead.
 */
import { randomUUID } from "node:crypto"
import { WorkOS } from "@workos-inc/node"
import type { Browser, BrowserContext, Page } from "@playwright/test"

export type TestUser = {
  email: string
  password: string
  workosUserId: string
  sealedSession: string
}

function workos() {
  const apiKey = process.env.WORKOS_API_KEY
  if (!apiKey) throw new Error("WORKOS_API_KEY missing")
  return new WorkOS(apiKey)
}

export async function createAuthenticatedUser(
  label: string
): Promise<TestUser> {
  // Domain must not match an SSO organization, or password auth is blocked.
  const email = `tts-auth+${label}-${randomUUID().slice(0, 8)}@tts-e2e.invalid`
  const password = `Test-${randomUUID()}!Aa1`
  const client = workos()

  const user = await client.userManagement.createUser({
    email,
    password,
    emailVerified: true,
  })

  try {
    const auth = await client.userManagement.authenticateWithPassword({
      clientId: process.env.WORKOS_CLIENT_ID!,
      email,
      password,
      ipAddress: "127.0.0.1",
      userAgent: "tts-playwright",
      session: {
        sealSession: true,
        cookiePassword: process.env.WORKOS_COOKIE_PASSWORD!,
      },
    })

    if (!auth.sealedSession) {
      throw new Error("WorkOS did not return a sealed session")
    }

    return {
      email,
      password,
      workosUserId: user.id,
      sealedSession: auth.sealedSession,
    }
  } catch (error) {
    await client.userManagement.deleteUser(user.id).catch(() => undefined)
    throw error
  }
}

export async function deleteWorkosUser(userId: string) {
  await workos().userManagement.deleteUser(userId)
}

export async function openAuthedPage(
  browser: Browser,
  sealedSession: string
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext()
  // Must match playwright.config baseURL host (localhost ≠ 127.0.0.1 for cookies).
  const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000"
  await context.addCookies([
    {
      name: "wos-session",
      value: sealedSession,
      url: baseURL,
      httpOnly: true,
      secure: false,
      sameSite: "Lax",
    },
  ])
  const page = await context.newPage()
  return { context, page }
}
