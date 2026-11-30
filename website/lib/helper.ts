/** Local helper base URL (browser → localhost). Override with NEXT_PUBLIC_HELPER_URL. */
export const HELPER_BASE_URL =
  process.env.NEXT_PUBLIC_HELPER_URL ?? "http://127.0.0.1:8000"

/** Turn a FastAPI/helper error body into a short user-facing string. */
export function formatHelperErrorBody(
  body: string,
  fallback: string
): string {
  const trimmed = body.trim()
  if (!trimmed) return fallback
  try {
    const parsed: unknown = JSON.parse(trimmed)
    if (typeof parsed === "object" && parsed !== null) {
      const detail = (parsed as Record<string, unknown>).detail
      if (typeof detail === "string" && detail.trim()) return detail.trim()
      if (Array.isArray(detail)) {
        const parts = detail
          .map((entry) => {
            if (typeof entry === "string") return entry
            if (typeof entry === "object" && entry !== null) {
              const msg = (entry as Record<string, unknown>).msg
              return typeof msg === "string" ? msg : null
            }
            return null
          })
          .filter((part): part is string => Boolean(part))
        if (parts.length > 0) return parts.join("; ")
      }
      if (typeof detail === "object" && detail !== null) {
        const err = (detail as Record<string, unknown>).error
        if (typeof err === "string" && err.trim()) return err.trim()
      }
    }
  } catch {
    // Not JSON — use the raw body.
  }
  return trimmed
}

async function readHelperError(
  res: Response,
  fallback: string
): Promise<string> {
  return formatHelperErrorBody(await res.text(), fallback)
}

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

/** True when the helper already has this sample on disk. */
export async function isHelperVoiceSampleInstalled(
  voiceId: string,
  kind: "processed" | "original",
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<boolean> {
  try {
    const res = await fetch(
      `${baseUrl.replace(/\/$/, "")}/voice-samples/${encodeURIComponent(voiceId)}/${encodeURIComponent(kind)}`,
      { method: "HEAD", cache: "no-store", signal }
    )
    return res.ok
  } catch {
    return false
  }
}

export async function installVoiceSample(
  voiceId: string,
  kind: "processed" | "original",
  sourceUrl: string,
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<
  { ok: true; path: string; cached: boolean } | { ok: false; error: string }
> {
  try {
    const res = await fetch(`${baseUrl}/voice-samples/install`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        voice_id: voiceId,
        kind,
        source_url: sourceUrl,
      }),
      signal,
    })
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `sample install failed (${res.status})`),
      }
    }
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) {
      return { ok: false, error: "invalid sample install response" }
    }
    const record = body as Record<string, unknown>
    const path = record.path
    if (typeof path !== "string") {
      return { ok: false, error: "sample install response missing path" }
    }
    return {
      ok: true,
      path,
      cached: record.cached === true || record.cached === "true",
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "sample install failed",
    }
  }
}

export type CloneVoiceHelperResult = {
  engineVoiceId: string
  languageId: string
  modelId: string
  sampleUrl: string
  refUrl: string
}

export async function cloneVoiceOnHelper(
  input: {
    reference: Blob
    language: string
    name?: string
    sampleText?: string
  },
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<
  { ok: true; data: CloneVoiceHelperResult } | { ok: false; error: string }
> {
  try {
    const form = new FormData()
    form.set("reference", input.reference, "reference.wav")
    form.set("language", input.language)
    if (input.name) form.set("name", input.name)
    if (input.sampleText) form.set("sample_text", input.sampleText)
    const res = await fetch(`${baseUrl}/clone-voice`, {
      method: "POST",
      body: form,
      signal,
    })
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `clone failed (${res.status})`),
      }
    }
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) {
      return { ok: false, error: "invalid clone response" }
    }
    const record = body as Record<string, unknown>
    const engineVoiceId = record.engine_voice_id
    const languageId = record.language_id
    const modelId = record.model_id
    const sampleUrl = record.sample_url
    const refUrl = record.ref_url
    if (
      typeof engineVoiceId !== "string" ||
      typeof languageId !== "string" ||
      typeof modelId !== "string" ||
      typeof sampleUrl !== "string" ||
      typeof refUrl !== "string"
    ) {
      return { ok: false, error: "clone response missing fields" }
    }
    return {
      ok: true,
      data: {
        engineVoiceId,
        languageId,
        modelId,
        sampleUrl: sampleUrl.startsWith("http")
          ? sampleUrl
          : `${baseUrl}${sampleUrl}`,
        refUrl: refUrl.startsWith("http") ? refUrl : `${baseUrl}${refUrl}`,
      },
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "clone failed",
    }
  }
}

export async function installCloneRefOnHelper(
  engineVoiceId: string,
  reference: Blob,
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const form = new FormData()
    form.set("reference", reference, "reference.wav")
    const res = await fetch(
      `${baseUrl}/clone-voice/${encodeURIComponent(engineVoiceId)}/ref`,
      {
        method: "PUT",
        body: form,
        signal,
      }
    )
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(
          res,
          `clone ref install failed (${res.status})`
        ),
      }
    }
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "clone ref install failed",
    }
  }
}

