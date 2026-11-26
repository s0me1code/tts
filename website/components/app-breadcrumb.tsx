"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import { useBreadcrumbPageTitle } from "@/components/breadcrumb-page"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { findNavForPath } from "@/lib/nav"

export function AppBreadcrumb() {
  const pathname = usePathname()
  const match = findNavForPath(pathname)
  const pageTitle = useBreadcrumbPageTitle()

  if (!match) {
    return null
  }

  const { group, item } = match

  if (!group) {
    return (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbPage>{pageTitle ?? item.title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    )
  }

  const groupHome = group.items[0]?.url ?? "/"
  const hasPage = Boolean(pageTitle)

  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem className="hidden md:block">
          <BreadcrumbLink render={<Link href={groupHome} />}>
            {group.title}
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator className="hidden md:block" />
        <BreadcrumbItem>
          {hasPage ? (
            <BreadcrumbLink render={<Link href={item.url} />}>
              {item.title}
            </BreadcrumbLink>
          ) : (
            <BreadcrumbPage>{item.title}</BreadcrumbPage>
          )}
        </BreadcrumbItem>
        {hasPage ? (
          <>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{pageTitle}</BreadcrumbPage>
            </BreadcrumbItem>
          </>
        ) : null}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
