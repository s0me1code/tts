import { describe, expect, it } from "vitest"

import {
  emptyTierBoard,
  moveVoice,
  removeVoice,
  resolveDrop,
  tierOf,
} from "./tier-list"

describe("tier-list board helpers", () => {
  it("moves and removes voices across tiers", () => {
    let board = emptyTierBoard()
    board = moveVoice(board, "a", "S")
    board = moveVoice(board, "b", "S", 0)
    expect(board.S).toEqual(["b", "a"])
    expect(tierOf(board, "a")).toBe("S")

    board = moveVoice(board, "a", "F")
    expect(board.S).toEqual(["b"])
    expect(board.F).toEqual(["a"])

    board = removeVoice(board, "b")
    expect(board.S).toEqual([])
  })

  it("resolves drag drops", () => {
    const board = moveVoice(emptyTierBoard(), "a", "A")
    expect(
      resolveDrop({ from: "bank", id: "b" }, { zone: "tier", tier: "S" }, board)
    ).toEqual({ type: "rank", tier: "S" })
    expect(
      resolveDrop(
        { from: "roster", id: "a" },
        { zone: "card", id: "a" },
        board
      )
    ).toBeNull()
    expect(
      resolveDrop({ from: "roster", id: "a" }, { zone: "bank" }, board)
    ).toEqual({ type: "unrank" })
  })
})
