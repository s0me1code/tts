"use client"

import Link from "next/link"
import { useAuth } from "@workos-inc/authkit-nextjs/components"

import { signOutAction } from "@/app/auth/actions"
import { Button } from "@/components/ui/button"

export function AuthNav() {
  const { user, loading } = useAuth()

  if (loading) {
    return null
  }

  if (!user) {
    return (
      <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/sign-in" />}>
        Sign in
      </Button>
    )
  }

  return (
    <form action={signOutAction}>
      <Button type="submit" variant="outline" size="sm">
        Sign out
      </Button>
    </form>
  )
}
