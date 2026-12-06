import { useEffect, useState } from 'react'

const PREFIX = 'greenlight:'

export function usePersistentState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(PREFIX + key)
      return raw ? (JSON.parse(raw) as T) : initial
    } catch {
      return initial
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value))
    } catch {
      // Storage can be unavailable (private mode, quota); state still works in-memory.
    }
  }, [key, value])

  return [value, setValue] as const
}
