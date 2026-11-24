import { signOutAction } from "@/app/auth/actions"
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
        Profile and Account
      </h1>
      <dl className="grid gap-2 text-sm" data-testid="account-details">
        <div>
          <dt className="text-muted-foreground">Email</dt>
          <dd data-testid="account-email">{account.email}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">WorkOS user id</dt>
          <dd data-testid="account-workos-id">{account.workosUserId}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Community sharing</dt>
          <dd data-testid="account-sharing">{account.communitySharing}</dd>
        </div>
      </dl>
      <form action={signOutAction}>
        <Button type="submit" variant="outline" data-testid="sign-out">
          Sign out
        </Button>
      </form>
    </div>
  )
}
