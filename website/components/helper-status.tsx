"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ConnectIcon, CpuIcon, GpuIcon } from "@hugeicons/core-free-icons"

import { Button, buttonVariants } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useHelperStatus } from "@/hooks/use-helper-status"
import {
  HELPER_BASE_URL,
  HELPER_PROTOCOL_URL,
  fetchHardware,
  formatDeviceLabel,
  preferredHelperDownload,
  setHelperForceCpu,
  type HardwareSnapshot,
  type HelperConnectionState,
} from "@/lib/helper"
import { cn } from "@/lib/utils"

function labelFor(
  state: HelperConnectionState,
  version: string | null
): string {
  switch (state) {
    case "checking":
      return "Checking helper…"
    case "connected":
      return version ? `Helper connected · v${version}` : "Helper connected"
    case "not_found":
      return "Helper not installed"
    case "dev_only":
      return "Dev helper only — install prod"
    case "outdated":
      return version ? `Helper outdated · v${version}` : "Helper outdated"
  }
}

function dotClass(state: HelperConnectionState): string {
  switch (state) {
    case "checking":
      return "bg-muted-foreground/50"
    case "connected":
      return "bg-emerald-500"
    case "not_found":
    case "dev_only":
    case "outdated":
      return "bg-destructive"
  }
}

function openHelper() {
  window.location.href = HELPER_PROTOCOL_URL
}

function gpuDevice(hardware: HardwareSnapshot | null) {
  return (
    hardware?.available.find((device) => device.computeBackend !== "cpu") ??
    null
  )
}

function HeaderIconButton({
  label,
  testId,
  disabled,
  onClick,
  children,
}: {
  label: string
  testId?: string
  disabled?: boolean
  onClick?: () => void
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            data-testid={testId}
            aria-label={label}
            title={label}
            disabled={disabled}
            onClick={onClick}
            className={cn(
              "relative inline-flex size-8 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors",
              "hover:bg-muted/60 hover:text-foreground",
              "disabled:pointer-events-none disabled:opacity-50"
            )}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  )
}