export async function installHelperModel(
  modelId: string,
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal,
  onProgress?: (progress: number, detail?: string) => void
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${baseUrl}/models/install`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model_id: modelId }),
      signal,
    })
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `install failed (${res.status})`),
      }
    }

    // New helpers stream NDJSON progress; older ones returned a single JSON object.
    const contentType = res.headers.get("content-type") ?? ""
    if (!contentType.includes("ndjson") && !contentType.includes("stream")) {
      const body: unknown = await res.json()
      if (typeof body !== "object" || body === null) {
        return { ok: false, error: "invalid install response" }
      }
      const path = (body as Record<string, unknown>).path
      if (typeof path !== "string") {
        return { ok: false, error: "install response missing path" }
      }
      onProgress?.(1, "done")
      return { ok: true, path }
    }

    if (!res.body) {
      return { ok: false, error: "install stream missing body" }
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ""
    let path: string | null = null
    let streamError: string | null = null

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split("\n")
      buffer = lines.pop() ?? ""
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) continue
        let parsed: unknown
        try {
          parsed = JSON.parse(trimmed)
        } catch {
          continue
        }
        if (typeof parsed !== "object" || parsed === null) continue
        const record = parsed as Record<string, unknown>
        if (typeof record.progress === "number") {
          onProgress?.(
            Math.max(0, Math.min(1, record.progress)),
            typeof record.detail === "string" ? record.detail : undefined
          )
        }
        if (record.done === true && typeof record.path === "string") {
          path = record.path
          onProgress?.(1, "done")
        }
        if (typeof record.error === "string" && record.error.trim()) {
          streamError = record.error.trim()
        }
      }
    }

    if (streamError) return { ok: false, error: streamError }
    if (!path) return { ok: false, error: "install stream ended without path" }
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
      return {
        ok: false,
        error: await readHelperError(res, `uninstall failed (${res.status})`),
      }
    }
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "uninstall failed",
    }
  }
}

export type CloudCredentialStatus = {
  provider: string
  modelId: string
  configured: boolean
  fields: string[]
}

export async function fetchCloudCredentialStatus(
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<CloudCredentialStatus[] | null> {
  try {
    const res = await fetch(`${baseUrl}/cloud-credentials`, {
      method: "GET",
      cache: "no-store",
      signal,
    })
    if (!res.ok) return null
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) return null
    const providers = (body as Record<string, unknown>).providers
    if (!Array.isArray(providers)) return null
    const out: CloudCredentialStatus[] = []
    for (const row of providers) {
      if (typeof row !== "object" || row === null) continue
      const record = row as Record<string, unknown>
      if (
        typeof record.provider !== "string" ||
        typeof record.model_id !== "string" ||
        typeof record.configured !== "boolean" ||
        !Array.isArray(record.fields)
      ) {
        continue
      }
      out.push({
        provider: record.provider,
        modelId: record.model_id,
        configured: record.configured,
        fields: record.fields.filter((f): f is string => typeof f === "string"),
      })
    }
    return out
  } catch {
    return null
  }
}

export async function putCloudCredentials(
  provider: string,
  fields: Record<string, string>,
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${baseUrl}/cloud-credentials`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider, fields }),
      signal,
    })
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `save failed (${res.status})`),
      }
    }
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "save failed",
    }
  }
}

export async function deleteCloudCredentials(
  provider: string,
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `${baseUrl}/cloud-credentials/${encodeURIComponent(provider)}`,
      { method: "DELETE", cache: "no-store", signal }
    )
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `clear failed (${res.status})`),
      }
    }
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "clear failed",
    }
  }
}

