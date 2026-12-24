import { useEffect, useEffectEvent, useRef, type RefObject } from 'react'

/** 스크롤한 만큼 노선을 따라가며 지금 장소를 고른다. 맨 위에서는 아무 곳도 고르지 않는다(null). */
export function useRide(list: RefObject<HTMLOListElement | null>, onPick: (index: number | null) => void) {
  const picked = useRef<number | null | undefined>(null)
  // 직접 고른 곳까지 화면이 움직이는 동안에는 지나치는 장소를 고르지 않는다.
  const held = useRef(false)
  const pick = useEffectEvent(onPick)

  useEffect(() => {
    const ol = list.current
    if (!ol) return
    let frame = 0
    const draw = (scrolled: boolean) => {
      const nodes = [...ol.querySelectorAll('.node')].map((node) => {
        const { top, height } = node.getBoundingClientRect()
        return top + height / 2
      })
      // 기준선은 스크롤할수록 지도 바로 아래에서 화면 끝까지 내려간다. 그래야 마지막 장소까지 빠짐없이 지난다.
      const top = parseFloat(getComputedStyle(ol.children[0]).scrollMarginTop)
      const line = top + (window.innerHeight - top) * (window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight))
      const [first, last] = [nodes[0], nodes[nodes.length - 1]]
      ol.style.setProperty('--from', `${first - ol.getBoundingClientRect().top}px`)
      ol.style.setProperty('--ride', `${Math.min(Math.max(line, first), last) - first}px`)
      if (!scrolled || held.current) return
      const passed = nodes.filter((y) => y <= line).length
      const next = passed ? passed - 1 : null
      if (next === picked.current) return
      picked.current = next
      pick(next)
    }
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => draw(true))
    }
    const release = () => { held.current = false }
    // 장소를 펼치면 길이만 다시 맞추고, 고른 곳은 그대로 둔다.
    const resized = new ResizeObserver(() => draw(false))
    resized.observe(ol)
    window.addEventListener('scroll', onScroll, { passive: true })
    const inputs = ['wheel', 'touchmove', 'keydown', 'scrollend']
    inputs.forEach((type) => window.addEventListener(type, release, { passive: true }))
    return () => {
      cancelAnimationFrame(frame)
      resized.disconnect()
      window.removeEventListener('scroll', onScroll)
      inputs.forEach((type) => window.removeEventListener(type, release))
    }
  }, [list])

  /** 장소를 직접 골랐을 때 부른다. */
  return () => {
    held.current = true
    picked.current = undefined
  }
}