/** Header: prod helper connection / install / update actions. */
export function HelperStatus() {
  const { state, health } = useHelperStatus()
  const download = preferredHelperDownload()
  const needsAction =
    state === "not_found" || state === "dev_only" || state === "outdated"
  const [hardware, setHardware] = React.useState<HardwareSnapshot | null>(null)
  const [connectionOpen, setConnectionOpen] = React.useState(false)
  const [deviceOpen, setDeviceOpen] = React.useState(false)
  const [savingDevice, setSavingDevice] = React.useState(false)

  React.useEffect(() => {
    let cancelled = false
    const controller = new AbortController()

    async function refresh() {
      if (state !== "connected") {
        if (!cancelled) setHardware(null)
        return
      }
      const next = await fetchHardware(undefined, controller.signal)
      if (!cancelled) setHardware(next)
    }

    void refresh()
    const id = window.setInterval(() => void refresh(), 5_000)
    return () => {
      cancelled = true
      controller.abort()
      window.clearInterval(id)
    }
  }, [state])

  const version = health?.version ?? null
  const statusLabel = labelFor(state, version)
  const deviceLabel =
    state === "connected"
      ? formatDeviceLabel(hardware)
      : state === "checking"
        ? "Checking device…"
        : "Device offline"
  const gpu = gpuDevice(hardware)
  const usingCpu =
    hardware?.forceCpu === true || hardware?.computeBackend === "cpu"
  const portalUrl = HELPER_BASE_URL.replace(/\/$/, "")

  async function chooseDevice(forceCpu: boolean) {
    setSavingDevice(true)
    const next = await setHelperForceCpu(forceCpu)
    setSavingDevice(false)
    if (next) {
      setHardware(next)
      setDeviceOpen(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <HeaderIconButton
        label={statusLabel}
        testId="helper-connection"
        onClick={() => setConnectionOpen(true)}
      >
        <HugeiconsIcon icon={ConnectIcon} strokeWidth={2} className="size-4" />
        <span
          className={cn(
            "absolute top-1 right-1 size-1.5 rounded-full",
            dotClass(state)
          )}
          aria-hidden
        />
        <span className="sr-only" aria-live="polite">
          {statusLabel}
        </span>
      </HeaderIconButton>

      <HeaderIconButton
        label={deviceLabel}
        testId="helper-device"
        disabled={state !== "connected" || !hardware}
        onClick={() => setDeviceOpen(true)}
      >
        <HugeiconsIcon
          icon={gpu && !usingCpu ? GpuIcon : CpuIcon}
          strokeWidth={2}
          className="size-4"
        />
      </HeaderIconButton>

      <Dialog open={connectionOpen} onOpenChange={setConnectionOpen}>
        <DialogContent data-testid="helper-connection-dialog">
          <DialogHeader>
            <DialogTitle>Helper connection</DialogTitle>
            <DialogDescription>
              {state === "connected"
                ? "You are connected to your local TTS helper backend."
                : statusLabel}
            </DialogDescription>
          </DialogHeader>
          <dl className="grid gap-3 text-sm">
            <div className="grid gap-1">
              <dt className="text-muted-foreground">Status</dt>
              <dd className="flex items-center gap-2 font-medium">
                <span
                  className={cn("size-2 rounded-full", dotClass(state))}
                  aria-hidden
                />
                {statusLabel}
              </dd>
            </div>
            <div className="grid gap-1">
              <dt className="text-muted-foreground">Portal</dt>
              <dd className="font-mono text-xs break-all">{portalUrl}</dd>
            </div>
            <div className="grid gap-1">
              <dt className="text-muted-foreground">Version</dt>
              <dd>{version ? `v${version}` : "—"}</dd>
            </div>
          </dl>
          {needsAction ? (
            <DialogFooter className="sm:justify-start">
              <a
                href={download.href}
                download
                className={cn(buttonVariants({ size: "sm" }))}
              >
                {state === "outdated" ? "Update helper" : "Install helper"}
              </a>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={openHelper}
              >
                Open helper
              </Button>
            </DialogFooter>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={deviceOpen} onOpenChange={setDeviceOpen}>
        <DialogContent data-testid="helper-device-dialog">
          <DialogHeader>
            <DialogTitle>Compute device</DialogTitle>
            <DialogDescription>
              Choose whether Kitchen jobs run on the CPU or the available GPU.
              Current: {formatDeviceLabel(hardware)}
              {hardware?.forceCpu ? " (CPU forced)" : ""}.
            </DialogDescription>
          </DialogHeader>
          <dl className="grid gap-3 text-sm">
            <div className="grid gap-1">
              <dt className="text-muted-foreground">Active</dt>
              <dd className="font-medium">{deviceLabel}</dd>
            </div>
            {gpu ? (
              <div className="grid gap-1">
                <dt className="text-muted-foreground">GPU</dt>
                <dd className="font-medium">{gpu.deviceName}</dd>
              </div>
            ) : null}
          </dl>
          <DialogFooter className="sm:justify-start">
            <Button
              type="button"
              variant={usingCpu ? "default" : "outline"}
              data-testid="helper-device-cpu"
              disabled={savingDevice}
              onClick={() => void chooseDevice(true)}
            >
              <HugeiconsIcon
                icon={CpuIcon}
                strokeWidth={2}
                data-icon="inline-start"
              />
              Use CPU
            </Button>
            <Button
              type="button"
              variant={!usingCpu && gpu ? "default" : "outline"}
              data-testid="helper-device-gpu"
              disabled={savingDevice || !gpu}
              onClick={() => void chooseDevice(false)}
            >
              <HugeiconsIcon
                icon={GpuIcon}
                strokeWidth={2}
                data-icon="inline-start"
              />
              Use GPU
              {gpu ? ` · ${gpu.deviceName}` : ""}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
