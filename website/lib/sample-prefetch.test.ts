import { describe, expect, it, vi } from "vitest"

import { createSamplePrefetchQueue, httpPrefetchRunner } from "./sample-prefetch"

describe("createSamplePrefetchQueue", () => {
  it("caps concurrent jobs at 3 and queues the rest", async () => {
    const resolvers: Array<() => void> = []
    const run = vi.fn((_key: string) => {
      return new Promise<void>((resolve) => {
        resolvers.push(() => resolve())
      })
    })

    const queue = createSamplePrefetchQueue(3, run)
    queue.enqueue("/a")
    queue.enqueue("/b")
    queue.enqueue("/c")
    queue.enqueue("/d")
    queue.enqueue("/e")

    expect(run).toHaveBeenCalledTimes(3)
    expect(queue.inflightCount()).toBe(3)
    expect(queue.pendingCount()).toBe(2)

    resolvers[0]!()
    await Promise.resolve()
    await Promise.resolve()
    expect(run).toHaveBeenCalledTimes(4)

    for (const resolve of resolvers.slice(1)) resolve()
    await Promise.resolve()
    await Promise.resolve()
    expect(run.mock.calls.map((c) => c[0])).toEqual([
      "/a",
      "/b",
      "/c",
      "/d",
      "/e",
    ])
  })

  it("does not re-run a key already completed or in flight", async () => {
    const run = vi.fn(async () => undefined)
    const queue = createSamplePrefetchQueue(3, run)
    queue.enqueue("/x")
    queue.enqueue("/x")
    expect(run).toHaveBeenCalledTimes(1)
    await Promise.resolve()
    queue.enqueue("/x")
    expect(run).toHaveBeenCalledTimes(1)
  })

  it("httpPrefetchRunner fetches the URL", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }))
    const run = httpPrefetchRunner(fetchMock as typeof fetch)
    await run("/sample")
    expect(fetchMock).toHaveBeenCalledWith("/sample", {
      method: "GET",
      credentials: "same-origin",
    })
  })
})
