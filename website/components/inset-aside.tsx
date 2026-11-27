"use client"

import * as React from "react"
import { AnimatePresence, motion } from "motion/react"

import { easeInOutTransition } from "@/lib/animation"
import { cn } from "@/lib/utils"

export type InsetAsideWidth = "default" | "reader" | "wide"

type InsetAsideContextValue = {
  aside: React.ReactNode | null
  width: InsetAsideWidth
  setAside: (
    node: React.ReactNode | null,
    options?: { width?: InsetAsideWidth }
  ) => void
}

const InsetAsideContext = React.createContext<InsetAsideContextValue | null>(
  null
)

export function InsetAsideProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [aside, setAsideNode] = React.useState<React.ReactNode | null>(null)
  const [width, setWidth] = React.useState<InsetAsideWidth>("default")

  const setAside = React.useCallback(
    (
      node: React.ReactNode | null,
      options?: { width?: InsetAsideWidth }
    ) => {
      setAsideNode(node)
      if (node == null) {
        setWidth("default")
        return
      }
      if (options?.width) setWidth(options.width)
    },
    []
  )

  const value = React.useMemo(
    () => ({ aside, width, setAside }),
    [aside, width, setAside]
  )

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
  const { aside, width } = useInsetAsideContext()
  const basis =
    width === "wide" ? "42%" : width === "reader" ? "33%" : "18%"
  const minWidth =
    width === "wide" ? "24rem" : width === "reader" ? "20rem" : "18rem"

  return (
    <AnimatePresence initial={false}>
      {aside ? (
        <motion.aside
          key="inset-aside"
          initial={{ opacity: 0, flexBasis: 0 }}
          animate={{ opacity: 1, flexBasis: basis }}
          exit={{ opacity: 0, flexBasis: 0 }}
          transition={easeInOutTransition}
          className={cn(
            "relative hidden min-h-0 min-w-0 overflow-hidden md:flex",
            "md:my-2 md:mr-2 md:h-[calc(100svh-1rem)] md:rounded-xl md:bg-background md:shadow-sm"
          )}
          data-testid="inset-aside"
          data-width={width}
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

export function useSetInsetAside() {
  return useInsetAsideContext().setAside
}

export function useInsetAsideWidth() {
  return useInsetAsideContext().width
}
