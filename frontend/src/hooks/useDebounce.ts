import { useEffect, useState } from 'react'

/**
 * Returns `value` only after it has stopped changing for `delay` milliseconds.
 * Every change restarts the timer (that is what "debounce" means).
 */
export function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])
  return debounced
}
