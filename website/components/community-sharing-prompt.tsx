"use client"

import {
  approveCommunitySharingAction,
  declineCommunitySharingAction,
} from "@/app/auth/actions"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

export function CommunitySharingPrompt() {
  return (
    <Dialog
      open
      onOpenChange={() => {
        // Choice is required: Approve or Decline only.
      }}
    >
      <DialogContent
        showCloseButton={false}
        data-testid="community-sharing-prompt"
      >
        <DialogHeader>
          <DialogTitle>Share community voice data?</DialogTitle>
          <DialogDescription>
            Approving lets you see other people&apos;s voice scores, reviews, and
            usage, and shares yours. Declining keeps community data hidden. You
            can approve later in Settings. Approved cannot be turned back.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="sm:justify-start">
          <form action={approveCommunitySharingAction}>
            <Button type="submit" data-testid="approve-sharing">
              Approve
            </Button>
          </form>
          <form action={declineCommunitySharingAction}>
            <Button
              type="submit"
              variant="outline"
              data-testid="decline-sharing"
            >
              Decline
            </Button>
          </form>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