export function formatModelSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B"
  const kb = bytes / 1024
  const mb = kb / 1024
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`
  if (mb >= 10) return `${Math.round(mb)} MB`
  if (mb >= 1) return `${mb.toFixed(1)} MB`
  if (kb >= 1) return `${Math.round(kb)} KB`
  return `${Math.round(bytes)} B`
}

export type ComputeBackend = "cpu" | "cuda" | "rocm" | "mps"

export type HardwareDevice = {
  computeBackend: ComputeBackend
  deviceName: string
}

export type HardwareWarning = {
  code: string
  message: string
}

export type HardwareSnapshot = {
  available: HardwareDevice[]
  selected: HardwareDevice
  forceCpu: boolean
  computeBackend: ComputeBackend
  deviceName: string
  torchBuild: string | null
  warnings: HardwareWarning[]
}

function parseBackend(value: unknown): ComputeBackend | null {
  if (
    value === "cpu" ||
    value === "cuda" ||
    value === "rocm" ||
    value === "mps"
  ) {
    return value
  }
  return null
}

function parseHardwareDevice(raw: unknown): HardwareDevice | null {
  if (typeof raw !== "object" || raw === null) return null
  const record = raw as Record<string, unknown>
  const backend = parseBackend(record.compute_backend)
  const name = record.device_name
  if (!backend || typeof name !== "string") return null
  return { computeBackend: backend, deviceName: name }
}

export async function fetchHardware(
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<HardwareSnapshot | null> {
  try {
    const res = await fetch(`${baseUrl}/hardware`, {
      method: "GET",
      cache: "no-store",
      signal,
    })
    if (!res.ok) return null
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) return null
    const record = body as Record<string, unknown>
    const selected = parseHardwareDevice(record.selected)
    const backend = parseBackend(record.compute_backend)
    const deviceName = record.device_name
    if (!selected || !backend || typeof deviceName !== "string") return null
    const availableRaw = record.available
    const available: HardwareDevice[] = []
    if (Array.isArray(availableRaw)) {
      for (const row of availableRaw) {
        const device = parseHardwareDevice(row)
        if (device) available.push(device)
      }
    }
    const warnings: HardwareWarning[] = []
    if (Array.isArray(record.warnings)) {
      for (const row of record.warnings) {
        if (typeof row !== "object" || row === null) continue
        const w = row as Record<string, unknown>
        if (typeof w.code === "string" && typeof w.message === "string") {
          warnings.push({ code: w.code, message: w.message })
        }
      }
    }
    return {
      available,
      selected,
      forceCpu: record.force_cpu === true,
      computeBackend: backend,
      deviceName,
      torchBuild:
        typeof record.torch_build === "string" ? record.torch_build : null,
      warnings,
    }
  } catch {
    return null
  }
}

export async function setHelperForceCpu(
  forceCpu: boolean,
  baseUrl: string = HELPER_BASE_URL
): Promise<HardwareSnapshot | null> {
  try {
    const res = await fetch(`${baseUrl}/hardware/force-cpu`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ force_cpu: forceCpu }),
    })
    if (!res.ok) return null
    // Re-read via GET so parsing stays in one place.
    return fetchHardware(baseUrl)
  } catch {
    return null
  }
}

export type HelperJob = {
  id: string
  text: string
  voiceId: string
  engineVoiceId: string
  modelId: string
  sourceId: string | null
  savedPickId: string | null
  chapter: number | null
  playlistId: string | null
  status: string
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
  audioPath: string | null
  error: string | null
  computeBackend: string | null
  deviceName: string | null
  wordCount: number
  durationSeconds: number | null
  /** Current phase label (queued / translating / synthesizing); null falls back to status. */
  phase: string | null
  /** 0–1 progress for the current phase; 0 when waiting/queued. */
  progress: number
}

export function parseJob(raw: unknown): HelperJob | null {
  if (typeof raw !== "object" || raw === null) return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== "string" || typeof r.status !== "string") return null
  const progress =
    typeof r.progress === "number" && Number.isFinite(r.progress)
      ? Math.max(0, Math.min(1, r.progress))
      : 0
  return {
    id: r.id,
    text: typeof r.text === "string" ? r.text : "",
    voiceId: typeof r.voice_id === "string" ? r.voice_id : "",
    engineVoiceId: typeof r.engine_voice_id === "string" ? r.engine_voice_id : "",
    modelId: typeof r.model_id === "string" ? r.model_id : "",
    sourceId: typeof r.source_id === "string" ? r.source_id : null,
    savedPickId: typeof r.saved_pick_id === "string" ? r.saved_pick_id : null,
    chapter: typeof r.chapter === "number" ? r.chapter : null,
    playlistId: typeof r.playlist_id === "string" ? r.playlist_id : null,
    status: r.status,
    createdAt: typeof r.created_at === "string" ? r.created_at : "",
    startedAt: typeof r.started_at === "string" ? r.started_at : null,
    finishedAt: typeof r.finished_at === "string" ? r.finished_at : null,
    audioPath: typeof r.audio_path === "string" ? r.audio_path : null,
    error: typeof r.error === "string" ? r.error : null,
    computeBackend:
      typeof r.compute_backend === "string" ? r.compute_backend : null,
    deviceName: typeof r.device_name === "string" ? r.device_name : null,
    wordCount: typeof r.word_count === "number" ? r.word_count : 0,
    durationSeconds:
      typeof r.duration_seconds === "number" ? r.duration_seconds : null,
    phase: typeof r.phase === "string" ? r.phase : null,
    progress,
  }
}

export type JobsSnapshot = {
  jobs: HelperJob[]
  paused: boolean
}

export async function fetchJobs(
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<JobsSnapshot | null> {
  try {
    const res = await fetch(`${baseUrl}/jobs`, {
      method: "GET",
      cache: "no-store",
      signal,
    })
    if (!res.ok) return null
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) return null
    const jobs = (body as Record<string, unknown>).jobs
    if (!Array.isArray(jobs)) return null
    return {
      jobs: jobs.map(parseJob).filter((j): j is HelperJob => j !== null),
      paused: Boolean((body as Record<string, unknown>).paused),
    }
  } catch {
    return null
  }
}

async function postJobsControl(
  action: "pause" | "resume"
): Promise<{ ok: true; snapshot: JobsSnapshot } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${HELPER_BASE_URL}/jobs/${action}`, {
      method: "POST",
    })
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `${action} failed (${res.status})`),
      }
    }
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) {
      return { ok: false, error: `invalid ${action} response` }
    }
    const jobs = (body as Record<string, unknown>).jobs
    if (!Array.isArray(jobs)) {
      return { ok: false, error: `invalid ${action} response` }
    }
    return {
      ok: true,
      snapshot: {
        jobs: jobs.map(parseJob).filter((j): j is HelperJob => j !== null),
        paused: Boolean((body as Record<string, unknown>).paused),
      },
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : `${action} failed`,
    }
  }
}

export async function pauseHelperJobs(): Promise<
  { ok: true; snapshot: JobsSnapshot } | { ok: false; error: string }
> {
  return postJobsControl("pause")
}

export async function resumeHelperJobs(): Promise<
  { ok: true; snapshot: JobsSnapshot } | { ok: false; error: string }
> {
  return postJobsControl("resume")
}

