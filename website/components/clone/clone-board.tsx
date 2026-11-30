"use client"

import * as React from "react"
import Link from "next/link"

import { saveClonedVoiceAction } from "@/app/clone/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  CHATTERBOX_LANGUAGE_OPTIONS,
  CHATTERBOX_MODEL_ID,
} from "@/db/chatterbox-voices"
import { useHelperStatus } from "@/hooks/use-helper-status"
import {
  cloneVoiceOnHelper,
  fetchInstalledModels,
} from "@/lib/helper"

type VisibilityChoice = "private" | "public"

export function CloneBoard({ signedIn }: { signedIn: boolean }) {
  const { state } = useHelperStatus()
  const [name, setName] = React.useState("")
  const [language, setLanguage] = React.useState("de")
  const [visibility, setVisibility] =
    React.useState<VisibilityChoice>("private")
  const [file, setFile] = React.useState<File | null>(null)
  const [modelInstalled, setModelInstalled] = React.useState(false)
  const [checkingModel, setCheckingModel] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [success, setSuccess] = React.useState<string | null>(null)
  const [sampleUrl, setSampleUrl] = React.useState<string | null>(null)

  React.useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    async function check() {
      if (state !== "connected") {
        setModelInstalled(false)
        return
      }
      setCheckingModel(true)
      const installed = await fetchInstalledModels(undefined, controller.signal)
      if (cancelled) return
      setCheckingModel(false)
      setModelInstalled(
        Boolean(installed?.some((m) => m.modelId === CHATTERBOX_MODEL_ID))
      )
    }
    void check()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [state])

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setSuccess(null)
    setSampleUrl(null)
    if (!signedIn) {
      setError("Sign in to save a cloned voice.")
      return
    }
    if (state !== "connected") {
      setError("Connect the local helper first.")
      return
    }
    if (!modelInstalled) {
      setError("Install Chatterbox on Local → Models first.")
      return
    }
    if (!file) {
      setError("Choose a reference audio file.")
      return
    }
    const trimmed = name.trim()
    if (!trimmed) {
      setError("Name is required.")
      return
    }

    setBusy(true)
    const clone = await cloneVoiceOnHelper({
      reference: file,
      language,
      name: trimmed,
    })
    if (!clone.ok) {
      setBusy(false)
      setError(clone.error)
      return
    }

    let refBlob: Blob
    let sampleBlob: Blob
    try {
      const [refRes, sampleRes] = await Promise.all([
        fetch(clone.data.refUrl),
        fetch(clone.data.sampleUrl),
      ])
      if (!refRes.ok || !sampleRes.ok) {
        throw new Error("failed to download clone audio from helper")
      }
      refBlob = await refRes.blob()
      sampleBlob = await sampleRes.blob()
    } catch (err) {
      setBusy(false)
      setError(err instanceof Error ? err.message : "download failed")
      return
    }

    const form = new FormData()
    form.set("name", trimmed)
    form.set("engineVoiceId", clone.data.engineVoiceId)
    form.set("language", language)
    form.set("visibility", visibility)
    form.set("ref", new File([refBlob], "original.wav", { type: "audio/wav" }))
    form.set(
      "sample",
      new File([sampleBlob], "processed.wav", { type: "audio/wav" })
    )

    const saved = await saveClonedVoiceAction(form)
    setBusy(false)
    if (!saved.ok) {
      setError(saved.error)
      return
    }

    const objectUrl = URL.createObjectURL(sampleBlob)
    setSampleUrl(objectUrl)
    setSuccess(
      `Saved “${trimmed}” (${visibility}). It appears in Browse Voices and Kitchen.`
    )
    setFile(null)
    setName("")
  }

  React.useEffect(() => {
    return () => {
      if (sampleUrl) URL.revokeObjectURL(sampleUrl)
    }
  }, [sampleUrl])

  const helperReady = state === "connected" && modelInstalled

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 p-4" data-testid="clone-board">
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-2xl font-medium text-foreground">
          Clone
        </h1>
        <p className="text-base text-muted-foreground">
          Create a Chatterbox voice from a short reference clip. This page only
          builds the voice and one sample — chapter synthesis stays in Kitchen.
        </p>
      </div>

      {!signedIn ? (
        <p className="text-base text-muted-foreground">
          <Link href="/sign-in" className="underline underline-offset-4">
            Sign in
          </Link>{" "}
          to save cloned voices.
        </p>
      ) : null}

      {state !== "connected" ? (
        <p className="text-base text-muted-foreground" data-testid="clone-helper-needed">
          Connect the local helper to clone with Chatterbox.
        </p>
      ) : checkingModel ? (
        <p className="text-base text-muted-foreground">Checking Chatterbox install…</p>
      ) : !modelInstalled ? (
        <p className="text-base text-muted-foreground" data-testid="clone-model-needed">
          Install Chatterbox on{" "}
          <Link href="/local/models" className="underline underline-offset-4">
            Local → Models
          </Link>{" "}
          first.
        </p>
      ) : null}

      <form className="flex flex-col gap-4" onSubmit={onSubmit}>
        <div className="flex flex-col gap-2">
          <Label htmlFor="clone-name">Name</Label>
          <Input
            id="clone-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="My cloned voice"
            disabled={busy}
            data-testid="clone-name"
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="clone-language">Language (for sample + Kitchen)</Label>
          <select
            id="clone-language"
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            disabled={busy}
            data-testid="clone-language"
          >
            {CHATTERBOX_LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.tag}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="clone-visibility">Visibility</Label>
          <select
            id="clone-visibility"
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm"
            value={visibility}
            onChange={(e) =>
              setVisibility(e.target.value === "public" ? "public" : "private")
            }
            disabled={busy}
            data-testid="clone-visibility"
          >
            <option value="private">Private</option>
            <option value="public">Public</option>
          </select>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="clone-file">Reference audio</Label>
          <Input
            id="clone-file"
            type="file"
            accept="audio/*,.wav,.mp3,.flac,.ogg"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            disabled={busy}
            data-testid="clone-file"
          />
        </div>

        {error ? (
          <p className="text-base text-destructive" data-testid="clone-error">
            {error}
          </p>
        ) : null}
        {success ? (
          <p className="text-base text-foreground" data-testid="clone-success">
            {success}
          </p>
        ) : null}
        {sampleUrl ? (
          <audio controls src={sampleUrl} className="w-full" data-testid="clone-sample-player" />
        ) : null}

        <Button
          type="submit"
          disabled={busy || !helperReady || !signedIn}
          data-testid="clone-submit"
        >
          {busy ? "Cloning…" : "Create voice + sample"}
        </Button>
      </form>
    </div>
  )
}
