"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { AnimatePresence, motion } from "motion/react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"

import { SidebarActivity } from "@/components/shell-activity/sidebar-activity"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar"
import {
  collapsiblePanelVariants,
  easeInOutTransition,
  navIconVariants,
} from "@/lib/animation"
import {
  navGroups,
  navLinks,
  resolveNavItem,
  type NavGroup,
  type NavLink,
} from "@/lib/nav"
import { cn } from "@/lib/utils"

const transparentChrome =
  "h-12 bg-transparent hover:bg-transparent active:bg-transparent data-active:bg-transparent"

const navLinksStart = navLinks.filter((link) => link.position !== "end")
const navLinksEnd = navLinks.filter((link) => link.position === "end")

function groupKey(title: string) {
  return `group:${title}`
}

function openGroupsForPath(pathname: string): Record<string, boolean> {
  return Object.fromEntries(
    navGroups.map((group) => [group.title, group.match(pathname)])
  )
}

function activeLeafUrl(pathname: string): string | undefined {
  if (navLinks.some((link) => link.url === pathname)) return pathname
  for (const group of navGroups) {
    const match = resolveNavItem(pathname, group.items)
    if (match) return match.url
  }
  return undefined
}

function activeGroupTitle(pathname: string): string | undefined {
  return navGroups.find((group) => group.match(pathname))?.title
}

function groupOwnsLeaf(group: NavGroup, leafUrl: string | null) {
  if (!leafUrl) return false
  return group.items.some((item) => item.url === leafUrl)
}

