import { useEffect, useState } from 'react'
import type { ShownStop } from '../lib/real-course'
import { minutesInto, stepAt } from '../lib/today'

const TICK_MS = 20_000

/** 코스 날짜가 오늘이면 지금 할 일을 보여 준다. 위치는 묻지 않고 시각만 본다. now는 서버가 그린 때다. */
export function Today({ date, stops, now: first }: { date: string; stops: ShownStop[]; now: number }) {
  const [now, setNow] = useState(first)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    // 다른 화면에 다녀오면 상태는 남고 effect만 다시 돈다.
    tick()
    const timer = setInterval(tick, TICK_MS)
    // 화면을 껐다 켜면 멈췄던 시각을 바로 맞춘다.
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick) }
  }, [])
  const step = stepAt(stops, minutesInto(date, now))
  if (!step) return null
  return (
    <section className="today" aria-label="지금 할 일">
      <p>{step.label}</p>
      {step.title && <h2>{step.title}</h2>}
      <p>{step.text}</p>
      {step.href && <a href={step.href} target="_blank" rel="noopener" aria-label={`${step.to} 길찾기, 새 창`}>길찾기</a>}
    </section>
  )
}
