import { useEffect, useEffectEvent, useState } from 'react'
import { legKey, type Routes } from '../lib/real-course'
import type { Route } from '../lib/travel'
import type { PlannedStop } from '../server/plan-course'

/** 구간마다 실제 길을 받는다. 이 탭의 메모리에만 두고, 받지 못한 구간은 어림값으로 남는다. */
export function useRoutes(stops: PlannedStop[]) {
  const [routes, setRoutes] = useState<Routes>({})
  const missing = useEffectEvent(() =>
    stops.slice(1).map((to, i) => [stops[i], to].map(({ lat, lng }) => ({ lat, lng }))).filter(([from, to]) => !(legKey(from, to) in routes)))
  useEffect(() => {
    const legs = missing()
    if (!legs.length) return
    const left = new AbortController()
    fetch('/api/courses/routes', { method: 'POST', body: JSON.stringify({ legs }), signal: left.signal })
      .then(async (response) => {
        if (!response.ok) return
        const found: (Route | null)[] = (await response.json()).routes
        setRoutes((known) => ({ ...known, ...Object.fromEntries(legs.map(([from, to], i) => [legKey(from, to), found[i]])) }))
      })
      .catch(() => {}) // 길을 받지 못해도 어림값이 이미 보인다.
    return () => left.abort()
  }, [stops])
  return routes
}
