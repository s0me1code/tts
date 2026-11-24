import { CommunitySharingPrompt } from "@/components/community-sharing-prompt"
import { requireWriteAccessOrPrompt } from "@/lib/require-write-access"

export default async function Page() {
  const { prompt } = await requireWriteAccessOrPrompt()

  if (prompt) {
    return <CommunitySharingPrompt />
  }

  return (
    <h1 className="font-heading text-base font-medium text-foreground">
      Create Tier List
    </h1>
  )
}
