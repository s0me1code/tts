import { describe, expect, it } from "vitest"

import { formatHelperErrorBody } from "./helper"

describe("formatHelperErrorBody", () => {
  it("extracts FastAPI string detail", () => {
    expect(
      formatHelperErrorBody(
        JSON.stringify({ detail: "chapter content was empty" }),
        "fallback"
      )
    ).toBe("chapter content was empty")
  })

  it("extracts validation detail messages", () => {
    expect(
      formatHelperErrorBody(
        JSON.stringify({
          detail: [{ loc: ["body", "chapter"], msg: "Input should be >= 1" }],
        }),
        "fallback"
      )
    ).toBe("Input should be >= 1")
  })

  it("falls back to raw text when not JSON", () => {
    expect(formatHelperErrorBody("plain failure", "fallback")).toBe(
      "plain failure"
    )
  })

  it("uses fallback for empty bodies", () => {
    expect(formatHelperErrorBody("   ", "chapter failed")).toBe(
      "chapter failed"
    )
  })
})
