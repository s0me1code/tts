import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"

function requiredEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`${name} is required for R2 access`)
  }
  return value
}

export function r2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY
  )
}

export function r2Bucket(): string {
  return process.env.R2_BUCKET || "tts-audio"
}

function client(): S3Client {
  const accountId = requiredEnv("R2_ACCOUNT_ID")
  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: requiredEnv("R2_ACCESS_KEY_ID"),
      secretAccessKey: requiredEnv("R2_SECRET_ACCESS_KEY"),
    },
  })
}

export async function r2ObjectExists(key: string): Promise<boolean> {
  try {
    await client().send(
      new HeadObjectCommand({
        Bucket: r2Bucket(),
        Key: key,
      })
    )
    return true
  } catch {
    return false
  }
}

export async function r2PutObject(
  key: string,
  body: Buffer | Uint8Array,
  contentType: string
): Promise<void> {
  await client().send(
    new PutObjectCommand({
      Bucket: r2Bucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
    })
  )
}

export async function r2GetObject(
  key: string
): Promise<{ body: ReadableStream | null; contentType: string | undefined }> {
  const result = await client().send(
    new GetObjectCommand({
      Bucket: r2Bucket(),
      Key: key,
    })
  )
  const body = result.Body
    ? (result.Body.transformToWebStream() as ReadableStream)
    : null
  return { body, contentType: result.ContentType }
}