export async function createHelperJob(input: {
  text: string
  voiceId: string
  engineVoiceId: string
  modelId: string
  sourceId?: string | null
  savedPickId?: string | null
  chapter?: number | null
  playlistId?: string | null
  wordTimestamps?: boolean
}): Promise<{ ok: true; job: HelperJob } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${HELPER_BASE_URL}/jobs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        text: input.text,
        voice_id: input.voiceId,
        engine_voice_id: input.engineVoiceId,
        model_id: input.modelId,
        source_id: input.sourceId ?? null,
        saved_pick_id: input.savedPickId ?? null,
        chapter: input.chapter ?? null,
        playlist_id: input.playlistId ?? null,
        word_timestamps: input.wordTimestamps ?? false,
      }),
    })
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `job failed (${res.status})`),
      }
    }
    const job = parseJob(await res.json())
    if (!job) return { ok: false, error: "invalid job response" }
    return { ok: true, job }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "job failed",
    }
  }
}

export type ContentSearchResult = {
  novelKey: string
  title: string
}

export async function helperSearchNovels(input: {
  adapter: Record<string, unknown>
  query: string
  page?: number
  /** Site language filter (Phoenix country_id, etc.). */
  languageFilter?: string | null
}): Promise<
  { ok: true; results: ContentSearchResult[] } | { ok: false; error: string }
> {
  try {
    const res = await fetch(`${HELPER_BASE_URL}/content/search`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        adapter: input.adapter,
        query: input.query,
        page: input.page ?? 1,
        languageFilter: input.languageFilter ?? undefined,
      }),
    })
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `search failed (${res.status})`),
      }
    }
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) {
      return { ok: false, error: "invalid search response" }
    }
    const raw = (body as Record<string, unknown>).results
    if (!Array.isArray(raw)) return { ok: false, error: "invalid search response" }
    const results: ContentSearchResult[] = []
    for (const item of raw) {
      if (typeof item !== "object" || item === null) continue
      const r = item as Record<string, unknown>
      if (typeof r.novelKey !== "string" || typeof r.title !== "string") continue
      results.push({ novelKey: r.novelKey, title: r.title })
    }
    return { ok: true, results }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "search failed",
    }
  }
}

export async function helperFetchChapter(input: {
  adapter: Record<string, unknown>
  novelKey: string
  chapter: number
  /** When set, helper scrapes then Google-translates (langselector path). */
  languageCode?: string | null
}): Promise<
  | { ok: true; text: string; title: string; languageCode?: string }
  | { ok: false; error: string }
> {
  try {
    const payload: Record<string, unknown> = {
      adapter: input.adapter,
      novelKey: input.novelKey,
      chapter: input.chapter,
    }
    const languageCode = input.languageCode?.trim()
    if (languageCode) payload.languageCode = languageCode

    const res = await fetch(`${HELPER_BASE_URL}/content/chapter`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `chapter failed (${res.status})`),
      }
    }
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) {
      return { ok: false, error: "invalid chapter response" }
    }
    const r = body as Record<string, unknown>
    if (typeof r.text !== "string" || !r.text.trim()) {
      return { ok: false, error: "chapter response missing text" }
    }
    return {
      ok: true,
      text: r.text,
      title: typeof r.title === "string" ? r.title : `Chapter ${input.chapter}`,
      ...(typeof r.languageCode === "string" && r.languageCode
        ? { languageCode: r.languageCode }
        : {}),
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "chapter failed",
    }
  }
}

export type ContentLanguageResult = {
  code: string
  label: string
}

export async function helperFetchLanguages(input: {
  adapter: Record<string, unknown>
  novelKey: string
  chapter?: number
}): Promise<
  | { ok: true; languages: ContentLanguageResult[] }
  | { ok: false; error: string }
> {
  try {
    const res = await fetch(`${HELPER_BASE_URL}/content/languages`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        adapter: input.adapter,
        novelKey: input.novelKey,
        chapter: input.chapter ?? 1,
      }),
    })
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `languages failed (${res.status})`),
      }
    }
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) {
      return { ok: false, error: "invalid languages response" }
    }
    const raw = (body as Record<string, unknown>).languages
    if (!Array.isArray(raw)) {
      return { ok: false, error: "invalid languages response" }
    }
    const languages: ContentLanguageResult[] = []
    for (const item of raw) {
      if (typeof item !== "object" || item === null) continue
      const row = item as Record<string, unknown>
      if (typeof row.code !== "string" || typeof row.label !== "string") continue
      const code = row.code.trim()
      const label = row.label.trim()
      if (!code || !label) continue
      languages.push({ code, label })
    }
    return { ok: true, languages }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "languages failed",
    }
  }
}

export async function helperTranslate(input: {
  text: string
  languageCode: string
}): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${HELPER_BASE_URL}/content/translate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        text: input.text,
        languageCode: input.languageCode,
      }),
    })
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `translate failed (${res.status})`),
      }
    }
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) {
      return { ok: false, error: "invalid translate response" }
    }
    const text = (body as Record<string, unknown>).text
    if (typeof text !== "string" || !text.trim()) {
      return { ok: false, error: "translate response missing text" }
    }
    return { ok: true, text }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "translate failed",
    }
  }
}

/** Browser URL for a succeeded job's WAV (helper FileResponse). */
export function helperJobAudioUrl(
  jobId: string,
  baseUrl: string = HELPER_BASE_URL
): string {
  return `${baseUrl}/jobs/${encodeURIComponent(jobId)}/audio`
}

