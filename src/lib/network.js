import { useEffect, useState } from 'react'

/** Whether the phone has a connection, and a callback for when it returns. */
export function useOnline(onReconnect) {
  const [online, setOnline] = useState(() => navigator.onLine !== false)
  useEffect(() => {
    const up = () => {
      setOnline(true)
      onReconnect?.()
    }
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return online
}
