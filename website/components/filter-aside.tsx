"use client"

import * as React from "react"
import { AnimatePresence, motion } from "motion/react"

import { easeInOutTransition } from "@/lib/animation"
import { cn } from "@/lib/utils"

type FilterAsideContextValue = {
  aside: React.ReactNode | null
  setAside: (node: React.ReactNode | null) => void
}

const FilterAsideContext = React.createContext<FilterAsideContextValue | null>(
  null
)

export function FilterAsideProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [aside, setAsideNode] = React.useState<React.ReactNode | null>(null)

  const setAside = React.useCallback((node: React.ReactNode | null) => {
    setAsideNode(node)
  }, [])

  const value = React.useMemo(
    () => ({ aside, setAside }),
    [aside, setAside]
  )

  return (
    <FilterAsideContext.Provider value={value}>
      {children}
    </FilterAsideContext.Provider>
  )
}

function useFilterAsideContext() {
  const ctx = React.useContext(FilterAsideContext)
  if (!ctx) {
    throw new Error("Filter aside must be used within FilterAsideProvider")
  }
  return ctx
}

export function FilterAsideOutlet() {
  const { aside } = useFilterAsideContext()
  const basis = "18%"
  const minWidth = "18rem"

  return (
    <AnimatePresence initial={false}>
      {aside ? (
        <motion.aside
          key="filter-aside"
          initial={{ opacity: 0, flexBasis: 0 }}
          animate={{ opacity: 1, flexBasis: basis }}
          exit={{ opacity: 0, flexBasis: 0 }}
          transition={easeInOutTransition}
          className={cn(
            "relative hidden min-h-0 min-w-0 overflow-hidden md:flex",
            "md:my-2 md:ml-2 md:h-[calc(100svh-1rem)] md:rounded-xl md:bg-background md:shadow-sm"
          )}
          data-testid="filter-aside"
        >
          <div
            className="flex h-full w-full flex-col overflow-hidden"
            style={{ minWidth }}
          >
            {aside}
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  )
}

export function useSetFilterAside() {
  return useFilterAsideContext().setAside
}