export type HelperProcessedItem = {
  id: string
  text: string
  voiceId: string
  modelId: string
  audioPath: string
  timelinePath: string | null
  finishedAt: string | null
  wordCount: number
  durationSeconds: number | null
  computeBackend: string | null
  deviceName: string | null
  sourceId: string | null
  savedPickId: string | null
  chapter: number | null
}

export type HelperPlaylist = {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  trackCount: number
  totalDurationSeconds: number
}

export type HelperPlaylistItem = {
  playlistId: string
  runId: string
  position: number
  text: string
  voiceId: string
  modelId: string
  durationSeconds: number | null
  wordCount: number
  sourceId: string | null
  chapter: number | null
  finishedAt: string | null
}

function parseProcessed(raw: unknown): HelperProcessedItem | null {
  if (typeof raw !== "object" || raw === null) return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== "string") return null
  if (typeof r.audio_path !== "string" || !r.audio_path) return null
  return {
    id: r.id,
    text: typeof r.text === "string" ? r.text : "",
    voiceId: typeof r.voice_id === "string" ? r.voice_id : "",
    modelId: typeof r.model_id === "string" ? r.model_id : "",
    audioPath: r.audio_path,
    timelinePath: typeof r.timeline_path === "string" ? r.timeline_path : null,
    finishedAt: typeof r.finished_at === "string" ? r.finished_at : null,
    wordCount: typeof r.word_count === "number" ? r.word_count : 0,
    durationSeconds:
      typeof r.duration_seconds === "number" ? r.duration_seconds : null,
    computeBackend:
      typeof r.compute_backend === "string" ? r.compute_backend : null,
    deviceName: typeof r.device_name === "string" ? r.device_name : null,
    sourceId: typeof r.source_id === "string" ? r.source_id : null,
    savedPickId: typeof r.saved_pick_id === "string" ? r.saved_pick_id : null,
    chapter: typeof r.chapter === "number" ? r.chapter : null,
  }
}

function parsePlaylist(raw: unknown): HelperPlaylist | null {
  if (typeof raw !== "object" || raw === null) return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== "string" || typeof r.name !== "string") return null
  return {
    id: r.id,
    name: r.name,
    createdAt: typeof r.created_at === "string" ? r.created_at : "",
    updatedAt: typeof r.updated_at === "string" ? r.updated_at : "",
    trackCount: typeof r.track_count === "number" ? r.track_count : 0,
    totalDurationSeconds:
      typeof r.total_duration_seconds === "number"
        ? r.total_duration_seconds
        : 0,
  }
}

function parsePlaylistItem(raw: unknown): HelperPlaylistItem | null {
  if (typeof raw !== "object" || raw === null) return null
  const r = raw as Record<string, unknown>
  if (typeof r.run_id !== "string") return null
  return {
    playlistId: typeof r.playlist_id === "string" ? r.playlist_id : "",
    runId: r.run_id,
    position: typeof r.position === "number" ? r.position : 0,
    text: typeof r.text === "string" ? r.text : "",
    voiceId: typeof r.voice_id === "string" ? r.voice_id : "",
    modelId: typeof r.model_id === "string" ? r.model_id : "",
    durationSeconds:
      typeof r.duration_seconds === "number" ? r.duration_seconds : null,
    wordCount: typeof r.word_count === "number" ? r.word_count : 0,
    sourceId: typeof r.source_id === "string" ? r.source_id : null,
    chapter: typeof r.chapter === "number" ? r.chapter : null,
    finishedAt: typeof r.finished_at === "string" ? r.finished_at : null,
  }
}

export async function fetchProcessed(
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal,
  limit: number = 100
): Promise<HelperProcessedItem[] | null> {
  try {
    const res = await fetch(
      `${baseUrl}/processed?limit=${encodeURIComponent(String(limit))}`,
      { method: "GET", cache: "no-store", signal }
    )
    if (!res.ok) return null
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) return null
    const items = (body as Record<string, unknown>).items
    if (!Array.isArray(items)) return null
    return items
      .map(parseProcessed)
      .filter((i): i is HelperProcessedItem => i !== null)
  } catch {
    return null
  }
}

