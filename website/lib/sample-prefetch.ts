/** Concurrent-capped prefetch of sample jobs (HTTP fetch or helper install). */

export function createSamplePrefetchQueue(
  concurrency = 3,
  run: (key: string) => Promise<void>
): {
  enqueue: (key: string) => void
  cancel: (key: string) => void
  clear: () => void
  inflightCount: () => number
  pendingCount: () => number
  seen: () => ReadonlySet<string>
} {
  const pending: string[] = []
  const inflight = new Set<string>()
  const done = new Set<string>()
  let active = 0

  function pump() {
    while (active < concurrency && pending.length > 0) {
      const key = pending.shift()
      if (!key || done.has(key) || inflight.has(key)) continue
      active += 1
      inflight.add(key)
      void run(key)
        .catch(() => undefined)
        .finally(() => {
          inflight.delete(key)
          done.add(key)
          active -= 1
          pump()
        })
    }
  }

  return {
    enqueue(key: string) {
      if (!key || done.has(key) || inflight.has(key) || pending.includes(key)) {
        return
      }
      pending.push(key)
      pump()
    },
    cancel(key: string) {
      const index = pending.indexOf(key)
      if (index >= 0) pending.splice(index, 1)
    },
    clear() {
      pending.length = 0
    },
    inflightCount: () => active,
    pendingCount: () => pending.length,
    seen: () => done,
  }
}

/** Default HTTP prefetch runner for site stream URLs. */
export function httpPrefetchRunner(
  fetchImpl: typeof fetch = fetch
): (url: string) => Promise<void> {
  return async (url: string) => {
    await fetchImpl(url, { method: "GET", credentials: "same-origin" })
  }
}
