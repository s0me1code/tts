/** Local helper base URL (browser → localhost). Override with NEXT_PUBLIC_HELPER_URL. */
export const HELPER_BASE_URL =
  process.env.NEXT_PUBLIC_HELPER_URL ?? "http://127.0.0.1:8000"

/** Minimum prod helper version the site accepts. Keep in sync with helper/VERSION. */
export const EXPECTED_HELPER_VERSION =
  process.env.NEXT_PUBLIC_HELPER_VERSION ?? "0.1.0"

export const HELPER_PROTOCOL_URL = "tts-helper://start"

export type HelperChannel = "prod" | "dev"

export type HelperConnectionState =
  | "checking"
  | "not_found"
  | "dev_only"
  | "outdated"
  | "connected"

export type HelperHealth = {
  status: string
  channel: HelperChannel
  version: string
}

/** Accept a running `channel=dev` helper only on local Next (`next dev`). */
/** Local `next dev` may treat channel=dev as connected; production builds never do. */
export function acceptDevChannel(): boolean {
  return process.env.NODE_ENV === "development"
}

function parseSemverParts(version: string): number[] | null {
  const core = version.trim().split("-")[0] ?? ""
  const parts = core.split(".").map((p) => Number.parseInt(p, 10))
  if (parts.length < 1 || parts.some((n) => Number.isNaN(n))) return null
  while (parts.length < 3) parts.push(0)
  return parts.slice(0, 3)
}

/** True when `version` is greater than or equal to `minimum`. */
export function versionMeetsMinimum(version: string, minimum: string): boolean {
  const a = parseSemverParts(version)
  const b = parseSemverParts(minimum)
  if (!a || !b) return version === minimum
  for (let i = 0; i < 3; i++) {
    if (a[i]! > b[i]!) return true
    if (a[i]! < b[i]!) return false
  }
  return true
}

export function classifyHealth(
  health: HelperHealth | null,
  opts: {
    expectedVersion: string
    acceptDev: boolean
  }
): Exclude<HelperConnectionState, "checking"> {
  if (!health || health.status !== "ok") return "not_found"
  if (health.channel === "dev") {
    if (!opts.acceptDev) return "dev_only"
    return versionMeetsMinimum(health.version, opts.expectedVersion)
      ? "connected"
      : "outdated"
  }
  if (health.channel !== "prod") return "not_found"
  return versionMeetsMinimum(health.version, opts.expectedVersion)
    ? "connected"
    : "outdated"
}

export async function fetchHelperHealth(
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<HelperHealth | null> {
  try {
    const res = await fetch(`${baseUrl}/health`, {
      method: "GET",
      cache: "no-store",
      signal,
    })
    if (!res.ok) return null
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) return null
    const record = body as Record<string, unknown>
    if (record.status !== "ok") return null
    const channel = record.channel
    const version = record.version
    if (channel !== "prod" && channel !== "dev") return null
    if (typeof version !== "string" || !version) return null
    return { status: "ok", channel, version }
  } catch {
    return null
  }
}

export type HelperDownload = {
  label: string
  href: string
  hint: string
}

/** Platform download links (Linux binary shipped in public/downloads; Win/Mac via releases). */
export function helperDownloads(): HelperDownload[] {
  const releaseBase =
    process.env.NEXT_PUBLIC_HELPER_RELEASE_BASE ??
    "https://github.com/s0me1code/tts/releases/latest/download"

  return [
    {
      label: "Linux x64",
      href: "/downloads/tts-helper-linux-x64.tar.gz",
      hint: "Extract, then run: ./install-linux.sh ./tts-helper-linux-x64",
    },
    {
      label: "Windows x64",
      href: `${releaseBase}/tts-helper-windows-x64.exe`,
      hint: "Run install-windows.ps1 -BinaryPath .\\tts-helper-windows-x64.exe",
    },
    {
      label: "macOS arm64",
      href: `${releaseBase}/tts-helper-macos-arm64`,
      hint: "Run: ./install-macos.sh ./tts-helper-macos-arm64",
    },
  ]
}

export type InstalledModel = {
  modelId: string
  installedAt: string
}

export async function fetchInstalledModels(
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<InstalledModel[] | null> {
  try {
    const res = await fetch(`${baseUrl}/models`, {
      method: "GET",
      cache: "no-store",
      signal,
    })
    if (!res.ok) return null
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) return null
    const installed = (body as Record<string, unknown>).installed
    if (!Array.isArray(installed)) return null
    const out: InstalledModel[] = []
    for (const row of installed) {
      if (typeof row !== "object" || row === null) continue
      const record = row as Record<string, unknown>
      const modelId = record.model_id
      const installedAt = record.installed_at
      if (typeof modelId !== "string" || typeof installedAt !== "string") continue
      out.push({ modelId, installedAt })
    }
    return out
  } catch {
    return null
  }
}

export async function installHelperModel(
  modelId: string,
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${baseUrl}/models/install`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model_id: modelId }),
      signal,
    })
    if (!res.ok) {
      const detail = await res.text()
      return { ok: false, error: detail || `install failed (${res.status})` }
    }
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) {
      return { ok: false, error: "invalid install response" }
    }
    const path = (body as Record<string, unknown>).path
    if (typeof path !== "string") {
      return { ok: false, error: "install response missing path" }
    }
    return { ok: true, path }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "install failed",
    }
  }
}

export async function uninstallHelperModel(
  modelId: string,
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `${baseUrl}/models/${encodeURIComponent(modelId)}`,
      {
        method: "DELETE",
        cache: "no-store",
        signal,
      }
    )
    if (!res.ok) {
      const detail = await res.text()
      return { ok: false, error: detail || `uninstall failed (${res.status})` }
    }
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "uninstall failed",
    }
  }
}

export function formatModelSize(bytes: number): string {
  const mb = bytes / (1024 * 1024)
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`
  return `${Math.round(mb)} MB`
}

/** Prefer the archive that matches this browser's OS. */
export function preferredHelperDownload(): HelperDownload {
  const all = helperDownloads()
  if (typeof navigator === "undefined") return all[0]!
  const ua = navigator.userAgent.toLowerCase()
  if (ua.includes("windows")) return all[1]!
  if (ua.includes("mac")) return all[2]!
  return all[0]!
}