export async function fetchProcessedItem(
  runId: string,
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<HelperProcessedItem | null> {
  try {
    const res = await fetch(
      `${baseUrl}/processed/${encodeURIComponent(runId)}`,
      { method: "GET", cache: "no-store", signal }
    )
    if (!res.ok) return null
    return parseProcessed(await res.json())
  } catch {
    return null
  }
}

export async function fetchProcessedTimeline(
  runId: string,
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<unknown | null> {
  try {
    const res = await fetch(
      `${baseUrl}/processed/${encodeURIComponent(runId)}/timeline`,
      { method: "GET", cache: "no-store", signal }
    )
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

export async function deleteProcessed(
  runId: string,
  baseUrl: string = HELPER_BASE_URL
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `${baseUrl}/processed/${encodeURIComponent(runId)}`,
      { method: "DELETE" }
    )
    if (!res.ok) {
      return { ok: false, error: `Delete failed (${res.status})` }
    }
    return { ok: true }
  } catch {
    return { ok: false, error: "Helper unreachable" }
  }
}

/** Browser URL for a persisted processed WAV. */
export function helperProcessedAudioUrl(
  runId: string,
  baseUrl: string = HELPER_BASE_URL
): string {
  return `${baseUrl}/processed/${encodeURIComponent(runId)}/audio`
}

export async function fetchPlaylists(
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<HelperPlaylist[] | null> {
  try {
    const res = await fetch(`${baseUrl}/playlists`, {
      method: "GET",
      cache: "no-store",
      signal,
    })
    if (!res.ok) return null
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) return null
    const items = (body as Record<string, unknown>).items
    if (!Array.isArray(items)) return null
    return items
      .map(parsePlaylist)
      .filter((i): i is HelperPlaylist => i !== null)
  } catch {
    return null
  }
}

export async function createPlaylist(
  name: string,
  baseUrl: string = HELPER_BASE_URL
): Promise<{ ok: true; playlist: HelperPlaylist } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${baseUrl}/playlists`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    })
    if (!res.ok) return { ok: false, error: `Create failed (${res.status})` }
    const playlist = parsePlaylist(await res.json())
    if (!playlist) return { ok: false, error: "Invalid playlist response" }
    return { ok: true, playlist }
  } catch {
    return { ok: false, error: "Helper unreachable" }
  }
}

export async function updatePlaylist(
  playlistId: string,
  name: string,
  baseUrl: string = HELPER_BASE_URL
): Promise<{ ok: true; playlist: HelperPlaylist } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `${baseUrl}/playlists/${encodeURIComponent(playlistId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      }
    )
    if (!res.ok) return { ok: false, error: `Update failed (${res.status})` }
    const playlist = parsePlaylist(await res.json())
    if (!playlist) return { ok: false, error: "Invalid playlist response" }
    return { ok: true, playlist }
  } catch {
    return { ok: false, error: "Helper unreachable" }
  }
}

export async function deletePlaylist(
  playlistId: string,
  baseUrl: string = HELPER_BASE_URL
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `${baseUrl}/playlists/${encodeURIComponent(playlistId)}`,
      { method: "DELETE" }
    )
    if (!res.ok) return { ok: false, error: `Delete failed (${res.status})` }
    return { ok: true }
  } catch {
    return { ok: false, error: "Helper unreachable" }
  }
}

export async function fetchPlaylistItems(
  playlistId: string,
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<HelperPlaylistItem[] | null> {
  try {
    const res = await fetch(
      `${baseUrl}/playlists/${encodeURIComponent(playlistId)}/items`,
      { method: "GET", cache: "no-store", signal }
    )
    if (!res.ok) return null
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) return null
    const items = (body as Record<string, unknown>).items
    if (!Array.isArray(items)) return null
    return items
      .map(parsePlaylistItem)
      .filter((i): i is HelperPlaylistItem => i !== null)
  } catch {
    return null
  }
}

export async function addToPlaylist(
  playlistId: string,
  runId: string,
  baseUrl: string = HELPER_BASE_URL
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `${baseUrl}/playlists/${encodeURIComponent(playlistId)}/items`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ run_id: runId }),
      }
    )
    if (!res.ok) return { ok: false, error: `Add failed (${res.status})` }
    return { ok: true }
  } catch {
    return { ok: false, error: "Helper unreachable" }
  }
}

export async function removeFromPlaylist(
  playlistId: string,
  runId: string,
  baseUrl: string = HELPER_BASE_URL
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `${baseUrl}/playlists/${encodeURIComponent(playlistId)}/items/${encodeURIComponent(runId)}`,
      { method: "DELETE" }
    )
    if (!res.ok) return { ok: false, error: `Remove failed (${res.status})` }
    return { ok: true }
  } catch {
    return { ok: false, error: "Helper unreachable" }
  }
}

export async function reorderPlaylistItems(
  playlistId: string,
  runIds: string[],
  baseUrl: string = HELPER_BASE_URL
): Promise<{ ok: true; items: HelperPlaylistItem[] } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `${baseUrl}/playlists/${encodeURIComponent(playlistId)}/items`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ run_ids: runIds }),
      }
    )
    if (!res.ok) return { ok: false, error: `Reorder failed (${res.status})` }
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) {
      return { ok: false, error: "Invalid reorder response" }
    }
    const items = (body as Record<string, unknown>).items
    if (!Array.isArray(items)) {
      return { ok: false, error: "Invalid reorder response" }
    }
    return {
      ok: true,
      items: items
        .map(parsePlaylistItem)
        .filter((i): i is HelperPlaylistItem => i !== null),
    }
  } catch {
    return { ok: false, error: "Helper unreachable" }
  }
}

export async function stopHelperJob(
  jobId: string
): Promise<{ ok: true; job: HelperJob } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `${HELPER_BASE_URL}/jobs/${encodeURIComponent(jobId)}/stop`,
      { method: "POST" }
    )
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `stop failed (${res.status})`),
      }
    }
    const job = parseJob(await res.json())
    if (!job) return { ok: false, error: "invalid stop response" }
    return { ok: true, job }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "stop failed",
    }
  }
}

export async function retryHelperJob(
  jobId: string
): Promise<{ ok: true; job: HelperJob } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `${HELPER_BASE_URL}/jobs/${encodeURIComponent(jobId)}/retry`,
      { method: "POST" }
    )
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `retry failed (${res.status})`),
      }
    }
    const job = parseJob(await res.json())
    if (!job) return { ok: false, error: "invalid retry response" }
    return { ok: true, job }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "retry failed",
    }
  }
}

