import { authkitProxy } from "@workos-inc/authkit-nextjs"

// Session refresh on all pages. Route protection stays in pages via withAuth.
export default authkitProxy({
  middlewareAuth: {
    enabled: false,
    unauthenticatedPaths: [],
  },
})

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|downloads/).*)"],
}
