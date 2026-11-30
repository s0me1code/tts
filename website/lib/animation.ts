import type { Transition, Variants } from "motion/react"

export const easeInOutTransition: Transition = {
  type: "tween",
  ease: "easeInOut",
  duration: 0.25,
}

export const collapsiblePanelVariants: Variants = {
  open: {
    height: "auto",
    opacity: 1,
  },
  closed: {
    height: 0,
    opacity: 0,
  },
}

export const navIconVariants: Variants = {
  show: { x: 0 },
  hide: { x: 24 },
}

/** Sidebar dock shell: expands/collapses; child uses shellDockSlideVariants. */
export const shellDockVariants: Variants = {
  show: {
    height: "auto",
  },
  hide: {
    height: 0,
  },
}

/** Inner dock content: slides up from below / back down. */
export const shellDockSlideVariants: Variants = {
  show: {
    y: 0,
    opacity: 1,
  },
  hide: {
    y: 24,
    opacity: 0,
  },
}