export async function removeHelperJob(
  jobId: string
): Promise<{ ok: true; jobId: string } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `${HELPER_BASE_URL}/jobs/${encodeURIComponent(jobId)}`,
      { method: "DELETE" }
    )
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `remove failed (${res.status})`),
      }
    }
    return { ok: true, jobId }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "remove failed",
    }
  }
}

export type StorageSummary = {
  dataDir: string
  totalBytes: number
  byKind: Record<string, number>
}

export type StorageProcessedItem = HelperProcessedItem & {
  sizeBytes: number
  audioBytes: number
}

export type StorageVoiceSample = {
  voiceId: string
  kind: "processed" | "original" | string
  filename: string
  path: string
  sizeBytes: number
  modifiedAt: number | null
}

function parseStorageSummary(raw: unknown): StorageSummary | null {
  if (typeof raw !== "object" || raw === null) return null
  const r = raw as Record<string, unknown>
  const byKindRaw = r.by_kind
  if (typeof byKindRaw !== "object" || byKindRaw === null) return null
  const byKind: Record<string, number> = {}
  for (const [key, value] of Object.entries(byKindRaw)) {
    if (typeof value === "number") byKind[key] = value
  }
  return {
    dataDir: typeof r.data_dir === "string" ? r.data_dir : "",
    totalBytes: typeof r.total_bytes === "number" ? r.total_bytes : 0,
    byKind,
  }
}

export async function fetchStorageSummary(
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<StorageSummary | null> {
  try {
    const res = await fetch(`${baseUrl}/storage/summary`, {
      method: "GET",
      cache: "no-store",
      signal,
    })
    if (!res.ok) return null
    return parseStorageSummary(await res.json())
  } catch {
    return null
  }
}

export async function fetchStorageProcessed(
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<StorageProcessedItem[] | null> {
  try {
    const res = await fetch(`${baseUrl}/storage/processed`, {
      method: "GET",
      cache: "no-store",
      signal,
    })
    if (!res.ok) return null
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) return null
    const items = (body as Record<string, unknown>).items
    if (!Array.isArray(items)) return null
    return items
      .map((raw) => {
        const item = parseProcessed(raw)
        if (!item) return null
        const r = raw as Record<string, unknown>
        return {
          ...item,
          sizeBytes: typeof r.size_bytes === "number" ? r.size_bytes : 0,
          audioBytes: typeof r.audio_bytes === "number" ? r.audio_bytes : 0,
        }
      })
      .filter((i): i is StorageProcessedItem => i !== null)
  } catch {
    return null
  }
}

export async function fetchStorageVoiceSamples(
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<StorageVoiceSample[] | null> {
  try {
    const res = await fetch(`${baseUrl}/storage/voice-samples`, {
      method: "GET",
      cache: "no-store",
      signal,
    })
    if (!res.ok) return null
    const body: unknown = await res.json()
    if (typeof body !== "object" || body === null) return null
    const items = (body as Record<string, unknown>).items
    if (!Array.isArray(items)) return null
    return items
      .map((raw) => {
        if (typeof raw !== "object" || raw === null) return null
        const r = raw as Record<string, unknown>
        if (typeof r.voice_id !== "string" || typeof r.kind !== "string") {
          return null
        }
        return {
          voiceId: r.voice_id,
          kind: r.kind,
          filename: typeof r.filename === "string" ? r.filename : "",
          path: typeof r.path === "string" ? r.path : "",
          sizeBytes: typeof r.size_bytes === "number" ? r.size_bytes : 0,
          modifiedAt:
            typeof r.modified_at === "number" ? r.modified_at : null,
        }
      })
      .filter((i): i is StorageVoiceSample => i !== null)
  } catch {
    return null
  }
}

export async function deleteStorageVoiceSample(
  voiceId: string,
  kind: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `${HELPER_BASE_URL}/storage/voice-samples/${encodeURIComponent(voiceId)}/${encodeURIComponent(kind)}`,
      { method: "DELETE" }
    )
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `delete failed (${res.status})`),
      }
    }
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "delete failed",
    }
  }
}