function NavLinkItem({
  link,
  pathname,
  hoveredLeaf,
  setHoveredLeaf,
  setItemRef,
}: {
  link: NavLink
  pathname: string
  hoveredLeaf: string | null
  setHoveredLeaf: (url: string | null) => void
  setItemRef: (key: string) => (el: HTMLElement | null) => void
}) {
  const isActive = pathname === link.url
  const isHovered = hoveredLeaf === link.url
  const showIcon = isActive || isHovered

  return (
    <SidebarMenuItem
      className="py-2"
      onMouseEnter={() => setHoveredLeaf(link.url)}
      onMouseLeave={() => setHoveredLeaf(null)}
    >
      <SidebarMenuButton
        render={<Link href={link.url} ref={setItemRef(link.url)} />}
        tooltip={link.title}
        isActive={isActive}
        className={cn(
          "flex w-full justify-between",
          transparentChrome,
          (isActive || isHovered) && "text-sidebar-accent-foreground"
        )}
      >
        <HugeiconsIcon
          icon={link.icon}
          strokeWidth={2}
          className="hidden size-4! group-data-[collapsible=icon]:block"
        />
        <h2 className="font-heading text-sm font-medium group-data-[collapsible=icon]:hidden">
          {link.title}
        </h2>
        <div className="flex items-center gap-1 group-data-[collapsible=icon]:hidden">
          <div className="h-6 w-6 overflow-hidden">
            <motion.div
              initial={false}
              variants={navIconVariants}
              animate={showIcon ? "show" : "hide"}
              transition={easeInOutTransition}
            >
              <HugeiconsIcon
                icon={link.icon}
                strokeWidth={2}
                className="size-6!"
              />
            </motion.div>
          </div>
        </div>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname()
  const { state } = useSidebar()
  const isIconCollapsed = state === "collapsed"
  const [openGroups, setOpenGroups] = React.useState(() =>
    openGroupsForPath(pathname)
  )
  const [hoveredLeaf, setHoveredLeaf] = React.useState<string | null>(null)
  const [hoveredGroup, setHoveredGroup] = React.useState<string | null>(null)
  const [followerStyle, setFollowerStyle] = React.useState({
    top: 0,
    height: 0,
  })

  const containerRef = React.useRef<HTMLUListElement>(null)
  const itemRefs = React.useRef<Map<string, HTMLElement>>(new Map())

  const activeLeaf = activeLeafUrl(pathname)
  const activeGroup = activeGroupTitle(pathname)

  const targetKey =
    hoveredLeaf ??
    (hoveredGroup ? groupKey(hoveredGroup) : null) ??
    activeLeaf ??
    (activeGroup ? groupKey(activeGroup) : null)

  const updateFollowerPosition = React.useCallback((key: string | null) => {
    if (!key) return
    const el = itemRefs.current.get(key)
    if (el && containerRef.current) {
      const containerRect = containerRef.current.getBoundingClientRect()
      const elRect = el.getBoundingClientRect()
      setFollowerStyle({
        top: elRect.top - containerRect.top,
        height: elRect.height,
      })
    }
  }, [])

  const setItemRef = React.useCallback(
    (key: string) => (el: HTMLElement | null) => {
      if (el) {
        itemRefs.current.set(key, el)
      } else {
        itemRefs.current.delete(key)
      }
    },
    []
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

  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      updateFollowerPosition(targetKey)
    })
    return () => cancelAnimationFrame(frame)
  }, [targetKey, openGroups, pathname, updateFollowerPosition])

  React.useEffect(() => {
    const handleResize = () => updateFollowerPosition(targetKey)
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [targetKey, updateFollowerPosition])

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader className="md:py-0">
        <Link
          href="/"
          className="flex h-12 w-full items-center gap-2 overflow-hidden rounded-lg bg-sidebar-primary px-2 text-sidebar-primary-foreground"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 32 32"
            fill="none"
            className="size-6 shrink-0"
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
          <span className="truncate font-heading text-sm font-medium group-data-[collapsible=icon]:hidden">
            TTS
          </span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent className="flex flex-col gap-2">
            <SidebarMenu ref={containerRef} className="relative flex flex-col">
              <AnimatePresence>
                {targetKey && !isIconCollapsed ? (
                  <motion.div
                    key="nav-follower"
                    layoutId="nav-follower"
                    className="pointer-events-none absolute inset-x-0 rounded-lg bg-sidebar-accent"
                    initial={false}
                    animate={{
                      y: followerStyle.top,
                      height: followerStyle.height,
                      opacity: followerStyle.height > 0 ? 1 : 0,
                    }}
                    transition={easeInOutTransition}
                  />
                ) : null}
              </AnimatePresence>
              {navLinksStart.map((link) => (
                <NavLinkItem
                  key={link.url}
                  link={link}
                  pathname={pathname}
                  hoveredLeaf={hoveredLeaf}
                  setHoveredLeaf={setHoveredLeaf}
                  setItemRef={setItemRef}
                />
              ))}
              {navGroups.map((group) => {
                const isActive = group.match(pathname)
                const isOpen = (openGroups[group.title] ?? false) || isActive
                const key = groupKey(group.title)
                const isGroupHovered = hoveredGroup === group.title
                const childActive = groupOwnsLeaf(group, activeLeaf ?? null)
                const childHovered = groupOwnsLeaf(group, hoveredLeaf)
                const showIcon =
                  isGroupHovered || childActive || childHovered

                return (
                  <Collapsible
                    key={group.title}
                    open={isIconCollapsed ? false : isOpen}
                    onOpenChange={(open) => {
                      if (isIconCollapsed) return
                      if (!open && isActive) return
                      setOpenGroups((prev) => ({
                        ...prev,
                        [group.title]: open,
                      }))
                    }}
                    className="group/collapsible"
                    render={
                      <SidebarMenuItem
                        className={cn(
                          "rounded-lg transition-colors duration-200",
                          isOpen &&
                            !isIconCollapsed &&
                            "bg-black/[0.04] dark:bg-white/[0.06]"
                        )}
                      />
                    }
                  >
                    <div
                      onMouseEnter={() => setHoveredGroup(group.title)}
                      onMouseLeave={() => setHoveredGroup(null)}
                    >
                      <CollapsibleTrigger
                        ref={setItemRef(key)}
                        render={
                          <SidebarMenuButton
                            tooltip={group.title}
                            isActive={isActive}
                            className={cn(
                              "flex w-full justify-between",
                              transparentChrome
                            )}
                          />
                        }
                      >
                        <HugeiconsIcon
                          icon={group.icon}
                          strokeWidth={2}
                          className="hidden size-4! group-data-[collapsible=icon]:block"
                        />
                        <h2 className="font-heading text-sm font-medium group-data-[collapsible=icon]:hidden">
                          {group.title}
                        </h2>
                        <div className="flex items-center gap-1 group-data-[collapsible=icon]:hidden">
                          <div className="h-6 w-6 overflow-hidden">
                            <motion.div
                              initial={false}
                              variants={navIconVariants}
                              animate={showIcon ? "show" : "hide"}
                              transition={easeInOutTransition}
                            >
                              <HugeiconsIcon
                                icon={group.icon}
                                strokeWidth={2}
                                className="size-6!"
                              />
                            </motion.div>
                          </div>
                          <HugeiconsIcon
                            icon={ArrowRight01Icon}
                            strokeWidth={2}
                            className="size-4 transition-transform duration-200 group-data-open/collapsible:rotate-90"
                          />
                        </div>
                      </CollapsibleTrigger>
                    </div>
                    <CollapsibleContent keepMounted className="overflow-hidden">
                      <motion.div
                        initial={false}
                        variants={collapsiblePanelVariants}
                        animate={
                          isIconCollapsed
                            ? "closed"
                            : isOpen
                              ? "open"
                              : "closed"
                        }
                        transition={easeInOutTransition}
                        className="overflow-hidden"
                        onAnimationComplete={() =>
                          updateFollowerPosition(targetKey)
                        }
                      >
                        <SidebarMenuSub className="mx-0 border-0 px-2">
                          {group.items.map((item) => {
                            const isLeafActive = activeLeaf === item.url
                            const isLeafHovered = hoveredLeaf === item.url

                            return (
                              <SidebarMenuSubItem
                                key={item.url}
                                className="py-0.5"
                                onMouseEnter={() => setHoveredLeaf(item.url)}
                                onMouseLeave={() => setHoveredLeaf(null)}
                              >
                                <SidebarMenuSubButton
                                  render={
                                    <Link
                                      href={item.url}
                                      ref={setItemRef(item.url)}
                                    />
                                  }
                                  isActive={isLeafActive}
                                  className={cn(
                                    "h-12 px-3",
                                    transparentChrome,
                                    (isLeafActive || isLeafHovered) &&
                                      "text-sidebar-accent-foreground"
                                  )}
                                >
                                  <h2 className="font-heading text-sm font-medium">
                                    {item.title}
                                  </h2>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                            )
                          })}
                        </SidebarMenuSub>
                      </motion.div>
                    </CollapsibleContent>
                  </Collapsible>
                )
              })}
              {navLinksEnd.map((link) => (
                <NavLinkItem
                  key={link.url}
                  link={link}
                  pathname={pathname}
                  hoveredLeaf={hoveredLeaf}
                  setHoveredLeaf={setHoveredLeaf}
                  setItemRef={setItemRef}
                />
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="mt-auto p-0 group-data-[collapsible=icon]:p-0">
        <SidebarActivity />
      </SidebarFooter>
    </Sidebar>
  )
}
