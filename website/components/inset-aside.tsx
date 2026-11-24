"use client"

import * as React from "react"
import { AnimatePresence, motion } from "motion/react"

import { easeInOutTransition } from "@/lib/animation"
import { cn } from "@/lib/utils"

type InsetAsideContextValue = {
  aside: React.ReactNode | null
  setAside: (node: React.ReactNode | null) => void
}

const InsetAsideContext = React.createContext<InsetAsideContextValue | null>(
  null
)

export function InsetAsideProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [aside, setAside] = React.useState<React.ReactNode | null>(null)
  const value = React.useMemo(() => ({ aside, setAside }), [aside])

  return (
    <InsetAsideContext.Provider value={value}>
      {children}
    </InsetAsideContext.Provider>
  )
}

function useInsetAsideContext() {
  const ctx = React.useContext(InsetAsideContext)
  if (!ctx) {
    throw new Error("Inset aside must be used within InsetAsideProvider")
  }
  return ctx
}

export function InsetAsideOutlet() {
  const { aside } = useInsetAsideContext()

  return (
    <AnimatePresence initial={false}>
      {aside ? (
        <motion.aside
          key="inset-aside"
          initial={{ opacity: 0, flexBasis: 0 }}
          animate={{ opacity: 1, flexBasis: "33.333%" }}
          exit={{ opacity: 0, flexBasis: 0 }}
          transition={easeInOutTransition}
          className={cn(
            "relative hidden min-h-0 min-w-0 overflow-hidden md:flex",
            "md:my-2 md:mr-2 md:h-[calc(100svh-1rem)] md:rounded-xl md:bg-background md:shadow-sm"
          )}
        >
          <div className="flex h-full w-full min-w-[18rem] flex-col overflow-hidden">
            {aside}
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  )
}

export function useSetInsetAside() {
  return useInsetAsideContext().setAside
}
