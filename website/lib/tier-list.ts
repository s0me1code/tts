import type { Tier } from "@/db/schema"

/** Ranked tiers plus staging bucket used only in the editor. */
export const TIER_LIST_TIERS = [
  "S",
  "A",
  "B",
  "C",
  "D",
  "F",
  "unranked",
] as const satisfies readonly Tier[]

export type TierListTier = (typeof TIER_LIST_TIERS)[number]
export type TierBoard = Record<TierListTier, string[]>

export function emptyTierBoard(): TierBoard {
  return {
    S: [],
    A: [],
    B: [],
    C: [],
    D: [],
    F: [],
    unranked: [],
  }
}

export function isTierListTier(value: unknown): value is TierListTier {
  return (
    typeof value === "string" &&
    (TIER_LIST_TIERS as readonly string[]).includes(value)
  )
}

export const TIER_COLORS: Record<TierListTier, string> = {
  S: "bg-red-400 text-red-950",
  A: "bg-orange-300 text-orange-950",
  B: "bg-yellow-200 text-yellow-950",
  C: "bg-lime-300 text-lime-950",
  D: "bg-sky-300 text-sky-950",
  F: "bg-slate-300 text-slate-950",
  unranked: "bg-muted text-muted-foreground",
}

export function tierLabel(tier: TierListTier): string {
  return tier === "unranked" ? "Unranked" : tier
}

export function tierOf(board: TierBoard, id: string): TierListTier | null {
  return TIER_LIST_TIERS.find((tier) => board[tier].includes(id)) ?? null
}

export function removeVoice(board: TierBoard, id: string): TierBoard {
  const next = emptyTierBoard()
  for (const tier of TIER_LIST_TIERS) {
    next[tier] = board[tier].filter((item) => item !== id)
  }
  return next
}

export function moveVoice(
  board: TierBoard,
  id: string,
  tier: TierListTier,
  index?: number
): TierBoard {
  const next = removeVoice(board, id)
  const target = [...next[tier]]
  const at =
    index === undefined
      ? target.length
      : Math.max(0, Math.min(index, target.length))
  target.splice(at, 0, id)
  next[tier] = target
  return next
}

export type DragSource =
  | { from: "bank"; id: string }
  | { from: "roster"; id: string }

export type DropTarget =
  | { zone: "tier"; tier: TierListTier }
  | { zone: "card"; id: string }
  | { zone: "bank" }

export type DropAction =
  | { type: "rank"; tier: TierListTier; index?: number }
  | { type: "unrank" }

export function dragSourceId(source: DragSource): string {
  return source.id
}

export function resolveDrop(
  source: DragSource,
  target: DropTarget,
  board: TierBoard
): DropAction | null {
  switch (target.zone) {
    case "tier":
      return { type: "rank", tier: target.tier }
    case "card": {
      if (target.id === dragSourceId(source)) return null
      const tier = tierOf(board, target.id)
      return tier
        ? { type: "rank", tier, index: board[tier].indexOf(target.id) }
        : null
    }
    case "bank":
      return source.from === "roster" ? { type: "unrank" } : null
  }
}
