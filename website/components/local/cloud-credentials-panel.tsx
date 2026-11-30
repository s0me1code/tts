"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowDown01Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useHelperStatus } from "@/hooks/use-helper-status"
import {
  deleteCloudCredentials,
  fetchCloudCredentialStatus,
  putCloudCredentials,
  type CloudCredentialStatus,
} from "@/lib/helper"
import { cn } from "@/lib/utils"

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
  const [open, setOpen] = React.useState(false)
  const [rows, setRows] = React.useState<CloudCredentialStatus[]>([])
  const [drafts, setDrafts] = React.useState<
    Record<string, Record<string, string>>
  >({})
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

  const configuredCount = rows.filter((row) => row.configured).length
  const summary =
    state !== "connected"
      ? "Helper offline"
      : rows.length === 0
        ? "No cloud packs"
        : `${configuredCount}/${rows.length} configured`

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="shrink-0 rounded-xl border border-border bg-card"
      data-testid="cloud-credentials-panel"
    >
      <CollapsibleTrigger
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        data-testid="cloud-credentials-toggle"
      >
        <div className="min-w-0">
          <h2 className="font-heading text-base font-medium">Cloud BYO keys</h2>
          <p className="text-sm text-muted-foreground">{summary}</p>
        </div>
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          strokeWidth={2}
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180"
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t border-border px-4 pb-4">
        {state !== "connected" ? (
          <p className="pt-3 text-sm text-muted-foreground">
            Connect the local helper to store Azure / Google / Polly credentials
            on this machine.
          </p>
        ) : (
          <>
            <p className="pt-3 text-sm text-muted-foreground">
              Keys stay on this helper only. Required to Kitchen-process cloud
              voices; browse samples do not need them.
            </p>
            {error ? (
              <p
                className="mt-2 text-sm text-destructive"
                data-testid="cloud-cred-error"
              >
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
                      {row.configured ? "Configured" : "Not set"} ·{" "}
                      {row.modelId}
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
                          type={
                            field.includes("key") ||
                            field.includes("secret") ||
                            field.includes("json")
                              ? "password"
                              : "text"
                          }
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
                          placeholder={
                            row.configured
                              ? "(unchanged — paste to replace)"
                              : undefined
                          }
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
          </>
        )}
      </CollapsibleContent>
    </Collapsible>
  )
}
