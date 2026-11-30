import { AppBreadcrumb } from "@/components/app-breadcrumb"
import { AppSidebar } from "@/components/app-sidebar"
import { AuthNav } from "@/components/auth-nav"
import { BreadcrumbPageProvider } from "@/components/breadcrumb-page"
import { HelperStatus } from "@/components/helper-status"
import { InsetAsideOutlet, InsetAsideProvider } from "@/components/inset-aside"
import { PinnedPlayerProvider } from "@/components/processed/pinned-player"
import { HeaderActivity } from "@/components/shell-activity/header-activity"
import { ShellActivityProvider } from "@/components/shell-activity/shell-activity"
import { Separator } from "@/components/ui/separator"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { TooltipProvider } from "@/components/ui/tooltip"

export default function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <TooltipProvider>
      <SidebarProvider defaultOpen={false}>
        <ShellActivityProvider>
          <InsetAsideProvider>
            <PinnedPlayerProvider>
              <BreadcrumbPageProvider>
                <AppSidebar variant="inset" />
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
                    <div className="flex shrink-0 items-center gap-3 px-4">
                      <HelperStatus />
                      <AuthNav />
                    </div>
                  </header>
                  <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4">
                    {children}
                  </div>
                </SidebarInset>
                <InsetAsideOutlet />
              </BreadcrumbPageProvider>
            </PinnedPlayerProvider>
          </InsetAsideProvider>
        </ShellActivityProvider>
      </SidebarProvider>
    </TooltipProvider>
  )
}
