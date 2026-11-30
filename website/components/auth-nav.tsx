"use client"

import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { Login01Icon, Logout01Icon } from "@hugeicons/core-free-icons"
import { useAuth } from "@workos-inc/authkit-nextjs/components"

import { signOutAction } from "@/app/auth/actions"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export function AuthNav() {
  const { user, loading } = useAuth()

  if (loading) {
    return null
  }

  if (!user) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="outline"
              size="icon-sm"
              className="size-8"
              nativeButton={false}
              render={<Link href="/sign-in" />}
              aria-label="Sign in"
            />
          }
        >
          <HugeiconsIcon icon={Login01Icon} strokeWidth={2} />
          <span className="sr-only">Sign in</span>
        </TooltipTrigger>
        <TooltipContent side="bottom">Sign in</TooltipContent>
      </Tooltip>
    )
  }

  return (
    <form action={signOutAction}>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="submit"
              variant="outline"
              size="icon-sm"
              className="size-8"
              aria-label="Sign out"
            />
          }
        >
          <HugeiconsIcon icon={Logout01Icon} strokeWidth={2} />
          <span className="sr-only">Sign out</span>
        </TooltipTrigger>
        <TooltipContent side="bottom">Sign out</TooltipContent>
      </Tooltip>
    </form>
  )
}
