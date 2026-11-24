import { handleAuth } from "@workos-inc/authkit-nextjs"

import { upsertAccountFromWorkos } from "@/db/accounts"

export const GET = handleAuth({
  returnPathname: "/",
  onSuccess: async ({ user }) => {
    await upsertAccountFromWorkos({
      workosUserId: user.id,
      email: user.email,
    })
  },
})