export function formatDeviceLabel(snapshot: HardwareSnapshot | null): string {
  if (!snapshot) return "Device unknown"
  const backend = snapshot.computeBackend
  if (backend === "cpu") return "CPU"
  if (backend === "cuda") return `GPU · NVIDIA · ${snapshot.deviceName}`
  if (backend === "rocm") return `GPU · AMD · ${snapshot.deviceName}`
  if (backend === "mps") return `GPU · Apple · ${snapshot.deviceName}`
  return snapshot.deviceName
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

export type YoutubeAuthStatus = {
  configured: boolean
  connected: boolean
  status: string
  authUrl: string | null
  error: string | null
  channelTitle: string | null
  hint: string | null
}

export type YoutubeExportStatus =
  | "waiting"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled"

export type YoutubeExport = {
  id: string
  playlistId: string | null
  runIds: string[]
  style: Record<string, unknown>
  title: string
  description: string
  status: YoutubeExportStatus
  progress: number
  error: string | null
  videoPath: string | null
  youtubeVideoId: string | null
  youtubeUrl: string | null
  createdAt: string | null
  startedAt: string | null
  finishedAt: string | null
}

function parseYoutubeAuth(raw: unknown): YoutubeAuthStatus | null {
  if (typeof raw !== "object" || raw === null) return null
  const r = raw as Record<string, unknown>
  return {
    configured: Boolean(r.configured),
    connected: Boolean(r.connected),
    status: typeof r.status === "string" ? r.status : "idle",
    authUrl: typeof r.auth_url === "string" ? r.auth_url : null,
    error: typeof r.error === "string" ? r.error : null,
    channelTitle:
      typeof r.channel_title === "string" ? r.channel_title : null,
    hint: typeof r.hint === "string" ? r.hint : null,
  }
}

function parseYoutubeExport(raw: unknown): YoutubeExport | null {
  if (typeof raw !== "object" || raw === null) return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== "string") return null
  const statusRaw = typeof r.status === "string" ? r.status : "waiting"
  const status: YoutubeExportStatus =
    statusRaw === "running" ||
    statusRaw === "succeeded" ||
    statusRaw === "failed" ||
    statusRaw === "cancelled" ||
    statusRaw === "waiting"
      ? statusRaw
      : "waiting"
  return {
    id: r.id,
    playlistId: typeof r.playlist_id === "string" ? r.playlist_id : null,
    runIds: Array.isArray(r.run_ids)
      ? r.run_ids.filter((id): id is string => typeof id === "string")
      : [],
    style:
      typeof r.style === "object" && r.style !== null
        ? (r.style as Record<string, unknown>)
        : {},
    title: typeof r.title === "string" ? r.title : "",
    description: typeof r.description === "string" ? r.description : "",
    status,
    progress: typeof r.progress === "number" ? r.progress : 0,
    error: typeof r.error === "string" ? r.error : null,
    videoPath: typeof r.video_path === "string" ? r.video_path : null,
    youtubeVideoId:
      typeof r.youtube_video_id === "string" ? r.youtube_video_id : null,
    youtubeUrl: typeof r.youtube_url === "string" ? r.youtube_url : null,
    createdAt: typeof r.created_at === "string" ? r.created_at : null,
    startedAt: typeof r.started_at === "string" ? r.started_at : null,
    finishedAt: typeof r.finished_at === "string" ? r.finished_at : null,
  }
}

export async function fetchYoutubeAuthStatus(
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<YoutubeAuthStatus | null> {
  try {
    const res = await fetch(`${baseUrl}/youtube/auth`, {
      method: "GET",
      cache: "no-store",
      signal,
    })
    if (!res.ok) return null
    return parseYoutubeAuth(await res.json())
  } catch {
    return null
  }
}

export async function startYoutubeAuth(
  baseUrl: string = HELPER_BASE_URL
): Promise<
  { ok: true; status: YoutubeAuthStatus } | { ok: false; error: string }
> {
  try {
    const res = await fetch(`${baseUrl}/youtube/auth`, { method: "POST" })
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `auth failed (${res.status})`),
      }
    }
    const status = parseYoutubeAuth(await res.json())
    if (!status) return { ok: false, error: "invalid auth response" }
    return { ok: true, status }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "auth failed",
    }
  }
}

export async function disconnectYoutubeAuth(
  baseUrl: string = HELPER_BASE_URL
): Promise<
  { ok: true; status: YoutubeAuthStatus } | { ok: false; error: string }
> {
  try {
    const res = await fetch(`${baseUrl}/youtube/auth`, { method: "DELETE" })
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `disconnect failed (${res.status})`),
      }
    }
    const status = parseYoutubeAuth(await res.json())
    if (!status) return { ok: false, error: "invalid auth response" }
    return { ok: true, status }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "disconnect failed",
    }
  }
}

export async function createYoutubeExport(
  body: {
    playlistId?: string | null
    runIds: string[]
    style: Record<string, unknown>
    title: string
    description?: string
  },
  baseUrl: string = HELPER_BASE_URL
): Promise<{ ok: true; export: YoutubeExport } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${baseUrl}/youtube/exports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        playlist_id: body.playlistId ?? null,
        run_ids: body.runIds,
        style: body.style,
        title: body.title,
        description: body.description ?? "",
      }),
    })
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `export failed (${res.status})`),
      }
    }
    const item = parseYoutubeExport(await res.json())
    if (!item) return { ok: false, error: "invalid export response" }
    return { ok: true, export: item }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "export failed",
    }
  }
}

export async function fetchYoutubeExport(
  exportId: string,
  baseUrl: string = HELPER_BASE_URL,
  signal?: AbortSignal
): Promise<YoutubeExport | null> {
  try {
    const res = await fetch(
      `${baseUrl}/youtube/exports/${encodeURIComponent(exportId)}`,
      { method: "GET", cache: "no-store", signal }
    )
    if (!res.ok) return null
    return parseYoutubeExport(await res.json())
  } catch {
    return null
  }
}

export async function cancelYoutubeExport(
  exportId: string,
  baseUrl: string = HELPER_BASE_URL
): Promise<{ ok: true; export: YoutubeExport } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `${baseUrl}/youtube/exports/${encodeURIComponent(exportId)}/cancel`,
      { method: "POST" }
    )
    if (!res.ok) {
      return {
        ok: false,
        error: await readHelperError(res, `cancel failed (${res.status})`),
      }
    }
    const item = parseYoutubeExport(await res.json())
    if (!item) return { ok: false, error: "invalid export response" }
    return { ok: true, export: item }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "cancel failed",
    }
  }
}
