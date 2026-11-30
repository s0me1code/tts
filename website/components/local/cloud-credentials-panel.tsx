"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useHelperStatus } from "@/hooks/use-helper-status"
import {
  deleteCloudCredentials,
  fetchCloudCredentialStatus,
  putCloudCredentials,
  type CloudCredentialStatus,
} from "@/lib/helper"

const FIELD_LABELS: Record<string, string> = {
  speech_key: "Speech key",
  speech_region: "Speech region",
  credentials_json: "Service account JSON",
  access_key_id: "Access key ID",
  secret_access_key: "Secret access key",
  region: "Region",
}

export function CloudCredentialsPanel() {
  const { state } = useHelperStatus()
  const [rows, setRows] = React.useState<CloudCredentialStatus[]>([])
  const [drafts, setDrafts] = React.useState<Record<string, Record<string, string>>>(
    {}
  )
  const [busy, setBusy] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const refresh = React.useCallback(async () => {
    if (state !== "connected") {
      setRows([])
      return
    }
    const list = await fetchCloudCredentialStatus()
    setRows(list ?? [])
  }, [state])

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  async function onSave(provider: string, fields: string[]) {
    setBusy(provider)
    setError(null)
    const values = drafts[provider] ?? {}
    const payload: Record<string, string> = {}
    for (const field of fields) {
      payload[field] = values[field] ?? ""
    }
    const result = await putCloudCredentials(provider, payload)
    setBusy(null)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setDrafts((prev) => ({ ...prev, [provider]: {} }))
    await refresh()
  }

  async function onClear(provider: string) {
    setBusy(provider)
    setError(null)
    const result = await deleteCloudCredentials(provider)
    setBusy(null)
    if (!result.ok) {
      setError(result.error)
      return
    }
    await refresh()
  }

  if (state !== "connected") {
    return (
      <section
        className="rounded-xl border border-border bg-card p-4"
        data-testid="cloud-credentials-panel"
      >
        <h2 className="font-heading text-base font-medium">Cloud BYO keys</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Connect the local helper to store Azure / Google / Polly credentials on
          this machine.
        </p>
      </section>
    )
  }

  return (
    <section
      className="rounded-xl border border-border bg-card p-4"
      data-testid="cloud-credentials-panel"
    >
      <h2 className="font-heading text-base font-medium">Cloud BYO keys</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Keys stay on this helper only. Required to Kitchen-process cloud voices;
        browse samples do not need them.
      </p>
      {error ? (
        <p className="mt-2 text-sm text-destructive" data-testid="cloud-cred-error">
          {error}
        </p>
      ) : null}
      <div className="mt-4 flex flex-col gap-4">
        {rows.map((row) => (
          <div
            key={row.provider}
            className="rounded-lg border border-border p-3"
            data-testid={`cloud-cred-${row.provider}`}
          >
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-medium capitalize">{row.provider}</p>
              <p className="text-sm text-muted-foreground">
                {row.configured ? "Configured" : "Not set"} · {row.modelId}
              </p>
            </div>
            <div className="mt-3 flex flex-col gap-2">
              {row.fields.map((field) => (
                <div key={field} className="flex flex-col gap-1">
                  <Label htmlFor={`${row.provider}-${field}`}>
                    {FIELD_LABELS[field] ?? field}
                  </Label>
                  <Input
                    id={`${row.provider}-${field}`}
                    type={field.includes("key") || field.includes("secret") || field.includes("json") ? "password" : "text"}
                    autoComplete="off"
                    value={drafts[row.provider]?.[field] ?? ""}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [row.provider]: {
                          ...(prev[row.provider] ?? {}),
                          [field]: e.target.value,
                        },
                      }))
                    }
                    placeholder={row.configured ? "(unchanged — paste to replace)" : undefined}
                  />
                </div>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <Button
                type="button"
                size="sm"
                disabled={busy === row.provider}
                onClick={() => void onSave(row.provider, row.fields)}
              >
                Save
              </Button>
              {row.configured ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy === row.provider}
                  onClick={() => void onClear(row.provider)}
                >
                  Clear
                </Button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
