import { useEffect, useRef } from 'react'

/** What pulling the page down reloads. Whatever is on screen registers itself. */
const loaders = new Set()

export function usePullRefresh(load) {
  const latest = useRef(load)
  latest.current = load
  useEffect(() => {
    const run = () => latest.current()
    loaders.add(run)
    return () => loaders.delete(run)
  }, [])
}

export const canRefresh = () => loaders.size > 0
export const refreshAll = () => Promise.allSettled([...loaders].map((run) => run()))
