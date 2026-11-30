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

/** Header activity: slides up from below / returns down. */
export const headerActivityVariants: Variants = {
  show: {
    y: 0,
    opacity: 1,
    pointerEvents: "auto",
  },
  hide: {
    y: 12,
    opacity: 0,
    pointerEvents: "none",
  },
}
