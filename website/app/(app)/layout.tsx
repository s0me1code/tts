import { AppBreadcrumb } from "@/components/app-breadcrumb"
import { AppSidebar } from "@/components/app-sidebar"
import { AuthNav } from "@/components/auth-nav"
import { BreadcrumbPageProvider } from "@/components/breadcrumb-page"
import { BrowseFilterFacetsProvider } from "@/components/browse/browse-filter-facets-provider"
import {
  FilterAsideOutlet,
  FilterAsideProvider,
} from "@/components/filter-aside"
import { HelperStatus } from "@/components/helper-status"
import { InsetAsideOutlet, InsetAsideProvider } from "@/components/inset-aside"
import { PinnedPlayerProvider } from "@/components/processed/pinned-player"
import { HeaderActivity } from "@/components/shell-activity/header-activity"
import { ShellActivityProvider } from "@/components/shell-activity/shell-activity"
import { ShellDownloads } from "@/components/shell-activity/shell-downloads"
import { Separator } from "@/components/ui/separator"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { TooltipProvider } from "@/components/ui/tooltip"
import { listCatalogModels, listVoiceCards, seedAllVoiceCatalogs } from "@/db/voices"
import { getOptionalAccount } from "@/lib/auth"
import { buildBrowseFilterFacets } from "@/lib/browse-filter-facets"

export default async function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  await seedAllVoiceCatalogs()
  const account = await getOptionalAccount()
  const [voices, models] = await Promise.all([
    listVoiceCards(account?.id ?? null),
    listCatalogModels(),
  ])
  const facets = buildBrowseFilterFacets({ voices, models })

  return (
    <TooltipProvider>
      <SidebarProvider defaultOpen={false}>
        <ShellActivityProvider>
          <InsetAsideProvider>
            <FilterAsideProvider>
              <PinnedPlayerProvider>
                <BreadcrumbPageProvider>
                  <BrowseFilterFacetsProvider seed={facets}>
                    <AppSidebar variant="inset" />
                    <FilterAsideOutlet />
                    <SidebarInset className="h-svh min-h-0 w-auto min-w-0 overflow-hidden md:h-[calc(100svh-1rem)]">
                      <header className="relative flex h-16 shrink-0 items-center gap-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
                        <div className="flex min-w-0 flex-1 items-center gap-2 px-4">
                          <SidebarTrigger className="-ml-1 md:hidden" />
                          <Separator
                            orientation="vertical"
                            className="mr-2 data-vertical:h-4 data-vertical:self-auto md:hidden"
                          />
                          <AppBreadcrumb />
                        </div>
                        <div className="pointer-events-none absolute inset-x-0 flex justify-center px-4">
                          <div className="pointer-events-auto">
                            <HeaderActivity />
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 px-4">
                          <ShellDownloads />
                          <HelperStatus />
                          <AuthNav />
                        </div>
                      </header>
                      <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4">
                        {children}
                      </div>
                    </SidebarInset>
                    <InsetAsideOutlet />
                  </BrowseFilterFacetsProvider>
                </BreadcrumbPageProvider>
              </PinnedPlayerProvider>
            </FilterAsideProvider>
          </InsetAsideProvider>
        </ShellActivityProvider>
      </SidebarProvider>
    </TooltipProvider>
  )
}
