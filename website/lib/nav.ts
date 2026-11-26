import type { IconSvgElement } from "@hugeicons/react"
import {
  AiVoiceIcon,
  CookingPotIcon,
  CpuIcon,
  Playlist01Icon,
  UserAccountIcon,
} from "@hugeicons/core-free-icons"

export type NavItem = {
  title: string
  url: string
}

export type NavGroup = {
  title: string
  icon: IconSvgElement
  match: (pathname: string) => boolean
  items: NavItem[]
}

/** Flat top-level links (same level as groups, no children). */
export type NavLink = {
  title: string
  url: string
  icon: IconSvgElement
}

export const navLinks: NavLink[] = [
  {
    title: "Kitchen",
    url: "/kitchen",
    icon: CookingPotIcon,
  },
]

export const navGroups: NavGroup[] = [
  {
    title: "Voices",
    icon: AiVoiceIcon,
    match: (pathname) => pathname === "/" || pathname.startsWith("/voices"),
    items: [
      { title: "Browse Voices", url: "/" },
      { title: "Voice Collections", url: "/voices/collections" },
      { title: "Browse Tier Lists", url: "/voices/tier-lists" },
      { title: "Create Tier List", url: "/voices/tier-lists/new" },
    ],
  },
  {
    title: "Processed",
    icon: Playlist01Icon,
    match: (pathname) => pathname.startsWith("/processed"),
    items: [
      { title: "All", url: "/processed" },
      { title: "Playlists", url: "/processed/playlists" },
      { title: "Play", url: "/processed/play" },
      { title: "Sources", url: "/processed/sources" },
    ],
  },
  {
    title: "Local",
    icon: CpuIcon,
    match: (pathname) => pathname.startsWith("/local"),
    items: [
      { title: "Queue", url: "/local/queue" },
      { title: "Models", url: "/local/models" },
      { title: "Storage", url: "/local/storage" },
    ],
  },
  {
    title: "Account",
    icon: UserAccountIcon,
    match: (pathname) => pathname.startsWith("/account"),
    items: [
      { title: "Profile and Account", url: "/account" },
      { title: "Settings", url: "/account/settings" },
    ],
  },
]

/** Exact match wins; otherwise longest nav item prefix (`/voices/collections/…`). */
export function resolveNavItem(
  pathname: string,
  items: NavItem[]
): NavItem | undefined {
  const exact = items.find((entry) => entry.url === pathname)
  if (exact) return exact

  let best: NavItem | undefined
  for (const entry of items) {
    if (entry.url === "/") continue
    if (!pathname.startsWith(`${entry.url}/`)) continue
    if (!best || entry.url.length > best.url.length) {
      best = entry
    }
  }
  return best
}

export function findNavForPath(pathname: string): {
  group: NavGroup | null
  item: NavItem
} | null {
  for (const link of navLinks) {
    if (link.url === pathname) {
      return { group: null, item: { title: link.title, url: link.url } }
    }
  }
  for (const group of navGroups) {
    const item = resolveNavItem(pathname, group.items)
    if (item) {
      return { group, item }
    }
  }
  return null
}
