import { approveCommunitySharingAction } from "@/app/auth/actions"
import { CommunitySharingPrompt } from "@/components/community-sharing-prompt"
import { Button } from "@/components/ui/button"
import { requireWriteAccessOrPrompt } from "@/lib/require-write-access"

export default async function Page() {
  const { account, prompt } = await requireWriteAccessOrPrompt()

  if (prompt) {
    return <CommunitySharingPrompt />
  }

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h1 className="font-heading text-base font-medium text-foreground">
        Settings
      </h1>
      <section className="flex flex-col gap-2" data-testid="sharing-settings">
        <h2 className="text-sm font-medium text-foreground">
          Community data sharing
        </h2>
        <p className="text-sm text-muted-foreground">
          Current choice:{" "}
          <span data-testid="settings-sharing">{account.communitySharing}</span>
        </p>
        {account.communitySharing === "declined" ? (
          <form action={approveCommunitySharingAction}>
            <Button type="submit" data-testid="settings-approve-sharing">
              Approve sharing
            </Button>
          </form>
        ) : null}
        {account.communitySharing === "approved" ? (
          <p
            className="text-sm text-muted-foreground"
            data-testid="settings-approved-locked"
          >
            Approved. This cannot be turned back to declined.
          </p>
        ) : null}
      </section>
    </div>
  )
}
