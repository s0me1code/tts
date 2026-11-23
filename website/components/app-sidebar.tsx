"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"
import {
  AiVoiceIcon,
  ArrowRight01Icon,
  CpuIcon,
  Playlist01Icon,
  UserAccountIcon,
} from "@hugeicons/core-free-icons"

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
} from "@/components/ui/sidebar"

type NavItem = {
  title: string
  url: string
}

type NavGroup = {
  title: string
  icon: IconSvgElement
  match: (pathname: string) => boolean
  items: NavItem[]
}

const navGroups: NavGroup[] = [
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

function openGroupsForPath(pathname: string): Record<string, boolean> {
  return Object.fromEntries(
    navGroups.map((group) => [group.title, group.match(pathname)])
  )
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname()
  const [openGroups, setOpenGroups] = React.useState(() =>
    openGroupsForPath(pathname)
  )

  React.useEffect(() => {
    setOpenGroups((prev) => {
      const next = { ...prev }
      for (const group of navGroups) {
        if (group.match(pathname)) {
          next[group.title] = true
        }
      }
      return next
    })
  }, [pathname])

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link href="/" />}
              tooltip="TTS"
            >
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 32 32"
                  fill="none"
                  className="size-5"
                  aria-hidden
                >
                  <path
                    d="M8 16c2-4 4-6 4-6s2 2 4 6 4 6 4 6-2-2-4-6-4-6-4-6-2 2-4 6-4 6-4 6 2-2 4-6z"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="16" cy="16" r="2" fill="currentColor" />
                </svg>
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-heading font-medium">TTS</span>
                <span className="truncate text-xs text-muted-foreground">
                  Text to speech
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            {navGroups.map((group) => {
              const isActive = group.match(pathname)

              return (
                <Collapsible
                  key={group.title}
                  open={openGroups[group.title] ?? false}
                  onOpenChange={(open) =>
                    setOpenGroups((prev) => ({ ...prev, [group.title]: open }))
                  }
                  className="group/collapsible"
                  render={<SidebarMenuItem />}
                >
                  <CollapsibleTrigger
                    render={
                      <SidebarMenuButton tooltip={group.title} isActive={isActive} />
                    }
                  >
                    <HugeiconsIcon icon={group.icon} strokeWidth={2} />
                    <span>{group.title}</span>
                    <HugeiconsIcon
                      icon={ArrowRight01Icon}
                      strokeWidth={2}
                      className="ml-auto transition-transform duration-200 group-data-open/collapsible:rotate-90"
                    />
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {group.items.map((item) => (
                        <SidebarMenuSubItem key={item.url}>
                          <SidebarMenuSubButton
                            render={<Link href={item.url} />}
                            isActive={pathname === item.url}
                          >
                            <span>{item.title}</span>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </Collapsible>
              )
            })}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  )
}
