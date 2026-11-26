"use client"

import * as React from "react"

type BreadcrumbPageContextValue = {
  pageTitle: string | null
  setPageTitle: (title: string | null) => void
}

const BreadcrumbPageContext =
  React.createContext<BreadcrumbPageContextValue | null>(null)

export function BreadcrumbPageProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [pageTitle, setPageTitle] = React.useState<string | null>(null)
  const value = React.useMemo(
    () => ({ pageTitle, setPageTitle }),
    [pageTitle]
  )
  return (
    <BreadcrumbPageContext.Provider value={value}>
      {children}
    </BreadcrumbPageContext.Provider>
  )
}

export function useBreadcrumbPageTitle() {
  return React.useContext(BreadcrumbPageContext)?.pageTitle ?? null
}

/** Sets the current page crumb (after the active nav item). Clears on unmount. */
export function useSetBreadcrumbPage(title: string | null) {
  const setPageTitle = React.useContext(BreadcrumbPageContext)?.setPageTitle

  React.useEffect(() => {
    if (!setPageTitle) return
    setPageTitle(title)
    return () => setPageTitle(null)
  }, [setPageTitle, title])
}
