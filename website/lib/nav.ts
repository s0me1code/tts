import type { IconSvgElement } from "@hugeicons/react"
import {
  AiVoiceIcon,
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
      { title: "Favorites", url: "/voices/favorites" },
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

export function findNavForPath(pathname: string): {
  group: NavGroup
  item: NavItem
} | null {
  for (const group of navGroups) {
    const item = group.items.find((entry) => entry.url === pathname)
    if (item) {
      return { group, item }
    }
  }
  return null
}
