import { HelperPrompt } from "@/components/helper-prompt"
import { HelperStatus } from "@/components/helper-status"

export default function Page() {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex items-center justify-between gap-4 border-b border-border px-6 py-3">
        <p className="font-heading text-sm font-medium tracking-tight">TTS</p>
        <HelperStatus />
      </header>
      <main className="flex flex-1 flex-col gap-4 p-6 text-sm text-muted-foreground">
        <h1 className="font-heading text-foreground text-base font-medium">
          Home
        </h1>
        <HelperPrompt />
      </main>
    </div>
  )
}
