import { describe, expect, it } from "vitest"

import { formatModelSize } from "./helper"

describe("helper model client", () => {
  it("formats model size for the install prompt", () => {
    expect(formatModelSize(360_000_000)).toMatch(/MB|GB/)
    expect(formatModelSize(360_000_000)).toBe("343 MB")
  })

  it("shows KB for small cached samples instead of 0 MB", () => {
    expect(formatModelSize(0)).toBe("0 B")
    expect(formatModelSize(512)).toBe("512 B")
    expect(formatModelSize(48_000)).toBe("47 KB")
    expect(formatModelSize(1.5 * 1024 * 1024)).toBe("1.5 MB")
  })
})
