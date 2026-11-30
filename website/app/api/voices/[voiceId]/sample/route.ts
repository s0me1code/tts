import { getVoiceSampleObjectKey } from "@/db/voices"
import type { VoiceSampleKind } from "@/db/voice-types"
import { getOptionalAccount } from "@/lib/auth"
import { r2GetObject } from "@/lib/r2"

export const runtime = "nodejs"

function parseKind(value: string | null): VoiceSampleKind | null {
  if (value === "original" || value === "processed") return value
  return null
}

export async function GET(
  request: Request,
  context: { params: Promise<{ voiceId: string }> }
) {
  const { voiceId } = await context.params
  const kind = parseKind(new URL(request.url).searchParams.get("kind"))
  if (!kind) {
    return new Response("kind must be original or processed", { status: 400 })
  }

  const account = await getOptionalAccount()
  const key = await getVoiceSampleObjectKey(
    voiceId,
    kind,
    account?.id ?? null
  )
  if (!key) {
    return new Response("sample not found", { status: 404 })
  }

  try {
    const { body, contentType } = await r2GetObject(key)
    if (!body) {
      return new Response("empty object", { status: 404 })
    }
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": contentType || "audio/mpeg",
        "Cache-Control":
          account?.id != null
            ? "private, max-age=3600"
            : "public, max-age=86400, immutable",
      },
    })
  } catch (error) {
    console.error("r2 get failed", key, error)
    return new Response("failed to fetch sample", { status: 502 })
  }
}
